using Hisraa.Modules.Modules.Academic.Domain;
using Hisraa.Modules.Modules.Attendance.Domain;
using Hisraa.Modules.Modules.Authorization.Domain;
using Hisraa.Modules.Modules.Enrollments.Domain;
using Hisraa.Modules.Modules.TechnicalTracks.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Hisraa.Modules.Modules.Attendance.Infrastructure;

internal sealed class CourseAttendanceRecordConfiguration : IEntityTypeConfiguration<CourseAttendanceRecord>
{
    public void Configure(EntityTypeBuilder<CourseAttendanceRecord> builder)
    {
        builder.ToTable("course_attendance_records", table => table.HasCheckConstraint(
            "ck_course_attendance_records_single_class", "num_nonnulls(section_id, technical_group_id) = 1"));
        builder.HasKey(x => x.Id);
        builder.HasAlternateKey(x => new { x.TenantId, x.Id })
            .HasName("ak_course_attendance_records_tenant_id");

        builder.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(x => x.TenantId).HasColumnName("tenant_id").IsRequired();
        builder.Property(x => x.EnrollmentId).HasColumnName("enrollment_id").IsRequired();
        builder.Property(x => x.SectionId).HasColumnName("section_id");
        builder.Property(x => x.TechnicalGroupId).HasColumnName("technical_group_id");
        builder.Property(x => x.TeacherAssignmentId).HasColumnName("teacher_assignment_id").IsRequired();
        builder.Property(x => x.RecordedByMembershipId).HasColumnName("recorded_by_membership_id").IsRequired();
        builder.Property(x => x.AttendanceDate).HasColumnName("attendance_date").IsRequired();
        builder.Property(x => x.Status).HasColumnName("status").HasConversion<string>().HasMaxLength(32).IsRequired();
        builder.Property(x => x.JustificationNote).HasColumnName("justification_note").HasMaxLength(300);
        builder.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").IsRequired();
        builder.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc");

        builder.HasIndex(x => new
        {
            x.TenantId,
            x.TeacherAssignmentId,
            x.RecordedByMembershipId,
            x.EnrollmentId,
            x.AttendanceDate
        }).IsUnique().HasDatabaseName("ux_course_attendance_records_teacher_enrollment_date");

        builder.HasOne<StudentEnrollment>().WithMany()
            .HasForeignKey(x => new { x.TenantId, x.EnrollmentId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id })
            .OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<SchoolSection>().WithMany()
            .HasForeignKey(x => new { x.TenantId, x.SectionId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id })
            .OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<TechnicalGroup>().WithMany()
            .HasForeignKey(x => new { x.TenantId, x.TechnicalGroupId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id })
            .OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<TeacherAssignment>().WithMany()
            .HasForeignKey(x => new { x.TenantId, x.TeacherAssignmentId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id })
            .OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<TenantMembership>().WithMany()
            .HasForeignKey(x => new { x.TenantId, x.RecordedByMembershipId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id })
            .OnDelete(DeleteBehavior.Restrict);

        builder.Ignore(x => x.DomainEvents);
    }
}
