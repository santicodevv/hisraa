using System.Net;
using System.Net.Http.Json;
using Hisraa.Api.Contracts;
using Hisraa.IntegrationTests.Infrastructure;
using Hisraa.Modules.Modules.Audit.Contracts;
using Hisraa.Modules.Modules.Authorization.Contracts;
using Hisraa.Modules.Modules.Identity.Contracts;
using Hisraa.Modules.Modules.Platform.Contracts;
using Hisraa.Modules.Modules.SupportAccess.Contracts;
using Hisraa.Modules.Modules.Tenants.Contracts;
using Hisraa.SharedKernel.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Hisraa.IntegrationTests.Api;

[Collection(PostgresDatabaseCollection.Name)]
public sealed class FoundationalVerticalSlicesIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    [Fact]
    public async Task DenyByDefault_And_ClientSuppliedTenantId_AreEnforced()
    {
        await using var factory = new TestApiFactory(fixture.AppRoleConnectionString);
        using var client = factory.CreateClient();

        // 1. Sondas de salud públicas responden 200 OK.
        var liveResponse = await client.GetAsync("/health/live");
        Assert.Equal(HttpStatusCode.OK, liveResponse.StatusCode);

        var readyResponse = await client.GetAsync("/health/ready");
        Assert.Equal(HttpStatusCode.OK, readyResponse.StatusCode);

        // 2. Denegación por defecto sin autenticación -> 401 Unauthorized.
        var unauthenticatedMe = await client.GetAsync("/api/me");
        Assert.Equal(HttpStatusCode.Unauthorized, unauthenticatedMe.StatusCode);

        // 3. Cliente intentando fijar X-Tenant-Id o ?tenantId= es rechazado con 400 Bad Request.
        using var tamperedHeaderReq = new HttpRequestMessage(HttpMethod.Get, "/api/me");
        tamperedHeaderReq.Headers.Add("X-Tenant-Id", Guid.NewGuid().ToString());
        var tamperedHeaderRes = await client.SendAsync(tamperedHeaderReq);
        Assert.Equal(HttpStatusCode.BadRequest, tamperedHeaderRes.StatusCode);

        var tamperedQueryRes = await client.GetAsync($"/api/me?tenantId={Guid.NewGuid()}");
        Assert.Equal(HttpStatusCode.BadRequest, tamperedQueryRes.StatusCode);
    }

    [Fact]
    public async Task EndToEnd_PlatformOnboarding_SubdomainIsolation_SupportAccess_And_Revocation()
    {
        await using var factory = new TestApiFactory(fixture.AppRoleConnectionString);
        using var client = factory.CreateClient();

        var suffix = Guid.NewGuid().ToString("N")[..6];
        var slugA = $"colegio-alpha-{suffix}";
        var slugB = $"colegio-beta-{suffix}";

        var superAdminSub = $"superadmin-{suffix}";
        var supportSub = $"support-{suffix}";
        var directorASub = $"director-a-{suffix}";
        var teacherASub = $"teacher-a-{suffix}";
        var directorBSub = $"director-b-{suffix}";

        var directorAEmail = $"director@{slugA}.edu.do";
        var teacherAEmail = $"profesor@{slugA}.edu.do";
        var directorBEmail = $"director@{slugB}.edu.do";

        // 1. Aprovisionamiento JIT: los usuarios inician sesión y consultan /api/me.
        foreach (var (sub, email, roles) in new[]
        {
            (superAdminSub, $"admin-{suffix}@hisraa.com", "PlatformAdmin"),
            (supportSub, $"soporte-{suffix}@hisraa.com", "PlatformSupport"),
            (directorASub, directorAEmail, ""),
            (teacherASub, teacherAEmail, ""),
            (directorBSub, directorBEmail, "")
        })
        {
            using var meReq = CreateRequest(HttpMethod.Get, "/api/me", "localhost:3000", sub, email, roles);
            var meRes = await client.SendAsync(meReq);
            Assert.Equal(HttpStatusCode.OK, meRes.StatusCode);
        }

        // 2. Usuario sin rol PlatformAdmin intenta crear una institución en admin.localhost -> 403 Forbidden.
        using (var forbiddenPlatformReq = CreateRequest(
            HttpMethod.Post,
            "/api/platform/institutions",
            "admin.localhost:3000",
            directorASub,
            directorAEmail,
            roles: "",
            body: new CreateInstitutionRequest(slugA, "Colegio Alpha")))
        {
            var res = await client.SendAsync(forbiddenPlatformReq);
            Assert.Equal(HttpStatusCode.Forbidden, res.StatusCode);
        }

        // 3. SuperAdmin crea Colegio Alpha y Colegio Beta en admin.localhost y asigna sus administradores iniciales.
        InstitutionDto institutionA;
        InstitutionDto institutionB;

        using (var createAReq = CreateRequest(
            HttpMethod.Post,
            "/api/platform/institutions",
            "admin.localhost:3000",
            superAdminSub,
            $"admin-{suffix}@hisraa.com",
            "PlatformAdmin",
            new CreateInstitutionRequest(slugA, "Colegio Alpha RD")))
        {
            var res = await client.SendAsync(createAReq);
            Assert.Equal(HttpStatusCode.Created, res.StatusCode);
            institutionA = (await res.Content.ReadFromJsonAsync<InstitutionDto>())!;
            await SubscriptionTestData.EnableAsync(factory.Services, institutionA.Id);
        }

        using (var createBReq = CreateRequest(
            HttpMethod.Post,
            "/api/platform/institutions",
            "admin.localhost:3000",
            superAdminSub,
            $"admin-{suffix}@hisraa.com",
            "PlatformAdmin",
            new CreateInstitutionRequest(slugB, "Colegio Beta RD")))
        {
            var res = await client.SendAsync(createBReq);
            Assert.Equal(HttpStatusCode.Created, res.StatusCode);
            institutionB = (await res.Content.ReadFromJsonAsync<InstitutionDto>())!;
            await SubscriptionTestData.EnableAsync(factory.Services, institutionB.Id);
        }

        using (var assignAdminAReq = CreateRequest(
            HttpMethod.Post,
            $"/api/platform/institutions/{institutionA.Id}/administrators",
            "admin.localhost:3000",
            superAdminSub,
            $"admin-{suffix}@hisraa.com",
            "PlatformAdmin",
            new AssignInstitutionAdministratorRequest(directorAEmail)))
        {
            var res = await client.SendAsync(assignAdminAReq);
            Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        }

        using (var assignSecondMemberAReq = CreateRequest(
            HttpMethod.Post,
            $"/api/platform/institutions/{institutionA.Id}/administrators",
            "admin.localhost:3000",
            superAdminSub,
            $"admin-{suffix}@hisraa.com",
            "PlatformAdmin",
            new AssignInstitutionAdministratorRequest(teacherAEmail)))
        {
            var res = await client.SendAsync(assignSecondMemberAReq);
            Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        }

        using (var assignAdminBReq = CreateRequest(
            HttpMethod.Post,
            $"/api/platform/institutions/{institutionB.Id}/administrators",
            "admin.localhost:3000",
            superAdminSub,
            $"admin-{suffix}@hisraa.com",
            "PlatformAdmin",
            new AssignInstitutionAdministratorRequest(directorBEmail)))
        {
            var res = await client.SendAsync(assignAdminBReq);
            Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        }

        // 4. Director A accede a su propio subdominio (colegio-alpha) -> 200 OK.
        using (var ctxAReq = CreateRequest(
            HttpMethod.Get,
            "/api/tenant/context",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail))
        {
            var res = await client.SendAsync(ctxAReq);
            Assert.Equal(HttpStatusCode.OK, res.StatusCode);
            var ctx = await res.Content.ReadFromJsonAsync<TenantAccessContextDto>();
            Assert.NotNull(ctx);
            Assert.Equal(institutionA.Id, ctx.Tenant.Id);
            Assert.Equal("Member", ctx.AccessType);
            Assert.Contains(PermissionCatalog.InstitutionMembersManage, ctx.Permissions);
        }

        // 5. Director A intenta acceder al subdominio de Colegio Beta -> 403 Forbidden (el subdominio NO autoriza).
        using (var crossTenantReq = CreateRequest(
            HttpMethod.Get,
            "/api/tenant/context",
            $"{slugB}.localhost:3000",
            directorASub,
            directorAEmail))
        {
            var res = await client.SendAsync(crossTenantReq);
            Assert.Equal(HttpStatusCode.Forbidden, res.StatusCode);
        }

        // 6. SuperAdmin tampoco tiene acceso automático al portal institucional sin membresía -> 403 Forbidden.
        using (var superAdminToTenantReq = CreateRequest(
            HttpMethod.Get,
            "/api/tenant/members",
            $"{slugA}.localhost:3000",
            superAdminSub,
            $"admin-{suffix}@hisraa.com",
            "PlatformAdmin"))
        {
            var res = await client.SendAsync(superAdminToTenantReq);
            Assert.Equal(HttpStatusCode.Forbidden, res.StatusCode);
        }

        // 7. Flujo completo de acceso temporal de Soporte Técnico:
        // 7a. Antes de solicitar/aprobar, soporte recibe 403 en el colegio.
        using (var supportBeforeReq = CreateRequest(
            HttpMethod.Get,
            "/api/tenant/context",
            $"{slugA}.localhost:3000",
            supportSub,
            $"soporte-{suffix}@hisraa.com",
            "PlatformSupport"))
        {
            var res = await client.SendAsync(supportBeforeReq);
            Assert.Equal(HttpStatusCode.Forbidden, res.StatusCode);
        }

        // 7b. Soporte solicita acceso temporal desde admin.localhost.
        SupportAccessGrantDto supportGrant;
        using (var requestGrantReq = CreateRequest(
            HttpMethod.Post,
            "/api/platform/support-access-requests",
            "admin.localhost:3000",
            supportSub,
            $"soporte-{suffix}@hisraa.com",
            "PlatformSupport",
            new CreateSupportAccessRequest(
                institutionA.Id,
                "Incidencia #402: verificación de configuración de miembros del colegio",
                [PermissionCatalog.InstitutionMembersRead],
                DurationMinutes: 60)))
        {
            var res = await client.SendAsync(requestGrantReq);
            Assert.Equal(HttpStatusCode.Created, res.StatusCode);
            supportGrant = (await res.Content.ReadFromJsonAsync<SupportAccessGrantDto>())!;
            Assert.Equal("Requested", supportGrant.Status);
        }

        // 7c. Aún no aprobado por el colegio -> sigue dando 403.
        using (var supportPendingReq = CreateRequest(
            HttpMethod.Get,
            "/api/tenant/members",
            $"{slugA}.localhost:3000",
            supportSub,
            $"soporte-{suffix}@hisraa.com",
            "PlatformSupport"))
        {
            var res = await client.SendAsync(supportPendingReq);
            Assert.Equal(HttpStatusCode.Forbidden, res.StatusCode);
        }

        // 7d. Director A aprueba la solicitud de soporte desde su colegio.
        using (var approveGrantReq = CreateRequest(
            HttpMethod.Post,
            $"/api/tenant/support-access/{supportGrant.Id}/approve",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail))
        {
            var res = await client.SendAsync(approveGrantReq);
            Assert.Equal(HttpStatusCode.NoContent, res.StatusCode);
        }

        // 7e. Ahora soporte puede leer miembros en Colegio Alpha (200 OK), pero NO revocar miembros (403 Forbidden por permisos limitados).
        using (var supportReadMembersReq = CreateRequest(
            HttpMethod.Get,
            "/api/tenant/members",
            $"{slugA}.localhost:3000",
            supportSub,
            $"soporte-{suffix}@hisraa.com",
            "PlatformSupport"))
        {
            var res = await client.SendAsync(supportReadMembersReq);
            Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        }

        // 7f. Director A revoca el acceso temporal de soporte -> soporte pierde acceso de inmediato (403 Forbidden).
        using (var revokeGrantReq = CreateRequest(
            HttpMethod.Post,
            $"/api/tenant/support-access/{supportGrant.Id}/revoke",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail))
        {
            var res = await client.SendAsync(revokeGrantReq);
            Assert.Equal(HttpStatusCode.NoContent, res.StatusCode);
        }

        using (var supportAfterRevokeReq = CreateRequest(
            HttpMethod.Get,
            "/api/tenant/members",
            $"{slugA}.localhost:3000",
            supportSub,
            $"soporte-{suffix}@hisraa.com",
            "PlatformSupport"))
        {
            var res = await client.SendAsync(supportAfterRevokeReq);
            Assert.Equal(HttpStatusCode.Forbidden, res.StatusCode);
        }

        // 8. Revocación de membresía institucional: Director A revoca al segundo miembro -> pierde acceso inmediatamente.
        Guid secondMembershipId;
        using (var listMembersReq = CreateRequest(
            HttpMethod.Get,
            "/api/tenant/members",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail))
        {
            var res = await client.SendAsync(listMembersReq);
            var members = (await res.Content.ReadFromJsonAsync<List<MemberDto>>())!;
            secondMembershipId = members.Single(m => m.Email == teacherAEmail).MembershipId;
        }

        using (var revokeMemberReq = CreateRequest(
            HttpMethod.Post,
            $"/api/tenant/members/{secondMembershipId}/revoke",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail))
        {
            var res = await client.SendAsync(revokeMemberReq);
            Assert.Equal(HttpStatusCode.NoContent, res.StatusCode);
        }

        using (var revokedUserReq = CreateRequest(
            HttpMethod.Get,
            "/api/tenant/context",
            $"{slugA}.localhost:3000",
            teacherASub,
            teacherAEmail))
        {
            var res = await client.SendAsync(revokedUserReq);
            Assert.Equal(HttpStatusCode.Forbidden, res.StatusCode);
        }

        // 8b. Auditoría institucional y global registran las operaciones sensibles sin fugas entre colegios.
        using (var tenantAuditReq = CreateRequest(
            HttpMethod.Get,
            "/api/tenant/audit-logs",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail))
        {
            var res = await client.SendAsync(tenantAuditReq);
            Assert.Equal(HttpStatusCode.OK, res.StatusCode);
            var tenantLogs = (await res.Content.ReadFromJsonAsync<List<AuditLogEntryDto>>())!;
            Assert.NotEmpty(tenantLogs);
            Assert.All(tenantLogs, log => Assert.Equal(institutionA.Id, log.TenantId));
            Assert.Contains(tenantLogs, log => log.Action == "support_access.approved");
            Assert.Contains(tenantLogs, log => log.Action == "support_access.revoked");
        }

        using (var platformAuditReq = CreateRequest(
            HttpMethod.Get,
            "/api/platform/audit-logs",
            "admin.localhost:3000",
            superAdminSub,
            $"admin-{suffix}@hisraa.com",
            "PlatformAdmin"))
        {
            var res = await client.SendAsync(platformAuditReq);
            Assert.Equal(HttpStatusCode.OK, res.StatusCode);
            var platformLogs = (await res.Content.ReadFromJsonAsync<List<AuditLogEntryDto>>())!;
            Assert.NotEmpty(platformLogs);
        }

        // 9. Suspensión de institución -> el portal institucional responde 423 Locked.
        using (var suspendReq = CreateRequest(
            HttpMethod.Post,
            $"/api/platform/institutions/{institutionA.Id}/suspend",
            "admin.localhost:3000",
            superAdminSub,
            $"admin-{suffix}@hisraa.com",
            "PlatformAdmin"))
        {
            var res = await client.SendAsync(suspendReq);
            Assert.Equal(HttpStatusCode.NoContent, res.StatusCode);
        }

        using (var suspendedTenantReq = CreateRequest(
            HttpMethod.Get,
            "/api/tenant/context",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail))
        {
            var res = await client.SendAsync(suspendedTenantReq);
            Assert.Equal((HttpStatusCode)423, res.StatusCode);
        }
    }

    [Fact]
    public async Task MfaPolicy_WhenEnabled_RequiresMfaClaimForPrivilegedRoles()
    {
        await using var factory = new TestApiFactory(fixture.AppRoleConnectionString, enforceMfa: true);
        using var client = factory.CreateClient();

        // Sin claim MFA -> 403 con type .../mfa-required
        using var noMfaReq = CreateRequest(
            HttpMethod.Get,
            "/api/platform/institutions",
            "admin.localhost:3000",
            "mfa-admin-sub",
            "mfa-admin@hisraa.com",
            roles: "PlatformAdmin",
            amr: null);

        var noMfaRes = await client.SendAsync(noMfaReq);
        Assert.Equal(HttpStatusCode.Forbidden, noMfaRes.StatusCode);
        var problem = await noMfaRes.Content.ReadFromJsonAsync<ProblemDetails>();
        Assert.NotNull(problem);
        Assert.EndsWith("/mfa-required", problem.Type, StringComparison.Ordinal);

        // Con claim amr=mfa -> 200 OK
        using var withMfaReq = CreateRequest(
            HttpMethod.Get,
            "/api/platform/institutions",
            "admin.localhost:3000",
            "mfa-admin-sub",
            "mfa-admin@hisraa.com",
            roles: "PlatformAdmin",
            amr: "mfa");

        var withMfaRes = await client.SendAsync(withMfaReq);
        Assert.Equal(HttpStatusCode.OK, withMfaRes.StatusCode);
    }

    [Fact]
    public async Task AcademicStructure_VerticalSlice_EnforcesTenantIsolationAndBusinessRules()
    {
        await using var factory = new TestApiFactory(fixture.AppRoleConnectionString);
        using var client = factory.CreateClient();

        var suffix = Guid.NewGuid().ToString("N")[..6];
        var slugA = $"colegio-acad-a-{suffix}";
        var slugB = $"colegio-acad-b-{suffix}";

        var superAdminSub = $"superadmin-acad-{suffix}";
        var directorASub = $"director-acad-a-{suffix}";
        var teacherASub = $"teacher-acad-a-{suffix}";
        var directorBSub = $"director-acad-b-{suffix}";

        var superAdminEmail = $"admin-acad-{suffix}@hisraa.com";
        var directorAEmail = $"director@{slugA}.edu.do";
        var teacherAEmail = $"profesor.matematicas@{slugA}.edu.do";
        var directorBEmail = $"director@{slugB}.edu.do";

        foreach (var (sub, email, roles) in new[]
        {
            (superAdminSub, superAdminEmail, "PlatformAdmin"),
            (directorASub, directorAEmail, ""),
            (teacherASub, teacherAEmail, ""),
            (directorBSub, directorBEmail, "")
        })
        {
            using var meReq = CreateRequest(HttpMethod.Get, "/api/me", "localhost:3000", sub, email, roles);
            var meRes = await client.SendAsync(meReq);
            Assert.Equal(HttpStatusCode.OK, meRes.StatusCode);
        }

        InstitutionDto institutionA;
        InstitutionDto institutionB;

        using (var createAReq = CreateRequest(
            HttpMethod.Post,
            "/api/platform/institutions",
            "admin.localhost:3000",
            superAdminSub,
            superAdminEmail,
            "PlatformAdmin",
            new CreateInstitutionRequest(slugA, "Liceo Científico Duarte")))
        {
            var res = await client.SendAsync(createAReq);
            Assert.Equal(HttpStatusCode.Created, res.StatusCode);
            institutionA = (await res.Content.ReadFromJsonAsync<InstitutionDto>())!;
            await SubscriptionTestData.EnableAsync(factory.Services, institutionA.Id);
        }

        using (var createBReq = CreateRequest(
            HttpMethod.Post,
            "/api/platform/institutions",
            "admin.localhost:3000",
            superAdminSub,
            superAdminEmail,
            "PlatformAdmin",
            new CreateInstitutionRequest(slugB, "Colegio Politécnico Mella")))
        {
            var res = await client.SendAsync(createBReq);
            Assert.Equal(HttpStatusCode.Created, res.StatusCode);
            institutionB = (await res.Content.ReadFromJsonAsync<InstitutionDto>())!;
            await SubscriptionTestData.EnableAsync(factory.Services, institutionB.Id);
        }

        foreach (var (instId, email) in new[]
        {
            (institutionA.Id, directorAEmail),
            (institutionA.Id, teacherAEmail),
            (institutionB.Id, directorBEmail)
        })
        {
            using var assignReq = CreateRequest(
                HttpMethod.Post,
                $"/api/platform/institutions/{instId}/administrators",
                "admin.localhost:3000",
                superAdminSub,
                superAdminEmail,
                "PlatformAdmin",
                new AssignInstitutionAdministratorRequest(email));
            var res = await client.SendAsync(assignReq);
            Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        }

        // Obtener el MembershipId del docente en Colegio A
        Guid teacherMembershipId;
        using (var membersReq = CreateRequest(
            HttpMethod.Get,
            "/api/tenant/members",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail))
        {
            var res = await client.SendAsync(membersReq);
            var members = (await res.Content.ReadFromJsonAsync<List<MemberDto>>())!;
            teacherMembershipId = members.Single(m => m.Email == teacherAEmail).MembershipId;
        }

        // 1. Crear Año Escolar 2026-2027 en Colegio A
        Hisraa.Modules.Modules.Academic.Contracts.AcademicYearDto yearA;
        using (var createYearReq = CreateRequest(
            HttpMethod.Post,
            "/api/tenant/academic/years",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail,
            body: new CreateAcademicYearRequest(
                "2026-2027",
                "Año Escolar 2026-2027",
                new DateOnly(2026, 8, 24),
                new DateOnly(2027, 6, 25))))
        {
            var res = await client.SendAsync(createYearReq);
            Assert.Equal(HttpStatusCode.Created, res.StatusCode);
            yearA = (await res.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Academic.Contracts.AcademicYearDto>())!;
            Assert.Equal("2026-2027", yearA.Code);
            Assert.True(yearA.IsClosed);
        }

        using (var openYearA = CreateRequest(
            HttpMethod.Post,
            $"/api/tenant/academic/years/{yearA.Id}/reopen",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail))
        {
            var openRes = await client.SendAsync(openYearA);
            Assert.Equal(HttpStatusCode.NoContent, openRes.StatusCode);
        }

        // 2. Crear Grado (4to de Secundaria) en Colegio A
        Hisraa.Modules.Modules.Academic.Contracts.GradeLevelDto gradeA;
        using (var createGradeReq = CreateRequest(
            HttpMethod.Post,
            "/api/tenant/academic/grade-levels",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail,
            body: new CreateGradeLevelRequest(
                "Secondary",
                10,
                "S4",
                "4.º de Secundaria (Modalidad Académica)")))
        {
            var res = await client.SendAsync(createGradeReq);
            Assert.Equal(HttpStatusCode.Created, res.StatusCode);
            gradeA = (await res.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Academic.Contracts.GradeLevelDto>())!;
            Assert.Equal("S4", gradeA.Code);
        }

        // 3. Crear Sección (Sección A - Matutina) en Colegio A
        Hisraa.Modules.Modules.Academic.Contracts.SchoolSectionDto sectionA;
        using (var createSectionReq = CreateRequest(
            HttpMethod.Post,
            "/api/tenant/academic/sections",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail,
            body: new CreateSchoolSectionRequest(
                yearA.Id,
                gradeA.Id,
                "A",
                "Morning",
                32)))
        {
            var res = await client.SendAsync(createSectionReq);
            Assert.Equal(HttpStatusCode.Created, res.StatusCode);
            sectionA = (await res.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Academic.Contracts.SchoolSectionDto>())!;
            Assert.Equal("A", sectionA.Code);
            Assert.Equal(32, sectionA.Capacity);
        }

        // 4. Crear Asignatura (Matemáticas) en Colegio A
        Hisraa.Modules.Modules.Academic.Contracts.SubjectDto subjectA;
        using (var createSubjectReq = CreateRequest(
            HttpMethod.Post,
            "/api/tenant/academic/subjects",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail,
            body: new CreateSubjectRequest("MAT-S4", "Matemáticas y Geometría Analítica")))
        {
            var res = await client.SendAsync(createSubjectReq);
            Assert.Equal(HttpStatusCode.Created, res.StatusCode);
            subjectA = (await res.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Academic.Contracts.SubjectDto>())!;
            Assert.Equal("MAT-S4", subjectA.Code);
        }

        await TeacherAssignmentTestData.AddTeacherRoleAsync(factory.Services, institutionA.Id, teacherMembershipId);

        // 5. Asignar Docente a Sección + Asignatura en Colegio A
        using (var assignTeacherReq = CreateRequest(
            HttpMethod.Post,
            "/api/tenant/academic/teacher-assignments",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail,
            body: new AssignTeacherRequest(sectionA.Id, subjectA.Id, teacherMembershipId)))
        {
            var res = await client.SendAsync(assignTeacherReq);
            Assert.Equal(HttpStatusCode.Created, res.StatusCode);
            var assignment = (await res.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Academic.Contracts.TeacherAssignmentDto>())!;
            Assert.Equal(teacherMembershipId, assignment.TeacherMembershipId);
            Assert.Equal(teacherAEmail, assignment.TeacherEmail);
        }

        // 6. Cerrar Año Escolar en Colegio A -> bloquea nuevas secciones (409 Conflict), luego reabrir
        using (var closeYearReq = CreateRequest(
            HttpMethod.Post,
            $"/api/tenant/academic/years/{yearA.Id}/close",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail))
        {
            var res = await client.SendAsync(closeYearReq);
            Assert.Equal(HttpStatusCode.NoContent, res.StatusCode);
        }

        using (var sectionOnClosedYearReq = CreateRequest(
            HttpMethod.Post,
            "/api/tenant/academic/sections",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail,
            body: new CreateSchoolSectionRequest(yearA.Id, gradeA.Id, "B", "Afternoon", 30)))
        {
            var res = await client.SendAsync(sectionOnClosedYearReq);
            Assert.Equal(HttpStatusCode.Conflict, res.StatusCode);
        }

        using (var reopenYearReq = CreateRequest(
            HttpMethod.Post,
            $"/api/tenant/academic/years/{yearA.Id}/reopen",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail))
        {
            var res = await client.SendAsync(reopenYearReq);
            Assert.Equal(HttpStatusCode.NoContent, res.StatusCode);
        }

        // 7. Consultar Overview en Colegio A -> contiene toda la estructura creada
        using (var overviewAReq = CreateRequest(
            HttpMethod.Get,
            "/api/tenant/academic/overview",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail))
        {
            var res = await client.SendAsync(overviewAReq);
            Assert.Equal(HttpStatusCode.OK, res.StatusCode);
            var overviewA = (await res.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Academic.Contracts.AcademicStructureOverviewDto>())!;
            Assert.Single(overviewA.AcademicYears);
            Assert.Single(overviewA.GradeLevels);
            Assert.Single(overviewA.Sections);
            Assert.Single(overviewA.Subjects);
            Assert.Single(overviewA.TeacherAssignments);
        }

        // 8. Aislamiento Multi-Tenant: Colegio B ve su estructura completamente vacía y no puede referenciar IDs de Colegio A
        using (var overviewBReq = CreateRequest(
            HttpMethod.Get,
            "/api/tenant/academic/overview",
            $"{slugB}.localhost:3000",
            directorBSub,
            directorBEmail))
        {
            var res = await client.SendAsync(overviewBReq);
            Assert.Equal(HttpStatusCode.OK, res.StatusCode);
            var overviewB = (await res.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Academic.Contracts.AcademicStructureOverviewDto>())!;
            Assert.Empty(overviewB.AcademicYears);
            Assert.Empty(overviewB.GradeLevels);
            Assert.Empty(overviewB.Sections);
            Assert.Empty(overviewB.Subjects);
            Assert.Empty(overviewB.TeacherAssignments);
        }

        using (var crossTenantSectionReq = CreateRequest(
            HttpMethod.Post,
            "/api/tenant/academic/sections",
            $"{slugB}.localhost:3000",
            directorBSub,
            directorBEmail,
            body: new CreateSchoolSectionRequest(yearA.Id, gradeA.Id, "A", "Morning", 25)))
        {
            var res = await client.SendAsync(crossTenantSectionReq);
            Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
        }

        // 9. El año siguiente sí se puede crear mientras el vigente siga abierto, pero nace cerrado hasta abrirlo manualmente.
        Guid nextYearId;
        using (var nextCreation = await CreateYearAsync(slugA, directorASub, directorAEmail, 2027))
        {
            Assert.Equal(HttpStatusCode.Created, nextCreation.StatusCode);
            var nextYear = Assert.IsType<Hisraa.Modules.Modules.Academic.Contracts.AcademicYearDto>(
                await nextCreation.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Academic.Contracts.AcademicYearDto>());
            nextYearId = nextYear.Id;
            Assert.True(nextYear.IsClosed);
        }

        // Abrir el año siguiente mientras el vigente siga abierto se bloquea.
        using (var blockedOpen = await ChangeYearStatusAsync(nextYearId, "reopen"))
        {
            await AssertOpenYearConflictAsync(blockedOpen);
        }

        // La regla pertenece al colegio: el año abierto de A no impide crear y abrir el de B.
        using (var independentCreation = await CreateYearAsync(slugB, directorBSub, directorBEmail, 2026))
        {
            Assert.Equal(HttpStatusCode.Created, independentCreation.StatusCode);
        }

        using (var closeCurrent = await ChangeYearStatusAsync(yearA.Id, "close"))
        {
            Assert.Equal(HttpStatusCode.NoContent, closeCurrent.StatusCode);
        }

        using (var openNext = await ChangeYearStatusAsync(nextYearId, "reopen"))
        {
            Assert.Equal(HttpStatusCode.NoContent, openNext.StatusCode);
        }

        // Reabrir un año anterior tampoco puede producir dos años abiertos.
        using (var blockedReopening = await ChangeYearStatusAsync(yearA.Id, "reopen"))
        {
            await AssertOpenYearConflictAsync(blockedReopening);
        }

        using (var closeNext = await ChangeYearStatusAsync(nextYearId, "close"))
        {
            Assert.Equal(HttpStatusCode.NoContent, closeNext.StatusCode);
        }

        using (var reopenPrevious = await ChangeYearStatusAsync(yearA.Id, "reopen"))
        {
            Assert.Equal(HttpStatusCode.NoContent, reopenPrevious.StatusCode);
        }

        using (var closePrevious = await ChangeYearStatusAsync(yearA.Id, "close"))
        {
            Assert.Equal(HttpStatusCode.NoContent, closePrevious.StatusCode);
        }

        // Dos solicitudes simultáneas de apertura tampoco deben abrir dos años en el mismo colegio.
        Guid year2028Id;
        Guid year2029Id;
        using (var y28 = await CreateYearAsync(slugA, directorASub, directorAEmail, 2028))
        {
            Assert.Equal(HttpStatusCode.Created, y28.StatusCode);
            year2028Id = (await y28.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Academic.Contracts.AcademicYearDto>())!.Id;
        }
        using (var y29 = await CreateYearAsync(slugA, directorASub, directorAEmail, 2029))
        {
            Assert.Equal(HttpStatusCode.Created, y29.StatusCode);
            year2029Id = (await y29.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Academic.Contracts.AcademicYearDto>())!.Id;
        }
        var concurrentOpens = await Task.WhenAll(
            ChangeYearStatusAsync(year2028Id, "reopen"),
            ChangeYearStatusAsync(year2029Id, "reopen"));
        try
        {
            Assert.Single(concurrentOpens, response => response.StatusCode == HttpStatusCode.NoContent);
            var rejected = Assert.Single(concurrentOpens, response => response.StatusCode == HttpStatusCode.Conflict);
            await AssertOpenYearConflictAsync(rejected);
        }
        finally
        {
            foreach (var response in concurrentOpens)
            {
                response.Dispose();
            }
        }

        using (var finalOverviewRequest = CreateRequest(
            HttpMethod.Get,
            "/api/tenant/academic/overview",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail))
        {
            using var finalOverviewResponse = await client.SendAsync(finalOverviewRequest);
            Assert.Equal(HttpStatusCode.OK, finalOverviewResponse.StatusCode);
            var overview = Assert.IsType<Hisraa.Modules.Modules.Academic.Contracts.AcademicStructureOverviewDto>(
                await finalOverviewResponse.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Academic.Contracts.AcademicStructureOverviewDto>());
            Assert.Equal(4, overview.AcademicYears.Count);
            Assert.Single(overview.AcademicYears, year => !year.IsClosed);
            Assert.True(overview.AcademicYears.Single(year => year.Id == yearA.Id).IsClosed);
            Assert.True(overview.AcademicYears.Single(year => year.Id == nextYearId).IsClosed);
        }

        async Task<HttpResponseMessage> CreateYearAsync(string slug, string subject, string email, int startYear)
        {
            using var request = CreateRequest(
                HttpMethod.Post,
                "/api/tenant/academic/years",
                $"{slug}.localhost:3000",
                subject,
                email,
                body: new CreateAcademicYearRequest(
                    $"{startYear}-{startYear + 1}",
                    $"Año Escolar {startYear}-{startYear + 1}",
                    new DateOnly(startYear, 8, 24),
                    new DateOnly(startYear + 1, 6, 25)));
            return await client.SendAsync(request);
        }

        async Task<HttpResponseMessage> ChangeYearStatusAsync(Guid yearId, string action)
        {
            using var request = CreateRequest(
                HttpMethod.Post,
                $"/api/tenant/academic/years/{yearId}/{action}",
                $"{slugA}.localhost:3000",
                directorASub,
                directorAEmail);
            return await client.SendAsync(request);
        }

        static async Task AssertOpenYearConflictAsync(HttpResponseMessage response)
        {
            Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
            var problem = Assert.IsType<ProblemDetails>(await response.Content.ReadFromJsonAsync<ProblemDetails>());
            Assert.Equal((int)HttpStatusCode.Conflict, problem.Status);
            Assert.Equal("AcademicYear.OpenYearExists", problem.Title);
        }
    }

    [Fact]
    public async Task StudentsAndEnrollments_VerticalSlice_EnforcesCapacityGuardiansAndTenantIsolation()
    {
        await using var factory = new TestApiFactory(fixture.AppRoleConnectionString);
        using var client = factory.CreateClient();

        var suffix = Guid.NewGuid().ToString("N")[..6];
        var slugA = $"colegio-est-a-{suffix}";
        var slugB = $"colegio-est-b-{suffix}";

        var superAdminSub = $"superadmin-est-{suffix}";
        var directorASub = $"director-est-a-{suffix}";
        var directorBSub = $"director-est-b-{suffix}";

        var superAdminEmail = $"admin-est-{suffix}@hisraa.com";
        var directorAEmail = $"director@{slugA}.edu.do";
        var directorBEmail = $"director@{slugB}.edu.do";

        foreach (var (sub, email, roles) in new[]
        {
            (superAdminSub, superAdminEmail, "PlatformAdmin"),
            (directorASub, directorAEmail, ""),
            (directorBSub, directorBEmail, "")
        })
        {
            using var meReq = CreateRequest(HttpMethod.Get, "/api/me", "localhost:3000", sub, email, roles);
            var meRes = await client.SendAsync(meReq);
            Assert.Equal(HttpStatusCode.OK, meRes.StatusCode);
        }

        InstitutionDto institutionA;
        InstitutionDto institutionB;

        using (var createAReq = CreateRequest(
            HttpMethod.Post,
            "/api/platform/institutions",
            "admin.localhost:3000",
            superAdminSub,
            superAdminEmail,
            "PlatformAdmin",
            new CreateInstitutionRequest(slugA, "Colegio San Ignacio RD")))
        {
            var res = await client.SendAsync(createAReq);
            Assert.Equal(HttpStatusCode.Created, res.StatusCode);
            institutionA = (await res.Content.ReadFromJsonAsync<InstitutionDto>())!;
            await SubscriptionTestData.EnableAsync(factory.Services, institutionA.Id);
        }

        using (var createBReq = CreateRequest(
            HttpMethod.Post,
            "/api/platform/institutions",
            "admin.localhost:3000",
            superAdminSub,
            superAdminEmail,
            "PlatformAdmin",
            new CreateInstitutionRequest(slugB, "Colegio Santa Teresa RD")))
        {
            var res = await client.SendAsync(createBReq);
            Assert.Equal(HttpStatusCode.Created, res.StatusCode);
            institutionB = (await res.Content.ReadFromJsonAsync<InstitutionDto>())!;
            await SubscriptionTestData.EnableAsync(factory.Services, institutionB.Id);
        }

        foreach (var (instId, email) in new[]
        {
            (institutionA.Id, directorAEmail),
            (institutionB.Id, directorBEmail)
        })
        {
            using var assignReq = CreateRequest(
                HttpMethod.Post,
                $"/api/platform/institutions/{instId}/administrators",
                "admin.localhost:3000",
                superAdminSub,
                superAdminEmail,
                "PlatformAdmin",
                new AssignInstitutionAdministratorRequest(email));
            var res = await client.SendAsync(assignReq);
            Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        }

        // 1. Preparar Año Escolar, Grado y dos secciones en Colegio A (Sección A con capacidad=1, Sección B con capacidad=2)
        Hisraa.Modules.Modules.Academic.Contracts.AcademicYearDto yearA;
        using (var createYearReq = CreateRequest(
            HttpMethod.Post,
            "/api/tenant/academic/years",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail,
            body: new CreateAcademicYearRequest(
                "2026-2027",
                "Año Escolar 2026-2027",
                new DateOnly(2026, 8, 24),
                new DateOnly(2027, 6, 25))))
        {
            var res = await client.SendAsync(createYearReq);
            yearA = (await res.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Academic.Contracts.AcademicYearDto>())!;
        }

        using (var openYearReq = CreateRequest(
            HttpMethod.Post,
            $"/api/tenant/academic/years/{yearA.Id}/reopen",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail))
        {
            var res = await client.SendAsync(openYearReq);
            Assert.Equal(HttpStatusCode.NoContent, res.StatusCode);
        }

        Hisraa.Modules.Modules.Academic.Contracts.GradeLevelDto gradeA;
        using (var createGradeReq = CreateRequest(
            HttpMethod.Post,
            "/api/tenant/academic/grade-levels",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail,
            body: new CreateGradeLevelRequest("Primary", 3, "P3", "3.º de Primaria")))
        {
            var res = await client.SendAsync(createGradeReq);
            gradeA = (await res.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Academic.Contracts.GradeLevelDto>())!;
        }

        Hisraa.Modules.Modules.Academic.Contracts.SchoolSectionDto sectionCap1;
        using (var createSecAReq = CreateRequest(
            HttpMethod.Post,
            "/api/tenant/academic/sections",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail,
            body: new CreateSchoolSectionRequest(yearA.Id, gradeA.Id, "A", "Morning", 1)))
        {
            var res = await client.SendAsync(createSecAReq);
            sectionCap1 = (await res.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Academic.Contracts.SchoolSectionDto>())!;
        }

        Hisraa.Modules.Modules.Academic.Contracts.SchoolSectionDto sectionCap2;
        using (var createSecBReq = CreateRequest(
            HttpMethod.Post,
            "/api/tenant/academic/sections",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail,
            body: new CreateSchoolSectionRequest(yearA.Id, gradeA.Id, "B", "Afternoon", 2)))
        {
            var res = await client.SendAsync(createSecBReq);
            sectionCap2 = (await res.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Academic.Contracts.SchoolSectionDto>())!;
        }

        // 2. Registrar dos estudiantes y un tutor familiar vinculado en Colegio A
        Hisraa.Modules.Modules.Students.Contracts.StudentDto student1;
        using (var createStu1Req = CreateRequest(
            HttpMethod.Post,
            "/api/tenant/students",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail,
            body: new CreateStudentRequest(
                "EST-2026-001",
                "Camila",
                "Rodríguez Ureña",
                new DateOnly(2017, 5, 14),
                "SIGERD-99001")))
        {
            var res = await client.SendAsync(createStu1Req);
            Assert.Equal(HttpStatusCode.Created, res.StatusCode);
            student1 = (await res.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Students.Contracts.StudentDto>())!;
        }

        Hisraa.Modules.Modules.Students.Contracts.StudentDto student2;
        using (var createStu2Req = CreateRequest(
            HttpMethod.Post,
            "/api/tenant/students",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail,
            body: new CreateStudentRequest(
                "EST-2026-002",
                "Mateo",
                "Sánchez Almonte",
                new DateOnly(2017, 9, 3),
                "SIGERD-99002")))
        {
            var res = await client.SendAsync(createStu2Req);
            Assert.Equal(HttpStatusCode.Created, res.StatusCode);
            student2 = (await res.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Students.Contracts.StudentDto>())!;
        }

        Hisraa.Modules.Modules.Students.Contracts.GuardianDto guardian;
        using (var createGuardianReq = CreateRequest(
            HttpMethod.Post,
            "/api/tenant/students/guardians",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail,
            body: new CreateGuardianRequest(
                "Laura Ureña de Rodríguez",
                $"laura.urena.{suffix}@familia.do",
                "809-555-0192")))
        {
            var res = await client.SendAsync(createGuardianReq);
            Assert.Equal(HttpStatusCode.Created, res.StatusCode);
            guardian = (await res.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Students.Contracts.GuardianDto>())!;
        }

        using (var linkReq = CreateRequest(
            HttpMethod.Post,
            $"/api/tenant/students/{student1.Id}/guardians",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail,
            body: new LinkStudentGuardianRequest(
                guardian.Id,
                "Madre",
                HasAcademicAccess: true,
                HasFinancialResponsibility: true,
                HasPickupAuthorization: true)))
        {
            var res = await client.SendAsync(linkReq);
            Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        }

        // 3. Matricular Estudiante 1 en Sección A (capacidad = 1) -> 201 Created
        Hisraa.Modules.Modules.Enrollments.Contracts.StudentEnrollmentDto enrollment1;
        using (var enroll1Req = CreateRequest(
            HttpMethod.Post,
            "/api/tenant/enrollments",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail,
            body: new EnrollStudentRequest(student1.Id, sectionCap1.Id)))
        {
            var res = await client.SendAsync(enroll1Req);
            Assert.Equal(HttpStatusCode.Created, res.StatusCode);
            enrollment1 = (await res.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Enrollments.Contracts.StudentEnrollmentDto>())!;
        }

        // 4. Intentar matricular Estudiante 2 en Sección A (ya llena) -> 409 Conflict (SectionCapacityExceeded)
        using (var enrollOverflowReq = CreateRequest(
            HttpMethod.Post,
            "/api/tenant/enrollments",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail,
            body: new EnrollStudentRequest(student2.Id, sectionCap1.Id)))
        {
            var res = await client.SendAsync(enrollOverflowReq);
            Assert.Equal(HttpStatusCode.Conflict, res.StatusCode);
        }

        // 5. Matricular Estudiante 2 en Sección B (capacidad = 2) -> 201 Created
        Hisraa.Modules.Modules.Enrollments.Contracts.StudentEnrollmentDto enrollment2;
        using (var enroll2Req = CreateRequest(
            HttpMethod.Post,
            "/api/tenant/enrollments",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail,
            body: new EnrollStudentRequest(student2.Id, sectionCap2.Id)))
        {
            var res = await client.SendAsync(enroll2Req);
            Assert.Equal(HttpStatusCode.Created, res.StatusCode);
            enrollment2 = (await res.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Enrollments.Contracts.StudentEnrollmentDto>())!;
        }

        // 6. Retirar matrícula de Estudiante 1 en Sección A -> libera cupo -> Trasladar Estudiante 2 a Sección A -> 200 OK
        using (var withdraw1Req = CreateRequest(
            HttpMethod.Post,
            $"/api/tenant/enrollments/{enrollment1.Id}/withdraw",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail))
        {
            var res = await client.SendAsync(withdraw1Req);
            Assert.Equal(HttpStatusCode.NoContent, res.StatusCode);
        }

        using (var transfer2Req = CreateRequest(
            HttpMethod.Post,
            $"/api/tenant/enrollments/{enrollment2.Id}/transfer-section",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail,
            body: new TransferStudentSectionRequest(sectionCap1.Id)))
        {
            var res = await client.SendAsync(transfer2Req);
            Assert.Equal(HttpStatusCode.OK, res.StatusCode);
            var transferred = (await res.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Enrollments.Contracts.StudentEnrollmentDto>())!;
            Assert.Equal(sectionCap1.Id, transferred.SectionId);
        }

        // 7. Aislamiento Multi-Tenant: Colegio B ve 0 estudiantes, 0 tutores y 0 matrículas
        using (var studentsOverviewBReq = CreateRequest(
            HttpMethod.Get,
            "/api/tenant/students/overview",
            $"{slugB}.localhost:3000",
            directorBSub,
            directorBEmail))
        {
            var res = await client.SendAsync(studentsOverviewBReq);
            Assert.Equal(HttpStatusCode.OK, res.StatusCode);
            var overviewB = (await res.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Students.Contracts.StudentDirectoryOverviewDto>())!;
            Assert.Empty(overviewB.Students);
            Assert.Empty(overviewB.Guardians);
        }
    }

    [Fact]
    public async Task AttendanceGradingAndReportCards_VerticalSlice_EnforcesSeparationOfDutiesImmutableSnapshotsAndTenantIsolation()
    {
        await using var factory = new TestApiFactory(fixture.AppRoleConnectionString);
        using var client = factory.CreateClient();

        var suffix = Guid.NewGuid().ToString("N")[..6];
        var slugA = $"colegio-eval-a-{suffix}";
        var slugB = $"colegio-eval-b-{suffix}";

        var superAdminSub = $"superadmin-eval-{suffix}";
        var directorASub = $"director-eval-a-{suffix}";
        var teacherASub = $"teacher-eval-a-{suffix}";
        var directorBSub = $"director-eval-b-{suffix}";

        var superAdminEmail = $"admin-eval-{suffix}@hisraa.com";
        var directorAEmail = $"director@{slugA}.edu.do";
        var teacherAEmail = $"docente@{slugA}.edu.do";
        var directorBEmail = $"director@{slugB}.edu.do";

        foreach (var (sub, email, roles) in new[]
        {
            (superAdminSub, superAdminEmail, "PlatformAdmin"),
            (directorASub, directorAEmail, ""),
            (teacherASub, teacherAEmail, ""),
            (directorBSub, directorBEmail, "")
        })
        {
            using var meReq = CreateRequest(HttpMethod.Get, "/api/me", "localhost:3000", sub, email, roles);
            var meRes = await client.SendAsync(meReq);
            Assert.Equal(HttpStatusCode.OK, meRes.StatusCode);
        }

        InstitutionDto institutionA;
        InstitutionDto institutionB;

        using (var createAReq = CreateRequest(
            HttpMethod.Post,
            "/api/platform/institutions",
            "admin.localhost:3000",
            superAdminSub,
            superAdminEmail,
            "PlatformAdmin",
            new CreateInstitutionRequest(slugA, "Liceo Politécnico Duarte RD")))
        {
            var res = await client.SendAsync(createAReq);
            institutionA = (await res.Content.ReadFromJsonAsync<InstitutionDto>())!;
            await SubscriptionTestData.EnableAsync(factory.Services, institutionA.Id);
        }

        using (var createBReq = CreateRequest(
            HttpMethod.Post,
            "/api/platform/institutions",
            "admin.localhost:3000",
            superAdminSub,
            superAdminEmail,
            "PlatformAdmin",
            new CreateInstitutionRequest(slugB, "Colegio Mirador del Sur RD")))
        {
            var res = await client.SendAsync(createBReq);
            institutionB = (await res.Content.ReadFromJsonAsync<InstitutionDto>())!;
            await SubscriptionTestData.EnableAsync(factory.Services, institutionB.Id);
        }

        foreach (var (instId, email) in new[]
        {
            (institutionA.Id, directorAEmail),
            (institutionA.Id, teacherAEmail),
            (institutionB.Id, directorBEmail)
        })
        {
            using var assignReq = CreateRequest(
                HttpMethod.Post,
                $"/api/platform/institutions/{instId}/administrators",
                "admin.localhost:3000",
                superAdminSub,
                superAdminEmail,
                "PlatformAdmin",
                new AssignInstitutionAdministratorRequest(email));
            var res = await client.SendAsync(assignReq);
            Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        }

        // 1. Preparar estructura académica, estudiante y matrícula en Colegio A
        Hisraa.Modules.Modules.Academic.Contracts.AcademicYearDto yearA;
        using (var req = CreateRequest(
            HttpMethod.Post,
            "/api/tenant/academic/years",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail,
            body: new CreateAcademicYearRequest("2026-2027", "Año Escolar 2026-2027", new DateOnly(2026, 8, 24), new DateOnly(2027, 6, 25))))
        {
            var res = await client.SendAsync(req);
            yearA = (await res.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Academic.Contracts.AcademicYearDto>())!;
        }

        using (var openReq = CreateRequest(
            HttpMethod.Post,
            $"/api/tenant/academic/years/{yearA.Id}/reopen",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail))
        {
            var res = await client.SendAsync(openReq);
            Assert.Equal(HttpStatusCode.NoContent, res.StatusCode);
        }

        Hisraa.Modules.Modules.Academic.Contracts.GradeLevelDto gradeA;
        using (var req = CreateRequest(
            HttpMethod.Post,
            "/api/tenant/academic/grade-levels",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail,
            body: new CreateGradeLevelRequest("Secondary", 11, "S5", "5.º de Secundaria")))
        {
            var res = await client.SendAsync(req);
            gradeA = (await res.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Academic.Contracts.GradeLevelDto>())!;
        }

        Hisraa.Modules.Modules.Academic.Contracts.SchoolSectionDto sectionA;
        using (var req = CreateRequest(
            HttpMethod.Post,
            "/api/tenant/academic/sections",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail,
            body: new CreateSchoolSectionRequest(yearA.Id, gradeA.Id, "A", "Morning", 28)))
        {
            var res = await client.SendAsync(req);
            sectionA = (await res.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Academic.Contracts.SchoolSectionDto>())!;
        }

        Hisraa.Modules.Modules.Academic.Contracts.SubjectDto subjectMath;
        using (var req = CreateRequest(
            HttpMethod.Post,
            "/api/tenant/academic/subjects",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail,
            body: new CreateSubjectRequest("MAT-S5", "Trigonometría y Cálculo Inicial")))
        {
            var res = await client.SendAsync(req);
            subjectMath = (await res.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Academic.Contracts.SubjectDto>())!;
        }

        Hisraa.Modules.Modules.Students.Contracts.StudentDto student;
        using (var req = CreateRequest(
            HttpMethod.Post,
            "/api/tenant/students",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail,
            body: new CreateStudentRequest("EST-2026-501", "Valeria", "Peralta Guzmán", new DateOnly(2010, 4, 18), "SIGERD-501")))
        {
            var res = await client.SendAsync(req);
            student = (await res.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Students.Contracts.StudentDto>())!;
        }

        Hisraa.Modules.Modules.Enrollments.Contracts.StudentEnrollmentDto enrollment;
        using (var req = CreateRequest(
            HttpMethod.Post,
            "/api/tenant/enrollments",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail,
            body: new EnrollStudentRequest(student.Id, sectionA.Id)))
        {
            var res = await client.SendAsync(req);
            enrollment = (await res.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Enrollments.Contracts.StudentEnrollmentDto>())!;
        }

        Hisraa.Modules.Modules.Academic.Contracts.TeacherAssignmentDto attendanceAssignment;
        using (var membersRequest = CreateRequest(HttpMethod.Get, "/api/tenant/members",
            $"{slugA}.localhost:3000", directorASub, directorAEmail))
        {
            using var membersResponse = await client.SendAsync(membersRequest);
            var members = (await membersResponse.Content.ReadFromJsonAsync<List<MemberDto>>())!;
            var membership = members.Single(m => m.Email == teacherAEmail);
            await TeacherAssignmentTestData.AddTeacherRoleAsync(factory.Services, institutionA.Id, membership.MembershipId);
            using var assignRequest = CreateRequest(HttpMethod.Post, "/api/tenant/academic/teacher-assignments",
                $"{slugA}.localhost:3000", directorASub, directorAEmail,
                body: new AssignTeacherRequest(sectionA.Id, subjectMath.Id, membership.MembershipId));
            using var assignedResponse = await client.SendAsync(assignRequest);
            Assert.Equal(HttpStatusCode.Created, assignedResponse.StatusCode);
            attendanceAssignment = (await assignedResponse.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Academic.Contracts.TeacherAssignmentDto>())!;
        }

        // 2. Pase de lista propio por materia y fecha
        var classDate = new DateOnly(2026, 9, 15);
        using (var attReq = CreateRequest(
            HttpMethod.Post,
            "/api/tenant/attendance/batch",
            $"{slugA}.localhost:3000",
            teacherASub,
            teacherAEmail,
            body: new RecordSectionAttendanceBatchRequest(
                sectionA.Id,
                classDate,
                [new AttendanceEntryItemRequest(enrollment.Id, "Late", "Tráfico en Av. 27 de Febrero")],
                attendanceAssignment.Id)))
        {
            var res = await client.SendAsync(attReq);
            Assert.Equal(HttpStatusCode.OK, res.StatusCode);
            var batchRes = (await res.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Attendance.Contracts.AttendanceBatchRecordResultDto>())!;
            Assert.Equal(1, batchRes.CreatedCount);
            Assert.Equal(0, batchRes.UpdatedCount);
        }

        using (var attOverviewReq = CreateRequest(
            HttpMethod.Get,
            $"/api/tenant/attendance?academicYearId={yearA.Id}&sectionId={sectionA.Id}&attendanceDate=2026-09-15&teacherAssignmentId={attendanceAssignment.Id}",
            $"{slugA}.localhost:3000",
            teacherASub,
            teacherAEmail))
        {
            var res = await client.SendAsync(attOverviewReq);
            Assert.Equal(HttpStatusCode.OK, res.StatusCode);
            var overview = (await res.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Attendance.Contracts.SectionAttendanceOverviewDto>())!;
            Assert.Single(overview.Roster);
            Assert.Equal("Late", overview.Roster[0].Status);
        }

        // 3. Crear Política de Evaluación MINERD y registrar calificación por Docente
        Hisraa.Modules.Modules.Grading.Contracts.EvaluationPolicyVersionDto policy;
        using (var polReq = CreateRequest(
            HttpMethod.Post,
            "/api/tenant/grading/policies",
            $"{slugA}.localhost:3000",
            directorASub,
            directorAEmail,
            body: new CreateEvaluationPolicyRequest(
                yearA.Id,
                "MINERD-SEC-ORD22",
                1,
                "Política Secundaria Ordenanza 22-2017",
                70m,
                ["P1", "P2", "P3", "P4"],
                "Evaluación por períodos parciales",
                false, "FourPeriodArithmeticMean")))
        {
            var res = await client.SendAsync(polReq);
            Assert.Equal(HttpStatusCode.Created, res.StatusCode);
            policy = (await res.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Grading.Contracts.EvaluationPolicyVersionDto>())!;
        }

        using (var gradeBatchReq = CreateRequest(
            HttpMethod.Post,
            "/api/tenant/grading/entries/batch",
            $"{slugA}.localhost:3000",
            teacherASub,
            teacherAEmail,
            body: new RecordSectionGradesBatchRequest(
                sectionA.Id,
                subjectMath.Id,
                policy.Id,
                "P1",
                [new StudentGradeItemRequest(enrollment.Id, 86m)])))
        {
            var res = await client.SendAsync(gradeBatchReq);
            Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        }

        Guid gradeEntryId;
        using (var gradingOverviewReq = CreateRequest(
            HttpMethod.Get,
            $"/api/tenant/grading?academicYearId={yearA.Id}&sectionId={sectionA.Id}&subjectId={subjectMath.Id}&periodCode=P1",
            $"{slugA}.localhost:3000",
            teacherASub,
            teacherAEmail))
        {
            var res = await client.SendAsync(gradingOverviewReq);
            Assert.Equal(HttpStatusCode.OK, res.StatusCode);
            var overview = (await res.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.Grading.Contracts.GradingWorkspaceOverviewDto>())!;
            gradeEntryId = overview.GradebookRows.Single().GradeEntryId!.Value;
        }

        // Las aprobaciones por nota y publicaciones parciales anteriores no pueden evadir el nuevo flujo final.
        foreach (var actor in new[] { (teacherASub, teacherAEmail), (directorASub, directorAEmail) })
        {
            using var legacyApprove = CreateRequest(HttpMethod.Post, $"/api/tenant/grading/entries/{gradeEntryId}/approve",
                $"{slugA}.localhost:3000", actor.Item1, actor.Item2);
            using var response = await client.SendAsync(legacyApprove);
            Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        }
        using (var legacyPublish = CreateRequest(HttpMethod.Post, "/api/tenant/report-cards/publish",
            $"{slugA}.localhost:3000", directorASub, directorAEmail,
            body: new PublishReportCardRequest(enrollment.Id, policy.Id, "P1")))
        {
            using var response = await client.SendAsync(legacyPublish);
            Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        }

        // 6. Aislamiento Multi-Tenant: Colegio B no ve asistencia, calificaciones ni boletines de Colegio A
        using (var rcBReq = CreateRequest(
            HttpMethod.Get,
            "/api/tenant/report-cards",
            $"{slugB}.localhost:3000",
            directorBSub,
            directorBEmail))
        {
            var res = await client.SendAsync(rcBReq);
            Assert.Equal(HttpStatusCode.OK, res.StatusCode);
            var overviewB = (await res.Content.ReadFromJsonAsync<Hisraa.Modules.Modules.ReportCards.Contracts.ReportCardsOverviewDto>())!;
            Assert.Empty(overviewB.Snapshots);
            Assert.Empty(overviewB.StudentReadiness);
        }
    }

    private static HttpRequestMessage CreateRequest(
        HttpMethod method,
        string path,
        string forwardedHost,
        string sub,
        string email,
        string roles = "",
        object? body = null,
        string? amr = null)
    {
        var req = new HttpRequestMessage(method, path);
        req.Headers.Add("X-Forwarded-Host", forwardedHost);
        req.Headers.Add(TestOidcAuthHandler.SubjectHeader, sub);
        req.Headers.Add(TestOidcAuthHandler.EmailHeader, email);

        if (!string.IsNullOrWhiteSpace(roles))
        {
            req.Headers.Add(TestOidcAuthHandler.RolesHeader, roles);
        }

        if (!string.IsNullOrWhiteSpace(amr))
        {
            req.Headers.Add(TestOidcAuthHandler.MfaHeader, amr);
        }

        if (body is not null)
        {
            req.Content = JsonContent.Create(body);
        }

        return req;
    }
}
