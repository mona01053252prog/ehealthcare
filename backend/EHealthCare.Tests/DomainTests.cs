using EHealthCare.Api.Models;
using EHealthCare.Api.Services;
using Xunit;

namespace EHealthCare.Tests;

public class BillingTests
{
    // Ví dụ trong CRS mục 4.2: (loại, tổng viện phí, bảo hiểm chi trả, bệnh nhân đóng)
    [Theory]
    [InlineData(0.5, 500_000, 800_000, 400_000, 400_000)]
    [InlineData(0.5, 500_000, 1_400_000, 500_000, 900_000)]
    [InlineData(0.8, 1_000_000, 600_000, 480_000, 120_000)]
    [InlineData(0.8, 1_000_000, 1_500_000, 1_000_000, 500_000)]
    public void Matches_CRS_examples(double rate, double cap, double total, double covered, double pays)
    {
        // Gom toàn bộ vào tiền khám để kiểm tra công thức
        var r = Billing.Calculate((decimal)total, Array.Empty<(decimal, int)>(), (decimal)rate, (decimal)cap);
        Assert.Equal((decimal)covered, r.InsuranceCovered);
        Assert.Equal((decimal)pays, r.PatientPays);
    }

    [Fact]
    public void Adds_medicine_total()
    {
        var r = Billing.Calculate(150_000, new[] { (2_000m, 10), (85_000m, 1) }, 0.5m, 500_000);
        Assert.Equal(105_000, r.MedicineTotal);
        Assert.Equal(255_000, r.TotalAmount);
        Assert.Equal(127_500, r.InsuranceCovered);
        Assert.Equal(127_500, r.PatientPays);
    }
}

public class GreetingTests
{
    static readonly DateOnly Today = new(2026, 11, 13);

    [Theory]
    [InlineData(2015, Gender.Male, "Em")]
    [InlineData(2015, Gender.Female, "Em")]
    [InlineData(1990, Gender.Male, "Anh")]
    [InlineData(1990, Gender.Female, "Chị")]
    [InlineData(1950, Gender.Male, "Ông")]
    [InlineData(1950, Gender.Female, "Bà")]
    public void Honorific_by_age_and_gender(int year, Gender g, string expected) =>
        Assert.Equal(expected, Greeting.Honorific(new DateOnly(year, 1, 1), g, Today));

    [Fact]
    public void Boundaries_18_and_60()
    {
        Assert.Equal("Em", Greeting.Honorific(new DateOnly(2008, 11, 14), Gender.Male, Today));   // 17 tuổi
        Assert.Equal("Anh", Greeting.Honorific(new DateOnly(2008, 11, 13), Gender.Male, Today));  // đủ 18
        Assert.Equal("Anh", Greeting.Honorific(new DateOnly(1966, 11, 14), Gender.Male, Today));  // 59 tuổi
        Assert.Equal("Ông", Greeting.Honorific(new DateOnly(1966, 11, 13), Gender.Male, Today));  // đủ 60
    }
}

public class ShiftClockTests
{
    static readonly Shift[] Shifts =
    {
        new() { Id = 1, Name = "Sáng", StartTime = new(6, 0), EndTime = new(11, 0) },
        new() { Id = 2, Name = "Trưa", StartTime = new(11, 0), EndTime = new(13, 0) },
        new() { Id = 5, Name = "Khuya", StartTime = new(22, 0), EndTime = new(6, 0) },
    };

    [Fact]
    public void Picks_day_shift()
    {
        var a = ShiftClock.ActiveAt(Shifts, new DateTime(2026, 11, 13, 10, 59, 0)).Single();
        Assert.Equal("Sáng", a.Shift.Name);
        Assert.Equal(new DateOnly(2026, 11, 13), a.DutyDate);
    }

    [Fact]
    public void Shift_end_is_exclusive() =>
        Assert.Equal("Trưa", ShiftClock.ActiveAt(Shifts, new DateTime(2026, 11, 13, 11, 0, 0)).Single().Shift.Name);

    [Fact]
    public void Overnight_before_midnight_uses_same_day() =>
        Assert.Equal(new DateOnly(2026, 11, 13), ShiftClock.ActiveAt(Shifts, new DateTime(2026, 11, 13, 23, 30, 0)).Single().DutyDate);

    [Fact]
    public void Overnight_after_midnight_uses_previous_day()
    {
        var a = ShiftClock.ActiveAt(Shifts, new DateTime(2026, 11, 14, 2, 0, 0)).Single();
        Assert.Equal("Khuya", a.Shift.Name);
        Assert.Equal(new DateOnly(2026, 11, 13), a.DutyDate);
    }

    [Fact]
    public void Overlap_detection()
    {
        var evening = new Shift { StartTime = new(18, 0), EndTime = new(22, 0) };
        Assert.False(ShiftClock.Overlaps(evening, Shifts[2]));   // 18-22 vs 22-06
        Assert.True(ShiftClock.Overlaps(new Shift { StartTime = new(5, 0), EndTime = new(7, 0) }, Shifts[2]));
        Assert.True(ShiftClock.Overlaps(new Shift { StartTime = new(10, 0), EndTime = new(12, 0) }, Shifts[0]));
    }
}
