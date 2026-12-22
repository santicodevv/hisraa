using Hisraa.Modules.Modules.Academic.Domain;
using Hisraa.Modules.Modules.Enrollments.Domain;
using Hisraa.Modules.Modules.Students.Domain;
using Hisraa.Modules.Modules.TechnicalTracks.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Hisraa.Modules.Modules.Enrollments.Infrastructure;

internal sealed class StudentEnrollmentConfiguration : IEntityTypeConfiguration<StudentEnrollment>
{
    public void Configure(EntityTypeBuilder<StudentEnrollment> builder)
    {
        builder.ToTable("student_enrollments");
        builder.HasKey(x => x.Id);
        builder.HasAlternateKey(x => new { x.TenantId, x.Id }).HasName("ak_student_enrollments_tenant_id");

        builder.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(x => x.TenantId).HasColumnName("tenant_id").IsRequired();
        builder.Property(x => x.StudentId).HasColumnName("student_id").IsRequired();
        builder.Property(x => x.AcademicYearId).HasColumnName("academic_year_id").IsRequired();
        builder.Property(x => x.SectionId).HasColumnName("section_id").IsRequired();
        builder.Property(x => x.Status).HasColumnName("status").HasConversion<string>().HasMaxLength(32).IsRequired();
        builder.Property(x => x.AdmissionType).HasColumnName("admission_type").HasConversion<string>().HasMaxLength(24).HasDefaultValue(EnrollmentAdmissionType.NewAdmission).IsRequired();
        builder.Property(x => x.IsRepeatingGrade).HasColumnName("is_repeating_grade").HasDefaultValue(false).IsRequired();
        builder.Property(x => x.ScholarshipStatus).HasColumnName("scholarship_status").HasConversion<string>().HasMaxLength(24).HasDefaultValue(ScholarshipStatus.None).IsRequired();
        builder.Property(x => x.ScholarshipNotes).HasColumnName("scholarship_notes").HasMaxLength(200);
        builder.Property(x => x.PreviousSchoolName).HasColumnName("previous_school_name").HasMaxLength(160);
        builder.Property(x => x.PreviousSchoolMinerdCode).HasColumnName("previous_school_minerd_code").HasMaxLength(32);
        builder.Property(x => x.StatusReason).HasColumnName("status_reason").HasMaxLength(300);
        builder.Property(x => x.StatusChangedAtUtc).HasColumnName("status_changed_at_utc");
        builder.Property(x => x.EnrolledAtUtc).HasColumnName("enrolled_at_utc").IsRequired();
        builder.Property(x => x.TechnicalTrackId).HasColumnName("technical_track_id");
        builder.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").IsRequired();
        builder.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc");

        // Un expediente estudiantil solo puede tener una matrícula por año escolar en el mismo colegio.
        builder.HasIndex(x => new { x.TenantId, x.StudentId, x.AcademicYearId })
            .IsUnique()
            .HasDatabaseName("ux_student_enrollments_tenant_student_year");

        builder.HasOne<StudentRecord>()
            .WithMany()
            .HasForeignKey(x => new { x.TenantId, x.StudentId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id })
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne<AcademicYear>()
            .WithMany()
            .HasForeignKey(x => new { x.TenantId, x.AcademicYearId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id })
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne<SchoolSection>()
            .WithMany()
            .HasForeignKey(x => new { x.TenantId, x.SectionId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id })
            .OnDelete(DeleteBehavior.Restrict);

        // Cupo por técnica, grado y año: se cuenta por año y técnica.
        builder.HasIndex(x => new { x.TenantId, x.AcademicYearId, x.TechnicalTrackId })
            .HasDatabaseName("ix_student_enrollments_tenant_year_technical_track");

        builder.HasOne<TechnicalTrack>()
            .WithMany()
            .HasForeignKey(x => new { x.TenantId, x.TechnicalTrackId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id })
            .OnDelete(DeleteBehavior.Restrict);

        builder.Ignore(x => x.DomainEvents);
    }
}
