using Knorooms.Modules.Common.Persistence;
using Knorooms.Modules.Modules.Audit.Domain;
using Knorooms.Modules.Modules.Identity.Contracts;
using Knorooms.Modules.Modules.Identity.Domain;
using Knorooms.SharedKernel.Results;
using Knorooms.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Knorooms.Modules.Modules.Identity.Application;

internal sealed class MfaService(
    ApplicationDbContext dbContext,
    ITenantContextAccessor tenantContextAccessor,
    ITokenIssuer tokenIssuer,
    IIdentityAuthPolicyProvider authPolicy,
    IOptions<TokenSigningOptions> tokenSigningOptions) : IMfaService
{
    private const string TotpIssuerDisplayName = "KNOROOMS";

    public async Task<MfaStatusDto?> GetStatusAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        if (userId == Guid.Empty)
        {
            return null;
        }

        using var platformScope = BeginPlatformScope();

        var userExists = await dbContext.Users
            .AsNoTracking()
            .AnyAsync(u => u.Id == userId && u.IsActive, cancellationToken);

        if (!userExists)
        {
            return null;
        }

        var enrollment = await dbContext.UserMfaEnrollments
            .AsNoTracking()
            .FirstOrDefaultAsync(e => e.UserId == userId, cancellationToken);

        if (enrollment is null || !enrollment.IsEnabled)
        {
            return new MfaStatusDto(false, null, 0);
        }

        var remainingCodes = await dbContext.UserMfaRecoveryCodes
            .AsNoTracking()
            .CountAsync(c => c.UserId == userId && c.UsedAtUtc == null, cancellationToken);

        return new MfaStatusDto(true, enrollment.EnrolledAtUtc, remainingCodes);
    }

    public async Task<Result<MfaSetupDto>> BeginSetupAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        if (userId == Guid.Empty)
        {
            return Result.Failure<MfaSetupDto>(Error.Validation("Mfa.InvalidUser", "Usuario inválido."));
        }

        using var platformScope = BeginPlatformScope();
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        var user = await LockUserAsync(userId, cancellationToken);
        if (user is null || !user.IsActive)
        {
            return Result.Failure<MfaSetupDto>(Error.NotFound("Mfa.UserNotFound", "La cuenta no existe o está inactiva."));
        }

        var existing = await dbContext.UserMfaEnrollments
            .FirstOrDefaultAsync(e => e.UserId == userId, cancellationToken);

        if (existing is not null && existing.IsEnabled)
        {
            return Result.Failure<MfaSetupDto>(
                Error.Conflict("Mfa.AlreadyEnabled", "La autenticación en dos pasos ya está activa para esta cuenta."));
        }

        var now = DateTimeOffset.UtcNow;
        var rawSecret = TotpCodeGenerator.GenerateSecret();
        var base32Secret = TotpCodeGenerator.ToBase32(rawSecret);
        var encryptedSecret = TotpCodeGenerator.EncryptSecret(rawSecret, GetEncryptionKey());

        if (existing is null)
        {
            var created = UserMfaEnrollment.CreatePending(userId, encryptedSecret, now);
            if (created.IsFailure)
            {
                return Result.Failure<MfaSetupDto>(created.Error);
            }

            dbContext.UserMfaEnrollments.Add(created.Value);
        }
        else
        {
            existing.RotatePendingSecret(encryptedSecret, now);
        }

        await dbContext.SaveChangesAsync(cancellationToken);
        await WriteAuditAsync(
            user.Id,
            "auth.mfa.setup.started",
            user.Id.ToString(),
            "Inicio de configuración de autenticación en dos pasos (TOTP).",
            cancellationToken);

        await transaction.CommitAsync(cancellationToken);

        var otpauthUri = TotpCodeGenerator.BuildOtpauthUri(TotpIssuerDisplayName, user.Email, base32Secret);
        return Result.Success(new MfaSetupDto(base32Secret, otpauthUri, TotpIssuerDisplayName, user.Email));
    }

    public async Task<Result<MfaEnabledResultDto>> EnableAsync(
        Guid userId,
        string totpCode,
        CancellationToken cancellationToken = default)
    {
        if (userId == Guid.Empty)
        {
            return Result.Failure<MfaEnabledResultDto>(Error.Validation("Mfa.InvalidUser", "Usuario inválido."));
        }

        using var platformScope = BeginPlatformScope();
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        var user = await LockUserAsync(userId, cancellationToken);
        if (user is null || !user.IsActive)
        {
            return Result.Failure<MfaEnabledResultDto>(
                Error.NotFound("Mfa.UserNotFound", "La cuenta no existe o está inactiva."));
        }

        var enrollment = await dbContext.UserMfaEnrollments
            .FirstOrDefaultAsync(e => e.UserId == userId, cancellationToken);

        if (enrollment is null)
        {
            return Result.Failure<MfaEnabledResultDto>(
                Error.Validation("Mfa.SetupRequired", "Primero inicia la configuración para generar tu clave TOTP."));
        }

        if (enrollment.IsEnabled)
        {
            return Result.Failure<MfaEnabledResultDto>(
                Error.Conflict("Mfa.AlreadyEnabled", "La autenticación en dos pasos ya está activa."));
        }

        var now = DateTimeOffset.UtcNow;
        var secretBytes = TotpCodeGenerator.DecryptSecret(enrollment.EncryptedSecret, GetEncryptionKey());
        if (!TotpCodeGenerator.TryVerifyCode(secretBytes, totpCode, now, lastUsedTimeStep: null, out var matchedStep))
        {
            return Result.Failure<MfaEnabledResultDto>(
                Error.Validation("Mfa.InvalidCode", "El código de verificación no es válido o ya expiró."));
        }

        enrollment.Enable(matchedStep, now);

        // Reemplazar códigos de recuperación previos si los hubiera y generar 8 nuevos.
        await dbContext.UserMfaRecoveryCodes
            .Where(c => c.UserId == userId)
            .ExecuteDeleteAsync(cancellationToken);

        var rawRecoveryCodes = TotpCodeGenerator.GenerateRecoveryCodes();
        foreach (var rawCode in rawRecoveryCodes)
        {
            dbContext.UserMfaRecoveryCodes.Add(UserMfaRecoveryCode.Create(userId, rawCode, now));
        }

        // Revocar sesiones anteriores sin MFA y emitir un nuevo par de tokens con amr=["pwd","totp"].
        await dbContext.RefreshTokens
            .Where(t => t.UserId == userId && t.RevokedAtUtc == null)
            .ExecuteUpdateAsync(setters => setters.SetProperty(t => t.RevokedAtUtc, now), cancellationToken);

        user.RevokeSessionsNow();
        await dbContext.SaveChangesAsync(cancellationToken);

        var policy = authPolicy.Get();
        var issuedAt = user.SessionRevokedBeforeUtc.HasValue && user.SessionRevokedBeforeUtc.Value >= now
            ? user.SessionRevokedBeforeUtc.Value.AddMilliseconds(1)
            : now.AddMilliseconds(1);

        var issuedTokens = await IssueMfaTokensAsync(user, policy, issuedAt, cancellationToken);

        await WriteAuditAsync(
            user.Id,
            "auth.mfa.enabled",
            user.Id.ToString(),
            "Autenticación en dos pasos (TOTP) activada con códigos de recuperación.",
            cancellationToken);

        await transaction.CommitAsync(cancellationToken);

        return Result.Success(new MfaEnabledResultDto(rawRecoveryCodes, issuedTokens));
    }

    public async Task<Result> DisableAsync(
        Guid userId,
        string currentPassword,
        string code,
        CancellationToken cancellationToken = default)
    {
        if (userId == Guid.Empty)
        {
            return Result.Failure(Error.Validation("Mfa.InvalidUser", "Usuario inválido."));
        }

        using var platformScope = BeginPlatformScope();
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        var user = await LockUserAsync(userId, cancellationToken);
        if (user is null || !user.IsActive)
        {
            return Result.Failure(Error.NotFound("Mfa.UserNotFound", "La cuenta no existe o está inactiva."));
        }

        if (!user.VerifyPassword(currentPassword))
        {
            return Result.Failure(Error.Validation("Mfa.InvalidPassword", "La contraseña actual no es correcta."));
        }

        var enrollment = await dbContext.UserMfaEnrollments
            .FirstOrDefaultAsync(e => e.UserId == userId && e.IsEnabled, cancellationToken);

        if (enrollment is null)
        {
            return Result.Failure(Error.Validation("Mfa.NotEnabled", "La autenticación en dos pasos no está activa."));
        }

        var now = DateTimeOffset.UtcNow;
        var verified = await VerifySecondFactorAsync(enrollment, userId, code, now, consumeRecoveryCode: true, cancellationToken);
        if (!verified)
        {
            return Result.Failure(Error.Validation("Mfa.InvalidCode", "El código de verificación o de recuperación no es válido."));
        }

        dbContext.UserMfaEnrollments.Remove(enrollment);
        await dbContext.UserMfaRecoveryCodes
            .Where(c => c.UserId == userId)
            .ExecuteDeleteAsync(cancellationToken);
        await dbContext.MfaLoginChallenges
            .Where(c => c.UserId == userId)
            .ExecuteDeleteAsync(cancellationToken);
        await dbContext.RefreshTokens
            .Where(t => t.UserId == userId && t.RevokedAtUtc == null)
            .ExecuteUpdateAsync(setters => setters.SetProperty(t => t.RevokedAtUtc, now), cancellationToken);

        user.RevokeSessionsNow();
        await dbContext.SaveChangesAsync(cancellationToken);

        await WriteAuditAsync(
            user.Id,
            "auth.mfa.disabled",
            user.Id.ToString(),
            "Autenticación en dos pasos (TOTP) desactivada; sesiones anteriores revocadas.",
            cancellationToken);

        await transaction.CommitAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result<MfaRecoveryCodesDto>> RegenerateRecoveryCodesAsync(
        Guid userId,
        string currentPassword,
        string code,
        CancellationToken cancellationToken = default)
    {
        if (userId == Guid.Empty)
        {
            return Result.Failure<MfaRecoveryCodesDto>(Error.Validation("Mfa.InvalidUser", "Usuario inválido."));
        }

        using var platformScope = BeginPlatformScope();
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        var user = await LockUserAsync(userId, cancellationToken);
        if (user is null || !user.IsActive)
        {
            return Result.Failure<MfaRecoveryCodesDto>(Error.NotFound("Mfa.UserNotFound", "La cuenta no existe o está inactiva."));
        }

        if (!user.VerifyPassword(currentPassword))
        {
            return Result.Failure<MfaRecoveryCodesDto>(
                Error.Validation("Mfa.InvalidPassword", "La contraseña actual no es correcta."));
        }

        var enrollment = await dbContext.UserMfaEnrollments
            .FirstOrDefaultAsync(e => e.UserId == userId && e.IsEnabled, cancellationToken);

        if (enrollment is null)
        {
            return Result.Failure<MfaRecoveryCodesDto>(
                Error.Validation("Mfa.NotEnabled", "La autenticación en dos pasos no está activa."));
        }

        var now = DateTimeOffset.UtcNow;
        var verified = await VerifySecondFactorAsync(enrollment, userId, code, now, consumeRecoveryCode: false, cancellationToken);
        if (!verified)
        {
            return Result.Failure<MfaRecoveryCodesDto>(
                Error.Validation("Mfa.InvalidCode", "El código de verificación no es válido o ya expiró."));
        }

        await dbContext.UserMfaRecoveryCodes
            .Where(c => c.UserId == userId)
            .ExecuteDeleteAsync(cancellationToken);

        var rawCodes = TotpCodeGenerator.GenerateRecoveryCodes();
        foreach (var rawCode in rawCodes)
        {
            dbContext.UserMfaRecoveryCodes.Add(UserMfaRecoveryCode.Create(userId, rawCode, now));
        }

        await dbContext.SaveChangesAsync(cancellationToken);

        await WriteAuditAsync(
            user.Id,
            "auth.mfa.recovery_codes.regenerated",
            user.Id.ToString(),
            "Códigos de recuperación MFA regenerados.",
            cancellationToken);

        await transaction.CommitAsync(cancellationToken);
        return Result.Success(new MfaRecoveryCodesDto(rawCodes));
    }

    public async Task<Result<IssuedTokensDto>> VerifyLoginChallengeAsync(
        string challengeToken,
        string code,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(challengeToken) || string.IsNullOrWhiteSpace(code))
        {
            return Result.Failure<IssuedTokensDto>(
                Error.Validation("Mfa.InvalidChallenge", "El desafío o código de verificación no es válido."));
        }

        var policy = authPolicy.Get();
        var tokenHash = MfaLoginChallenge.ComputeTokenHash(challengeToken);

        using var platformScope = BeginPlatformScope();

        var existingChallenge = await dbContext.MfaLoginChallenges
            .FirstOrDefaultAsync(c => c.TokenHash == tokenHash, cancellationToken);

        if (existingChallenge is null)
        {
            return Result.Failure<IssuedTokensDto>(
                Error.Unauthorized("Mfa.InvalidChallenge", "El desafío de verificación expiró o no es válido. Inicie sesión nuevamente."));
        }

        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        var user = await LockUserAsync(existingChallenge.UserId, cancellationToken);
        await dbContext.Entry(existingChallenge).ReloadAsync(cancellationToken);
        var now = DateTimeOffset.UtcNow;

        if (!existingChallenge.IsActiveAt(now))
        {
            await transaction.CommitAsync(cancellationToken);
            return Result.Failure<IssuedTokensDto>(
                Error.Unauthorized("Mfa.ExpiredChallenge", "El desafío de verificación expiró o superó el máximo de intentos. Inicie sesión nuevamente."));
        }

        if (user is null || !user.IsActive || user.IsLockedOut(now))
        {
            existingChallenge.Consume(now);
            await dbContext.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            return Result.Failure<IssuedTokensDto>(
                Error.Unauthorized("Mfa.AccountUnavailable", "La cuenta no está disponible o se encuentra bloqueada."));
        }

        var enrollment = await dbContext.UserMfaEnrollments
            .FirstOrDefaultAsync(e => e.UserId == user.Id && e.IsEnabled, cancellationToken);

        if (enrollment is null || enrollment.IsLockedOut(now))
        {
            await transaction.CommitAsync(cancellationToken);
            return Result.Failure<IssuedTokensDto>(
                Error.Unauthorized("Mfa.Locked", "La verificación MFA se encuentra bloqueada temporalmente por intentos fallidos."));
        }

        var verified = await VerifySecondFactorAsync(enrollment, user.Id, code, now, consumeRecoveryCode: true, cancellationToken);
        if (!verified)
        {
            existingChallenge.RegisterFailedAttempt(now);
            enrollment.RegisterFailedAttempt(now, policy.MaxFailedLoginAttempts, policy.LockoutDuration);
            await dbContext.SaveChangesAsync(cancellationToken);

            await WriteAuditAsync(
                user.Id,
                "auth.mfa.login.failed",
                user.Id.ToString(),
                "Verificación de segundo factor fallida durante el inicio de sesión.",
                cancellationToken);

            await transaction.CommitAsync(cancellationToken);
            return Result.Failure<IssuedTokensDto>(
                Error.Unauthorized("Mfa.InvalidCode", "El código de verificación o de recuperación no es válido."));
        }

        existingChallenge.Consume(now);
        enrollment.ClearFailures(now);
        user.ClearLoginFailures(now);
        await dbContext.SaveChangesAsync(cancellationToken);

        var issued = await IssueMfaTokensAsync(user, policy, now, cancellationToken);

        await WriteAuditAsync(
            user.Id,
            "auth.mfa.login.succeeded",
            user.Id.ToString(),
            "Inicio de sesión completado con autenticación multifactor (TOTP).",
            cancellationToken);

        await transaction.CommitAsync(cancellationToken);
        return Result.Success(issued);
    }

    private async Task<bool> VerifySecondFactorAsync(
        UserMfaEnrollment enrollment,
        Guid userId,
        string code,
        DateTimeOffset now,
        bool consumeRecoveryCode,
        CancellationToken cancellationToken)
    {
        var secretBytes = TotpCodeGenerator.DecryptSecret(enrollment.EncryptedSecret, GetEncryptionKey());
        if (TotpCodeGenerator.TryVerifyCode(secretBytes, code, now, enrollment.LastUsedTimeStep, out var matchedStep))
        {
            enrollment.RegisterVerifiedStep(matchedStep, now);
            return true;
        }

        if (!consumeRecoveryCode)
        {
            return false;
        }

        var normalized = UserMfaRecoveryCode.NormalizeCode(code);
        if (normalized.Length != 8)
        {
            return false;
        }

        var hash = UserMfaRecoveryCode.ComputeHash(code);
        var recovery = await dbContext.UserMfaRecoveryCodes
            .FirstOrDefaultAsync(c => c.UserId == userId && c.CodeHash == hash && c.UsedAtUtc == null, cancellationToken);

        if (recovery is null)
        {
            return false;
        }

        recovery.MarkUsed(now);
        return true;
    }

    private async Task<IssuedTokensDto> IssueMfaTokensAsync(
        UserAccount user,
        IdentityAuthPolicy policy,
        DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        var accessToken = tokenIssuer.CreateAccessToken(new AccessTokenDescriptor(
            Subject: user.Id,
            Issuer: policy.Issuer,
            Email: user.Email,
            DisplayName: user.DisplayName,
            IsPlatformAdmin: user.IsPlatformAdmin,
            IsPlatformSupport: user.IsPlatformSupport,
            HasMultiFactor: true,
            IssuedAtUtc: now));

        var refreshTokenValue = tokenIssuer.CreateRefreshTokenValue();
        var refreshResult = RefreshToken.Create(
            user.Id,
            RefreshToken.ComputeTokenHash(refreshTokenValue),
            now,
            TokenLifetime.RefreshTokenLifetime,
            hasMultiFactor: true);

        if (refreshResult.IsFailure)
        {
            throw new InvalidOperationException(refreshResult.Error.Description);
        }

        dbContext.RefreshTokens.Add(refreshResult.Value);
        await dbContext.SaveChangesAsync(cancellationToken);

        return new IssuedTokensDto(
            accessToken.Value,
            accessToken.ExpiresAtUtc,
            refreshTokenValue,
            refreshResult.Value.ExpiresAtUtc,
            user.Id,
            user.Email,
            user.DisplayName,
            user.IsPlatformAdmin,
            user.IsPlatformSupport);
    }

    private async Task<UserAccount?> LockUserAsync(Guid userId, CancellationToken cancellationToken)
    {
        var user = await dbContext.Users
            .FromSqlInterpolated($"SELECT * FROM users WHERE id = {userId} FOR UPDATE")
            .FirstOrDefaultAsync(cancellationToken);

        if (user is not null)
        {
            await dbContext.Entry(user).ReloadAsync(cancellationToken);
        }

        return user;
    }

    private byte[] GetEncryptionKey()
    {
        return TotpCodeGenerator.DeriveEncryptionKey(tokenSigningOptions.Value.GetSigningKeyBytes());
    }

    private Task<int> WriteAuditAsync(
        Guid actorUserId,
        string action,
        string resourceId,
        string summary,
        CancellationToken cancellationToken)
    {
        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId: null,
            actorUserId: actorUserId,
            actorAccessType: "Member",
            supportAccessGrantId: null,
            action: action,
            resourceType: "UserAccount",
            resourceId: resourceId,
            summary: summary));

        return dbContext.SaveChangesAsync(cancellationToken);
    }

    private IDisposable BeginPlatformScope()
    {
        return tenantContextAccessor.BeginScope(new ExecutionScopeContext(
            TenantHostKind.Platform,
            TenantId: null,
            TenantSlug: null,
            TenantName: null,
            IsTenantSuspended: false,
            UserId: null,
            ExecutionMode: DatabaseExecutionMode.Platform));
    }
}
