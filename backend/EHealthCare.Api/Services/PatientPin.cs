using System.Collections.Concurrent;
using EHealthCare.Api.Models;
using Microsoft.AspNetCore.Identity;

namespace EHealthCare.Api.Services;

/// <summary>PIN đăng nhập cổng bệnh nhân (6 chữ số). Chỉ lưu bản băm, mặc định 000000 cho demo.</summary>
public static class PatientPin
{
    public const string Default = "000000";
    static readonly PasswordHasher<Patient> Hasher = new();

    public static bool IsValidFormat(string? pin) => pin is { Length: 6 } && pin.All(char.IsAsciiDigit);

    public static string Hash(Patient patient, string pin) => Hasher.HashPassword(patient, pin);

    /// <summary>Hồ sơ chưa có PIN (vd nạp từ file SQL mẫu) được coi như đang dùng PIN mặc định.</summary>
    public static bool Verify(Patient patient, string pin) =>
        string.IsNullOrEmpty(patient.PinHash)
            ? pin == Default
            : Hasher.VerifyHashedPassword(patient, patient.PinHash, pin) != PasswordVerificationResult.Failed;
}

/// <summary>Khóa tạm thời khi nhập sai PIN nhiều lần, chống dò mã bệnh nhân + PIN.</summary>
public sealed class LoginLockout(int maxFailures = 5, TimeSpan? lockFor = null)
{
    readonly TimeSpan duration = lockFor ?? TimeSpan.FromMinutes(5);
    readonly ConcurrentDictionary<string, (int Fails, DateTime LockedUntil)> state = new();

    public bool IsLocked(string key, DateTime now, out TimeSpan remaining)
    {
        remaining = TimeSpan.Zero;
        if (!state.TryGetValue(key, out var cur) || cur.LockedUntil <= now) return false;
        remaining = cur.LockedUntil - now;
        return true;
    }

    public void RecordFailure(string key, DateTime now) =>
        state.AddOrUpdate(key, _ => Next((0, default), now), (_, cur) => Next(cur, now));

    public void Clear(string key) => state.TryRemove(key, out _);

    (int, DateTime) Next((int Fails, DateTime LockedUntil) cur, DateTime now)
    {
        var fails = cur.Fails + 1;
        return fails >= maxFailures ? (0, now + duration) : (fails, cur.LockedUntil);
    }
}
