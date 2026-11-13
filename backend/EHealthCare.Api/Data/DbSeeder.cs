using EHealthCare.Api.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace EHealthCare.Api.Data;

public static class DbSeeder
{
    public static async Task SeedAsync(AppDbContext db)
    {
        if (!await db.InsuranceTypes.AnyAsync())
        {
            db.InsuranceTypes.AddRange(
                new InsuranceType { Name = "Bảo hiểm loại 1", MonthlyFee = 100_000, CoverageRate = 0.5m, CoverageCap = 500_000 },
                new InsuranceType { Name = "Bảo hiểm loại 2", MonthlyFee = 300_000, CoverageRate = 0.8m, CoverageCap = 1_000_000 });

            db.Shifts.AddRange(
                new Shift { Name = "Sáng", StartTime = new(6, 0), EndTime = new(11, 0) },
                new Shift { Name = "Trưa", StartTime = new(11, 0), EndTime = new(13, 0) },
                new Shift { Name = "Chiều", StartTime = new(13, 0), EndTime = new(18, 0) },
                new Shift { Name = "Tối", StartTime = new(18, 0), EndTime = new(22, 0) },
                new Shift { Name = "Khuya", StartTime = new(22, 0), EndTime = new(6, 0) });

            var specs = new[]
            {
                ("Nội tổng quát", 150_000m), ("Nhi khoa", 150_000m), ("Tim mạch", 250_000m),
                ("Da liễu", 200_000m), ("Tai mũi họng", 180_000m),
            }.Select(s => new Specialty { Name = s.Item1, ConsultationFee = s.Item2 }).ToList();
            db.Specialties.AddRange(specs);

            db.Medicines.AddRange(
                new Medicine { Name = "Paracetamol 500mg", Unit = "viên", UnitPrice = 2_000 },
                new Medicine { Name = "Amoxicillin 500mg", Unit = "viên", UnitPrice = 5_000 },
                new Medicine { Name = "Vitamin C 500mg", Unit = "viên", UnitPrice = 1_500 },
                new Medicine { Name = "Omeprazole 20mg", Unit = "viên", UnitPrice = 4_000 },
                new Medicine { Name = "Cetirizine 10mg", Unit = "viên", UnitPrice = 3_000 },
                new Medicine { Name = "Amlodipine 5mg", Unit = "viên", UnitPrice = 6_000 },
                new Medicine { Name = "Atorvastatin 20mg", Unit = "viên", UnitPrice = 12_000 },
                new Medicine { Name = "Siro ho Prospan", Unit = "chai", UnitPrice = 85_000 },
                new Medicine { Name = "Nước muối sinh lý", Unit = "chai", UnitPrice = 8_000 },
                new Medicine { Name = "Kem bôi Hydrocortisone", Unit = "tuýp", UnitPrice = 45_000 });
            await db.SaveChangesAsync();

            // 2 bác sĩ mỗi chuyên khoa
            var names = new[]
            {
                "BS. Nguyễn Văn An", "BS. Trần Thị Bình", "BS. Lê Minh Châu", "BS. Phạm Quốc Dũng",
                "BS. Hoàng Thu Hà", "BS. Vũ Đức Huy", "BS. Đặng Ngọc Lan", "BS. Bùi Quang Minh",
                "BS. Ngô Thanh Nga", "BS. Đỗ Văn Phúc",
            };
            for (var i = 0; i < specs.Count; i++)
                for (var k = 0; k < 2; k++)
                    db.Doctors.Add(new Doctor { FullName = names[i * 2 + k], SpecialtyId = specs[i].Id, Room = $"P.{101 + i * 2 + k}" });
            await db.SaveChangesAsync();

            var ins = await db.InsuranceTypes.OrderBy(x => x.Id).ToListAsync();
            var patients = new[]
            {
                new Patient { CardCode = "BH0001", FullName = "Nguyễn Văn Hùng", DateOfBirth = new(1990, 5, 12), Gender = Gender.Male, Address = "12 Lê Lợi, Q.1, TP.HCM", Phone = "0901000001", FamilyPhone = "0911000001", InsuranceTypeId = ins[0].Id },
                new Patient { CardCode = "BH0002", FullName = "Trần Thị Mai", DateOfBirth = new(1985, 9, 3), Gender = Gender.Female, Address = "45 Nguyễn Huệ, Q.1, TP.HCM", Phone = "0901000002", FamilyPhone = "0911000002", InsuranceTypeId = ins[1].Id },
                new Patient { CardCode = "BH0003", FullName = "Lê Bảo Nam", DateOfBirth = new(DateTime.Now.Year - 8, 3, 15), Gender = Gender.Male, Address = "7 Hai Bà Trưng, Q.3, TP.HCM", Phone = "0901000003", FamilyPhone = "0911000003", InsuranceTypeId = ins[0].Id },
                new Patient { CardCode = "BH0004", FullName = "Phạm Thị Lan", DateOfBirth = new(1958, 11, 20), Gender = Gender.Female, Address = "88 Trần Hưng Đạo, Q.5, TP.HCM", Phone = "0901000004", FamilyPhone = "0911000004", InsuranceTypeId = ins[1].Id },
                new Patient { CardCode = "BH0005", FullName = "Võ Quang Vinh", DateOfBirth = new(1950, 1, 8), Gender = Gender.Male, Address = "21 Võ Thị Sáu, Q.3, TP.HCM", Phone = "0901000005", FamilyPhone = "0911000005", InsuranceTypeId = ins[0].Id },
                new Patient { CardCode = "BH0006", FullName = "Đặng Thu Trang", DateOfBirth = new(2000, 7, 25), Gender = Gender.Female, Address = "5 Pasteur, Q.1, TP.HCM", Phone = "0901000006", FamilyPhone = "0911000006", InsuranceTypeId = ins[1].Id },
                new Patient { CardCode = "BH0007", FullName = "Hết Hạn Thẻ", DateOfBirth = new(1992, 2, 2), Gender = Gender.Male, Address = "Demo thẻ hết hạn", Phone = "0901000007", FamilyPhone = "0911000007", InsuranceTypeId = ins[0].Id, CardExpiry = new(2020, 1, 1) },
            };
            var today = DateOnly.FromDateTime(DateTime.Now);
            var blood = new[] { "O", "A", "B", "AB" };
            for (var i = 0; i < patients.Length; i++)
                patients[i].HealthRecords.Add(new HealthRecord
                {
                    BloodType = blood[i % 4], Rh = i % 5 == 4 ? Rh.Negative : Rh.Positive,
                    WeightKg = 55 + i * 4, HeightCm = 160 + i * 3, HeartRate = 70 + i, UpdatedOn = today
                });
            db.Patients.AddRange(patients);

            // Tài khoản demo (đổi mật khẩu khi triển khai thật)
            var hasher = new PasswordHasher<AppUser>();
            AppUser U(string user, string pw, string name, UserRole role, int? doctorId = null)
            {
                var u = new AppUser { Username = user, FullName = name, Role = role, DoctorId = doctorId };
                u.PasswordHash = hasher.HashPassword(u, pw);
                return u;
            }
            db.Users.Add(U("admin", "admin123", "Quản trị viên", UserRole.Admin));
            db.Users.Add(U("thungan", "thungan123", "Nhân viên quầy thuốc", UserRole.Cashier));
            await db.SaveChangesAsync();
            var doctors = await db.Doctors.OrderBy(d => d.Id).ToListAsync();
            for (var i = 0; i < doctors.Count; i++)
                db.Users.Add(U($"bacsi{i + 1}", "bacsi123", doctors[i].FullName, UserRole.Doctor, doctors[i].Id));
            await db.SaveChangesAsync();
        }

        await EnsureScheduleWindowAsync(db);
    }

    /// <summary>
    /// Demo: tự xếp lịch trực cho 14 ngày tới nếu ngày đó chưa có lịch nào.
    /// Bác sĩ thứ nhất của mỗi chuyên khoa: Sáng, Chiều, Khuya. Bác sĩ thứ hai: Trưa, Chiều, Tối.
    /// Nhờ vậy lúc nào cũng có ít nhất một bác sĩ trực mỗi chuyên khoa.
    /// </summary>
    public static async Task EnsureScheduleWindowAsync(AppDbContext db)
    {
        var shifts = await db.Shifts.OrderBy(s => s.StartTime).ToListAsync();
        if (shifts.Count != 5) return; // chỉ áp dụng mẫu 5 ca mặc định
        var byName = shifts.ToDictionary(s => s.Name);
        if (!new[] { "Sáng", "Trưa", "Chiều", "Tối", "Khuya" }.All(byName.ContainsKey)) return;

        var doctors = await db.Doctors.OrderBy(d => d.SpecialtyId).ThenBy(d => d.Id).ToListAsync();
        var today = DateOnly.FromDateTime(DateTime.Now);
        for (var day = -1; day <= 14; day++)
        {
            var date = today.AddDays(day);
            if (await db.DutySchedules.AnyAsync(s => s.Date == date)) continue;
            foreach (var group in doctors.GroupBy(d => d.SpecialtyId))
            {
                var list = group.ToList();
                for (var i = 0; i < list.Count; i++)
                {
                    var names = i % 2 == 0 ? new[] { "Sáng", "Chiều", "Khuya" } : new[] { "Trưa", "Chiều", "Tối" };
                    foreach (var n in names)
                        db.DutySchedules.Add(new DutySchedule { DoctorId = list[i].Id, ShiftId = byName[n].Id, Date = date });
                }
            }
        }
        await db.SaveChangesAsync();
    }
}
