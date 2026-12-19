using EHealthCare.Api.Data;
using EHealthCare.Api.Models;
using MySqlConnector;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace EHealthCare.Api.Services;

/// <summary>Hub SignalR: màn hình đăng ký, phòng khám, màn hình gọi số cùng nhận sự kiện "queueUpdated".</summary>
public class QueueHub : Hub { }

public record DoctorBoardItem(int DoctorId, string DoctorName, int SpecialtyId, string SpecialtyName,
    string Room, int ShiftId, string ShiftName, DateOnly DutyDate,
    int? CurrentNumber, int WaitingCount, int LastIssuedNumber, int RemainingCapacity, int MaxCapacity);
public record IssuedTicket(int Number, string DoctorName, string Room, string Specialty, string Shift,
    int PeopleAhead, int? CurrentNumber, DateTime IssuedAt);
public record ExistingQueueTicket(int Number, string DoctorName, string Room);
public record TicketIssueResult(IssuedTicket? Ticket, ExistingQueueTicket? Existing, string? Error, bool Conflict = false);

public class QueueService(AppDbContext db, IHubContext<QueueHub> hub)
{
    public static DateTime Now => DateTime.Now;

    public async Task<List<ShiftClock.Active>> ActiveShiftsAsync(DateTime? at = null) =>
        ShiftClock.ActiveAt(await db.Shifts.AsNoTracking().ToListAsync(), at ?? Now).ToList();

    /// <summary>FR-04: bác sĩ đang trực kèm số đang khám & số người chờ.</summary>
    public async Task<List<DoctorBoardItem>> BoardAsync(int? specialtyId = null)
    {
        var result = new List<DoctorBoardItem>();
        foreach (var a in await ActiveShiftsAsync())
        {
            var schedules = await db.DutySchedules.AsNoTracking()
                .Where(s => s.Date == a.DutyDate && s.ShiftId == a.Shift.Id
                            && (specialtyId == null || s.Doctor!.SpecialtyId == specialtyId))
                .Include(s => s.Doctor!).ThenInclude(d => d.Specialty)
                .ToListAsync();
            foreach (var s in schedules)
            {
                var tickets = await db.QueueTickets.AsNoTracking()
                    .Where(t => t.DoctorId == s.DoctorId && t.DutyDate == a.DutyDate && t.ShiftId == a.Shift.Id)
                    .Select(t => new { t.Number, t.Status }).ToListAsync();
                var current = tickets.Where(t => t.Status == TicketStatus.InProgress)
                    .Select(t => (int?)t.Number).FirstOrDefault();
                var usage = await CapacityService.GetDoctorUsageAsync(
                    db, s.DoctorId, a.DutyDate, a.Shift.Id);
                result.Add(new DoctorBoardItem(s.DoctorId, s.Doctor!.FullName, s.Doctor.SpecialtyId,
                    s.Doctor.Specialty!.Name, s.Doctor.Room, a.Shift.Id, a.Shift.Name, a.DutyDate,
                    current, tickets.Count(t => t.Status == TicketStatus.Waiting),
                    tickets.Count == 0 ? 0 : tickets.Max(t => t.Number),
                    Math.Max(0, usage.Limit - usage.Used), usage.Limit));
            }
        }
        return result.OrderBy(r => r.SpecialtyName).ThenBy(r => r.DoctorName).ToList();
    }

    public async Task<TicketIssueResult> IssueTicketAsync(int patientId, int doctorId, int? appointmentId = null)
    {
        var already = await db.QueueTickets.Include(t => t.Doctor)
            .FirstOrDefaultAsync(t => t.PatientId == patientId
                && (t.Status == TicketStatus.Waiting || t.Status == TicketStatus.InProgress));
        if (already != null)
            return new(null, new ExistingQueueTicket(already.Number, already.Doctor!.FullName, already.Doctor.Room),
                $"Bệnh nhân đã có số {already.Number} đang hoạt động tại bác sĩ {already.Doctor!.FullName}.", true);

        var specialtyId = await db.Doctors.Where(d => d.Id == doctorId)
            .Select(d => (int?)d.SpecialtyId).FirstOrDefaultAsync();
        if (specialtyId == null)
            return new(null, null, "Không tìm thấy bác sĩ.");

        for (var attempt = 0; attempt < 5; attempt++)
        {
            await using var transaction = await db.Database.BeginTransactionAsync();
            await CapacityService.LockSpecialtyAsync(db, specialtyId.Value);

            Appointment? appointment = null;
            if (appointmentId != null)
            {
                appointment = await db.Appointments.FirstOrDefaultAsync(a =>
                    a.Id == appointmentId && a.PatientId == patientId && a.DoctorId == doctorId
                    && a.Status == AppointmentStatus.Confirmed);
                if (appointment == null)
                    return new(null, null, "Lịch hẹn không còn khả dụng.");
            }

            var slot = (await BoardAsync()).FirstOrDefault(b => b.DoctorId == doctorId);
            if (slot == null)
                return new(null, null, "Bác sĩ hiện không có ca trực. Vui lòng chọn bác sĩ khác.");
            if (appointment != null
                && (appointment.AppointmentDate != slot.DutyDate || appointment.ShiftId != slot.ShiftId))
                return new(null, null, "Lịch hẹn không thuộc ca trực hiện tại.");

            var capacity = await CapacityService.GetSnapshotAsync(
                db, specialtyId.Value, slot.DutyDate, slot.ShiftId, appointmentId);
            if (capacity.TotalUsed >= capacity.TotalCapacity)
                return new(null, null, "Ca khám đã đủ sức chứa. Vui lòng chọn ca khác hoặc liên hệ tiếp tân.");
            var doctorUsage = await CapacityService.GetDoctorUsageAsync(
                db, doctorId, slot.DutyDate, slot.ShiftId, appointmentId);
            if (doctorUsage.Used >= doctorUsage.Limit)
                return new(null, null, "Bác sĩ đã đủ số lượt trong ca. Vui lòng chọn bác sĩ khác.");

            var last = await db.QueueTickets
                .Where(t => t.DoctorId == slot.DoctorId && t.DutyDate == slot.DutyDate && t.ShiftId == slot.ShiftId)
                .MaxAsync(t => (int?)t.Number) ?? 0;
            var ticket = new QueueTicket
            {
                PatientId = patientId, DoctorId = slot.DoctorId, ShiftId = slot.ShiftId,
                DutyDate = slot.DutyDate, Number = last + 1, Status = TicketStatus.Waiting, IssuedAt = Now
            };
            db.QueueTickets.Add(ticket);
            try
            {
                await db.SaveChangesAsync();
                if (appointment != null)
                {
                    appointment.Status = AppointmentStatus.CheckedIn;
                    appointment.CheckedInAt = Now;
                    appointment.QueueTicketId = ticket.Id;
                    await db.SaveChangesAsync();
                }
                await transaction.CommitAsync();
            }
            catch (DbUpdateException ex) when (ex.InnerException is MySqlException { Number: 1062 })
            {
                await transaction.RollbackAsync();
                db.Entry(ticket).State = EntityState.Detached;
                continue;
            }

            await NotifyAsync(slot.DoctorId);
            var ahead = await db.QueueTickets.CountAsync(t => t.DoctorId == slot.DoctorId
                && t.DutyDate == slot.DutyDate && t.ShiftId == slot.ShiftId
                && t.Status == TicketStatus.Waiting && t.Number < ticket.Number);
            return new(new IssuedTicket(ticket.Number, slot.DoctorName, slot.Room, slot.SpecialtyName,
                slot.ShiftName, ahead, slot.CurrentNumber, ticket.IssuedAt), null, null);
        }

        return new(null, null, "Hệ thống đang bận, vui lòng thử lại.");
    }

    /// <summary>Đẩy sự kiện tức thời để các màn hình tự cập nhật số đang khám / số người chờ.</summary>
    public Task NotifyAsync(int doctorId) =>
        hub.Clients.All.SendAsync("queueUpdated", new { doctorId });
}
