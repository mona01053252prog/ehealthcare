using EHealthCare.Api.Data;
using EHealthCare.Api.Models;
using EHealthCare.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EHealthCare.Api.Controllers;

public record ReceptionHealthDto(string BloodType, Rh Rh, decimal WeightKg, decimal HeightCm, int HeartRate,
    int? SystolicBloodPressure = null, int? DiastolicBloodPressure = null);
public record RegisterPatientDto(string FullName, DateOnly DateOfBirth, Gender Gender, string? Address, string? Phone,
    string? FamilyPhone, int InsuranceTypeId, DateOnly? CardExpiry, ReceptionHealthDto? Health);
public record ReceptionTicketDto(int PatientId, int DoctorId);
public record RequestInsuranceDto(int InsuranceTypeId);

[ApiController, Route("api/reception"), Authorize(Roles = "Admin,Reception")]
public class ReceptionController(AppDbContext db, QueueService queue, LoginLockout lockout) : ControllerBase
{
    static bool ValidHealth(ReceptionHealthDto? h) => h == null ||
        (!string.IsNullOrWhiteSpace(h.BloodType) && new[] { "O", "A", "B", "AB" }.Contains(h.BloodType)
            && Enum.IsDefined(h.Rh)
            && h.WeightKg is > 0 and <= 500
            && h.HeightCm is > 0 and <= 300
            && h.HeartRate is >= 20 and <= 250
            && ((h.SystolicBloodPressure == null && h.DiastolicBloodPressure == null)
                || (h.SystolicBloodPressure is >= 50 and <= 300
                    && h.DiastolicBloodPressure is >= 30 and <= 200
                    && h.SystolicBloodPressure > h.DiastolicBloodPressure)));
    static bool ValidPatient(RegisterPatientDto d) =>
        !string.IsNullOrWhiteSpace(d.FullName) && d.FullName.Trim().Length <= 150
        && d.DateOfBirth != default && d.DateOfBirth <= DateOnly.FromDateTime(QueueService.Now)
        && Enum.IsDefined(d.Gender) && (d.Address?.Length ?? 0) <= 300
        && (d.Phone?.Length ?? 0) <= 20 && (d.FamilyPhone?.Length ?? 0) <= 20;

    static HealthRecord ToRecord(ReceptionHealthDto health) => new()
    {
        BloodType = health.BloodType,
        Rh = health.Rh,
        WeightKg = health.WeightKg,
        HeightCm = health.HeightCm,
        HeartRate = health.HeartRate,
        SystolicBloodPressure = health.SystolicBloodPressure,
        DiastolicBloodPressure = health.DiastolicBloodPressure,
        UpdatedOn = DateOnly.FromDateTime(QueueService.Now)
    };

    [HttpGet("patients")]
    public async Task<IActionResult> Patients([FromQuery] string? q)
    {
        var query = db.Patients.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(q))
        {
            var search = q.Trim();
            var codeCandidates = PatientCodeGenerator.LookupCandidates(search);
            query = query.Where(p => p.FullName.Contains(search) || p.CardCode.Contains(search)
                || codeCandidates.Contains(p.CardCode)
                || p.Phone.Contains(search) || p.FamilyPhone.Contains(search));
        }

        return Ok(await query.OrderBy(p => p.FullName).Take(50)
            .Select(p => new
            {
                p.Id, p.CardCode, p.FullName, p.DateOfBirth, gender = p.Gender.ToString(),
                p.Phone, p.FamilyPhone, p.Address, p.CardExpiry,
                insurance = p.InsuranceType!.Name, p.InsuranceTypeId,
                pendingInsuranceTypeId = p.PendingInsuranceTypeId,
                pendingInsurance = p.PendingInsuranceType != null ? p.PendingInsuranceType.Name : null,
                pendingInsuranceRequestedAt = p.PendingInsuranceRequestedAt
            }).ToListAsync());
    }

    [HttpGet("patients/{id:int}")]
    public async Task<IActionResult> Patient(int id)
    {
        var p = await db.Patients.AsNoTracking()
            .Include(x => x.InsuranceType)
            .Include(x => x.PendingInsuranceType)
            .FirstOrDefaultAsync(x => x.Id == id);
        if (p == null) return NotFound();

        var health = await db.HealthRecords.AsNoTracking().Where(h => h.PatientId == id)
            .OrderByDescending(h => h.UpdatedOn).ThenByDescending(h => h.Id)
            .Select(h => new
            {
                h.Id, h.BloodType, rh = h.Rh.ToString(), h.WeightKg, h.HeightCm, h.HeartRate,
                h.SystolicBloodPressure, h.DiastolicBloodPressure, h.UpdatedOn
            })
            .ToListAsync();
        var visits = await db.MedicalVisits.AsNoTracking().Where(v => v.PatientId == id)
            .OrderByDescending(v => v.VisitDate).Take(30)
            .Select(v => new
            {
                v.Id, v.Code, v.VisitDate, v.Diagnosis, doctor = v.Doctor!.FullName,
                specialty = v.Doctor.Specialty!.Name, v.Advice, v.IsPaid, v.DispensedAt,
                items = v.Items.Select(i => new
                {
                    medicine = i.Medicine!.Name, unit = i.Medicine.Unit, i.Morning, i.Noon,
                    i.Afternoon, i.Evening, mealTiming = i.MealTiming.ToString(), i.Quantity,
                    i.IsExternalPurchase
                })
            }).ToListAsync();
        var activeTicket = await db.QueueTickets.AsNoTracking()
            .Where(t => t.PatientId == id && (t.Status == TicketStatus.Waiting || t.Status == TicketStatus.InProgress))
            .OrderByDescending(t => t.Status == TicketStatus.InProgress)
            .Select(t => new { t.Number, status = t.Status.ToString(), doctor = t.Doctor!.FullName, t.Doctor.Room })
            .FirstOrDefaultAsync();

        return Ok(new
        {
            p.Id, p.CardCode, p.FullName, p.DateOfBirth, gender = p.Gender.ToString(),
            p.Address, p.Phone, p.FamilyPhone, p.CardExpiry,
            insurance = p.InsuranceType!.Name, p.InsuranceTypeId,
            pendingInsuranceTypeId = p.PendingInsuranceTypeId,
            pendingInsurance = p.PendingInsuranceType?.Name,
            pendingInsuranceRequestedAt = p.PendingInsuranceRequestedAt,
            health, visits, activeTicket
        });
    }

    [HttpPost("patients/{id:int}/health")]
    public async Task<IActionResult> AddHealthRecord(int id, ReceptionHealthDto health)
    {
        if (!await db.Patients.AnyAsync(p => p.Id == id)) return NotFound();
        if (!ValidHealth(health))
            return BadRequest(new { message = "Vui lòng nhập đủ các chỉ số sức khỏe hợp lệ." });

        var record = ToRecord(health);
        record.PatientId = id;
        db.HealthRecords.Add(record);
        await db.SaveChangesAsync();
        return Ok(new { record.Id });
    }

    [HttpPost("patients")]
    public async Task<IActionResult> RegisterPatient(RegisterPatientDto d)
    {
        if (!ValidPatient(d) || !ValidHealth(d.Health))
            return BadRequest(new { message = "Kiểm tra lại họ tên, ngày sinh, giới tính và các chỉ số sức khỏe." });

        // Mặc định mọi bệnh nhân mới là "Không có bảo hiểm" (0%). Nếu bệnh nhân nhờ Lễ tân đăng ký gói bảo hiểm có phí,
        // hệ thống tạo yêu cầu chờ Thu ngân duyệt (sau khi thu ngân duyệt mới kích hoạt 1 tháng).
        var noIns = await db.InsuranceTypes.AsNoTracking()
            .OrderBy(i => i.MonthlyFee).ThenBy(i => i.CoverageRate)
            .FirstOrDefaultAsync(i => i.MonthlyFee == 0 && i.CoverageRate == 0);
        var chosenIns = d.InsuranceTypeId > 0
            ? await db.InsuranceTypes.AsNoTracking().FirstOrDefaultAsync(i => i.Id == d.InsuranceTypeId)
            : noIns;
        if (chosenIns == null && noIns == null)
            return BadRequest(new { message = "Loại bảo hiểm không hợp lệ." });

        var activeInsId = noIns?.Id ?? chosenIns!.Id;
        int? pendingInsId = (chosenIns != null && chosenIns.MonthlyFee > 0 && noIns != null) ? chosenIns.Id : null;

        var fullName = d.FullName.Trim();
        var duplicate = await db.Patients.AsNoTracking()
            .Where(p => p.FullName == fullName && p.DateOfBirth == d.DateOfBirth
                || !string.IsNullOrWhiteSpace(d.Phone) && p.Phone == d.Phone.Trim())
            .Select(p => new { p.Id, p.CardCode, p.FullName, p.DateOfBirth, p.Phone })
            .FirstOrDefaultAsync();
        if (duplicate != null)
            return Conflict(new { message = "Có hồ sơ trùng tên/ngày sinh hoặc số điện thoại. Hãy tra cứu và chọn hồ sơ có sẵn.", patient = duplicate });

        var patient = new Patient
        {
            FullName = fullName,
            DateOfBirth = d.DateOfBirth,
            Gender = d.Gender,
            Address = d.Address?.Trim() ?? "",
            Phone = d.Phone?.Trim() ?? "",
            FamilyPhone = d.FamilyPhone?.Trim() ?? "",
            InsuranceTypeId = activeInsId,
            CardExpiry = null,
            PendingInsuranceTypeId = pendingInsId,
            PendingInsuranceRequestedAt = pendingInsId != null ? QueueService.Now : null
        };
        if (d.Health != null) patient.HealthRecords.Add(ToRecord(d.Health));
        if (!await PatientCodeGenerator.SaveWithGeneratedCodeAsync(db, patient))
            return StatusCode(503, new { message = "Không thể cấp mã bệnh nhân lúc này. Vui lòng thử lại." });
        if (pendingInsId != null) await queue.NotifyAsync(0);
        return CreatedAtAction(nameof(Patient), new { id = patient.Id }, new
        {
            patient.Id, patient.CardCode, patient.FullName,
            pendingInsuranceRequested = pendingInsId != null
        });
    }

    [HttpPut("patients/{id:int}")]
    public async Task<IActionResult> UpdatePatient(int id, RegisterPatientDto d)
    {
        var patient = await db.Patients.FindAsync(id);
        if (patient == null) return NotFound();
        if (!ValidPatient(d))
            return BadRequest(new { message = "Kiểm tra lại họ tên, ngày sinh và giới tính." });
        var phone = d.Phone?.Trim() ?? "";
        if (phone.Length > 0 && await db.Patients.AnyAsync(p => p.Id != id && p.Phone == phone))
            return Conflict(new { message = "Số điện thoại đã được dùng cho hồ sơ khác." });
        var fullName = d.FullName.Trim();
        if (await db.Patients.AnyAsync(p => p.Id != id && p.FullName == fullName && p.DateOfBirth == d.DateOfBirth))
            return Conflict(new { message = "Đã có bệnh nhân trùng họ tên và ngày sinh." });

        patient.FullName = fullName;
        patient.DateOfBirth = d.DateOfBirth;
        patient.Gender = d.Gender;
        patient.Address = d.Address?.Trim() ?? "";
        patient.Phone = phone;
        patient.FamilyPhone = d.FamilyPhone?.Trim() ?? "";
        await db.SaveChangesAsync();
        return NoContent();
    }

    /// <summary>Lễ tân gửi yêu cầu đăng ký / gia hạn gói bảo hiểm hộ bệnh nhân sang Thu ngân chờ duyệt (1 tháng).</summary>
    [HttpPost("patients/{id:int}/request-insurance")]
    public async Task<IActionResult> RequestInsurance(int id, RequestInsuranceDto req)
    {
        var patient = await db.Patients.FindAsync(id);
        if (patient == null) return NotFound(new { message = "Không tìm thấy hồ sơ bệnh nhân." });
        var pkg = await db.InsuranceTypes.AsNoTracking()
            .FirstOrDefaultAsync(i => i.Id == req.InsuranceTypeId && i.MonthlyFee > 0);
        if (pkg == null)
            return BadRequest(new { message = "Vui lòng chọn gói bảo hiểm có phí (Loại 1 hoặc Loại 2) để gửi yêu cầu duyệt." });

        patient.PendingInsuranceTypeId = pkg.Id;
        patient.PendingInsuranceRequestedAt = QueueService.Now;
        await db.SaveChangesAsync();
        await queue.NotifyAsync(0);
        return Ok(new
        {
            message = $"Đã gửi yêu cầu đăng ký {pkg.Name} ({pkg.MonthlyFee:N0}đ/tháng) cho {patient.CardCode} sang Thu ngân chờ duyệt.",
            pendingInsuranceTypeId = pkg.Id,
            pendingInsurance = pkg.Name
        });
    }

    // Bệnh nhân quên PIN: tiếp tân xác minh trực tiếp rồi đặt lại về PIN mặc định
    [HttpPost("patients/{id:int}/reset-pin")]
    public async Task<IActionResult> ResetPin(int id)
    {
        var patient = await db.Patients.FindAsync(id);
        if (patient == null) return NotFound();
        patient.PinHash = PatientPin.Hash(patient, PatientPin.Default);
        await db.SaveChangesAsync();
        foreach (var key in PatientCodeGenerator.LookupCandidates(patient.CardCode)) lockout.Clear(key);
        return Ok(new { message = $"Đã đặt lại PIN của {patient.CardCode} về mặc định.", defaultPin = PatientPin.Default });
    }

    [HttpGet("specialties")]
    public async Task<IActionResult> Specialties() =>
        Ok(await db.Specialties.AsNoTracking().OrderBy(s => s.Name)
            .Select(s => new { s.Id, s.Name, s.ConsultationFee }).ToListAsync());

    [HttpGet("insurance-types")]
    public async Task<IActionResult> InsuranceTypes() =>
        Ok(await db.InsuranceTypes.AsNoTracking().OrderBy(i => i.MonthlyFee).ThenBy(i => i.Name)
            .Select(i => new { i.Id, i.Name, i.MonthlyFee, i.CoverageRate, i.CoverageCap }).ToListAsync());

    [HttpGet("specialties/{id:int}/doctors")]
    public async Task<IActionResult> Doctors(int id) => Ok(await queue.BoardAsync(id));

    [HttpPost("tickets")]
    public async Task<IActionResult> IssueTicket(ReceptionTicketDto request)
    {
        var patient = await db.Patients.FirstOrDefaultAsync(p => p.Id == request.PatientId);
        if (patient == null) return NotFound(new { message = "Không tìm thấy hồ sơ bệnh nhân." });
        if (patient.CardExpiry != null && patient.CardExpiry < DateOnly.FromDateTime(QueueService.Now))
            return BadRequest(new { message = "Thẻ đã hết hiệu lực. Cập nhật hạn thẻ trước khi đăng ký." });

        var result = await queue.IssueTicketAsync(patient.Id, request.DoctorId);
        if (result.Conflict) return Conflict(new { message = result.Error, ticket = result.Existing });
        if (result.Error != null)
            return result.Error.StartsWith("Hệ thống", StringComparison.Ordinal)
                ? StatusCode(503, new { message = result.Error })
                : BadRequest(new { message = result.Error });
        return Ok(result.Ticket);
    }

    [HttpPost("appointments/{code}/check-in")]
    public async Task<IActionResult> CheckInAppointment(string code)
    {
        var appointment = await db.Appointments.Include(a => a.Patient)
            .FirstOrDefaultAsync(a => a.Code == code.Trim().ToUpperInvariant());
        if (appointment == null) return NotFound(new { message = "Không tìm thấy lịch hẹn." });
        if (appointment.Status != AppointmentStatus.Confirmed)
            return Conflict(new { message = $"Lịch hẹn đang ở trạng thái {appointment.Status}." });

        var now = QueueService.Now;
        if (appointment.Patient!.CardExpiry != null
            && appointment.Patient.CardExpiry < DateOnly.FromDateTime(now))
            return BadRequest(new { message = "Thẻ bảo hiểm đã hết hạn. Vui lòng cập nhật hồ sơ." });

        var activeShift = (await queue.ActiveShiftsAsync(now))
            .FirstOrDefault(s => s.DutyDate == appointment.AppointmentDate && s.Shift.Id == appointment.ShiftId);
        if (activeShift == null)
            return Conflict(new { message = "Chỉ có thể check-in trong ca trực đã đặt." });
        if (!await db.DutySchedules.AnyAsync(s => s.DoctorId == appointment.DoctorId
            && s.ShiftId == appointment.ShiftId && s.Date == appointment.AppointmentDate))
            return Conflict(new { message = "Lịch trực đã thay đổi. Vui lòng liên hệ tiếp tân." });

        var result = await queue.IssueTicketAsync(appointment.PatientId, appointment.DoctorId, appointment.Id);
        if (result.Conflict) return Conflict(new { message = result.Error, ticket = result.Existing });
        if (result.Error != null)
            return result.Error.StartsWith("Hệ thống", StringComparison.Ordinal)
                ? StatusCode(503, new { message = result.Error })
                : Conflict(new { message = result.Error });

        return Ok(new { appointment.Code, status = appointment.Status.ToString(), ticket = result.Ticket });
    }
}
