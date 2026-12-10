using Knorooms.Modules.Modules.Authorization.Domain;
using Knorooms.Modules.Modules.Tenants.Domain;
using Knorooms.SharedKernel.Authorization;

namespace Knorooms.UnitTests.Domain;

public sealed class TenantRolesAndSettingsDomainTests
{
    [Fact]
    public void PermissionCatalog_IncludesInstitutionSettingsManage_AndAssignsToInstitutionAdminTemplate()
    {
        Assert.True(PermissionCatalog.TryGet(PermissionCatalog.InstitutionSettingsManage, out var definition));
        Assert.NotNull(definition);
        Assert.Equal(PermissionScope.Institution, definition.Scope);
        Assert.Equal("Tenants", definition.Module);

        var adminTemplate = SystemRoleCatalog.InstitutionRoleTemplates[SystemRoleCatalog.InstitutionAdmin];
        Assert.Contains(PermissionCatalog.InstitutionSettingsManage, adminTemplate.Permissions);
    }

    [Fact]
    public void InstitutionRole_Create_RejectsDescriptionOver500Characters()
    {
        var result = InstitutionRole.Create(
            Guid.CreateVersion7(),
            "custom-abcdef123456",
            "Rol de prueba",
            new string('a', 501),
            isSystemRole: false,
            [PermissionCatalog.InstitutionContextRead]);

        Assert.True(result.IsFailure);
        Assert.Equal("Role.InvalidDescription", result.Error.Code);
    }

    [Fact]
    public void InstitutionRole_UpdateDetails_RejectsSystemRole()
    {
        var systemRole = InstitutionRole.Create(
            Guid.CreateVersion7(),
            SystemRoleCatalog.Teacher,
            "Docente",
            "Descripción original",
            isSystemRole: true,
            [PermissionCatalog.InstitutionContextRead]).Value;

        var result = systemRole.UpdateDetails("Docente editado", "Nueva descripción");

        Assert.True(result.IsFailure);
        Assert.Equal("Role.SystemRoleLocked", result.Error.Code);
        Assert.Equal("Docente", systemRole.Name);
    }

    [Fact]
    public void InstitutionRole_UpdateDetails_UpdatesCustomRoleAndValidatesLength()
    {
        var customRole = InstitutionRole.Create(
            Guid.CreateVersion7(),
            "custom-112233445566",
            "Auxiliar",
            "Inicial",
            isSystemRole: false,
            [PermissionCatalog.InstitutionContextRead]).Value;

        var invalidName = customRole.UpdateDetails("A", "Desc");
        Assert.True(invalidName.IsFailure);
        Assert.Equal("Role.InvalidName", invalidName.Error.Code);

        var invalidDescription = customRole.UpdateDetails("Auxiliar", new string('x', 501));
        Assert.True(invalidDescription.IsFailure);
        Assert.Equal("Role.InvalidDescription", invalidDescription.Error.Code);

        var updated = customRole.UpdateDetails("  Docente auxiliar  ", "  Apoya en aula  ");
        Assert.True(updated.IsSuccess);
        Assert.Equal("Docente auxiliar", customRole.Name);
        Assert.Equal("Apoya en aula", customRole.Description);
    }

    [Fact]
    public void TenantMembership_ReplaceRoles_RejectsRevokedMembership_AndDiffsActiveRoles()
    {
        var tenantId = Guid.CreateVersion7();
        var roleA = InstitutionRole.Create(tenantId, "Teacher", "Docente", "", true, [PermissionCatalog.InstitutionContextRead]).Value;
        var roleB = InstitutionRole.Create(tenantId, "Registrar", "Secretaría", "", true, [PermissionCatalog.InstitutionContextRead]).Value;
        var membership = TenantMembership.Create(tenantId, Guid.CreateVersion7(), [roleA]).Value;

        var replaceActive = membership.ReplaceRoles([roleA, roleB]);
        Assert.True(replaceActive.IsSuccess);
        Assert.Equal(2, membership.Roles.Count);
        Assert.Contains(membership.Roles, r => r.RoleId == roleA.Id);
        Assert.Contains(membership.Roles, r => r.RoleId == roleB.Id);

        var revokeResult = membership.Revoke(Guid.CreateVersion7());
        Assert.True(revokeResult.IsSuccess);

        var replaceRevoked = membership.ReplaceRoles([roleB]);
        Assert.True(replaceRevoked.IsFailure);
        Assert.Equal("Membership.NotActive", replaceRevoked.Error.Code);
    }

    [Fact]
    public void Institution_UpdateTenantSettings_UpdatesOnlyEditableFields_AndPreservesOnboarding()
    {
        var institution = Institution.Create("colegio-piloto", "Colegio Piloto").Value;
        var platformUpdate = institution.UpdateProfile(
            name: "Colegio Piloto",
            contactName: "María Pérez",
            contactEmail: "inicial@colegio.edu.do",
            phone: "809-555-0001",
            address: "Calle Original 1",
            centerCode: "MINERD-001",
            logoUrl: "https://cdn.knorooms.com/logo.png",
            timeZoneId: "America/Santo_Domingo",
            onboardingOwner: "Equipo Onboarding",
            welcomeMeetingCompleted: true,
            onboardingNotes: "Notas privadas de plataforma");
        Assert.True(platformUpdate.IsSuccess);

        var portalUpdate = institution.UpdateTenantSettings(
            name: "  Colegio Piloto Renovado  ",
            contactEmail: "  CONTACTO@Colegio.EDU.DO ",
            phone: " 809-555-9999 ",
            address: " Av. Independencia 45 ");
        Assert.True(portalUpdate.IsSuccess);

        Assert.Equal("Colegio Piloto Renovado", institution.Name);
        Assert.Equal("contacto@colegio.edu.do", institution.ContactEmail);
        Assert.Equal("809-555-9999", institution.Phone);
        Assert.Equal("Av. Independencia 45", institution.Address);

        // Campos protegidos no modificados
        Assert.Equal("colegio-piloto", institution.Slug);
        Assert.Equal(InstitutionStatus.Active, institution.Status);
        Assert.Equal("María Pérez", institution.ContactName);
        Assert.Equal("MINERD-001", institution.CenterCode);
        Assert.Equal("https://cdn.knorooms.com/logo.png", institution.LogoUrl);
        Assert.Equal("America/Santo_Domingo", institution.TimeZoneId);
        Assert.Equal("Equipo Onboarding", institution.OnboardingOwner);
        Assert.True(institution.WelcomeMeetingCompleted);
        Assert.Equal("Notas privadas de plataforma", institution.OnboardingNotes);
    }

    [Fact]
    public void Institution_UpdateTenantSettings_ValidatesInputConstraints()
    {
        var institution = Institution.Create("colegio-val", "Colegio Validación").Value;

        Assert.Equal("Institution.InvalidName", institution.UpdateTenantSettings("AB", "", "", "").Error.Code);
        Assert.Equal("Institution.InvalidContactEmail", institution.UpdateTenantSettings("Colegio Válido", "correo-invalido", "", "").Error.Code);
        Assert.Equal("Institution.InvalidPhone", institution.UpdateTenantSettings("Colegio Válido", "", new string('1', 41), "").Error.Code);
        Assert.Equal("Institution.InvalidAddress", institution.UpdateTenantSettings("Colegio Válido", "", "", new string('d', 301)).Error.Code);

        var emptyContactAllowed = institution.UpdateTenantSettings("Colegio Válido", "", "", "");
        Assert.True(emptyContactAllowed.IsSuccess);
    }
}
