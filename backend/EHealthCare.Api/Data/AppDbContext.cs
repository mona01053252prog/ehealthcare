using EHealthCare.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace EHealthCare.Api.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<InsuranceType> InsuranceTypes => Set<InsuranceType>();
    public DbSet<Patient> Patients => Set<Patient>();
    public DbSet<HealthRecord> HealthRecords => Set<HealthRecord>();
    public DbSet<Specialty> Specialties => Set<Specialty>();
    public DbSet<Doctor> Doctors => Set<Doctor>();
    public DbSet<Shift> Shifts => Set<Shift>();
    public DbSet<DutySchedule> DutySchedules => Set<DutySchedule>();
    public DbSet<QueueTicket> QueueTickets => Set<QueueTicket>();
    public DbSet<Appointment> Appointments => Set<Appointment>();
    public DbSet<MedicalVisit> MedicalVisits => Set<MedicalVisit>();
    public DbSet<Medicine> Medicines => Set<Medicine>();
    public DbSet<PrescriptionItem> PrescriptionItems => Set<PrescriptionItem>();
    public DbSet<Invoice> Invoices => Set<Invoice>();
    public DbSet<AppUser> Users => Set<AppUser>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<Patient>().HasIndex(x => x.CardCode).IsUnique();
        b.Entity<AppUser>().HasIndex(x => x.Username).IsUnique();
        b.Entity<MedicalVisit>().HasIndex(x => x.Code).IsUnique();
        b.Entity<Appointment>().HasIndex(x => x.Code).IsUnique();
        b.Entity<Appointment>().HasIndex(x => new { x.AppointmentDate, x.DoctorId, x.ShiftId, x.Status });
        b.Entity<Appointment>().HasIndex(x => x.QueueTicketId).IsUnique();
        b.Entity<Appointment>().Property(x => x.DepositAmount).HasPrecision(18, 2);
        b.Entity<Invoice>().Property(x => x.DepositApplied).HasPrecision(18, 2);
        b.Entity<Invoice>().Property(x => x.DepositRefunded).HasPrecision(18, 2);
        b.Entity<Specialty>().Property(x => x.MaxPatientsPerDoctorPerShift).HasDefaultValue(20);
        b.Entity<Specialty>().Property(x => x.OnlineCapacityPercent).HasDefaultValue(40);
        b.Entity<Medicine>().Property(x => x.StockQuantity).HasDefaultValue(100);
        b.Entity<Patient>().HasOne(p => p.PendingInsuranceType).WithMany()
            .HasForeignKey(p => p.PendingInsuranceTypeId);

        // NFR-04: số thứ tự không trùng (riêng theo bác sĩ + ca + ngày trực)
        b.Entity<QueueTicket>().HasIndex(x => new { x.DoctorId, x.DutyDate, x.ShiftId, x.Number }).IsUnique();
        b.Entity<DutySchedule>().HasIndex(x => new { x.DoctorId, x.Date, x.ShiftId }).IsUnique();

        b.Entity<MedicalVisit>().HasOne(x => x.Invoice).WithOne(x => x.MedicalVisit)
            .HasForeignKey<Invoice>(x => x.MedicalVisitId);
        b.Entity<Appointment>().HasOne(a => a.QueueTicket).WithOne(t => t.Appointment)
            .HasForeignKey<Appointment>(a => a.QueueTicketId);
        b.Entity<QueueTicket>().HasOne(t => t.TransferredToTicket).WithMany()
            .HasForeignKey(t => t.TransferredToTicketId);

        foreach (var p in b.Model.GetEntityTypes().SelectMany(e => e.GetProperties())
                     .Where(p => p.ClrType == typeof(decimal)))
            p.SetPrecision(18); // scale mặc định 2

        // Không cho xóa dây chuyền để bảo toàn dữ liệu lịch sử
        foreach (var fk in b.Model.GetEntityTypes().SelectMany(e => e.GetForeignKeys()))
            fk.DeleteBehavior = DeleteBehavior.Restrict;
        b.Entity<PrescriptionItem>().HasOne(x => x.MedicalVisit).WithMany(x => x.Items)
            .OnDelete(DeleteBehavior.Cascade);
        b.Entity<HealthRecord>().HasOne(x => x.Patient).WithMany(x => x.HealthRecords)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
