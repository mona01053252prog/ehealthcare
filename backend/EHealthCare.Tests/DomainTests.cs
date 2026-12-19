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

public class CapacityAndDepositPolicyTests
{
    [Theory]
    [InlineData(20, 40, 8)]
    [InlineData(10, 25, 2)]
    [InlineData(1, 40, 0)]
    public void Online_quota_is_rounded_down(int capacity, int percentage, int expected) =>
        Assert.Equal(expected, CapacityPolicy.OnlineLimit(capacity, percentage));

    [Theory]
    [InlineData(50000, 400000, 50000, 0, 350000)]
    [InlineData(50000, 30000, 30000, 20000, 0)]
    [InlineData(0, 50000, 0, 0, 50000)]
    public void Deposit_is_credited_and_excess_is_refunded(
        decimal deposit, decimal patientPays, decimal applied, decimal refunded, decimal due)
    {
        Assert.Equal((applied, refunded, due), DepositPolicy.Calculate(deposit, patientPays));
    }

    [Fact]
    public void Cancellation_refund_cutoff_is_exactly_24_hours() {
        var now = new DateTime(2026, 11, 13, 9, 0, 0);
        Assert.True(DepositPolicy.IsRefundable(now.AddHours(24), now));
        Assert.False(DepositPolicy.IsRefundable(now.AddHours(23).AddMinutes(59), now));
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

public class PatientCodeGeneratorTests
{
    [Fact]
    public void Fills_the_smallest_missing_patient_number()
    {
        var code = PatientCodeGenerator.NextCode(new[] { "BH0001", "BH0003", "BH0004", "BH1001" });

        Assert.Equal("BH0002", code);
    }

    [Fact]
    public void Starts_at_one_and_skips_non_numeric_codes()
    {
        var code = PatientCodeGenerator.NextCode(new[] { "BH-OLD", "BN0001", "AB0001" });

        Assert.Equal("BH0001", code);
    }

    [Theory]
    [InlineData("BH050", "BH0050", "BH2050")]
    [InlineData("BH0100", "BH0100", "BH2100")]
    [InlineData("100", "BH0100", "BH2100")]
    public void Normalizes_patient_code_and_supports_legacy_sample_codes(string input, string canonical, string legacy)
    {
        Assert.Equal(new[] { canonical, legacy }, PatientCodeGenerator.LookupCandidates(input));
    }

    [Fact]
    public void Allows_exact_lookup_for_custom_patient_codes() =>
        Assert.Equal(new[] { "not-a-card" }, PatientCodeGenerator.LookupCandidates("not-a-card"));

    [Fact]
    public void Allows_exact_lookup_for_custom_codes_with_bh_prefix() =>
        Assert.Equal(new[] { "HC2790123456789" }, PatientCodeGenerator.LookupCandidates("HC2790123456789"));
}

public class AppointmentExpiryTests
{
    [Fact]
    public void Calculates_regular_shift_expiry()
    {
        var dutyDate = new DateOnly(2026, 11, 13);
        Assert.Equal(new DateTime(2026, 11, 13, 11, 0, 0),
            AppointmentExpiry.EndAt(dutyDate, new TimeOnly(8, 0), new TimeOnly(11, 0)));
    }

    public class QueueCarryoverPolicyTests
    {
        [Fact]
        public void Allows_transfer_of_unexamined_tickets_for_24_hours_after_shift_end()
        {
            var dutyDate = new DateOnly(2026, 11, 14);
            var shiftEnd = new DateTime(2026, 11, 14, 11, 0, 0);

            Assert.True(QueueCarryoverPolicy.IsEligible(
                shiftEnd.AddMinutes(1), dutyDate, new TimeOnly(6, 0), new TimeOnly(11, 0)));
            Assert.False(QueueCarryoverPolicy.IsEligible(
                shiftEnd.AddHours(24).AddSeconds(1), dutyDate, new TimeOnly(6, 0), new TimeOnly(11, 0)));
            Assert.False(QueueCarryoverPolicy.IsEligible(
                shiftEnd.AddMinutes(-1), dutyDate, new TimeOnly(6, 0), new TimeOnly(11, 0)));
        }
    }

    [Fact]
    public void Calculates_overnight_shift_expiry_on_following_day()
    {
        var dutyDate = new DateOnly(2026, 11, 13);
        Assert.Equal(new DateTime(2026, 11, 14, 6, 0, 0),
            AppointmentExpiry.EndAt(dutyDate, new TimeOnly(22, 0), new TimeOnly(6, 0)));
    }
}

public class PatientPinTests
{
    [Theory]
    [InlineData("000000", true)]
    [InlineData("123456", true)]
    [InlineData("12345", false)]
    [InlineData("1234567", false)]
    [InlineData("12a456", false)]
    [InlineData("", false)]
    [InlineData(null, false)]
    public void Validates_six_digit_format(string? pin, bool expected) =>
        Assert.Equal(expected, PatientPin.IsValidFormat(pin));

    [Fact]
    public void Hash_round_trip_and_wrong_pin()
    {
        var patient = new Patient();
        patient.PinHash = PatientPin.Hash(patient, "482913");
        Assert.NotEqual("482913", patient.PinHash);
        Assert.True(PatientPin.Verify(patient, "482913"));
        Assert.False(PatientPin.Verify(patient, "000000"));
    }

    [Fact]
    public void Patient_without_pin_uses_default_pin()
    {
        var patient = new Patient { PinHash = null };
        Assert.True(PatientPin.Verify(patient, PatientPin.Default));
        Assert.False(PatientPin.Verify(patient, "111111"));
    }

    [Fact]
    public void Lockout_after_repeated_failures_then_expires_and_clears()
    {
        var lockout = new LoginLockout(3, TimeSpan.FromMinutes(5));
        var t0 = new DateTime(2026, 11, 14, 10, 0, 0);
        lockout.RecordFailure("BH0001", t0);
        lockout.RecordFailure("BH0001", t0);
        Assert.False(lockout.IsLocked("BH0001", t0, out _));
        lockout.RecordFailure("BH0001", t0);
        Assert.True(lockout.IsLocked("BH0001", t0.AddMinutes(1), out var remaining));
        Assert.Equal(TimeSpan.FromMinutes(4), remaining);
        Assert.False(lockout.IsLocked("BH0002", t0, out _));
        Assert.False(lockout.IsLocked("BH0001", t0.AddMinutes(5), out _));

        lockout.RecordFailure("BH0003", t0);
        lockout.Clear("BH0003");
        lockout.RecordFailure("BH0003", t0);
        lockout.RecordFailure("BH0003", t0);
        Assert.False(lockout.IsLocked("BH0003", t0, out _));
    }

    [Theory]
    [InlineData("EHC:BH0001", "BH0001")]
    [InlineData("ehc:bh50", "BH0050")]
    public void Qr_payload_is_resolved_to_patient_code(string scanned, string canonical) =>
        Assert.Equal(canonical, PatientCodeGenerator.LookupCandidates(scanned)[0]);
}
