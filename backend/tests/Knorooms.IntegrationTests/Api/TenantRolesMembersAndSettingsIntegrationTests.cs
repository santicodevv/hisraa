using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Knorooms.Api.Contracts;
using Knorooms.IntegrationTests.Evaluation;
using Knorooms.IntegrationTests.Infrastructure;
using Knorooms.Modules.Common.Persistence;
using Knorooms.Modules.Modules.Authorization.Contracts;
using Knorooms.Modules.Modules.Identity.Domain;
using Knorooms.Modules.Modules.Tenants.Contracts;
using Knorooms.SharedKernel.Authorization;
using Knorooms.SharedKernel.Tenancy;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;

namespace Knorooms.IntegrationTests.Api;

[Collection(PostgresDatabaseCollection.Name)]
public sealed class TenantRolesMembersAndSettingsIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    [Fact]
    public async Task CustomRoles_Lifecycle_EnforcesSystemLocks_InUseChecks_AndCrossTenantIsolation()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var schoolA = await scenario.CreateSchoolAsync(client);
        var schoolB = await scenario.CreateSchoolAsync(client);

        // 1. Catalog includes module and institution.settings.manage
        using var catalogResponse = await EvaluationScenario.SendAsync(client, schoolA.Director, HttpMethod.Get, "/api/tenant/roles/permissions");
        Assert.Equal(HttpStatusCode.OK, catalogResponse.StatusCode);
        var catalog = await catalogResponse.Content.ReadFromJsonAsync<PermissionCatalogItemDto[]>(JsonOptions);
        Assert.NotNull(catalog);
        var settingsPerm = Assert.Single(catalog, p => p.Code == PermissionCatalog.InstitutionSettingsManage);
        Assert.Equal("Tenants", settingsPerm.Module);

        // 2. GET /api/tenant/roles includes description and memberCount
        var initialRoles = await ListRolesAsync(client, schoolA.Director);
        var adminRole = Assert.Single(initialRoles, r => r.Code == SystemRoleCatalog.InstitutionAdmin);
        Assert.False(string.IsNullOrWhiteSpace(adminRole.Description));
        Assert.Equal(1, adminRole.MemberCount);
        Assert.Contains(PermissionCatalog.InstitutionSettingsManage, adminRole.Permissions);

        // 3. Create custom role (201)
        var createRequest = new CreateRoleRequest(
            "Docente auxiliar",
            "Apoya en registro de asistencia",
            [PermissionCatalog.InstitutionContextRead, PermissionCatalog.InstitutionAttendanceRead]);
        using var createdResponse = await EvaluationScenario.SendAsync(client, schoolA.Director, HttpMethod.Post, "/api/tenant/roles", createRequest);
        Assert.Equal(HttpStatusCode.Created, createdResponse.StatusCode);
        var created = await createdResponse.Content.ReadFromJsonAsync<RoleDto>(JsonOptions);
        Assert.NotNull(created);
        Assert.StartsWith("custom-", created.Code, StringComparison.Ordinal);
        Assert.Equal(19, created.Code.Length);
        Assert.Equal("Docente auxiliar", created.Name);
        Assert.Equal("Apoya en registro de asistencia", created.Description);
        Assert.False(created.IsSystem);
        Assert.Equal(0, created.MemberCount);

        // Duplicate name (case-insensitive) -> 409 Role.DuplicateName
        using var duplicateResponse = await EvaluationScenario.SendAsync(client, schoolA.Director, HttpMethod.Post, "/api/tenant/roles",
            new CreateRoleRequest("DOCENTE AUXILIAR", "", [PermissionCatalog.InstitutionContextRead]));
        Assert.Equal(HttpStatusCode.Conflict, duplicateResponse.StatusCode);
        var duplicateProblem = await duplicateResponse.Content.ReadFromJsonAsync<ProblemDetails>(JsonOptions);
        Assert.Equal("Role.DuplicateName", duplicateProblem?.Title);

        // 4. Rename custom role (204)
        using var updateResponse = await EvaluationScenario.SendAsync(client, schoolA.Director, HttpMethod.Put, $"/api/tenant/roles/{created.Id}",
            new UpdateRoleRequest("Asistente de aula", "Descripción actualizada"));
        Assert.Equal(HttpStatusCode.NoContent, updateResponse.StatusCode);

        // Cannot rename system role -> 409 Role.SystemRoleLocked
        using var updateSystemResponse = await EvaluationScenario.SendAsync(client, schoolA.Director, HttpMethod.Put, $"/api/tenant/roles/{adminRole.Id}",
            new UpdateRoleRequest("Admin cambiado", "Intento"));
        Assert.Equal(HttpStatusCode.Conflict, updateSystemResponse.StatusCode);
        var systemLockProblem = await updateSystemResponse.Content.ReadFromJsonAsync<ProblemDetails>(JsonOptions);
        Assert.Equal("Role.SystemRoleLocked", systemLockProblem?.Title);

        // Cannot delete system role -> 409 Role.SystemRoleLocked
        using var deleteSystemResponse = await EvaluationScenario.SendAsync(client, schoolA.Director, HttpMethod.Delete, $"/api/tenant/roles/{adminRole.Id}");
        Assert.Equal(HttpStatusCode.Conflict, deleteSystemResponse.StatusCode);
        var deleteSystemProblem = await deleteSystemResponse.Content.ReadFromJsonAsync<ProblemDetails>(JsonOptions);
        Assert.Equal("Role.SystemRoleLocked", deleteSystemProblem?.Title);

        // Cross-tenant: schoolB cannot update or delete schoolA's custom role -> 404
        using var crossUpdate = await EvaluationScenario.SendAsync(client, schoolB.Director, HttpMethod.Put, $"/api/tenant/roles/{created.Id}",
            new UpdateRoleRequest("Hijack", "No permitido"));
        Assert.Equal(HttpStatusCode.NotFound, crossUpdate.StatusCode);

        using var crossDelete = await EvaluationScenario.SendAsync(client, schoolB.Director, HttpMethod.Delete, $"/api/tenant/roles/{created.Id}");
        Assert.Equal(HttpStatusCode.NotFound, crossDelete.StatusCode);

        // 5. Assign custom role to a second member -> DELETE blocked with 409 Role.InUse
        var slugA = schoolA.Director.Subject["director-".Length..];
        var secondMember = await CreateSchoolMemberAsync(scenario, client, schoolA, slugA, "staff1");
        using var assignCustomResponse = await EvaluationScenario.SendAsync(
            client, schoolA.Director, HttpMethod.Put, $"/api/tenant/members/{secondMember.MembershipId}/roles",
            new UpdateMemberRolesRequest([created.Id]));
        Assert.Equal(HttpStatusCode.NoContent, assignCustomResponse.StatusCode);

        using var deleteInUseResponse = await EvaluationScenario.SendAsync(client, schoolA.Director, HttpMethod.Delete, $"/api/tenant/roles/{created.Id}");
        Assert.Equal(HttpStatusCode.Conflict, deleteInUseResponse.StatusCode);
        var inUseProblem = await deleteInUseResponse.Content.ReadFromJsonAsync<ProblemDetails>(JsonOptions);
        Assert.Equal("Role.InUse", inUseProblem?.Title);
        Assert.Contains("1 personas", inUseProblem?.Detail ?? string.Empty, StringComparison.Ordinal);

        // Reassign second member to Teacher -> now 0 active members have custom role
        var teacherRole = Assert.Single(initialRoles, r => r.Code == SystemRoleCatalog.Teacher);
        using var reassignResponse = await EvaluationScenario.SendAsync(
            client, schoolA.Director, HttpMethod.Put, $"/api/tenant/members/{secondMember.MembershipId}/roles",
            new UpdateMemberRolesRequest([teacherRole.Id]));
        Assert.Equal(HttpStatusCode.NoContent, reassignResponse.StatusCode);

        // 6. Seed a pending staff invitation referencing the custom role -> 409 Role.InUseByInvitation
        var invitationId = await SeedStaffInvitationAsync(scenario.Services, schoolA.TenantId, created.Id, expired: false);
        using var deletePendingInvResponse = await EvaluationScenario.SendAsync(client, schoolA.Director, HttpMethod.Delete, $"/api/tenant/roles/{created.Id}");
        Assert.Equal(HttpStatusCode.Conflict, deletePendingInvResponse.StatusCode);
        var pendingInvProblem = await deletePendingInvResponse.Content.ReadFromJsonAsync<ProblemDetails>(JsonOptions);
        Assert.Equal("Role.InUseByInvitation", pendingInvProblem?.Title);

        // Revoke the pending invitation so it becomes historical -> now DELETE succeeds (204)
        await RevokeStaffInvitationAsync(scenario.Services, schoolA.TenantId, invitationId);
        using var deleteCustomResponse = await EvaluationScenario.SendAsync(client, schoolA.Director, HttpMethod.Delete, $"/api/tenant/roles/{created.Id}");
        Assert.Equal(HttpStatusCode.NoContent, deleteCustomResponse.StatusCode);

        var remainingRoles = await ListRolesAsync(client, schoolA.Director);
        Assert.DoesNotContain(remainingRoles, r => r.Id == created.Id);
    }

    [Fact]
    public async Task MemberRolesReplacement_EnforcesSafetyRules_AndCrossTenantIsolation()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var schoolA = await scenario.CreateSchoolAsync(client);
        var schoolB = await scenario.CreateSchoolAsync(client);

        var rolesA = await ListRolesAsync(client, schoolA.Director);
        var rolesB = await ListRolesAsync(client, schoolB.Director);
        var adminRoleA = Assert.Single(rolesA, r => r.Code == SystemRoleCatalog.InstitutionAdmin);
        var teacherRoleA = Assert.Single(rolesA, r => r.Code == SystemRoleCatalog.Teacher);
        var guardianRoleA = Assert.Single(rolesA, r => r.Code == SystemRoleCatalog.Guardian);
        var teacherRoleB = Assert.Single(rolesB, r => r.Code == SystemRoleCatalog.Teacher);

        var membersA = await ListMembersAsync(client, schoolA.Director);
        var directorMemberA = Assert.Single(membersA, m => m.Email == schoolA.Director.Email);
        Assert.Contains(adminRoleA.Id, directorMemberA.RoleIds);
        Assert.Contains(SystemRoleCatalog.InstitutionAdmin, directorMemberA.Roles);

        // 1. Director cannot remove own InstitutionAdmin -> 409 Membership.CannotRemoveOwnAdmin
        using var selfRemoveResponse = await EvaluationScenario.SendAsync(
            client, schoolA.Director, HttpMethod.Put, $"/api/tenant/members/{directorMemberA.MembershipId}/roles",
            new UpdateMemberRolesRequest([teacherRoleA.Id]));
        Assert.Equal(HttpStatusCode.Conflict, selfRemoveResponse.StatusCode);
        var selfRemoveProblem = await selfRemoveResponse.Content.ReadFromJsonAsync<ProblemDetails>(JsonOptions);
        Assert.Equal("Membership.CannotRemoveOwnAdmin", selfRemoveProblem?.Title);

        // 2. Guardian role is not assignable -> 409
        var slugA = schoolA.Director.Subject["director-".Length..];
        var manager = await CreateSchoolMemberAsync(scenario, client, schoolA, slugA, "manager");
        using var guardianAssignResponse = await EvaluationScenario.SendAsync(
            client, schoolA.Director, HttpMethod.Put, $"/api/tenant/members/{manager.MembershipId}/roles",
            new UpdateMemberRolesRequest([guardianRoleA.Id]));
        Assert.Equal(HttpStatusCode.Conflict, guardianAssignResponse.StatusCode);
        var guardianProblem = await guardianAssignResponse.Content.ReadFromJsonAsync<ProblemDetails>(JsonOptions);
        Assert.Equal("Membership.GuardianRoleNotAssignable", guardianProblem?.Title);

        // 3. Create a custom "PeopleManager" role with institution.members.manage + context.read + members.read
        //    Assign it to 'manager' (removing InstitutionAdmin from manager while Director still holds it)
        using var createManagerRoleResponse = await EvaluationScenario.SendAsync(
            client, schoolA.Director, HttpMethod.Post, "/api/tenant/roles",
            new CreateRoleRequest(
                "Gestor de personal",
                "Puede gestionar miembros sin ser admin",
                [PermissionCatalog.InstitutionContextRead, PermissionCatalog.InstitutionMembersRead, PermissionCatalog.InstitutionMembersManage]));
        Assert.Equal(HttpStatusCode.Created, createManagerRoleResponse.StatusCode);
        var managerRole = (await createManagerRoleResponse.Content.ReadFromJsonAsync<RoleDto>(JsonOptions))!;

        using var assignManagerRole = await EvaluationScenario.SendAsync(
            client, schoolA.Director, HttpMethod.Put, $"/api/tenant/members/{manager.MembershipId}/roles",
            new UpdateMemberRolesRequest([managerRole.Id]));
        Assert.Equal(HttpStatusCode.NoContent, assignManagerRole.StatusCode);

        // 4. Non-admin manager cannot assign a role containing permissions they lack (Teacher has grading.record) -> 403
        var thirdMember = await CreateSchoolMemberAsync(scenario, client, schoolA, slugA, "staff2");
        using var demoteThird = await EvaluationScenario.SendAsync(
            client, schoolA.Director, HttpMethod.Put, $"/api/tenant/members/{thirdMember.MembershipId}/roles",
            new UpdateMemberRolesRequest([teacherRoleA.Id]));
        Assert.Equal(HttpStatusCode.NoContent, demoteThird.StatusCode);

        using var escalationResponse = await EvaluationScenario.SendAsync(
            client, manager.Actor, HttpMethod.Put, $"/api/tenant/members/{thirdMember.MembershipId}/roles",
            new UpdateMemberRolesRequest([teacherRoleA.Id]));
        Assert.Equal(HttpStatusCode.Forbidden, escalationResponse.StatusCode);
        var escalationProblem = await escalationResponse.Content.ReadFromJsonAsync<ProblemDetails>(JsonOptions);
        Assert.Equal("Membership.PermissionEscalationDenied", escalationProblem?.Title);

        // 5. Manager (non-admin) tries to remove InstitutionAdmin from the ONLY remaining active admin (Director) -> 409 Membership.LastAdmin
        using var lastAdminResponse = await EvaluationScenario.SendAsync(
            client, manager.Actor, HttpMethod.Put, $"/api/tenant/members/{directorMemberA.MembershipId}/roles",
            new UpdateMemberRolesRequest([managerRole.Id]));
        Assert.Equal(HttpStatusCode.Conflict, lastAdminResponse.StatusCode);
        var lastAdminProblem = await lastAdminResponse.Content.ReadFromJsonAsync<ProblemDetails>(JsonOptions);
        Assert.Equal("Membership.LastAdmin", lastAdminProblem?.Title);

        // 6. Cross-tenant isolation:
        //    - schoolB cannot modify schoolA member -> 404
        using var crossMemberResponse = await EvaluationScenario.SendAsync(
            client, schoolB.Director, HttpMethod.Put, $"/api/tenant/members/{thirdMember.MembershipId}/roles",
            new UpdateMemberRolesRequest([teacherRoleB.Id]));
        Assert.Equal(HttpStatusCode.NotFound, crossMemberResponse.StatusCode);

        //    - schoolA cannot assign schoolB roleId to schoolA member -> 404
        using var crossRoleResponse = await EvaluationScenario.SendAsync(
            client, schoolA.Director, HttpMethod.Put, $"/api/tenant/members/{thirdMember.MembershipId}/roles",
            new UpdateMemberRolesRequest([teacherRoleB.Id]));
        Assert.Equal(HttpStatusCode.NotFound, crossRoleResponse.StatusCode);
    }

    [Fact]
    public async Task SettingsProfile_GetPut_ConcurrencyConflict_AndPermissionEnforcement()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);

        // 1. GET /api/tenant/settings/profile
        using var getResponse = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, "/api/tenant/settings/profile");
        Assert.Equal(HttpStatusCode.OK, getResponse.StatusCode);
        var profile = await getResponse.Content.ReadFromJsonAsync<TenantSettingsProfileDto>(JsonOptions);
        Assert.NotNull(profile);
        Assert.Equal("Colegio de pruebas", profile.Name);
        Assert.False(string.IsNullOrWhiteSpace(profile.Slug));

        // 2. PUT /api/tenant/settings/profile with current version -> 200 and incremented version
        using var putResponse = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put, "/api/tenant/settings/profile",
            new UpdateTenantSettingsProfileCommand(
                "Colegio Actualizado RD",
                "contacto@colegio.edu.do",
                "809-555-1234",
                "Av. Winston Churchill 101",
                profile.Version));
        Assert.Equal(HttpStatusCode.OK, putResponse.StatusCode);
        var updated = await putResponse.Content.ReadFromJsonAsync<TenantSettingsProfileDto>(JsonOptions);
        Assert.NotNull(updated);
        Assert.Equal("Colegio Actualizado RD", updated.Name);
        Assert.Equal(profile.Slug, updated.Slug);
        Assert.Equal("contacto@colegio.edu.do", updated.ContactEmail);
        Assert.Equal("809-555-1234", updated.Phone);
        Assert.Equal("Av. Winston Churchill 101", updated.Address);
        Assert.NotEqual(profile.Version, updated.Version);

        // 3. Stale version -> 409 Institution.Modified
        using var conflictResponse = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put, "/api/tenant/settings/profile",
            new UpdateTenantSettingsProfileCommand(
                "Otro Nombre",
                "otro@colegio.edu.do",
                "809-555-0000",
                "Otra dirección",
                profile.Version));
        Assert.Equal(HttpStatusCode.Conflict, conflictResponse.StatusCode);
        var conflictProblem = await conflictResponse.Content.ReadFromJsonAsync<ProblemDetails>(JsonOptions);
        Assert.Equal("Institution.Modified", conflictProblem?.Title);

        // 4. Teacher without institution.settings.manage: GET succeeds (200), PUT returns 403 Forbidden
        var slug = school.Director.Subject["director-".Length..];
        var teacher = await CreateSchoolMemberAsync(scenario, client, school, slug, "teacher-settings");
        var roles = await ListRolesAsync(client, school.Director);
        var teacherRole = Assert.Single(roles, r => r.Code == SystemRoleCatalog.Teacher);
        using var assignTeacher = await EvaluationScenario.SendAsync(
            client, school.Director, HttpMethod.Put, $"/api/tenant/members/{teacher.MembershipId}/roles",
            new UpdateMemberRolesRequest([teacherRole.Id]));
        Assert.Equal(HttpStatusCode.NoContent, assignTeacher.StatusCode);

        using var teacherGet = await EvaluationScenario.SendAsync(client, teacher.Actor, HttpMethod.Get, "/api/tenant/settings/profile");
        Assert.Equal(HttpStatusCode.OK, teacherGet.StatusCode);

        using var teacherPut = await EvaluationScenario.SendAsync(client, teacher.Actor, HttpMethod.Put, "/api/tenant/settings/profile",
            new UpdateTenantSettingsProfileCommand("No autorizado", "", "", "", updated.Version));
        Assert.Equal(HttpStatusCode.Forbidden, teacherPut.StatusCode);
    }

    private static async Task<RoleDto[]> ListRolesAsync(HttpClient client, EvaluationScenario.Actor actor)
    {
        using var response = await EvaluationScenario.SendAsync(client, actor, HttpMethod.Get, "/api/tenant/roles");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return Assert.IsType<RoleDto[]>(await response.Content.ReadFromJsonAsync<RoleDto[]>(JsonOptions));
    }

    private static async Task<MemberDto[]> ListMembersAsync(HttpClient client, EvaluationScenario.Actor actor)
    {
        using var response = await EvaluationScenario.SendAsync(client, actor, HttpMethod.Get, "/api/tenant/members");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return Assert.IsType<MemberDto[]>(await response.Content.ReadFromJsonAsync<MemberDto[]>(JsonOptions));
    }

    private static async Task<(EvaluationScenario.Actor Actor, Guid MembershipId)> CreateSchoolMemberAsync(
        EvaluationScenario scenario,
        HttpClient client,
        EvaluationScenario.School school,
        string slug,
        string prefix)
    {
        var actor = new EvaluationScenario.Actor($"{prefix}-{slug}", $"{prefix}@{slug}.edu.do", $"{slug}.localhost:3000");
        using var me = await EvaluationScenario.SendAsync(client, actor with { Host = "localhost:3000" }, HttpMethod.Get, "/api/me");
        Assert.Equal(HttpStatusCode.OK, me.StatusCode);

        var platformAdmin = new EvaluationScenario.Actor($"admin-{slug}", $"admin@{slug}.edu.do", "admin.localhost:3000", "PlatformAdmin");
        using var membership = await EvaluationScenario.SendAsync(
            client, platformAdmin, HttpMethod.Post,
            $"/api/platform/institutions/{school.TenantId}/administrators",
            new AssignInstitutionAdministratorRequest(actor.Email));
        Assert.Equal(HttpStatusCode.Created, membership.StatusCode);

        var members = await ListMembersAsync(client, school.Director);
        var created = Assert.Single(members, m => m.Email == actor.Email);
        return (actor, created.MembershipId);
    }

    private static async Task<Guid> SeedStaffInvitationAsync(IServiceProvider services, Guid tenantId, Guid roleId, bool expired)
    {
        await using var scope = services.CreateAsyncScope();
        var accessor = scope.ServiceProvider.GetRequiredService<ITenantContextAccessor>();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        using var tenantScope = accessor.BeginScope(new ExecutionScopeContext(
            TenantHostKind.Institution,
            TenantId: tenantId,
            TenantSlug: "test",
            TenantName: "Test",
            IsTenantSuspended: false,
            UserId: null,
            ExecutionMode: DatabaseExecutionMode.Tenant));

        var now = expired ? DateTimeOffset.UtcNow.AddDays(-5) : DateTimeOffset.UtcNow;
        var invitation = InstitutionStaffInvitation.Create(
            tenantId,
            $"invited-{Guid.NewGuid():N}@colegio.edu.do",
            new string('a', 64),
            [roleId],
            nowUtc: now).Value;

        db.InstitutionStaffInvitations.Add(invitation);
        await db.SaveChangesAsync();
        return invitation.Id;
    }

    private static async Task RevokeStaffInvitationAsync(IServiceProvider services, Guid tenantId, Guid invitationId)
    {
        await using var scope = services.CreateAsyncScope();
        var accessor = scope.ServiceProvider.GetRequiredService<ITenantContextAccessor>();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        using var tenantScope = accessor.BeginScope(new ExecutionScopeContext(
            TenantHostKind.Institution,
            TenantId: tenantId,
            TenantSlug: "test",
            TenantName: "Test",
            IsTenantSuspended: false,
            UserId: null,
            ExecutionMode: DatabaseExecutionMode.Tenant));

        var invitation = await db.InstitutionStaffInvitations.FindAsync(invitationId);
        Assert.NotNull(invitation);
        invitation.Revoke();
        await db.SaveChangesAsync();
    }

    private sealed record PermissionCatalogItemDto(string Code, string Name, string Description, string Module);
}
