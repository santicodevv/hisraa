using System;
using System.Collections.Generic;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Hisraa.Modules.Common.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddPendingSubjects : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "ck_subject_recoveries_scores",
                table: "subject_recoveries");

            migrationBuilder.DropCheckConstraint(
                name: "ck_promotion_rules_threshold",
                table: "promotion_rules");

            migrationBuilder.RenameColumn(
                name: "repeat_threshold",
                table: "promotion_rules",
                newName: "max_pending_subjects");

            migrationBuilder.AddColumn<decimal>(
                name: "pending_exam_score",
                table: "subject_recoveries",
                type: "numeric(5,2)",
                precision: 5,
                scale: 2,
                nullable: true);

            migrationBuilder.AddColumn<List<Guid>>(
                name: "pending_subject_ids",
                table: "student_reinscriptions",
                type: "uuid[]",
                nullable: false,
                defaultValueSql: "'{}'::uuid[]");

            migrationBuilder.AddCheckConstraint(
                name: "ck_subject_recoveries_scores",
                table: "subject_recoveries",
                sql: "(completive_score IS NULL OR completive_score BETWEEN 0 AND 100) AND (extraordinary_score IS NULL OR extraordinary_score BETWEEN 0 AND 100) AND (extraordinary_score IS NULL OR completive_score IS NOT NULL) AND (pending_exam_score IS NULL OR pending_exam_score BETWEEN 0 AND 100)");

            migrationBuilder.AddCheckConstraint(
                name: "ck_promotion_rules_max_pending",
                table: "promotion_rules",
                sql: "max_pending_subjects BETWEEN 0 AND 20");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "ck_subject_recoveries_scores",
                table: "subject_recoveries");

            migrationBuilder.DropCheckConstraint(
                name: "ck_promotion_rules_max_pending",
                table: "promotion_rules");

            migrationBuilder.DropColumn(
                name: "pending_exam_score",
                table: "subject_recoveries");

            migrationBuilder.DropColumn(
                name: "pending_subject_ids",
                table: "student_reinscriptions");

            migrationBuilder.RenameColumn(
                name: "max_pending_subjects",
                table: "promotion_rules",
                newName: "repeat_threshold");

            migrationBuilder.AddCheckConstraint(
                name: "ck_subject_recoveries_scores",
                table: "subject_recoveries",
                sql: "(completive_score IS NULL OR completive_score BETWEEN 0 AND 100) AND (extraordinary_score IS NULL OR extraordinary_score BETWEEN 0 AND 100) AND (extraordinary_score IS NULL OR completive_score IS NOT NULL)");

            migrationBuilder.AddCheckConstraint(
                name: "ck_promotion_rules_threshold",
                table: "promotion_rules",
                sql: "repeat_threshold BETWEEN 1 AND 20");
        }
    }
}
