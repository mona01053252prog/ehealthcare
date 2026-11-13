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
public class AuthController(AppDbContext db, IConfiguration cfg) : ControllerBase
{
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
        code = code.Trim();
        var p = await db.Patients.AsNoTracking().Include(x => x.InsuranceType)
            .FirstOrDefaultAsync(x => x.CardCode == code);
        if (p == null)
            return NotFound(new { message = "Thẻ không tồn tại. Vui lòng liên hệ quầy hỗ trợ." });
        var today = DateOnly.FromDateTime(QueueService.Now);
        if (p.CardExpiry != null && p.CardExpiry < today)
            return BadRequest(new { message = "Thẻ đã hết hiệu lực. Vui lòng liên hệ quầy hỗ trợ." });

        var existing = await db.QueueTickets.AsNoTracking()
            .Where(t => t.PatientId == p.Id && t.Status == TicketStatus.Waiting)
            .Select(t => new { t.Id, t.Number, DoctorName = t.Doctor!.FullName, t.Doctor.Room })
            .FirstOrDefaultAsync();

        return Ok(new
        {
            patientId = p.Id,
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
        var patient = await db.Patients.FirstOrDefaultAsync(p => p.CardCode == req.CardCode.Trim());
        if (patient == null) return NotFound(new { message = "Thẻ không tồn tại." });
        var today = DateOnly.FromDateTime(QueueService.Now);
        if (patient.CardExpiry != null && patient.CardExpiry < today)
            return BadRequest(new { message = "Thẻ đã hết hiệu lực." });

        var already = await db.QueueTickets.Include(t => t.Doctor)
            .FirstOrDefaultAsync(t => t.PatientId == patient.Id && t.Status == TicketStatus.Waiting);
        if (already != null)
            return Conflict(new
            {
                message = $"Bạn đã có số {already.Number} đang chờ bác sĩ {already.Doctor!.FullName}.",
                ticket = new { already.Number, doctorName = already.Doctor.FullName, already.Doctor.Room }
            });

        for (var attempt = 0; attempt < 5; attempt++)
        {
            // Phải đang có ca trực chứa thời điểm hiện tại
            var slot = (await queue.BoardAsync()).FirstOrDefault(b => b.DoctorId == req.DoctorId);
            if (slot == null)
                return BadRequest(new { message = "Bác sĩ hiện không có ca trực. Vui lòng chọn bác sĩ khác." });

            var last = await db.QueueTickets
                .Where(t => t.DoctorId == slot.DoctorId && t.DutyDate == slot.DutyDate && t.ShiftId == slot.ShiftId)
                .MaxAsync(t => (int?)t.Number) ?? 0;
            var ticket = new QueueTicket
            {
                PatientId = patient.Id, DoctorId = slot.DoctorId, ShiftId = slot.ShiftId,
                DutyDate = slot.DutyDate, Number = last + 1, Status = TicketStatus.Waiting,
                IssuedAt = QueueService.Now
            };
            db.QueueTickets.Add(ticket);
            try
            {
                await db.SaveChangesAsync();
            }
            catch (DbUpdateException)
            {
                // Hai máy cùng lấy số: unique index chặn trùng, thử lại với số kế tiếp.
                db.Entry(ticket).State = EntityState.Detached;
                continue;
            }
            await queue.NotifyAsync(slot.DoctorId);
            var ahead = await db.QueueTickets.CountAsync(t => t.DoctorId == slot.DoctorId
                && t.DutyDate == slot.DutyDate && t.ShiftId == slot.ShiftId
                && t.Status == TicketStatus.Waiting && t.Number < ticket.Number);
            return Ok(new
            {
                number = ticket.Number, doctorName = slot.DoctorName, room = slot.Room,
                specialty = slot.SpecialtyName, shift = slot.ShiftName, peopleAhead = ahead,
                currentNumber = slot.CurrentNumber, issuedAt = ticket.IssuedAt
            });
        }
        return StatusCode(503, new { message = "Hệ thống đang bận, vui lòng thử lại." });
    }
}

/// <summary>Màn hình số đang gọi đặt tại phòng khám (mở rộng dự kiến).</summary>
[ApiController, Route("api/display")]
public class DisplayController(QueueService queue) : ControllerBase
{
    [HttpGet("board")]
    public async Task<IActionResult> Board() => Ok(await queue.BoardAsync());
}
