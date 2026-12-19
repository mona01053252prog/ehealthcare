using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace EHealthCare.Api.Migrations
{
    public partial class AddCapacityAndDeposits : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "MaxPatientsPerDoctorPerShift",
                table: "Specialties",
                type: "int",
                nullable: false,
                defaultValue: 20);

            migrationBuilder.AddColumn<int>(
                name: "OnlineCapacityPercent",
                table: "Specialties",
                type: "int",
                nullable: false,
                defaultValue: 40);

            migrationBuilder.AddColumn<decimal>(
                name: "DepositApplied",
                table: "Invoices",
                type: "decimal(18,2)",
                precision: 18,
                scale: 2,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<decimal>(
                name: "DepositRefunded",
                table: "Invoices",
                type: "decimal(18,2)",
                precision: 18,
                scale: 2,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<decimal>(
                name: "DepositAmount",
                table: "Appointments",
                type: "decimal(18,2)",
                precision: 18,
                scale: 2,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<int>(
                name: "DepositStatus",
                table: "Appointments",
                type: "int",
                nullable: false,
                defaultValue: 0);
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(name: "MaxPatientsPerDoctorPerShift", table: "Specialties");
            migrationBuilder.DropColumn(name: "OnlineCapacityPercent", table: "Specialties");
            migrationBuilder.DropColumn(name: "DepositApplied", table: "Invoices");
            migrationBuilder.DropColumn(name: "DepositRefunded", table: "Invoices");
            migrationBuilder.DropColumn(name: "DepositAmount", table: "Appointments");
            migrationBuilder.DropColumn(name: "DepositStatus", table: "Appointments");
        }
    }
}
