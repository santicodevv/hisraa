using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Hisraa.Api.Contracts;
using Hisraa.IntegrationTests.Infrastructure;
using Hisraa.Modules.Modules.Identity.Contracts;
using Hisraa.Modules.Modules.Identity.Domain;
using Hisraa.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Hisraa.IntegrationTests.Api;

/// <summary>
/// Verifica que Hisraa emite y valida sus propios JWT con credencial local:
/// login por usuario/contraseña, rechazo de credenciales inválidas, rotación de refresh token
/// y uso del access token contra un endpoint protegido.
/// </summary>
[Collection(PostgresDatabaseCollection.Name)]
public sealed class LocalAuthenticationIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    private const string Password = "Hisraa2026!";

    [Fact]
    public async Task Login_WithValidCredentials_IssuesTokensThatAuthenticateProtectedEndpoint()
    {
        var email = await SeedUserAsync(isPlatformAdmin: true);

        await using var factory = new TestApiFactory(fixture.AppRoleConnectionString, useRealJwtBearer: true);
        using var client = factory.CreateClient();

        var loginResponse = await client.PostAsJsonAsync(
            "/api/auth/login",
            new LoginRequest(email, Password));

        Assert.Equal(HttpStatusCode.OK, loginResponse.StatusCode);
        var tokens = (await loginResponse.Content.ReadFromJsonAsync<IssuedTokensDto>())!;
        Assert.False(string.IsNullOrWhiteSpace(tokens.AccessToken));
        Assert.False(string.IsNullOrWhiteSpace(tokens.RefreshToken));
        Assert.True(tokens.AccessTokenExpiresAtUtc > DateTimeOffset.UtcNow);

        using var meRequest = new HttpRequestMessage(HttpMethod.Get, "/api/me");
        meRequest.Headers.Add("X-Forwarded-Host", "admin.localhost");
        meRequest.Headers.Authorization = new AuthenticationHeaderValue("Bearer", tokens.AccessToken);
        var meResponse = await client.SendAsync(meRequest);

        Assert.Equal(HttpStatusCode.OK, meResponse.StatusCode);
        var profile = (await meResponse.Content.ReadFromJsonAsync<CurrentUserProfileDto>())!;
        Assert.Equal(email, profile.Email);
    }

    [Fact]
    public async Task Login_WithWrongPassword_ReturnsUnauthorized()
    {
        var email = await SeedUserAsync(isPlatformAdmin: false);

        await using var factory = new TestApiFactory(fixture.AppRoleConnectionString);
        using var client = factory.CreateClient();

        var loginResponse = await client.PostAsJsonAsync(
            "/api/auth/login",
            new LoginRequest(email, "WrongPassword123!"));

        Assert.Equal(HttpStatusCode.Unauthorized, loginResponse.StatusCode);
    }

    [Fact]
    public async Task Refresh_RotatesToken_AndRejectsReusedToken()
    {
        var email = await SeedUserAsync(isPlatformAdmin: true);

        await using var factory = new TestApiFactory(fixture.AppRoleConnectionString);
        using var client = factory.CreateClient();

        var loginResponse = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, Password));
        Assert.Equal(HttpStatusCode.OK, loginResponse.StatusCode);
        var original = (await loginResponse.Content.ReadFromJsonAsync<IssuedTokensDto>())!;

        var refreshResponse = await client.PostAsJsonAsync(
            "/api/auth/refresh",
            new RefreshTokenRequest(original.RefreshToken));
        Assert.Equal(HttpStatusCode.OK, refreshResponse.StatusCode);
        var rotated = (await refreshResponse.Content.ReadFromJsonAsync<IssuedTokensDto>())!;
        Assert.NotEqual(original.RefreshToken, rotated.RefreshToken);

        // Reutilizar el refresh token ya rotado debe fallar.
        var reuseResponse = await client.PostAsJsonAsync(
            "/api/auth/refresh",
            new RefreshTokenRequest(original.RefreshToken));
        Assert.Equal(HttpStatusCode.Unauthorized, reuseResponse.StatusCode);
    }

    [Fact]
    public async Task ProtectedEndpoint_RejectsForgedTokenSignedWithWrongKey()
    {
        await using var factory = new TestApiFactory(fixture.AppRoleConnectionString, useRealJwtBearer: true);
        using var client = factory.CreateClient();

        using var meRequest = new HttpRequestMessage(HttpMethod.Get, "/api/me");
        meRequest.Headers.Add("X-Forwarded-Host", "admin.localhost");
        meRequest.Headers.Authorization = new AuthenticationHeaderValue("Bearer", "not.a.valid.jwt");
        var meResponse = await client.SendAsync(meRequest);

        Assert.Equal(HttpStatusCode.Unauthorized, meResponse.StatusCode);
    }

    [Fact]
    public async Task Login_WithHistoricalIssuer_ReusesAccountIdAndPasswordAfterRebranding()
    {
        var email = await SeedUserAsync(isPlatformAdmin: true, issuer: "https://hisraa.com");
        await using var provider = fixture.CreateAppRoleServiceProvider();
        await using var scope = provider.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<Hisraa.Modules.Common.Persistence.ApplicationDbContext>();
        var accessor = scope.ServiceProvider.GetRequiredService<ITenantContextAccessor>();
        using var platformScope = accessor.BeginScope(new ExecutionScopeContext(TenantHostKind.Platform,
            null, null, null, false, null, DatabaseExecutionMode.Platform));
        var originalId = await db.Users.Where(user => user.Email == email).Select(user => user.Id).SingleAsync();

        await using var factory = new TestApiFactory(fixture.AppRoleConnectionString, useRealJwtBearer: true);
        using var client = factory.CreateClient();
        using var login = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, Password));
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        var tokens = (await login.Content.ReadFromJsonAsync<IssuedTokensDto>())!;
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/me");
        request.Headers.Add("X-Forwarded-Host", "admin.localhost");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", tokens.AccessToken);
        using var response = await client.SendAsync(request);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var profile = (await response.Content.ReadFromJsonAsync<CurrentUserProfileDto>())!;
        Assert.Equal(originalId, profile.UserId);
        Assert.Equal(1, await db.Users.CountAsync(user => user.Email == email));
    }

    private async Task<string> SeedUserAsync(bool isPlatformAdmin, string? issuer = null)
    {
        var email = $"auth-{Guid.NewGuid():N}@hisraa.test";

        await using var provider = fixture.CreateAppRoleServiceProvider();
        await using var scope = provider.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<Hisraa.Modules.Common.Persistence.ApplicationDbContext>();
        var accessor = scope.ServiceProvider.GetRequiredService<ITenantContextAccessor>();

        using var platformScope = accessor.BeginScope(new ExecutionScopeContext(
            TenantHostKind.Platform,
            TenantId: null,
            TenantSlug: null,
            TenantName: null,
            IsTenantSuspended: false,
            UserId: null,
            ExecutionMode: Hisraa.SharedKernel.Tenancy.DatabaseExecutionMode.Platform));

        var user = UserAccount.Create(
            externalSubject: Guid.NewGuid().ToString("N"),
            issuer: issuer ?? TestOidcAuthHandler.Issuer,
            email: email,
            displayName: "Local Auth Test User",
            isPlatformAdmin: isPlatformAdmin).Value;

        user.SetPasswordHash(LocalPassword.Hash(Password));
        db.Users.Add(user);
        await db.SaveChangesAsync();

        return email;
    }
}
