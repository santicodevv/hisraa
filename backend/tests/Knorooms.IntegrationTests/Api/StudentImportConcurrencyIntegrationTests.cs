using System.Diagnostics;
using System.Net;
using System.Net.Http.Json;
using Knorooms.Api.Contracts;
using Knorooms.IntegrationTests.Evaluation;
using Knorooms.IntegrationTests.Infrastructure;
using Knorooms.Modules.Modules.Enrollments.Contracts;
using Knorooms.Modules.Modules.Students.Contracts;
using Npgsql;

namespace Knorooms.IntegrationTests.Api;

[Collection(PostgresDatabaseCollection.Name)]
public sealed class StudentImportConcurrencyIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    [Fact]
    public async Task ConcurrentImports_RespectTheLastSeat_AndReportTheRejectedRow()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        await SetCapacityAsync(client, school, 2);
        await using var gate = await HoldTenantLockAsync(school.TenantId);

        var first = ImportAsync(client, school, "CSV-FIRST");
        var second = ImportAsync(client, school, "CSV-SECOND");
        try
        {
            await WaitForWaitersAsync(gate, 2);
        }
        finally
        {
            await gate.CommitAsync();
        }

        var results = await Task.WhenAll(first, second);
        Assert.Equal(1, results.Sum(x => x.ImportedCount));
        Assert.Equal(1, results.Sum(x => x.EnrolledCount));
        Assert.Equal(1, results.Sum(x => x.ErrorCount));
        Assert.Contains("Sin cupo", Assert.Single(results.Single(x => x.ErrorCount == 1).Rows).Message);
        Assert.Equal(2, await CountEnrollmentsAsync(client, school));
    }

    [Fact]
    public async Task ImportQueuedAfterIndividualEnrollment_RechecksTheSeatAfterAcquiringTheLock()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        await SetCapacityAsync(client, school, 2);
        var student = await EvaluationScenario.PostAsync<StudentDto>(client, school.Director, "/api/tenant/students",
            new CreateStudentRequest("SINGLE-ENROLL", "Ana", "Prueba", new DateOnly(2010, 1, 1), null));
        await using var gate = await HoldTenantLockAsync(school.TenantId);

        var individual = EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, "/api/tenant/enrollments",
            new EnrollStudentRequest(student.Id, school.SectionId));
        Task<BulkStudentImportResultDto>? import = null;
        try
        {
            await WaitForWaitersAsync(gate, 1);
            import = ImportAsync(client, school, "CSV-AFTER-ENROLL");
            await WaitForWaitersAsync(gate, 2);
        }
        finally
        {
            await gate.CommitAsync();
        }

        using var response = await individual;
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var result = await import!;
        Assert.Equal(0, result.ImportedCount);
        Assert.Equal(1, result.ErrorCount);
        Assert.Equal(2, await CountEnrollmentsAsync(client, school));
    }

    [Fact]
    public async Task ConcurrentImports_WithTheSameCode_ReturnRowErrorsInsteadOfUniqueConstraintFailures()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        await using var gate = await HoldTenantLockAsync(school.TenantId);

        var first = ImportAsync(client, school, "SAME-CODE");
        var second = ImportAsync(client, school, "SAME-CODE");
        try
        {
            await WaitForWaitersAsync(gate, 2);
        }
        finally
        {
            await gate.CommitAsync();
        }

        var results = await Task.WhenAll(first, second);
        Assert.Equal(1, results.Sum(x => x.ImportedCount));
        Assert.Equal(1, results.Sum(x => x.ErrorCount));
        Assert.Contains("ya existe", Assert.Single(results.Single(x => x.ErrorCount == 1).Rows).Message);
    }

    [Fact]
    public async Task IndividualCreationQueuedAfterImport_RechecksTheStudentCode()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        await using var gate = await HoldTenantLockAsync(school.TenantId);

        var import = ImportAsync(client, school, "IMPORT-AND-SINGLE");
        Task<HttpResponseMessage>? individual = null;
        try
        {
            await WaitForWaitersAsync(gate, 1);
            individual = EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, "/api/tenant/students",
                new CreateStudentRequest("IMPORT-AND-SINGLE", "Ana", "Prueba", new DateOnly(2010, 1, 1), null));
            await WaitForWaitersAsync(gate, 2);
        }
        finally
        {
            await gate.CommitAsync();
        }

        Assert.Equal(1, (await import).ImportedCount);
        using var response = await individual!;
        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task ImportQueuedAfterYearClosure_RechecksTheYearBeforeWriting()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        await using var gate = await HoldTenantLockAsync(school.TenantId);

        var closing = EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post,
            $"/api/tenant/academic/years/{school.YearId}/close");
        Task<HttpResponseMessage>? import = null;
        try
        {
            await WaitForWaitersAsync(gate, 1);
            import = EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, "/api/tenant/students/import-csv",
                ImportRequest(school, "AFTER-CLOSE"));
            await WaitForWaitersAsync(gate, 2);
        }
        finally
        {
            await gate.CommitAsync();
        }

        using var closed = await closing;
        Assert.Equal(HttpStatusCode.NoContent, closed.StatusCode);
        using var response = await import!;
        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        using var studentsResponse = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, "/api/tenant/students/overview");
        var overview = Assert.IsType<StudentDirectoryOverviewDto>(await studentsResponse.Content.ReadFromJsonAsync<StudentDirectoryOverviewDto>());
        Assert.DoesNotContain(overview.Students, x => x.StudentCode == "AFTER-CLOSE");
    }

    [Fact]
    public async Task DryRun_ReportsCapacityAndDuplicates_WithoutPersistingStudents()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        await SetCapacityAsync(client, school, 2);

        var result = await EvaluationScenario.PostAsync<BulkStudentImportResultDto>(client, school.Director,
            "/api/tenant/students/import-csv", new BulkStudentImportRequest(true, school.SectionId,
            [Row("DRY-VALID"), Row("EST-501") with { RowNumber = 3 }, Row("DRY-EXCESS") with { RowNumber = 4 }]), HttpStatusCode.OK);

        Assert.True(result.DryRun);
        Assert.Equal(1, result.ValidCount);
        Assert.Equal(2, result.ErrorCount);
        Assert.Equal(0, result.ImportedCount);
        Assert.Equal(0, result.EnrolledCount);
        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, "/api/tenant/students/overview");
        var overview = Assert.IsType<StudentDirectoryOverviewDto>(await response.Content.ReadFromJsonAsync<StudentDirectoryOverviewDto>());
        Assert.Single(overview.Students);
    }

    private static BulkStudentImportRow Row(string code) => new(2, code, "Ana", "Prueba", "2010-01-01");
    private static BulkStudentImportRequest ImportRequest(EvaluationScenario.School school, string code) => new(false, school.SectionId, [Row(code)]);
    private static Task<BulkStudentImportResultDto> ImportAsync(HttpClient client, EvaluationScenario.School school, string code) =>
        EvaluationScenario.PostAsync<BulkStudentImportResultDto>(client, school.Director, "/api/tenant/students/import-csv", ImportRequest(school, code), HttpStatusCode.OK);

    private static async Task SetCapacityAsync(HttpClient client, EvaluationScenario.School school, int capacity)
    {
        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put,
            $"/api/tenant/academic/sections/{school.SectionId}", new UpdateSchoolSectionRequest("A", "Morning", capacity));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    private static async Task<int> CountEnrollmentsAsync(HttpClient client, EvaluationScenario.School school)
    {
        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get,
            $"/api/tenant/enrollments/overview?sectionId={school.SectionId}");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var overview = Assert.IsType<EnrollmentsOverviewDto>(await response.Content.ReadFromJsonAsync<EnrollmentsOverviewDto>());
        return overview.Enrollments.Count;
    }

    private async Task<TenantLock> HoldTenantLockAsync(Guid tenantId)
    {
        var connection = new NpgsqlConnection(fixture.AppRoleConnectionString);
        await connection.OpenAsync();
        var transaction = await connection.BeginTransactionAsync();
        await using var command = new NpgsqlCommand("SELECT pg_advisory_xact_lock(hashtextextended(@tenant, 7319))", connection, transaction);
        command.Parameters.AddWithValue("tenant", tenantId.ToString());
        await command.ExecuteNonQueryAsync();
        return new TenantLock(connection, transaction);
    }

    private static async Task WaitForWaitersAsync(TenantLock gate, int count)
    {
        var transaction = gate.Transaction;
        var elapsed = Stopwatch.StartNew();
        while (elapsed.Elapsed < TimeSpan.FromSeconds(15))
        {
            // Sin temporizadores de carrera: ambas peticiones deben haber llegado al bloqueo.
            await using var command = new NpgsqlCommand("""
                SELECT count(*) FROM pg_locks waiting JOIN pg_locks held
                  ON waiting.locktype = held.locktype AND waiting.database = held.database
                 AND waiting.classid = held.classid AND waiting.objid = held.objid
                 AND waiting.objsubid = held.objsubid
                WHERE held.pid = pg_backend_pid() AND held.locktype = 'advisory'
                  AND held.granted AND NOT waiting.granted
                """, transaction.Connection, transaction);
            if (Convert.ToInt64(await command.ExecuteScalarAsync(), System.Globalization.CultureInfo.InvariantCulture) >= count) return;
            await Task.Delay(25);
        }
        Assert.Fail($"No llegaron {count} solicitudes al bloqueo transaccional del colegio.");
    }

    private sealed class TenantLock(NpgsqlConnection connection, NpgsqlTransaction transaction) : IAsyncDisposable
    {
        public NpgsqlTransaction Transaction => transaction;
        public Task CommitAsync() => transaction.CommitAsync();
        public async ValueTask DisposeAsync()
        {
            await transaction.DisposeAsync();
            await connection.DisposeAsync();
        }
    }
}
