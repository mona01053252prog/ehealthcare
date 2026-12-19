using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using EHealthCare.Api.Data;
using EHealthCare.Api.Models;
using EHealthCare.Api.Services;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

namespace EHealthCare.Api.Controllers;

public record LoginRequest(string Username, string Password);

[ApiController, Route("api/auth")]
public class AuthController(AppDbContext db, IConfiguration cfg, LoginLockout lockout) : ControllerBase
{
    // Cổng bệnh nhân: mã bệnh nhân + PIN 6 số (mã định danh không phải mật khẩu)
    [HttpPost("patient-login")]
    public async Task<IActionResult> PatientLogin(PatientLoginRequest req)
    {
        var raw = req.CardCode ?? "";
        var candidates = PatientCodeGenerator.LookupCandidates(raw);
        var key = candidates.Count > 0 ? candidates[0] : raw.Trim().ToUpperInvariant();
        var now = DateTime.UtcNow;
        if (lockout.IsLocked(key, now, out var wait))
            return StatusCode(429, new
            {
                message = $"Nhập sai nhiều lần. Vui lòng thử lại sau {Math.Ceiling(wait.TotalMinutes)} phút hoặc nhờ tiếp tân hỗ trợ."
            });

        Patient? patient = null;
        foreach (var c in candidates)
        {
            patient = await db.Patients.FirstOrDefaultAsync(p => p.CardCode == c);
            if (patient != null) break;
        }
        if (patient == null || !PatientPin.IsValidFormat(req.Pin) || !PatientPin.Verify(patient, req.Pin))
        {
            lockout.RecordFailure(key, now);
            return Unauthorized(new { message = "Sai mã bệnh nhân hoặc PIN." });
        }
        lockout.Clear(key);
        if (string.IsNullOrEmpty(patient.PinHash))
        {
            patient.PinHash = PatientPin.Hash(patient, req.Pin);
            await db.SaveChangesAsync();
        }

        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, patient.Id.ToString()),
            new(ClaimTypes.Name, patient.FullName),
            new(ClaimTypes.Role, "Patient"),
            new("patientId", patient.Id.ToString()),
        };
        var signingKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(cfg["Jwt:Key"]!));
        var token = new JwtSecurityToken(cfg["Jwt:Issuer"], cfg["Jwt:Issuer"], claims,
            expires: DateTime.UtcNow.AddHours(4),
            signingCredentials: new SigningCredentials(signingKey, SecurityAlgorithms.HmacSha256));
        return Ok(new
        {
            token = new JwtSecurityTokenHandler().WriteToken(token),
            patient = new { patientId = patient.Id, patient.CardCode, patient.FullName }
        });
    }

    [HttpPost("login")]
    public async Task<IActionResult> Login(LoginRequest req)
    {
        var user = await db.Users.Include(u => u.Doctor).FirstOrDefaultAsync(u => u.Username == req.Username);
        if (user == null ||
            new PasswordHasher<AppUser>().VerifyHashedPassword(user, user.PasswordHash, req.Password)
                == PasswordVerificationResult.Failed)
            return Unauthorized(new { message = "Sai tên đăng nhập hoặc mật khẩu." });

        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new(ClaimTypes.Name, user.FullName),
            new(ClaimTypes.Role, user.Role.ToString()),
        };
        if (user.DoctorId != null) claims.Add(new Claim("doctorId", user.DoctorId.Value.ToString()));

        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(cfg["Jwt:Key"]!));
        var token = new JwtSecurityToken(cfg["Jwt:Issuer"], cfg["Jwt:Issuer"], claims,
            expires: DateTime.UtcNow.AddHours(12),
            signingCredentials: new SigningCredentials(key, SecurityAlgorithms.HmacSha256));
        return Ok(new
        {
            token = new JwtSecurityTokenHandler().WriteToken(token),
            user = new
            {
                user.Id, user.FullName, role = user.Role.ToString(), user.DoctorId,
                doctorName = user.Doctor?.FullName, room = user.Doctor?.Room
            }
        });
    }
}

public record IssueTicketRequest(string CardCode, int DoctorId);

/// <summary>Phân hệ đăng ký khám (máy cảm ứng + máy quét thẻ). Không cần đăng nhập, bệnh nhân dùng thẻ.</summary>
[ApiController, Route("api/kiosk")]
public class KioskController(AppDbContext db, QueueService queue) : ControllerBase
{
    // UC01 – FR-01, FR-02
    [HttpGet("card/{code}")]
    public async Task<IActionResult> ScanCard(string code)
    {
        var candidates = PatientCodeGenerator.LookupCandidates(code);
        if (candidates.Count == 0)
            return BadRequest(new { message = "Mã bệnh nhân không hợp lệ." });
        var patients = db.Patients.AsNoTracking().Include(x => x.InsuranceType);
        var p = await patients.FirstOrDefaultAsync(x => x.CardCode == candidates[0]);
        if (p == null && candidates.Count > 1)
            p = await patients.FirstOrDefaultAsync(x => x.CardCode == candidates[1]);
        if (p == null)
            return NotFound(new { message = "Thẻ không tồn tại. Vui lòng liên hệ quầy hỗ trợ." });
        var today = DateOnly.FromDateTime(QueueService.Now);
        if (p.CardExpiry != null && p.CardExpiry < today)
            return BadRequest(new { message = "Thẻ đã hết hiệu lực. Vui lòng liên hệ quầy hỗ trợ." });

        var existing = await db.QueueTickets.AsNoTracking()
            .Where(t => t.PatientId == p.Id
                && (t.Status == TicketStatus.Waiting || t.Status == TicketStatus.InProgress))
            .OrderByDescending(t => t.Status == TicketStatus.InProgress)
            .Select(t => new { t.Id, t.Number, status = t.Status.ToString(), DoctorName = t.Doctor!.FullName, t.Doctor.Room })
            .FirstOrDefaultAsync();

        return Ok(new
        {
            patientId = p.Id,
            p.CardCode,
            p.FullName,
            greeting = Greeting.For(p, today),
            insurance = p.InsuranceType!.Name,
            waitingTicket = existing
        });
    }

    // UC02 – FR-03
    [HttpGet("specialties")]
    public async Task<IActionResult> Specialties() =>
        Ok(await db.Specialties.AsNoTracking().OrderBy(s => s.Name)
            .Select(s => new { s.Id, s.Name, s.ConsultationFee }).ToListAsync());

    // UC03 – FR-04
    [HttpGet("specialties/{id:int}/doctors")]
    public async Task<IActionResult> Doctors(int id) => Ok(await queue.BoardAsync(id));

    // UC03 – FR-05
    [HttpPost("tickets")]
    public async Task<IActionResult> Issue(IssueTicketRequest req)
    {
        var candidates = PatientCodeGenerator.LookupCandidates(req.CardCode);
        if (candidates.Count == 0)
            return BadRequest(new { message = "Mã bệnh nhân không hợp lệ." });
        var patient = await db.Patients.FirstOrDefaultAsync(p => p.CardCode == candidates[0]);
        if (patient == null && candidates.Count > 1)
            patient = await db.Patients.FirstOrDefaultAsync(p => p.CardCode == candidates[1]);
        if (patient == null) return NotFound(new { message = "Thẻ không tồn tại." });
        var today = DateOnly.FromDateTime(QueueService.Now);
        if (patient.CardExpiry != null && patient.CardExpiry < today)
            return BadRequest(new { message = "Thẻ đã hết hiệu lực." });

        var result = await queue.IssueTicketAsync(patient.Id, req.DoctorId);
        if (result.Conflict) return Conflict(new { message = result.Error, ticket = result.Existing });
        if (result.Error != null)
            return result.Error.StartsWith("Hệ thống", StringComparison.Ordinal)
                ? StatusCode(503, new { message = result.Error })
                : BadRequest(new { message = result.Error });
        return Ok(result.Ticket);
    }
}

/// <summary>Màn hình số đang gọi đặt tại phòng khám (mở rộng dự kiến).</summary>
[ApiController, Route("api/display")]
public class DisplayController(QueueService queue) : ControllerBase
{
    [HttpGet("board")]
    public async Task<IActionResult> Board() => Ok(await queue.BoardAsync());
}
