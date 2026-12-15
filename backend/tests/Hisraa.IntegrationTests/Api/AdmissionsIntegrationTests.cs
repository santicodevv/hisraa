using System.Net;
using System.Net.Http.Json;
using Hisraa.Api.Contracts;
using Hisraa.IntegrationTests.Evaluation;
using Hisraa.IntegrationTests.Infrastructure;
using Hisraa.Modules.Modules.Academic.Contracts;
using Hisraa.Modules.Modules.Students.Contracts;

namespace Hisraa.IntegrationTests.Api;

[Collection(PostgresDatabaseCollection.Name)]
public sealed class AdmissionsIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    private const string BasePath = "/api/tenant/admissions";

    [Fact]
    public async Task Accepting_CreatesStudentAndGuardian_ReusesSiblingGuardian_AndLocksDecision()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var grade = await CreateGradeAsync(client, school);
        var requirements = await GetAsync<List<DocumentRequirementDto>>(client, school, "/api/tenant/students/document-requirements");
        var birthCertificate = requirements.First(r => r.IsActive);
        var email = $"madre-{Guid.NewGuid():N}@example.test";

        var created = await EvaluationScenario.PostAsync<AdmissionApplicationDto>(client, school.Director, BasePath,
            Request(school, grade, "Camila", email, [birthCertificate.Id]));
        Assert.Equal("Pending", created.Status);
        Assert.Equal("Colegio San Juan", created.PreviousSchoolName);
        Assert.Equal([birthCertificate.Id], created.ReceivedRequirementIds);
        Assert.Null(created.StudentId);

        using (var update = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put, $"{BasePath}/{created.Id}",
                   Request(school, grade, "Camila Andrea", email, [])))
        {
            Assert.Equal(HttpStatusCode.OK, update.StatusCode);
            var updated = (await update.Content.ReadFromJsonAsync<AdmissionApplicationDto>())!;
            Assert.Equal("Camila Andrea", updated.FirstName);
            Assert.Empty(updated.ReceivedRequirementIds);
        }

        var studentCode = $"EST-{Guid.NewGuid():N}"[..14];
        var accepted = await EvaluationScenario.PostAsync<AdmissionApplicationDto>(client, school.Director,
            $"{BasePath}/{created.Id}/accept", new AcceptAdmissionApplicationRequest(studentCode.ToLowerInvariant()), HttpStatusCode.OK);
        Assert.Equal("Accepted", accepted.Status);
        Assert.NotNull(accepted.StudentId);
        Assert.Equal(studentCode.ToUpperInvariant(), accepted.StudentCode);

        var students = await GetAsync<List<StudentDto>>(client, school, "/api/tenant/students");
        var student = students.Single(s => s.Id == accepted.StudentId);
        Assert.Equal("Camila Andrea", student.FirstName);
        var guardian = Assert.Single(student.Guardians);
        Assert.Equal("Madre", guardian.RelationshipType);
        Assert.True(guardian.HasAcademicAccess);

        foreach (var (method, path, body) in new (HttpMethod, string, object)[]
                 {
                     (HttpMethod.Put, $"{BasePath}/{created.Id}", Request(school, grade, "Otra", email, [])),
                     (HttpMethod.Post, $"{BasePath}/{created.Id}/accept", new AcceptAdmissionApplicationRequest("EST-OTRO-1")),
                     (HttpMethod.Post, $"{BasePath}/{created.Id}/reject", new RejectAdmissionApplicationRequest("Motivo de prueba"))
                 })
        {
            using var locked = await EvaluationScenario.SendAsync(client, school.Director, method, path, body);
            await EvaluationScenario.AssertProblemAsync(locked, HttpStatusCode.Conflict, "Admission.NotPending");
        }

        // Hermano con el mismo correo del tutor: se reutiliza el responsable existente.
        var sibling = await EvaluationScenario.PostAsync<AdmissionApplicationDto>(client, school.Director, BasePath,
            Request(school, grade, "Mateo", email.ToUpperInvariant(), []));
        using (var duplicateCode = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post,
                   $"{BasePath}/{sibling.Id}/accept", new AcceptAdmissionApplicationRequest(studentCode)))
        {
            await EvaluationScenario.AssertProblemAsync(duplicateCode, HttpStatusCode.Conflict, "Student.DuplicateCode");
        }

        var siblingAccepted = await EvaluationScenario.PostAsync<AdmissionApplicationDto>(client, school.Director,
            $"{BasePath}/{sibling.Id}/accept", new AcceptAdmissionApplicationRequest(studentCode + "B"), HttpStatusCode.OK);
        students = await GetAsync<List<StudentDto>>(client, school, "/api/tenant/students");
        var siblingGuardian = Assert.Single(students.Single(s => s.Id == siblingAccepted.StudentId).Guardians);
        Assert.Equal(guardian.GuardianId, siblingGuardian.GuardianId);

        var rejectedCandidate = await EvaluationScenario.PostAsync<AdmissionApplicationDto>(client, school.Director, BasePath,
            Request(school, grade, "Lucía", null, []));
        using (var shortReason = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post,
                   $"{BasePath}/{rejectedCandidate.Id}/reject", new RejectAdmissionApplicationRequest("no")))
        {
            Assert.Equal(HttpStatusCode.BadRequest, shortReason.StatusCode);
        }

        var rejected = await EvaluationScenario.PostAsync<AdmissionApplicationDto>(client, school.Director,
            $"{BasePath}/{rejectedCandidate.Id}/reject", new RejectAdmissionApplicationRequest("Sin cupo en el grado solicitado"), HttpStatusCode.OK);
        Assert.Equal("Rejected", rejected.Status);
        Assert.Equal("Sin cupo en el grado solicitado", rejected.DecisionReason);
        Assert.Null(rejected.StudentId);

        var pending = await GetAsync<List<AdmissionApplicationDto>>(client, school, $"{BasePath}?status=Pending");
        Assert.Empty(pending);
        var all = await GetAsync<List<AdmissionApplicationDto>>(client, school, BasePath);
        Assert.Equal(3, all.Count);
    }

    [Fact]
    public async Task Accepting_RejectsConflictingGuardianIdentity()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var grade = await CreateGradeAsync(client, school);
        var emailA = $"a-{Guid.NewGuid():N}@example.test";
        var emailB = $"b-{Guid.NewGuid():N}@example.test";
        var nationalA = $"001{Random.Shared.NextInt64(1_000_000_0, 9_999_999_9)}";
        var nationalB = $"002{Random.Shared.NextInt64(1_000_000_0, 9_999_999_9)}";

        foreach (var (name, email, nationalId) in new[] { ("Uno", emailA, nationalA), ("Dos", emailB, nationalB) })
        {
            var application = await EvaluationScenario.PostAsync<AdmissionApplicationDto>(client, school.Director, BasePath,
                Request(school, grade, name, email, []) with { GuardianNationalIdNumber = nationalId });
            await EvaluationScenario.PostAsync<AdmissionApplicationDto>(client, school.Director,
                $"{BasePath}/{application.Id}/accept", new AcceptAdmissionApplicationRequest($"EST-{Guid.NewGuid():N}"[..14]), HttpStatusCode.OK);
        }

        var conflicting = await EvaluationScenario.PostAsync<AdmissionApplicationDto>(client, school.Director, BasePath,
            Request(school, grade, "Tres", emailA, []) with { GuardianNationalIdNumber = nationalB });
        using (var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post,
                   $"{BasePath}/{conflicting.Id}/accept", new AcceptAdmissionApplicationRequest($"EST-{Guid.NewGuid():N}"[..14])))
        {
            await EvaluationScenario.AssertProblemAsync(response, HttpStatusCode.Conflict, "Admission.GuardianIdentityConflict");
        }

        var stillPending = (await GetAsync<List<AdmissionApplicationDto>>(client, school, $"{BasePath}?status=Pending")).Single();
        Assert.Equal(conflicting.Id, stillPending.Id);
    }

    [Fact]
    public async Task Create_RejectsDocumentsNotApplicableToNewAdmissions()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var grade = await CreateGradeAsync(client, school);

        async Task<DocumentRequirementDto> CreateRequirementAsync(string admissionType) =>
            await EvaluationScenario.PostAsync<DocumentRequirementDto>(client, school.Director, "/api/tenant/students/document-requirements",
                new UpsertDocumentRequirementRequest($"T{Guid.NewGuid():N}"[..10].ToUpperInvariant(), $"Documento {admissionType}", AppliesToAdmissionType: admissionType));

        var transfer = await CreateRequirementAsync("Transfer");
        var returning = await CreateRequirementAsync("Returning");
        var newAdmission = await CreateRequirementAsync("NewAdmission");
        var all = await CreateRequirementAsync("All");

        foreach (var invalid in new[] { transfer, returning })
        {
            using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, BasePath,
                Request(school, grade, "Ana", "ana@example.test", [invalid.Id]));
            await EvaluationScenario.AssertProblemAsync(response, HttpStatusCode.BadRequest, "Admission.InvalidDocuments");
        }

        var created = await EvaluationScenario.PostAsync<AdmissionApplicationDto>(client, school.Director, BasePath,
            Request(school, grade, "Ana", "ana@example.test", [newAdmission.Id, all.Id]));
        Assert.Equal(2, created.ReceivedRequirementIds.Count);

        using var update = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put, $"{BasePath}/{created.Id}",
            Request(school, grade, "Ana", "ana@example.test", [transfer.Id]));
        await EvaluationScenario.AssertProblemAsync(update, HttpStatusCode.BadRequest, "Admission.InvalidDocuments");
    }

    [Fact]
    public async Task Create_RejectsForeignReferences_AndMissingGuardianContact()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var first = await scenario.CreateSchoolAsync(client);
        var second = await scenario.CreateSchoolAsync(client);
        var foreignGrade = await CreateGradeAsync(client, second);

        using (var foreignGradeResponse = await EvaluationScenario.SendAsync(client, first.Director, HttpMethod.Post, BasePath,
                   Request(first, foreignGrade, "Ana", "ana@example.test", [])))
        {
            await EvaluationScenario.AssertProblemAsync(foreignGradeResponse, HttpStatusCode.BadRequest, "Admission.InvalidGrade");
        }

        var ownGrade = await CreateGradeAsync(client, first);
        using (var foreignYear = await EvaluationScenario.SendAsync(client, first.Director, HttpMethod.Post, BasePath,
                   Request(first, ownGrade, "Ana", "ana@example.test", []) with { AcademicYearId = second.YearId }))
        {
            await EvaluationScenario.AssertProblemAsync(foreignYear, HttpStatusCode.BadRequest, "Admission.InvalidYear");
        }

        using (var noContact = await EvaluationScenario.SendAsync(client, first.Director, HttpMethod.Post, BasePath,
                   Request(first, ownGrade, "Ana", null, []) with { GuardianPhoneNumber = null }))
        {
            Assert.Equal(HttpStatusCode.BadRequest, noContact.StatusCode);
        }
    }

    [Fact]
    public async Task Applications_AreIsolatedBetweenSchools()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var first = await scenario.CreateSchoolAsync(client);
        var second = await scenario.CreateSchoolAsync(client);
        var firstApplication = await EvaluationScenario.PostAsync<AdmissionApplicationDto>(client, first.Director, BasePath,
            Request(first, await CreateGradeAsync(client, first), "Sofía", null, []));
        await EvaluationScenario.PostAsync<AdmissionApplicationDto>(client, second.Director, BasePath,
            Request(second, await CreateGradeAsync(client, second), "Diego", null, []));

        var secondList = await GetAsync<List<AdmissionApplicationDto>>(client, second, BasePath);
        Assert.DoesNotContain(secondList, a => a.Id == firstApplication.Id);
        foreach (var (method, path, body) in new (HttpMethod, string, object)[]
                 {
                     (HttpMethod.Post, $"{BasePath}/{firstApplication.Id}/accept", new AcceptAdmissionApplicationRequest("EST-CRUZADO")),
                     (HttpMethod.Post, $"{BasePath}/{firstApplication.Id}/reject", new RejectAdmissionApplicationRequest("Intento cruzado"))
                 })
        {
            using var crossTenant = await EvaluationScenario.SendAsync(client, second.Director, method, path, body);
            await EvaluationScenario.AssertProblemAsync(crossTenant, HttpStatusCode.NotFound, "Admission.NotFound");
        }

        await scenario.AssertIsolationAsync("admission_applications", first, second);
    }

    private static UpsertAdmissionApplicationRequest Request(
        EvaluationScenario.School school, GradeLevelDto grade, string firstName, string? guardianEmail, IReadOnlyList<Guid> received) =>
        new(school.YearId, grade.Id, firstName, "Rodríguez Peña", new DateOnly(2016, 3, 9), "María Peña", "Madre",
            Sex: "Female", BirthPlace: "Santiago", PreviousSchoolName: "Colegio San Juan", PreviousSchoolCode: "10234",
            GuardianPhoneNumber: "809-555-0101", GuardianEmail: guardianEmail, ReceivedRequirementIds: received);

    private static Task<GradeLevelDto> CreateGradeAsync(HttpClient client, EvaluationScenario.School school) =>
        EvaluationScenario.PostAsync<GradeLevelDto>(client, school.Director, "/api/tenant/academic/grade-levels",
            new CreateGradeLevelRequest("Primary", Random.Shared.Next(1, 6), $"P{Guid.NewGuid():N}"[..8], "Grado de primaria"));

    private static async Task<T> GetAsync<T>(HttpClient client, EvaluationScenario.School school, string path)
    {
        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, path);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<T>())!;
    }
}
