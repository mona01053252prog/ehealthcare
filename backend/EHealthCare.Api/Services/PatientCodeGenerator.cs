using EHealthCare.Api.Data;
using EHealthCare.Api.Models;
using Microsoft.EntityFrameworkCore;
using MySqlConnector;

namespace EHealthCare.Api.Services;

public static class PatientCodeGenerator
{
    public static IReadOnlyList<string> LookupCandidates(string input)
    {
        if (string.IsNullOrWhiteSpace(input)) return Array.Empty<string>();
        var value = new string(input.Where(char.IsLetterOrDigit).ToArray()).ToUpperInvariant();
        if (value.StartsWith("EHC", StringComparison.Ordinal)) value = value[3..]; // payload QR dạng EHC:BH0001
        if (value.StartsWith("BH", StringComparison.Ordinal)) value = value[2..];
        if (!int.TryParse(value, out var number) || number <= 0 || number > 9999)
            return new[] { input.Trim() };

        var canonical = $"BH{number:D4}";
        var candidates = new List<string> { canonical };
        if (number is >= 1 and <= 200)
            candidates.Add($"BH{2000 + number:D4}");
        return candidates;
    }

    public static string NextCode(IEnumerable<string> cardCodes)
    {
        var usedNumbers = cardCodes
            .Where(code => code.StartsWith("BH", StringComparison.OrdinalIgnoreCase))
            .Select(code => int.TryParse(code.AsSpan(2), out var number) ? number : 0)
            .Where(number => number > 0)
            .ToHashSet();

        var next = 1;
        while (usedNumbers.Contains(next)) next++;
        return $"BH{next:D4}";
    }

    public static async Task<bool> SaveWithGeneratedCodeAsync(AppDbContext db, Patient patient)
    {
        if (string.IsNullOrEmpty(patient.PinHash))
            patient.PinHash = PatientPin.Hash(patient, PatientPin.Default);

        for (var attempt = 0; attempt < 5; attempt++)
        {
            var existingCodes = await db.Patients.AsNoTracking().Select(p => p.CardCode).ToListAsync();
            patient.CardCode = NextCode(existingCodes);
            db.Patients.Add(patient);

            try
            {
                await db.SaveChangesAsync();
                return true;
            }
            catch (DbUpdateException ex) when (ex.InnerException is MySqlException { Number: 1062 })
            {
                foreach (var healthRecord in patient.HealthRecords)
                    db.Entry(healthRecord).State = EntityState.Detached;
                db.Entry(patient).State = EntityState.Detached;
            }
        }

        return false;
    }
}
