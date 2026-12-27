using Hisraa.Modules.Modules.Authorization.Domain;
using Hisraa.Modules.Modules.Enrollments.Domain;
using Hisraa.Modules.Modules.ReportCards.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Hisraa.Modules.Modules.ReportCards.Infrastructure;

internal sealed class ReportCardObservationConfiguration : IEntityTypeConfiguration<ReportCardObservation>
{
    public void Configure(EntityTypeBuilder<ReportCardObservation> builder)
    {
        builder.ToTable("report_card_observations", table => table.HasCheckConstraint(
            "ck_report_card_observations_period", "period_code IN ('P1', 'P2', 'P3', 'P4', 'FINAL')"));
        builder.HasKey(x => x.Id);
        builder.HasAlternateKey(x => new { x.TenantId, x.Id }).HasName("ak_report_card_observations_tenant_id");
        builder.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(x => x.TenantId).HasColumnName("tenant_id").IsRequired();
        builder.Property(x => x.EnrollmentId).HasColumnName("enrollment_id").IsRequired();
        builder.Property(x => x.PeriodCode).HasColumnName("period_code").HasMaxLength(16).IsRequired();
        builder.Property(x => x.Text).HasColumnName("text").HasMaxLength(ReportCardObservation.MaxLength).IsRequired();
        builder.Property(x => x.AuthorMembershipId).HasColumnName("author_membership_id").IsRequired();
        builder.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").IsRequired();
        builder.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc");
        builder.HasIndex(x => new { x.TenantId, x.EnrollmentId, x.PeriodCode }).IsUnique().HasDatabaseName("ux_report_card_observations_period");
        builder.HasOne<StudentEnrollment>().WithMany().HasForeignKey(x => new { x.TenantId, x.EnrollmentId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<TenantMembership>().WithMany().HasForeignKey(x => new { x.TenantId, x.AuthorMembershipId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.Ignore(x => x.DomainEvents);
    }
}
