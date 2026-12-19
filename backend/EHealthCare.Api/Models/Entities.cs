using System.ComponentModel.DataAnnotations;

namespace EHealthCare.Api.Models;

public enum Gender { Male = 0, Female = 1 }
public enum Rh { Positive = 0, Negative = 1 }
public enum TicketStatus { Waiting = 0, InProgress = 1, Done = 2, Skipped = 3, Transferred = 4 }
public enum MealTiming { BeforeMeal = 0, AfterMeal = 1 }
public enum UserRole { Admin = 0, Doctor = 1, Cashier = 2, Reception = 3 }
public enum AppointmentStatus { Confirmed = 0, CheckedIn = 1, Expired = 2, Cancelled = 3, NoShow = 4 }
public enum AppointmentDepositStatus { Pending = 0, Paid = 1, Applied = 2, Refunded = 3, Forfeited = 4, PartiallyRefunded = 5 }

/// <summary>Loại bảo hiểm (loại 1, loại 2, ... thêm bằng dữ liệu).</summary>
public class InsuranceType
{
    public int Id { get; set; }
    [MaxLength(100)] public string Name { get; set; } = "";
    public decimal MonthlyFee { get; set; }
    /// <summary>Tỷ lệ chi trả 0..1 (0.5 = 50%).</summary>
    public decimal CoverageRate { get; set; }
    public decimal CoverageCap { get; set; }
}

/// <summary>Bệnh nhân gắn với thẻ bảo hiểm.</summary>
public class Patient
{
    public int Id { get; set; }
    [MaxLength(50)] public string CardCode { get; set; } = "";
    [MaxLength(150)] public string FullName { get; set; } = "";
    public DateOnly DateOfBirth { get; set; }
    public Gender Gender { get; set; }
    [MaxLength(300)] public string Address { get; set; } = "";
    [MaxLength(20)] public string Phone { get; set; } = "";
    [MaxLength(20)] public string FamilyPhone { get; set; } = "";
    public int InsuranceTypeId { get; set; }
    public InsuranceType? InsuranceType { get; set; }
    /// <summary>Hạn thẻ (null = không giới hạn).</summary>
    public DateOnly? CardExpiry { get; set; }
    /// <summary>Gói bảo hiểm đang chờ Thu ngân duyệt (khi đăng ký tại quầy Tiếp tân).</summary>
    public int? PendingInsuranceTypeId { get; set; }
    public InsuranceType? PendingInsuranceType { get; set; }
    public DateTime? PendingInsuranceRequestedAt { get; set; }
    /// <summary>Bản băm PIN 6 số đăng nhập cổng bệnh nhân (null = chưa cấp, dùng PIN mặc định).</summary>
    [MaxLength(200)] public string? PinHash { get; set; }
    public List<HealthRecord> HealthRecords { get; set; } = new();
}

/// <summary>Thông tin y tế, mỗi lần cập nhật thêm một bản ghi mới.</summary>
public class HealthRecord
{
    public int Id { get; set; }
    public int PatientId { get; set; }
    public Patient? Patient { get; set; }
    [MaxLength(5)] public string BloodType { get; set; } = "O";
    public Rh Rh { get; set; }
    public decimal WeightKg { get; set; }
    public decimal HeightCm { get; set; }
    public int HeartRate { get; set; }
    public int? SystolicBloodPressure { get; set; }
    public int? DiastolicBloodPressure { get; set; }
    public DateOnly UpdatedOn { get; set; }
}

public class Specialty
{
    public int Id { get; set; }
    [MaxLength(100)] public string Name { get; set; } = "";
    public decimal ConsultationFee { get; set; }
    public int MaxPatientsPerDoctorPerShift { get; set; } = 20;
    public int OnlineCapacityPercent { get; set; } = 40;
    public List<Doctor> Doctors { get; set; } = new();
}

public class Doctor
{
    public int Id { get; set; }
    [MaxLength(150)] public string FullName { get; set; } = "";
    public int SpecialtyId { get; set; }
    public Specialty? Specialty { get; set; }
    [MaxLength(30)] public string Room { get; set; } = "";
}

/// <summary>Ca trực cấu hình bằng dữ liệu. Ca có End &lt;= Start là ca qua đêm.</summary>
public class Shift
{
    public int Id { get; set; }
    [MaxLength(50)] public string Name { get; set; } = "";
    public TimeOnly StartTime { get; set; }
    public TimeOnly EndTime { get; set; }
}

public class DutySchedule
{
    public int Id { get; set; }
    public int DoctorId { get; set; }
    public Doctor? Doctor { get; set; }
    public int ShiftId { get; set; }
    public Shift? Shift { get; set; }
    public DateOnly Date { get; set; }
}

public class QueueTicket
{
    public int Id { get; set; }
    public int PatientId { get; set; }
    public Patient? Patient { get; set; }
    public int DoctorId { get; set; }
    public Doctor? Doctor { get; set; }
    public int ShiftId { get; set; }
    public Shift? Shift { get; set; }
    /// <summary>Ngày của lịch trực (ca khuya sau 0h vẫn tính ngày trực hôm trước).</summary>
    public DateOnly DutyDate { get; set; }
    public int Number { get; set; }
    public TicketStatus Status { get; set; }
    public DateTime IssuedAt { get; set; }
    public DateTime? CalledAt { get; set; }
    public Appointment? Appointment { get; set; }
    public int? TransferredToTicketId { get; set; }
    public QueueTicket? TransferredToTicket { get; set; }
}

public class Appointment
{
    public int Id { get; set; }
    [MaxLength(20)] public string Code { get; set; } = "";
    public int PatientId { get; set; }
    public Patient? Patient { get; set; }
    public int DoctorId { get; set; }
    public Doctor? Doctor { get; set; }
    public int ShiftId { get; set; }
    public Shift? Shift { get; set; }
    public DateOnly AppointmentDate { get; set; }
    public DateTime CreatedAt { get; set; }
    public AppointmentStatus Status { get; set; }
    public DateTime? CheckedInAt { get; set; }
    public int? QueueTicketId { get; set; }
    public QueueTicket? QueueTicket { get; set; }
    public decimal DepositAmount { get; set; }
    public AppointmentDepositStatus DepositStatus { get; set; }
}

/// <summary>Phiếu khám bệnh.</summary>
public class MedicalVisit
{
    public int Id { get; set; }
    [MaxLength(30)] public string Code { get; set; } = "";
    public int PatientId { get; set; }
    public Patient? Patient { get; set; }
    public int DoctorId { get; set; }
    public Doctor? Doctor { get; set; }
    public int? TicketId { get; set; }
    public QueueTicket? Ticket { get; set; }
    public DateTime VisitDate { get; set; }
    [MaxLength(500)] public string Diagnosis { get; set; } = "";
    [MaxLength(1000)] public string Advice { get; set; } = "";
    public bool IsPaid { get; set; }
    public DateTime? DispensedAt { get; set; }
    public List<PrescriptionItem> Items { get; set; } = new();
    public Invoice? Invoice { get; set; }
}

public class Medicine
{
    public int Id { get; set; }
    [MaxLength(150)] public string Name { get; set; } = "";
    [MaxLength(30)] public string Unit { get; set; } = "";
    public decimal UnitPrice { get; set; }
    /// <summary>Số lượng tồn kho tại quầy thuốc bệnh viện.</summary>
    public int StockQuantity { get; set; } = 100;
}

public class PrescriptionItem
{
    public int Id { get; set; }
    public int MedicalVisitId { get; set; }
    public MedicalVisit? MedicalVisit { get; set; }
    public int MedicineId { get; set; }
    public Medicine? Medicine { get; set; }
    public decimal Morning { get; set; }
    public decimal Noon { get; set; }
    public decimal Afternoon { get; set; }
    public decimal Evening { get; set; }
    public MealTiming MealTiming { get; set; }
    public int Quantity { get; set; }
    /// <summary>True nếu kho bệnh viện hết thuốc này, bệnh nhân phải tự mua ngoài tiệm thuốc khác đúng loại (0đ trong bill viện).</summary>
    public bool IsExternalPurchase { get; set; }
}

public class Invoice
{
    public int Id { get; set; }
    public int MedicalVisitId { get; set; }
    public MedicalVisit? MedicalVisit { get; set; }
    public decimal ConsultationFee { get; set; }
    public decimal MedicineTotal { get; set; }
    public decimal TotalAmount { get; set; }
    public decimal InsuranceCovered { get; set; }
    public decimal PatientPays { get; set; }
    public decimal DepositApplied { get; set; }
    public decimal DepositRefunded { get; set; }
    public DateTime PaidAt { get; set; }
    public int? CashierId { get; set; }
}

public class AppUser
{
    public int Id { get; set; }
    [MaxLength(50)] public string Username { get; set; } = "";
    public string PasswordHash { get; set; } = "";
    [MaxLength(150)] public string FullName { get; set; } = "";
    public UserRole Role { get; set; }
    public int? DoctorId { get; set; }
    public Doctor? Doctor { get; set; }
}
