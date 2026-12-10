using Knorooms.Modules.Modules.Authorization.Domain;
using Knorooms.Modules.Modules.Enrollments.Domain;
using Knorooms.Modules.Modules.Files.Domain;
using Knorooms.Modules.Modules.Students.Domain;
using Knorooms.Modules.Modules.Tenants.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Knorooms.Modules.Common.Persistence.Configurations;

internal sealed class StudentHealthProfileConfiguration : IEntityTypeConfiguration<StudentHealthProfile>
{
    public void Configure(EntityTypeBuilder<StudentHealthProfile> builder)
    {
        builder.ToTable("student_health_profiles");
        builder.HasKey(x => x.Id);
        builder.HasAlternateKey(x => new { x.TenantId, x.Id }).HasName("ak_student_health_profiles_tenant_id");

        builder.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(x => x.TenantId).HasColumnName("tenant_id").IsRequired();
        builder.Property(x => x.StudentId).HasColumnName("student_id").IsRequired();
        builder.Property(x => x.BloodType).HasColumnName("blood_type").HasMaxLength(8);
        builder.Property(x => x.InsuranceProvider).HasColumnName("insurance_provider").HasMaxLength(80);
        builder.Property(x => x.InsurancePolicyNumber).HasColumnName("insurance_policy_number").HasMaxLength(64);
        builder.Property(x => x.Allergies).HasColumnName("allergies").HasMaxLength(500);
        builder.Property(x => x.MedicalConditions).HasColumnName("medical_conditions").HasMaxLength(500);
        builder.Property(x => x.SpecialEducationalNeeds).HasColumnName("special_educational_needs").HasMaxLength(500);
        builder.Property(x => x.EmergencyContactName).HasColumnName("emergency_contact_name").HasMaxLength(120);
        builder.Property(x => x.EmergencyContactRelationship).HasColumnName("emergency_contact_relationship").HasMaxLength(64);
        builder.Property(x => x.EmergencyContactPhone).HasColumnName("emergency_contact_phone").HasMaxLength(32);
        builder.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").IsRequired();
        builder.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc");

        builder.HasIndex(x => new { x.TenantId, x.StudentId })
            .IsUnique()
            .HasDatabaseName("ux_student_health_profiles_tenant_student");

        builder.HasOne<StudentRecord>()
            .WithMany()
            .HasForeignKey(x => new { x.TenantId, x.StudentId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id })
            .OnDelete(DeleteBehavior.Cascade);

        builder.Ignore(x => x.DomainEvents);
    }
}

internal sealed class EnrollmentDocumentRequirementConfiguration : IEntityTypeConfiguration<EnrollmentDocumentRequirement>
{
    public void Configure(EntityTypeBuilder<EnrollmentDocumentRequirement> builder)
    {
        builder.ToTable("enrollment_document_requirements");
        builder.HasKey(x => x.Id);
        builder.HasAlternateKey(x => new { x.TenantId, x.Id }).HasName("ak_enrollment_document_requirements_tenant_id");

        builder.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(x => x.TenantId).HasColumnName("tenant_id").IsRequired();
        builder.Property(x => x.DocumentTypeCode).HasColumnName("document_type_code").HasMaxLength(48).IsRequired();
        builder.Property(x => x.DisplayName).HasColumnName("display_name").HasMaxLength(120).IsRequired();
        builder.Property(x => x.Description).HasColumnName("description").HasMaxLength(300);
        builder.Property(x => x.Scope).HasColumnName("scope").HasConversion<string>().HasMaxLength(32).IsRequired();
        builder.Property(x => x.AppliesToStage).HasColumnName("applies_to_stage").HasMaxLength(32).IsRequired();
        builder.Property(x => x.AppliesToAdmissionType).HasColumnName("applies_to_admission_type").HasMaxLength(32).IsRequired();
        builder.Property(x => x.IsMandatory).HasColumnName("is_mandatory").HasDefaultValue(true).IsRequired();
        builder.Property(x => x.IsActive).HasColumnName("is_active").HasDefaultValue(true).IsRequired();
        builder.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").IsRequired();
        builder.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc");

        builder.HasIndex(x => new { x.TenantId, x.DocumentTypeCode })
            .IsUnique()
            .HasDatabaseName("ux_enrollment_doc_requirements_tenant_code");

        builder.HasOne<Institution>()
            .WithMany()
            .HasForeignKey(x => x.TenantId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.Ignore(x => x.DomainEvents);
    }
}

internal sealed class StudentDocumentSubmissionConfiguration : IEntityTypeConfiguration<StudentDocumentSubmission>
{
    public void Configure(EntityTypeBuilder<StudentDocumentSubmission> builder)
    {
        builder.ToTable("student_document_submissions");
        builder.HasKey(x => x.Id);
        builder.HasAlternateKey(x => new { x.TenantId, x.Id }).HasName("ak_student_document_submissions_tenant_id");

        builder.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(x => x.TenantId).HasColumnName("tenant_id").IsRequired();
        builder.Property(x => x.StudentId).HasColumnName("student_id").IsRequired();
        builder.Property(x => x.EnrollmentId).HasColumnName("enrollment_id");
        builder.Property(x => x.RequirementId).HasColumnName("requirement_id").IsRequired();
        builder.Property(x => x.StoredFileId).HasColumnName("stored_file_id");
        builder.Property(x => x.Status).HasColumnName("status").HasConversion<string>().HasMaxLength(24).IsRequired();
        builder.Property(x => x.Revision).HasColumnName("revision").IsConcurrencyToken().IsRequired();
        builder.Property(x => x.ReviewedByUserId).HasColumnName("reviewed_by_user_id");
        builder.Property(x => x.ReviewedAtUtc).HasColumnName("reviewed_at_utc");
        builder.Property(x => x.ReviewNotes).HasColumnName("review_notes").HasMaxLength(300);
        builder.Property(x => x.ExpiresAtDate).HasColumnName("expires_at_date");
        builder.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").IsRequired();
        builder.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc");

        builder.HasIndex(x => new { x.TenantId, x.StudentId, x.RequirementId })
            .IsUnique()
            .HasFilter("enrollment_id IS NULL")
            .HasDatabaseName("ux_student_doc_submissions_permanent");

        builder.HasIndex(x => new { x.TenantId, x.EnrollmentId, x.RequirementId })
            .IsUnique()
            .HasFilter("enrollment_id IS NOT NULL")
            .HasDatabaseName("ux_student_doc_submissions_annual");

        builder.HasOne<StudentRecord>()
            .WithMany()
            .HasForeignKey(x => new { x.TenantId, x.StudentId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id })
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne<StudentEnrollment>()
            .WithMany()
            .HasForeignKey(x => new { x.TenantId, x.EnrollmentId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id })
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne<EnrollmentDocumentRequirement>()
            .WithMany()
            .HasForeignKey(x => new { x.TenantId, x.RequirementId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id })
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne<StoredFile>()
            .WithMany()
            .HasForeignKey(x => new { x.TenantId, x.StoredFileId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id })
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne<TenantMembership>()
            .WithMany()
            .HasForeignKey(x => new { x.TenantId, x.ReviewedByUserId })
            .HasPrincipalKey(x => new { x.TenantId, x.UserId })
            .OnDelete(DeleteBehavior.Restrict);

        builder.Ignore(x => x.DomainEvents);
    }
}
