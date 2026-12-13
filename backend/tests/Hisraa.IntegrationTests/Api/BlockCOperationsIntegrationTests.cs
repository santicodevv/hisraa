using System.Net;
using System.Net.Http.Json;
using System.Text;
using Amazon.S3;
using Amazon.S3.Model;
using Hisraa.Api.Contracts;
using Hisraa.IntegrationTests.Evaluation;
using Hisraa.IntegrationTests.Infrastructure;
using Hisraa.Modules.Common.Persistence;
using Hisraa.Modules.Modules.Academic.Contracts;
using Hisraa.Modules.Modules.Enrollments.Contracts;
using Hisraa.Modules.Modules.Files.Contracts;
using Hisraa.Modules.Modules.Students.Contracts;
using Hisraa.Modules.Modules.Tenants.Contracts;
using Hisraa.SharedKernel.Tenancy;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;

namespace Hisraa.IntegrationTests.Api;

[Collection(PostgresDatabaseCollection.Name)]
public sealed class BlockCOperationsIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    private static readonly byte[] PdfBytes = Encoding.ASCII.GetBytes("%PDF-1.7\nPRIVATE-STUDENT-DOCUMENT\n%%EOF\n");
    private static readonly byte[] PngBytes = [137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0];
    private static readonly byte[] WideLogoPng = LogoPng(512, 128);
    private static readonly byte[] SquareLogoPng = LogoPng(256, 256);

    /// <summary>PNG mínimo con cabecera IHDR, suficiente para validar medidas del logo.</summary>
    private static byte[] LogoPng(int width, int height)
    {
        var data = new byte[33];
        byte[] signature = [137, 80, 78, 71, 13, 10, 26, 10];
        signature.CopyTo(data, 0);
        System.Buffers.Binary.BinaryPrimitives.WriteUInt32BigEndian(data.AsSpan(8), 13);
        "IHDR"u8.CopyTo(data.AsSpan(12));
        System.Buffers.Binary.BinaryPrimitives.WriteUInt32BigEndian(data.AsSpan(16), (uint)width);
        System.Buffers.Binary.BinaryPrimitives.WriteUInt32BigEndian(data.AsSpan(20), (uint)height);
        return data;
    }

    [Fact]
    public async Task AcademicPeriods_ValidateCompleteEffectiveCalendar_AndPreserveItOnInvalidUpdates()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var path = PeriodsPath(school.YearId);
        using (var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put, path, new UpsertAcademicPeriodsRequest(Periods())))
        {
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            var saved = Assert.IsType<List<AcademicPeriodDto>>(await response.Content.ReadFromJsonAsync<List<AcademicPeriodDto>>());
            Assert.Equal(new[] { "P1", "P2", "P3", "P4" }, saved.Select(x => x.Code));
        }
        var baseline = await GetPeriodsAsync(client, school);
        UpsertAcademicPeriodItem[][] invalid =
        [
            [Periods()[0] with { EndDate = new DateOnly(2026, 11, 15) }],
            [Periods()[0] with { StartDate = new DateOnly(2026, 8, 1) }],
            [Periods()[0] with { EndDate = new DateOnly(2026, 8, 20) }],
            [Periods()[0] with { Code = "P9" }],
            [Periods()[0] with { SequenceOrder = 9 }],
            [Periods()[0], Periods()[0]],
            [Periods()[0] with { Code = null! }],
            [Periods()[0], Periods()[1] with { StartDate = new DateOnly(2026, 10, 1) }]
        ];
        foreach (var periods in invalid)
        {
            using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put, path, new UpsertAcademicPeriodsRequest(periods));
            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
            Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
            Assert.Equal(baseline, await GetPeriodsAsync(client, school));
        }
    }

    [Fact]
    public async Task AcademicPeriods_RespectClosedYears_AndCrossTenantRls()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var first = await scenario.CreateSchoolAsync(client);
        var second = await scenario.CreateSchoolAsync(client);
        using (var saved = await EvaluationScenario.SendAsync(client, first.Director, HttpMethod.Put, PeriodsPath(first.YearId), new UpsertAcademicPeriodsRequest(Periods())))
            Assert.Equal(HttpStatusCode.OK, saved.StatusCode);
        foreach (var method in new[] { HttpMethod.Get, HttpMethod.Put })
        {
            using var foreign = await EvaluationScenario.SendAsync(client, second.Director, method, PeriodsPath(first.YearId),
                method == HttpMethod.Put ? new UpsertAcademicPeriodsRequest(Periods()) : null);
            Assert.Equal(HttpStatusCode.NotFound, foreign.StatusCode);
        }
        await AssertRowIsolationAsync("academic_periods", "academic_year_id", first.YearId, first.TenantId, second.TenantId, 4);
        using (var closed = await EvaluationScenario.SendAsync(client, first.Director, HttpMethod.Post, $"/api/tenant/academic/years/{first.YearId}/close"))
            Assert.Equal(HttpStatusCode.NoContent, closed.StatusCode);
        using var update = await EvaluationScenario.SendAsync(client, first.Director, HttpMethod.Put, PeriodsPath(first.YearId), new UpsertAcademicPeriodsRequest(Periods()));
        Assert.Equal(HttpStatusCode.Conflict, update.StatusCode);
        Assert.Equal(4, (await GetPeriodsAsync(client, first)).Count);
    }

    [Fact]
    public async Task StudentDocuments_UsePrivateStorage_AndSupportReviewReplacementAndWaiver()
    {
        await using var scenario = new EvaluationScenario(fixture);
        await using var original = new TestApiFactory(fixture.AppRoleConnectionString);
        await using var factory = ConfigureStorage(original);
        using var client = factory.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var student = await GetStudentAsync(client, school);
        var requirement = await CreateRequirementAsync(client, school, "PRIVATE_RECORD");
        var path = DocumentPath(student.Id, requirement.Id);
        using var upload = await UploadAsync(client, school.Director, HttpMethod.Put, path, "record.pdf", PdfBytes);
        Assert.Equal(HttpStatusCode.OK, upload.StatusCode);
        var uploaded = Assert.IsType<StudentDocumentChecklistItemDto>(await upload.Content.ReadFromJsonAsync<StudentDocumentChecklistItemDto>());
        Assert.Equal("Uploaded", uploaded.Status);
        Assert.NotNull(uploaded.StoredFileId);
        var filePath = $"/api/tenant/students/{student.Id}/documents/submissions/{uploaded.SubmissionId}/file";
        using (var download = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, filePath))
        {
            Assert.Equal(HttpStatusCode.OK, download.StatusCode);
            Assert.Equal(PdfBytes, await download.Content.ReadAsByteArrayAsync());
            Assert.Contains("no-store", download.Headers.CacheControl!.ToString());
            Assert.Equal("application/pdf", download.Content.Headers.ContentType?.MediaType);
            Assert.Equal("sandbox", Assert.Single(download.Headers.GetValues("Content-Security-Policy")));
        }
        await AssertBlobPrivateAsync(factory, school.TenantId, uploaded.StoredFileId.Value);
        var verified = await ReviewAsync(client, school, path, "Verify", uploaded.Revision);
        Assert.Equal("Verified", verified.Status);
        Assert.NotNull(verified.ReviewedAtUtc);
        using (var stale = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, path + "/review", new ReviewStudentDocumentRequest("Reject", "Documento ilegible", ExpectedRevision: uploaded.Revision)))
            Assert.Equal(HttpStatusCode.Conflict, stale.StatusCode);
        var rejected = await ReviewAsync(client, school, path, "Reject", verified.Revision, "Documento ilegible");
        Assert.Equal("Rejected", rejected.Status);
        using var replacement = await UploadAsync(client, school.Director, HttpMethod.Put, path, "reemplazo.pdf", PdfBytes);
        Assert.Equal(HttpStatusCode.OK, replacement.StatusCode);
        var replaced = Assert.IsType<StudentDocumentChecklistItemDto>(await replacement.Content.ReadFromJsonAsync<StudentDocumentChecklistItemDto>());
        Assert.Equal("Uploaded", replaced.Status);
        Assert.Null(replaced.ReviewedAtUtc);
        Assert.NotEqual(uploaded.StoredFileId, replaced.StoredFileId);
        var waived = await ReviewAsync(client, school, path, "Waive", replaced.Revision, "Exoneración de prueba");
        Assert.Equal("Waived", waived.Status);
        var missingRequirement = await CreateRequirementAsync(client, school, "WAIVED_RECORD");
        var missingWaived = await ReviewAsync(client, school, DocumentPath(student.Id, missingRequirement.Id), "Waive", null, "Exención documental");
        Assert.Equal("Waived", missingWaived.Status);
        Assert.Null(missingWaived.StoredFileId);
        using var checklistResponse = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, $"/api/tenant/students/{student.Id}/documents");
        var checklist = Assert.IsType<StudentDocumentChecklistDto>(await checklistResponse.Content.ReadFromJsonAsync<StudentDocumentChecklistDto>());
        Assert.Contains(checklist.Items, x => x.RequirementId == requirement.Id && x.Status == "Waived");
        Assert.Contains(checklist.Items, x => x.RequirementId == missingRequirement.Id && x.Status == "Waived");
    }

    [Fact]
    public async Task StudentDocuments_ValidateEnrollmentOwnershipBeforeStorage_AndResolveAnnualReviewConsistently()
    {
        await using var scenario = new EvaluationScenario(fixture);
        await using var original = new TestApiFactory(fixture.AppRoleConnectionString);
        await using var factory = ConfigureStorage(original);
        using var client = factory.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var student = await GetStudentAsync(client, school);
        var other = await EvaluationScenario.PostAsync<StudentDto>(client, school.Director, "/api/tenant/students",
            new CreateStudentRequest("OTHER-DOC", "Otra", "Estudiante", new DateOnly(2010, 1, 1)));
        var otherEnrollment = await EvaluationScenario.PostAsync<StudentEnrollmentDto>(client, school.Director, "/api/tenant/enrollments", new EnrollStudentRequest(other.Id, school.SectionId));
        var requirement = await CreateRequirementAsync(client, school, "ANNUAL_RECORD", "AnnualEnrollment");
        var path = DocumentPath(student.Id, requirement.Id);
        var before = await CountBlobsAsync(factory, school.TenantId);
        using (var wrong = await UploadAsync(client, school.Director, HttpMethod.Put, path, "wrong.pdf", PdfBytes, otherEnrollment.Id))
            Assert.Equal(HttpStatusCode.NotFound, wrong.StatusCode);
        Assert.Equal(before, await CountBlobsAsync(factory, school.TenantId));
        using (var wrongReview = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, path + "/review", new ReviewStudentDocumentRequest("Waive", EnrollmentId: otherEnrollment.Id)))
            Assert.Equal(HttpStatusCode.NotFound, wrongReview.StatusCode);
        using (var missingStudent = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, DocumentPath(Guid.NewGuid(), requirement.Id) + "/review", new ReviewStudentDocumentRequest("Waive")))
            Assert.Equal(HttpStatusCode.NotFound, missingStudent.StatusCode);
        using var valid = await UploadAsync(client, school.Director, HttpMethod.Put, path, "annual.pdf", PdfBytes, school.EnrollmentId);
        Assert.Equal(HttpStatusCode.OK, valid.StatusCode);
        var uploaded = Assert.IsType<StudentDocumentChecklistItemDto>(await valid.Content.ReadFromJsonAsync<StudentDocumentChecklistItemDto>());
        var verified = await ReviewAsync(client, school, path, "Verify", uploaded.Revision);
        Assert.Equal(school.EnrollmentId, verified.EnrollmentId);
        Assert.Equal("Verified", verified.Status);
    }

    [Fact]
    public async Task StudentDocuments_AreIsolatedAcrossTenants_AtApiStorageAndDatabaseBoundaries()
    {
        await using var scenario = new EvaluationScenario(fixture);
        await using var original = new TestApiFactory(fixture.AppRoleConnectionString);
        await using var factory = ConfigureStorage(original);
        using var client = factory.CreateClient();
        var first = await scenario.CreateSchoolAsync(client);
        var second = await scenario.CreateSchoolAsync(client);
        var student = await GetStudentAsync(client, first);
        var requirement = await CreateRequirementAsync(client, first, "TENANT_PRIVATE");
        var secondRequirement = await CreateRequirementAsync(client, second, "TENANT_PRIVATE");
        using var upload = await UploadAsync(client, first.Director, HttpMethod.Put, DocumentPath(student.Id, requirement.Id), "private.pdf", PdfBytes);
        Assert.Equal(HttpStatusCode.OK, upload.StatusCode);
        var item = Assert.IsType<StudentDocumentChecklistItemDto>(await upload.Content.ReadFromJsonAsync<StudentDocumentChecklistItemDto>());
        foreach (var path in new[]
        {
            $"/api/tenant/students/{student.Id}/documents",
            $"/api/tenant/students/{student.Id}/documents/submissions/{item.SubmissionId}/file",
            $"/api/tenant/files/{item.StoredFileId}"
        })
        {
            using var foreign = await EvaluationScenario.SendAsync(client, second.Director, HttpMethod.Get, path);
            Assert.Equal(HttpStatusCode.NotFound, foreign.StatusCode);
        }
        using (var foreignUpload = await UploadAsync(client, second.Director, HttpMethod.Put, DocumentPath(student.Id, secondRequirement.Id), "private.pdf", PdfBytes))
            Assert.Equal(HttpStatusCode.NotFound, foreignUpload.StatusCode);
        using (var foreignWaive = await EvaluationScenario.SendAsync(client, second.Director, HttpMethod.Post, DocumentPath(student.Id, secondRequirement.Id) + "/review", new ReviewStudentDocumentRequest("Waive")))
            Assert.Equal(HttpStatusCode.NotFound, foreignWaive.StatusCode);
        await AssertRowIsolationAsync("student_document_submissions", "id", item.SubmissionId!.Value, first.TenantId, second.TenantId, 1);
        await AssertRowIsolationAsync("enrollment_document_requirements", "id", requirement.Id, first.TenantId, second.TenantId, 1);
    }

    [Fact]
    public async Task InstitutionLogo_UploadDownloadReplacementAndDelete_StayWithinTheCurrentTenant()
    {
        await using var scenario = new EvaluationScenario(fixture);
        await using var original = new TestApiFactory(fixture.AppRoleConnectionString);
        await using var factory = ConfigureStorage(original);
        using var client = factory.CreateClient();
        var first = await scenario.CreateSchoolAsync(client);
        var second = await scenario.CreateSchoolAsync(client);
        const string path = "/api/tenant/settings/logo";
        using var upload = await UploadAsync(client, first.Director, HttpMethod.Post, path, "escudo.png", WideLogoPng);
        Assert.Equal(HttpStatusCode.OK, upload.StatusCode);
        var settings = Assert.IsType<TenantSettingsProfileDto>(await upload.Content.ReadFromJsonAsync<TenantSettingsProfileDto>());
        Assert.StartsWith("/api/bff/tenant/settings/logo?v=", settings.LogoUrl);
        using (var download = await EvaluationScenario.SendAsync(client, first.Director, HttpMethod.Get, path))
        {
            Assert.Equal(HttpStatusCode.OK, download.StatusCode);
            Assert.Equal(WideLogoPng, await download.Content.ReadAsByteArrayAsync());
            Assert.Equal("image/png", download.Content.Headers.ContentType?.MediaType);
            Assert.True(download.Headers.CacheControl?.Private);
        }
        using (var foreign = await EvaluationScenario.SendAsync(client, second.Director, HttpMethod.Get, path))
            Assert.Equal(HttpStatusCode.NotFound, foreign.StatusCode);
        using (var spoofed = await EvaluationScenario.SendAsync(client, first.Director with { Host = second.Director.Host }, HttpMethod.Delete, path))
            Assert.Equal(HttpStatusCode.Forbidden, spoofed.StatusCode);
        using (var invalid = await UploadAsync(client, first.Director, HttpMethod.Post, path, "fake.png", PdfBytes))
            Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
        using (var wrongShape = await UploadAsync(client, first.Director, HttpMethod.Post, path, "cuadrado.png", SquareLogoPng))
            Assert.Equal(HttpStatusCode.BadRequest, wrongShape.StatusCode);
        using var replacement = await UploadAsync(client, first.Director, HttpMethod.Post, path, "otro.png", WideLogoPng);
        Assert.Equal(HttpStatusCode.OK, replacement.StatusCode);
        var replaced = Assert.IsType<TenantSettingsProfileDto>(await replacement.Content.ReadFromJsonAsync<TenantSettingsProfileDto>());
        Assert.NotEqual(settings.LogoUrl, replaced.LogoUrl);
        using (var deleted = await EvaluationScenario.SendAsync(client, first.Director, HttpMethod.Delete, path))
        {
            Assert.Equal(HttpStatusCode.OK, deleted.StatusCode);
            var removed = Assert.IsType<TenantSettingsProfileDto>(await deleted.Content.ReadFromJsonAsync<TenantSettingsProfileDto>());
            Assert.Empty(removed.LogoUrl);
        }
        using var missing = await EvaluationScenario.SendAsync(client, first.Director, HttpMethod.Get, path);
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
    }

    [Fact]
    public async Task InstitutionCompactLogo_RequiresSquareImage_AndStaysWithinTheCurrentTenant()
    {
        await using var scenario = new EvaluationScenario(fixture);
        await using var original = new TestApiFactory(fixture.AppRoleConnectionString);
        await using var factory = ConfigureStorage(original);
        using var client = factory.CreateClient();
        var first = await scenario.CreateSchoolAsync(client);
        var second = await scenario.CreateSchoolAsync(client);
        const string path = "/api/tenant/settings/logo/compact";

        using (var wrongShape = await UploadAsync(client, first.Director, HttpMethod.Post, path, "ancho.png", WideLogoPng))
            Assert.Equal(HttpStatusCode.BadRequest, wrongShape.StatusCode);

        using var upload = await UploadAsync(client, first.Director, HttpMethod.Post, path, "simbolo.png", SquareLogoPng);
        Assert.Equal(HttpStatusCode.OK, upload.StatusCode);
        var settings = Assert.IsType<TenantSettingsProfileDto>(await upload.Content.ReadFromJsonAsync<TenantSettingsProfileDto>());
        Assert.StartsWith("/api/bff/tenant/settings/logo/compact?v=", settings.CompactLogoUrl);
        Assert.Empty(settings.LogoUrl);

        using (var download = await EvaluationScenario.SendAsync(client, first.Director, HttpMethod.Get, path))
        {
            Assert.Equal(HttpStatusCode.OK, download.StatusCode);
            Assert.Equal(SquareLogoPng, await download.Content.ReadAsByteArrayAsync());
        }
        using (var foreign = await EvaluationScenario.SendAsync(client, second.Director, HttpMethod.Get, path))
            Assert.Equal(HttpStatusCode.NotFound, foreign.StatusCode);
        using (var spoofed = await EvaluationScenario.SendAsync(client, first.Director with { Host = second.Director.Host }, HttpMethod.Delete, path))
            Assert.Equal(HttpStatusCode.Forbidden, spoofed.StatusCode);

        using (var deleted = await EvaluationScenario.SendAsync(client, first.Director, HttpMethod.Delete, path))
        {
            Assert.Equal(HttpStatusCode.OK, deleted.StatusCode);
            var removed = Assert.IsType<TenantSettingsProfileDto>(await deleted.Content.ReadFromJsonAsync<TenantSettingsProfileDto>());
            Assert.Empty(removed.CompactLogoUrl);
        }
        using var missing = await EvaluationScenario.SendAsync(client, first.Director, HttpMethod.Get, path);
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
    }

    private static UpsertAcademicPeriodItem[] Periods() =>
    [
        new("P1", "Período 1", new DateOnly(2026, 8, 24), new DateOnly(2026, 10, 30), 1),
        new("P2", "Período 2", new DateOnly(2026, 11, 1), new DateOnly(2027, 1, 20), 2),
        new("P3", "Período 3", new DateOnly(2027, 1, 21), new DateOnly(2027, 3, 30), 3),
        new("P4", "Período 4", new DateOnly(2027, 4, 1), new DateOnly(2027, 6, 25), 4)
    ];
    private static string PeriodsPath(Guid yearId) => $"/api/tenant/academic/years/{yearId}/periods";
    private static string DocumentPath(Guid studentId, Guid requirementId) => $"/api/tenant/students/{studentId}/documents/{requirementId}";
    private static async Task<List<AcademicPeriodDto>> GetPeriodsAsync(HttpClient client, EvaluationScenario.School school)
    {
        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, PeriodsPath(school.YearId));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return Assert.IsType<List<AcademicPeriodDto>>(await response.Content.ReadFromJsonAsync<List<AcademicPeriodDto>>());
    }
    private static async Task<StudentDto> GetStudentAsync(HttpClient client, EvaluationScenario.School school)
    {
        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, "/api/tenant/students");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return Assert.Single(Assert.IsType<List<StudentDto>>(await response.Content.ReadFromJsonAsync<List<StudentDto>>()));
    }
    private static Task<DocumentRequirementDto> CreateRequirementAsync(HttpClient client, EvaluationScenario.School school, string code, string scope = "StudentPermanent") =>
        EvaluationScenario.PostAsync<DocumentRequirementDto>(client, school.Director, "/api/tenant/students/document-requirements", new UpsertDocumentRequirementRequest(code, "Documento de prueba", Scope: scope));
    private static async Task<StudentDocumentChecklistItemDto> ReviewAsync(HttpClient client, EvaluationScenario.School school, string path, string decision, Guid? revision, string? notes = null)
    {
        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, path + "/review", new ReviewStudentDocumentRequest(decision, notes, ExpectedRevision: revision));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return Assert.IsType<StudentDocumentChecklistItemDto>(await response.Content.ReadFromJsonAsync<StudentDocumentChecklistItemDto>());
    }
    private static async Task<HttpResponseMessage> UploadAsync(HttpClient client, EvaluationScenario.Actor actor, HttpMethod method, string path, string name, byte[] bytes, Guid? enrollmentId = null)
    {
        using var request = new HttpRequestMessage(method, path);
        request.Headers.Add("X-Forwarded-Host", actor.Host);
        request.Headers.Add(TestOidcAuthHandler.SubjectHeader, actor.Subject);
        request.Headers.Add(TestOidcAuthHandler.EmailHeader, actor.Email);
        request.Content = new MultipartFormDataContent { { new ByteArrayContent(bytes), "file", name } };
        if (enrollmentId.HasValue) ((MultipartFormDataContent)request.Content).Add(new StringContent(enrollmentId.Value.ToString()), "enrollmentId");
        return await client.SendAsync(request);
    }
    private WebApplicationFactory<Program> ConfigureStorage(TestApiFactory factory) => factory.WithWebHostBuilder(builder =>
        builder.ConfigureServices(services => services.PostConfigure<FileStorageOptions>(options =>
        {
            options.ServiceUrl = fixture.StorageServiceUrl;
            options.AccessKey = fixture.StorageAccessKey;
            options.SecretKey = fixture.StorageSecretKey;
            options.BucketName = fixture.StorageBucketName;
        })));
    private static ExecutionScopeContext TenantScope(Guid tenantId) => ExecutionScopeContext.Anonymous with
    {
        HostKind = TenantHostKind.Institution,
        TenantId = tenantId,
        ExecutionMode = DatabaseExecutionMode.Tenant
    };
    private async Task<int> CountBlobsAsync(WebApplicationFactory<Program> factory, Guid tenantId)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        var s3 = scope.ServiceProvider.GetRequiredService<IAmazonS3>();
        var response = await s3.ListObjectsV2Async(new ListObjectsV2Request { BucketName = fixture.StorageBucketName, Prefix = $"tenants/{tenantId:N}/" });
        return response.S3Objects?.Count ?? 0;
    }
    private async Task AssertBlobPrivateAsync(WebApplicationFactory<Program> factory, Guid tenantId, Guid fileId)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        using var tenant = scope.ServiceProvider.GetRequiredService<ITenantContextAccessor>().BeginScope(TenantScope(tenantId));
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var key = await db.StoredFiles.Where(x => x.Id == fileId).Select(x => x.StorageKey).SingleAsync();
        using var anonymous = new HttpClient();
        using var denied = await anonymous.GetAsync($"{fixture.StorageServiceUrl.TrimEnd('/')}/{fixture.StorageBucketName}/{key}");
        Assert.Equal(HttpStatusCode.Forbidden, denied.StatusCode);
    }
    private async Task AssertRowIsolationAsync(string table, string column, Guid id, Guid first, Guid second, long expected)
    {
        await using var connection = new NpgsqlConnection(fixture.AppRoleConnectionString);
        await connection.OpenAsync();
        foreach (var context in new[] { (Tenant: first.ToString(), Mode: "tenant", Count: expected), (Tenant: second.ToString(), Mode: "tenant", Count: 0L), (Tenant: "", Mode: "platform", Count: 0L) })
        {
            await using var transaction = await connection.BeginTransactionAsync();
            await using var config = new NpgsqlCommand("SELECT set_config('app.current_tenant_id', @tenant, true), set_config('app.execution_mode', @mode, true)", connection, transaction);
            config.Parameters.AddWithValue("tenant", context.Tenant);
            config.Parameters.AddWithValue("mode", context.Mode);
            await config.ExecuteNonQueryAsync();
            await using var query = new NpgsqlCommand($"SELECT count(*) FROM {table} WHERE {column} = @id", connection, transaction);
            query.Parameters.AddWithValue("id", id);
            Assert.Equal(context.Count, await query.ExecuteScalarAsync());
            await transaction.RollbackAsync();
        }
    }
}
