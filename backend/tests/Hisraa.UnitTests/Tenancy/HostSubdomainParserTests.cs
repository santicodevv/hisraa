using Hisraa.SharedKernel.Tenancy;

namespace Hisraa.UnitTests.Tenancy;

public sealed class HostSubdomainParserTests
{
    [Theory]
    [InlineData("localhost:3000", "localhost", TenantHostKind.Public, null)]
    [InlineData("www.localhost:3000", "localhost", TenantHostKind.Public, null)]
    [InlineData("hisraa.com", "hisraa.com", TenantHostKind.Public, null)]
    [InlineData("www.hisraa.com", "hisraa.com", TenantHostKind.Public, null)]
    [InlineData("admin.localhost:3000", "localhost", TenantHostKind.Platform, null)]
    [InlineData("admin.hisraa.com", "hisraa.com", TenantHostKind.Platform, null)]
    [InlineData("colegio-a.localhost:3000", "localhost", TenantHostKind.Institution, "colegio-a")]
    [InlineData("colegio-duarte.hisraa.com", "hisraa.com", TenantHostKind.Institution, "colegio-duarte")]
    public void Resolve_ValidHosts_ReturnsExpectedHostKindAndSlug(
        string rawHost,
        string baseDomain,
        TenantHostKind expectedKind,
        string? expectedSlug)
    {
        var result = HostSubdomainParser.Resolve(rawHost, baseDomain, "admin");

        Assert.True(result.IsValid);
        Assert.Equal(expectedKind, result.HostKind);
        Assert.Equal(expectedSlug, result.TenantSlug);
    }

    [Theory]
    [InlineData("", "localhost")]
    [InlineData("api.hisraa.com", "hisraa.com")]
    [InlineData("auth.hisraa.com", "hisraa.com")]
    [InlineData("support.hisraa.com", "hisraa.com")]
    [InlineData("sub.colegio-a.hisraa.com", "hisraa.com")]
    [InlineData("-invalid.hisraa.com", "hisraa.com")]
    [InlineData("evil.example.com", "hisraa.com")]
    public void Resolve_InvalidOrReservedHosts_ReturnsInvalidResult(string rawHost, string baseDomain)
    {
        var result = HostSubdomainParser.Resolve(rawHost, baseDomain, "admin");

        Assert.False(result.IsValid);
        Assert.Null(result.TenantSlug);
    }
}
