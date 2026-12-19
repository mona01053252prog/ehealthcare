using EHealthCare.Api.Models;
using EHealthCare.Api.Services;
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
                new InsuranceType { Name = "Bảo hiểm loại 2", MonthlyFee = 300_000, CoverageRate = 0.8m, CoverageCap = 1_000_000 },
                new InsuranceType { Name = "Không có bảo hiểm", MonthlyFee = 0, CoverageRate = 0m, CoverageCap = 0 });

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
                new Medicine { Name = "Paracetamol 500mg", Unit = "viên", UnitPrice = 2_000, StockQuantity = 200 },
                new Medicine { Name = "Amoxicillin 500mg", Unit = "viên", UnitPrice = 5_000, StockQuantity = 200 },
                new Medicine { Name = "Vitamin C 500mg", Unit = "viên", UnitPrice = 1_500, StockQuantity = 300 },
                new Medicine { Name = "Omeprazole 20mg", Unit = "viên", UnitPrice = 4_000, StockQuantity = 150 },
                new Medicine { Name = "Cetirizine 10mg", Unit = "viên", UnitPrice = 3_000, StockQuantity = 150 },
                new Medicine { Name = "Amlodipine 5mg", Unit = "viên", UnitPrice = 6_000, StockQuantity = 120 },
                new Medicine { Name = "Atorvastatin 20mg", Unit = "viên", UnitPrice = 12_000, StockQuantity = 3 },
                new Medicine { Name = "Siro ho Prospan", Unit = "chai", UnitPrice = 85_000, StockQuantity = 1 },
                new Medicine { Name = "Nước muối sinh lý", Unit = "chai", UnitPrice = 8_000, StockQuantity = 100 },
                new Medicine { Name = "Kem bôi Hydrocortisone", Unit = "tuýp", UnitPrice = 45_000, StockQuantity = 50 });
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
            await db.SaveChangesAsync();
        }

        await EnsureNoInsuranceAndDemoStockAsync(db);
        await EnsureDemoUsersAsync(db);
        await EnsurePatientPinsAsync(db);
        await EnsureScheduleWindowAsync(db);
    }

    /// <summary>
    /// Đảm bảo có loại "Không có bảo hiểm" (0%) cho bệnh nhân mới tự đăng ký sau, giữ nguyên toàn bộ dữ liệu bệnh nhân cũ.
    /// Đồng thời đặt tồn kho mẫu cho thuốc sắp hết hàng (Siro ho Prospan = 1 chai, Atorvastatin 20mg = 3 viên) nếu bảng vừa thêm cột.
    /// </summary>
    static async Task EnsureNoInsuranceAndDemoStockAsync(AppDbContext db)
    {
        if (!await db.InsuranceTypes.AnyAsync(i => i.CoverageRate == 0m && i.MonthlyFee == 0m))
        {
            db.InsuranceTypes.Add(new InsuranceType
            {
                Name = "Không có bảo hiểm",
                MonthlyFee = 0,
                CoverageRate = 0m,
                CoverageCap = 0
            });
            await db.SaveChangesAsync();
        }

        // Nếu toàn bộ thuốc đều đang ở mức default 100 sau khi chạy migration mới, thiết lập 2 thuốc gần hết hàng để demo
        var meds = await db.Medicines.ToListAsync();
        if (meds.Count > 0 && meds.All(m => m.StockQuantity == 100))
        {
            foreach (var m in meds)
            {
                if (m.Name.Contains("Prospan", StringComparison.OrdinalIgnoreCase)) m.StockQuantity = 1;
                else if (m.Name.Contains("Atorvastatin", StringComparison.OrdinalIgnoreCase)) m.StockQuantity = 3;
                else m.StockQuantity = 150;
            }
            await db.SaveChangesAsync();
        }
    }

    /// <summary>
    /// Gán PIN mặc định 000000 cho mọi bệnh nhân chưa có PIN (kể cả hồ sơ nạp từ file SQL mẫu).
    /// Chỉ chạm vào hồ sơ chưa có PIN; PIN bệnh nhân đã tự đổi được giữ nguyên.
    /// </summary>
    static async Task EnsurePatientPinsAsync(AppDbContext db)
    {
        var patients = await db.Patients.Where(p => p.PinHash == null || p.PinHash == "").ToListAsync();
        if (patients.Count == 0) return;
        var defaultHash = PatientPin.Hash(patients[0], PatientPin.Default); // băm một lần, dùng chung cho PIN mặc định
        foreach (var patient in patients) patient.PinHash = defaultHash;
        await db.SaveChangesAsync();
    }

    static async Task EnsureDemoUsersAsync(AppDbContext db)
    {
        const string DemoPassword = "12345678";
        var hasher = new PasswordHasher<AppUser>();

        async Task EnsureUser(string username, string legacyUsername, string fullName, UserRole role, int? doctorId = null)
        {
            var user = await db.Users.FirstOrDefaultAsync(u => u.Username == username)
                ?? await db.Users.FirstOrDefaultAsync(u => u.Username == legacyUsername);
            if (user == null)
            {
                user = new AppUser();
                db.Users.Add(user);
            }

            user.Username = username;
            user.FullName = fullName;
            user.Role = role;
            user.DoctorId = doctorId;
            user.PasswordHash = hasher.HashPassword(user, DemoPassword);
        }

        await EnsureUser("NV001", "admin", "Quản trị viên", UserRole.Admin);
        await EnsureUser("NV002", "thungan", "Nhân viên quầy thuốc", UserRole.Cashier);

        var doctors = await db.Doctors.OrderBy(d => d.Id).ToListAsync();
        for (var i = 0; i < doctors.Count; i++)
            await EnsureUser($"NV{i + 3:000}", $"bacsi{i + 1}", doctors[i].FullName, UserRole.Doctor, doctors[i].Id);

        await EnsureUser("NV013", "tiepnhan", "Nhân viên tiếp nhận", UserRole.Reception);
        await db.SaveChangesAsync();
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
