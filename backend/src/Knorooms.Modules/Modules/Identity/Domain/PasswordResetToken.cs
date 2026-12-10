using Knorooms.SharedKernel.Domain;
using Knorooms.SharedKernel.Results;

namespace Knorooms.Modules.Modules.Identity.Domain;

public sealed class PasswordResetToken : Entity
{
    public Guid UserId { get; private set; }
    public string TokenHash { get; private set; } = string.Empty;
    public DateTimeOffset ExpiresAtUtc { get; private set; }
    public DateTimeOffset? ConsumedAtUtc { get; private set; }

    private PasswordResetToken() { }

    public static Result<PasswordResetToken> Create(Guid id, Guid userId, string tokenHash, DateTimeOffset now)
    {
        if (id == Guid.Empty || userId == Guid.Empty || tokenHash is not { Length: 64 } || !tokenHash.All(char.IsAsciiHexDigit))
            return Result.Failure<PasswordResetToken>(Error.Validation("Password.InvalidReset", "No se pudo crear la recuperación de contraseña."));

        return Result.Success(new PasswordResetToken
        {
            Id = id,
            UserId = userId,
            TokenHash = tokenHash,
            CreatedAtUtc = now,
            ExpiresAtUtc = now.AddMinutes(30)
        });
    }

    public bool IsActiveAt(DateTimeOffset now) => ConsumedAtUtc is null && ExpiresAtUtc > now;
}
