using Knorooms.Api.Configuration;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;

namespace Knorooms.UnitTests.Security;

public sealed class ProductionConfigurationValidatorTests
{
    private const string ValidKey = "k7Jd9sLq2VmXp4TnRz8WcYbHf3GuAe6Q";

    private sealed class StubHostEnvironment(string environmentName) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = environmentName;
        public string ApplicationName { get; set; } = "Knorooms.Api";
        public string ContentRootPath { get; set; } = string.Empty;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }

    private static Dictionary<string, string?> ValidProduction(string connection =
        "Host=pg.internal;Port=5432;Database=knorooms_production;Username=knorooms_production_app;Password=prod-secret;SSL Mode=VerifyFull")
    {
        var signingKey = Convert.ToBase64String(System.Security.Cryptography.RandomNumberGenerator.GetBytes(32));
        return new Dictionary<string, string?>
        {
            ["ConnectionStrings:DefaultConnection"] = connection,
            ["Authentication:Tokens:SigningKey"] = signingKey,
            ["Deployment:Environment"] = "production",
            ["Deployment:ResourcePrefix"] = "knorooms-production",
            ["Deployment:BaseDomain"] = "hisraa.com",
            ["Deployment:InternalApiKey"] = ValidKey,
            ["Tenancy:BaseDomain"] = "hisraa.com",
            ["Invitations:Scheme"] = "https",
            ["Authentication:Tokens:Issuer"] = "https://hisraa.com",
            ["Authentication:Tokens:Audience"] = "knorooms-production-api",
            ["Authentication:Tokens:EnforceMfaForPrivilegedRoles"] = "true",
            ["Invitations:Provider"] = "Resend",
            ["Invitations:SigningKey"] = "test-only-invitation-signing-key-with-variety-123",
            ["Invitations:BaseDomain"] = "hisraa.com",
            ["Invitations:FromAddress"] = "no-reply@hisraa.com",
            ["Invitations:ResendApiKey"] = "re_test_1234567890",
            ["FileStorage:ServiceUrl"] = "https://account.r2.cloudflarestorage.com",
            ["FileStorage:AccessKey"] = "r2-access",
            ["FileStorage:SecretKey"] = "r2-secret",
            ["FileStorage:BucketName"] = "knorooms-production-private-files"
        };
    }

    private static IConfiguration Build(Dictionary<string, string?> values) =>
        new ConfigurationBuilder().AddInMemoryCollection(values).Build();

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
        var config = Build(new Dictionary<string, string?>
        {
            ["Invitations:BaseDomain"] = "localhost:3000",
            ["FileStorage:ServiceUrl"] = "http://localhost:9000"
        });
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
        ProductionConfigurationValidator.ValidateOrThrow(Build(ValidProduction()), new StubHostEnvironment(Environments.Production));
    }

    [Fact]
    public void ValidateOrThrow_AcceptsNeonDirectHost()
    {
        var values = ValidProduction("Host=ep-cool-name-123456.us-east-2.aws.neon.tech;Database=knorooms_production;Username=knorooms_production_app;Password=prod-secret;SSL Mode=VerifyFull");

        ProductionConfigurationValidator.ValidateOrThrow(Build(values), new StubHostEnvironment(Environments.Production));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("too-short-key")]
    [InlineData("CHANGE_ME_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx")]
    [InlineData("REPLACE_WITH_a_real_secret_xxxxxxxxxxxxxxxxx")]
    public void ValidateOrThrow_RejectsMissingShortOrPlaceholderInternalApiKey(string? key)
    {
        var values = ValidProduction();
        values["Deployment:InternalApiKey"] = key;

        var ex = Assert.Throws<InvalidOperationException>(
            () => ProductionConfigurationValidator.ValidateOrThrow(Build(values), new StubHostEnvironment(Environments.Production)));

        Assert.Contains("Deployment:InternalApiKey", ex.Message);
    }

    [Fact]
    public void ValidateOrThrow_DoesNotRequireInternalApiKeyForReleaseJobs()
    {
        var values = ValidProduction("Host=pg.internal;Database=knorooms_production;Username=knorooms_production_migrator;Password=prod-secret;SSL Mode=VerifyFull");
        values.Remove("Deployment:InternalApiKey");

        ProductionConfigurationValidator.ValidateOrThrow(Build(values), new StubHostEnvironment(Environments.Production), releaseJob: true);
    }

    [Fact]
    public void ValidateOrThrow_RejectsNeonPoolerHost()
    {
        var values = ValidProduction("Host=ep-cool-name-123456-pooler.us-east-2.aws.neon.tech;Database=knorooms_production;Username=knorooms_production_app;Password=prod-secret;SSL Mode=VerifyFull");

        var ex = Assert.Throws<InvalidOperationException>(
            () => ProductionConfigurationValidator.ValidateOrThrow(Build(values), new StubHostEnvironment(Environments.Production)));

        Assert.Contains("-pooler", ex.Message);
        Assert.DoesNotContain("prod-secret", ex.Message);
    }
}
