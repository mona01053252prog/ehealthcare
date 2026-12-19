using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace EHealthCare.Api.Migrations
{
    public partial class AddQueueCarryover : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "TransferredToTicketId",
                table: "QueueTickets",
                type: "int",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_QueueTickets_TransferredToTicketId",
                table: "QueueTickets",
                column: "TransferredToTicketId");

            migrationBuilder.AddForeignKey(
                name: "FK_QueueTickets_QueueTickets_TransferredToTicketId",
                table: "QueueTickets",
                column: "TransferredToTicketId",
                principalTable: "QueueTickets",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_QueueTickets_QueueTickets_TransferredToTicketId",
                table: "QueueTickets");

            migrationBuilder.DropIndex(
                name: "IX_QueueTickets_TransferredToTicketId",
                table: "QueueTickets");

            migrationBuilder.DropColumn(
                name: "TransferredToTicketId",
                table: "QueueTickets");
        }
    }
}
