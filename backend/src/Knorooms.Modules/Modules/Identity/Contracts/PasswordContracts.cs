using Knorooms.SharedKernel.Domain;
using Knorooms.SharedKernel.Results;

namespace Knorooms.Modules.Modules.Identity.Contracts;

public interface IPasswordService
{
    Task<Result> RequestResetAsync(string email, CancellationToken cancellationToken = default);
    Task<Result> ResetAsync(string token, string newPassword, CancellationToken cancellationToken = default);
    Task<Result> ChangeAsync(Guid userId, string currentPassword, string newPassword, CancellationToken cancellationToken = default);
    Task DeliverAsync(PasswordResetQueued message, CancellationToken cancellationToken = default);
}

public interface IPasswordResetEmailSender
{
    bool IsConfigured { get; }
    Task SendPasswordResetAsync(string email, string resetUrl, CancellationToken cancellationToken = default);
}

public sealed record PasswordResetQueued(Guid EventId, DateTimeOffset OccurredOnUtc,
    Guid ResetId) : IDomainEvent
{
    public Guid? TenantId => null;
}
