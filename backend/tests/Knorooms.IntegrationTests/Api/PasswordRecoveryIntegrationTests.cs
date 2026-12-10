using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Knorooms.Api.Contracts;
using Knorooms.IntegrationTests.Infrastructure;
using Knorooms.Modules.Common.Persistence;
using Knorooms.Modules.Modules.Identity.Contracts;
using Knorooms.Modules.Modules.Identity.Domain;
using Knorooms.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Knorooms.IntegrationTests.Api;

[Collection(PostgresDatabaseCollection.Name)]
public sealed class PasswordRecoveryIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    private const string Password = "IdentityOriginal2026!";
    private const string NewPassword = "IdentityReplaced2026!";

    [Fact]
    public async Task Forgot_RespondsIdenticallyForExistingAndMissingAccounts_AndQueuesNoSecrets()
    {
        var user = await SeedUserAsync();
        var sender = new CapturingResetSender();
        await using var factory = CreateFactory(sender);
        using var client = factory.CreateClient();
        var existing = await client.PostAsJsonAsync("/api/auth/password/forgot", new ForgotPasswordRequest(user.Email));
        var missing = await client.PostAsJsonAsync("/api/auth/password/forgot", new ForgotPasswordRequest($"missing-{Guid.NewGuid():N}@example.test"));
        Assert.Equal(HttpStatusCode.Accepted, existing.StatusCode);
        Assert.Equal(existing.StatusCode, missing.StatusCode);
        Assert.Equal(await existing.Content.ReadAsStringAsync(), await missing.Content.ReadAsStringAsync());
        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        using var platform = Platform(scope.ServiceProvider);
        var reset = await db.PasswordResetTokens.SingleAsync(x => x.UserId == user.Id);
        Assert.Equal(64, reset.TokenHash.Length);
        var queuedMessages = await db.OutboxMessages.Where(x => x.EventType == typeof(PasswordResetQueued).FullName).ToListAsync();
        var queued = Assert.Single(queuedMessages, x => x.PayloadJson.Contains(reset.Id.ToString(), StringComparison.Ordinal));
        Assert.DoesNotContain(user.Email, queued.PayloadJson);
        Assert.DoesNotContain(Password, queued.PayloadJson);
        Assert.DoesNotContain(reset.TokenHash, queued.PayloadJson);
        var repeated = await client.PostAsJsonAsync("/api/auth/password/forgot", new ForgotPasswordRequest(user.Email));
        Assert.Equal(HttpStatusCode.Accepted, repeated.StatusCode);
        Assert.Equal(1, await db.PasswordResetTokens.CountAsync(x => x.UserId == user.Id));
    }

    [Fact]
    public async Task Reset_IsSingleUse_RevokesJwtAndRefresh_AndAllowsImmediateLogin()
    {
        var user = await SeedUserAsync();
        var sender = new CapturingResetSender();
        await using var factory = CreateFactory(sender);
        using var client = factory.CreateClient();
        var original = await LoginAsync(client, user.Email, Password);
        var token = await RequestAndDeliverAsync(factory.Services, client, sender, user);
        var reset = await client.PostAsJsonAsync("/api/auth/password/reset", new ResetPasswordRequest(token, NewPassword));
        Assert.Equal(HttpStatusCode.NoContent, reset.StatusCode);
        var fresh = await LoginAsync(client, user.Email, NewPassword);
        Assert.Equal(HttpStatusCode.OK, (await MeAsync(client, fresh.AccessToken)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await MeAsync(client, original.AccessToken)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/auth/refresh", new RefreshTokenRequest(original.RefreshToken))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/auth/password/reset", new ResetPasswordRequest(token, "AnotherPassword2026!"))).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(user.Email, Password))).StatusCode);
    }

    [Fact]
    public async Task Reset_RejectsExpiredToken_WithoutChangingPassword()
    {
        var user = await SeedUserAsync();
        var sender = new CapturingResetSender();
        await using var factory = CreateFactory(sender);
        using var client = factory.CreateClient();
        var token = await RequestAndDeliverAsync(factory.Services, client, sender, user);
        await using (var scope = factory.Services.CreateAsyncScope())
        {
            using var platform = Platform(scope.ServiceProvider);
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            await db.PasswordResetTokens.Where(x => x.UserId == user.Id)
                .ExecuteUpdateAsync(s => s.SetProperty(x => x.ExpiresAtUtc, DateTimeOffset.UtcNow.AddMinutes(-1)));
        }
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/auth/password/reset", new ResetPasswordRequest(token, NewPassword))).StatusCode);
        await LoginAsync(client, user.Email, Password);
    }

    [Fact]
    public async Task Change_RequiresAuthenticationAndCurrentPassword_ThenRevokesPriorSessions()
    {
        var user = await SeedUserAsync();
        await using var factory = CreateFactory(new CapturingResetSender());
        using var client = factory.CreateClient();
        var command = new ChangePasswordRequest(Password, NewPassword);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/auth/password/change", command)).StatusCode);
        var original = await LoginAsync(client, user.Email, Password);
        using var wrong = AuthenticatedPost("/api/auth/password/change", original.AccessToken, new ChangePasswordRequest("Incorrect2026!", NewPassword));
        Assert.Equal(HttpStatusCode.BadRequest, (await client.SendAsync(wrong)).StatusCode);
        using var change = AuthenticatedPost("/api/auth/password/change", original.AccessToken, command);
        Assert.Equal(HttpStatusCode.NoContent, (await client.SendAsync(change)).StatusCode);
        var fresh = await LoginAsync(client, user.Email, NewPassword);
        Assert.Equal(HttpStatusCode.OK, (await MeAsync(client, fresh.AccessToken)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await MeAsync(client, original.AccessToken)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/auth/refresh", new RefreshTokenRequest(original.RefreshToken))).StatusCode);
    }

    [Fact]
    public async Task Change_CannotSelectAnotherUser_AndRecoveryRejectsClientTenantSelection()
    {
        var user = await SeedUserAsync();
        await using var factory = CreateFactory(new CapturingResetSender());
        using var client = factory.CreateClient();
        var original = await LoginAsync(client, user.Email, Password);
        using var change = AuthenticatedPost("/api/auth/password/change", original.AccessToken,
            new { currentPassword = Password, newPassword = NewPassword, userId = Guid.NewGuid() });
        Assert.Equal(HttpStatusCode.BadRequest, (await client.SendAsync(change)).StatusCode);
        var tenantBody = await client.PostAsJsonAsync("/api/auth/password/forgot", new { email = user.Email, tenantId = Guid.NewGuid() });
        Assert.Equal(HttpStatusCode.BadRequest, tenantBody.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/auth/password/forgot?tenantId=" + Guid.NewGuid(), new ForgotPasswordRequest(user.Email))).StatusCode);
    }

    [Fact]
    public async Task Reset_ConcurrentConsumption_AllowsExactlyOnePasswordReplacement()
    {
        var user = await SeedUserAsync();
        var sender = new CapturingResetSender();
        await using var factory = CreateFactory(sender);
        using var client = factory.CreateClient();
        var token = await RequestAndDeliverAsync(factory.Services, client, sender, user);
        var responses = await Task.WhenAll(
            client.PostAsJsonAsync("/api/auth/password/reset", new ResetPasswordRequest(token, NewPassword)),
            client.PostAsJsonAsync("/api/auth/password/reset", new ResetPasswordRequest(token, "ConcurrentPassword2026!")));
        Assert.Single(responses, r => r.StatusCode == HttpStatusCode.NoContent);
        Assert.Single(responses, r => r.StatusCode == HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Login_DoesNotReusePasswordFromPreviouslyTrackedAccountAfterChange()
    {
        var user = await SeedUserAsync();
        await using var factory = CreateFactory(new CapturingResetSender());
        using var client = factory.CreateClient();
        await using var staleScope = factory.Services.CreateAsyncScope();
        using var platform = Platform(staleScope.ServiceProvider);
        var staleDb = staleScope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        await staleDb.Users.SingleAsync(x => x.Id == user.Id);
        var original = await LoginAsync(client, user.Email, Password);
        var originalHash = RefreshToken.ComputeTokenHash(original.RefreshToken);
        await staleDb.RefreshTokens.SingleAsync(x => x.TokenHash == originalHash);
        using var change = AuthenticatedPost("/api/auth/password/change", original.AccessToken, new ChangePasswordRequest(Password, NewPassword));
        Assert.Equal(HttpStatusCode.NoContent, (await client.SendAsync(change)).StatusCode);
        var identity = staleScope.ServiceProvider.GetRequiredService<IIdentityService>();
        Assert.Null(await identity.LoginWithPasswordAsync(user.Email, Password));
        Assert.Null(await identity.RefreshTokensAsync(original.RefreshToken));
        Assert.NotNull(await identity.LoginWithPasswordAsync(user.Email, NewPassword));
    }

    [Fact]
    public async Task PasswordRecovery_RejectsExcessRequestsWithProblemDetails()
    {
        await using var factory = CreateFactory(new CapturingResetSender());
        using var client = factory.CreateClient();
        for (var i = 0; i < 20; i++)
            Assert.Equal(HttpStatusCode.Accepted, (await client.PostAsJsonAsync("/api/auth/password/forgot", new ForgotPasswordRequest($"absent-{i}@example.test"))).StatusCode);
        var rejected = await client.PostAsJsonAsync("/api/auth/password/forgot", new ForgotPasswordRequest("absent@example.test"));
        Assert.Equal(HttpStatusCode.TooManyRequests, rejected.StatusCode);
        Assert.Equal("application/problem+json", rejected.Content.Headers.ContentType?.MediaType);
        // Agotar solicitudes de enlace no bloquea el consumo de un enlace ni el cambio autenticado.
        var reset = await client.PostAsJsonAsync("/api/auth/password/reset", new ResetPasswordRequest("invalid", NewPassword));
        Assert.Equal(HttpStatusCode.BadRequest, reset.StatusCode);
    }

    private Microsoft.AspNetCore.Mvc.Testing.WebApplicationFactory<Program> CreateFactory(CapturingResetSender sender) =>
        new TestApiFactory(fixture.AppRoleConnectionString, useRealJwtBearer: true).WithWebHostBuilder(builder =>
            builder.ConfigureServices(services =>
            {
                services.Configure<InvitationOptions>(options =>
                {
                    options.SigningKey = Convert.ToBase64String(new byte[32]);
                    options.BaseDomain = "localhost:3000";
                    options.Scheme = "http";
                });
                services.AddSingleton<IPasswordResetEmailSender>(sender);
            }));

    private async Task<(Guid Id, string Email)> SeedUserAsync()
    {
        await using var provider = fixture.CreateAppRoleServiceProvider();
        await using var scope = provider.CreateAsyncScope();
        using var platform = Platform(scope.ServiceProvider);
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var email = $"password-{Guid.NewGuid():N}@example.test";
        var user = UserAccount.Create(Guid.NewGuid().ToString("N"), TestOidcAuthHandler.Issuer, email, "Pruebas de recuperación").Value;
        user.SetPasswordHash(LocalPassword.Hash(Password));
        db.Users.Add(user);
        await db.SaveChangesAsync();
        return (user.Id, email);
    }

    private static IDisposable Platform(IServiceProvider services) => services.GetRequiredService<ITenantContextAccessor>().BeginScope(
        new ExecutionScopeContext(TenantHostKind.Platform, null, null, null, false, null, DatabaseExecutionMode.Platform));

    private static async Task<IssuedTokensDto> LoginAsync(HttpClient client, string email, string password)
    {
        var response = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, password));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<IssuedTokensDto>())!;
    }

    private static HttpRequestMessage AuthenticatedPost(string path, string token, object body)
    {
        var request = new HttpRequestMessage(HttpMethod.Post, path) { Content = JsonContent.Create(body) };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return request;
    }

    private static Task<HttpResponseMessage> MeAsync(HttpClient client, string token)
    {
        var request = new HttpRequestMessage(HttpMethod.Get, "/api/me");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client.SendAsync(request);
    }

    private static async Task<string> RequestAndDeliverAsync(IServiceProvider services, HttpClient client, CapturingResetSender sender, (Guid Id, string Email) user)
    {
        Assert.Equal(HttpStatusCode.Accepted, (await client.PostAsJsonAsync("/api/auth/password/forgot", new ForgotPasswordRequest(user.Email))).StatusCode);
        await using var scope = services.CreateAsyncScope();
        using var platform = Platform(scope.ServiceProvider);
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var reset = await db.PasswordResetTokens.SingleAsync(x => x.UserId == user.Id);
        await scope.ServiceProvider.GetRequiredService<IPasswordService>().DeliverAsync(new PasswordResetQueued(Guid.NewGuid(), DateTimeOffset.UtcNow, reset.Id));
        Assert.NotNull(sender.Url);
        Assert.Equal("localhost", new Uri(sender.Url).Host);
        Assert.Empty(new Uri(sender.Url).Query);
        return sender.Url.Split("#token=", StringSplitOptions.None)[1];
    }

    private sealed class CapturingResetSender : IPasswordResetEmailSender
    {
        public bool IsConfigured => true;
        public string? Url { get; private set; }
        public Task SendPasswordResetAsync(string email, string resetUrl, CancellationToken cancellationToken = default)
        {
            Url = resetUrl;
            return Task.CompletedTask;
        }
    }
}
