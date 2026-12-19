using EHealthCare.Api.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace EHealthCare.Api.Migrations
{
    /// <summary>Huyết áp (HealthRecords) và lời dặn của bác sĩ (MedicalVisits).</summary>
    [DbContext(typeof(AppDbContext))]
    [Migration("20261114084628_AddClinicalFields")]
    public partial class AddClinicalFields : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Advice",
                table: "MedicalVisits",
                type: "varchar(1000)",
                maxLength: 1000,
                nullable: false,
                defaultValue: "")
                .Annotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.AddColumn<int>(
                name: "DiastolicBloodPressure",
                table: "HealthRecords",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "SystolicBloodPressure",
                table: "HealthRecords",
                type: "int",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(name: "Advice", table: "MedicalVisits");
            migrationBuilder.DropColumn(name: "DiastolicBloodPressure", table: "HealthRecords");
            migrationBuilder.DropColumn(name: "SystolicBloodPressure", table: "HealthRecords");
        }
    }
}
