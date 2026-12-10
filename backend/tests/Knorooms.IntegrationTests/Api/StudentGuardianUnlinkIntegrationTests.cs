using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Knorooms.Api.Contracts;
using Knorooms.IntegrationTests.Evaluation;
using Knorooms.IntegrationTests.Infrastructure;
using Knorooms.Modules.Common.Persistence;
using Knorooms.Modules.Modules.Authorization.Domain;
using Knorooms.Modules.Modules.Identity.Domain;
using Knorooms.Modules.Modules.Students.Contracts;
using Knorooms.SharedKernel.Authorization;
using Knorooms.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Knorooms.IntegrationTests.Api;

[Collection(PostgresDatabaseCollection.Name)]
public sealed class StudentGuardianUnlinkIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    [Fact]
    public async Task Unlink_RemovesOnlySelectedRelationship_PreservesAccountAndOtherLinks_AndAuditsOnce()
    {
        await using var scenario = new EvaluationScenario(fixture);
        await using var factory = new TestApiFactory(fixture.AppRoleConnectionString);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var guardianActor = await CreateMemberAsync(factory, school, SystemRoleCatalog.Guardian);
        var first = await CreateStudentAsync(client, school.Director);
        var second = await CreateStudentAsync(client, school.Director);
        var guardian = await CreateGuardianAsync(client, school.Director, guardianActor.Email);
        Assert.NotNull(guardian.UserAccountId);
        var removed = await LinkAsync(client, school.Director, first.Id, guardian.Id);
        var retained = await LinkAsync(client, school.Director, second.Id, guardian.Id);
        var path = UnlinkPath(first.Id, guardian.Id);

        using (var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Delete, path))
        {
            Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        }
        using (var repeated = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Delete, path))
        {
            await AssertNotFoundAsync(repeated);
        }

        var overview = await OverviewAsync(client, school.Director);
        Assert.Empty(Assert.Single(overview.Students, student => student.Id == first.Id).Guardians);
        var otherLink = Assert.Single(Assert.Single(overview.Students, student => student.Id == second.Id).Guardians);
        Assert.Equal(retained.LinkId, otherLink.LinkId);
        Assert.True(otherLink.HasAcademicAccess);
        Assert.True(otherLink.HasFinancialResponsibility);
        Assert.True(otherLink.HasPickupAuthorization);
        var preservedGuardian = Assert.Single(overview.Guardians, item => item.Id == guardian.Id);
        Assert.Equal(guardian.UserAccountId, preservedGuardian.UserAccountId);
        Assert.Equal(1, preservedGuardian.LinkedStudentsCount);

        await using var scope = factory.Services.CreateAsyncScope();
        var accessor = scope.ServiceProvider.GetRequiredService<ITenantContextAccessor>();
        using var tenant = accessor.BeginScope(TenantScope(school.TenantId));
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        Assert.False(await db.StudentGuardianLinks.AnyAsync(link => link.Id == removed.LinkId));
        Assert.True(await db.Users.AnyAsync(user => user.Id == guardian.UserAccountId));
        Assert.True(await db.TenantMemberships.AnyAsync(member => member.UserId == guardian.UserAccountId));
        var audit = Assert.Single(await db.AuditLogs.Where(entry => entry.Action == "student.guardian_unlinked").ToListAsync());
        Assert.Equal(removed.LinkId.ToString(), audit.ResourceId);
        Assert.Equal(school.TenantId, audit.TenantId);
        Assert.NotNull(audit.ActorUserId);
        Assert.NotNull(guardian.Email);
        Assert.DoesNotContain(guardian.Email, audit.Summary);
        using var metadata = JsonDocument.Parse(audit.MetadataJson);
        Assert.Equal(first.Id.ToString(), metadata.RootElement.GetProperty("studentId").GetString());
        Assert.Equal(guardian.Id.ToString(), metadata.RootElement.GetProperty("guardianId").GetString());

        var relinked = await LinkAsync(client, school.Director, first.Id, guardian.Id);
        Assert.NotEqual(removed.LinkId, relinked.LinkId);
        var restored = await OverviewAsync(client, school.Director);
        Assert.Equal(relinked.LinkId, Assert.Single(Assert.Single(restored.Students, item => item.Id == first.Id).Guardians).LinkId);
        Assert.Equal(retained.LinkId, Assert.Single(Assert.Single(restored.Students, item => item.Id == second.Id).Guardians).LinkId);
        Assert.Equal(2, Assert.Single(restored.Guardians, item => item.Id == guardian.Id).LinkedStudentsCount);
    }

    [Fact]
    [Trait("Category", "MultiTenancy")]
    public async Task Unlink_RejectsForeignAndMixedIds_AndMembersWithoutManagePermission()
    {
        await using var scenario = new EvaluationScenario(fixture);
        await using var factory = new TestApiFactory(fixture.AppRoleConnectionString);
        using var client = scenario.CreateClient();
        var schoolA = await scenario.CreateSchoolAsync(client);
        var schoolB = await scenario.CreateSchoolAsync(client);
        var studentA = await CreateStudentAsync(client, schoolA.Director);
        var studentB = await CreateStudentAsync(client, schoolB.Director);
        var guardianA = await CreateGuardianAsync(client, schoolA.Director);
        var guardianB = await CreateGuardianAsync(client, schoolB.Director);
        var linkA = await LinkAsync(client, schoolA.Director, studentA.Id, guardianA.Id);
        var linkB = await LinkAsync(client, schoolB.Director, studentB.Id, guardianB.Id);

        foreach (var path in new[]
        {
            UnlinkPath(studentB.Id, guardianB.Id),
            UnlinkPath(studentA.Id, guardianB.Id),
            UnlinkPath(studentB.Id, guardianA.Id),
            UnlinkPath(studentA.Id, Guid.NewGuid()),
            UnlinkPath(Guid.NewGuid(), guardianA.Id)
        })
        {
            using var response = await EvaluationScenario.SendAsync(client, schoolA.Director, HttpMethod.Delete, path);
            await AssertNotFoundAsync(response);
        }

        foreach (var role in new[] { SystemRoleCatalog.Teacher, SystemRoleCatalog.Guardian })
        {
            var member = await CreateMemberAsync(factory, schoolA, role);
            using var response = await EvaluationScenario.SendAsync(client, member, HttpMethod.Delete, UnlinkPath(studentA.Id, guardianA.Id));
            Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        }
        using (var unauthenticated = await client.DeleteAsync(UnlinkPath(studentA.Id, guardianA.Id)))
        {
            Assert.Equal(HttpStatusCode.Unauthorized, unauthenticated.StatusCode);
        }

        var overviewA = await OverviewAsync(client, schoolA.Director);
        var overviewB = await OverviewAsync(client, schoolB.Director);
        Assert.Equal(linkA.LinkId, Assert.Single(Assert.Single(overviewA.Students, item => item.Id == studentA.Id).Guardians).LinkId);
        Assert.Equal(linkB.LinkId, Assert.Single(Assert.Single(overviewB.Students, item => item.Id == studentB.Id).Guardians).LinkId);
        Assert.DoesNotContain(overviewA.Guardians, item => item.Id == guardianB.Id);
        Assert.DoesNotContain(overviewB.Guardians, item => item.Id == guardianA.Id);

        // RLS impide borrar el vínculo ajeno incluso omitiendo los filtros de EF.
        await using var scope = factory.Services.CreateAsyncScope();
        var accessor = scope.ServiceProvider.GetRequiredService<ITenantContextAccessor>();
        using var tenant = accessor.BeginScope(TenantScope(schoolA.TenantId));
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        Assert.Equal(0, await db.StudentGuardianLinks.IgnoreQueryFilters()
            .Where(link => link.Id == linkB.LinkId).ExecuteDeleteAsync());
        Assert.Equal(new[] { linkA.LinkId }, await db.StudentGuardianLinks.IgnoreQueryFilters()
            .Where(link => link.Id == linkA.LinkId || link.Id == linkB.LinkId).Select(link => link.Id).ToArrayAsync());
    }

    private static string UnlinkPath(Guid studentId, Guid guardianId) => $"/api/tenant/students/{studentId}/guardians/{guardianId}";

    private static Task<StudentDto> CreateStudentAsync(HttpClient client, EvaluationScenario.Actor actor) =>
        EvaluationScenario.PostAsync<StudentDto>(client, actor, "/api/tenant/students",
            new CreateStudentRequest($"EST-{Guid.NewGuid():N}"[..16], "Estudiante", "Prueba", new DateOnly(2015, 5, 10)));

    private static Task<GuardianDto> CreateGuardianAsync(HttpClient client, EvaluationScenario.Actor actor, string? email = null) =>
        EvaluationScenario.PostAsync<GuardianDto>(client, actor, "/api/tenant/students/guardians",
            new CreateGuardianRequest("Responsable de prueba", email ?? $"responsable-{Guid.NewGuid():N}@example.test", null));

    private static Task<StudentGuardianSummaryDto> LinkAsync(HttpClient client, EvaluationScenario.Actor actor, Guid studentId, Guid guardianId) =>
        EvaluationScenario.PostAsync<StudentGuardianSummaryDto>(client, actor, $"/api/tenant/students/{studentId}/guardians",
            new LinkStudentGuardianRequest(guardianId, "Tutor", true, true, true));

    private static async Task<StudentDirectoryOverviewDto> OverviewAsync(HttpClient client, EvaluationScenario.Actor actor)
    {
        using var response = await EvaluationScenario.SendAsync(client, actor, HttpMethod.Get, "/api/tenant/students/overview");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return Assert.IsType<StudentDirectoryOverviewDto>(await response.Content.ReadFromJsonAsync<StudentDirectoryOverviewDto>());
    }

    private static async Task AssertNotFoundAsync(HttpResponseMessage response)
    {
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal("StudentGuardian.NotFound", json.RootElement.GetProperty("title").GetString());
    }

    private static ExecutionScopeContext TenantScope(Guid tenantId) => ExecutionScopeContext.Anonymous with
    {
        HostKind = TenantHostKind.Institution,
        TenantId = tenantId,
        ExecutionMode = DatabaseExecutionMode.Tenant
    };

    private static async Task<EvaluationScenario.Actor> CreateMemberAsync(TestApiFactory factory, EvaluationScenario.School school, string roleCode)
    {
        var subject = $"member-{Guid.NewGuid():N}";
        var email = $"{subject}@example.test";
        await using var scope = factory.Services.CreateAsyncScope();
        var accessor = scope.ServiceProvider.GetRequiredService<ITenantContextAccessor>();
        using var tenant = accessor.BeginScope(TenantScope(school.TenantId));
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var role = await db.InstitutionRoles.SingleAsync(item => item.Code == roleCode);
        var user = UserAccount.Create(subject, TestOidcAuthHandler.Issuer, email, "Miembro de prueba").Value;
        db.Users.Add(user);
        db.TenantMemberships.Add(TenantMembership.Create(school.TenantId, user.Id, [role]).Value);
        await db.SaveChangesAsync();
        return new EvaluationScenario.Actor(subject, email, school.Director.Host);
    }
}
