using System.Net;
using System.Text.Json;
using Hisraa.Modules;
using Hisraa.Modules.Modules.Identity.Contracts;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
namespace Hisraa.IntegrationTests.Api;

public sealed class ResendInvitationTests
{
    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Resend_SendsToFixedEndpoint_WithIdempotencyAndSanitizedFailure(bool passwordReset)
    {
        var handler = new CaptureHandler(); using var http = new HttpClient(handler); var type = typeof(ModulesDependencyInjection).Assembly.GetType("Hisraa.Modules.Modules.Identity.Infrastructure.ResendInvitationEmailSender")!;
        using var sender = (IDisposable)Activator.CreateInstance(type, http, Options.Create(new InvitationOptions { ResendApiKey = "test-key-not-real", FromAddress = "invitaciones@example.test" }))!;
        var service = (IInvitationEmailSender)sender; Assert.True(service.IsConfigured);
        Task SendAsync(string url) => passwordReset
            ? ((IPasswordResetEmailSender)sender).SendPasswordResetAsync("director@example.test", url)
            : service.SendAsync("director@example.test", url);
        var route = passwordReset ? "reset-password" : "accept-invitation";
        var url = $"https://school.example.test/{route}#test";
        await SendAsync(url); var first = handler.Key;
        await SendAsync(url); Assert.Equal(first, handler.Key); Assert.Equal("https://api.resend.com/emails", handler.Url); Assert.Equal("Bearer test-key-not-real", handler.Authorization);
        using var json = JsonDocument.Parse(handler.Body!); Assert.Equal("director@example.test", json.RootElement.GetProperty("to")[0].GetString());
        Assert.Contains(route, json.RootElement.GetProperty("text").GetString());
        Assert.Contains(passwordReset ? "30 minutos" : "48 horas", json.RootElement.GetProperty("text").GetString());
        var html = json.RootElement.GetProperty("html").GetString();
        Assert.Contains(route, html);
        Assert.Contains("cid:hisraa-logo", html);
        Assert.Equal(4, json.RootElement.GetProperty("attachments").GetArrayLength());
        Assert.Equal("hisraa-logo", json.RootElement.GetProperty("attachments")[0].GetProperty("content_id").GetString());
        Assert.Contains(passwordReset ? "Crear nueva contrase" : "Activar mi acceso", html);
        handler.Fail = true; var error = await Assert.ThrowsAsync<InvalidOperationException>(() => SendAsync("https://school.example.test/#different")); Assert.Contains("HTTP 400", error.Message); Assert.Contains("validation_error", error.Message); Assert.DoesNotContain("test-key", error.Message); Assert.DoesNotContain("different", error.Message);
    }
    [Fact]
    public async Task Resend_RemainsUsableAfterAnEarlierRequestScopeIsDisposed()
    {
        var services = new ServiceCollection();
        services.AddSingleton<IConfiguration>(new ConfigurationBuilder().AddInMemoryCollection(
            new Dictionary<string, string?>
            {
                ["Invitations:Provider"] = "Resend",
                ["Invitations:ResendApiKey"] = "test-key-not-real",
                ["Invitations:FromAddress"] = "invitaciones@example.test"
            }).Build());
        services.AddHisraaModules(enableOutboxBackgroundWorker: false);
        using var provider = services.BuildServiceProvider();
        using (var requestScope = provider.CreateScope())
        {
            Assert.True(requestScope.ServiceProvider.GetRequiredService<IInvitationEmailSender>().IsConfigured);
        }

        using var workerScope = provider.CreateScope();
        var sender = workerScope.ServiceProvider.GetRequiredService<IInvitationEmailSender>();
        // Cancelar antes del envío evita cualquier conexión externa en esta regresión.
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => sender.SendAsync(
            "director@example.test", "https://school.example.test/accept-invitation#test", new CancellationToken(true)));
    }

    private sealed class CaptureHandler : HttpMessageHandler
    {
        public string? Key { get; private set; }
        public string? Url { get; private set; }
        public string? Body { get; private set; }
        public string? Authorization { get; private set; }
        public bool Fail { get; set; }
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) { Url = request.RequestUri!.ToString(); Key = request.Headers.GetValues("Idempotency-Key").Single(); Authorization = request.Headers.Authorization!.ToString(); Body = await request.Content!.ReadAsStringAsync(cancellationToken); return Fail ? new(HttpStatusCode.BadRequest) { Content = new StringContent(JsonSerializer.Serialize(new { name = "validation_error", message = "Sensitive provider details must not escape" })) } : new(HttpStatusCode.OK); }
    }
}
