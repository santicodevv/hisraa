using System.Net.Mail;
using Knorooms.Modules.Modules.Identity.Contracts;

namespace Knorooms.Modules.Modules.Identity.Infrastructure;

internal static class StagingMailGuard
{
    public static void EnsureAllowed(InvitationOptions options, string email)
    {
        if (!options.RestrictRecipients) return;
        if (!MailAddress.TryCreate(email, out var address) || !string.Equals(email, address.Address, StringComparison.OrdinalIgnoreCase) ||
            !options.AllowedRecipients.Any(allowed => allowed.IndexOfAny(['*', '?']) < 0 && string.Equals(allowed, address.Address, StringComparison.OrdinalIgnoreCase)))
            throw new InvalidOperationException("El destinatario no está permitido en este entorno de pruebas.");
    }
}
