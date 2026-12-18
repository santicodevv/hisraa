using Hisraa.Modules.Common.Persistence;
using Hisraa.Modules.Modules.Audit.Domain;
using Hisraa.Modules.Modules.Authorization.Contracts;
using Hisraa.Modules.Modules.Authorization.Domain;
using Hisraa.Modules.Modules.Enrollments.Domain;
using Hisraa.Modules.Modules.Entitlements.Contracts;
using Hisraa.Modules.Modules.Grading.Contracts;
using Hisraa.Modules.Modules.Grading.Domain;
using Hisraa.SharedKernel.Authorization;
using Hisraa.SharedKernel.Results;
using Hisraa.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Hisraa.Modules.Modules.Grading.Application;

internal sealed partial class GradingService(ApplicationDbContext dbContext, ITenantContextAccessor tenantContextAccessor, ITenantAuthorizationService authorization, IEntitlementService entitlements) : IGradingService
{
    private static readonly string[] DefaultPeriods = ["P1", "P2", "P3", "P4"];

    public async Task<Result<IReadOnlyList<GradingCourseDto>>> ListMyCoursesAsync(CancellationToken cancellationToken = default)
    {
        var memberId = await ResolveTeacherAsync(cancellationToken);
        if (memberId is null) return Result.Success<IReadOnlyList<GradingCourseDto>>([]);
        var courses = await OwnCourses(memberId.Value).ToListAsync(cancellationToken);
        var ids = courses.Select(x => x.TeacherAssignmentId).ToArray();
        var publications = await dbContext.GradePeriodPublications.AsNoTracking()
            .Where(x => ids.Contains(x.TeacherAssignmentId)).ToListAsync(cancellationToken);
        return Result.Success<IReadOnlyList<GradingCourseDto>>(courses.Select(x => new GradingCourseDto(
            x.TeacherAssignmentId, x.AcademicYearId, x.AcademicYearName, x.SectionId, x.SectionLabel,
            x.SubjectId, x.SubjectName, x.IsClosed, PeriodDtos(publications.Where(p => p.TeacherAssignmentId == x.TeacherAssignmentId)))).ToArray());
    }

    public async Task<Result<GradingWorkspaceOverviewDto>> GetGradingWorkspaceOverviewAsync(Guid? academicYearId = null,
        Guid? sectionId = null, Guid? subjectId = null, string? periodCode = null, Guid? teacherAssignmentId = null,
        CancellationToken cancellationToken = default)
    {
        var requestedPeriod = string.IsNullOrWhiteSpace(periodCode) ? null : NormalizePeriod(periodCode);
        if (requestedPeriod is not null && !DefaultPeriods.Contains(requestedPeriod)) return Result.Failure<GradingWorkspaceOverviewDto>(InvalidPeriod());
        var period = requestedPeriod ?? "P1";
        var memberId = await ResolveTeacherAsync(cancellationToken);
        if (memberId is null) return teacherAssignmentId.HasValue
            ? Result.Failure<GradingWorkspaceOverviewDto>(CourseNotFound())
            : Result.Success(await PolicyWorkspaceAsync(academicYearId, period, cancellationToken));
        var query = OwnCourses(memberId.Value, teacherAssignmentId, sectionId, subjectId, academicYearId);
        var course = await query.FirstOrDefaultAsync(cancellationToken);
        if (course is null) return teacherAssignmentId.HasValue || sectionId.HasValue || subjectId.HasValue
            ? Result.Failure<GradingWorkspaceOverviewDto>(CourseNotFound())
            : Result.Success(await PolicyWorkspaceAsync(academicYearId, period, cancellationToken));
        var policies = await dbContext.EvaluationPolicyVersions.AsNoTracking().Where(x => x.AcademicYearId == course.AcademicYearId)
            .OrderByDescending(x => x.VersionNumber).ThenByDescending(x => x.CreatedAtUtc).ThenByDescending(x => x.Id).ToListAsync(cancellationToken);
        var policy = policies.FirstOrDefault();
        var publications = await dbContext.GradePeriodPublications.AsNoTracking().Where(x => x.TeacherAssignmentId == course.TeacherAssignmentId).ToListAsync(cancellationToken);
        var current = publications.Where(x => x.IsCurrent).ToArray();
        // Sin período pedido se abre el activo: el primero que aún no está publicado.
        period = requestedPeriod ?? ActivePeriod(current);
        var locked = current.Any(x => x.PeriodCode == period);
        var pendingPrevious = PendingPreviousPeriod(current, period);
        var roster = await (from e in dbContext.StudentEnrollments.AsNoTracking()
                            join student in dbContext.Students.AsNoTracking() on e.StudentId equals student.Id
                            where e.SectionId == course.SectionId && e.Status == EnrollmentStatus.Active
                            orderby student.FirstName, student.LastName
                            select new { Enrollment = e, Student = student }).ToListAsync(cancellationToken);
        var ids = roster.Select(x => x.Enrollment.Id).ToArray();
        var entries = await dbContext.GradeEntries.AsNoTracking().Where(x => ids.Contains(x.EnrollmentId) && x.SubjectId == course.SubjectId).ToListAsync(cancellationToken);
        var currentIds = current.Select(x => x.Id).ToArray();
        var publishedScores = await dbContext.PublishedGradeScores.AsNoTracking().Where(x => currentIds.Contains(x.PublicationId)).ToListAsync(cancellationToken);
        var rowBlocked = entries.Any(x => x.PeriodCode == period && (x.RecordedByMembershipId != memberId || x.TeacherAssignmentId != course.TeacherAssignmentId)) ||
            publications.Any(x => x.PeriodCode == period && x.PublishedByMembershipId != memberId);
        var policyReady = policy is not null && GradingWorkflowRules.SupportsAnnualFinal(policy.RulesSpecificationJson);
        var reason = course.IsClosed ? "El año escolar está cerrado." : !policyReady ? "Configura una política versionada de cuatro períodos para este año." :
            rowBlocked ? "Hay calificaciones históricas o de otro autor que requieren un traspaso explícito; no se pueden apropiar." : locked ? "El período está publicado; sus notas ya no se pueden editar." :
            pendingPrevious is not null ? $"Publica {pendingPrevious} para habilitar {period}." : null;
        var allPublished = !rowBlocked && policyReady && current.Length == 4 && current.All(x => x.PublishedByMembershipId == memberId && x.EvaluationPolicyVersionId == policy!.Id && x.RosterFingerprint == GradingWorkflowRules.RosterFingerprint(ids));
        var rows = roster.Select(item =>
        {
            var studentEntries = entries.Where(x => x.EnrollmentId == item.Enrollment.Id).ToArray();
            var entry = studentEntries.FirstOrDefault(x => x.PeriodCode == period);
            var periodScores = studentEntries.ToDictionary(x => x.PeriodCode, x => x.NumericScore);
            var finals = publishedScores.Where(x => x.EnrollmentId == item.Enrollment.Id).ToArray();
            var ownershipBlocked = (entry is not null && (entry.RecordedByMembershipId != memberId || entry.TeacherAssignmentId != course.TeacherAssignmentId)) ||
                    publications.Any(x => x.PeriodCode == period && x.PublishedByMembershipId != memberId);
            return new StudentGradebookRowDto(item.Enrollment.Id, item.Student.Id, item.Student.StudentCode,
                $"{item.Student.FirstName} {item.Student.LastName}", entry?.Id, entry?.NumericScore, entry?.Status.ToString(),
                entry is null ? null : entry.NumericScore >= (policy is null ? 70 : MapPolicyDto(policy, course.AcademicYearName).MinPassingScore),
                entry?.RecordedByMembershipId, null, null, null, entry?.CorrectionReason, entry?.UpdatedAtUtc ?? entry?.CreatedAtUtc,
                periodScores, allPublished && finals.Length == 4 ? GradingWorkflowRules.Average(finals.Select(x => x.NumericScore)) : null, locked, ownershipBlocked);
        }).ToArray();
        var graded = rows.Where(x => x.NumericScore.HasValue).ToArray();
        var access = await authorization.ResolveUserAccessInCurrentTenantAsync(tenantContextAccessor.Current.UserId!.Value, false, cancellationToken);
        var entitlement = await entitlements.GetCurrentAsync(cancellationToken);
        var canWriteModule = entitlement.Modules.Any(x => x.Code == "grading" && x.CanWrite);
        var canMutate = !course.IsClosed && policyReady && !rowBlocked && !locked && pendingPrevious is null && canWriteModule;
        var canRecord = canMutate && access.EffectivePermissions.Contains(PermissionCatalog.InstitutionGradingRecord);
        var canPublish = canMutate && access.EffectivePermissions.Contains(PermissionCatalog.InstitutionGradingPublish) && rows.Length > 0 && rows.All(x => x.NumericScore.HasValue);
        if (!canWriteModule) reason = "El módulo de calificaciones no permite escrituras.";
        return Result.Success(new GradingWorkspaceOverviewDto(course.AcademicYearId, course.AcademicYearName, course.SectionId, course.SectionLabel,
            course.SubjectId, course.SubjectName, period, policies.Select(x => MapPolicyDto(x, course.AcademicYearName)).ToArray(),
            policy is null ? null : MapPolicyDto(policy, course.AcademicYearName),
            new(rows.Length, graded.Length, 0, locked ? graded.Length : 0, graded.Length == 0 ? 0 : GradingWorkflowRules.Average(graded.Select(x => x.NumericScore!.Value)), rows.Count(x => x.IsPassing == true), policy is null ? 70 : MapPolicyDto(policy, course.AcademicYearName).MinPassingScore),
            rows, course.TeacherAssignmentId, canRecord, canPublish,
            !course.IsClosed && locked && !rowBlocked && canWriteModule && access.EffectivePermissions.Contains(PermissionCatalog.InstitutionGradingPublish), reason, PeriodDtos(publications)));
    }

    public async Task<Result<GradesBatchRecordResultDto>> RecordSectionGradesBatchAsync(RecordSectionGradesBatchCommand command, CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        var memberId = await ResolveTeacherAsync(cancellationToken);
        if (memberId is null) return Result.Failure<GradesBatchRecordResultDto>(CourseNotFound());
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(scope.TenantId!.Value, cancellationToken);
        var query = OwnCourses(memberId.Value, command.TeacherAssignmentId, command.SectionId, command.SubjectId);
        var course = await query.SingleOrDefaultAsync(cancellationToken);
        if (course is null) return Result.Failure<GradesBatchRecordResultDto>(CourseNotFound());
        if (course.IsClosed) return Result.Failure<GradesBatchRecordResultDto>(ClosedYear());
        var period = NormalizePeriod(command.PeriodCode);
        if (!DefaultPeriods.Contains(period)) return Result.Failure<GradesBatchRecordResultDto>(InvalidPeriod());
        var policy = await ActivePolicyAsync(course.AcademicYearId, cancellationToken);
        if (policy is null || policy.Id != command.EvaluationPolicyVersionId || !GradingWorkflowRules.SupportsAnnualFinal(policy.RulesSpecificationJson))
            return Result.Failure<GradesBatchRecordResultDto>(InvalidPolicy());
        if (await dbContext.GradePeriodPublications.AnyAsync(x => x.TeacherAssignmentId == course.TeacherAssignmentId && x.PeriodCode == period && x.IsCurrent, cancellationToken))
            return Result.Failure<GradesBatchRecordResultDto>(Error.Conflict("Grading.PeriodPublished", "Reabre explícitamente el período con un motivo antes de corregirlo."));
        var pendingBeforeRecord = PendingPreviousPeriod(await CurrentPublicationsAsync(course.TeacherAssignmentId, cancellationToken), period);
        if (pendingBeforeRecord is not null) return Result.Failure<GradesBatchRecordResultDto>(PreviousPeriodPending(pendingBeforeRecord, period));
        if (command.Grades.Count == 0 || command.Grades.Select(x => x.EnrollmentId).Distinct().Count() != command.Grades.Count)
            return Result.Failure<GradesBatchRecordResultDto>(Error.Validation("Grading.InvalidBatch", "Incluye al menos un estudiante y no repitas matrículas."));
        if (command.Grades.Any(x => x.NumericScore is < 0 or > 100 || decimal.Round(x.NumericScore, 2) != x.NumericScore))
            return Result.Failure<GradesBatchRecordResultDto>(Error.Validation("GradeEntry.InvalidScore", "La calificación debe estar entre 0 y 100 y tener como máximo dos decimales."));
        var ids = command.Grades.Select(x => x.EnrollmentId).ToArray();
        if (await dbContext.StudentEnrollments.CountAsync(x => x.SectionId == course.SectionId && x.Status == EnrollmentStatus.Active && ids.Contains(x.Id), cancellationToken) != ids.Length)
            return Result.Failure<GradesBatchRecordResultDto>(Error.Validation("Grading.InvalidSectionEnrollment", "Una o más matrículas no pertenecen al curso activo."));
        var existing = await dbContext.GradeEntries.Where(x => x.SubjectId == course.SubjectId && x.PeriodCode == period && ids.Contains(x.EnrollmentId)).ToDictionaryAsync(x => x.EnrollmentId, cancellationToken);
        if (existing.Values.Any(x => x.RecordedByMembershipId != memberId || x.TeacherAssignmentId != course.TeacherAssignmentId))
            return Result.Failure<GradesBatchRecordResultDto>(OwnershipConflict());
        var created = 0;
        foreach (var input in command.Grades)
        {
            if (existing.TryGetValue(input.EnrollmentId, out var entry))
            {
                var bound = entry.BindDraftPolicy(policy.Id);
                if (bound.IsFailure) return Result.Failure<GradesBatchRecordResultDto>(bound.Error);
                var updated = entry.UpdateScore(input.NumericScore, memberId.Value, input.CorrectionReason);
                if (updated.IsFailure) return Result.Failure<GradesBatchRecordResultDto>(updated.Error);
            }
            else
            {
                var recorded = GradeEntry.RecordDraft(scope.TenantId.Value, input.EnrollmentId, course.SubjectId, policy.Id, period, input.NumericScore, memberId.Value, course.TeacherAssignmentId);
                if (recorded.IsFailure) return Result.Failure<GradesBatchRecordResultDto>(recorded.Error);
                dbContext.GradeEntries.Add(recorded.Value); created++;
            }
        }
        Audit("grading.batch_recorded", course.TeacherAssignmentId.ToString(), $"Notas propias {period}: {created} nuevas, {command.Grades.Count - created} borradores actualizados.");
        try { await dbContext.SaveChangesAsync(cancellationToken); await transaction.CommitAsync(cancellationToken); }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        { return Result.Failure<GradesBatchRecordResultDto>(OwnershipConflict()); }
        return Result.Success(new GradesBatchRecordResultDto(course.SectionId, course.SubjectId, period, command.Grades.Count, created, command.Grades.Count - created));
    }

    public async Task<Result<PeriodPublicationDto>> PublishPeriodAsync(Guid assignmentId, string periodCode, Guid policyId, CancellationToken cancellationToken = default)
    {
        var memberId = await ResolveTeacherAsync(cancellationToken);
        if (memberId is null) return Result.Failure<PeriodPublicationDto>(CourseNotFound());
        await using var tx = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantContextAccessor.Current.TenantId!.Value, cancellationToken);
        var course = await OwnCourses(memberId.Value, assignmentId).SingleOrDefaultAsync(cancellationToken);
        if (course is null) return Result.Failure<PeriodPublicationDto>(CourseNotFound());
        if (course.IsClosed) return Result.Failure<PeriodPublicationDto>(ClosedYear());
        var period = NormalizePeriod(periodCode);
        if (!DefaultPeriods.Contains(period)) return Result.Failure<PeriodPublicationDto>(InvalidPeriod());
        var policy = await ActivePolicyAsync(course.AcademicYearId, cancellationToken);
        if (policy is null || policy.Id != policyId || !GradingWorkflowRules.SupportsAnnualFinal(policy.RulesSpecificationJson)) return Result.Failure<PeriodPublicationDto>(InvalidPolicy());
        var previous = await dbContext.GradePeriodPublications.Where(x => x.TeacherAssignmentId == assignmentId && x.PeriodCode == period).OrderByDescending(x => x.VersionNumber).FirstOrDefaultAsync(cancellationToken);
        if (previous is not null && previous.PublishedByMembershipId != memberId) return Result.Failure<PeriodPublicationDto>(OwnershipConflict());
        if (previous?.IsCurrent == true) return Result.Failure<PeriodPublicationDto>(Error.Conflict("Grading.PeriodPublished", "El período ya está publicado."));
        var pendingBeforePublish = PendingPreviousPeriod(await CurrentPublicationsAsync(assignmentId, cancellationToken), period);
        if (pendingBeforePublish is not null) return Result.Failure<PeriodPublicationDto>(PreviousPeriodPending(pendingBeforePublish, period));
        var ids = await dbContext.StudentEnrollments.AsNoTracking().Where(x => x.SectionId == course.SectionId && x.Status == EnrollmentStatus.Active).Select(x => x.Id).ToArrayAsync(cancellationToken);
        var entries = await dbContext.GradeEntries.Where(x => ids.Contains(x.EnrollmentId) && x.SubjectId == course.SubjectId && x.PeriodCode == period).ToListAsync(cancellationToken);
        if (ids.Length == 0 || entries.Count != ids.Length) return Result.Failure<PeriodPublicationDto>(Error.Conflict("Grading.IncompletePeriod", "Completa las notas de todos los estudiantes activos antes de publicar."));
        if (entries.Any(x => x.RecordedByMembershipId != memberId || x.TeacherAssignmentId != assignmentId || x.EvaluationPolicyVersionId != policyId)) return Result.Failure<PeriodPublicationDto>(OwnershipConflict());
        var publicationResult = GradePeriodPublication.Publish(tenantContextAccessor.Current.TenantId.Value, assignmentId, course.SectionId, course.AcademicYearId, policyId,
            period, (previous?.VersionNumber ?? 0) + 1, memberId.Value, GradingWorkflowRules.RosterFingerprint(ids), ids.Length, previous?.Id);
        if (publicationResult.IsFailure) return Result.Failure<PeriodPublicationDto>(publicationResult.Error);
        var publication = publicationResult.Value;
        dbContext.GradePeriodPublications.Add(publication);
        foreach (var entry in entries)
        { dbContext.PublishedGradeScores.Add(PublishedGradeScore.Capture(publication.TenantId, publication.Id, entry.EnrollmentId, entry.NumericScore).Value); entry.MarkPublished(); }
        Audit("grading.period_published", publication.Id.ToString(), $"Publicación propia {period} v{publication.VersionNumber}; {ids.Length} estudiantes.");
        await dbContext.SaveChangesAsync(cancellationToken);
        await tx.CommitAsync(cancellationToken);
        return Result.Success(new PeriodPublicationDto(period, publication.Id, publication.VersionNumber, true, publication.PublishedAtUtc));
    }

    public async Task<Result> ReopenPeriodAsync(Guid assignmentId, string periodCode, string reason, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(reason) || reason.Trim().Length < 5 || reason.Trim().Length > 400)
            return Result.Failure(Error.Validation("Grading.CorrectionReasonRequired", "Indica un motivo de corrección de entre 5 y 400 caracteres."));
        var memberId = await ResolveTeacherAsync(cancellationToken);
        if (memberId is null) return Result.Failure(CourseNotFound());
        await using var tx = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantContextAccessor.Current.TenantId!.Value, cancellationToken);
        var course = await OwnCourses(memberId.Value, assignmentId).SingleOrDefaultAsync(cancellationToken);
        if (course is null) return Result.Failure(CourseNotFound());
        if (course.IsClosed) return Result.Failure(ClosedYear());
        var period = NormalizePeriod(periodCode);
        var publication = await dbContext.GradePeriodPublications.SingleOrDefaultAsync(x => x.TeacherAssignmentId == assignmentId && x.PeriodCode == period && x.IsCurrent, cancellationToken);
        if (publication is null) return Result.Failure(Error.Conflict("Grading.PeriodNotPublished", "No hay una publicación vigente para reabrir."));
        if (publication.PublishedByMembershipId != memberId) return Result.Failure(OwnershipConflict());
        publication.Reopen();
        await dbContext.SaveChangesAsync(cancellationToken);
        var entries = await dbContext.GradeEntries.Where(x => x.TeacherAssignmentId == assignmentId && x.PeriodCode == period && x.RecordedByMembershipId == memberId).ToListAsync(cancellationToken);
        foreach (var entry in entries) entry.ReopenForCorrection(reason);
        Audit("grading.period_reopened", publication.Id.ToString(), $"Rectificación explícita del período {period}; nueva revisión final requerida.");
        await dbContext.SaveChangesAsync(cancellationToken); await tx.CommitAsync(cancellationToken);
        return Result.Success();
    }

    public Task<Result<GradeEntryDto>> ApproveGradeEntryAsync(Guid gradeEntryId, CancellationToken cancellationToken = default) =>
        Task.FromResult(Result.Failure<GradeEntryDto>(Error.Conflict("Grading.LegacyApprovalDisabled", "La revisión final corresponde al tutor de la sección después de las cuatro publicaciones de todas las materias.")));

    private async Task<Guid?> ResolveTeacherAsync(CancellationToken ct)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.ExecutionMode != DatabaseExecutionMode.Tenant || scope.TenantId is null || scope.UserId is null) return null;
        return await (from m in dbContext.TenantMemberships.AsNoTracking()
                      join u in dbContext.Users.AsNoTracking() on m.UserId equals u.Id
                      where m.TenantId == scope.TenantId && m.UserId == scope.UserId && m.Status == MembershipStatus.Active && u.IsActive &&
                          dbContext.TenantMembershipRoles.Any(mr => mr.TenantId == m.TenantId && mr.MembershipId == m.Id &&
                              dbContext.InstitutionRoles.Any(r => r.TenantId == mr.TenantId && r.Id == mr.RoleId && r.Code == SystemRoleCatalog.Teacher))
                      select (Guid?)m.Id).SingleOrDefaultAsync(ct);
    }
    private IQueryable<OwnCourse> OwnCourses(Guid memberId, Guid? assignmentId = null, Guid? sectionId = null, Guid? subjectId = null, Guid? yearId = null) => from a in dbContext.TeacherAssignments.AsNoTracking()
                                                                                                                                                               join y in dbContext.AcademicYears.AsNoTracking() on a.AcademicYearId equals y.Id
                                                                                                                                                               join s in dbContext.SchoolSections.AsNoTracking() on a.SectionId equals s.Id
                                                                                                                                                               join g in dbContext.GradeLevels.AsNoTracking() on s.GradeLevelId equals g.Id
                                                                                                                                                               join subject in dbContext.Subjects.AsNoTracking() on a.SubjectId equals subject.Id
                                                                                                                                                               where a.TenantId == tenantContextAccessor.Current.TenantId && a.TeacherMembershipId == memberId &&
                                                                                                                                                                   (!assignmentId.HasValue || a.Id == assignmentId) && (!sectionId.HasValue || a.SectionId == sectionId) &&
                                                                                                                                                                   (!subjectId.HasValue || a.SubjectId == subjectId) && (!yearId.HasValue || a.AcademicYearId == yearId)
                                                                                                                                                               orderby y.StartDate descending, g.DisplayName, s.Code, subject.Name
                                                                                                                                                               select new OwnCourse(a.Id, y.Id, y.Name, s.Id, g.DisplayName + " · Sección " + s.Code, subject.Id, subject.Name, y.IsClosed);
    private Task<EvaluationPolicyVersion?> ActivePolicyAsync(Guid yearId, CancellationToken ct) => dbContext.EvaluationPolicyVersions.AsNoTracking()
        .Where(x => x.AcademicYearId == yearId).OrderByDescending(x => x.VersionNumber).ThenByDescending(x => x.CreatedAtUtc).ThenByDescending(x => x.Id).FirstOrDefaultAsync(ct);
    private static PeriodPublicationDto[] PeriodDtos(IEnumerable<GradePeriodPublication> publications) => DefaultPeriods.Select(period =>
    { var p = publications.Where(x => x.PeriodCode == period).OrderByDescending(x => x.VersionNumber).FirstOrDefault(); return new PeriodPublicationDto(period, p?.Id, p?.VersionNumber ?? 0, p?.IsCurrent == true, p?.PublishedAtUtc); }).ToArray();
    private void Audit(string action, string id, string summary) => dbContext.AuditLogs.Add(AuditLogEntry.Create(
        tenantContextAccessor.Current.TenantId, tenantContextAccessor.Current.UserId, tenantContextAccessor.Current.AccessType.ToString(),
        tenantContextAccessor.Current.SupportAccessGrantId, action, "Grading", id, summary));
    private async Task<GradingWorkspaceOverviewDto> PolicyWorkspaceAsync(Guid? yearId, string period, CancellationToken ct)
    {
        var query = dbContext.AcademicYears.AsNoTracking().AsQueryable();
        if (yearId.HasValue) query = query.Where(x => x.Id == yearId.Value);
        var year = await query.OrderBy(x => x.IsClosed).ThenByDescending(x => x.StartDate).FirstOrDefaultAsync(ct);
        if (year is null) return EmptyWorkspace(period, "No hay un año escolar disponible.");
        var policies = await dbContext.EvaluationPolicyVersions.AsNoTracking().Where(x => x.AcademicYearId == year.Id)
            .OrderByDescending(x => x.VersionNumber).ThenByDescending(x => x.CreatedAtUtc).ThenByDescending(x => x.Id).ToListAsync(ct);
        var mapped = policies.Select(x => MapPolicyDto(x, year.Name)).ToArray();
        return EmptyWorkspace(period, "No tienes materias asignadas.") with
        { SelectedAcademicYearId = year.Id, SelectedAcademicYearName = year.Name, Policies = mapped, ActivePolicy = mapped.FirstOrDefault() };
    }
    private static GradingWorkspaceOverviewDto EmptyWorkspace(string period, string reason) => new(null, null, null, null, null, null, period, [], null,
        new(0, 0, 0, 0, 0, 0, 70), [], BlockedReason: reason, PeriodPublications: DefaultPeriods.Select(p => new PeriodPublicationDto(p, null, 0, false, null)).ToArray());
    private static string NormalizePeriod(string period) => period.Trim().ToUpperInvariant();
    private Task<GradePeriodPublication[]> CurrentPublicationsAsync(Guid assignmentId, CancellationToken ct) => dbContext.GradePeriodPublications.AsNoTracking()
        .Where(x => x.TeacherAssignmentId == assignmentId && x.IsCurrent).ToArrayAsync(ct);
    /// <summary>Los períodos se califican en orden: P2 se habilita cuando P1 está publicado, y así sucesivamente.</summary>
    private static string? PendingPreviousPeriod(IEnumerable<GradePeriodPublication> current, string period)
    {
        var published = current.Select(x => x.PeriodCode).ToHashSet(StringComparer.Ordinal);
        return DefaultPeriods.TakeWhile(x => x != period).FirstOrDefault(x => !published.Contains(x));
    }
    private static string ActivePeriod(IEnumerable<GradePeriodPublication> current)
    {
        var published = current.Select(x => x.PeriodCode).ToHashSet(StringComparer.Ordinal);
        return DefaultPeriods.FirstOrDefault(x => !published.Contains(x)) ?? DefaultPeriods[^1];
    }
    private static Error PreviousPeriodPending(string pending, string period) => Error.Conflict("Grading.PreviousPeriodPending",
        $"Publica {pending} antes de registrar o publicar {period}. Los períodos se califican en orden.");
    private static Error CourseNotFound() => Error.NotFound("Grading.CourseNotFound", "La materia y el curso no pertenecen a tu carga docente activa.");
    private static Error ClosedYear() => Error.Conflict("AcademicYear.Closed", "El año escolar está cerrado.");
    private static Error InvalidPeriod() => Error.Validation("Grading.InvalidPeriod", "Selecciona P1, P2, P3 o P4. La final se calcula desde publicaciones y no se registra manualmente.");
    private static Error InvalidPolicy() => Error.Validation("Grading.InvalidPolicyVersion", "Selecciona la política vigente del año con promedio aritmético de cuatro notas consolidadas.");
    private static Error OwnershipConflict() => Error.Conflict("Grading.OwnershipConflict", "Existen notas históricas o de otro autor para esta carga; se requiere un traspaso explícito y no se pueden apropiar.");
    private sealed record OwnCourse(Guid TeacherAssignmentId, Guid AcademicYearId, string AcademicYearName, Guid SectionId, string SectionLabel, Guid SubjectId, string SubjectName, bool IsClosed);
}
