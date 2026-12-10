using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Knorooms.Modules.Common.Persistence;
using Knorooms.Modules.Modules.Audit.Domain;
using Knorooms.Modules.Modules.Authorization.Domain;
using Knorooms.Modules.Modules.Authorization.Contracts;
using Knorooms.Modules.Modules.Entitlements.Contracts;
using Knorooms.Modules.Modules.Enrollments.Domain;
using Knorooms.Modules.Modules.Grading.Contracts;
using Knorooms.Modules.Modules.ReportCards.Contracts;
using Knorooms.Modules.Modules.ReportCards.Domain;
using Knorooms.SharedKernel.Authorization;
using Knorooms.SharedKernel.Results;
using Knorooms.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;

namespace Knorooms.Modules.Modules.ReportCards.Application;

internal sealed partial class ReportCardsService(ApplicationDbContext dbContext, ITenantContextAccessor tenantContextAccessor, ITenantAuthorizationService authorization, IEntitlementService entitlements) : IReportCardsService
{
    public async Task<Result<IReadOnlyList<TutoredSectionDto>>> ListTutoredSectionsAsync(CancellationToken cancellationToken = default)
    {
        var memberId = await ResolveTeacherAsync(cancellationToken);
        if (memberId is null) return Result.Success<IReadOnlyList<TutoredSectionDto>>([]);
        var sections = await dbContext.SectionTutorAssignments.AsNoTracking().Where(x => x.TutorMembershipId == memberId).Select(x => x.SectionId).ToArrayAsync(cancellationToken);
        var result = new List<TutoredSectionDto>();
        foreach (var id in sections)
        {
            var view = await BuildReviewAsync(id, memberId.Value, cancellationToken);
            if (view.IsFailure) continue;
            var workspace = view.Value;
            result.Add(new(id, workspace.AcademicYearId, workspace.AcademicYearName, workspace.SectionLabel, workspace.CanReview,
                workspace.PendingPublications.Count, workspace.BlockedReason, workspace.PendingPublications));
        }
        return Result.Success<IReadOnlyList<TutoredSectionDto>>(result);
    }

    public async Task<Result<FinalReviewWorkspaceDto>> GetFinalReviewAsync(Guid sectionId, CancellationToken cancellationToken = default)
    {
        var memberId = await ResolveTeacherAsync(cancellationToken);
        return memberId is null ? Result.Failure<FinalReviewWorkspaceDto>(NotTutor()) : await BuildReviewAsync(sectionId, memberId.Value, cancellationToken);
    }

    public async Task<Result<SectionFinalReviewDto>> ApproveFinalAsync(Guid sectionId, string sourceFingerprint, CancellationToken cancellationToken = default)
    {
        var memberId = await ResolveTeacherAsync(cancellationToken);
        if (memberId is null) return Result.Failure<SectionFinalReviewDto>(NotTutor());
        await using var tx = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantContextAccessor.Current.TenantId!.Value, cancellationToken);
        var result = await BuildReviewAsync(sectionId, memberId.Value, cancellationToken);
        if (result.IsFailure) return Result.Failure<SectionFinalReviewDto>(result.Error);
        var view = result.Value;
        if (!view.CanReview || view.SourceFingerprint != sourceFingerprint || !view.EvaluationPolicyVersionId.HasValue)
            return Result.Failure<SectionFinalReviewDto>(SourcesChanged());
        var closed = await dbContext.AcademicYears.AnyAsync(x => x.Id == view.AcademicYearId && x.IsClosed, cancellationToken);
        if (closed) return Result.Failure<SectionFinalReviewDto>(Error.Conflict("AcademicYear.Closed", "El año escolar está cerrado."));
        var existing = await dbContext.SectionFinalReviews.AsNoTracking().FirstOrDefaultAsync(x => x.SectionId == sectionId && x.TutorMembershipId == memberId && x.SourceFingerprint == sourceFingerprint, cancellationToken);
        if (existing is not null) return Result.Success(new SectionFinalReviewDto(existing.Id, existing.SourceFingerprint, existing.ApprovedAtUtc));
        if (!view.CanApprove) return Result.Failure<SectionFinalReviewDto>(Error.Forbidden("ReportCard.ReviewUnavailable", "La revisión final no permite nuevas aprobaciones."));
        var reviewResult = SectionFinalReview.Approve(tenantContextAccessor.Current.TenantId.Value, sectionId,
            view.EvaluationPolicyVersionId.Value, memberId.Value, sourceFingerprint, memberId.Value);
        if (reviewResult.IsFailure) return Result.Failure<SectionFinalReviewDto>(reviewResult.Error);
        var review = reviewResult.Value;
        dbContext.SectionFinalReviews.Add(review);
        Audit("report_card.final_approved", "SectionFinalReview", review.Id, "Revisión final de la sección aprobada explícitamente por su tutor.");
        await dbContext.SaveChangesAsync(cancellationToken); await tx.CommitAsync(cancellationToken);
        return Result.Success(new SectionFinalReviewDto(review.Id, review.SourceFingerprint, review.ApprovedAtUtc));
    }

    public async Task<Result<FinalPublicationResultDto>> PublishFinalAsync(Guid sectionId, string sourceFingerprint, string? correctionReason, CancellationToken cancellationToken = default)
    {
        var memberId = await ResolveTeacherAsync(cancellationToken);
        if (memberId is null) return Result.Failure<FinalPublicationResultDto>(NotTutor());
        await using var tx = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantContextAccessor.Current.TenantId!.Value, cancellationToken);
        var result = await BuildReviewAsync(sectionId, memberId.Value, cancellationToken);
        if (result.IsFailure) return Result.Failure<FinalPublicationResultDto>(result.Error);
        var view = result.Value;
        if (!view.CanReview || view.SourceFingerprint != sourceFingerprint) return Result.Failure<FinalPublicationResultDto>(SourcesChanged());
        if (view.ApprovedReviewId.HasValue && view.Snapshots.Any(x => x.FinalReviewId == view.ApprovedReviewId) && !view.CanPublish)
            return Result.Failure<FinalPublicationResultDto>(Error.Conflict("ReportCard.AlreadyPublished", "La final vigente ya fue publicada."));
        if (!view.CanPublish || !view.ApprovedReviewId.HasValue || !view.EvaluationPolicyVersionId.HasValue)
            return Result.Failure<FinalPublicationResultDto>(Error.Conflict("ReportCard.FinalApprovalRequired", "Aprueba la revisión final vigente antes de publicar; una aprobación antigua no es válida."));
        var enrollments = view.Students.Select(x => x.EnrollmentId).ToArray();
        var previous = await dbContext.ReportCardSnapshots.AsNoTracking().Where(x => enrollments.Contains(x.EnrollmentId) && x.PeriodCode == "FINAL").ToListAsync(cancellationToken);
        if (previous.Count > 0 && (string.IsNullOrWhiteSpace(correctionReason) || correctionReason.Trim().Length < 10 || correctionReason.Trim().Length > 400))
            return Result.Failure<FinalPublicationResultDto>(Error.Validation("ReportCard.CorrectionReasonRequired", "Rectificar boletines publicados exige un motivo de entre 10 y 400 caracteres."));
        var snapshots = new List<Guid>();
        foreach (var student in view.Students)
        {
            var payload = JsonSerializer.Serialize(new
            {
                Kind = "AnnualFinal",
                view.AcademicYearId,
                view.AcademicYearName,
                view.SectionId,
                view.SectionLabel,
                view.EvaluationPolicyVersionId,
                view.EvaluationPolicyName,
                view.SourceFingerprint,
                FinalCalculation = GradingWorkflowRules.FinalCalculation,
                Rounding = "TwoDecimalsAwayFromZero",
                Student = student,
                Subjects = view.Subjects,
                ApprovedReviewId = view.ApprovedReviewId.Value
            });
            var latest = previous.Where(x => x.EnrollmentId == student.EnrollmentId).OrderByDescending(x => x.VersionNumber).FirstOrDefault();
            var snapshotResult = latest is null
                ? ReportCardSnapshot.PublishInitial(tenantContextAccessor.Current.TenantId.Value, student.EnrollmentId,
                    view.EvaluationPolicyVersionId.Value, "FINAL", payload, memberId.Value, view.ApprovedReviewId)
                : latest.CreateCorrectedVersion(payload, memberId.Value, correctionReason!, view.ApprovedReviewId, view.EvaluationPolicyVersionId);
            if (snapshotResult.IsFailure) return Result.Failure<FinalPublicationResultDto>(snapshotResult.Error);
            dbContext.ReportCardSnapshots.Add(snapshotResult.Value); snapshots.Add(snapshotResult.Value.Id);
            Audit(latest is null ? "report_card.published" : "report_card.rectified", nameof(ReportCardSnapshot), snapshotResult.Value.Id,
                "Boletín final publicado desde una revisión anual aprobada; versión histórica conservada.");
        }
        await dbContext.SaveChangesAsync(cancellationToken); await tx.CommitAsync(cancellationToken);
        return Result.Success(new FinalPublicationResultDto(snapshots.Count, snapshots));
    }

    private async Task<Result<FinalReviewWorkspaceDto>> BuildReviewAsync(Guid sectionId, Guid memberId, CancellationToken ct)
    {
        var tutor = await dbContext.SectionTutorAssignments.AsNoTracking().SingleOrDefaultAsync(x => x.SectionId == sectionId && x.TutorMembershipId == memberId, ct);
        if (tutor is null) return Result.Failure<FinalReviewWorkspaceDto>(NotTutor());
        var section = await (from s in dbContext.SchoolSections.AsNoTracking()
                             join y in dbContext.AcademicYears.AsNoTracking() on s.AcademicYearId equals y.Id
                             join g in dbContext.GradeLevels.AsNoTracking() on s.GradeLevelId equals g.Id
                             where s.Id == sectionId
                             select new { Section = s, Year = y, Label = g.DisplayName + " · Sección " + s.Code }).SingleOrDefaultAsync(ct);
        if (section is null) return Result.Failure<FinalReviewWorkspaceDto>(NotTutor());
        var policy = await dbContext.EvaluationPolicyVersions.AsNoTracking().Where(x => x.AcademicYearId == section.Year.Id)
            .OrderByDescending(x => x.VersionNumber).ThenByDescending(x => x.CreatedAtUtc).ThenByDescending(x => x.Id).FirstOrDefaultAsync(ct);
        var roster = await (from e in dbContext.StudentEnrollments.AsNoTracking()
                            join s in dbContext.Students.AsNoTracking() on e.StudentId equals s.Id
                            where e.SectionId == sectionId && e.Status == EnrollmentStatus.Active
                            orderby s.FirstName, s.LastName
                            select new { Enrollment = e, Student = s }).ToListAsync(ct);
        var assignmentRows = await (from a in dbContext.TeacherAssignments.AsNoTracking()
                                    join subject in dbContext.Subjects.AsNoTracking() on a.SubjectId equals subject.Id
                                    where a.SectionId == sectionId
                                    select new { Assignment = a, Subject = subject }).ToListAsync(ct);
        var assignmentIds = assignmentRows.Select(x => x.Assignment.Id).ToArray();
        var publications = await dbContext.GradePeriodPublications.AsNoTracking().Where(x => assignmentIds.Contains(x.TeacherAssignmentId) && x.IsCurrent).ToListAsync(ct);
        var rosterFingerprint = GradingWorkflowRules.RosterFingerprint(roster.Select(x => x.Enrollment.Id));
        var minPassingScore = policy is null ? null : ReadMinPassingScore(policy.RulesSpecificationJson);
        var pending = new List<PendingFinalPublicationDto>();
        foreach (var assignment in assignmentRows.OrderBy(x => x.Subject.Code))
        {
            foreach (var period in GradingWorkflowRules.Periods)
            {
                var publication = publications.SingleOrDefault(x => x.TeacherAssignmentId == assignment.Assignment.Id && x.PeriodCode == period);
                var issue = publication is null
                    ? (Code: "PublicationMissing", Reason: "El docente todavía no ha publicado este período.")
                    : publication.PublishedByMembershipId != assignment.Assignment.TeacherMembershipId
                        ? (Code: "TeacherChanged", Reason: "La publicación corresponde a una asignación docente anterior; requiere regularizar su autoría.")
                        : policy is not null && publication.EvaluationPolicyVersionId != policy.Id
                            ? (Code: "PolicyChanged", Reason: "La publicación utiliza una política anterior; debe publicarse con la política vigente.")
                            : publication.RosterFingerprint != rosterFingerprint || publication.EnrollmentCount != roster.Count
                                ? (Code: "RosterChanged", Reason: "La matrícula activa cambió después de publicar este período; debe revisarse y publicarse nuevamente.")
                                : (Code: "", Reason: "");
                if (issue.Code.Length > 0)
                    pending.Add(new(assignment.Assignment.Id, assignment.Subject.Id, assignment.Subject.Code,
                        assignment.Subject.Name, period, issue.Code, issue.Reason));
            }
        }
        var history = await LoadSnapshotsAsync(sectionId, section.Label, section.Year.Name, ct);
        FinalReviewWorkspaceDto Blocked(string reason) => new(sectionId, section.Label, section.Year.Id, section.Year.Name, policy?.Id, policy is null ? null : $"{policy.Name} · v{policy.VersionNumber}",
            false, false, false, reason, null, null, [], [], history, pending);
        if (policy is null) return Result.Success(Blocked("Configura una política de evaluación para el año escolar antes de revisar las finales."));
        if (!minPassingScore.HasValue || !GradingWorkflowRules.SupportsAnnualFinal(policy.RulesSpecificationJson))
            return Result.Success(Blocked("La política vigente debe definir P1–P4, el promedio anual compatible y un umbral de aprobación válido."));
        if (roster.Count == 0) return Result.Success(Blocked("La sección no tiene estudiantes con matrícula activa."));
        if (assignmentRows.Count == 0) return Result.Success(Blocked("La sección no tiene materias con asignación docente."));
        if (pending.Count > 0) return Result.Success(Blocked($"Hay {pending.Count} publicaciones pendientes o incompatibles. Consulta el detalle por materia y período."));
        var publicationIds = publications.Select(x => x.Id).ToArray();
        // No consultar notas ajenas antes de completar la puerta de publicación de toda la sección.
        var scores = await dbContext.PublishedGradeScores.AsNoTracking().Where(x => publicationIds.Contains(x.PublicationId)).ToListAsync(ct);
        if (scores.Count != roster.Count * assignmentRows.Count * 4) return Result.Success(Blocked("Las publicaciones no contienen todas las notas requeridas."));
        var assignmentParts = string.Join(",", assignmentRows.OrderBy(x => x.Assignment.Id.ToString("D"), StringComparer.Ordinal)
            .Select(x => x.Assignment.Id.ToString("D") + ":" + x.Assignment.TeacherMembershipId.ToString("D")));
        var publicationParts = string.Join(",", publicationIds.Select(x => x.ToString("D")).Order(StringComparer.Ordinal));
        var source = $"{sectionId:D}|{policy!.Id:D}|{memberId:D}:{tutor.RevisionNumber}|{rosterFingerprint}|{assignmentParts}|{publicationParts}";
        var fingerprint = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(source)));
        var review = await dbContext.SectionFinalReviews.AsNoTracking().Where(x => x.SectionId == sectionId && x.TutorMembershipId == memberId && x.SourceFingerprint == fingerprint)
            .OrderByDescending(x => x.ApprovedAtUtc).FirstOrDefaultAsync(ct);
        var subjects = assignmentRows.OrderBy(x => x.Subject.Code).Select(x => new FinalSubjectDto(x.Subject.Id, x.Subject.Code, x.Subject.Name)).ToArray();
        var students = roster.Select(item => new FinalStudentDto(item.Enrollment.Id, item.Student.StudentCode, $"{item.Student.FirstName} {item.Student.LastName}",
            assignmentRows.Select(a =>
            {
                var periods = publications.Where(x => x.TeacherAssignmentId == a.Assignment.Id).ToDictionary(x => x.Id, x => x.PeriodCode);
                var periodScores = scores.Where(x => x.EnrollmentId == item.Enrollment.Id && periods.ContainsKey(x.PublicationId)).ToDictionary(x => periods[x.PublicationId], x => x.NumericScore);
                var finalScore = GradingWorkflowRules.Average(periodScores.Values);
                return new FinalSubjectScoreDto(a.Subject.Id, periodScores, finalScore, finalScore >= minPassingScore!.Value);
            }).ToArray())).ToArray();
        var currentPublished = review is not null && history.Count(x => x.FinalReviewId == review.Id) == roster.Count;
        var access = await authorization.ResolveUserAccessInCurrentTenantAsync(tenantContextAccessor.Current.UserId!.Value, false, ct);
        var entitlement = await entitlements.GetCurrentAsync(ct);
        var canWriteModule = entitlement.Modules.Any(x => x.Code == "reportcards" && x.CanWrite);
        return Result.Success(new FinalReviewWorkspaceDto(sectionId, section.Label, section.Year.Id, section.Year.Name, policy.Id, $"{policy.Name} · v{policy.VersionNumber}",
            true, !section.Year.IsClosed && review is null && canWriteModule && access.EffectivePermissions.Contains(PermissionCatalog.InstitutionReportCardsReview),
            !section.Year.IsClosed && review is not null && !currentPublished && canWriteModule && access.EffectivePermissions.Contains(PermissionCatalog.InstitutionReportCardsPublish),
            section.Year.IsClosed ? "El año escolar está cerrado." : currentPublished ? "La final vigente ya fue publicada." : null,
            fingerprint, review?.Id, subjects, students, history, pending));
    }

    private async Task<ReportCardSnapshotDto[]> LoadSnapshotsAsync(Guid sectionId, string sectionLabel, string yearName, CancellationToken ct)
    {
        var reviews = await dbContext.SectionFinalReviews.AsNoTracking().Where(x => x.SectionId == sectionId).Select(x => x.Id).ToArrayAsync(ct);
        var snapshots = await dbContext.ReportCardSnapshots.AsNoTracking().Where(x => x.FinalReviewId.HasValue && reviews.Contains(x.FinalReviewId.Value) && x.PeriodCode == "FINAL")
            .OrderByDescending(x => x.VersionNumber).ToListAsync(ct);
        var policyIds = snapshots.Select(x => x.EvaluationPolicyVersionId).Distinct().ToArray();
        var policies = await dbContext.EvaluationPolicyVersions.AsNoTracking().Where(x => policyIds.Contains(x.Id)).ToDictionaryAsync(x => x.Id, ct);
        var enrollmentIds = snapshots.Select(x => x.EnrollmentId).Distinct().ToArray();
        var students = await (from e in dbContext.StudentEnrollments.AsNoTracking()
                              join s in dbContext.Students.AsNoTracking() on e.StudentId equals s.Id
                              where enrollmentIds.Contains(e.Id)
                              select new { Enrollment = e, Student = s }).ToDictionaryAsync(x => x.Enrollment.Id, ct);
        return snapshots.Select(x =>
        {
            var student = students.GetValueOrDefault(x.EnrollmentId)?.Student;
            var name = student is null ? "Estudiante" : $"{student.FirstName} {student.LastName}";
            var policyName = policies.TryGetValue(x.EvaluationPolicyVersionId, out var p) ? $"{p.Name} ({p.PolicyCode} v{p.VersionNumber})" : "Política histórica";
            return new ReportCardSnapshotDto(x.Id, x.EnrollmentId, student?.Id ?? Guid.Empty, student?.StudentCode ?? "", name,
                sectionLabel, yearName, x.EvaluationPolicyVersionId, policyName, x.PeriodCode, x.VersionNumber, x.ImmutablePayloadJson,
                x.PublishedByMembershipId, "Tutor de sección", x.PublishedAtUtc, x.SupersedesSnapshotId, x.CorrectionReason, x.FinalReviewId);
        }).ToArray();
    }

    private async Task<Guid?> ResolveTeacherAsync(CancellationToken ct)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.ExecutionMode != DatabaseExecutionMode.Tenant || scope.TenantId is null || scope.UserId is null) return null;
        return await (from m in dbContext.TenantMemberships.AsNoTracking()
                      join u in dbContext.Users.AsNoTracking() on m.UserId equals u.Id
                      where m.TenantId == scope.TenantId && m.UserId == scope.UserId && m.Status == MembershipStatus.Active && u.IsActive &&
                      dbContext.TenantMembershipRoles.Any(mr => mr.MembershipId == m.Id && dbContext.InstitutionRoles.Any(r => r.Id == mr.RoleId && r.Code == SystemRoleCatalog.Teacher))
                      select (Guid?)m.Id).SingleOrDefaultAsync(ct);
    }
    private void Audit(string action, string type, Guid id, string summary) => dbContext.AuditLogs.Add(AuditLogEntry.Create(
        tenantContextAccessor.Current.TenantId, tenantContextAccessor.Current.UserId, tenantContextAccessor.Current.AccessType.ToString(), tenantContextAccessor.Current.SupportAccessGrantId,
        action, type, id.ToString(), summary));
    private static Error NotTutor() => Error.NotFound("ReportCard.TutorSectionNotFound", "La sección no está asignada a tu tutoría activa.");
    private static Error SourcesChanged() => Error.Conflict("ReportCard.SourcesChanged", "Las publicaciones, matrícula, tutor, carga o política cambiaron. Actualiza y revisa la final nuevamente.");
    public Task<ReportCardsOverviewDto> GetReportCardsOverviewAsync(Guid? academicYearId = null, Guid? sectionId = null, string? periodCode = null, CancellationToken cancellationToken = default) =>
        Task.FromResult(new ReportCardsOverviewDto(null, null, null, null, "FINAL", null, null, [], []));
    public Task<Result<ReportCardSnapshotDto>> PublishReportCardAsync(PublishReportCardCommand command, CancellationToken cancellationToken = default) =>
        Task.FromResult(Result.Failure<ReportCardSnapshotDto>(Error.Conflict("ReportCard.LegacyPublicationDisabled", "La final se publica por sección después de la revisión y aprobación del tutor; no se publican boletines parciales.")));
    private static decimal? ReadMinPassingScore(string rulesJson)
    {
        try
        {
            using var document = JsonDocument.Parse(rulesJson);
            if (document.RootElement.ValueKind == JsonValueKind.Object &&
                document.RootElement.TryGetProperty("MinPassingScore", out var score) &&
                score.ValueKind == JsonValueKind.Number && score.TryGetDecimal(out var minimum) &&
                minimum is >= 1 and <= 100)
            {
                return minimum;
            }
        }
        catch (JsonException) { }
        return null;
    }

}
