using Hisraa.Modules.Modules.Academic.Domain;
using Hisraa.Modules.Modules.Enrollments.Domain;
using Hisraa.Modules.Modules.Students.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Hisraa.Modules.Common.Persistence.Configurations;

internal sealed class PromotionRuleConfiguration : IEntityTypeConfiguration<PromotionRule>
{
    public void Configure(EntityTypeBuilder<PromotionRule> builder)
    {
        builder.ToTable("promotion_rules", table =>
            table.HasCheckConstraint("ck_promotion_rules_max_pending", "max_pending_subjects BETWEEN 0 AND 20"));
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(x => x.TenantId).HasColumnName("tenant_id").IsRequired();
        builder.Property(x => x.MaxPendingSubjects).HasColumnName("max_pending_subjects").IsRequired();
        builder.Property(x => x.AllowPendingSubjects).HasColumnName("allow_pending_subjects").HasDefaultValue(true).IsRequired();
        builder.Property(x => x.UseSpecialEvaluation).HasColumnName("use_special_evaluation").HasDefaultValue(false).IsRequired();
        builder.Property(x => x.TechnicalFailureRepeats).HasColumnName("technical_failure_repeats").HasDefaultValue(false).IsRequired();
        builder.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").IsRequired();
        builder.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc");
        builder.HasIndex(x => x.TenantId).IsUnique().HasDatabaseName("ux_promotion_rules_tenant");
        builder.Ignore(x => x.DomainEvents);
    }
}

internal sealed class StudentReinscriptionConfiguration : IEntityTypeConfiguration<StudentReinscription>
{
    public void Configure(EntityTypeBuilder<StudentReinscription> builder)
    {
        builder.ToTable("student_reinscriptions", table =>
            table.HasCheckConstraint("ck_student_reinscriptions_grade",
                "(status = 'Reinscribed' AND target_grade_level_id IS NOT NULL AND final_result <> 'Incomplete') OR " +
                "(status = 'NotReturning' AND target_grade_level_id IS NULL)"));
        builder.HasKey(x => x.Id);
        builder.HasAlternateKey(x => new { x.TenantId, x.Id }).HasName("ak_student_reinscriptions_tenant_id");
        builder.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(x => x.TenantId).HasColumnName("tenant_id").IsRequired();
        builder.Property(x => x.StudentId).HasColumnName("student_id").IsRequired();
        builder.Property(x => x.SourceEnrollmentId).HasColumnName("source_enrollment_id").IsRequired();
        builder.Property(x => x.TargetAcademicYearId).HasColumnName("target_academic_year_id").IsRequired();
        builder.Property(x => x.TargetGradeLevelId).HasColumnName("target_grade_level_id");
        builder.Property(x => x.Status).HasColumnName("status").HasConversion<string>().HasMaxLength(16).IsRequired();
        builder.Property(x => x.ComputedResult).HasColumnName("computed_result").HasConversion<string>().HasMaxLength(20).IsRequired();
        builder.Property(x => x.FinalResult).HasColumnName("final_result").HasConversion<string>().HasMaxLength(20).IsRequired();
        builder.Property(x => x.FailedSubjectsCount).HasColumnName("failed_subjects_count").IsRequired();
        builder.Property(x => x.ReceivedRequirementIds).HasColumnName("received_requirement_ids").HasColumnType("uuid[]").IsRequired();
        builder.Property(x => x.PendingSubjectIds).HasColumnName("pending_subject_ids").HasColumnType("uuid[]").IsRequired();
        builder.Property(x => x.Notes).HasColumnName("notes").HasMaxLength(1000);
        builder.Property(x => x.DecidedByUserId).HasColumnName("decided_by_user_id").IsRequired();
        builder.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").IsRequired();
        builder.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc");
        builder.HasIndex(x => new { x.TenantId, x.SourceEnrollmentId }).IsUnique().HasDatabaseName("ux_student_reinscriptions_tenant_source");
        builder.HasIndex(x => new { x.TenantId, x.TargetAcademicYearId, x.Status }).HasDatabaseName("ix_student_reinscriptions_tenant_target_status");
        builder.HasOne<StudentRecord>().WithMany()
            .HasForeignKey(x => new { x.TenantId, x.StudentId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<StudentEnrollment>().WithMany()
            .HasForeignKey(x => new { x.TenantId, x.SourceEnrollmentId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<AcademicYear>().WithMany()
            .HasForeignKey(x => new { x.TenantId, x.TargetAcademicYearId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<GradeLevel>().WithMany()
            .HasForeignKey(x => new { x.TenantId, x.TargetGradeLevelId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.Ignore(x => x.DomainEvents);
    }
}

internal sealed class SubjectRecoveryConfiguration : IEntityTypeConfiguration<SubjectRecovery>
{
    public void Configure(EntityTypeBuilder<SubjectRecovery> builder)
    {
        builder.ToTable("subject_recoveries", table =>
        {
            table.HasCheckConstraint("ck_subject_recoveries_scores",
                "(completive_score IS NULL OR completive_score BETWEEN 0 AND 100) AND " +
                "(extraordinary_score IS NULL OR extraordinary_score BETWEEN 0 AND 100) AND " +
                "(extraordinary_score IS NULL OR completive_score IS NOT NULL)");
        });
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(x => x.TenantId).HasColumnName("tenant_id").IsRequired();
        builder.Property(x => x.EnrollmentId).HasColumnName("enrollment_id").IsRequired();
        builder.Property(x => x.SubjectId).HasColumnName("subject_id").IsRequired();
        builder.Property(x => x.CompletiveScore).HasColumnName("completive_score").HasPrecision(5, 2);
        builder.Property(x => x.ExtraordinaryScore).HasColumnName("extraordinary_score").HasPrecision(5, 2);
        builder.Property(x => x.RecordedByUserId).HasColumnName("recorded_by_user_id").IsRequired();
        builder.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").IsRequired();
        builder.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc");
        builder.HasIndex(x => new { x.TenantId, x.EnrollmentId, x.SubjectId }).IsUnique().HasDatabaseName("ux_subject_recoveries_tenant_enrollment_subject");
        builder.HasOne<StudentEnrollment>().WithMany()
            .HasForeignKey(x => new { x.TenantId, x.EnrollmentId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Subject>().WithMany()
            .HasForeignKey(x => new { x.TenantId, x.SubjectId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.Ignore(x => x.DomainEvents);
    }
}

internal sealed class PendingExamAttemptConfiguration : IEntityTypeConfiguration<PendingExamAttempt>
{
    public void Configure(EntityTypeBuilder<PendingExamAttempt> builder)
    {
        builder.ToTable("pending_exam_attempts", table =>
        {
            table.HasCheckConstraint("ck_pending_exam_attempts_score", "score IS NULL OR score BETWEEN 0 AND 100");
            table.HasCheckConstraint("ck_pending_exam_attempts_number", "number >= 1");
            table.HasCheckConstraint("ck_pending_exam_attempts_retry_reason",
                "number = 1 OR (granted_by_user_id IS NOT NULL AND grant_reason IS NOT NULL)");
        });
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(x => x.TenantId).HasColumnName("tenant_id").IsRequired();
        builder.Property(x => x.SourceEnrollmentId).HasColumnName("source_enrollment_id").IsRequired();
        builder.Property(x => x.SubjectId).HasColumnName("subject_id").IsRequired();
        builder.Property(x => x.Number).HasColumnName("number").IsRequired();
        builder.Property(x => x.Score).HasColumnName("score").HasPrecision(5, 2);
        builder.Property(x => x.RecordedByUserId).HasColumnName("recorded_by_user_id");
        builder.Property(x => x.RecordedAt).HasColumnName("recorded_at");
        builder.Property(x => x.GrantedByUserId).HasColumnName("granted_by_user_id");
        builder.Property(x => x.GrantReason).HasColumnName("grant_reason").HasMaxLength(PendingExamAttempt.MaxReasonLength);
        builder.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").IsRequired();
        builder.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc");
        builder.HasIndex(x => new { x.TenantId, x.SourceEnrollmentId, x.SubjectId, x.Number }).IsUnique()
            .HasDatabaseName("ux_pending_exam_attempts_tenant_enrollment_subject_number");
        builder.HasOne<StudentEnrollment>().WithMany()
            .HasForeignKey(x => new { x.TenantId, x.SourceEnrollmentId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Subject>().WithMany()
            .HasForeignKey(x => new { x.TenantId, x.SubjectId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.Ignore(x => x.DomainEvents);
    }
}

internal sealed class PromotionDecisionConfiguration : IEntityTypeConfiguration<PromotionDecision>
{
    public void Configure(EntityTypeBuilder<PromotionDecision> builder)
    {
        builder.ToTable("promotion_decisions", table =>
            table.HasCheckConstraint("ck_promotion_decisions_result",
                "result IN ('Promoted', 'PromotedWithPending', 'SpecialEvaluation', 'Repeats')"));
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(x => x.TenantId).HasColumnName("tenant_id").IsRequired();
        builder.Property(x => x.StudentEnrollmentId).HasColumnName("student_enrollment_id").IsRequired();
        builder.Property(x => x.Outcome).HasColumnName("result").HasConversion<string>().HasMaxLength(20).IsRequired();
        builder.Property(x => x.Note).HasColumnName("note").HasMaxLength(PromotionDecision.MaxNoteLength);
        builder.Property(x => x.DecidedByUserId).HasColumnName("decided_by_user_id").IsRequired();
        builder.Property(x => x.DecidedAt).HasColumnName("decided_at").IsRequired();
        builder.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").IsRequired();
        builder.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc");
        builder.HasIndex(x => new { x.TenantId, x.StudentEnrollmentId }).IsUnique().HasDatabaseName("ux_promotion_decisions_tenant_enrollment");
        builder.HasOne<StudentEnrollment>().WithMany()
            .HasForeignKey(x => new { x.TenantId, x.StudentEnrollmentId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.Ignore(x => x.DomainEvents);
    }
}
