using System.Security.Cryptography;
using System.Text;
using Knorooms.SharedKernel.Domain;
using Knorooms.SharedKernel.Results;

namespace Knorooms.Modules.Modules.Identity.Domain;

/// <summary>
/// Configuración TOTP (MFA) de una cuenta global de usuario.
/// El secreto se persiste únicamente cifrado con AES-256-GCM y nunca se expone tras activar.
/// </summary>
public sealed class UserMfaEnrollment : Entity
{
    public Guid UserId { get; private set; }

    public string EncryptedSecret { get; private set; } = string.Empty;

    public bool IsEnabled { get; private set; }

    public DateTimeOffset? EnrolledAtUtc { get; private set; }

    public long? LastUsedTimeStep { get; private set; }

    public int FailedAttempts { get; private set; }

    public DateTimeOffset? LockedUntilUtc { get; private set; }

    private UserMfaEnrollment()
    {
    }

    public static Result<UserMfaEnrollment> CreatePending(
        Guid userId,
        string encryptedSecret,
        DateTimeOffset now)
    {
        if (userId == Guid.Empty)
        {
            return Result.Failure<UserMfaEnrollment>(
                Error.Validation("Mfa.InvalidUser", "Se requiere un usuario válido."));
        }

        if (string.IsNullOrWhiteSpace(encryptedSecret))
        {
            return Result.Failure<UserMfaEnrollment>(
                Error.Validation("Mfa.InvalidSecret", "Se requiere un secreto MFA cifrado."));
        }

        return Result.Success(new UserMfaEnrollment
        {
            Id = Guid.CreateVersion7(),
            UserId = userId,
            EncryptedSecret = encryptedSecret.Trim(),
            IsEnabled = false,
            CreatedAtUtc = now
        });
    }

    public void RotatePendingSecret(string encryptedSecret, DateTimeOffset now)
    {
        if (IsEnabled)
        {
            throw new InvalidOperationException("No se puede rotar el secreto pendiente cuando MFA ya está activo.");
        }

        EncryptedSecret = encryptedSecret.Trim();
        FailedAttempts = 0;
        LockedUntilUtc = null;
        MarkUpdated(now);
    }

    public void Enable(long matchedTimeStep, DateTimeOffset now)
    {
        IsEnabled = true;
        EnrolledAtUtc = now;
        LastUsedTimeStep = matchedTimeStep;
        FailedAttempts = 0;
        LockedUntilUtc = null;
        MarkUpdated(now);
    }

    public bool IsLockedOut(DateTimeOffset now)
    {
        return LockedUntilUtc.HasValue && LockedUntilUtc.Value > now;
    }

    public void RegisterVerifiedStep(long matchedTimeStep, DateTimeOffset now)
    {
        LastUsedTimeStep = matchedTimeStep;
        FailedAttempts = 0;
        LockedUntilUtc = null;
        MarkUpdated(now);
    }

    public void ClearFailures(DateTimeOffset now)
    {
        if (FailedAttempts == 0 && LockedUntilUtc is null)
        {
            return;
        }

        FailedAttempts = 0;
        LockedUntilUtc = null;
        MarkUpdated(now);
    }

    public void RegisterFailedAttempt(DateTimeOffset now, int maxAttempts, TimeSpan lockoutDuration)
    {
        FailedAttempts++;
        if (FailedAttempts >= maxAttempts)
        {
            LockedUntilUtc = now.Add(lockoutDuration);
        }

        MarkUpdated(now);
    }
}

/// <summary>
/// Código de recuperación MFA de un solo uso (almacenado solo como hash SHA-256).
/// </summary>
public sealed class UserMfaRecoveryCode : Entity
{
    public Guid UserId { get; private set; }

    public string CodeHash { get; private set; } = string.Empty;

    public DateTimeOffset? UsedAtUtc { get; private set; }

    private UserMfaRecoveryCode()
    {
    }

    public static UserMfaRecoveryCode Create(Guid userId, string rawCode, DateTimeOffset now)
    {
        return new UserMfaRecoveryCode
        {
            Id = Guid.CreateVersion7(),
            UserId = userId,
            CodeHash = ComputeHash(rawCode),
            CreatedAtUtc = now
        };
    }

    public bool IsAvailable => UsedAtUtc is null;

    public void MarkUsed(DateTimeOffset now)
    {
        if (UsedAtUtc.HasValue)
        {
            return;
        }

        UsedAtUtc = now;
        MarkUpdated(now);
    }

    public static string ComputeHash(string rawCode)
    {
        var normalized = NormalizeCode(rawCode);
        var digest = SHA256.HashData(Encoding.UTF8.GetBytes(normalized));
        return Convert.ToHexStringLower(digest);
    }

    public static string NormalizeCode(string rawCode)
    {
        return rawCode.Trim()
            .Replace("-", string.Empty, StringComparison.Ordinal)
            .Replace(" ", string.Empty, StringComparison.Ordinal)
            .ToUpperInvariant();
    }
}

/// <summary>
/// Desafío opaco de un solo uso emitido tras verificar la contraseña cuando la cuenta tiene MFA activo.
/// Expira a los 5 minutos y admite un máximo de 5 intentos fallidos antes de invalidarse.
/// </summary>
public sealed class MfaLoginChallenge : Entity
{
    public static readonly TimeSpan DefaultLifetime = TimeSpan.FromMinutes(5);
    public const int MaxAttempts = 5;

    public Guid UserId { get; private set; }

    public string TokenHash { get; private set; } = string.Empty;

    public DateTimeOffset ExpiresAtUtc { get; private set; }

    public DateTimeOffset? ConsumedAtUtc { get; private set; }

    public int FailedAttempts { get; private set; }

    private MfaLoginChallenge()
    {
    }

    public static Result<MfaLoginChallenge> Create(Guid userId, string rawToken, DateTimeOffset now)
    {
        if (userId == Guid.Empty)
        {
            return Result.Failure<MfaLoginChallenge>(
                Error.Validation("MfaChallenge.InvalidUser", "Se requiere un usuario válido."));
        }

        if (string.IsNullOrWhiteSpace(rawToken))
        {
            return Result.Failure<MfaLoginChallenge>(
                Error.Validation("MfaChallenge.InvalidToken", "Se requiere un token de desafío válido."));
        }

        return Result.Success(new MfaLoginChallenge
        {
            Id = Guid.CreateVersion7(),
            UserId = userId,
            TokenHash = ComputeTokenHash(rawToken),
            ExpiresAtUtc = now.Add(DefaultLifetime),
            CreatedAtUtc = now
        });
    }

    public bool IsActiveAt(DateTimeOffset now)
    {
        return ConsumedAtUtc is null && ExpiresAtUtc > now && FailedAttempts < MaxAttempts;
    }

    public void Consume(DateTimeOffset now)
    {
        if (ConsumedAtUtc.HasValue)
        {
            return;
        }

        ConsumedAtUtc = now;
        MarkUpdated(now);
    }

    public void RegisterFailedAttempt(DateTimeOffset now)
    {
        FailedAttempts++;
        if (FailedAttempts >= MaxAttempts)
        {
            ConsumedAtUtc = now;
        }

        MarkUpdated(now);
    }

    public static string ComputeTokenHash(string rawToken)
    {
        var digest = SHA256.HashData(Encoding.UTF8.GetBytes(rawToken.Trim()));
        return Convert.ToHexStringLower(digest);
    }
}
