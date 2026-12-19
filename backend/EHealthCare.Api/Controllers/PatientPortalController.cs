using System.Security.Claims;
using EHealthCare.Api.Data;
using EHealthCare.Api.Models;
using EHealthCare.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EHealthCare.Api.Controllers;

public record PatientLoginRequest(string CardCode, string Pin);
public record ChangePinRequest(string CurrentPin, string NewPin);
public record PurchaseInsuranceRequest(int InsuranceTypeId);

/// <summary>Cổng bệnh nhân: chỉ xem được hồ sơ của chính mình sau khi đăng nhập bằng mã + PIN.</summary>
[ApiController, Route("api/me"), Authorize(Roles = "Patient")]
public class PatientPortalController(AppDbContext db) : ControllerBase
{
    int PatientId => int.TryParse(User.FindFirstValue("patientId"), out var id) ? id : 0;

    [HttpGet]
    public async Task<IActionResult> Profile()
    {
        var p = await db.Patients.AsNoTracking()
            .Include(x => x.InsuranceType)
            .Include(x => x.PendingInsuranceType)
            .FirstOrDefaultAsync(x => x.Id == PatientId);
        if (p == null) return NotFound();
        var health = await db.HealthRecords.AsNoTracking().Where(h => h.PatientId == p.Id)
            .OrderByDescending(h => h.UpdatedOn).ThenByDescending(h => h.Id)
            .Select(h => new
            {
                h.BloodType, rh = h.Rh.ToString(), h.WeightKg, h.HeightCm, h.HeartRate,
                h.SystolicBloodPressure, h.DiastolicBloodPressure, h.UpdatedOn
            })
            .FirstOrDefaultAsync();
        var packages = await db.InsuranceTypes.AsNoTracking()
            .Where(i => i.MonthlyFee > 0)
            .OrderBy(i => i.MonthlyFee)
            .Select(i => new { i.Id, i.Name, i.MonthlyFee, i.CoverageRate, i.CoverageCap })
            .ToListAsync();
        var today = DateOnly.FromDateTime(QueueService.Now);
        return Ok(new
        {
            p.Id, p.CardCode, p.FullName, p.DateOfBirth, gender = p.Gender.ToString(), p.Phone, p.Address,
            p.InsuranceTypeId,
            insurance = p.InsuranceType!.Name,
            coverageRate = p.InsuranceType.CoverageRate,
            coverageCap = p.InsuranceType.CoverageCap,
            p.CardExpiry,
            expired = p.CardExpiry != null && p.CardExpiry < today,
            pendingInsuranceTypeId = p.PendingInsuranceTypeId,
            pendingInsurance = p.PendingInsuranceType?.Name,
            pendingInsuranceRequestedAt = p.PendingInsuranceRequestedAt,
            availablePackages = packages,
            // QR chỉ chứa mã định danh, không nhúng thông tin cá nhân hay sức khỏe
            qrPayload = $"EHC:{p.CardCode}",
            usingDefaultPin = PatientPin.Verify(p, PatientPin.Default),
            health
        });
    }

    /// <summary>Bệnh nhân tự đăng ký / gia hạn gói bảo hiểm và thanh toán online mô phỏng (hiệu lực 1 tháng).</summary>
    [HttpPost("insurance/purchase")]
    public async Task<IActionResult> PurchaseInsurance(PurchaseInsuranceRequest req)
    {
        var p = await db.Patients.FirstOrDefaultAsync(x => x.Id == PatientId);
        if (p == null) return NotFound();
        var pkg = await db.InsuranceTypes.AsNoTracking()
            .FirstOrDefaultAsync(i => i.Id == req.InsuranceTypeId && i.MonthlyFee > 0);
        if (pkg == null)
            return BadRequest(new { message = "Vui lòng chọn gói bảo hiểm hợp lệ để thanh toán." });

        var today = DateOnly.FromDateTime(QueueService.Now);
        var baseDate = p.InsuranceTypeId == pkg.Id && p.CardExpiry != null && p.CardExpiry >= today
            ? p.CardExpiry.Value
            : today;
        p.InsuranceTypeId = pkg.Id;
        p.CardExpiry = baseDate.AddMonths(1);
        p.PendingInsuranceTypeId = null;
        p.PendingInsuranceRequestedAt = null;
        await db.SaveChangesAsync();

        return Ok(new
        {
            message = $"Đã thanh toán online {pkg.MonthlyFee:N0}đ và kích hoạt {pkg.Name} (hiệu lực 1 tháng đến {p.CardExpiry:dd/MM/yyyy}).",
            insurance = pkg.Name,
            cardExpiry = p.CardExpiry
        });
    }

    [HttpPost("change-pin")]
    public async Task<IActionResult> ChangePin(ChangePinRequest req)
    {
        var p = await db.Patients.FirstOrDefaultAsync(x => x.Id == PatientId);
        if (p == null) return NotFound();
        if (!PatientPin.IsValidFormat(req.NewPin))
            return BadRequest(new { message = "PIN mới phải gồm đúng 6 chữ số." });
        if (!PatientPin.IsValidFormat(req.CurrentPin) || !PatientPin.Verify(p, req.CurrentPin))
            return BadRequest(new { message = "PIN hiện tại không đúng." });
        p.PinHash = PatientPin.Hash(p, req.NewPin);
        await db.SaveChangesAsync();
        return NoContent();
    }

    /// <summary>Trạng thái lượt khám đang hoạt động (số của tôi, số đang khám, số người trước tôi).</summary>
    [HttpGet("status")]
    public async Task<IActionResult> Status()
    {
        var t = await db.QueueTickets.AsNoTracking()
            .Where(x => x.PatientId == PatientId && (x.Status == TicketStatus.Waiting || x.Status == TicketStatus.InProgress))
            .OrderByDescending(x => x.IssuedAt)
            .Select(x => new
            {
                x.Id, x.Number, x.Status, x.DoctorId, x.DutyDate, x.ShiftId, x.IssuedAt,
                DoctorName = x.Doctor!.FullName, x.Doctor.Room,
                Specialty = x.Doctor.Specialty!.Name, Shift = x.Shift!.Name
            }).FirstOrDefaultAsync();
        if (t == null) return Ok(new { ticket = (object?)null });

        var sameQueue = db.QueueTickets.AsNoTracking()
            .Where(x => x.DoctorId == t.DoctorId && x.DutyDate == t.DutyDate && x.ShiftId == t.ShiftId);
        var current = await sameQueue.Where(x => x.Status == TicketStatus.InProgress)
            .Select(x => (int?)x.Number).FirstOrDefaultAsync();
        var ahead = t.Status == TicketStatus.InProgress
            ? 0
            : await sameQueue.CountAsync(x => x.Status == TicketStatus.Waiting && x.Number < t.Number);

        return Ok(new
        {
            ticket = new
            {
                t.Number, status = t.Status.ToString(), t.DoctorName, t.Room, t.Specialty, t.Shift,
                t.IssuedAt, currentNumber = current, peopleAhead = ahead
            }
        });
    }

    [HttpGet("appointments")]
    public async Task<IActionResult> Appointments() =>
        Ok(await db.Appointments.AsNoTracking().Where(a => a.PatientId == PatientId)
            .OrderByDescending(a => a.AppointmentDate).ThenByDescending(a => a.CreatedAt).Take(20)
            .Select(a => new
            {
                a.Code, a.AppointmentDate, doctor = a.Doctor!.FullName, specialty = a.Doctor.Specialty!.Name,
                a.Doctor.Room, shift = a.Shift!.Name, a.Shift.StartTime, a.Shift.EndTime,
                status = a.Status.ToString(), depositStatus = a.DepositStatus.ToString(), a.DepositAmount,
                canCancel = a.Status == AppointmentStatus.Confirmed
            }).ToListAsync());

    [HttpGet("visits")]
    public async Task<IActionResult> Visits() =>
        Ok(await db.MedicalVisits.AsNoTracking().Where(v => v.PatientId == PatientId)
            .OrderByDescending(v => v.VisitDate).Take(20)
            .Select(v => new
            {
                v.Code, v.VisitDate, v.Diagnosis, v.Advice, v.IsPaid, doctor = v.Doctor!.FullName,
                specialty = v.Doctor.Specialty!.Name,
                items = v.Items.Select(i => new
                {
                    medicine = i.Medicine!.Name, unit = i.Medicine.Unit, i.Morning, i.Noon, i.Afternoon,
                    i.Evening, mealTiming = i.MealTiming.ToString(), i.Quantity
                })
            }).ToListAsync());
}
