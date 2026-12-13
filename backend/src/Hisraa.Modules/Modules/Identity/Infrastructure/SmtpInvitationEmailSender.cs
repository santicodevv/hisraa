using System.Net;
using System.Net.Mail;
using System.Net.Mime;
using System.Text;
using Hisraa.Modules.Modules.Identity.Contracts;
using Microsoft.Extensions.Options;

namespace Hisraa.Modules.Modules.Identity.Infrastructure;

internal sealed class SmtpInvitationEmailSender(IOptions<InvitationOptions> options) : IInvitationEmailSender, IPasswordResetEmailSender
{
    public bool IsConfigured => !string.IsNullOrWhiteSpace(options.Value.SmtpHost)
        && MailAddress.TryCreate(options.Value.FromAddress, out _);
    public Task SendAsync(string email, string acceptanceUrl, CancellationToken cancellationToken = default) =>
        SendMessageAsync(email, HisraaEmails.Invitation(acceptanceUrl), cancellationToken);

    public Task SendPasswordResetAsync(string email, string resetUrl, CancellationToken cancellationToken = default) =>
        SendMessageAsync(email, HisraaEmails.PasswordReset(resetUrl), cancellationToken);

    private async Task SendMessageAsync(string email, RenderedEmail message, CancellationToken cancellationToken)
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
            Subject = message.Subject,
            SubjectEncoding = Encoding.UTF8,
            Body = message.Text,
            BodyEncoding = Encoding.UTF8
        };
        var htmlView = AlternateView.CreateAlternateViewFromString(message.Html, Encoding.UTF8, MediaTypeNames.Text.Html);
        foreach (var image in message.Images)
        {
            htmlView.LinkedResources.Add(new LinkedResource(new MemoryStream(image.Content), "image/png")
            {
                ContentId = image.ContentId,
                TransferEncoding = TransferEncoding.Base64
            });
        }
        mail.AlternateViews.Add(htmlView);
        await client.SendMailAsync(mail, cancellationToken);
    }
}
