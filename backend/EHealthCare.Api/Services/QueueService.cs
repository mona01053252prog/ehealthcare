using EHealthCare.Api.Data;
using EHealthCare.Api.Models;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace EHealthCare.Api.Services;

/// <summary>Hub SignalR: màn hình đăng ký, phòng khám, màn hình gọi số cùng nhận sự kiện "queueUpdated".</summary>
public class QueueHub : Hub { }

public record DoctorBoardItem(int DoctorId, string DoctorName, int SpecialtyId, string SpecialtyName,
    string Room, int ShiftId, string ShiftName, DateOnly DutyDate,
    int? CurrentNumber, int WaitingCount, int LastIssuedNumber);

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
                result.Add(new DoctorBoardItem(s.DoctorId, s.Doctor!.FullName, s.Doctor.SpecialtyId,
                    s.Doctor.Specialty!.Name, s.Doctor.Room, a.Shift.Id, a.Shift.Name, a.DutyDate,
                    current, tickets.Count(t => t.Status == TicketStatus.Waiting),
                    tickets.Count == 0 ? 0 : tickets.Max(t => t.Number)));
            }
        }
        return result.OrderBy(r => r.SpecialtyName).ThenBy(r => r.DoctorName).ToList();
    }

    /// <summary>Đẩy sự kiện tức thời để các màn hình tự cập nhật số đang khám / số người chờ.</summary>
    public Task NotifyAsync(int doctorId) =>
        hub.Clients.All.SendAsync("queueUpdated", new { doctorId });
}
