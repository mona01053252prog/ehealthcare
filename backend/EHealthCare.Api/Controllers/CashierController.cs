using System.Security.Claims;
using EHealthCare.Api.Data;
using EHealthCare.Api.Models;
using EHealthCare.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EHealthCare.Api.Controllers;

public record PayRequest(decimal AmountReceived);

[ApiController, Route("api/cashier"), Authorize(Roles = "Cashier")]
public class CashierController(AppDbContext db, QueueService queue) : ControllerBase
{
    IQueryable<MedicalVisit> Full() => db.MedicalVisits
        .Include(v => v.Patient!).ThenInclude(p => p.InsuranceType)
        .Include(v => v.Doctor!).ThenInclude(d => d.Specialty)
        .Include(v => v.Ticket!).ThenInclude(t => t.Appointment)
        .Include(v => v.Items).ThenInclude(i => i.Medicine)
        .Include(v => v.Invoice);

    static bool IsOutOfStockOrExternal(MedicalVisit v, PrescriptionItem i) =>
        v.DispensedAt != null ? i.IsExternalPurchase : (i.IsExternalPurchase || i.Medicine!.StockQuantity < i.Quantity);

    static object Dto(MedicalVisit v)
    {
        var ins = v.Patient!.InsuranceType!;
        var today = DateOnly.FromDateTime(QueueService.Now);
        var insExpired = v.Patient.CardExpiry != null && v.Patient.CardExpiry < today;
        var effectiveRate = insExpired ? 0m : ins.CoverageRate;
        var effectiveCap = insExpired ? 0m : ins.CoverageCap;

        var billLines = v.Items.Select(i =>
        {
            var ext = IsOutOfStockOrExternal(v, i);
            return (i.Medicine!.UnitPrice, ext ? 0 : i.Quantity);
        });
        var bill = Billing.Calculate(v.Doctor!.Specialty!.ConsultationFee, billLines, effectiveRate, effectiveCap);
        var appointment = v.Ticket?.Appointment;
        var credit = appointment?.DepositStatus == AppointmentDepositStatus.Paid
            ? DepositPolicy.Calculate(appointment.DepositAmount, bill.PatientPays)
            : (0m, 0m, bill.PatientPays);
        var depositApplied = v.Invoice?.DepositApplied ?? credit.Item1;
        var depositRefunded = v.Invoice?.DepositRefunded ?? credit.Item2;
        return new
        {
            v.Id, v.Code, v.VisitDate, v.Diagnosis, v.Advice, v.IsPaid, v.DispensedAt,
            patient = new
            {
                v.Patient.FullName, v.Patient.CardCode,
                insurance = insExpired ? $"{ins.Name} (Hết hạn)" : ins.Name,
                coverageRate = effectiveRate, coverageCap = effectiveCap,
                cardExpiry = v.Patient.CardExpiry, insuranceExpired = insExpired
            },
            doctor = v.Doctor.FullName, specialty = v.Doctor.Specialty.Name,
            items = v.Items.Select(i =>
            {
                var ext = IsOutOfStockOrExternal(v, i);
                return new
                {
                    medicine = i.Medicine!.Name, unit = i.Medicine.Unit, i.Medicine.UnitPrice,
                    stockQuantity = i.Medicine.StockQuantity,
                    i.Morning, i.Noon, i.Afternoon, i.Evening, mealTiming = i.MealTiming.ToString(), i.Quantity,
                    dispensedQuantity = ext ? 0 : i.Quantity,
                    isExternalPurchase = ext,
                    externalNote = ext ? "Kho hết thuốc – Mua ngoài tiệm thuốc khác đúng loại này" : null,
                    amount = ext ? 0m : i.Medicine.UnitPrice * i.Quantity
                };
            }),
            bill,
            deposit = new
            {
                amount = appointment?.DepositAmount ?? 0m,
                status = appointment?.DepositStatus.ToString(),
                applied = depositApplied,
                refunded = depositRefunded,
                amountDue = v.Invoice == null ? credit.Item3 : Math.Max(0, bill.PatientPays - depositApplied)
            },
            invoice = v.Invoice == null ? null : new
            {
                v.Invoice.Id, v.Invoice.ConsultationFee, v.Invoice.MedicineTotal, v.Invoice.TotalAmount,
                v.Invoice.InsuranceCovered, v.Invoice.PatientPays, v.Invoice.DepositApplied,
                v.Invoice.DepositRefunded, v.Invoice.PaidAt
            }
        };
    }

    // UC07 – FR-09: tra theo mã phiếu hoặc mã thẻ (quét thẻ)
    [HttpGet("visits/lookup")]
    public async Task<IActionResult> Lookup([FromQuery] string code)
    {
        code = (code ?? "").Trim();
        if (code.StartsWith("EHC:", StringComparison.OrdinalIgnoreCase)) code = code[4..].Trim(); // quét QR thẻ bệnh nhân
        var v = await Full().FirstOrDefaultAsync(x => x.Code == code);
        if (v == null)
        {
            var candidates = PatientCodeGenerator.LookupCandidates(code);
            if (candidates.Count > 0)
            {
                v = await Full().Where(x => candidates.Contains(x.Patient!.CardCode) && !x.IsPaid)
                    .OrderByDescending(x => x.VisitDate).FirstOrDefaultAsync();
                if (v == null)
                    v = await Full().Where(x => candidates.Contains(x.Patient!.CardCode))
                        .OrderByDescending(x => x.VisitDate).FirstOrDefaultAsync();
            }
        }
        if (v == null) return NotFound(new { message = "Không tìm thấy phiếu khám. Kiểm tra lại mã phiếu hoặc thẻ." });
        return Ok(Dto(v));
    }

    [HttpGet("visits/pending")]
    public async Task<IActionResult> Pending() =>
        Ok(await db.MedicalVisits.AsNoTracking().Where(v => !v.IsPaid).OrderBy(v => v.VisitDate)
            .Select(v => new { v.Id, v.Code, v.VisitDate, patient = v.Patient!.FullName, doctor = v.Doctor!.FullName })
            .ToListAsync());

    // UC07: kiểm tra tồn kho và xác nhận phát thuốc (thuốc nào kho không đủ sẽ đánh dấu Mua ngoài = 0đ)
    [HttpPost("visits/{id:int}/dispense")]
    public async Task<IActionResult> Dispense(int id)
    {
        var v = await db.MedicalVisits
            .Include(x => x.Items).ThenInclude(i => i.Medicine)
            .FirstOrDefaultAsync(x => x.Id == id);
        if (v == null) return NotFound();
        if (v.IsPaid) return Conflict(new { message = "Phiếu đã thanh toán, không xử lý lại." });
        if (v.DispensedAt == null)
        {
            foreach (var item in v.Items)
            {
                if (!item.IsExternalPurchase && item.Medicine!.StockQuantity >= item.Quantity)
                {
                    item.Medicine.StockQuantity -= item.Quantity;
                    item.IsExternalPurchase = false;
                }
                else
                {
                    item.IsExternalPurchase = true;
                }
            }
            v.DispensedAt = QueueService.Now;
            await db.SaveChangesAsync();
        }
        return Ok(Dto(await Full().AsNoTracking().FirstAsync(x => x.Id == id)));
    }

    // UC08 – FR-10, FR-11
    [HttpPost("visits/{id:int}/pay")]
    public async Task<IActionResult> Pay(int id, PayRequest req)
    {
        var v = await Full().FirstOrDefaultAsync(x => x.Id == id);
        if (v == null) return NotFound();
        if (v.IsPaid) return Conflict(new { message = "Phiếu đã thanh toán, không xử lý lại." });
        if (v.Items.Count > 0 && v.DispensedAt == null)
            return BadRequest(new { message = "Hãy xác nhận phát thuốc trước khi thu tiền." });

        var ins = v.Patient!.InsuranceType!;
        var today = DateOnly.FromDateTime(QueueService.Now);
        var insExpired = v.Patient.CardExpiry != null && v.Patient.CardExpiry < today;
        var effectiveRate = insExpired ? 0m : ins.CoverageRate;
        var effectiveCap = insExpired ? 0m : ins.CoverageCap;

        var bill = Billing.Calculate(v.Doctor!.Specialty!.ConsultationFee,
            v.Items.Select(i => (i.Medicine!.UnitPrice, IsOutOfStockOrExternal(v, i) ? 0 : i.Quantity)),
            effectiveRate, effectiveCap);
        var appointment = v.Ticket?.Appointment;
        var deposit = appointment?.DepositStatus == AppointmentDepositStatus.Paid
            ? DepositPolicy.Calculate(appointment.DepositAmount, bill.PatientPays)
            : (0m, 0m, bill.PatientPays);
        var depositApplied = deposit.Item1;
        var amountDue = deposit.Item3;
        if (req.AmountReceived < amountDue)
            return BadRequest(new { message = "Bệnh nhân chưa trả đủ số tiền." });

        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var uid);
        v.Invoice = new Invoice
        {
            ConsultationFee = bill.ConsultationFee, MedicineTotal = bill.MedicineTotal,
            TotalAmount = bill.TotalAmount, InsuranceCovered = bill.InsuranceCovered,
            PatientPays = bill.PatientPays, DepositApplied = depositApplied,
            DepositRefunded = deposit.Item2,
            PaidAt = QueueService.Now, CashierId = uid == 0 ? null : uid
        };
        if (appointment?.DepositStatus == AppointmentDepositStatus.Paid)
            appointment.DepositStatus = depositApplied == 0
                ? AppointmentDepositStatus.Refunded
                : depositApplied < appointment.DepositAmount
                    ? AppointmentDepositStatus.PartiallyRefunded
                    : AppointmentDepositStatus.Applied;
        v.IsPaid = true;
        await db.SaveChangesAsync();
        return Ok(new { receiptChange = req.AmountReceived - amountDue, visit = Dto(v) });
    }

    // ---- Duyệt yêu cầu đăng ký bảo hiểm từ quầy Lễ tân (hiệu lực 1 tháng)
    [HttpGet("insurance-requests")]
    public async Task<IActionResult> InsuranceRequests() =>
        Ok(await db.Patients.AsNoTracking()
            .Where(p => p.PendingInsuranceTypeId != null)
            .OrderBy(p => p.PendingInsuranceRequestedAt)
            .Select(p => new
            {
                patientId = p.Id,
                p.CardCode,
                p.FullName,
                p.Phone,
                currentInsurance = p.InsuranceType!.Name,
                p.CardExpiry,
                requestedInsuranceId = p.PendingInsuranceTypeId,
                requestedInsurance = p.PendingInsuranceType!.Name,
                requestedFee = p.PendingInsuranceType.MonthlyFee,
                requestedRate = p.PendingInsuranceType.CoverageRate,
                requestedCap = p.PendingInsuranceType.CoverageCap,
                p.PendingInsuranceRequestedAt
            }).ToListAsync());

    [HttpPost("insurance-requests/{patientId:int}/approve")]
    public async Task<IActionResult> ApproveInsurance(int patientId)
    {
        var p = await db.Patients.Include(x => x.PendingInsuranceType).FirstOrDefaultAsync(x => x.Id == patientId);
        if (p == null) return NotFound(new { message = "Không tìm thấy hồ sơ bệnh nhân." });
        if (p.PendingInsuranceTypeId == null || p.PendingInsuranceType == null)
            return BadRequest(new { message = "Bệnh nhân này không có yêu cầu đăng ký bảo hiểm chờ duyệt." });

        var pkgName = p.PendingInsuranceType.Name;
        var today = DateOnly.FromDateTime(QueueService.Now);
        var baseDate = p.InsuranceTypeId == p.PendingInsuranceTypeId.Value && p.CardExpiry != null && p.CardExpiry >= today
            ? p.CardExpiry.Value
            : today;
        p.InsuranceTypeId = p.PendingInsuranceTypeId.Value;
        p.CardExpiry = baseDate.AddMonths(1);
        p.PendingInsuranceTypeId = null;
        p.PendingInsuranceRequestedAt = null;
        await db.SaveChangesAsync();
        await queue.NotifyAsync(0);

        return Ok(new
        {
            message = $"Đã duyệt {pkgName} cho {p.FullName} ({p.CardCode}). Hiệu lực 1 tháng đến {p.CardExpiry:dd/MM/yyyy}.",
            cardExpiry = p.CardExpiry
        });
    }

    [HttpPost("insurance-requests/{patientId:int}/reject")]
    public async Task<IActionResult> RejectInsurance(int patientId)
    {
        var p = await db.Patients.Include(x => x.PendingInsuranceType).FirstOrDefaultAsync(x => x.Id == patientId);
        if (p == null) return NotFound(new { message = "Không tìm thấy hồ sơ bệnh nhân." });
        if (p.PendingInsuranceTypeId == null)
            return BadRequest(new { message = "Không có yêu cầu bảo hiểm chờ duyệt." });

        var pkgName = p.PendingInsuranceType?.Name ?? "bảo hiểm";
        p.PendingInsuranceTypeId = null;
        p.PendingInsuranceRequestedAt = null;
        await db.SaveChangesAsync();
        await queue.NotifyAsync(0);

        return Ok(new { message = $"Đã từ chối yêu cầu đăng ký {pkgName} của {p.FullName} ({p.CardCode})." });
    }
}
