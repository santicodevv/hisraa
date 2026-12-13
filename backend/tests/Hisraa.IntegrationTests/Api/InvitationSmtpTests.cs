using System.Net;
using System.Net.Sockets;
using System.Text;
using Hisraa.Modules;
using Hisraa.Modules.Modules.Identity.Contracts;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Hisraa.IntegrationTests.Api;

public sealed class InvitationSmtpTests
{
    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Sender_DeliversToLocalSmtpWithoutExternalEmail(bool passwordReset)
    {
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(15));
        using var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var port = ((IPEndPoint)listener.LocalEndpoint).Port;
        var received = ReceiveAsync(listener, timeout.Token);
        var services = new ServiceCollection();
        services.AddSingleton<IConfiguration>(new ConfigurationBuilder().Build());
        services.AddLogging();
        services.AddHisraaModules(enableOutboxBackgroundWorker: false);
        services.Configure<InvitationOptions>(o =>
        {
            o.Provider = "Smtp";
            o.SmtpHost = "127.0.0.1"; o.SmtpPort = port; o.SmtpEnableSsl = false;
            o.FromAddress = "hisraa@example.test";
        });
        await using var provider = services.BuildServiceProvider();
        await using var scope = provider.CreateAsyncScope();
        var sender = scope.ServiceProvider.GetRequiredService<IInvitationEmailSender>();
        Assert.True(sender.IsConfigured);
        var route = passwordReset ? "reset-password" : "accept-invitation";
        var url = $"http://colegio.localhost:3000/{route}#test";
        if (passwordReset)
            await scope.ServiceProvider.GetRequiredService<IPasswordResetEmailSender>()
                .SendPasswordResetAsync("director@example.test", url, timeout.Token);
        else
            await sender.SendAsync("director@example.test", url, timeout.Token);
        var mail = await received;
        Assert.Contains("RCPT TO:<director@example.test>", mail, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("Subject:", mail);
        var body = DecodeParts(mail);
        Assert.Contains("multipart/alternative", mail, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("text/html", mail, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("cid:hisraa-logo", body);
        Assert.Contains("Content-ID: <hisraa-logo>", mail, StringComparison.OrdinalIgnoreCase);
        Assert.Contains(route, body);
        Assert.Contains(passwordReset ? "30 minutos" : "48 horas", body);
    }

    // Decodes every MIME part (base64 or quoted-printable) so plain text and HTML can be asserted.
    private static string DecodeParts(string mail)
    {
        var decoded = new StringBuilder();
        foreach (var part in mail.Split("\r\n--"))
        {
            var split = part.IndexOf("\r\n\r\n", StringComparison.Ordinal);
            if (split < 0) continue;
            var headers = part[..split];
            var content = part[(split + 4)..].Trim().TrimEnd('.').Trim();
            if (headers.Contains("base64", StringComparison.OrdinalIgnoreCase))
            {
                try { decoded.AppendLine(Encoding.UTF8.GetString(Convert.FromBase64String(string.Concat(content.Split("\r\n"))))); }
                catch (FormatException) { decoded.AppendLine(content); }
            }
            else if (headers.Contains("quoted-printable", StringComparison.OrdinalIgnoreCase))
            {
                var joined = content.Replace("=\r\n", string.Empty);
                var bytes = new List<byte>();
                for (var i = 0; i < joined.Length; i++)
                {
                    if (joined[i] == '=' && i + 2 < joined.Length && Uri.IsHexDigit(joined[i + 1]) && Uri.IsHexDigit(joined[i + 2]))
                    { bytes.Add(Convert.ToByte(joined.Substring(i + 1, 2), 16)); i += 2; }
                    else bytes.AddRange(Encoding.UTF8.GetBytes(joined[i].ToString()));
                }
                decoded.AppendLine(Encoding.UTF8.GetString(bytes.ToArray()));
            }
            else decoded.AppendLine(content);
        }
        return decoded.ToString();
    }

    private static async Task<string> ReceiveAsync(TcpListener listener, CancellationToken cancellationToken)
    {
        using var client = await listener.AcceptTcpClientAsync(cancellationToken);
        await using var stream = client.GetStream();
        using var reader = new StreamReader(stream, Encoding.ASCII, leaveOpen: true);
        await using var writer = new StreamWriter(stream, Encoding.ASCII, leaveOpen: true) { AutoFlush = true, NewLine = "\r\n" };
        await writer.WriteLineAsync("220 localhost SMTP");
        var content = new StringBuilder();
        var readingData = false;
        while (await reader.ReadLineAsync(cancellationToken) is { } line)
        {
            // SMTP usa CRLF; AppendLine depende del sistema operativo y en Linux rompe la separación de cabeceras.
            content.Append(line).Append("\r\n");
            if (readingData)
            {
                if (line == ".") { await writer.WriteLineAsync("250 Message accepted"); return content.ToString(); }
                continue;
            }
            if (line.StartsWith("DATA", StringComparison.OrdinalIgnoreCase))
            { readingData = true; await writer.WriteLineAsync("354 End with a dot"); }
            else await writer.WriteLineAsync("250 OK");
        }
        throw new InvalidOperationException("El cliente no completó el mensaje SMTP.");
    }
}
