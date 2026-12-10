using System.Net.Mail;
using System.Security.Cryptography;
using System.Text;
using Knorooms.Modules.Common.Persistence;
using Knorooms.Modules.Modules.Audit.Domain;
using Knorooms.Modules.Modules.Identity.Contracts;
using Knorooms.Modules.Modules.Identity.Domain;
using Knorooms.Modules.Modules.Platform.Domain;
using Knorooms.SharedKernel.Results;
using Knorooms.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Knorooms.Modules.Modules.Identity.Application;

internal sealed class PasswordService(ApplicationDbContext db, ITenantContextAccessor context,
    IOptions<InvitationOptions> options, IPasswordResetEmailSender sender,
    IIdentityAuthPolicyProvider authPolicy) : IPasswordService
{
    public async Task<Result> RequestResetAsync(string email, CancellationToken cancellationToken = default)
    {
        var normalized = email?.Trim().ToLowerInvariant() ?? string.Empty;
        if (normalized.Length > 254 || !MailAddress.TryCreate(normalized, out var address) || address.Address != normalized)
            return Result.Failure(Error.Validation("Password.Email", "Indique un correo válido."));
        if (!HasValidConfiguration() || !sender.IsConfigured)
            return Result.Failure(Error.Conflict("Password.NotConfigured", "La recuperación de contraseña no está disponible temporalmente."));

        using var scope = BeginPlatformScope();
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var user = await db.Users.FromSqlInterpolated($"SELECT * FROM users WHERE email = {normalized} FOR UPDATE")
            .FirstOrDefaultAsync(cancellationToken);
        if (user is not null) await db.Entry(user).ReloadAsync(cancellationToken);
        if (user is null || !user.IsActive || user.PasswordHash is null) return Result.Success();

        var now = DateTimeOffset.UtcNow;
        var cooldown = now.AddMinutes(-1);
        if (await db.PasswordResetTokens.AnyAsync(x => x.UserId == user.Id && x.CreatedAtUtc > cooldown, cancellationToken))
            return Result.Success();

        await InvalidateResetsAsync(user.Id, now, cancellationToken);
        var id = Guid.NewGuid();
        var reset = PasswordResetToken.Create(id, user.Id, Hash(CreateToken(id)), now);
        if (reset.IsFailure) return Result.Failure(reset.Error);
        db.PasswordResetTokens.Add(reset.Value);
        db.OutboxMessages.Add(OutboxMessage.FromDomainEvent(new PasswordResetQueued(Guid.CreateVersion7(), now, id)));
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result> ResetAsync(string token, string newPassword, CancellationToken cancellationToken = default)
    {
        if (!IsValidPassword(newPassword)) return InvalidPassword();
        if (string.IsNullOrWhiteSpace(token) || token.Length > 128 || !HasValidConfiguration()) return InvalidReset();
        using var scope = BeginPlatformScope();
        var hash = Hash(token);
        var reset = await db.PasswordResetTokens.AsNoTracking().SingleOrDefaultAsync(x => x.TokenHash == hash, cancellationToken);
        if (reset is null || !reset.IsActiveAt(DateTimeOffset.UtcNow)) return InvalidReset();

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var user = await LockUserAsync(reset.UserId, cancellationToken);
        var now = DateTimeOffset.UtcNow;
        if (user is null || !user.IsActive || user.PasswordHash is null) return InvalidReset();
        // El bloqueo de cuenta serializa reset, cambio y nueva solicitud antes del consumo condicional.
        var consumed = await db.PasswordResetTokens.Where(x => x.Id == reset.Id && x.ConsumedAtUtc == null && x.ExpiresAtUtc > now)
            .ExecuteUpdateAsync(s => s.SetProperty(x => x.ConsumedAtUtc, now), cancellationToken);
        if (consumed != 1) return InvalidReset();
        await ReplacePasswordAsync(user, newPassword, now, "auth.password.reset", cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result> ChangeAsync(Guid userId, string currentPassword, string newPassword, CancellationToken cancellationToken = default)
    {
        if (!IsValidPassword(newPassword)) return InvalidPassword();
        if (userId == Guid.Empty || string.IsNullOrWhiteSpace(currentPassword) || currentPassword.Length > 256)
            return InvalidCurrentPassword();
        using var scope = BeginPlatformScope();
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var user = await LockUserAsync(userId, cancellationToken);
        var now = DateTimeOffset.UtcNow;
        if (user is null || !user.IsActive || user.IsLockedOut(now)) return InvalidCurrentPassword();
        if (!user.VerifyPassword(currentPassword))
        {
            var policy = authPolicy.Get();
            user.RegisterFailedLoginAttempt(now, policy.MaxFailedLoginAttempts, policy.LockoutDuration);
            Audit(user.Id, "auth.password.change.failed", "Intento de cambio de contraseña rechazado.");
            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            return InvalidCurrentPassword();
        }
        await ReplacePasswordAsync(user, newPassword, now, "auth.password.changed", cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Result.Success();
    }

    public async Task DeliverAsync(PasswordResetQueued message, CancellationToken cancellationToken = default)
    {
        using var scope = BeginPlatformScope();
        var reset = await db.PasswordResetTokens.AsNoTracking().SingleOrDefaultAsync(x => x.Id == message.ResetId, cancellationToken);
        if (reset is null || !reset.IsActiveAt(DateTimeOffset.UtcNow)) return;
        var user = await db.Users.AsNoTracking().SingleOrDefaultAsync(x => x.Id == reset.UserId && x.IsActive, cancellationToken);
        if (user is null || user.PasswordHash is null) return;
        if (!HasValidConfiguration() || !sender.IsConfigured)
            throw new InvalidOperationException("La recuperación de contraseña no está configurada.");
        var token = CreateToken(reset.Id);
        if (!CryptographicOperations.FixedTimeEquals(Encoding.ASCII.GetBytes(Hash(token)), Encoding.ASCII.GetBytes(reset.TokenHash)))
            return;
        var url = $"{options.Value.Scheme}://{options.Value.BaseDomain}/reset-password#token={token}";
        try { await sender.SendPasswordResetAsync(user.Email, url, cancellationToken); }
        catch (Exception) when (!cancellationToken.IsCancellationRequested)
        {
            // No propagar respuestas del transporte que puedan contener el enlace secreto al Outbox/log.
            throw new InvalidOperationException("No se pudo enviar el correo de recuperación de contraseña.");
        }
    }

    private async Task ReplacePasswordAsync(UserAccount user, string password, DateTimeOffset now, string action, CancellationToken cancellationToken)
    {
        user.SetPasswordHash(LocalPassword.Hash(password));
        user.RevokeSessionsNow();
        await db.RefreshTokens.Where(x => x.UserId == user.Id && x.RevokedAtUtc == null)
            .ExecuteUpdateAsync(s => s.SetProperty(x => x.RevokedAtUtc, now), cancellationToken);
        await InvalidateResetsAsync(user.Id, now, cancellationToken);
        Audit(user.Id, action, "Contraseña actualizada y sesiones anteriores revocadas.");
        await db.SaveChangesAsync(cancellationToken);
    }

    private async Task<UserAccount?> LockUserAsync(Guid id, CancellationToken cancellationToken)
    {
        var user = await db.Users.FromSqlInterpolated($"SELECT * FROM users WHERE id = {id} FOR UPDATE")
            .FirstOrDefaultAsync(cancellationToken);
        // El middleware pudo cargar la cuenta antes de esperar el bloqueo de otra operación.
        if (user is not null) await db.Entry(user).ReloadAsync(cancellationToken);
        return user;
    }

    private Task<int> InvalidateResetsAsync(Guid userId, DateTimeOffset now, CancellationToken cancellationToken) =>
        db.PasswordResetTokens.Where(x => x.UserId == userId && x.ConsumedAtUtc == null)
            .ExecuteUpdateAsync(s => s.SetProperty(x => x.ConsumedAtUtc, now), cancellationToken);

    private void Audit(Guid userId, string action, string summary) => db.AuditLogs.Add(AuditLogEntry.Create(
        null, userId, "Member", null, action, "UserAccount", userId.ToString(), summary));

    private IDisposable BeginPlatformScope() => context.BeginScope(new ExecutionScopeContext(
        TenantHostKind.Platform, null, null, null, false, null, DatabaseExecutionMode.Platform));

    private string CreateToken(Guid id) => id.ToString("N") + "." + Convert.ToHexString(HMACSHA256.HashData(
        Convert.FromBase64String(options.Value.SigningKey), Encoding.UTF8.GetBytes($"password-reset:{id:N}")));
    private static string Hash(string token) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
    private bool HasValidConfiguration()
    {
        try
        {
            var settings = options.Value;
            return Convert.FromBase64String(settings.SigningKey).Length == 32
                && !settings.BaseDomain.Contains('/') && !settings.BaseDomain.Contains('@')
                && Uri.TryCreate($"{settings.Scheme}://{settings.BaseDomain}", UriKind.Absolute, out var uri)
                && (uri.Scheme == "https" || (uri.Scheme == "http" && uri.Host == "localhost"));
        }
        catch (FormatException) { return false; }
    }

    private static bool IsValidPassword(string password) => password is { Length: >= 12 and <= 128 }
        && password.Any(char.IsUpper) && password.Any(char.IsLower) && password.Any(char.IsDigit);
    private static Result InvalidPassword() => Result.Failure(Error.Validation("Password.Policy", "Use entre 12 y 128 caracteres, mayúsculas, minúsculas y números."));
    private static Result InvalidReset() => Result.Failure(Error.Validation("Password.InvalidReset", "El enlace no es válido, venció o ya fue utilizado."));
    private static Result InvalidCurrentPassword() => Result.Failure(Error.Validation("Password.CurrentPassword", "No se pudo verificar su contraseña actual. Revise sus datos o intente más tarde."));
}
