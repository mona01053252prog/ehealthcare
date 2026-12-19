using EHealthCare.Api.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace EHealthCare.Api.Migrations
{
    /// <summary>
    /// Thêm cột PinHash (PIN đăng nhập cổng bệnh nhân). Cột cho phép NULL để các hồ sơ nạp từ file SQL mẫu
    /// vẫn chèn được; API gán PIN mặc định 000000 cho hồ sơ chưa có PIN khi khởi động.
    /// </summary>
    [DbContext(typeof(AppDbContext))]
    [Migration("20261114101500_AddPatientPin")]
    public partial class AddPatientPin : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "PinHash",
                table: "Patients",
                type: "varchar(200)",
                maxLength: 200,
                nullable: true)
                .Annotation("MySql:CharSet", "utf8mb4");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(name: "PinHash", table: "Patients");
        }
    }
}
