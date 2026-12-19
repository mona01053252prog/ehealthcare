using System.Security.Claims;
using EHealthCare.Api.Data;
using EHealthCare.Api.Models;
using EHealthCare.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EHealthCare.Api.Controllers;

[ApiController, Route("api/dashboard"), Authorize(Roles = "Admin,Doctor,Cashier,Reception")]
public class DashboardController(AppDbContext db, QueueService queue) : ControllerBase
{
    [HttpGet("summary")]
    public async Task<IActionResult> Summary()
    {
        var today = DateOnly.FromDateTime(QueueService.Now);
        var start = today.ToDateTime(TimeOnly.MinValue);
        var end = start.AddDays(1);
        var visitsToday = db.MedicalVisits.AsNoTracking().Where(v => v.VisitDate >= start && v.VisitDate < end);
        var activeVisits = visitsToday;
        int? doctorIdFilter = null;

        if (User.IsInRole(nameof(UserRole.Doctor)))
        {
            var doctorId = int.TryParse(User.FindFirstValue("doctorId"), out var parsed) ? parsed : 0;
            doctorIdFilter = doctorId;
            activeVisits = activeVisits.Where(v => v.DoctorId == doctorId);
        }

        var activeBoard = await queue.BoardAsync();
        if (doctorIdFilter.HasValue)
            activeBoard = activeBoard.Where(item => item.DoctorId == doctorIdFilter.Value).ToList();
        var unpaidVisits = db.MedicalVisits.AsNoTracking().Where(v => !v.IsPaid);
        if (doctorIdFilter.HasValue)
            unpaidVisits = unpaidVisits.Where(v => v.DoctorId == doctorIdFilter.Value);

        var specialties = await activeVisits.GroupBy(v => v.Doctor!.Specialty!.Name)
            .Select(g => new { name = g.Key, visits = g.Count() })
            .OrderByDescending(g => g.visits).ThenBy(g => g.name).ToListAsync();
        var recentVisits = await activeVisits.OrderByDescending(v => v.VisitDate).Take(8)
            .Select(v => new
            {
                v.Code, v.VisitDate, specialty = v.Doctor!.Specialty!.Name,
                status = v.IsPaid ? "Hoàn tất" : v.DispensedAt != null ? "Đã phát thuốc" : "Chờ xử lý"
            }).ToListAsync();
        var revenue = await db.Invoices.AsNoTracking()
            .Where(i => i.PaidAt >= start && i.PaidAt < end)
            .SumAsync(i => (decimal?)i.PatientPays) ?? 0;

        return Ok(new
        {
            date = today,
            visitsToday = await activeVisits.CountAsync(),
            patients = await db.Patients.CountAsync(),
            unpaidVisits = await unpaidVisits.CountAsync(),
            revenueToday = revenue,
            specialties,
            recentVisits,
            waitingNow = activeBoard.Sum(item => item.WaitingCount),
            inProgressNow = activeBoard.Count(item => item.CurrentNumber.HasValue)
        });
    }
}
