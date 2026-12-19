using EHealthCare.Api.Data;
using EHealthCare.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace EHealthCare.Api.Services;

public sealed record CapacitySnapshot(int TotalCapacity, int TotalUsed, int OnlineCapacity, int OnlineUsed)
{
    public int TotalRemaining => Math.Max(0, TotalCapacity - TotalUsed);
    public int OnlineRemaining => Math.Max(0, Math.Min(TotalCapacity - TotalUsed, OnlineCapacity - OnlineUsed));
}

public static class CapacityPolicy
{
    public static int OnlineLimit(int totalCapacity, int onlinePercent) =>
        (int)Math.Floor(totalCapacity * onlinePercent / 100m);
}

public static class CapacityService
{
    public static async Task LockSpecialtyAsync(AppDbContext db, int specialtyId, CancellationToken cancellationToken = default) =>
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT `Id` FROM `Specialties` WHERE `Id` = {specialtyId} FOR UPDATE",
            cancellationToken);

    public static async Task<CapacitySnapshot> GetSnapshotAsync(
        AppDbContext db,
        int specialtyId,
        DateOnly date,
        int shiftId,
        int? excludedAppointmentId = null,
        CancellationToken cancellationToken = default)
    {
        var specialty = await db.Specialties.AsNoTracking()
            .Where(s => s.Id == specialtyId)
            .Select(s => new { s.MaxPatientsPerDoctorPerShift, s.OnlineCapacityPercent })
            .SingleAsync(cancellationToken);
        var doctorCount = await db.DutySchedules.CountAsync(s =>
            s.Date == date && s.ShiftId == shiftId && s.Doctor!.SpecialtyId == specialtyId, cancellationToken);
        var totalCapacity = doctorCount * specialty.MaxPatientsPerDoctorPerShift;
        var totalTicketCount = await db.QueueTickets.CountAsync(t =>
            t.DutyDate == date && t.ShiftId == shiftId && t.Doctor!.SpecialtyId == specialtyId
            && t.Status != TicketStatus.Transferred, cancellationToken);
        var reservedAppointments = db.Appointments.Where(a =>
            a.AppointmentDate == date && a.ShiftId == shiftId && a.Doctor!.SpecialtyId == specialtyId
            && a.Status == AppointmentStatus.Confirmed);
        if (excludedAppointmentId != null)
            reservedAppointments = reservedAppointments.Where(a => a.Id != excludedAppointmentId.Value);

        var totalReserved = await reservedAppointments.CountAsync(cancellationToken);
        var onlineUsed = await db.Appointments.CountAsync(a =>
            a.AppointmentDate == date && a.ShiftId == shiftId && a.Doctor!.SpecialtyId == specialtyId
            && (a.Status == AppointmentStatus.Confirmed || a.Status == AppointmentStatus.CheckedIn), cancellationToken);

        return new CapacitySnapshot(
            totalCapacity,
            totalTicketCount + totalReserved,
            CapacityPolicy.OnlineLimit(totalCapacity, specialty.OnlineCapacityPercent),
            onlineUsed);
    }

    public static async Task<(int Used, int Limit)> GetDoctorUsageAsync(
        AppDbContext db,
        int doctorId,
        DateOnly date,
        int shiftId,
        int? excludedAppointmentId = null,
        CancellationToken cancellationToken = default)
    {
        var limit = await db.Doctors.Where(d => d.Id == doctorId)
            .Select(d => d.Specialty!.MaxPatientsPerDoctorPerShift)
            .SingleAsync(cancellationToken);
        var tickets = await db.QueueTickets.CountAsync(t =>
            t.DoctorId == doctorId && t.DutyDate == date && t.ShiftId == shiftId
            && t.Status != TicketStatus.Transferred, cancellationToken);
        var appointments = db.Appointments.Where(a =>
            a.DoctorId == doctorId && a.AppointmentDate == date && a.ShiftId == shiftId
            && a.Status == AppointmentStatus.Confirmed);
        if (excludedAppointmentId != null)
            appointments = appointments.Where(a => a.Id != excludedAppointmentId.Value);

        return (tickets + await appointments.CountAsync(cancellationToken), limit);
    }
}
