using System.Net;
using System.Net.Http.Json;
using Hisraa.Api.Contracts;
using Hisraa.IntegrationTests.Infrastructure;
using Hisraa.Modules.Modules.Academic.Contracts;
using Hisraa.Modules.Modules.Authorization.Contracts;
using Hisraa.Modules.Modules.Enrollments.Contracts;
using Hisraa.Modules.Modules.Grading.Contracts;
using Hisraa.Modules.Modules.ReportCards.Contracts;
using Hisraa.Modules.Modules.Students.Contracts;
using Npgsql;

namespace Hisraa.IntegrationTests.Evaluation;

[Collection(PostgresDatabaseCollection.Name)]
public sealed class GradingWorkflowIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    [Theory]
    [InlineData(70, 70, 70, true)]
    [InlineData(70, 65, 68.75, false)]
    [InlineData(75, 70, 70, false)]
    [InlineData(75, 90, 75, true)]
    public async Task FinalReview_ClassifiesEachSubjectUsingCurrentPolicyThreshold(
        decimal threshold, decimal firstPeriodScore, decimal expectedFinal, bool expectedPassing)
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var policy = await EvaluationScenario.PostAsync<EvaluationPolicyVersionDto>(client, school.Director,
            "/api/tenant/grading/policies", EvaluationScenario.Policy(school) with { MinPassingScore = threshold });
        var assignment = await scenario.AssignTeacherAsync(client, school);
        using var membersResponse = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get,
            "/api/tenant/members");
        var member = (await membersResponse.Content.ReadFromJsonAsync<List<MemberDto>>())!.Single(x => x.Email == school.Director.Email);
        using var tutor = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put,
            $"/api/tenant/academic/sections/{school.SectionId}/tutor", new AssignSectionTutorRequest(member.MembershipId));
        Assert.Equal(HttpStatusCode.OK, tutor.StatusCode);
        foreach (var period in GradingWorkflowRules.Periods)
        {
            var score = period == "P1" ? firstPeriodScore : 70m;
            await EvaluationScenario.PostAsync<GradesBatchRecordResultDto>(client, school.Director,
                "/api/tenant/grading/entries/batch", new RecordSectionGradesBatchRequest(school.SectionId,
                    school.SubjectId, policy.Id, period, [new(school.EnrollmentId, score)], assignment.Id), HttpStatusCode.OK);
            await EvaluationScenario.PostAsync<PeriodPublicationDto>(client, school.Director,
                $"/api/tenant/grading/courses/{assignment.Id}/periods/{period}/publish",
                new PublishGradePeriodRequest(policy.Id), HttpStatusCode.OK);
        }
        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get,
            $"/api/tenant/report-cards/final-review?sectionId={school.SectionId}");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var workspace = (await response.Content.ReadFromJsonAsync<FinalReviewWorkspaceDto>())!;
        Assert.True(workspace.CanReview);
        var subject = Assert.Single(Assert.Single(workspace.Students).Subjects);
        Assert.Equal(expectedFinal, subject.FinalScore);
        Assert.Equal(expectedPassing, subject.IsPassing);
    }

    [Fact]
    public async Task Periods_UnlockInOrder_AndTheWorkspaceOpensTheFirstUnpublishedPeriod()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var policy = await EvaluationScenario.PostAsync<EvaluationPolicyVersionDto>(client, school.Director,
            "/api/tenant/grading/policies", EvaluationScenario.Policy(school));
        var assignment = await scenario.AssignTeacherAsync(client, school);

        Assert.Equal("P1", (await WorkspaceAsync(null)).SelectedPeriodCode);
        using (var early = await RecordAsync("P2", 80))
            await EvaluationScenario.AssertProblemAsync(early, HttpStatusCode.Conflict, "Grading.PreviousPeriodPending");
        using (var empty = await PublishAsync("P1"))
            await EvaluationScenario.AssertProblemAsync(empty, HttpStatusCode.Conflict, "Grading.IncompletePeriod");

        using (var saved = await RecordAsync("P1", 85)) Assert.Equal(HttpStatusCode.OK, saved.StatusCode);
        var stillP1 = await WorkspaceAsync(null);
        Assert.Equal("P1", stillP1.SelectedPeriodCode);
        Assert.True(stillP1.CanPublish);
        using (var publishedP1 = await PublishAsync("P1")) Assert.Equal(HttpStatusCode.OK, publishedP1.StatusCode);

        var active = await WorkspaceAsync(null);
        Assert.Equal("P2", active.SelectedPeriodCode);
        Assert.True(active.CanRecord);
        var later = await WorkspaceAsync("P3");
        Assert.False(later.CanRecord);
        Assert.False(later.CanPublish);
        Assert.Equal("Publica P2 para habilitar P3.", later.BlockedReason);
        using (var skipped = await PublishAsync("P3"))
            await EvaluationScenario.AssertProblemAsync(skipped, HttpStatusCode.Conflict, "Grading.PreviousPeriodPending");
        using (var nextSaved = await RecordAsync("P2", 78)) Assert.Equal(HttpStatusCode.OK, nextSaved.StatusCode);

        async Task<GradingWorkspaceOverviewDto> WorkspaceAsync(string? period)
        {
            var query = period is null ? "" : $"&periodCode={period}";
            using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get,
                $"/api/tenant/grading?teacherAssignmentId={assignment.Id}{query}");
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            return (await response.Content.ReadFromJsonAsync<GradingWorkspaceOverviewDto>())!;
        }
        Task<HttpResponseMessage> RecordAsync(string period, decimal score) => EvaluationScenario.SendAsync(client, school.Director,
            HttpMethod.Post, "/api/tenant/grading/entries/batch", new RecordSectionGradesBatchRequest(school.SectionId,
                school.SubjectId, policy.Id, period, [new(school.EnrollmentId, score)], assignment.Id));
        Task<HttpResponseMessage> PublishAsync(string period) => EvaluationScenario.SendAsync(client, school.Director,
            HttpMethod.Post, $"/api/tenant/grading/courses/{assignment.Id}/periods/{period}/publish", new PublishGradePeriodRequest(policy.Id));
    }

    [Fact]
    public async Task PrivateGrades_AreReleasedToTheTutorPerPeriod_SeparateApprovalAndFinalPublication_AndPreserveCorrections()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var foreignSchool = await scenario.CreateSchoolAsync(client);
        var foreignAssignment = await scenario.AssignTeacherAsync(client, foreignSchool);
        var policy = await EvaluationScenario.CreatePolicyAsync(client, school);
        var leader = new EvaluationScenario.Actor($"leader-{Guid.NewGuid():N}", $"leader-{Guid.NewGuid():N}@example.test", school.Director.Host);
        var teacher = new EvaluationScenario.Actor($"teacher-{Guid.NewGuid():N}", $"teacher-{Guid.NewGuid():N}@example.test", school.Director.Host);
        var ownAssignment = await scenario.AssignTeacherAsync(client, school, leader);
        var subject = await EvaluationScenario.PostAsync<SubjectDto>(client, school.Director, "/api/tenant/academic/subjects", new CreateSubjectRequest("LEN", "Lengua"));
        var otherAssignment = await scenario.AssignTeacherAsync(client, school, teacher, subject.Id);
        var student = await EvaluationScenario.PostAsync<StudentDto>(client, school.Director, "/api/tenant/students", new CreateStudentRequest("EST-502", "Ana", "Pérez", new DateOnly(2010, 1, 15)));
        var secondEnrollment = await EvaluationScenario.PostAsync<StudentEnrollmentDto>(client, school.Director, "/api/tenant/enrollments", new EnrollStudentRequest(student.Id, school.SectionId));
        using var membersResponse = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, "/api/tenant/members");
        var members = (await membersResponse.Content.ReadFromJsonAsync<List<MemberDto>>())!;
        var leaderMember = members.Single(x => x.Email == leader.Email);
        var teacherMember = members.Single(x => x.Email == teacher.Email);
        await TeacherAssignmentTestData.KeepOnlyTeacherRoleAsync(scenario.Services, school.TenantId, leaderMember.MembershipId);
        await TeacherAssignmentTestData.KeepOnlyTeacherRoleAsync(scenario.Services, school.TenantId, teacherMember.MembershipId);
        using (var tutor = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put, $"/api/tenant/academic/sections/{school.SectionId}/tutor", new AssignSectionTutorRequest(leaderMember.MembershipId)))
            Assert.Equal(HttpStatusCode.OK, tutor.StatusCode);

        using (var adminReview = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, $"/api/tenant/report-cards/final-review?sectionId={school.SectionId}"))
            Assert.Equal(HttpStatusCode.NotFound, adminReview.StatusCode);
        using (var incompatiblePolicy = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, "/api/tenant/grading/policies",
            EvaluationScenario.Policy(school) with { VersionNumber = 2, FinalCalculation = null }))
            Assert.Equal(HttpStatusCode.BadRequest, incompatiblePolicy.StatusCode);
        using (var omittedScore = await EvaluationScenario.SendAsync(client, leader, HttpMethod.Post, "/api/tenant/grading/entries/batch",
            new
            {
                teacherAssignmentId = ownAssignment.Id,
                sectionId = school.SectionId,
                subjectId = school.SubjectId,
                evaluationPolicyVersionId = policy.Id,
                periodCode = "P1",
                grades = new[] { new { enrollmentId = school.EnrollmentId } }
            }))
            Assert.Equal(HttpStatusCode.BadRequest, omittedScore.StatusCode);
        using (var missingStillEmpty = await EvaluationScenario.SendAsync(client, leader, HttpMethod.Get,
            $"/api/tenant/grading?teacherAssignmentId={ownAssignment.Id}&periodCode=P1"))
        {
            Assert.Equal(HttpStatusCode.OK, missingStillEmpty.StatusCode);
            var workspace = (await missingStillEmpty.Content.ReadFromJsonAsync<GradingWorkspaceOverviewDto>())!;
            Assert.Null(workspace.GradebookRows.Single(x => x.EnrollmentId == school.EnrollmentId).NumericScore);
        }
        await SaveAsync(leader, ownAssignment, "P1", 0, false);
        using (var incomplete = await EvaluationScenario.SendAsync(client, leader, HttpMethod.Post,
            $"/api/tenant/grading/courses/{ownAssignment.Id}/periods/P1/publish", new PublishGradePeriodRequest(policy.Id)))
            await EvaluationScenario.AssertProblemAsync(incomplete, HttpStatusCode.Conflict, "Grading.IncompletePeriod");
        using (var manualFinal = await EvaluationScenario.SendAsync(client, leader, HttpMethod.Post, "/api/tenant/grading/entries/batch",
            new RecordSectionGradesBatchRequest(school.SectionId, school.SubjectId, policy.Id, "FINAL", [new(school.EnrollmentId, 90)], ownAssignment.Id)))
            await EvaluationScenario.AssertProblemAsync(manualFinal, HttpStatusCode.BadRequest, "Grading.InvalidPeriod");
        using (var wrongCourse = await EvaluationScenario.SendAsync(client, leader, HttpMethod.Get, $"/api/tenant/grading?teacherAssignmentId={otherAssignment.Id}&periodCode=P1"))
            await EvaluationScenario.AssertProblemAsync(wrongCourse, HttpStatusCode.NotFound, "Grading.CourseNotFound");
        using (var foreignCourse = await EvaluationScenario.SendAsync(client, leader, HttpMethod.Get, $"/api/tenant/grading?teacherAssignmentId={foreignAssignment.Id}"))
            Assert.Equal(HttpStatusCode.NotFound, foreignCourse.StatusCode);
        using (var forgedWrite = await EvaluationScenario.SendAsync(client, leader, HttpMethod.Post, "/api/tenant/grading/entries/batch",
            new RecordSectionGradesBatchRequest(school.SectionId, subject.Id, policy.Id, "P1", [new(school.EnrollmentId, 99)], otherAssignment.Id)))
            Assert.Equal(HttpStatusCode.NotFound, forgedWrite.StatusCode);
        using (var policyAsTutor = await EvaluationScenario.SendAsync(client, leader, HttpMethod.Post, "/api/tenant/grading/policies", EvaluationScenario.Policy(school)))
            Assert.Equal(HttpStatusCode.Forbidden, policyAsTutor.StatusCode);

        foreach (var period in GradingWorkflowRules.Periods)
        {
            await SaveAsync(leader, ownAssignment, period, period == "P1" ? 0 : 80);
            await PublishAsync(leader, ownAssignment, period);
            await SaveAsync(teacher, otherAssignment, period, 70);
            if (period != "P4") await PublishAsync(teacher, otherAssignment, period);
        }
        var blocked = await ReviewAsync();
        Assert.False(blocked.CanReview);
        Assert.Empty(blocked.Students);
        Assert.Empty(blocked.Subjects);
        Assert.Empty(blocked.Snapshots);
        // El tutor ve P1–P3 de ambas materias porque ya cerraron; de P4 solo la suya, hasta que publique la otra.
        Assert.Equal(14, await VisibleScoreCountAsync(leaderMember.UserId, school.TenantId));
        Assert.Equal(8 - 2, await VisibleScoreCountAsync(teacherMember.UserId, school.TenantId));
        using (var own = await EvaluationScenario.SendAsync(client, leader, HttpMethod.Get, $"/api/tenant/grading?teacherAssignmentId={ownAssignment.Id}&periodCode=P1"))
        {
            var workspace = (await own.Content.ReadFromJsonAsync<GradingWorkspaceOverviewDto>())!;
            Assert.Equal(60m, workspace.GradebookRows.Single(x => x.EnrollmentId == school.EnrollmentId).FinalScore);
            Assert.False(workspace.CanRecord);
        }
        using (var premature = await EvaluationScenario.SendAsync(client, leader, HttpMethod.Post, "/api/tenant/report-cards/final-review/approve", new ApproveSectionFinalRequest(school.SectionId, new string('a', 64))))
            await EvaluationScenario.AssertProblemAsync(premature, HttpStatusCode.Conflict, "ReportCard.SourcesChanged");
        await PublishAsync(teacher, otherAssignment, "P4");
        var ready = await ReviewAsync();
        Assert.True(ready.CanReview);
        Assert.Empty(ready.PendingPublications);
        Assert.True(ready.CanApprove);
        Assert.False(ready.CanPublish);
        Assert.Empty(ready.Snapshots);
        Assert.Equal(60m, ready.Students.Single(x => x.EnrollmentId == school.EnrollmentId).Subjects.Single(x => x.SubjectId == school.SubjectId).FinalScore);
        Assert.Equal(16, await VisibleScoreCountAsync(leaderMember.UserId, school.TenantId));
        Assert.Equal(8, await VisibleScoreCountAsync(leaderMember.UserId, school.TenantId, rawDrafts: true));
        Assert.Equal(8, await VisibleScoreCountAsync(teacherMember.UserId, school.TenantId));
        Assert.Equal(0, await VisibleScoreCountAsync(teacherMember.UserId, foreignSchool.TenantId));
        using (var withoutApproval = await EvaluationScenario.SendAsync(client, leader, HttpMethod.Post, "/api/tenant/report-cards/final/publish", new PublishSectionFinalRequest(school.SectionId, ready.SourceFingerprint!)))
            await EvaluationScenario.AssertProblemAsync(withoutApproval, HttpStatusCode.Conflict, "ReportCard.FinalApprovalRequired");
        await EvaluationScenario.PostAsync<SectionFinalReviewDto>(client, leader, "/api/tenant/report-cards/final-review/approve", new ApproveSectionFinalRequest(school.SectionId, ready.SourceFingerprint!), HttpStatusCode.OK);
        var published = await EvaluationScenario.PostAsync<FinalPublicationResultDto>(client, leader, "/api/tenant/report-cards/final/publish", new PublishSectionFinalRequest(school.SectionId, ready.SourceFingerprint!), HttpStatusCode.OK);
        Assert.Equal(2, published.PublishedCount);
        using (var duplicate = await EvaluationScenario.SendAsync(client, leader, HttpMethod.Post, "/api/tenant/report-cards/final/publish", new PublishSectionFinalRequest(school.SectionId, ready.SourceFingerprint!)))
            await EvaluationScenario.AssertProblemAsync(duplicate, HttpStatusCode.Conflict, "ReportCard.AlreadyPublished");
        var originalSnapshot = (await ReviewAsync()).Snapshots.Single(x => x.EnrollmentId == school.EnrollmentId);
        using (var protectedPeriod = await EvaluationScenario.SendAsync(client, teacher, HttpMethod.Post, "/api/tenant/grading/entries/batch",
            new RecordSectionGradesBatchRequest(school.SectionId, subject.Id, policy.Id, "P4", [new(school.EnrollmentId, 95)], otherAssignment.Id)))
            await EvaluationScenario.AssertProblemAsync(protectedPeriod, HttpStatusCode.Conflict, "Grading.PeriodPublished");
        using (var reopen = await EvaluationScenario.SendAsync(client, teacher, HttpMethod.Post, $"/api/tenant/grading/courses/{otherAssignment.Id}/periods/P4/reopen", new ReopenGradePeriodRequest("Revisión explícita de evaluación")))
            Assert.Equal(HttpStatusCode.NoContent, reopen.StatusCode);
        var reopened = await ReviewAsync();
        Assert.False(reopened.CanReview);
        Assert.Empty(reopened.Students);
        Assert.Equal(2, reopened.Snapshots.Count);
        Assert.Contains(reopened.Snapshots, x => x.Id == originalSnapshot.Id && x.ImmutablePayloadJson == originalSnapshot.ImmutablePayloadJson);
        await SaveAsync(teacher, otherAssignment, "P4", 90);
        await PublishAsync(teacher, otherAssignment, "P4");
        var corrected = await ReviewAsync();
        Assert.NotEqual(ready.SourceFingerprint, corrected.SourceFingerprint);
        Assert.Null(corrected.ApprovedReviewId);
        using (var oldApproval = await EvaluationScenario.SendAsync(client, leader, HttpMethod.Post, "/api/tenant/report-cards/final/publish", new PublishSectionFinalRequest(school.SectionId, ready.SourceFingerprint!)))
            await EvaluationScenario.AssertProblemAsync(oldApproval, HttpStatusCode.Conflict, "ReportCard.SourcesChanged");
        await EvaluationScenario.PostAsync<SectionFinalReviewDto>(client, leader, "/api/tenant/report-cards/final-review/approve", new ApproveSectionFinalRequest(school.SectionId, corrected.SourceFingerprint!), HttpStatusCode.OK);
        await EvaluationScenario.PostAsync<FinalPublicationResultDto>(client, leader, "/api/tenant/report-cards/final/publish", new PublishSectionFinalRequest(school.SectionId, corrected.SourceFingerprint!, "Rectificación final por revisión docente"), HttpStatusCode.OK);
        var correctedSnapshots = (await ReviewAsync()).Snapshots;
        Assert.Equal(4, correctedSnapshots.Count);
        Assert.Contains(correctedSnapshots, x => x.VersionNumber == 2 && x.SupersedesSnapshotId == originalSnapshot.Id);
        Assert.Contains(correctedSnapshots, x => x.Id == originalSnapshot.Id && x.ImmutablePayloadJson == originalSnapshot.ImmutablePayloadJson);
        var policyRequest = EvaluationScenario.Policy(school) with { VersionNumber = 2, Name = "Política institucional v2", MinPassingScore = 75 };
        policy = await EvaluationScenario.PostAsync<EvaluationPolicyVersionDto>(client, school.Director, "/api/tenant/grading/policies", policyRequest);
        var changedPolicy = await ReviewAsync();
        Assert.False(changedPolicy.CanReview);
        Assert.Empty(changedPolicy.Students);
        Assert.Equal(4, changedPolicy.Snapshots.Count);
        Assert.All(changedPolicy.Snapshots, x => Assert.NotEqual(policy.Id, x.EvaluationPolicyVersionId));
        foreach (var (actor, assignment) in new[] { (leader, ownAssignment), (teacher, otherAssignment) })
        {
            foreach (var period in GradingWorkflowRules.Periods)
            {
                using var reopen = await EvaluationScenario.SendAsync(client, actor, HttpMethod.Post,
                    $"/api/tenant/grading/courses/{assignment.Id}/periods/{period}/reopen", new ReopenGradePeriodRequest("Migración explícita a política institucional v2"));
                Assert.Equal(HttpStatusCode.NoContent, reopen.StatusCode);
                await SaveAsync(actor, assignment, period, 85);
                await PublishAsync(actor, assignment, period);
            }
        }
        var policyTwoReady = await ReviewAsync();
        Assert.True(policyTwoReady.CanReview);
        Assert.Null(policyTwoReady.ApprovedReviewId);
        await EvaluationScenario.PostAsync<SectionFinalReviewDto>(client, leader, "/api/tenant/report-cards/final-review/approve", new ApproveSectionFinalRequest(school.SectionId, policyTwoReady.SourceFingerprint!), HttpStatusCode.OK);
        await EvaluationScenario.PostAsync<FinalPublicationResultDto>(client, leader, "/api/tenant/report-cards/final/publish", new PublishSectionFinalRequest(school.SectionId, policyTwoReady.SourceFingerprint!, "Rectificación final bajo nueva política institucional"), HttpStatusCode.OK);
        var policyTwoPublished = await ReviewAsync();
        Assert.Equal(6, policyTwoPublished.Snapshots.Count);
        Assert.Contains(policyTwoPublished.Snapshots, x => x.VersionNumber == 3 && x.EvaluationPolicyVersionId == policy.Id);
        Assert.Contains(policyTwoPublished.Snapshots, x => x.Id == originalSnapshot.Id && x.ImmutablePayloadJson == originalSnapshot.ImmutablePayloadJson);

        // Una nueva designación de tutor invalida incluso la aprobación del mismo docente anterior.
        using (var reassigned = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put,
            $"/api/tenant/academic/sections/{school.SectionId}/tutor", new AssignSectionTutorRequest(leaderMember.MembershipId)))
            Assert.Equal(HttpStatusCode.OK, reassigned.StatusCode);
        var reassignedView = await ReviewAsync();
        Assert.Null(reassignedView.ApprovedReviewId);
        Assert.NotEqual(policyTwoReady.SourceFingerprint, reassignedView.SourceFingerprint);
        await EvaluationScenario.PostAsync<SectionFinalReviewDto>(client, leader, "/api/tenant/report-cards/final-review/approve", new ApproveSectionFinalRequest(school.SectionId, reassignedView.SourceFingerprint!), HttpStatusCode.OK);
        var newStudent = await EvaluationScenario.PostAsync<StudentDto>(client, school.Director, "/api/tenant/students", new CreateStudentRequest("EST-503", "Luis", "Pérez", new DateOnly(2010, 1, 15)));
        var concurrentEnrollment = EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, "/api/tenant/enrollments", new EnrollStudentRequest(newStudent.Id, school.SectionId));
        var concurrentPublication = EvaluationScenario.SendAsync(client, leader, HttpMethod.Post, "/api/tenant/report-cards/final/publish",
            new PublishSectionFinalRequest(school.SectionId, reassignedView.SourceFingerprint!, "Ratificación de final por el tutor designado"));
        using var enrolledResponse = await concurrentEnrollment;
        using var publicationResponse = await concurrentPublication;
        Assert.Equal(HttpStatusCode.Created, enrolledResponse.StatusCode);
        Assert.Contains(publicationResponse.StatusCode, new[] { HttpStatusCode.OK, HttpStatusCode.Conflict });
        var afterConcurrent = await ReviewAsync();
        Assert.False(afterConcurrent.CanReview);
        Assert.False(afterConcurrent.CanPublish);
        Assert.Empty(afterConcurrent.Students);
        Assert.Contains(afterConcurrent.Snapshots, x => x.Id == originalSnapshot.Id);

        using (var unauthorizedFinal = await EvaluationScenario.SendAsync(client, teacher, HttpMethod.Get, $"/api/tenant/report-cards/final-review?sectionId={school.SectionId}"))
            Assert.Equal(HttpStatusCode.Forbidden, unauthorizedFinal.StatusCode);

        async Task SaveAsync(EvaluationScenario.Actor actor, TeacherAssignmentDto assignment, string period, decimal score, bool includeSecond = true)
        {
            var inputs = new List<StudentGradeItemRequest> { new(school.EnrollmentId, score) };
            if (includeSecond) inputs.Add(new(secondEnrollment.Id, 90));
            await EvaluationScenario.PostAsync<GradesBatchRecordResultDto>(client, actor, "/api/tenant/grading/entries/batch",
                new RecordSectionGradesBatchRequest(school.SectionId, assignment.SubjectId, policy.Id, period, inputs, assignment.Id), HttpStatusCode.OK);
        }
        async Task PublishAsync(EvaluationScenario.Actor actor, TeacherAssignmentDto assignment, string period) =>
            _ = await EvaluationScenario.PostAsync<PeriodPublicationDto>(client, actor, $"/api/tenant/grading/courses/{assignment.Id}/periods/{period}/publish", new PublishGradePeriodRequest(policy.Id), HttpStatusCode.OK);
        async Task<FinalReviewWorkspaceDto> ReviewAsync()
        {
            using var response = await EvaluationScenario.SendAsync(client, leader, HttpMethod.Get, $"/api/tenant/report-cards/final-review?sectionId={school.SectionId}");
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            return (await response.Content.ReadFromJsonAsync<FinalReviewWorkspaceDto>())!;
        }
    }

    [Fact]
    public async Task PublishedPeriods_RemainValidWhenAuthorIsRevoked_ButCannotBeAppropriatedAfterReassignment()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var policy = await EvaluationScenario.CreatePolicyAsync(client, school);
        var teacher = new EvaluationScenario.Actor($"teacher-{Guid.NewGuid():N}", $"teacher-{Guid.NewGuid():N}@example.test", school.Director.Host);
        var assignment = await scenario.AssignTeacherAsync(client, school, teacher);
        using var membersResponse = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, "/api/tenant/members");
        var members = (await membersResponse.Content.ReadFromJsonAsync<List<MemberDto>>())!;
        var tutor = members.Single(x => x.Email == school.Director.Email);
        var author = members.Single(x => x.Email == teacher.Email);
        await TeacherAssignmentTestData.AddTeacherRoleAsync(scenario.Services, school.TenantId, tutor.MembershipId);
        await TeacherAssignmentTestData.KeepOnlyTeacherRoleAsync(scenario.Services, school.TenantId, author.MembershipId);
        using (var appointed = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put, $"/api/tenant/academic/sections/{school.SectionId}/tutor", new AssignSectionTutorRequest(tutor.MembershipId)))
            Assert.Equal(HttpStatusCode.OK, appointed.StatusCode);
        foreach (var period in GradingWorkflowRules.Periods)
        {
            await EvaluationScenario.PostAsync<GradesBatchRecordResultDto>(client, teacher, "/api/tenant/grading/entries/batch",
                new RecordSectionGradesBatchRequest(school.SectionId, school.SubjectId, policy.Id, period, [new(school.EnrollmentId, 80)], assignment.Id), HttpStatusCode.OK);
            await EvaluationScenario.PostAsync<PeriodPublicationDto>(client, teacher, $"/api/tenant/grading/courses/{assignment.Id}/periods/{period}/publish", new PublishGradePeriodRequest(policy.Id), HttpStatusCode.OK);
        }
        using (var revoked = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, $"/api/tenant/members/{author.MembershipId}/revoke"))
            Assert.Equal(HttpStatusCode.NoContent, revoked.StatusCode);
        using (var reviewResponse = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, $"/api/tenant/report-cards/final-review?sectionId={school.SectionId}"))
        {
            Assert.Equal(HttpStatusCode.OK, reviewResponse.StatusCode);
            var review = (await reviewResponse.Content.ReadFromJsonAsync<FinalReviewWorkspaceDto>())!;
            Assert.True(review.CanReview);
            Assert.Equal(80, Assert.Single(Assert.Single(review.Students).Subjects).FinalScore);
        }
        using (var authorRead = await EvaluationScenario.SendAsync(client, teacher, HttpMethod.Get, $"/api/tenant/grading?teacherAssignmentId={assignment.Id}"))
            Assert.Equal(HttpStatusCode.Forbidden, authorRead.StatusCode);

        await using (var connection = new NpgsqlConnection(fixture.AppRoleConnectionString))
        {
            await connection.OpenAsync();
            await using var tx = await connection.BeginTransactionAsync();
            await using var context = new NpgsqlCommand("SELECT set_config('app.execution_mode','tenant',true),set_config('app.current_tenant_id',@tenant,true),set_config('app.current_user_id',@user,true)", connection, tx);
            context.Parameters.AddWithValue("tenant", school.TenantId.ToString()); context.Parameters.AddWithValue("user", tutor.UserId.ToString());
            await context.ExecuteNonQueryAsync();
            await using var update = new NpgsqlCommand("UPDATE teacher_assignments SET teacher_membership_id=@teacher WHERE tenant_id=@tenant AND id=@assignment", connection, tx);
            update.Parameters.AddWithValue("teacher", tutor.MembershipId); update.Parameters.AddWithValue("tenant", school.TenantId); update.Parameters.AddWithValue("assignment", assignment.Id);
            Assert.Equal(1, await update.ExecuteNonQueryAsync());
            await tx.CommitAsync();
        }
        using (var changedTeacherReview = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get,
            $"/api/tenant/report-cards/final-review?sectionId={school.SectionId}"))
        {
            Assert.Equal(HttpStatusCode.OK, changedTeacherReview.StatusCode);
            var review = (await changedTeacherReview.Content.ReadFromJsonAsync<FinalReviewWorkspaceDto>())!;
            Assert.False(review.CanReview);
            Assert.Empty(review.Students);
            Assert.Equal(4, review.PendingPublications.Count);
            Assert.All(review.PendingPublications, pending => Assert.Equal("TeacherChanged", pending.ReasonCode));
        }
        using (var reassignedRead = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, $"/api/tenant/grading?teacherAssignmentId={assignment.Id}&periodCode=P1"))
        {
            var workspace = (await reassignedRead.Content.ReadFromJsonAsync<GradingWorkspaceOverviewDto>())!;
            Assert.False(workspace.CanRecord); Assert.False(workspace.CanPublish); Assert.False(workspace.CanReopen);
            Assert.NotNull(workspace.BlockedReason);
            Assert.Null(Assert.Single(workspace.GradebookRows).NumericScore);
            Assert.Null(Assert.Single(workspace.GradebookRows).FinalScore);
        }
        using (var appropriatedReopen = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post,
            $"/api/tenant/grading/courses/{assignment.Id}/periods/P1/reopen", new ReopenGradePeriodRequest("Intento de corrección sin traspaso explícito")))
            await EvaluationScenario.AssertProblemAsync(appropriatedReopen, HttpStatusCode.Conflict, "Grading.OwnershipConflict");
    }

    [Fact]
    public async Task LegacyFinalSnapshot_RequiresNewApproval_AndIsSupersededWithoutOverwritingHistory()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var policy = await EvaluationScenario.CreatePolicyAsync(client, school);
        var assignment = await scenario.AssignTeacherAsync(client, school);
        using var membersResponse = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, "/api/tenant/members");
        var member = (await membersResponse.Content.ReadFromJsonAsync<List<MemberDto>>())!.Single(x => x.Email == school.Director.Email);
        using (var tutorResponse = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put,
            $"/api/tenant/academic/sections/{school.SectionId}/tutor", new AssignSectionTutorRequest(member.MembershipId)))
            Assert.Equal(HttpStatusCode.OK, tutorResponse.StatusCode);

        var legacyId = Guid.CreateVersion7();
        const string legacyPayload = "{\"Legacy\":\"final-v1-preserved\",\"Score\":73}";
        // Preparación histórica exclusiva: el migrador representa la fila anterior a este flujo.
        // Todas las operaciones del producto y su verificación posterior usan el rol sin bypass.
        await using (var migrator = new NpgsqlConnection(fixture.MigratorConnectionString))
        {
            await migrator.OpenAsync();
            await using var insert = new NpgsqlCommand("""
                INSERT INTO report_card_snapshots
                    (id, tenant_id, enrollment_id, evaluation_policy_version_id, period_code, version_number,
                     immutable_payload_json, published_by_membership_id, published_at_utc, created_at_utc)
                VALUES (@id, @tenant, @enrollment, @policy, 'FINAL', 1, @payload, @publisher, now(), now());
                """, migrator);
            insert.Parameters.AddWithValue("id", legacyId);
            insert.Parameters.AddWithValue("tenant", school.TenantId);
            insert.Parameters.AddWithValue("enrollment", school.EnrollmentId);
            insert.Parameters.AddWithValue("policy", policy.Id);
            insert.Parameters.AddWithValue("payload", NpgsqlTypes.NpgsqlDbType.Jsonb, legacyPayload);
            insert.Parameters.AddWithValue("publisher", member.MembershipId);
            Assert.Equal(1, await insert.ExecuteNonQueryAsync());
        }
        foreach (var period in GradingWorkflowRules.Periods)
        {
            await EvaluationScenario.PostAsync<GradesBatchRecordResultDto>(client, school.Director, "/api/tenant/grading/entries/batch",
                new RecordSectionGradesBatchRequest(school.SectionId, school.SubjectId, policy.Id, period, [new(school.EnrollmentId, 80)], assignment.Id), HttpStatusCode.OK);
            await EvaluationScenario.PostAsync<PeriodPublicationDto>(client, school.Director,
                $"/api/tenant/grading/courses/{assignment.Id}/periods/{period}/publish", new PublishGradePeriodRequest(policy.Id), HttpStatusCode.OK);
        }
        var ready = await ReviewAsync();
        Assert.True(ready.CanReview);
        Assert.True(ready.CanApprove);
        Assert.False(ready.CanPublish);
        Assert.Null(ready.ApprovedReviewId);
        Assert.Empty(ready.Snapshots);
        using (var missingApproval = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post,
            "/api/tenant/report-cards/final/publish", new PublishSectionFinalRequest(school.SectionId, ready.SourceFingerprint!, "Reemisión anual con revisión explícita del tutor")))
            await EvaluationScenario.AssertProblemAsync(missingApproval, HttpStatusCode.Conflict, "ReportCard.FinalApprovalRequired");
        var review = await EvaluationScenario.PostAsync<SectionFinalReviewDto>(client, school.Director,
            "/api/tenant/report-cards/final-review/approve", new ApproveSectionFinalRequest(school.SectionId, ready.SourceFingerprint!), HttpStatusCode.OK);
        var published = await EvaluationScenario.PostAsync<FinalPublicationResultDto>(client, school.Director,
            "/api/tenant/report-cards/final/publish", new PublishSectionFinalRequest(school.SectionId, ready.SourceFingerprint!, "Reemisión anual con revisión explícita del tutor"), HttpStatusCode.OK);
        Assert.Equal(1, published.PublishedCount);
        var snapshot = Assert.Single((await ReviewAsync()).Snapshots);
        Assert.Equal(2, snapshot.VersionNumber);
        Assert.Equal(legacyId, snapshot.SupersedesSnapshotId);
        Assert.Equal(review.Id, snapshot.FinalReviewId);
        Assert.Equal(Assert.Single(published.SnapshotIds), snapshot.Id);

        // Comprobación de almacenamiento bajo el tutor actual y RLS real, nunca con el migrador.
        await using var appConnection = new NpgsqlConnection(fixture.AppRoleConnectionString);
        await appConnection.OpenAsync();
        await using var transaction = await appConnection.BeginTransactionAsync();
        await using var context = new NpgsqlCommand("SELECT set_config('app.execution_mode','tenant',true),set_config('app.current_tenant_id',@tenant,true),set_config('app.current_user_id',@user,true)", appConnection, transaction);
        context.Parameters.AddWithValue("tenant", school.TenantId.ToString()); context.Parameters.AddWithValue("user", member.UserId.ToString());
        await context.ExecuteNonQueryAsync();
        await using var query = new NpgsqlCommand("SELECT version_number, immutable_payload_json::text, final_review_id FROM report_card_snapshots WHERE id=@legacy", appConnection, transaction);
        query.Parameters.AddWithValue("legacy", legacyId);
        await using var reader = await query.ExecuteReaderAsync();
        Assert.True(await reader.ReadAsync());
        Assert.Equal(1, reader.GetInt32(0));
        using var preserved = System.Text.Json.JsonDocument.Parse(reader.GetString(1));
        Assert.Equal("final-v1-preserved", preserved.RootElement.GetProperty("Legacy").GetString());
        Assert.Equal(73, preserved.RootElement.GetProperty("Score").GetInt32());
        Assert.True(reader.IsDBNull(2));
        Assert.False(await reader.ReadAsync());

        async Task<FinalReviewWorkspaceDto> ReviewAsync()
        {
            using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get,
                $"/api/tenant/report-cards/final-review?sectionId={school.SectionId}");
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            return (await response.Content.ReadFromJsonAsync<FinalReviewWorkspaceDto>())!;
        }
    }

    private async Task<int> VisibleScoreCountAsync(Guid userId, Guid tenantId, bool rawDrafts = false)
    {
        await using var connection = new NpgsqlConnection(fixture.AppRoleConnectionString);
        await connection.OpenAsync();
        await using var tx = await connection.BeginTransactionAsync();
        await using var context = new NpgsqlCommand("SELECT set_config('app.execution_mode','tenant',true),set_config('app.current_tenant_id',@tenant,true),set_config('app.current_user_id',@user,true)", connection, tx);
        context.Parameters.AddWithValue("tenant", tenantId.ToString()); context.Parameters.AddWithValue("user", userId.ToString());
        await context.ExecuteNonQueryAsync();
        await using var count = new NpgsqlCommand(rawDrafts ? "SELECT count(*) FROM grade_entries" : "SELECT count(*) FROM published_grade_scores", connection, tx);
        return Convert.ToInt32(await count.ExecuteScalarAsync(), System.Globalization.CultureInfo.InvariantCulture);
    }
}
