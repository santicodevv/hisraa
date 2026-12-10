using Knorooms.Modules.Modules.Identity.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Knorooms.Modules.Modules.Identity.Infrastructure;

internal sealed class UserMfaEnrollmentConfiguration : IEntityTypeConfiguration<UserMfaEnrollment>
{
    public void Configure(EntityTypeBuilder<UserMfaEnrollment> builder)
    {
        builder.ToTable("user_mfa_enrollments");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(x => x.UserId).HasColumnName("user_id").IsRequired();
        builder.Property(x => x.EncryptedSecret).HasColumnName("encrypted_secret").HasMaxLength(512).IsRequired();
        builder.Property(x => x.IsEnabled).HasColumnName("is_enabled").HasDefaultValue(false).IsRequired();
        builder.Property(x => x.EnrolledAtUtc).HasColumnName("enrolled_at_utc");
        builder.Property(x => x.LastUsedTimeStep).HasColumnName("last_used_time_step");
        builder.Property(x => x.FailedAttempts).HasColumnName("failed_attempts").HasDefaultValue(0).IsRequired();
        builder.Property(x => x.LockedUntilUtc).HasColumnName("locked_until_utc");
        builder.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").IsRequired();
        builder.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc");

        builder.HasIndex(x => x.UserId).IsUnique().HasDatabaseName("ux_user_mfa_enrollments_user_id");
        builder.HasOne<UserAccount>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        builder.Ignore(x => x.DomainEvents);
    }
}

internal sealed class UserMfaRecoveryCodeConfiguration : IEntityTypeConfiguration<UserMfaRecoveryCode>
{
    public void Configure(EntityTypeBuilder<UserMfaRecoveryCode> builder)
    {
        builder.ToTable("user_mfa_recovery_codes");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(x => x.UserId).HasColumnName("user_id").IsRequired();
        builder.Property(x => x.CodeHash).HasColumnName("code_hash").HasMaxLength(64).IsRequired();
        builder.Property(x => x.UsedAtUtc).HasColumnName("used_at_utc");
        builder.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").IsRequired();
        builder.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc");

        builder.HasIndex(x => new { x.UserId, x.CodeHash }).IsUnique().HasDatabaseName("ux_user_mfa_recovery_codes_user_hash");
        builder.HasOne<UserAccount>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        builder.Ignore(x => x.DomainEvents);
    }
}

internal sealed class MfaLoginChallengeConfiguration : IEntityTypeConfiguration<MfaLoginChallenge>
{
    public void Configure(EntityTypeBuilder<MfaLoginChallenge> builder)
    {
        builder.ToTable("mfa_login_challenges");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(x => x.UserId).HasColumnName("user_id").IsRequired();
        builder.Property(x => x.TokenHash).HasColumnName("token_hash").HasMaxLength(64).IsRequired();
        builder.Property(x => x.ExpiresAtUtc).HasColumnName("expires_at_utc").IsRequired();
        builder.Property(x => x.ConsumedAtUtc).HasColumnName("consumed_at_utc");
        builder.Property(x => x.FailedAttempts).HasColumnName("failed_attempts").HasDefaultValue(0).IsRequired();
        builder.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").IsRequired();
        builder.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc");

        builder.HasIndex(x => x.TokenHash).IsUnique().HasDatabaseName("ux_mfa_login_challenges_token_hash");
        builder.HasIndex(x => new { x.UserId, x.CreatedAtUtc }).HasDatabaseName("ix_mfa_login_challenges_user_created");
        builder.HasOne<UserAccount>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        builder.Ignore(x => x.DomainEvents);
    }
}
