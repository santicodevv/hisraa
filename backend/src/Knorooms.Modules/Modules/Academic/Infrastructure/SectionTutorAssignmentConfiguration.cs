using Knorooms.Modules.Modules.Academic.Domain;
using Knorooms.Modules.Modules.Authorization.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Knorooms.Modules.Modules.Academic.Infrastructure;

internal sealed class SectionTutorAssignmentConfiguration : IEntityTypeConfiguration<SectionTutorAssignment>
{
    public void Configure(EntityTypeBuilder<SectionTutorAssignment> builder)
    {
        builder.ToTable("section_tutor_assignments");
        builder.HasKey(x => x.Id);
        builder.HasAlternateKey(x => new { x.TenantId, x.Id }).HasName("ak_section_tutor_assignments_tenant_id");
        builder.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(x => x.TenantId).HasColumnName("tenant_id").IsRequired();
        builder.Property(x => x.SectionId).HasColumnName("section_id").IsRequired();
        builder.Property(x => x.TutorMembershipId).HasColumnName("tutor_membership_id").IsRequired();
        builder.Property(x => x.RevisionNumber).HasColumnName("revision_number").HasDefaultValue(1).IsRequired();
        builder.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").IsRequired();
        builder.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc");
        builder.HasIndex(x => new { x.TenantId, x.SectionId }).IsUnique().HasDatabaseName("ux_section_tutor_assignments_section");
        builder.HasOne<SchoolSection>().WithMany().HasForeignKey(x => new { x.TenantId, x.SectionId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<TenantMembership>().WithMany().HasForeignKey(x => new { x.TenantId, x.TutorMembershipId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.Ignore(x => x.DomainEvents);
    }
}
