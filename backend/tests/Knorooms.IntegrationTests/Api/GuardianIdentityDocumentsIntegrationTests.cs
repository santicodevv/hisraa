using System.Net;
using System.Net.Http.Json;
using System.Text;
using Amazon.S3;
using Amazon.S3.Model;
using Knorooms.Api.Contracts;
using Knorooms.IntegrationTests.Evaluation;
using Knorooms.IntegrationTests.Infrastructure;
using Knorooms.Modules.Common.Persistence;
using Knorooms.Modules.Modules.Authorization.Domain;
using Knorooms.Modules.Modules.Files.Contracts;
using Knorooms.Modules.Modules.Identity.Domain;
using Knorooms.Modules.Modules.Students.Contracts;
using Knorooms.SharedKernel.Authorization;
using Knorooms.SharedKernel.Tenancy;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Npgsql;

namespace Knorooms.IntegrationTests.Api;

[Collection(PostgresDatabaseCollection.Name)]
public sealed class GuardianIdentityDocumentsIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    private static readonly byte[] PdfBytes = Encoding.ASCII.GetBytes("%PDF-1.7\nPRIVATE-IDENTITY-CONTENT\n%%EOF\n");
    private static readonly byte[] PngBytes = [137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0];
    private static string PathFor(Guid guardianId) => $"/api/tenant/students/guardians/{guardianId}/identity-document";

    [Theory]
    [InlineData(false, false)]
    [InlineData(true, false)]
    [InlineData(false, true)]
    public async Task InterruptedUpload_CompensatesSameStorageKey_WithoutMaskingOriginalFailure(bool cancelUpload, bool failCleanup)
    {
        await using var scenario = new EvaluationScenario(fixture);
        await using var originalFactory = new TestApiFactory(fixture.AppRoleConnectionString);
        using var cancellation = new CancellationTokenSource();
        Exception failure = cancelUpload ? new OperationCanceledException(cancellation.Token) : new IOException("Fallo de carga simulado");
        var storage = new InterruptedStorage(failure, failCleanup, cancelUpload ? cancellation : null);
        await using var factory = originalFactory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
        {
            services.RemoveAll<IFileStorage>();
            services.AddSingleton<IFileStorage>(storage);
        }));
        using var client = factory.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var guardian = await CreateGuardianAsync(client, school.Director);
        await using var scope = factory.Services.CreateAsyncScope();
        var accessor = scope.ServiceProvider.GetRequiredService<ITenantContextAccessor>();
        using var initialTenant = accessor.BeginScope(TenantScope(school.TenantId));
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var actor = await db.Users.SingleAsync(user => user.Email == school.Director.Email);
        using var authenticated = accessor.BeginScope(accessor.Current with { UserId = actor.Id });
        var service = scope.ServiceProvider.GetRequiredService<IGuardianIdentityDocumentService>();
        await using var content = new MemoryStream(PdfBytes);
        var thrown = await Assert.ThrowsAnyAsync<Exception>(() => service.ReplaceAsync(actor.Id, guardian.Id,
            new GuardianIdentityUploadCommand(null, new GuardianIdentityUploadFile("privado.pdf", content), null, null), cancellation.Token));
        Assert.Same(failure, thrown);
        Assert.NotNull(storage.UploadedKey);
        Assert.Equal(storage.UploadedKey, Assert.Single(storage.DeletedKeys));
        Assert.False(storage.CleanupToken.CanBeCanceled);
        Assert.Equal(failCleanup ? 1 : 0, storage.PersistedKeys.Count);
        Assert.Empty(await db.StoredFiles.AsNoTracking().ToListAsync());
        Assert.Empty(await db.GuardianIdentityDocuments.AsNoTracking().ToListAsync());
        Assert.Empty(await db.AuditLogs.Where(entry => entry.Action.StartsWith("guardian.identity_document") || entry.Action.StartsWith("file.")).ToListAsync());
    }

    [Fact]
    public async Task Documents_AreOptional_Private_ReviewedManually_AndReplacementResetsReview()
    {
        await using var scenario = new EvaluationScenario(fixture);
        await using var originalFactory = new TestApiFactory(fixture.AppRoleConnectionString);
        await using var factory = ConfigureStorage(originalFactory);
        using var client = factory.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var guardian = await CreateGuardianAsync(client, school.Director);
        var path = PathFor(guardian.Id);
        var empty = await GetDocumentAsync(client, school.Director, path);
        Assert.Equal("PendingDocument", empty.Status);
        Assert.Null(empty.Version);
        Assert.Empty(empty.Files);

        using var firstUpload = await UploadAsync(client, school.Director, path, null, ("pdf", "cedula-privada.pdf", PdfBytes));
        Assert.Equal(HttpStatusCode.OK, firstUpload.StatusCode);
        var uploaded = (await firstUpload.Content.ReadFromJsonAsync<GuardianIdentityDocumentDto>())!;
        Assert.Equal("PendingReview", uploaded.Status);
        Assert.Null(uploaded.VerifiedAtUtc);
        var pdf = Assert.Single(uploaded.Files);
        using (var download = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, $"{path}/files/{pdf.Id}"))
        {
            Assert.Equal(HttpStatusCode.OK, download.StatusCode);
            Assert.Equal(PdfBytes, await download.Content.ReadAsByteArrayAsync());
            Assert.Contains("no-store", download.Headers.CacheControl!.ToString());
            Assert.Equal("application/pdf", download.Content.Headers.ContentType!.MediaType);
        }
        foreach (var method in new[] { HttpMethod.Get, HttpMethod.Delete })
        {
            using var bypass = await EvaluationScenario.SendAsync(client, school.Director, method, $"/api/tenant/files/{pdf.Id}");
            Assert.Equal(HttpStatusCode.NotFound, bypass.StatusCode);
        }
        using var verification = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, path + "/verify", new { expectedVersion = uploaded.Version });
        Assert.Equal(HttpStatusCode.OK, verification.StatusCode);
        var verified = (await verification.Content.ReadFromJsonAsync<GuardianIdentityDocumentDto>())!;
        Assert.Equal("Verified", verified.Status);
        Assert.NotNull(verified.VerifiedAtUtc);
        Assert.NotNull(verified.VerifiedByUserId);
        Assert.NotEqual(uploaded.Version, verified.Version);
        using (var stale = await UploadAsync(client, school.Director, path, uploaded.Version, ("pdf", "otro.pdf", PdfBytes)))
            Assert.Equal(HttpStatusCode.Conflict, stale.StatusCode);
        using var replacement = await UploadAsync(client, school.Director, path, verified.Version,
            ("front", "frente.png", PngBytes), ("back", "reverso.png", PngBytes));
        Assert.Equal(HttpStatusCode.OK, replacement.StatusCode);
        var replaced = (await replacement.Content.ReadFromJsonAsync<GuardianIdentityDocumentDto>())!;
        Assert.Equal("PendingReview", replaced.Status);
        Assert.Null(replaced.VerifiedByUserId);
        Assert.Null(replaced.VerifiedAtUtc);
        Assert.Equal(2, replaced.Files.Count);
        Assert.Equal(new[] { "Back", "Front" }, replaced.Files.Select(file => file.Slot).Order().ToArray());
        using (var oldDownload = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, $"{path}/files/{pdf.Id}"))
            Assert.Equal(HttpStatusCode.NotFound, oldDownload.StatusCode);
        using (var staleReview = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, path + "/verify", new { expectedVersion = verified.Version }))
            Assert.Equal(HttpStatusCode.Conflict, staleReview.StatusCode);

        var student = await EvaluationScenario.PostAsync<StudentDto>(client, school.Director, "/api/tenant/students",
            new CreateStudentRequest($"DOC-{Guid.NewGuid():N}"[..16], "Estudiante", "Documento", new DateOnly(2015, 1, 1)));
        await EvaluationScenario.PostAsync<StudentGuardianSummaryDto>(client, school.Director, $"/api/tenant/students/{student.Id}/guardians",
            new LinkStudentGuardianRequest(guardian.Id, "Tutor", true, false, true));
        using (var unlink = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Delete, $"/api/tenant/students/{student.Id}/guardians/{guardian.Id}"))
            Assert.Equal(HttpStatusCode.NoContent, unlink.StatusCode);
        Assert.Equal(replaced.Version, (await GetDocumentAsync(client, school.Director, path)).Version);

        await using var scope = factory.Services.CreateAsyncScope();
        using var tenant = scope.ServiceProvider.GetRequiredService<ITenantContextAccessor>().BeginScope(TenantScope(school.TenantId));
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var audit = await db.AuditLogs.Where(entry => entry.Action.StartsWith("guardian.identity_document")).ToListAsync();
        Assert.Equal(3, audit.Count);
        Assert.Equal(2, audit.Count(entry => entry.Action == "guardian.identity_document_replaced"));
        Assert.Single(audit, entry => entry.Action == "guardian.identity_document_verified");
        Assert.All(audit, entry =>
        {
            Assert.Equal(school.TenantId, entry.TenantId);
            Assert.NotNull(entry.ActorUserId);
            Assert.Equal("GuardianIdentityDocument", entry.ResourceType);
        });
        var auditText = string.Join(" ", audit.Select(entry => entry.Summary + entry.MetadataJson));
        Assert.DoesNotContain("cedula-privada.pdf", auditText);
        Assert.DoesNotContain("PRIVATE-IDENTITY-CONTENT", auditText);
        Assert.NotNull(guardian.Email);
        Assert.DoesNotContain(guardian.Email, auditText);
    }

    [Fact]
    public async Task Documents_EnforceDocumentPermissions_AndHideForeignGuardiansAndFiles()
    {
        await using var scenario = new EvaluationScenario(fixture);
        await using var originalFactory = new TestApiFactory(fixture.AppRoleConnectionString);
        await using var factory = ConfigureStorage(originalFactory);
        using var client = factory.CreateClient();
        var schoolA = await scenario.CreateSchoolAsync(client);
        var schoolB = await scenario.CreateSchoolAsync(client);
        var guardianA = await CreateGuardianAsync(client, schoolA.Director);
        var guardianB = await CreateGuardianAsync(client, schoolB.Director);
        var pathA = PathFor(guardianA.Id);
        using var upload = await UploadAsync(client, schoolA.Director, pathA, null, ("pdf", "identidad.pdf", PdfBytes));
        Assert.Equal(HttpStatusCode.OK, upload.StatusCode);
        var document = (await upload.Content.ReadFromJsonAsync<GuardianIdentityDocumentDto>())!;
        var file = Assert.Single(document.Files);
        foreach (var roleCode in new[] { SystemRoleCatalog.Teacher, SystemRoleCatalog.Guardian, SystemRoleCatalog.Principal })
        {
            var member = await CreateMemberAsync(factory, schoolA, roleCode);
            using var read = await EvaluationScenario.SendAsync(client, member, HttpMethod.Get, pathA);
            Assert.Equal(HttpStatusCode.Forbidden, read.StatusCode);
            using var binary = await EvaluationScenario.SendAsync(client, member, HttpMethod.Get, $"{pathA}/files/{file.Id}");
            Assert.Equal(HttpStatusCode.Forbidden, binary.StatusCode);
            using var write = await UploadAsync(client, member, pathA, document.Version, ("pdf", "identidad.pdf", PdfBytes));
            Assert.Equal(HttpStatusCode.Forbidden, write.StatusCode);
            using var verify = await EvaluationScenario.SendAsync(client, member, HttpMethod.Post, pathA + "/verify", new { expectedVersion = document.Version });
            Assert.Equal(HttpStatusCode.Forbidden, verify.StatusCode);
            if (roleCode == SystemRoleCatalog.Principal)
            {
                using var generic = await EvaluationScenario.SendAsync(client, member, HttpMethod.Get, $"/api/tenant/files/{file.Id}");
                Assert.Equal(HttpStatusCode.NotFound, generic.StatusCode);
            }
        }
        var reader = await CreateMemberAsync(factory, schoolA, null, [PermissionCatalog.InstitutionContextRead, PermissionCatalog.InstitutionDocumentsRead]);
        Assert.Equal(document.Version, (await GetDocumentAsync(client, reader, pathA)).Version);
        using (var download = await EvaluationScenario.SendAsync(client, reader, HttpMethod.Get, $"{pathA}/files/{file.Id}"))
        {
            Assert.Equal(HttpStatusCode.OK, download.StatusCode);
            Assert.Equal(PdfBytes, await download.Content.ReadAsByteArrayAsync());
        }
        using (var denied = await UploadAsync(client, reader, pathA, document.Version, ("pdf", "identidad.pdf", PdfBytes)))
            Assert.Equal(HttpStatusCode.Forbidden, denied.StatusCode);
        using (var deniedReview = await EvaluationScenario.SendAsync(client, reader, HttpMethod.Post, pathA + "/verify", new { expectedVersion = document.Version }))
            Assert.Equal(HttpStatusCode.Forbidden, deniedReview.StatusCode);
        var registrar = await CreateMemberAsync(factory, schoolA, SystemRoleCatalog.Registrar);
        using (var review = await EvaluationScenario.SendAsync(client, registrar, HttpMethod.Post, pathA + "/verify", new { expectedVersion = document.Version }))
            Assert.Equal(HttpStatusCode.OK, review.StatusCode);
        foreach (var path in new[] { pathA, $"{pathA}/files/{file.Id}", $"{PathFor(guardianB.Id)}/files/{file.Id}" })
        {
            using var foreign = await EvaluationScenario.SendAsync(client, schoolB.Director, HttpMethod.Get, path);
            Assert.Equal(HttpStatusCode.NotFound, foreign.StatusCode);
        }
        using (var foreignWrite = await UploadAsync(client, schoolB.Director, pathA, document.Version, ("pdf", "identidad.pdf", PdfBytes)))
            Assert.Equal(HttpStatusCode.NotFound, foreignWrite.StatusCode);
        await using var scope = factory.Services.CreateAsyncScope();
        using var tenant = scope.ServiceProvider.GetRequiredService<ITenantContextAccessor>().BeginScope(TenantScope(schoolB.TenantId));
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        Assert.Empty(await db.GuardianIdentityDocuments.IgnoreQueryFilters().ToListAsync());
        await AssertDatabaseIsolationAsync(schoolA.TenantId, schoolB.TenantId, guardianA.Id, guardianB.Id, file.Id);
    }

    private async Task AssertDatabaseIsolationAsync(Guid tenantA, Guid tenantB, Guid guardianA, Guid guardianB, Guid fileA)
    {
        await using var connection = new NpgsqlConnection(fixture.AppRoleConnectionString);
        await connection.OpenAsync();
        foreach (var (mode, tenantId, expectedCount) in new[]
        {
            ("tenant", tenantA.ToString(), 1L),
            ("tenant", tenantB.ToString(), 0L),
            ("platform", "", 0L)
        })
        {
            await using var tx = await connection.BeginTransactionAsync();
            await using var context = new NpgsqlCommand("SELECT set_config('app.current_tenant_id', @tenant, true), set_config('app.execution_mode', @mode, true)", connection, tx);
            context.Parameters.AddWithValue("tenant", tenantId);
            context.Parameters.AddWithValue("mode", mode);
            await context.ExecuteNonQueryAsync();
            await using var count = new NpgsqlCommand("SELECT count(*) FROM guardian_identity_documents WHERE guardian_id = @guardian", connection, tx);
            count.Parameters.AddWithValue("guardian", guardianA);
            Assert.Equal(expectedCount, await count.ExecuteScalarAsync());
            await tx.RollbackAsync();
        }

        foreach (var (insertTenant, guardian, expectedState) in new[]
        {
            (tenantB, guardianB, PostgresErrorCodes.InsufficientPrivilege),
            (tenantA, guardianB, PostgresErrorCodes.ForeignKeyViolation)
        })
        {
            await using var tx = await connection.BeginTransactionAsync();
            await using var context = new NpgsqlCommand("SELECT set_config('app.current_tenant_id', @tenant, true), set_config('app.execution_mode', 'tenant', true)", connection, tx);
            context.Parameters.AddWithValue("tenant", tenantA.ToString());
            await context.ExecuteNonQueryAsync();
            await using var insert = new NpgsqlCommand("""
                INSERT INTO guardian_identity_documents (id, tenant_id, guardian_id, pdf_file_id, revision, created_at_utc)
                VALUES (@id, @tenant, @guardian, @file, @revision, now())
                """, connection, tx);
            insert.Parameters.AddWithValue("id", Guid.NewGuid());
            insert.Parameters.AddWithValue("tenant", insertTenant);
            insert.Parameters.AddWithValue("guardian", guardian);
            insert.Parameters.AddWithValue("file", fileA);
            insert.Parameters.AddWithValue("revision", Guid.NewGuid());
            var error = await Assert.ThrowsAsync<PostgresException>(async () => await insert.ExecuteNonQueryAsync());
            Assert.Equal(expectedState, error.SqlState);
            await tx.RollbackAsync();
        }
    }

    [Fact]
    public async Task Documents_RejectPartialSpoofedAndOversizedFiles_WithoutChangingCurrentVersion()
    {
        await using var scenario = new EvaluationScenario(fixture);
        await using var originalFactory = new TestApiFactory(fixture.AppRoleConnectionString);
        await using var factory = ConfigureStorage(originalFactory);
        using var client = factory.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var guardian = await CreateGuardianAsync(client, school.Director);
        var path = PathFor(guardian.Id);
        using var valid = await UploadAsync(client, school.Director, path, null, ("pdf", "identidad.pdf", PdfBytes));
        Assert.Equal(HttpStatusCode.OK, valid.StatusCode);
        var document = (await valid.Content.ReadFromJsonAsync<GuardianIdentityDocumentDto>())!;
        var oversized = new byte[10 * 1024 * 1024 + 1];
        PdfBytes.CopyTo(oversized, 0);
        var baseline = await StorageSnapshotAsync(factory, school.TenantId);
        foreach (var files in new (string, string, byte[])[][]
        {
            [],
            [("front", "frente.png", PngBytes)],
            [("front", "frente.png", PngBytes), ("back", "reverso.png", PdfBytes)],
            [("pdf", "falso.pdf", PngBytes)],
            [("pdf", "enorme.pdf", oversized)],
            [("pdf", "identidad.pdf", PdfBytes), ("front", "frente.png", PngBytes), ("back", "reverso.png", PngBytes)]
        })
        {
            using var invalid = await UploadAsync(client, school.Director, path, document.Version, files);
            Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
            Assert.Equal("application/problem+json", invalid.Content.Headers.ContentType!.MediaType);
            Assert.Equal(document.Version, (await GetDocumentAsync(client, school.Director, path)).Version);
            var after = await StorageSnapshotAsync(factory, school.TenantId);
            Assert.Equal(baseline.Files, after.Files);
            Assert.Equal(baseline.Blobs, after.Blobs);
        }
    }

    private async Task<(Guid[] Files, string[] Blobs)> StorageSnapshotAsync(WebApplicationFactory<Program> factory, Guid tenantId)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        using var tenant = scope.ServiceProvider.GetRequiredService<ITenantContextAccessor>().BeginScope(TenantScope(tenantId));
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var ids = await db.StoredFiles.AsNoTracking().OrderBy(file => file.Id).Select(file => file.Id).ToArrayAsync();
        var storage = scope.ServiceProvider.GetRequiredService<IAmazonS3>();
        var listed = await storage.ListObjectsV2Async(new ListObjectsV2Request
        {
            BucketName = fixture.StorageBucketName,
            Prefix = $"tenants/{tenantId:N}/"
        });
        return (ids, (listed.S3Objects ?? []).Select(item => item.Key).Order(StringComparer.Ordinal).ToArray());
    }

    private WebApplicationFactory<Program> ConfigureStorage(TestApiFactory factory) => factory.WithWebHostBuilder(builder =>
        builder.ConfigureServices(services => services.PostConfigure<FileStorageOptions>(options =>
        {
            options.ServiceUrl = fixture.StorageServiceUrl;
            options.AccessKey = fixture.StorageAccessKey;
            options.SecretKey = fixture.StorageSecretKey;
            options.BucketName = fixture.StorageBucketName;
        })));

    private static Task<GuardianDto> CreateGuardianAsync(HttpClient client, EvaluationScenario.Actor actor) =>
        EvaluationScenario.PostAsync<GuardianDto>(client, actor, "/api/tenant/students/guardians",
            new CreateGuardianRequest("Responsable de prueba", $"doc-{Guid.NewGuid():N}@example.test", null));

    private static async Task<GuardianIdentityDocumentDto> GetDocumentAsync(HttpClient client, EvaluationScenario.Actor actor, string path)
    {
        using var response = await EvaluationScenario.SendAsync(client, actor, HttpMethod.Get, path);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<GuardianIdentityDocumentDto>())!;
    }

    private static async Task<HttpResponseMessage> UploadAsync(HttpClient client, EvaluationScenario.Actor actor,
        string path, Guid? version, params (string Field, string Name, byte[] Content)[] files)
    {
        using var request = new HttpRequestMessage(HttpMethod.Put, path);
        request.Headers.Add("X-Forwarded-Host", actor.Host);
        request.Headers.Add(TestOidcAuthHandler.SubjectHeader, actor.Subject);
        request.Headers.Add(TestOidcAuthHandler.EmailHeader, actor.Email);
        var form = new MultipartFormDataContent();
        request.Content = form;
        if (version is not null) form.Add(new StringContent(version.ToString()!), "expectedVersion");
        foreach (var file in files) form.Add(new ByteArrayContent(file.Content), file.Field, file.Name);
        return await client.SendAsync(request);
    }

    private static ExecutionScopeContext TenantScope(Guid tenantId) => ExecutionScopeContext.Anonymous with
    {
        HostKind = TenantHostKind.Institution,
        TenantId = tenantId,
        ExecutionMode = DatabaseExecutionMode.Tenant
    };

    private static async Task<EvaluationScenario.Actor> CreateMemberAsync(WebApplicationFactory<Program> factory,
        EvaluationScenario.School school, string? roleCode, string[]? customPermissions = null)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        using var tenant = scope.ServiceProvider.GetRequiredService<ITenantContextAccessor>().BeginScope(TenantScope(school.TenantId));
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var role = roleCode is not null
            ? await db.InstitutionRoles.SingleAsync(item => item.Code == roleCode)
            : InstitutionRole.Create(school.TenantId, $"doc-{Guid.NewGuid():N}", "Lectura documental", "Prueba de permisos separados", false, customPermissions!).Value;
        if (roleCode is null) db.InstitutionRoles.Add(role);
        var subject = $"doc-member-{Guid.NewGuid():N}";
        var email = $"{subject}@example.test";
        var user = UserAccount.Create(subject, TestOidcAuthHandler.Issuer, email, "Miembro documental").Value;
        db.Users.Add(user);
        db.TenantMemberships.Add(TenantMembership.Create(school.TenantId, user.Id, [role]).Value);
        await db.SaveChangesAsync();
        return new EvaluationScenario.Actor(subject, email, school.Director.Host);
    }

    private sealed class InterruptedStorage(Exception failure, bool failCleanup, CancellationTokenSource? cancellation) : IFileStorage
    {
        public string? UploadedKey { get; private set; }
        public List<string> DeletedKeys { get; } = [];
        public HashSet<string> PersistedKeys { get; } = [];
        public CancellationToken CleanupToken { get; private set; }

        public Task UploadAsync(string storageKey, Stream content, string contentType, CancellationToken cancellationToken = default)
        {
            UploadedKey = storageKey;
            PersistedKeys.Add(storageKey);
            cancellation?.Cancel();
            return Task.FromException(failure);
        }

        public Task<Stream> DownloadAsync(string storageKey, CancellationToken cancellationToken = default) =>
            throw new InvalidOperationException("La prueba no debe descargar el objeto incompleto.");

        public Task DeleteAsync(string storageKey, CancellationToken cancellationToken = default)
        {
            DeletedKeys.Add(storageKey);
            CleanupToken = cancellationToken;
            if (failCleanup) return Task.FromException(new IOException("Fallo de limpieza simulado"));
            PersistedKeys.Remove(storageKey);
            return Task.CompletedTask;
        }
    }
}
