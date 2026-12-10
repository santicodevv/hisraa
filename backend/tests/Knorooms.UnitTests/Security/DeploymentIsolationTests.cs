using Knorooms.Api.Configuration;
using Knorooms.Modules.Modules.Identity.Contracts;
using Knorooms.Modules.Modules.Identity.Infrastructure;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;

namespace Knorooms.UnitTests.Security;

public sealed class DeploymentIsolationTests
{
    [Theory]
    [InlineData("staging", "Staging")]
    [InlineData("production", "Production")]
    public void ValidEnvironment_AllowsOnlyItsRuntimeRole(string name, string host)
    {
        var values = Valid(name);
        DeploymentIsolationValidator.Validate(Config(values), new Host(host), false);
        Assert.Throws<InvalidOperationException>(() => DeploymentIsolationValidator.Validate(Config(values), new Host(host), true));
        values["ConnectionStrings:DefaultConnection"] = values["ConnectionStrings:DefaultConnection"]!.Replace("_app;", "_migrator;", StringComparison.Ordinal);
        DeploymentIsolationValidator.Validate(Config(values), new Host(host), true);
        Assert.Throws<InvalidOperationException>(() => DeploymentIsolationValidator.Validate(Config(values), new Host(host), false));
    }

    [Theory]
    [InlineData("Deployment:Environment", "production")]
    [InlineData("Deployment:ResourcePrefix", "knorooms-production")]
    [InlineData("Deployment:BaseDomain", "example.com")]
    [InlineData("Tenancy:BaseDomain", "example.com")]
    [InlineData("Invitations:BaseDomain", "example.com")]
    [InlineData("Invitations:Scheme", "http")]
    [InlineData("Invitations:RestrictRecipients", "false")]
    [InlineData("Invitations:AllowedRecipients:0", "*@example.com")]
    [InlineData("Authentication:Tokens:Issuer", "https://example.com")]
    [InlineData("Authentication:Tokens:Audience", "knorooms-production-api")]
    [InlineData("Authentication:Tokens:EnforceMfaForPrivilegedRoles", "false")]
    [InlineData("FileStorage:BucketName", "knorooms-production-private-files")]
    [InlineData("Database:SeedDevelopmentData", "true")]
    [InlineData("Database:AutoMigrateOnStartup", "true")]
    [InlineData("ConnectionStrings:DefaultConnection", "Host=pg;Database=knorooms_production;Username=knorooms_production_app;Password=test;SSL Mode=VerifyFull")]
    [InlineData("ConnectionStrings:DefaultConnection", "Host=pg;Database=knorooms_staging;Username=knorooms_staging_app;Password=test;SSL Mode=Disable")]
    [InlineData("ConnectionStrings:DefaultConnection", "Host=pg;Database=knorooms_staging;Username=knorooms_staging_app;SSL Mode=VerifyFull")]
    [InlineData("ConnectionStrings:DefaultConnection", "Host=pg;Database=knorooms_staging;Username=knorooms_staging_app;Password=CHANGE_ME;SSL Mode=VerifyFull")]
    [InlineData("FileStorage:ServiceUrl", "http://storage.qa.test")]
    [InlineData("FileStorage:ServiceUrl", "https://secret@storage.qa.test")]
    [InlineData("FileStorage:ServiceUrl", "https://storage.qa.test?secret=hidden")]
    [InlineData("FileStorage:ServiceUrl", "https://storage.qa.test#hidden")]
    [InlineData("FileStorage:ServiceUrl", "https://storage.provider.invalid")]
    [InlineData("FileStorage:AccessKey", "CHANGE_ME_ACCESS")]
    [InlineData("FileStorage:SecretKey", "REPLACE_WITH_SECRET")]
    public void Staging_RejectsCrossedResourcesAndUnsafeConfiguration(string key, string value)
    {
        var values = Valid("staging");
        values[key] = value;
        var error = Assert.Throws<InvalidOperationException>(() => DeploymentIsolationValidator.Validate(Config(values), new Host("Staging"), false));
        Assert.DoesNotContain("Password=test;SSL Mode=VerifyFull", error.Message);
    }

    [Theory]
    [InlineData("qa@example.com", true)]
    [InlineData("QA@example.com", true)]
    [InlineData("person@example.com", false)]
    [InlineData("Name <qa@example.com>", false)]
    [InlineData("qa@example.com,person@example.com", false)]
    public void MailGuard_UsesExactMailboxesWithoutWildcards(string email, bool allowed)
    {
        var options = new InvitationOptions { RestrictRecipients = true, AllowedRecipients = ["qa@example.com"] };
        if (allowed) StagingMailGuard.EnsureAllowed(options, email);
        else Assert.Throws<InvalidOperationException>(() => StagingMailGuard.EnsureAllowed(options, email));
    }

    [Fact]
    public void MailGuard_EmptyAllowlistFailsClosed() => Assert.Throws<InvalidOperationException>(() =>
        StagingMailGuard.EnsureAllowed(new InvitationOptions { RestrictRecipients = true }, "qa@example.com"));

    [Theory]
    [InlineData("Development")]
    [InlineData("Testing")]
    public void DeployedMarker_CannotBypassValidationWithLocalHostMode(string host)
    {
        Assert.Throws<InvalidOperationException>(() => ProductionConfigurationValidator.ValidateOrThrow(Config(Valid("staging")), new Host(host)));
    }

    [Theory]
    [InlineData(true, true)]
    [InlineData(true, false)]
    [InlineData(false, true)]
    [InlineData(false, false)]
    public async Task BothProviders_BlockInvitationAndResetBeforeNetwork(bool resendProvider, bool reset)
    {
        var options = Microsoft.Extensions.Options.Options.Create(new InvitationOptions { RestrictRecipients = true, AllowedRecipients = ["qa@example.com"] });
        using var client = new HttpClient();
        using var resend = new ResendInvitationEmailSender(client, options);
        var smtp = new SmtpInvitationEmailSender(options);
        IInvitationEmailSender invitation = resendProvider ? resend : smtp;
        IPasswordResetEmailSender password = resendProvider ? resend : smtp;
        var exception = await Assert.ThrowsAsync<InvalidOperationException>(() => reset
            ? password.SendPasswordResetAsync("outsider@example.com", "https://staging.example.com/reset")
            : invitation.SendAsync("outsider@example.com", "https://staging.example.com/invitation"));
        Assert.Contains("destinatario", exception.Message);
    }

    private static IConfiguration Config(Dictionary<string, string?> values) => new ConfigurationBuilder().AddInMemoryCollection(values).Build();
    private static Dictionary<string, string?> Valid(string name)
    {
        var prefix = "knorooms-" + name;
        var db = prefix.Replace('-', '_');
        var domain = name == "staging" ? "staging.example.com" : "example.com";
        return new()
        {
            ["Deployment:Environment"] = name,
            ["Deployment:ResourcePrefix"] = prefix,
            ["Deployment:BaseDomain"] = domain,
            ["Tenancy:BaseDomain"] = domain,
            ["Invitations:BaseDomain"] = domain,
            ["Invitations:Scheme"] = "https",
            ["Invitations:RestrictRecipients"] = "true",
            ["Invitations:AllowedRecipients:0"] = "qa@example.com",
            ["ConnectionStrings:DefaultConnection"] = $"Host=pg;Database={db};Username={db}_app;Password=test;SSL Mode=VerifyFull",
            ["FileStorage:ServiceUrl"] = "https://storage.qa.test",
            ["FileStorage:AccessKey"] = "test-access",
            ["FileStorage:SecretKey"] = "test-secret",
            ["FileStorage:BucketName"] = prefix + "-private-files",
            ["Authentication:Tokens:Issuer"] = "https://" + domain,
            ["Authentication:Tokens:Audience"] = prefix + "-api",
            ["Authentication:Tokens:EnforceMfaForPrivilegedRoles"] = "true"
        };
    }
    private sealed class Host(string name) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = name;
        public string ApplicationName { get; set; } = "Tests";
        public string ContentRootPath { get; set; } = "";
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
