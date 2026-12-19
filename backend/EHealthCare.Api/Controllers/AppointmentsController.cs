using System.Security.Claims;
using EHealthCare.Api.Data;
using EHealthCare.Api.Models;
using EHealthCare.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EHealthCare.Api.Controllers;

public record CreateAppointmentRequest(int DoctorId, int ShiftId, DateOnly Date);

/// <summary>
/// Đặt lịch online. Xem lịch trống là công khai (không có dữ liệu cá nhân); đặt/hủy lịch yêu cầu
/// bệnh nhân đã đăng nhập bằng mã + PIN và chỉ thao tác được trên hồ sơ của chính mình.
/// </summary>
[ApiController, Route("api/appointments")]
public class AppointmentsController(AppDbContext db) : ControllerBase
{
    const decimal OnlineDeposit = 50_000m;

    int PatientId => int.TryParse(User.FindFirstValue("patientId"), out var id) ? id : 0;

    [HttpGet("availability"), AllowAnonymous]
    public async Task<IActionResult> Availability()
    {
        var now = QueueService.Now;
        var today = DateOnly.FromDateTime(now);
        var lastDay = today.AddDays(7);
        var schedules = await db.DutySchedules.AsNoTracking()
            .Where(s => s.Date >= today && s.Date <= lastDay)
            .Where(s => s.Date > today || s.Shift!.EndTime > TimeOnly.FromDateTime(now)
                || s.Shift.EndTime <= s.Shift.StartTime)
            .OrderBy(s => s.Date).ThenBy(s => s.Shift!.StartTime).ThenBy(s => s.Doctor!.FullName)
            .Select(s => new
            {
                date = s.Date,
                doctorId = s.DoctorId,
                doctorName = s.Doctor!.FullName,
                specialtyId = s.Doctor.SpecialtyId,
                specialty = s.Doctor.Specialty!.Name,
                s.Doctor.Room,
                shiftId = s.ShiftId,
                shift = s.Shift!.Name,
                startTime = s.Shift.StartTime,
                endTime = s.Shift.EndTime
            }).ToListAsync();
        var result = new List<object>(schedules.Count);
        foreach (var group in schedules.GroupBy(s => new { s.specialtyId, s.date, s.shiftId }))
        {
            var capacity = await CapacityService.GetSnapshotAsync(
                db, group.Key.specialtyId, group.Key.date, group.Key.shiftId);
            foreach (var schedule in group)
                result.Add(new
                {
                    schedule.date,
                    schedule.doctorId,
                    schedule.doctorName,
                    schedule.specialtyId,
                    schedule.specialty,
                    schedule.Room,
                    schedule.shiftId,
                    schedule.shift,
                    schedule.startTime,
                    schedule.endTime,
                    capacity.OnlineRemaining
                });
        }
        return Ok(result);
    }

    [HttpPost, Authorize(Roles = "Patient")]
    public async Task<IActionResult> Create(CreateAppointmentRequest request)
    {
        var now = QueueService.Now;
        await AppointmentExpiry.ExpireDueAsync(db, now);
        var today = DateOnly.FromDateTime(now);
        if (request.Date < today || request.Date > today.AddDays(7))
            return BadRequest(new { message = "Chỉ được đặt lịch từ hôm nay đến 7 ngày tới." });

        var patient = await db.Patients.FirstOrDefaultAsync(p => p.Id == PatientId);
        if (patient == null)
            return NotFound(new { message = "Không tìm thấy hồ sơ bệnh nhân." });
        if (patient.CardExpiry != null && patient.CardExpiry < today)
            return BadRequest(new { message = "Thẻ bảo hiểm đã hết hạn. Vui lòng liên hệ quầy tiếp nhận." });

        var schedule = await db.DutySchedules.AsNoTracking()
            .Include(s => s.Doctor!).ThenInclude(d => d.Specialty)
            .Include(s => s.Shift)
            .FirstOrDefaultAsync(s => s.Date == request.Date && s.DoctorId == request.DoctorId && s.ShiftId == request.ShiftId);
        if (schedule == null)
            return Conflict(new { message = "Lịch trực đã thay đổi hoặc không còn khả dụng. Hãy chọn lịch khác." });
        if (request.Date == today && now >= AppointmentExpiry.EndAt(schedule.Date, schedule.Shift!.StartTime, schedule.Shift.EndTime))
            return Conflict(new { message = "Ca trực đã kết thúc. Vui lòng chọn lịch khác." });

        if (await db.QueueTickets.AnyAsync(t => t.PatientId == patient.Id
            && (t.Status == TicketStatus.Waiting || t.Status == TicketStatus.InProgress)))
            return Conflict(new { message = "Bệnh nhân đang có lượt khám hoạt động, không thể đặt thêm lịch." });
        if (await db.Appointments.AnyAsync(a => a.PatientId == patient.Id && a.AppointmentDate == request.Date
            && (a.Status == AppointmentStatus.Confirmed || a.Status == AppointmentStatus.CheckedIn)))
            return Conflict(new { message = "Bệnh nhân đã có lịch hẹn còn hiệu lực trong ngày này." });

        await using var transaction = await db.Database.BeginTransactionAsync();
        await CapacityService.LockSpecialtyAsync(db, schedule.Doctor!.SpecialtyId);
        if (await db.Appointments.AnyAsync(a => a.PatientId == patient.Id && a.AppointmentDate == request.Date
            && (a.Status == AppointmentStatus.Confirmed || a.Status == AppointmentStatus.CheckedIn)))
            return Conflict(new { message = "Bệnh nhân đã có lịch hẹn còn hiệu lực trong ngày này." });

        var capacity = await CapacityService.GetSnapshotAsync(
            db, schedule.Doctor.SpecialtyId, request.Date, request.ShiftId);
        if (capacity.TotalUsed >= capacity.TotalCapacity)
            return Conflict(new { message = "Ca khám đã hết sức chứa. Vui lòng chọn ca khác hoặc ngày khác." });
        if (capacity.OnlineUsed >= capacity.OnlineCapacity)
            return Conflict(new { message = "Đã đủ số lịch đặt online cho ca này. Vui lòng chọn ca khác hoặc liên hệ tiếp tân." });

        var appointment = new Appointment
        {
            Code = $"AP{Guid.NewGuid():N}"[..14].ToUpperInvariant(),
            PatientId = patient.Id,
            DoctorId = schedule.DoctorId,
            ShiftId = schedule.ShiftId,
            AppointmentDate = schedule.Date,
            CreatedAt = now,
            Status = AppointmentStatus.Confirmed,
            DepositAmount = OnlineDeposit,
            DepositStatus = AppointmentDepositStatus.Paid
        };
        db.Appointments.Add(appointment);
        await db.SaveChangesAsync();
        await transaction.CommitAsync();

        return Ok(new
        {
            appointment.Code,
            appointment.AppointmentDate,
            doctor = schedule.Doctor!.FullName,
            specialty = schedule.Doctor.Specialty!.Name,
            room = schedule.Doctor.Room,
            shift = schedule.Shift!.Name,
            startTime = schedule.Shift.StartTime,
            endTime = schedule.Shift.EndTime,
            status = appointment.Status.ToString(),
            appointment.DepositAmount,
            depositStatus = "Đã thanh toán (mô phỏng)"
        });
    }

    [HttpPost("{code}/cancel"), Authorize(Roles = "Patient")]
    public async Task<IActionResult> Cancel(string code)
    {
        var normalized = code.Trim().ToUpperInvariant();
        var appointment = await db.Appointments.Include(a => a.Shift).Include(a => a.Doctor)
            .FirstOrDefaultAsync(a => a.Code == normalized && a.PatientId == PatientId);
        if (appointment == null) return NotFound(new { message = "Không tìm thấy lịch hẹn." });

        await using var transaction = await db.Database.BeginTransactionAsync();
        await CapacityService.LockSpecialtyAsync(db, appointment.Doctor!.SpecialtyId);
        await db.Entry(appointment).ReloadAsync();
        if (appointment.Status != AppointmentStatus.Confirmed)
            return Conflict(new { message = "Chỉ có thể hủy lịch hẹn chưa check-in." });

        var shiftStart = appointment.AppointmentDate.ToDateTime(appointment.Shift!.StartTime);
        var refundable = DepositPolicy.IsRefundable(shiftStart, QueueService.Now);
        appointment.Status = AppointmentStatus.Cancelled;
        if (appointment.DepositStatus == AppointmentDepositStatus.Paid)
            appointment.DepositStatus = refundable
                ? AppointmentDepositStatus.Refunded
                : AppointmentDepositStatus.Forfeited;
        await db.SaveChangesAsync();
        await transaction.CommitAsync();

        return Ok(new
        {
            appointment.Code,
            status = appointment.Status.ToString(),
            depositStatus = appointment.DepositStatus.ToString(),
            refundedAmount = refundable ? appointment.DepositAmount : 0m
        });
    }
}
