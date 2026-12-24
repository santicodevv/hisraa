using Hisraa.Modules.Modules.Academic.Domain;
using Hisraa.Modules.Modules.TechnicalTracks.Domain;
using Hisraa.Modules.Modules.Tenants.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Hisraa.Modules.Modules.TechnicalTracks.Infrastructure;

internal sealed class TechnicalTrackConfiguration : IEntityTypeConfiguration<TechnicalTrack>
{
    public void Configure(EntityTypeBuilder<TechnicalTrack> builder)
    {
        builder.ToTable("technical_tracks", table =>
            table.HasCheckConstraint("ck_technical_tracks_capacity", "capacity IS NULL OR capacity >= 1"));
        builder.HasKey(x => x.Id);
        builder.HasAlternateKey(x => new { x.TenantId, x.Id }).HasName("ak_technical_tracks_tenant_id");
        builder.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(x => x.TenantId).HasColumnName("tenant_id").IsRequired();
        builder.Property(x => x.Code).HasColumnName("code").HasMaxLength(TechnicalTrack.CodeMaxLength).IsRequired();
        builder.Property(x => x.Name).HasColumnName("name").HasMaxLength(TechnicalTrack.NameMaxLength).IsRequired();
        builder.Property(x => x.Capacity).HasColumnName("capacity");
        builder.Property(x => x.IsActive).HasColumnName("is_active").IsRequired();
        builder.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").IsRequired();
        builder.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc");
        builder.HasIndex(x => new { x.TenantId, x.Code }).IsUnique().HasDatabaseName("ux_technical_tracks_tenant_code");
        builder.HasOne<Institution>().WithMany().HasForeignKey(x => x.TenantId)
            .OnDelete(DeleteBehavior.Restrict);
        builder.Ignore(x => x.DomainEvents);
    }
}

internal sealed class TechnicalTrackSubjectConfiguration : IEntityTypeConfiguration<TechnicalTrackSubject>
{
    public void Configure(EntityTypeBuilder<TechnicalTrackSubject> builder)
    {
        builder.ToTable("technical_track_subjects");
        builder.HasKey(x => x.Id);
        builder.HasAlternateKey(x => new { x.TenantId, x.Id }).HasName("ak_technical_track_subjects_tenant_id");
        builder.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(x => x.TenantId).HasColumnName("tenant_id").IsRequired();
        builder.Property(x => x.TechnicalTrackId).HasColumnName("technical_track_id").IsRequired();
        builder.Property(x => x.GradeLevelId).HasColumnName("grade_level_id").IsRequired();
        builder.Property(x => x.SubjectId).HasColumnName("subject_id").IsRequired();
        builder.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").IsRequired();
        builder.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc");
        builder.HasIndex(x => new { x.TenantId, x.TechnicalTrackId, x.GradeLevelId, x.SubjectId })
            .IsUnique()
            .HasDatabaseName("ux_technical_track_subjects_tenant_track_grade_subject");
        builder.HasIndex(x => new { x.TenantId, x.GradeLevelId }).HasDatabaseName("ix_technical_track_subjects_tenant_grade");
        builder.HasIndex(x => new { x.TenantId, x.SubjectId }).HasDatabaseName("ix_technical_track_subjects_tenant_subject");
        builder.HasOne<TechnicalTrack>().WithMany().HasForeignKey(x => new { x.TenantId, x.TechnicalTrackId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<GradeLevel>().WithMany().HasForeignKey(x => new { x.TenantId, x.GradeLevelId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<Subject>().WithMany().HasForeignKey(x => new { x.TenantId, x.SubjectId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Cascade);
        builder.Ignore(x => x.DomainEvents);
    }
}

internal sealed class TechnicalGroupConfiguration : IEntityTypeConfiguration<TechnicalGroup>
{
    public void Configure(EntityTypeBuilder<TechnicalGroup> builder)
    {
        builder.ToTable("technical_groups");
        builder.HasKey(x => x.Id);
        builder.HasAlternateKey(x => new { x.TenantId, x.Id }).HasName("ak_technical_groups_tenant_id");
        builder.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(x => x.TenantId).HasColumnName("tenant_id").IsRequired();
        builder.Property(x => x.AcademicYearId).HasColumnName("academic_year_id").IsRequired();
        builder.Property(x => x.GradeLevelId).HasColumnName("grade_level_id").IsRequired();
        builder.Property(x => x.TechnicalTrackId).HasColumnName("technical_track_id").IsRequired();
        builder.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").IsRequired();
        builder.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc");
        builder.HasIndex(x => new { x.TenantId, x.AcademicYearId, x.GradeLevelId, x.TechnicalTrackId })
            .IsUnique()
            .HasDatabaseName("ux_technical_groups_tenant_year_grade_track");
        builder.HasOne<AcademicYear>().WithMany().HasForeignKey(x => new { x.TenantId, x.AcademicYearId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<GradeLevel>().WithMany().HasForeignKey(x => new { x.TenantId, x.GradeLevelId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<TechnicalTrack>().WithMany().HasForeignKey(x => new { x.TenantId, x.TechnicalTrackId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.Ignore(x => x.DomainEvents);
    }
}
