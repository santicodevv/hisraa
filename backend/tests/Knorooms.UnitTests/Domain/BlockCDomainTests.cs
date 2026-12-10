using Knorooms.Modules.Modules.Academic.Domain;
using Knorooms.Modules.Modules.Files.Domain;
using Knorooms.Modules.Modules.Tenants.Domain;

namespace Knorooms.UnitTests.Domain;

public sealed class BlockCDomainTests
{
    [Fact]
    public void AcademicPeriod_ValidatesCodeAndDateRange()
    {
        var tenantId = Guid.CreateVersion7();
        var yearId = Guid.CreateVersion7();

        var valid = AcademicPeriod.Create(
            tenantId,
            yearId,
            "p1",
            "Período 1",
            new DateOnly(2026, 8, 24),
            new DateOnly(2026, 10, 30),
            1);

        Assert.True(valid.IsSuccess);
        Assert.Equal("P1", valid.Value.Code);

        var badCode = AcademicPeriod.Create(
            tenantId,
            yearId,
            "P9",
            "Inválido",
            new DateOnly(2026, 8, 24),
            new DateOnly(2026, 10, 30),
            1);
        Assert.True(badCode.IsFailure);

        var badRange = AcademicPeriod.Create(
            tenantId,
            yearId,
            "P2",
            "Período 2",
            new DateOnly(2026, 11, 1),
            new DateOnly(2026, 10, 30),
            2);
        Assert.True(badRange.IsFailure);
    }

    [Fact]
    public void Institution_SetAndClearLogoFile_UpdatesLogoProperties()
    {
        var institution = Institution.Create("colegio-piloto", "Colegio Piloto RD").Value;
        var fileId = Guid.CreateVersion7();

        institution.SetLogoFile(fileId, $"/api/bff/tenant/settings/logo?v={fileId:N}");
        Assert.Equal(fileId, institution.LogoFileId);
        Assert.Contains("/api/bff/tenant/settings/logo", institution.LogoUrl);

        institution.ClearLogoFile();
        Assert.Null(institution.LogoFileId);
        Assert.Equal(string.Empty, institution.LogoUrl);
    }

    [Fact]
    public void StoredFile_AcceptsInstitutionLogoPurpose()
    {
        var file = StoredFile.Create(
            Guid.CreateVersion7(),
            "escudo.png",
            "image/png",
            12_400,
            new string('a', 64),
            Guid.CreateVersion7(),
            "InstitutionLogo");

        Assert.True(file.IsSuccess);
        Assert.Equal("InstitutionLogo", file.Value.Purpose);
    }
}
