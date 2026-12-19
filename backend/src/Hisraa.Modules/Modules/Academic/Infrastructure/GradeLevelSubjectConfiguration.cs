using Hisraa.Modules.Modules.Academic.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Hisraa.Modules.Modules.Academic.Infrastructure;

internal sealed class GradeLevelSubjectConfiguration : IEntityTypeConfiguration<GradeLevelSubject>
{
    public void Configure(EntityTypeBuilder<GradeLevelSubject> builder)
    {
        builder.ToTable("grade_level_subjects");
        builder.HasKey(x => x.Id);
        builder.HasAlternateKey(x => new { x.TenantId, x.Id }).HasName("ak_grade_level_subjects_tenant_id");
        builder.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(x => x.TenantId).HasColumnName("tenant_id").IsRequired();
        builder.Property(x => x.GradeLevelId).HasColumnName("grade_level_id").IsRequired();
        builder.Property(x => x.SubjectId).HasColumnName("subject_id").IsRequired();
        builder.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").IsRequired();
        builder.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc");
        builder.HasIndex(x => new { x.TenantId, x.GradeLevelId, x.SubjectId })
            .IsUnique()
            .HasDatabaseName("ux_grade_level_subjects_tenant_grade_subject");
        builder.HasIndex(x => new { x.TenantId, x.SubjectId })
            .HasDatabaseName("ix_grade_level_subjects_tenant_subject");
        builder.HasOne<GradeLevel>().WithMany().HasForeignKey(x => new { x.TenantId, x.GradeLevelId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<Subject>().WithMany().HasForeignKey(x => new { x.TenantId, x.SubjectId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Cascade);
        builder.Ignore(x => x.DomainEvents);
    }
}
