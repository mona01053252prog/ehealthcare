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
public class CashierController(AppDbContext db) : ControllerBase
{
    IQueryable<MedicalVisit> Full() => db.MedicalVisits
        .Include(v => v.Patient!).ThenInclude(p => p.InsuranceType)
        .Include(v => v.Doctor!).ThenInclude(d => d.Specialty)
        .Include(v => v.Items).ThenInclude(i => i.Medicine)
        .Include(v => v.Invoice);

    static object Dto(MedicalVisit v)
    {
        var ins = v.Patient!.InsuranceType!;
        var bill = Billing.Calculate(v.Doctor!.Specialty!.ConsultationFee,
            v.Items.Select(i => (i.Medicine!.UnitPrice, i.Quantity)), ins.CoverageRate, ins.CoverageCap);
        return new
        {
            v.Id, v.Code, v.VisitDate, v.Diagnosis, v.IsPaid, v.DispensedAt,
            patient = new { v.Patient.FullName, v.Patient.CardCode, insurance = ins.Name,
                ins.CoverageRate, ins.CoverageCap },
            doctor = v.Doctor.FullName, specialty = v.Doctor.Specialty.Name,
            items = v.Items.Select(i => new
            {
                medicine = i.Medicine!.Name, unit = i.Medicine.Unit, i.Medicine.UnitPrice,
                i.Morning, i.Noon, i.Afternoon, i.Evening, mealTiming = i.MealTiming.ToString(), i.Quantity,
                amount = i.Medicine.UnitPrice * i.Quantity
            }),
            bill,
            invoice = v.Invoice == null ? null : new
            {
                v.Invoice.Id, v.Invoice.ConsultationFee, v.Invoice.MedicineTotal, v.Invoice.TotalAmount,
                v.Invoice.InsuranceCovered, v.Invoice.PatientPays, v.Invoice.PaidAt
            }
        };
    }

    // UC07 – FR-09: tra theo mã phiếu hoặc mã thẻ (quét thẻ)
    [HttpGet("visits/lookup")]
    public async Task<IActionResult> Lookup([FromQuery] string code)
    {
        code = (code ?? "").Trim();
        var v = await Full().FirstOrDefaultAsync(x => x.Code == code);
        if (v == null)
            v = await Full().Where(x => x.Patient!.CardCode == code && !x.IsPaid)
                .OrderByDescending(x => x.VisitDate).FirstOrDefaultAsync();
        if (v == null)
            v = await Full().Where(x => x.Patient!.CardCode == code)
                .OrderByDescending(x => x.VisitDate).FirstOrDefaultAsync();
        if (v == null) return NotFound(new { message = "Không tìm thấy phiếu khám. Kiểm tra lại mã phiếu hoặc thẻ." });
        return Ok(Dto(v));
    }

    [HttpGet("visits/pending")]
    public async Task<IActionResult> Pending() =>
        Ok(await db.MedicalVisits.AsNoTracking().Where(v => !v.IsPaid).OrderBy(v => v.VisitDate)
            .Select(v => new { v.Id, v.Code, v.VisitDate, patient = v.Patient!.FullName, doctor = v.Doctor!.FullName })
            .ToListAsync());

    // UC07: xác nhận phát thuốc
    [HttpPost("visits/{id:int}/dispense")]
    public async Task<IActionResult> Dispense(int id)
    {
        var v = await db.MedicalVisits.FirstOrDefaultAsync(x => x.Id == id);
        if (v == null) return NotFound();
        if (v.IsPaid) return Conflict(new { message = "Phiếu đã thanh toán, không xử lý lại." });
        v.DispensedAt ??= QueueService.Now;
        await db.SaveChangesAsync();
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
        var bill = Billing.Calculate(v.Doctor!.Specialty!.ConsultationFee,
            v.Items.Select(i => (i.Medicine!.UnitPrice, i.Quantity)), ins.CoverageRate, ins.CoverageCap);
        if (req.AmountReceived < bill.PatientPays)
            return BadRequest(new { message = "Bệnh nhân chưa trả đủ số tiền." });

        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var uid);
        v.Invoice = new Invoice
        {
            ConsultationFee = bill.ConsultationFee, MedicineTotal = bill.MedicineTotal,
            TotalAmount = bill.TotalAmount, InsuranceCovered = bill.InsuranceCovered,
            PatientPays = bill.PatientPays, PaidAt = QueueService.Now, CashierId = uid == 0 ? null : uid
        };
        v.IsPaid = true;
        await db.SaveChangesAsync();
        return Ok(new { receiptChange = req.AmountReceived - bill.PatientPays, visit = Dto(v) });
    }
}
