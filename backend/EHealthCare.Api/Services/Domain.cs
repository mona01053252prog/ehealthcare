using EHealthCare.Api.Models;

namespace EHealthCare.Api.Services;

/// <summary>Quy tắc xưng hô (CRS 4.3).</summary>
public static class Greeting
{
    public static int AgeOf(DateOnly dob, DateOnly today)
    {
        var age = today.Year - dob.Year;
        if (dob > today.AddYears(-age)) age--;
        return age;
    }

    public static string Honorific(DateOnly dob, Gender gender, DateOnly today)
    {
        var age = AgeOf(dob, today);
        if (age < 18) return "Em";
        if (age < 60) return gender == Gender.Male ? "Anh" : "Chị";
        return gender == Gender.Male ? "Ông" : "Bà";
    }

    public static string For(Patient p, DateOnly today) =>
        $"Xin chào {Honorific(p.DateOfBirth, p.Gender, today)} {p.FullName}";
}

/// <summary>Công thức tính viện phí (CRS 4.2).</summary>
public static class Billing
{
    public record Result(decimal ConsultationFee, decimal MedicineTotal, decimal TotalAmount,
        decimal InsuranceCovered, decimal PatientPays);

    public static Result Calculate(decimal consultationFee, IEnumerable<(decimal UnitPrice, int Quantity)> items,
        decimal coverageRate, decimal coverageCap)
    {
        var medicine = items.Sum(i => i.UnitPrice * i.Quantity);
        var total = consultationFee + medicine;
        var covered = Math.Min(total * coverageRate, coverageCap);
        covered = Math.Round(covered, 0, MidpointRounding.AwayFromZero);
        return new Result(consultationFee, medicine, total, covered, total - covered);
    }
}

public static class DepositPolicy
{
    public static (decimal Applied, decimal Refunded, decimal Due) Calculate(decimal deposit, decimal patientPays)
    {
        var applied = Math.Min(Math.Max(0, deposit), Math.Max(0, patientPays));
        return (applied, Math.Max(0, deposit - applied), Math.Max(0, patientPays - applied));
    }

    public static bool IsRefundable(DateTime shiftStart, DateTime now) =>
        shiftStart - now >= TimeSpan.FromHours(24);
}

/// <summary>Xác định ca trực đang hiệu lực tại một thời điểm. Hỗ trợ ca qua đêm (vd 22:00–06:00).</summary>
public static class ShiftClock
{
    public record Active(Shift Shift, DateOnly DutyDate);

    public static IEnumerable<Active> ActiveAt(IEnumerable<Shift> shifts, DateTime now)
    {
        var t = TimeOnly.FromDateTime(now);
        var today = DateOnly.FromDateTime(now);
        foreach (var s in shifts)
        {
            if (s.StartTime < s.EndTime)
            {
                if (t >= s.StartTime && t < s.EndTime) yield return new Active(s, today);
            }
            else // qua đêm
            {
                if (t >= s.StartTime) yield return new Active(s, today);
                else if (t < s.EndTime) yield return new Active(s, today.AddDays(-1));
            }
        }
    }

    /// <summary>Hai ca có giao nhau về thời gian không (tính trên vòng 24h).</summary>
    public static bool Overlaps(Shift a, Shift b)
    {
        static List<(int s, int e)> Seg(Shift x)
        {
            int s = (int)x.StartTime.ToTimeSpan().TotalMinutes, e = (int)x.EndTime.ToTimeSpan().TotalMinutes;
            if (e == 0) e = 1440;
            return s < e ? new() { (s, e) } : new() { (s, 1440), (0, e) };
        }
        return Seg(a).Any(x => Seg(b).Any(y => x.s < y.e && y.s < x.e));
    }
}
