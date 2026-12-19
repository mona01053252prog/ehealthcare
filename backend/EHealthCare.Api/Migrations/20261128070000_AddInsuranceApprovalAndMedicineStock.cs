using System;
using EHealthCare.Api.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace EHealthCare.Api.Migrations
{
    /// <summary>
    /// Thêm cột chờ duyệt bảo hiểm (PendingInsuranceTypeId, PendingInsuranceRequestedAt) trên Patients,
    /// cột tồn kho thuốc (StockQuantity) trên Medicines và cờ mua thuốc ngoài khi kho hết (IsExternalPurchase) trên PrescriptionItems.
    /// </summary>
    [DbContext(typeof(AppDbContext))]
    [Migration("20261128070000_AddInsuranceApprovalAndMedicineStock")]
    public partial class AddInsuranceApprovalAndMedicineStock : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "PendingInsuranceRequestedAt",
                table: "Patients",
                type: "datetime(6)",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "PendingInsuranceTypeId",
                table: "Patients",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "StockQuantity",
                table: "Medicines",
                type: "int",
                nullable: false,
                defaultValue: 100);

            migrationBuilder.AddColumn<bool>(
                name: "IsExternalPurchase",
                table: "PrescriptionItems",
                type: "tinyint(1)",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateIndex(
                name: "IX_Patients_PendingInsuranceTypeId",
                table: "Patients",
                column: "PendingInsuranceTypeId");

            migrationBuilder.AddForeignKey(
                name: "FK_Patients_InsuranceTypes_PendingInsuranceTypeId",
                table: "Patients",
                column: "PendingInsuranceTypeId",
                principalTable: "InsuranceTypes",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Patients_InsuranceTypes_PendingInsuranceTypeId",
                table: "Patients");

            migrationBuilder.DropIndex(
                name: "IX_Patients_PendingInsuranceTypeId",
                table: "Patients");

            migrationBuilder.DropColumn(
                name: "PendingInsuranceRequestedAt",
                table: "Patients");

            migrationBuilder.DropColumn(
                name: "PendingInsuranceTypeId",
                table: "Patients");

            migrationBuilder.DropColumn(
                name: "StockQuantity",
                table: "Medicines");

            migrationBuilder.DropColumn(
                name: "IsExternalPurchase",
                table: "PrescriptionItems");
        }
    }
}
