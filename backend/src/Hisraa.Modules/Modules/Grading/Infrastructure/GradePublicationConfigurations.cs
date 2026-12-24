using Hisraa.Modules.Modules.Academic.Domain;
using Hisraa.Modules.Modules.Authorization.Domain;
using Hisraa.Modules.Modules.Enrollments.Domain;
using Hisraa.Modules.Modules.Grading.Domain;
using Hisraa.Modules.Modules.TechnicalTracks.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Hisraa.Modules.Modules.Grading.Infrastructure;

internal sealed class GradePeriodPublicationConfiguration : IEntityTypeConfiguration<GradePeriodPublication>
{
    public void Configure(EntityTypeBuilder<GradePeriodPublication> builder)
    {
        builder.ToTable("grade_period_publications", table =>
        {
            table.HasCheckConstraint("ck_grade_period_publications_period", "period_code IN ('P1', 'P2', 'P3', 'P4')");
            table.HasCheckConstraint("ck_grade_period_publications_version", "version_number > 0 AND enrollment_count > 0");
            table.HasCheckConstraint("ck_grade_period_publications_single_class", "num_nonnulls(section_id, technical_group_id) = 1");
        });
        builder.HasKey(x => x.Id);
        builder.HasAlternateKey(x => new { x.TenantId, x.Id }).HasName("ak_grade_period_publications_tenant_id");
        builder.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(x => x.TenantId).HasColumnName("tenant_id").IsRequired();
        builder.Property(x => x.TeacherAssignmentId).HasColumnName("teacher_assignment_id").IsRequired();
        builder.Property(x => x.SectionId).HasColumnName("section_id");
        builder.Property(x => x.TechnicalGroupId).HasColumnName("technical_group_id");
        builder.Property(x => x.AcademicYearId).HasColumnName("academic_year_id").IsRequired();
        builder.Property(x => x.EvaluationPolicyVersionId).HasColumnName("evaluation_policy_version_id").IsRequired();
        builder.Property(x => x.PeriodCode).HasColumnName("period_code").HasMaxLength(16).IsRequired();
        builder.Property(x => x.VersionNumber).HasColumnName("version_number").IsRequired();
        builder.Property(x => x.PublishedByMembershipId).HasColumnName("published_by_membership_id").IsRequired();
        builder.Property(x => x.PublishedAtUtc).HasColumnName("published_at_utc").IsRequired();
        builder.Property(x => x.IsCurrent).HasColumnName("is_current").IsRequired();
        builder.Property(x => x.ReopenedAtUtc).HasColumnName("reopened_at_utc");
        builder.Property(x => x.ReopenReason).HasColumnName("reopen_reason").HasMaxLength(400);
        builder.Property(x => x.SupersedesPublicationId).HasColumnName("supersedes_publication_id");
        builder.Property(x => x.RosterFingerprint).HasColumnName("roster_fingerprint").HasMaxLength(64).IsRequired();
        builder.Property(x => x.EnrollmentCount).HasColumnName("enrollment_count").IsRequired();
        builder.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").IsRequired();
        builder.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc");
        builder.HasIndex(x => new { x.TenantId, x.TeacherAssignmentId, x.PeriodCode, x.VersionNumber })
            .IsUnique().HasDatabaseName("ux_grade_period_publications_version");
        builder.HasIndex(x => new { x.TenantId, x.TeacherAssignmentId, x.PeriodCode })
            .IsUnique().HasFilter("is_current").HasDatabaseName("ux_grade_period_publications_current");
        builder.HasIndex(x => new { x.TenantId, x.SectionId, x.EvaluationPolicyVersionId, x.IsCurrent });
        builder.HasOne<TeacherAssignment>().WithMany().HasForeignKey(x => new { x.TenantId, x.TeacherAssignmentId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<SchoolSection>().WithMany().HasForeignKey(x => new { x.TenantId, x.SectionId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<TechnicalGroup>().WithMany().HasForeignKey(x => new { x.TenantId, x.TechnicalGroupId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<AcademicYear>().WithMany().HasForeignKey(x => new { x.TenantId, x.AcademicYearId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<EvaluationPolicyVersion>().WithMany().HasForeignKey(x => new { x.TenantId, x.EvaluationPolicyVersionId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<TenantMembership>().WithMany().HasForeignKey(x => new { x.TenantId, x.PublishedByMembershipId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<GradePeriodPublication>().WithMany().HasForeignKey(x => new { x.TenantId, x.SupersedesPublicationId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.Ignore(x => x.DomainEvents);
    }
}

internal sealed class PublishedGradeScoreConfiguration : IEntityTypeConfiguration<PublishedGradeScore>
{
    public void Configure(EntityTypeBuilder<PublishedGradeScore> builder)
    {
        builder.ToTable("published_grade_scores", table => table.HasCheckConstraint("ck_published_grade_scores_score", "numeric_score BETWEEN 0 AND 100"));
        builder.HasKey(x => x.Id);
        builder.HasAlternateKey(x => new { x.TenantId, x.Id }).HasName("ak_published_grade_scores_tenant_id");
        builder.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(x => x.TenantId).HasColumnName("tenant_id").IsRequired();
        builder.Property(x => x.PublicationId).HasColumnName("publication_id").IsRequired();
        builder.Property(x => x.EnrollmentId).HasColumnName("enrollment_id").IsRequired();
        builder.Property(x => x.NumericScore).HasColumnName("numeric_score").HasPrecision(5, 2).IsRequired();
        builder.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").IsRequired();
        builder.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc");
        builder.HasIndex(x => new { x.TenantId, x.PublicationId, x.EnrollmentId }).IsUnique().HasDatabaseName("ux_published_grade_scores_enrollment");
        builder.HasOne<GradePeriodPublication>().WithMany().HasForeignKey(x => new { x.TenantId, x.PublicationId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<StudentEnrollment>().WithMany().HasForeignKey(x => new { x.TenantId, x.EnrollmentId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.Ignore(x => x.DomainEvents);
    }
}
