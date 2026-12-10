using Knorooms.Modules.Modules.Authorization.Domain;
using Knorooms.Modules.Modules.Files.Domain;
using Knorooms.Modules.Modules.Students.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Knorooms.Modules.Common.Persistence.Configurations;

internal sealed class GuardianIdentityDocumentConfiguration : IEntityTypeConfiguration<GuardianIdentityDocument>
{
    public void Configure(EntityTypeBuilder<GuardianIdentityDocument> builder)
    {
        builder.ToTable("guardian_identity_documents", table =>
        {
            table.HasCheckConstraint("ck_guardian_identity_documents_files",
                "(pdf_file_id IS NOT NULL AND front_file_id IS NULL AND back_file_id IS NULL) OR " +
                "(pdf_file_id IS NULL AND front_file_id IS NOT NULL AND back_file_id IS NOT NULL AND front_file_id <> back_file_id)");
            table.HasCheckConstraint("ck_guardian_identity_documents_verification",
                "(verified_by_user_id IS NULL AND verified_at_utc IS NULL) OR " +
                "(verified_by_user_id IS NOT NULL AND verified_at_utc IS NOT NULL)");
        });
        builder.HasKey(x => x.Id);
        builder.HasAlternateKey(x => new { x.TenantId, x.Id })
            .HasName("ak_guardian_identity_documents_tenant_id");
        builder.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(x => x.TenantId).HasColumnName("tenant_id").IsRequired();
        builder.Property(x => x.GuardianId).HasColumnName("guardian_id").IsRequired();
        builder.Property(x => x.PdfFileId).HasColumnName("pdf_file_id");
        builder.Property(x => x.FrontFileId).HasColumnName("front_file_id");
        builder.Property(x => x.BackFileId).HasColumnName("back_file_id");
        builder.Property(x => x.Revision).HasColumnName("revision").IsConcurrencyToken().IsRequired();
        builder.Property(x => x.VerifiedByUserId).HasColumnName("verified_by_user_id");
        builder.Property(x => x.VerifiedAtUtc).HasColumnName("verified_at_utc");
        builder.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").IsRequired();
        builder.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc");
        builder.HasIndex(x => new { x.TenantId, x.GuardianId }).IsUnique()
            .HasDatabaseName("ux_guardian_identity_documents_tenant_guardian");
        builder.HasOne<Guardian>().WithMany()
            .HasForeignKey(x => new { x.TenantId, x.GuardianId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<StoredFile>().WithMany()
            .HasForeignKey(x => new { x.TenantId, x.PdfFileId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<StoredFile>().WithMany()
            .HasForeignKey(x => new { x.TenantId, x.FrontFileId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<StoredFile>().WithMany()
            .HasForeignKey(x => new { x.TenantId, x.BackFileId })
            .HasPrincipalKey(x => new { x.TenantId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<TenantMembership>().WithMany()
            .HasForeignKey(x => new { x.TenantId, x.VerifiedByUserId })
            .HasPrincipalKey(x => new { x.TenantId, x.UserId }).OnDelete(DeleteBehavior.Restrict);
        builder.Ignore(x => x.DomainEvents);
    }
}
