using EHealthCare.Api.Data;
using EHealthCare.Api.Models;
using EHealthCare.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EHealthCare.Api.Controllers;

public record SpecialtyDto(string Name, decimal ConsultationFee);
public record DoctorDto(string FullName, int SpecialtyId, string Room);
public record ShiftDto(string Name, TimeOnly StartTime, TimeOnly EndTime);
public record ScheduleDto(int DoctorId, int ShiftId, DateOnly Date);
public record InsuranceDto(string Name, decimal MonthlyFee, decimal CoverageRate, decimal CoverageCap);
public record MedicineDto(string Name, string Unit, decimal UnitPrice);
public record HealthDto(string BloodType, Rh Rh, decimal WeightKg, decimal HeightCm, int HeartRate);
public record PatientDto(string CardCode, string FullName, DateOnly DateOfBirth, Gender Gender, string Address,
    string Phone, string FamilyPhone, int InsuranceTypeId, DateOnly? CardExpiry, HealthDto? Health);
public record UserDto(string Username, string? Password, string FullName, UserRole Role, int? DoctorId);

[ApiController, Route("api/admin"), Authorize(Roles = "Admin")]
public class AdminController(AppDbContext db) : ControllerBase
{
    const string InUse = "Dữ liệu đang được sử dụng ở nơi khác nên không thể xóa.";

    async Task<IActionResult> Remove<T>(T? entity) where T : class
    {
        if (entity == null) return NotFound();
        db.Remove(entity);
        try { await db.SaveChangesAsync(); }
        catch (DbUpdateException) { return Conflict(new { message = InUse }); }
        return NoContent();
    }

    // ---- Chuyên khoa (UC09)
    [HttpGet("specialties")]
    public async Task<IActionResult> Specialties() =>
        Ok(await db.Specialties.AsNoTracking().OrderBy(x => x.Name).ToListAsync());

    [HttpPost("specialties")]
    public async Task<IActionResult> AddSpecialty(SpecialtyDto d)
    {
        if (string.IsNullOrWhiteSpace(d.Name) || d.ConsultationFee < 0) return BadRequest(new { message = "Dữ liệu không hợp lệ." });
        var e = new Specialty { Name = d.Name.Trim(), ConsultationFee = d.ConsultationFee };
        db.Specialties.Add(e); await db.SaveChangesAsync(); return Ok(e);
    }

    [HttpPut("specialties/{id:int}")]
    public async Task<IActionResult> EditSpecialty(int id, SpecialtyDto d)
    {
        var e = await db.Specialties.FindAsync(id); if (e == null) return NotFound();
        if (string.IsNullOrWhiteSpace(d.Name) || d.ConsultationFee < 0) return BadRequest(new { message = "Dữ liệu không hợp lệ." });
        e.Name = d.Name.Trim(); e.ConsultationFee = d.ConsultationFee; await db.SaveChangesAsync(); return Ok(e);
    }

    [HttpDelete("specialties/{id:int}")]
    public async Task<IActionResult> DelSpecialty(int id) => await Remove(await db.Specialties.FindAsync(id));

    // ---- Bác sĩ
    [HttpGet("doctors")]
    public async Task<IActionResult> Doctors() =>
        Ok(await db.Doctors.AsNoTracking().OrderBy(x => x.FullName)
            .Select(x => new { x.Id, x.FullName, x.SpecialtyId, specialty = x.Specialty!.Name, x.Room }).ToListAsync());

    [HttpPost("doctors")]
    public async Task<IActionResult> AddDoctor(DoctorDto d)
    {
        if (string.IsNullOrWhiteSpace(d.FullName) || !await db.Specialties.AnyAsync(s => s.Id == d.SpecialtyId))
            return BadRequest(new { message = "Dữ liệu không hợp lệ." });
        var e = new Doctor { FullName = d.FullName.Trim(), SpecialtyId = d.SpecialtyId, Room = d.Room ?? "" };
        db.Doctors.Add(e); await db.SaveChangesAsync(); return Ok(new { e.Id });
    }

    [HttpPut("doctors/{id:int}")]
    public async Task<IActionResult> EditDoctor(int id, DoctorDto d)
    {
        var e = await db.Doctors.FindAsync(id); if (e == null) return NotFound();
        if (string.IsNullOrWhiteSpace(d.FullName) || !await db.Specialties.AnyAsync(s => s.Id == d.SpecialtyId))
            return BadRequest(new { message = "Dữ liệu không hợp lệ." });
        e.FullName = d.FullName.Trim(); e.SpecialtyId = d.SpecialtyId; e.Room = d.Room ?? ""; await db.SaveChangesAsync();
        return Ok(new { e.Id });
    }

    [HttpDelete("doctors/{id:int}")]
    public async Task<IActionResult> DelDoctor(int id) => await Remove(await db.Doctors.FindAsync(id));

    // ---- Ca trực (UC10)
    [HttpGet("shifts")]
    public async Task<IActionResult> Shifts() =>
        Ok(await db.Shifts.AsNoTracking().OrderBy(x => x.StartTime).ToListAsync());

    async Task<string?> ValidateShift(ShiftDto d, int? selfId)
    {
        if (string.IsNullOrWhiteSpace(d.Name)) return "Tên ca không được trống.";
        if (d.StartTime == d.EndTime) return "Giờ bắt đầu và kết thúc không được trùng nhau.";
        var cand = new Shift { StartTime = d.StartTime, EndTime = d.EndTime };
        foreach (var s in await db.Shifts.AsNoTracking().Where(s => s.Id != selfId).ToListAsync())
            if (ShiftClock.Overlaps(cand, s)) return $"Ca trùng giờ với ca \"{s.Name}\".";
        return null;
    }

    [HttpPost("shifts")]
    public async Task<IActionResult> AddShift(ShiftDto d)
    {
        if (await ValidateShift(d, null) is { } err) return BadRequest(new { message = err });
        var e = new Shift { Name = d.Name.Trim(), StartTime = d.StartTime, EndTime = d.EndTime };
        db.Shifts.Add(e); await db.SaveChangesAsync(); return Ok(e);
    }

    [HttpPut("shifts/{id:int}")]
    public async Task<IActionResult> EditShift(int id, ShiftDto d)
    {
        var e = await db.Shifts.FindAsync(id); if (e == null) return NotFound();
        if (await ValidateShift(d, id) is { } err) return BadRequest(new { message = err });
        e.Name = d.Name.Trim(); e.StartTime = d.StartTime; e.EndTime = d.EndTime;
        await db.SaveChangesAsync(); return Ok(e);
    }

    [HttpDelete("shifts/{id:int}")]
    public async Task<IActionResult> DelShift(int id) => await Remove(await db.Shifts.FindAsync(id));

    // ---- Lịch trực
    [HttpGet("schedules")]
    public async Task<IActionResult> Schedules([FromQuery] DateOnly? from, [FromQuery] DateOnly? to)
    {
        var f = from ?? DateOnly.FromDateTime(DateTime.Now);
        var t = to ?? f.AddDays(14);
        return Ok(await db.DutySchedules.AsNoTracking().Where(s => s.Date >= f && s.Date <= t)
            .OrderBy(s => s.Date).ThenBy(s => s.Shift!.StartTime)
            .Select(s => new { s.Id, s.Date, s.DoctorId, doctor = s.Doctor!.FullName, s.ShiftId, shift = s.Shift!.Name })
            .ToListAsync());
    }

    [HttpPost("schedules")]
    public async Task<IActionResult> AddSchedule(ScheduleDto d)
    {
        if (!await db.Doctors.AnyAsync(x => x.Id == d.DoctorId) || !await db.Shifts.AnyAsync(x => x.Id == d.ShiftId))
            return BadRequest(new { message = "Dữ liệu không hợp lệ." });
        if (await db.DutySchedules.AnyAsync(s => s.DoctorId == d.DoctorId && s.ShiftId == d.ShiftId && s.Date == d.Date))
            return BadRequest(new { message = "Bác sĩ đã có lịch trực cùng ngày và ca." });
        var e = new DutySchedule { DoctorId = d.DoctorId, ShiftId = d.ShiftId, Date = d.Date };
        db.DutySchedules.Add(e); await db.SaveChangesAsync(); return Ok(new { e.Id });
    }

    [HttpDelete("schedules/{id:int}")]
    public async Task<IActionResult> DelSchedule(int id) => await Remove(await db.DutySchedules.FindAsync(id));

    // ---- Loại bảo hiểm (UC11)
    [HttpGet("insurance-types")]
    public async Task<IActionResult> Insurance() => Ok(await db.InsuranceTypes.AsNoTracking().ToListAsync());

    static string? ValidateIns(InsuranceDto d) =>
        string.IsNullOrWhiteSpace(d.Name) ? "Tên không được trống."
        : d.CoverageRate is < 0 or > 1 ? "Tỷ lệ chi trả phải trong khoảng 0–100%."
        : d.CoverageCap < 0 || d.MonthlyFee < 0 ? "Số tiền không hợp lệ." : null;

    [HttpPost("insurance-types")]
    public async Task<IActionResult> AddInsurance(InsuranceDto d)
    {
        if (ValidateIns(d) is { } err) return BadRequest(new { message = err });
        var e = new InsuranceType { Name = d.Name.Trim(), MonthlyFee = d.MonthlyFee, CoverageRate = d.CoverageRate, CoverageCap = d.CoverageCap };
        db.InsuranceTypes.Add(e); await db.SaveChangesAsync(); return Ok(e);
    }

    [HttpPut("insurance-types/{id:int}")]
    public async Task<IActionResult> EditInsurance(int id, InsuranceDto d)
    {
        var e = await db.InsuranceTypes.FindAsync(id); if (e == null) return NotFound();
        if (ValidateIns(d) is { } err) return BadRequest(new { message = err });
        e.Name = d.Name.Trim(); e.MonthlyFee = d.MonthlyFee; e.CoverageRate = d.CoverageRate; e.CoverageCap = d.CoverageCap;
        await db.SaveChangesAsync(); return Ok(e);
    }

    [HttpDelete("insurance-types/{id:int}")]
    public async Task<IActionResult> DelInsurance(int id) => await Remove(await db.InsuranceTypes.FindAsync(id));

    // ---- Thuốc (UC13)
    [HttpGet("medicines")]
    public async Task<IActionResult> Medicines() =>
        Ok(await db.Medicines.AsNoTracking().OrderBy(x => x.Name).ToListAsync());

    [HttpPost("medicines")]
    public async Task<IActionResult> AddMedicine(MedicineDto d)
    {
        if (string.IsNullOrWhiteSpace(d.Name) || d.UnitPrice < 0) return BadRequest(new { message = "Dữ liệu không hợp lệ." });
        var e = new Medicine { Name = d.Name.Trim(), Unit = d.Unit ?? "", UnitPrice = d.UnitPrice };
        db.Medicines.Add(e); await db.SaveChangesAsync(); return Ok(e);
    }

    [HttpPut("medicines/{id:int}")]
    public async Task<IActionResult> EditMedicine(int id, MedicineDto d)
    {
        var e = await db.Medicines.FindAsync(id); if (e == null) return NotFound();
        if (string.IsNullOrWhiteSpace(d.Name) || d.UnitPrice < 0) return BadRequest(new { message = "Dữ liệu không hợp lệ." });
        e.Name = d.Name.Trim(); e.Unit = d.Unit ?? ""; e.UnitPrice = d.UnitPrice; await db.SaveChangesAsync(); return Ok(e);
    }

    [HttpDelete("medicines/{id:int}")]
    public async Task<IActionResult> DelMedicine(int id)
    {
        if (await db.PrescriptionItems.AnyAsync(i => i.MedicineId == id))
            return Conflict(new { message = "Thuốc đã nằm trong đơn thuốc, không thể xóa." });
        return await Remove(await db.Medicines.FindAsync(id));
    }

    // ---- Bệnh nhân & thông tin y tế (UC12)
    [HttpGet("patients")]
    public async Task<IActionResult> Patients([FromQuery] string? q)
    {
        var query = db.Patients.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(q)) query = query.Where(p => p.FullName.Contains(q) || p.CardCode.Contains(q));
        return Ok(await query.OrderBy(p => p.FullName).Take(200).Select(p => new
        {
            p.Id, p.CardCode, p.FullName, p.DateOfBirth, gender = p.Gender.ToString(), p.Address, p.Phone,
            p.FamilyPhone, p.InsuranceTypeId, insurance = p.InsuranceType!.Name, p.CardExpiry
        }).ToListAsync());
    }

    [HttpGet("patients/{id:int}/health")]
    public async Task<IActionResult> Health(int id) =>
        Ok(await db.HealthRecords.AsNoTracking().Where(h => h.PatientId == id)
            .OrderByDescending(h => h.UpdatedOn).ThenByDescending(h => h.Id)
            .Select(h => new { h.Id, h.BloodType, rh = h.Rh.ToString(), h.WeightKg, h.HeightCm, h.HeartRate, h.UpdatedOn })
            .ToListAsync());

    static HealthRecord ToRecord(HealthDto h) => new()
    {
        BloodType = h.BloodType, Rh = h.Rh, WeightKg = h.WeightKg, HeightCm = h.HeightCm,
        HeartRate = h.HeartRate, UpdatedOn = DateOnly.FromDateTime(DateTime.Now)
    };

    [HttpPost("patients")]
    public async Task<IActionResult> AddPatient(PatientDto d)
    {
        if (string.IsNullOrWhiteSpace(d.CardCode) || string.IsNullOrWhiteSpace(d.FullName))
            return BadRequest(new { message = "Mã thẻ và họ tên là bắt buộc." });
        if (await db.Patients.AnyAsync(p => p.CardCode == d.CardCode.Trim()))
            return Conflict(new { message = "Mã thẻ đã tồn tại." });
        if (!await db.InsuranceTypes.AnyAsync(i => i.Id == d.InsuranceTypeId))
            return BadRequest(new { message = "Loại bảo hiểm không hợp lệ." });
        var e = new Patient
        {
            CardCode = d.CardCode.Trim(), FullName = d.FullName.Trim(), DateOfBirth = d.DateOfBirth, Gender = d.Gender,
            Address = d.Address ?? "", Phone = d.Phone ?? "", FamilyPhone = d.FamilyPhone ?? "",
            InsuranceTypeId = d.InsuranceTypeId, CardExpiry = d.CardExpiry
        };
        if (d.Health != null) e.HealthRecords.Add(ToRecord(d.Health));
        db.Patients.Add(e); await db.SaveChangesAsync(); return Ok(new { e.Id });
    }

    [HttpPut("patients/{id:int}")]
    public async Task<IActionResult> EditPatient(int id, PatientDto d)
    {
        var e = await db.Patients.FindAsync(id); if (e == null) return NotFound();
        if (await db.Patients.AnyAsync(p => p.CardCode == d.CardCode.Trim() && p.Id != id))
            return Conflict(new { message = "Mã thẻ đã tồn tại." });
        e.CardCode = d.CardCode.Trim(); e.FullName = d.FullName.Trim(); e.DateOfBirth = d.DateOfBirth; e.Gender = d.Gender;
        e.Address = d.Address ?? ""; e.Phone = d.Phone ?? ""; e.FamilyPhone = d.FamilyPhone ?? "";
        e.InsuranceTypeId = d.InsuranceTypeId; e.CardExpiry = d.CardExpiry;
        await db.SaveChangesAsync(); return Ok(new { e.Id });
    }

    // Mỗi lần cập nhật thêm một bản ghi mới, giữ bản cũ
    [HttpPost("patients/{id:int}/health")]
    public async Task<IActionResult> AddHealth(int id, HealthDto d)
    {
        if (!await db.Patients.AnyAsync(p => p.Id == id)) return NotFound();
        var r = ToRecord(d); r.PatientId = id;
        db.HealthRecords.Add(r); await db.SaveChangesAsync(); return Ok(new { r.Id });
    }

    // ---- Tài khoản
    [HttpGet("users")]
    public async Task<IActionResult> Users() =>
        Ok(await db.Users.AsNoTracking().OrderBy(u => u.Username)
            .Select(u => new { u.Id, u.Username, u.FullName, role = u.Role.ToString(), u.DoctorId }).ToListAsync());

    [HttpPost("users")]
    public async Task<IActionResult> AddUser(UserDto d)
    {
        if (string.IsNullOrWhiteSpace(d.Username) || string.IsNullOrWhiteSpace(d.Password) || d.Password.Length < 6)
            return BadRequest(new { message = "Tên đăng nhập và mật khẩu (tối thiểu 6 ký tự) là bắt buộc." });
        if (d.Role == UserRole.Doctor && (d.DoctorId == null || !await db.Doctors.AnyAsync(x => x.Id == d.DoctorId)))
            return BadRequest(new { message = "Tài khoản bác sĩ phải gắn với một bác sĩ." });
        if (await db.Users.AnyAsync(u => u.Username == d.Username.Trim()))
            return Conflict(new { message = "Tên đăng nhập đã tồn tại." });
        var u = new AppUser { Username = d.Username.Trim(), FullName = d.FullName, Role = d.Role,
            DoctorId = d.Role == UserRole.Doctor ? d.DoctorId : null };
        u.PasswordHash = new PasswordHasher<AppUser>().HashPassword(u, d.Password);
        db.Users.Add(u); await db.SaveChangesAsync(); return Ok(new { u.Id });
    }

    [HttpDelete("users/{id:int}")]
    public async Task<IActionResult> DelUser(int id) => await Remove(await db.Users.FindAsync(id));
}
