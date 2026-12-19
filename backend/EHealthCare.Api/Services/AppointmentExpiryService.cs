using EHealthCare.Api.Data;
using EHealthCare.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace EHealthCare.Api.Services;

public static class AppointmentExpiry
{
    public static DateTime EndAt(DateOnly dutyDate, TimeOnly start, TimeOnly end)
    {
        var endDate = end <= start ? dutyDate.AddDays(1) : dutyDate;
        return endDate.ToDateTime(end);
    }

    public static async Task<int> ExpireDueAsync(AppDbContext db, DateTime now, CancellationToken cancellationToken = default)
    {
        var today = DateOnly.FromDateTime(now);
        var pending = await db.Appointments
            .Include(a => a.Shift).Include(a => a.Doctor)
            .Where(a => a.Status == AppointmentStatus.Confirmed && a.AppointmentDate <= today)
            .ToListAsync(cancellationToken);
        var due = pending.Where(a => now >= EndAt(a.AppointmentDate, a.Shift!.StartTime, a.Shift.EndTime)).ToList();
        var expiredCount = 0;
        foreach (var appointment in due)
        {
            await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
            await CapacityService.LockSpecialtyAsync(db, appointment.Doctor!.SpecialtyId, cancellationToken);
            await db.Entry(appointment).ReloadAsync(cancellationToken);
            if (appointment.Status != AppointmentStatus.Confirmed
                || now < EndAt(appointment.AppointmentDate, appointment.Shift!.StartTime, appointment.Shift.EndTime))
                continue;

            appointment.Status = AppointmentStatus.NoShow;
            if (appointment.DepositStatus == AppointmentDepositStatus.Paid)
                appointment.DepositStatus = AppointmentDepositStatus.Forfeited;
            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            expiredCount++;
        }
        return expiredCount;
    }
}

public sealed class AppointmentExpiryService(IServiceScopeFactory scopeFactory, ILogger<AppointmentExpiryService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(1));
        do
        {
            try
            {
                using var scope = scopeFactory.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                var expired = await AppointmentExpiry.ExpireDueAsync(db, QueueService.Now, stoppingToken);
                if (expired > 0) logger.LogInformation("Marked {Count} unvisited appointments as no-shows.", expired);
                var queueCarryover = scope.ServiceProvider.GetRequiredService<QueueCarryoverService>();
                var transferred = await queueCarryover.TransferWaitingAsync(QueueService.Now, stoppingToken);
                if (transferred > 0) logger.LogInformation("Transferred {Count} unexamined queue tickets to on-duty doctors.", transferred);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Appointment expiry and queue carryover cycle failed; it will retry.");
            }
        }
        while (await timer.WaitForNextTickAsync(stoppingToken));
    }
}
