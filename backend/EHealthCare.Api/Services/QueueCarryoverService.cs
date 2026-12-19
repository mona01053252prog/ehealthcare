using EHealthCare.Api.Data;
using EHealthCare.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace EHealthCare.Api.Services;

public static class QueueCarryoverPolicy
{
    public static bool IsEligible(DateTime now, DateOnly dutyDate, TimeOnly shiftStart, TimeOnly shiftEnd)
    {
        var endedAt = AppointmentExpiry.EndAt(dutyDate, shiftStart, shiftEnd);
        return now >= endedAt && now - endedAt <= TimeSpan.FromHours(24);
    }
}

public sealed class QueueCarryoverService(AppDbContext db, QueueService queue)
{
    public async Task<int> TransferWaitingAsync(DateTime now, CancellationToken cancellationToken = default)
    {
        var activeShifts = await queue.ActiveShiftsAsync(now);
        if (activeShifts.Count == 0) return 0;

        var activeKeys = activeShifts.Select(s => (s.Shift.Id, s.DutyDate)).ToHashSet();
        var today = DateOnly.FromDateTime(now);
        var activeSchedules = await db.DutySchedules
            .Include(s => s.Doctor)
            .Where(s => s.Date >= today.AddDays(-1) && s.Date <= today.AddDays(1))
            .ToListAsync(cancellationToken);
        var destinations = activeSchedules
            .Where(s => activeKeys.Contains((s.ShiftId, s.Date)))
            .Select(s => new CarryoverDestination(s.DoctorId, s.Doctor!.SpecialtyId, s.ShiftId, s.Date))
            .ToList();

        var candidates = await db.QueueTickets
            .Include(t => t.Doctor).Include(t => t.Shift)
            .Where(t => t.Status == TicketStatus.Waiting || t.Status == TicketStatus.InProgress)
            .Where(t => t.DutyDate >= today.AddDays(-1) && t.DutyDate <= today)
            .Where(t => !db.MedicalVisits.Any(v => v.TicketId == t.Id))
            .OrderBy(t => t.IssuedAt)
            .ToListAsync(cancellationToken);

        var transferred = 0;
        var changedDoctors = new HashSet<int>();
        foreach (var source in candidates)
        {
            if (!QueueCarryoverPolicy.IsEligible(now, source.DutyDate,
                    source.Shift!.StartTime, source.Shift.EndTime))
                continue;
            if (activeKeys.Contains((source.ShiftId, source.DutyDate))) continue;
            var specialtyId = source.Doctor!.SpecialtyId;
            var possible = destinations.Where(d =>
                d.SpecialtyId == specialtyId && d.DoctorId != source.DoctorId).ToList();
            if (possible.Count == 0) continue;

            await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
            await CapacityService.LockSpecialtyAsync(db, specialtyId, cancellationToken);
            await db.Entry(source).ReloadAsync(cancellationToken);
            if (source.Status is not (TicketStatus.Waiting or TicketStatus.InProgress)
                || activeKeys.Contains((source.ShiftId, source.DutyDate))
                || !QueueCarryoverPolicy.IsEligible(now, source.DutyDate,
                    source.Shift!.StartTime, source.Shift.EndTime)
                || await db.MedicalVisits.AnyAsync(v => v.TicketId == source.Id, cancellationToken))
                continue;

            var specialty = await db.Specialties.AsNoTracking()
                .Where(s => s.Id == specialtyId)
                .Select(s => new { s.MaxPatientsPerDoctorPerShift })
                .SingleAsync(cancellationToken);

            CarryoverDestination? selected = null;
            var selectedLoad = int.MaxValue;
            foreach (var destination in possible)
            {
                var capacity = await CapacityService.GetSnapshotAsync(
                    db, specialtyId, destination.Date, destination.ShiftId,
                    cancellationToken: cancellationToken);
                if (capacity.TotalRemaining <= 0) continue;

                var doctorLoad = await db.QueueTickets.CountAsync(t =>
                    t.DoctorId == destination.DoctorId
                    && t.DutyDate == destination.Date
                    && t.ShiftId == destination.ShiftId
                    && t.Status != TicketStatus.Transferred, cancellationToken);
                doctorLoad += await db.Appointments.CountAsync(a =>
                    a.DoctorId == destination.DoctorId
                    && a.AppointmentDate == destination.Date
                    && a.ShiftId == destination.ShiftId
                    && a.Status == AppointmentStatus.Confirmed, cancellationToken);
                if (doctorLoad >= specialty.MaxPatientsPerDoctorPerShift || doctorLoad >= selectedLoad) continue;

                selected = destination;
                selectedLoad = doctorLoad;
            }

            if (selected == null) continue;

            var lastNumber = await db.QueueTickets
                .Where(t => t.DoctorId == selected.DoctorId && t.DutyDate == selected.Date && t.ShiftId == selected.ShiftId)
                .MaxAsync(t => (int?)t.Number, cancellationToken) ?? 0;
            var replacement = new QueueTicket
            {
                PatientId = source.PatientId,
                DoctorId = selected.DoctorId,
                ShiftId = selected.ShiftId,
                DutyDate = selected.Date,
                Number = lastNumber + 1,
                Status = TicketStatus.Waiting,
                IssuedAt = now
            };
            db.QueueTickets.Add(replacement);
            await db.SaveChangesAsync(cancellationToken);

            source.Status = TicketStatus.Transferred;
            source.TransferredToTicketId = replacement.Id;
            var appointment = await db.Appointments.FirstOrDefaultAsync(
                a => a.QueueTicketId == source.Id, cancellationToken);
            if (appointment != null) appointment.QueueTicketId = replacement.Id;

            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            changedDoctors.Add(source.DoctorId);
            changedDoctors.Add(selected.DoctorId);
            transferred++;
        }

        foreach (var doctorId in changedDoctors)
            await queue.NotifyAsync(doctorId);
        return transferred;
    }

    private sealed record CarryoverDestination(int DoctorId, int SpecialtyId, int ShiftId, DateOnly Date);
}
