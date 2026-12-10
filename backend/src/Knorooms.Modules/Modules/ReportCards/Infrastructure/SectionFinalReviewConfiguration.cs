using Knorooms.Modules.Modules.Academic.Domain;
using Knorooms.Modules.Modules.Authorization.Domain;
using Knorooms.Modules.Modules.Grading.Domain;
using Knorooms.Modules.Modules.ReportCards.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Knorooms.Modules.Modules.ReportCards.Infrastructure;

internal sealed class SectionFinalReviewConfiguration : IEntityTypeConfiguration<SectionFinalReview>
{
    public void Configure(EntityTypeBuilder<SectionFinalReview> builder)
    {
        builder.ToTable("section_final_reviews");
        builder.HasKey(x => x.Id);
        builder.HasAlternateKey(x => new { x.TenantId, x.Id }).HasName("ak_section_final_reviews_tenant_id");
        builder.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(x => x.TenantId).HasColumnName("tenant_id").IsRequired();
        builder.Property(x => x.SectionId).HasColumnName("section_id").IsRequired();
        builder.Property(x => x.EvaluationPolicyVersionId).HasColumnName("evaluation_policy_version_id").IsRequired();
        builder.Property(x => x.TutorMembershipId).HasColumnName("tutor_membership_id").IsRequired();
        builder.Property(x => x.SourceFingerprint).HasColumnName("source_fingerprint").HasMaxLength(64).IsRequired();
        builder.Property(x => x.ApprovedByMembershipId).HasColumnName("approved_by_membership_id").IsRequired();
        builder.Property(x => x.ApprovedAtUtc).HasColumnName("approved_at_utc").IsRequired();
        builder.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").IsRequired();
        builder.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc");
        builder.HasIndex(x => new { x.TenantId, x.SectionId, x.EvaluationPolicyVersionId, x.SourceFingerprint })
            .IsUnique().HasDatabaseName("ux_section_final_reviews_fingerprint");
        builder.HasOne<SchoolSection>().WithMany().HasForeignKey(x => new { x.TenantId, x.SectionId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<EvaluationPolicyVersion>().WithMany().HasForeignKey(x => new { x.TenantId, x.EvaluationPolicyVersionId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<TenantMembership>().WithMany().HasForeignKey(x => new { x.TenantId, x.TutorMembershipId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<TenantMembership>().WithMany().HasForeignKey(x => new { x.TenantId, x.ApprovedByMembershipId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.Ignore(x => x.DomainEvents);
    }
}
