using Hisraa.Modules.Modules.Academic.Domain;
using Hisraa.Modules.Modules.Students.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Hisraa.Modules.Common.Persistence.Configurations;

internal sealed class AdmissionApplicationConfiguration : IEntityTypeConfiguration<AdmissionApplication>
{
    public void Configure(EntityTypeBuilder<AdmissionApplication> builder)
    {
        builder.ToTable("admission_applications", table =>
        {
            table.HasCheckConstraint("ck_admission_applications_decision",
                "(status = 'Pending' AND decided_at_utc IS NULL AND student_id IS NULL) OR " +
                "(status = 'Accepted' AND decided_at_utc IS NOT NULL AND student_id IS NOT NULL) OR " +
                "(status = 'Rejected' AND decided_at_utc IS NOT NULL AND decision_reason IS NOT NULL AND student_id IS NULL)");
        });
        builder.HasKey(x => x.Id);
        builder.HasAlternateKey(x => new { x.TenantId, x.Id }).HasName("ak_admission_applications_tenant_id");
        builder.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(x => x.TenantId).HasColumnName("tenant_id").IsRequired();
        builder.Property(x => x.AcademicYearId).HasColumnName("academic_year_id").IsRequired();
        builder.Property(x => x.RequestedGradeLevelId).HasColumnName("requested_grade_level_id").IsRequired();
        builder.Property(x => x.Status).HasColumnName("status").HasConversion<string>().HasMaxLength(16).IsRequired();
        builder.Property(x => x.FirstName).HasColumnName("first_name").HasMaxLength(120).IsRequired();
        builder.Property(x => x.LastName).HasColumnName("last_name").HasMaxLength(120).IsRequired();
        builder.Property(x => x.BirthDate).HasColumnName("birth_date").IsRequired();
        builder.Property(x => x.Sex).HasColumnName("sex").HasConversion<string>().HasMaxLength(16).IsRequired();
        builder.Property(x => x.Nationality).HasColumnName("nationality").HasMaxLength(64).IsRequired();
        builder.Property(x => x.BirthPlace).HasColumnName("birth_place").HasMaxLength(160);
        builder.Property(x => x.NationalIdNumber).HasColumnName("national_id_number").HasMaxLength(32);
        builder.Property(x => x.Province).HasColumnName("province").HasMaxLength(64);
        builder.Property(x => x.Municipality).HasColumnName("municipality").HasMaxLength(64);
        builder.Property(x => x.Sector).HasColumnName("sector").HasMaxLength(80);
        builder.Property(x => x.StreetAddress).HasColumnName("street_address").HasMaxLength(200);
        builder.Property(x => x.PreviousSchoolName).HasColumnName("previous_school_name").HasMaxLength(160);
        builder.Property(x => x.PreviousSchoolCode).HasColumnName("previous_school_code").HasMaxLength(32);
        builder.Property(x => x.GuardianFullName).HasColumnName("guardian_full_name").HasMaxLength(160).IsRequired();
        builder.Property(x => x.GuardianRelationship).HasColumnName("guardian_relationship").HasMaxLength(40).IsRequired();
        builder.Property(x => x.GuardianPhoneNumber).HasColumnName("guardian_phone_number").HasMaxLength(32);
        builder.Property(x => x.GuardianEmail).HasColumnName("guardian_email").HasMaxLength(254);
        builder.Property(x => x.GuardianNationalIdNumber).HasColumnName("guardian_national_id_number").HasMaxLength(32);
        builder.Property(x => x.Notes).HasColumnName("notes").HasMaxLength(1000);
        builder.Property(x => x.ReceivedRequirementIds).HasColumnName("received_requirement_ids").HasColumnType("uuid[]").IsRequired();
        builder.Property(x => x.CreatedByUserId).HasColumnName("created_by_user_id").IsRequired();
        builder.Property(x => x.DecidedByUserId).HasColumnName("decided_by_user_id");
        builder.Property(x => x.DecidedAtUtc).HasColumnName("decided_at_utc");
        builder.Property(x => x.DecisionReason).HasColumnName("decision_reason").HasMaxLength(500);
        builder.Property(x => x.StudentId).HasColumnName("student_id");
        builder.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").IsRequired();
        builder.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc");
        builder.HasIndex(x => new { x.TenantId, x.Status, x.CreatedAtUtc }).HasDatabaseName("ix_admission_applications_tenant_status_created");
        builder.HasIndex(x => new { x.TenantId, x.StudentId }).IsUnique().HasFilter("student_id IS NOT NULL")
            .HasDatabaseName("ux_admission_applications_tenant_student");
        builder.HasOne<AcademicYear>().WithMany()
            .HasForeignKey(x => new { x.TenantId, x.AcademicYearId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<GradeLevel>().WithMany()
            .HasForeignKey(x => new { x.TenantId, x.RequestedGradeLevelId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<StudentRecord>().WithMany()
            .HasForeignKey(x => new { x.TenantId, x.StudentId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.Ignore(x => x.DomainEvents);
    }
}
