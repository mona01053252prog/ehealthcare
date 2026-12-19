using EHealthCare.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Metadata.Internal;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.EntityFrameworkCore.Migrations.Operations;
using Xunit;

namespace EHealthCare.Tests;

/// <summary>Kiểm tra chuỗi migration và snapshot mà không cần kết nối MySQL.</summary>
public class MigrationTests
{
    static AppDbContext NewContext() => new(new DbContextOptionsBuilder<AppDbContext>()
        .UseMySql("Server=localhost;Database=unused;User=u;Password=p", new MySqlServerVersion(new Version(8, 0, 0)))
        .Options);

    [Fact]
    public void Migrations_are_registered_in_order()
    {
        using var ctx = NewContext();
        var ids = ctx.GetService<IMigrationsAssembly>().Migrations.Keys.OrderBy(k => k).ToList();

        Assert.Equal(
            new[]
            {
                "20261113162240_AddAppointments", "20261113175625_AddCapacityAndDeposits",
                "20261113183152_AddQueueCarryover", "20261114084628_AddClinicalFields",
                "20261114101500_AddPatientPin", "20261128070000_AddInsuranceApprovalAndMedicineStock",
            },
            ids.Skip(1)); // bỏ InitialCreate
    }

    [Fact]
    public void Script_adds_clinical_and_pin_columns()
    {
        using var ctx = NewContext();
        var sql = ctx.GetService<IMigrator>().GenerateScript(fromMigration: "20261113183152_AddQueueCarryover");

        Assert.Contains("ALTER TABLE `MedicalVisits` ADD `Advice`", sql);
        Assert.Contains("ALTER TABLE `HealthRecords` ADD `SystolicBloodPressure` int NULL", sql);
        Assert.Contains("ALTER TABLE `HealthRecords` ADD `DiastolicBloodPressure` int NULL", sql);
        Assert.Contains("ALTER TABLE `Patients` ADD `PinHash` varchar(200)", sql);
    }

    [Fact]
    public void Snapshot_has_no_missing_tables_or_columns()
    {
        using var ctx = NewContext();
        var snapshot = ctx.GetService<IMigrationsAssembly>().ModelSnapshot!.Model;
        if (snapshot is IMutableModel mutable) snapshot = mutable.FinalizeModel();
        snapshot = ctx.GetService<IModelRuntimeInitializer>().Initialize(snapshot);

        var diffs = ctx.GetService<IMigrationsModelDiffer>().GetDifferences(
            snapshot.GetRelationalModel(), ctx.GetService<IDesignTimeModel>().Model.GetRelationalModel());

        // Cho phép sai khác kiểu số thập phân đã có từ trước; không cho phép thiếu bảng/cột/chỉ mục.
        var structural = diffs.Where(d => d is not AlterColumnOperation { ClrType: var t } || t != typeof(decimal)).ToList();
        Assert.Empty(structural.Select(d => $"{d.GetType().Name}: {(d as ColumnOperation)?.Name ?? (d as AddColumnOperation)?.Name}"));
    }
}
