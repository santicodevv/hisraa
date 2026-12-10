using System.Net;
using System.Net.Mail;
using Knorooms.Modules.Modules.Identity.Contracts;
using Microsoft.Extensions.Options;

namespace Knorooms.Modules.Modules.Identity.Infrastructure;

internal sealed class SmtpInvitationEmailSender(IOptions<InvitationOptions> options) : IInvitationEmailSender, IPasswordResetEmailSender
{
    public bool IsConfigured => !string.IsNullOrWhiteSpace(options.Value.SmtpHost)
        && MailAddress.TryCreate(options.Value.FromAddress, out _);
    public Task SendAsync(string email, string acceptanceUrl, CancellationToken cancellationToken = default) =>
        SendMessageAsync(email, acceptanceUrl, "Invitación para administrar su colegio en KNOROOMS",
            "Ha recibido una invitación para administrar su colegio. Tiene una vigencia de 48 horas y solo puede aceptarse una vez. Si ya tiene una cuenta, confirme su contraseña actual. Si no esperaba esta invitación, puede ignorarla.", cancellationToken);

    public Task SendPasswordResetAsync(string email, string resetUrl, CancellationToken cancellationToken = default) =>
        SendMessageAsync(email, resetUrl, "Restablezca su contraseña de KNOROOMS",
            "Abra el enlace para establecer una nueva contraseña. Vence en 30 minutos y es de un solo uso. Si no solicitó este cambio, ignore este correo.", cancellationToken);

    private async Task SendMessageAsync(string email, string acceptanceUrl, string subject, string body, CancellationToken cancellationToken)
    {
        StagingMailGuard.EnsureAllowed(options.Value, email);
        var settings = options.Value;
        using var client = new SmtpClient(settings.SmtpHost, settings.SmtpPort)
        {
            EnableSsl = settings.SmtpEnableSsl,
            Timeout = 15000,
            Credentials = string.IsNullOrWhiteSpace(settings.SmtpUsername) ? null :
                new NetworkCredential(settings.SmtpUsername, settings.SmtpPassword)
        };
        using var mail = new MailMessage(settings.FromAddress, email)
        {
            Subject = subject,
            Body = body + "\n\n" + acceptanceUrl
        };
        await client.SendMailAsync(mail, cancellationToken);
    }
}
