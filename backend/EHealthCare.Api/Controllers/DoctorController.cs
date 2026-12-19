using System.Security.Claims;
using EHealthCare.Api.Data;
using EHealthCare.Api.Models;
using EHealthCare.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EHealthCare.Api.Controllers;

public record PrescriptionLine(int MedicineId, decimal Morning, decimal Noon, decimal Afternoon,
    decimal Evening, MealTiming MealTiming, int Quantity);
public record CreateVisitRequest(int TicketId, string Diagnosis, List<PrescriptionLine>? Items, string? Advice = null);

[ApiController, Route("api/doctor"), Authorize(Roles = "Doctor")]
public class DoctorController(AppDbContext db, QueueService queue) : ControllerBase
{
    int DoctorId => int.Parse(User.FindFirstValue("doctorId") ?? "0");

    object TicketDto(QueueTicket t) => new
    {
        t.Id, t.Number, status = t.Status.ToString(), t.IssuedAt, t.CalledAt,
        patient = new
        {
            t.PatientId, t.Patient!.FullName, t.Patient.CardCode, dateOfBirth = t.Patient.DateOfBirth,
            age = Greeting.AgeOf(t.Patient.DateOfBirth, DateOnly.FromDateTime(DateTime.Now)),
            gender = t.Patient.Gender.ToString(), t.Patient.Phone,
            insurance = t.Patient.InsuranceType!.Name
        }
    };

    IQueryable<QueueTicket> Tickets() => db.QueueTickets
        .Include(t => t.Patient!).ThenInclude(p => p.InsuranceType);

    async Task<object> BuildQueue()
    {
        var active = await queue.ActiveShiftsAsync();
        var activeKeys = active.Select(a => (a.Shift.Id, a.DutyDate)).ToHashSet();
        var mine = await Tickets().AsNoTracking()
            .Where(t => t.DoctorId == DoctorId && (t.Status == TicketStatus.Waiting || t.Status == TicketStatus.InProgress))
            .OrderBy(t => t.DutyDate).ThenBy(t => t.ShiftId).ThenBy(t => t.Number).ToListAsync();
        var inShift = mine.Where(t => activeKeys.Contains((t.ShiftId, t.DutyDate))).ToList();
        var current = inShift.FirstOrDefault(t => t.Status == TicketStatus.InProgress);
        var staleTicketIds = mine.Where(t => !activeKeys.Contains((t.ShiftId, t.DutyDate)))
            .Select(t => t.Id).ToArray();
        var alreadyExamined = staleTicketIds.Length == 0
            ? new HashSet<int>()
            : (await db.MedicalVisits.AsNoTracking()
                .Where(v => v.TicketId != null && staleTicketIds.Contains(v.TicketId.Value))
                .Select(v => v.TicketId!.Value)
                .ToListAsync()).ToHashSet();
        var activeDates = active.Select(a => a.DutyDate).Distinct().ToArray();
        var scheduledSlots = await db.DutySchedules.AsNoTracking()
            .Where(s => s.DoctorId == DoctorId && activeDates.Contains(s.Date))
            .Select(s => new { s.ShiftId, s.Date })
            .ToListAsync();

        object? currentDto = null;
        if (current != null)
        {
            var health = await db.HealthRecords.AsNoTracking().Where(h => h.PatientId == current.PatientId)
                .OrderByDescending(h => h.UpdatedOn).ThenByDescending(h => h.Id).FirstOrDefaultAsync();
            var hasVisit = await db.MedicalVisits.AnyAsync(v => v.TicketId == current.Id);
            currentDto = new { ticket = TicketDto(current), health, hasVisit };
        }
        var doctor = await db.Doctors.AsNoTracking().Include(d => d.Specialty).FirstAsync(d => d.Id == DoctorId);
        return new
        {
            doctor = new { doctor.Id, doctor.FullName, doctor.Room, specialty = doctor.Specialty!.Name },
            onDuty = scheduledSlots.Any(s => activeKeys.Contains((s.ShiftId, s.Date))),
            shifts = active.Select(a => a.Shift.Name),
            current = currentDto,
            waiting = inShift.Where(t => t.Status == TicketStatus.Waiting).Select(TicketDto),
            staleUnexamined = staleTicketIds.Count(id => !alreadyExamined.Contains(id))
        };
    }

    // FR-06
    [HttpGet("queue")]
    public async Task<IActionResult> GetQueue() => DoctorId == 0 ? Forbid() : Ok(await BuildQueue());

    // UC04 – FR-07
    [HttpPost("call-next")]
    public async Task<IActionResult> CallNext()
    {
        if (DoctorId == 0) return Forbid();
        var active = await queue.ActiveShiftsAsync();
        var keys = active.Select(a => (a.Shift.Id, a.DutyDate)).ToHashSet();
        var mine = await db.QueueTickets
            .Where(t => t.DoctorId == DoctorId && (t.Status == TicketStatus.Waiting || t.Status == TicketStatus.InProgress))
            .ToListAsync();
        mine = mine.Where(t => keys.Contains((t.ShiftId, t.DutyDate))).ToList();

        foreach (var cur in mine.Where(t => t.Status == TicketStatus.InProgress)) cur.Status = TicketStatus.Done;
        var next = mine.Where(t => t.Status == TicketStatus.Waiting)
            .OrderBy(t => t.DutyDate).ThenBy(t => t.ShiftId).ThenBy(t => t.Number).FirstOrDefault();
        if (next != null) { next.Status = TicketStatus.InProgress; next.CalledAt = QueueService.Now; }
        await db.SaveChangesAsync();
        await queue.NotifyAsync(DoctorId);

        return Ok(new { calledNumber = next?.Number, empty = next == null, queue = await BuildQueue() });
    }

    // Mở rộng: bệnh nhân vắng
    [HttpPost("tickets/{id:int}/skip")]
    public async Task<IActionResult> Skip(int id)
    {
        var t = await db.QueueTickets.FirstOrDefaultAsync(x => x.Id == id && x.DoctorId == DoctorId);
        if (t == null) return NotFound();
        if (t.Status is not (TicketStatus.Waiting or TicketStatus.InProgress))
            return BadRequest(new { message = "Số này đã xử lý." });
        t.Status = TicketStatus.Skipped;
        await db.SaveChangesAsync();
        await queue.NotifyAsync(DoctorId);
        return Ok(await BuildQueue());
    }

    [HttpGet("medicines")]
    public async Task<IActionResult> Medicines() =>
        Ok(await db.Medicines.AsNoTracking().OrderBy(m => m.Name).ToListAsync());

    // UC05 – FR-08
    [HttpPost("visits")]
    public async Task<IActionResult> CreateVisit(CreateVisitRequest req)
    {
        if (DoctorId == 0) return Forbid();
        if (string.IsNullOrWhiteSpace(req.Diagnosis))
            return BadRequest(new { message = "Vui lòng nhập bệnh chẩn đoán." });
        if ((req.Advice?.Length ?? 0) > 1000)
            return BadRequest(new { message = "Lời dặn không được vượt quá 1000 ký tự." });
        var ticket = await db.QueueTickets.FirstOrDefaultAsync(t => t.Id == req.TicketId && t.DoctorId == DoctorId);
        if (ticket == null || ticket.Status != TicketStatus.InProgress)
            return BadRequest(new { message = "Chưa có bệnh nhân đang khám. Hãy gọi số trước." });
        if (await db.MedicalVisits.AnyAsync(v => v.TicketId == ticket.Id))
            return Conflict(new { message = "Phiếu khám của bệnh nhân này đã được lập." });

        var items = req.Items ?? new();
        if (items.Any(i => i.Quantity <= 0 || i.Morning < 0 || i.Noon < 0 || i.Afternoon < 0
                || i.Evening < 0 || (i.Morning + i.Noon + i.Afternoon + i.Evening) <= 0
                || !Enum.IsDefined(i.MealTiming)))
            return BadRequest(new { message = "Mỗi thuốc cần có tổng liều uống trong ngày lớn hơn 0, số lượng lớn hơn 0 và thời điểm uống hợp lệ." });
        var ids = items.Select(i => i.MedicineId).Distinct().ToList();
        if (await db.Medicines.CountAsync(m => ids.Contains(m.Id)) != ids.Count)
            return BadRequest(new { message = "Có thuốc không tồn tại." });

        var visit = new MedicalVisit
        {
            Code = Guid.NewGuid().ToString("N")[..20], PatientId = ticket.PatientId, DoctorId = DoctorId,
            TicketId = ticket.Id, VisitDate = QueueService.Now, Diagnosis = req.Diagnosis.Trim(),
            Advice = req.Advice?.Trim() ?? "",
            Items = items.Select(i => new PrescriptionItem
            {
                MedicineId = i.MedicineId, Morning = i.Morning, Noon = i.Noon, Afternoon = i.Afternoon,
                Evening = i.Evening, MealTiming = i.MealTiming, Quantity = i.Quantity
            }).ToList()
        };
        db.MedicalVisits.Add(visit);
        await db.SaveChangesAsync();
        visit.Code = $"PK{visit.VisitDate:yyMMdd}{visit.Id:D4}";
        await db.SaveChangesAsync();
        await queue.NotifyAsync(DoctorId);
        return Ok(new { visit.Id, visit.Code });
    }

    // UC06 – FR-12
    [HttpGet("patients/{patientId:int}/history")]
    public async Task<IActionResult> History(int patientId)
    {
        var visits = await db.MedicalVisits.AsNoTracking().Where(v => v.PatientId == patientId)
            .OrderByDescending(v => v.VisitDate)
            .Select(v => new
            {
                v.Id, v.Code, v.VisitDate, v.Diagnosis, v.Advice, doctor = v.Doctor!.FullName,
                specialty = v.Doctor.Specialty!.Name,
                items = v.Items.Select(i => new
                {
                    medicine = i.Medicine!.Name, unit = i.Medicine.Unit, i.Morning, i.Noon, i.Afternoon,
                    i.Evening, mealTiming = i.MealTiming.ToString(), i.Quantity
                })
            }).ToListAsync();
        return Ok(visits);
    }
}
