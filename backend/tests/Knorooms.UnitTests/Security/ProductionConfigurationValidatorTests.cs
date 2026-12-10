using Knorooms.Api.Configuration;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;

namespace Knorooms.UnitTests.Security;

public sealed class ProductionConfigurationValidatorTests
{
    private sealed class StubHostEnvironment(string environmentName) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = environmentName;
        public string ApplicationName { get; set; } = "Knorooms.Api";
        public string ContentRootPath { get; set; } = string.Empty;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }

    [Fact]
    public void ValidateOrThrow_SkipsInDevelopment()
    {
        var config = new ConfigurationBuilder().Build();
        var env = new StubHostEnvironment(Environments.Development);

        ProductionConfigurationValidator.ValidateOrThrow(config, env);
    }

    [Fact]
    public void ValidateOrThrow_RejectsMissingOrLocalhostSecretsInProduction()
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Invitations:BaseDomain"] = "localhost:3000",
                ["FileStorage:ServiceUrl"] = "http://localhost:9000"
            })
            .Build();
        var env = new StubHostEnvironment(Environments.Production);

        var ex = Assert.Throws<InvalidOperationException>(
            () => ProductionConfigurationValidator.ValidateOrThrow(config, env));

        Assert.Contains("DefaultConnection", ex.Message);
        Assert.Contains("Invitations:BaseDomain", ex.Message);
        Assert.Contains("FileStorage:ServiceUrl", ex.Message);
    }

    [Fact]
    public void ValidateOrThrow_SucceedsWhenProductionSecretsAreConfigured()
    {
        var signingKey = Convert.ToBase64String(System.Security.Cryptography.RandomNumberGenerator.GetBytes(32));
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:DefaultConnection"] = "Host=pg.internal;Port=5432;Database=knorooms_production;Username=knorooms_production_app;Password=prod-secret;SSL Mode=VerifyFull",
                ["Authentication:Tokens:SigningKey"] = signingKey,
                ["Deployment:Environment"] = "production",
                ["Deployment:ResourcePrefix"] = "knorooms-production",
                ["Deployment:BaseDomain"] = "knorooms.com",
                ["Tenancy:BaseDomain"] = "knorooms.com",
                ["Invitations:Scheme"] = "https",
                ["Authentication:Tokens:Issuer"] = "https://knorooms.com",
                ["Authentication:Tokens:Audience"] = "knorooms-production-api",
                ["Authentication:Tokens:EnforceMfaForPrivilegedRoles"] = "true",
                ["Invitations:Provider"] = "Resend",
                ["Invitations:SigningKey"] = "test-only-invitation-signing-key-with-variety-123",
                ["Invitations:BaseDomain"] = "knorooms.com",
                ["Invitations:FromAddress"] = "no-reply@knorooms.com",
                ["Invitations:ResendApiKey"] = "re_test_1234567890",
                ["FileStorage:ServiceUrl"] = "https://account.r2.cloudflarestorage.com",
                ["FileStorage:AccessKey"] = "r2-access",
                ["FileStorage:SecretKey"] = "r2-secret",
                ["FileStorage:BucketName"] = "knorooms-production-private-files"
            })
            .Build();
        var env = new StubHostEnvironment(Environments.Production);

        ProductionConfigurationValidator.ValidateOrThrow(config, env);
    }
}
