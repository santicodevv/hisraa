using System.Text.Json;
using Hisraa.Modules.Common.Persistence;
using Hisraa.Modules.Modules.Audit.Domain;
using Hisraa.Modules.Modules.Authorization.Contracts;
using Hisraa.Modules.Modules.Enrollments.Contracts;
using Hisraa.Modules.Modules.Enrollments.Domain;
using Hisraa.Modules.Modules.Entitlements.Contracts;
using Hisraa.Modules.Modules.Grading.Contracts;
using Hisraa.SharedKernel.Authorization;
using Hisraa.SharedKernel.Results;
using Hisraa.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;

namespace Hisraa.Modules.Modules.Enrollments.Application;

/// <summary>
/// Reinscripción y promoción: calcula el resultado de cada estudiante del año de origen a partir de las notas
/// finales publicadas (media de P1–P4) y la regla del colegio, y registra la decisión de reinscripción.
/// </summary>
internal sealed partial class ReinscriptionService(
    ApplicationDbContext dbContext,
    ITenantContextAccessor tenantContextAccessor,
    ITenantAuthorizationService authorization,
    IEntitlementService entitlements) : IReinscriptionService
{
    private const decimal DefaultMinPassingScore = 70m;

    private static readonly EnrollmentStatus[] YearEndStatuses =
        [EnrollmentStatus.Active, EnrollmentStatus.Promoted, EnrollmentStatus.Repeated];

    public async Task<Result<PromotionRuleDto>> GetRuleAsync(CancellationToken cancellationToken = default)
    {
        if (RequireTenant() is not { } tenantId)
        {
            return Result.Failure<PromotionRuleDto>(TenantRequired());
        }

        return Result.Success(await LoadRuleAsync(tenantId, cancellationToken));
    }

    public async Task<Result<PromotionRuleDto>> UpdateRuleAsync(Guid actorUserId, UpdatePromotionRuleCommand command, CancellationToken cancellationToken = default)
    {
        if (RequireTenant() is not { } tenantId)
        {
            return Result.Failure<PromotionRuleDto>(TenantRequired());
        }

        var settings = new PromotionSettings(command.AllowPendingSubjects, command.MaxPendingSubjects, command.UseSpecialEvaluation, command.TechnicalFailureRepeats);
        var rule = await dbContext.PromotionRules.FirstOrDefaultAsync(x => x.TenantId == tenantId, cancellationToken);
        Result changed;
        if (rule is null)
        {
            var created = PromotionRule.Create(tenantId, settings);
            changed = created.IsSuccess ? Result.Success() : Result.Failure(created.Error);
            if (created.IsSuccess)
            {
                rule = created.Value;
                dbContext.PromotionRules.Add(rule);
            }
        }
        else
        {
            changed = rule.Change(settings);
        }

        if (changed.IsFailure)
        {
            return Result.Failure<PromotionRuleDto>(changed.Error);
        }

        AddAudit(tenantId, actorUserId, "promotion_rule.updated", nameof(PromotionRule), rule!.Id,
            $"Regla de promoción: pendientes {(settings.AllowPendingSubjects ? $"hasta {settings.MaxPendingSubjects}" : "no permitidas")}, " +
            $"evaluación especial {(settings.UseSpecialEvaluation ? "sí" : "no")}, materia técnica reprobada repite {(settings.TechnicalFailureRepeats ? "sí" : "no")}.");
        await dbContext.SaveChangesAsync(cancellationToken);
        return Result.Success(ToDto(rule.Settings, false));
    }

    public async Task<Result<ReinscriptionOverviewDto>> GetOverviewAsync(Guid sourceAcademicYearId, Guid targetAcademicYearId, CancellationToken cancellationToken = default)
    {
        if (RequireTenant() is not { } tenantId)
        {
            return Result.Failure<ReinscriptionOverviewDto>(TenantRequired());
        }

        var years = await ValidateYearsAsync(tenantId, sourceAcademicYearId, targetAcademicYearId, requireOpenTarget: false, cancellationToken);
        if (years.IsFailure)
        {
            return Result.Failure<ReinscriptionOverviewDto>(years.Error);
        }

        return Result.Success(await BuildOverviewAsync(tenantId, sourceAcademicYearId, targetAcademicYearId, cancellationToken));
    }

    public async Task<Result<SaveReinscriptionsResultDto>> SaveAsync(Guid actorUserId, Guid sourceAcademicYearId, Guid targetAcademicYearId,
        IReadOnlyList<ReinscriptionItemCommand> items, CancellationToken cancellationToken = default)
    {
        if (RequireTenant() is not { } tenantId)
        {
            return Result.Failure<SaveReinscriptionsResultDto>(TenantRequired());
        }

        var years = await ValidateYearsAsync(tenantId, sourceAcademicYearId, targetAcademicYearId, requireOpenTarget: true, cancellationToken);
        if (years.IsFailure)
        {
            return Result.Failure<SaveReinscriptionsResultDto>(years.Error);
        }

        if (items.Count == 0 || items.Select(x => x.SourceEnrollmentId).Distinct().Count() != items.Count)
        {
            return Result.Failure<SaveReinscriptionsResultDto>(Error.Validation("Reinscription.InvalidBatch", "Incluye al menos un estudiante y no repitas matrículas."));
        }

        var overview = await BuildOverviewAsync(tenantId, sourceAcademicYearId, targetAcademicYearId, cancellationToken);
        var rows = overview.Rows.ToDictionary(x => x.SourceEnrollmentId);
        var gradeIds = await dbContext.GradeLevels.AsNoTracking().Where(g => g.TenantId == tenantId).Select(g => g.Id).ToListAsync(cancellationToken);
        var requirementIds = await dbContext.EnrollmentDocumentRequirements.AsNoTracking()
            .Where(r => r.TenantId == tenantId && r.IsActive).Select(r => r.Id).ToListAsync(cancellationToken);
        var sourceIds = items.Select(x => x.SourceEnrollmentId).ToArray();
        var existing = await dbContext.StudentReinscriptions
            .Where(x => x.TenantId == tenantId && sourceIds.Contains(x.SourceEnrollmentId))
            .ToDictionaryAsync(x => x.SourceEnrollmentId, cancellationToken);

        foreach (var item in items)
        {
            if (!rows.TryGetValue(item.SourceEnrollmentId, out var row))
            {
                return Result.Failure<SaveReinscriptionsResultDto>(Error.Validation("Reinscription.InvalidEnrollment",
                    "Una o más matrículas no pertenecen al año de origen."));
            }

            if (!Enum.TryParse<ReinscriptionStatus>(item.Status, ignoreCase: true, out var status))
            {
                return Result.Failure<SaveReinscriptionsResultDto>(Error.Validation("Reinscription.InvalidStatus", "Estado de reinscripción no válido."));
            }

            var computed = Enum.Parse<PromotionResult>(row.ComputedResult);
            var final = computed;
            if (!string.IsNullOrWhiteSpace(item.FinalResult) && !Enum.TryParse(item.FinalResult, ignoreCase: true, out final))
            {
                return Result.Failure<SaveReinscriptionsResultDto>(Error.Validation("Reinscription.InvalidResult", "Resultado de promoción no válido."));
            }

            if (item.TargetGradeLevelId is { } grade && !gradeIds.Contains(grade))
            {
                return Result.Failure<SaveReinscriptionsResultDto>(Error.Validation("Reinscription.InvalidGrade", "Selecciona un grado de la institución."));
            }

            var received = item.ReceivedRequirementIds ?? [];
            if (received.Any(id => !requirementIds.Contains(id)))
            {
                return Result.Failure<SaveReinscriptionsResultDto>(Error.Validation("Reinscription.InvalidDocuments",
                    "Uno o más documentos no pertenecen al catálogo activo de la institución."));
            }

            var decision = new ReinscriptionDecision(status, item.TargetGradeLevelId, computed, final, row.FailedSubjectsCount, received, item.Notes,
                PendingSubjectIdsOf(row));
            Result applied;
            Guid resourceId;
            if (existing.TryGetValue(item.SourceEnrollmentId, out var current))
            {
                applied = current.Change(targetAcademicYearId, decision, actorUserId);
                resourceId = current.Id;
            }
            else
            {
                var created = StudentReinscription.Create(tenantId, row.StudentId, row.SourceEnrollmentId, targetAcademicYearId, decision, actorUserId);
                applied = created.IsSuccess ? Result.Success() : Result.Failure(created.Error);
                resourceId = created.IsSuccess ? created.Value.Id : Guid.Empty;
                if (created.IsSuccess)
                {
                    dbContext.StudentReinscriptions.Add(created.Value);
                }
            }

            if (applied.IsFailure)
            {
                return Result.Failure<SaveReinscriptionsResultDto>(applied.Error);
            }

            AddAudit(tenantId, actorUserId, status == ReinscriptionStatus.Reinscribed ? "reinscription.reinscribed" : "reinscription.not_returning",
                nameof(StudentReinscription), resourceId, $"Reinscripción de {row.StudentCode}: {status}, resultado {final}.");
        }

        await dbContext.SaveChangesAsync(cancellationToken);
        var refreshed = await BuildOverviewAsync(tenantId, sourceAcademicYearId, targetAcademicYearId, cancellationToken);
        return Result.Success(new SaveReinscriptionsResultDto(items.Count, refreshed));
    }

    public async Task<Result<SubjectOutcomeDto>> RecordRecoveryAsync(Guid actorUserId, RecordSubjectRecoveryCommand command, CancellationToken cancellationToken = default)
    {
        if (RequireTenant() is not { } tenantId)
        {
            return Result.Failure<SubjectOutcomeDto>(TenantRequired());
        }

        var enrollmentInYear = await dbContext.StudentEnrollments.AsNoTracking()
            .AnyAsync(e => e.TenantId == tenantId && e.Id == command.SourceEnrollmentId && e.AcademicYearId == command.SourceAcademicYearId, cancellationToken);
        if (!enrollmentInYear)
        {
            return Result.Failure<SubjectOutcomeDto>(Error.NotFound("Recovery.EnrollmentNotFound", "El estudiante no pertenece a ese año escolar."));
        }

        var yearClosed = await dbContext.AcademicYears.AsNoTracking()
            .Where(y => y.TenantId == tenantId && y.Id == command.SourceAcademicYearId).Select(y => y.IsClosed).FirstOrDefaultAsync(cancellationToken);
        if (!yearClosed)
        {
            return Result.Failure<SubjectOutcomeDto>(Error.Conflict("Recovery.YearOpen",
                "Cierra el año escolar antes de registrar recuperaciones: las notas finales aún pueden cambiar."));
        }

        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantId, cancellationToken);
        var overview = await BuildOverviewAsync(tenantId, command.SourceAcademicYearId, command.SourceAcademicYearId, cancellationToken);
        var row = overview.Rows.SingleOrDefault(r => r.SourceEnrollmentId == command.SourceEnrollmentId);
        var subject = row?.Subjects.SingleOrDefault(x => x.SubjectId == command.SubjectId);
        if (row is null || subject is null || !subject.IsFailed)
        {
            return Result.Failure<SubjectOutcomeDto>(Error.Validation("Recovery.SubjectNotFailed", "Solo se recuperan materias reprobadas en el año."));
        }

        if (subject.RecoveryStatus == nameof(RecoveryStatus.NotRequired))
        {
            return Result.Failure<SubjectOutcomeDto>(Error.Conflict("Recovery.NotRequired",
                "El estudiante ya repite el grado; esta recuperación no aplica."));
        }

        var recovery = await dbContext.SubjectRecoveries
            .FirstOrDefaultAsync(x => x.TenantId == tenantId && x.EnrollmentId == command.SourceEnrollmentId && x.SubjectId == command.SubjectId, cancellationToken);
        if (recovery is null)
        {
            var created = SubjectRecovery.Create(tenantId, command.SourceEnrollmentId, command.SubjectId, actorUserId);
            if (created.IsFailure)
            {
                return Result.Failure<SubjectOutcomeDto>(created.Error);
            }

            recovery = created.Value;
            dbContext.SubjectRecoveries.Add(recovery);
        }

        var recorded = recovery.Record(command.CompletiveScore, command.ExtraordinaryScore, subject.FinalScore!.Value, overview.MinPassingScore, actorUserId);
        if (recorded.IsFailure)
        {
            return Result.Failure<SubjectOutcomeDto>(recorded.Error);
        }

        var (status, score) = SubjectRecovery.Resolve(subject.FinalScore!.Value, recovery.CompletiveScore, recovery.ExtraordinaryScore, overview.MinPassingScore);
        AddAudit(tenantId, actorUserId, "reinscription.recovery_recorded", nameof(SubjectRecovery), recovery.Id,
            $"Recuperación de {subject.SubjectName} para {row.StudentCode}: {status}.");
        await dbContext.SaveChangesAsync(cancellationToken);

        var reinscription = await dbContext.StudentReinscriptions
            .FirstOrDefaultAsync(x => x.TenantId == tenantId && x.SourceEnrollmentId == command.SourceEnrollmentId, cancellationToken);
        if (reinscription is not null)
        {
            var refreshed = await BuildOverviewAsync(tenantId, command.SourceAcademicYearId, command.SourceAcademicYearId, cancellationToken);
            var updatedRow = refreshed.Rows.Single(r => r.SourceEnrollmentId == command.SourceEnrollmentId);
            var computed = Enum.Parse<PromotionResult>(updatedRow.ComputedResult);
            if (reinscription.ApplyRecoveryOutcome(computed, updatedRow.SuggestedGradeLevelId, updatedRow.FailedSubjectsCount, PendingSubjectIdsOf(updatedRow)))
            {
                AddAudit(tenantId, actorUserId, "reinscription.result_updated_by_recovery", nameof(StudentReinscription), reinscription.Id,
                    $"Resultado de {row.StudentCode} actualizado por recuperación: {reinscription.FinalResult}.");
                await dbContext.SaveChangesAsync(cancellationToken);
            }
        }
        await transaction.CommitAsync(cancellationToken);
        return Result.Success(subject with
        {
            CompletiveScore = recovery.CompletiveScore,
            ExtraordinaryScore = recovery.ExtraordinaryScore,
            RecoveryStatus = status.ToString(),
            RecoveryScore = score
        });
    }

    /// <summary>Asignaturas que deben del año anterior los estudiantes reinscritos en <paramref name="yearId"/>, por estudiante.</summary>
    private async Task<Dictionary<Guid, List<CarriedSubjectDto>>> LoadCarriedSubjectsAsync(
        Guid tenantId, Guid yearId, Guid[] studentIds, CancellationToken cancellationToken)
    {
        var items = await LoadCarriedItemsAsync(tenantId, yearId, studentIds, cancellationToken);
        return items.GroupBy(x => x.StudentId).ToDictionary(g => g.Key, g => g.Select(x => x.ToDto()).ToList());
    }

    /// <summary>
    /// Asignaturas que deben del año anterior los estudiantes reinscritos en <paramref name="yearId"/> como
    /// "Promovido con asignaturas pendientes", con sus intentos de examen. Sin <paramref name="studentIds"/>, todos.
    /// </summary>
    private async Task<List<CarriedItem>> LoadCarriedItemsAsync(
        Guid tenantId, Guid yearId, Guid[]? studentIds, CancellationToken cancellationToken)
    {
        var query =
            from r in dbContext.StudentReinscriptions.AsNoTracking()
            join e in dbContext.StudentEnrollments.AsNoTracking() on r.SourceEnrollmentId equals e.Id
            join sec in dbContext.SchoolSections.AsNoTracking() on e.SectionId equals sec.Id
            join g in dbContext.GradeLevels.AsNoTracking() on sec.GradeLevelId equals g.Id
            join y in dbContext.AcademicYears.AsNoTracking() on e.AcademicYearId equals y.Id
            where r.TenantId == tenantId && r.TargetAcademicYearId == yearId
                && r.Status == ReinscriptionStatus.Reinscribed && r.FinalResult == PromotionResult.PromotedWithPending
            select new { r.StudentId, r.SourceEnrollmentId, r.PendingSubjectIds, GradeName = g.DisplayName, YearCode = y.Code, YearId = y.Id };
        if (studentIds is not null)
        {
            query = query.Where(x => studentIds.Contains(x.StudentId));
        }

        var decisions = await query.ToListAsync(cancellationToken);
        if (decisions.Count == 0)
        {
            return [];
        }

        var subjectIds = decisions.SelectMany(x => x.PendingSubjectIds).Distinct().ToArray();
        var sourceIds = decisions.Select(x => x.SourceEnrollmentId).ToArray();
        var names = await dbContext.Subjects.AsNoTracking()
            .Where(x => x.TenantId == tenantId && subjectIds.Contains(x.Id)).ToDictionaryAsync(x => x.Id, x => x.Name, cancellationToken);
        var attempts = (await dbContext.PendingExamAttempts.AsNoTracking()
                .Where(x => x.TenantId == tenantId && sourceIds.Contains(x.SourceEnrollmentId))
                .ToListAsync(cancellationToken))
            .GroupBy(x => (x.SourceEnrollmentId, x.SubjectId))
            .ToDictionary(g => g.Key, g => g.OrderBy(x => x.Number).ToList());
        var minByYear = new Dictionary<Guid, decimal>();
        foreach (var originYear in decisions.Select(x => x.YearId).Distinct())
        {
            minByYear[originYear] = await LoadMinPassingScoreAsync(tenantId, originYear, cancellationToken);
        }

        return decisions
            .SelectMany(d => d.PendingSubjectIds.Select(subjectId =>
            {
                var list = attempts.GetValueOrDefault((d.SourceEnrollmentId, subjectId)) ?? [];
                var min = minByYear[d.YearId];
                return new CarriedItem(yearId, d.StudentId, d.SourceEnrollmentId, subjectId, names.GetValueOrDefault(subjectId, "Asignatura"),
                    d.GradeName, d.YearCode, min, list, PendingExamAttempt.Resolve(list, min));
            }))
            .OrderBy(x => x.SubjectName)
            .ToList();
    }

    private sealed record CarriedItem(
        Guid TargetYearId,
        Guid StudentId,
        Guid SourceEnrollmentId,
        Guid SubjectId,
        string SubjectName,
        string OriginGradeName,
        string OriginYearCode,
        decimal MinPassingScore,
        IReadOnlyList<PendingExamAttempt> Attempts,
        PendingSubjectStatus Status)
    {
        public PendingExamAttempt? Latest => Attempts.Count == 0 ? null : Attempts[^1];

        public CarriedSubjectDto ToDto() => new(SourceEnrollmentId, SubjectId, SubjectName, OriginGradeName, OriginYearCode,
            MinPassingScore, Attempts.Where(x => x.Score.HasValue).Select(x => x.Score).LastOrDefault(), Status.ToString(),
            Math.Max(Attempts.Count, 1));
    }

    /// <summary>Asignaturas reprobadas que no se recuperaron: las que el estudiante arrastra si pasa debiéndolas.</summary>
    private static List<Guid> PendingSubjectIdsOf(ReinscriptionRowDto row) =>
        row.Subjects.Where(x => x.IsFailed && x.RecoveryStatus != nameof(RecoveryStatus.Recovered)).Select(x => x.SubjectId).ToList();

    /// <summary>Clase que evalúa a un estudiante: por sección o, si es de una técnica, por grado y técnica.</summary>
    private sealed record StudentClass(Guid Id, Guid SubjectId, string SubjectName, bool IsTechnical, Guid? SectionId, Guid? GradeLevelId, Guid? TechnicalTrackId)
    {
        public bool Includes(Guid sectionId, Guid gradeLevelId, Guid? trackId) =>
            SectionId is not null ? SectionId == sectionId : GradeLevelId == gradeLevelId && TechnicalTrackId == trackId;
    }

    private async Task<ReinscriptionOverviewDto> BuildOverviewAsync(Guid tenantId, Guid sourceYearId, Guid targetYearId, CancellationToken cancellationToken,
        Guid? onlySectionId = null)
    {
        var rule = await LoadRuleAsync(tenantId, cancellationToken);
        var settings = ToSettings(rule);
        var minPassing = await LoadMinPassingScoreAsync(tenantId, sourceYearId, cancellationToken);

        var enrollments = await (
            from e in dbContext.StudentEnrollments.AsNoTracking()
            join s in dbContext.Students.AsNoTracking() on e.StudentId equals s.Id
            join sec in dbContext.SchoolSections.AsNoTracking() on e.SectionId equals sec.Id
            join g in dbContext.GradeLevels.AsNoTracking() on sec.GradeLevelId equals g.Id
            where e.TenantId == tenantId && e.AcademicYearId == sourceYearId && YearEndStatuses.Contains(e.Status)
                  && (onlySectionId == null || e.SectionId == onlySectionId)
            orderby g.OfficialGradeNumber, sec.Code, s.LastName, s.FirstName
            select new
            {
                Enrollment = e,
                s.StudentCode,
                FullName = s.FirstName + " " + s.LastName,
                SectionId = sec.Id,
                SectionCode = sec.Code,
                Grade = g
            }).ToListAsync(cancellationToken);

        var sectionIds = enrollments.Select(x => x.SectionId).Distinct().ToArray();
        var assignments = await (
            from a in dbContext.TeacherAssignments.AsNoTracking()
            join subject in dbContext.Subjects.AsNoTracking() on a.SubjectId equals subject.Id
            where a.TenantId == tenantId && a.AcademicYearId == sourceYearId && a.SectionId != null && sectionIds.Contains(a.SectionId.Value)
            select new StudentClass(a.Id, a.SubjectId, subject.Name, subject.IsTechnical, a.SectionId, null, null)).ToListAsync(cancellationToken);
        assignments.AddRange(await (
            from a in dbContext.TeacherAssignments.AsNoTracking()
            join subject in dbContext.Subjects.AsNoTracking() on a.SubjectId equals subject.Id
            join g in dbContext.TechnicalGroups.AsNoTracking() on new { a.TenantId, Id = a.TechnicalGroupId } equals new { g.TenantId, Id = (Guid?)g.Id }
            where a.TenantId == tenantId && g.AcademicYearId == sourceYearId
            select new StudentClass(a.Id, a.SubjectId, subject.Name, true, null, g.GradeLevelId, g.TechnicalTrackId)).ToListAsync(cancellationToken));
        var assignmentIds = assignments.Select(x => x.Id).ToArray();
        var publications = await dbContext.GradePeriodPublications.AsNoTracking()
            .Where(p => p.TenantId == tenantId && p.IsCurrent && assignmentIds.Contains(p.TeacherAssignmentId))
            .Select(p => new { p.Id, p.TeacherAssignmentId, p.PeriodCode }).ToListAsync(cancellationToken);
        var publicationIds = publications.Select(x => x.Id).ToArray();
        var scores = await dbContext.PublishedGradeScores.AsNoTracking()
            .Where(x => publicationIds.Contains(x.PublicationId))
            .Select(x => new { x.PublicationId, x.EnrollmentId, x.NumericScore }).ToListAsync(cancellationToken);
        var publicationById = publications.ToDictionary(x => x.Id);
        // Con el módulo de técnicas apagado solo cuentan los módulos que ya se publicaron completos.
        var technicalEnabled = await TechnicalEnabledAsync(cancellationToken);
        var publishedPeriods = publications.ToLookup(x => x.TeacherAssignmentId, x => x.PeriodCode);
        assignments.RemoveAll(a => a.TechnicalTrackId is not null && !technicalEnabled
            && !GradingWorkflowRules.Periods.All(publishedPeriods[a.Id].Contains));
        var scoresByEnrollmentAssignment = scores
            .GroupBy(x => (x.EnrollmentId, publicationById[x.PublicationId].TeacherAssignmentId))
            .ToDictionary(g => g.Key, g => g
                .GroupBy(x => publicationById[x.PublicationId].PeriodCode)
                .ToDictionary(p => p.Key, p => p.First().NumericScore));

        var grades = await dbContext.GradeLevels.AsNoTracking().Where(g => g.TenantId == tenantId).ToListAsync(cancellationToken);
        var enrollmentIds = enrollments.Select(x => x.Enrollment.Id).ToArray();
        var saved = await dbContext.StudentReinscriptions.AsNoTracking()
            .Where(x => x.TenantId == tenantId && enrollmentIds.Contains(x.SourceEnrollmentId))
            .ToDictionaryAsync(x => x.SourceEnrollmentId, cancellationToken);

        var decisions = await dbContext.PromotionDecisions.AsNoTracking()
            .Where(x => x.TenantId == tenantId && enrollmentIds.Contains(x.StudentEnrollmentId))
            .ToDictionaryAsync(x => x.StudentEnrollmentId, cancellationToken);

        var recoveries = await dbContext.SubjectRecoveries.AsNoTracking()
            .Where(x => x.TenantId == tenantId && enrollmentIds.Contains(x.EnrollmentId))
            .ToDictionaryAsync(x => (x.EnrollmentId, x.SubjectId), cancellationToken);

        var carried = await LoadCarriedSubjectsAsync(tenantId, sourceYearId,
            enrollments.Select(x => x.Enrollment.StudentId).Distinct().ToArray(), cancellationToken);

        var rows = enrollments.Select(item =>
        {
            // Materias de su sección más los módulos de la técnica que cursa; nunca los de otra técnica.
            var subjects = assignments.Where(a => a.Includes(item.SectionId, item.Grade.Id, item.Enrollment.TechnicalTrackId))
                .OrderBy(a => a.TechnicalTrackId is not null).DistinctBy(a => a.SubjectId).OrderBy(a => a.SubjectName).Select(a =>
            {
                scoresByEnrollmentAssignment.TryGetValue((item.Enrollment.Id, a.Id), out var periods);
                var complete = periods is not null && GradingWorkflowRules.Periods.All(periods.ContainsKey);
                decimal? final = complete ? GradingWorkflowRules.Average(GradingWorkflowRules.Periods.Select(p => periods![p])) : null;
                if (final is not { } finalScore || finalScore >= minPassing)
                {
                    return new SubjectOutcomeDto(a.SubjectId, a.SubjectName, final, periods?.Count ?? 0, false, IsTechnical: a.IsTechnical);
                }

                recoveries.TryGetValue((item.Enrollment.Id, a.SubjectId), out var recovery);
                var (status, recoveryScore) = SubjectRecovery.Resolve(finalScore, recovery?.CompletiveScore, recovery?.ExtraordinaryScore, minPassing);
                return new SubjectOutcomeDto(a.SubjectId, a.SubjectName, final, periods?.Count ?? 0, true,
                    recovery?.CompletiveScore, recovery?.ExtraordinaryScore, status.ToString(), recoveryScore, a.IsTechnical);
            }).ToList();
            var failed = subjects.Count(x => x.IsFailed);
            var incomplete = subjects.Count(x => x.FinalScore is null);
            var owed = carried.TryGetValue(item.Enrollment.StudentId, out var list) ? list : [];
            var burned = owed.Any(x => x.Status == nameof(PendingSubjectStatus.Failed));
            var stillFailedSubjects = subjects.Where(x => x.RecoveryStatus == nameof(RecoveryStatus.Failed)).ToList();
            var technicalBurned = settings.TechnicalFailureRepeats && stillFailedSubjects.Any(x => x.IsTechnical);
            if (burned || technicalBurned || stillFailedSubjects.Count > settings.MaxFailedBeforeRepeating)
            {
                // Ya repite: las recuperaciones aún pendientes dejan de aplicar.
                subjects = subjects.Select(x => x.RecoveryStatus is nameof(RecoveryStatus.PendingCompletive) or nameof(RecoveryStatus.PendingExtraordinary)
                    ? x with { RecoveryStatus = nameof(RecoveryStatus.NotRequired), RecoveryScore = null }
                    : x).ToList();
            }

            var recoveryOutcomes = subjects.Where(x => x.RecoveryStatus is not null and not nameof(RecoveryStatus.NotRequired))
                .Select(x => new FailedSubjectOutcome(Enum.Parse<RecoveryStatus>(x.RecoveryStatus!), x.IsTechnical, x.SubjectName)).ToList();
            // Sin materias asignadas no hay base para promover: se trata como notas incompletas.
            var suggestion = PromotionRule.Evaluate(subjects.Count == 0 ? 1 : incomplete, recoveryOutcomes,
                owed.Select(x => Enum.Parse<PendingSubjectStatus>(x.Status)).ToList(), settings);
            // El encargado del curso decide: su decisión reemplaza a la sugerencia.
            decisions.TryGetValue(item.Enrollment.Id, out var leaderDecision);
            // Si las notas cambiaron y la sugerencia quedó bloqueada (incompleta o con recuperación pendiente),
            // la decisión guardada deja de aplicarse hasta que el tutor vuelva a decidir.
            // Un examen de asignatura pendiente reprobado, sin nueva oportunidad, hace repetir automáticamente.
            if (burned || suggestion.Result is PromotionResult.Incomplete or PromotionResult.PendingRecovery)
            {
                leaderDecision = null;
            }

            var computed = leaderDecision?.Outcome ?? suggestion.Result;
            var suggested = computed switch
            {
                PromotionResult.Repeats or PromotionResult.SpecialEvaluation => item.Grade.Id,
                PromotionResult.Incomplete => (Guid?)null,
                _ => grades
                    .Where(g => g.OfficialGradeNumber == item.Grade.OfficialGradeNumber + 1)
                    .OrderBy(g => g.Stage == item.Grade.Stage ? 0 : 1)
                    .ThenBy(g => g.Modality == item.Grade.Modality ? 0 : 1)
                    .Select(g => (Guid?)g.Id).FirstOrDefault()
            };
            saved.TryGetValue(item.Enrollment.Id, out var reinscription);
            return new ReinscriptionRowDto(item.Enrollment.Id, item.Enrollment.StudentId, item.StudentCode, item.FullName,
                item.SectionId, $"{item.Grade.DisplayName} {item.SectionCode}", item.Grade.Id, item.Grade.DisplayName,
                failed, incomplete, computed.ToString(), suggested, subjects,
                reinscription?.Id, reinscription?.Status.ToString(), reinscription?.FinalResult.ToString(),
                reinscription?.TargetGradeLevelId, reinscription?.ReceivedRequirementIds ?? [], reinscription?.Notes,
                reinscription?.PendingSubjectIds ?? [], owed,
                suggestion.Result.ToString(), suggestion.Reason,
                burned ? "Automatic" : leaderDecision is null ? "Suggestion" : "Leader", leaderDecision?.Note);
        }).ToList();

        return new ReinscriptionOverviewDto(sourceYearId, targetYearId, minPassing, rule, rows);
    }

    private async Task<Result> ValidateYearsAsync(Guid tenantId, Guid sourceYearId, Guid targetYearId, bool requireOpenTarget, CancellationToken cancellationToken)
    {
        if (sourceYearId == targetYearId)
        {
            return Result.Failure(Error.Validation("Reinscription.SameYear", "El año destino debe ser distinto del año de origen."));
        }

        var years = await dbContext.AcademicYears.AsNoTracking()
            .Where(y => y.TenantId == tenantId && (y.Id == sourceYearId || y.Id == targetYearId))
            .ToListAsync(cancellationToken);
        var source = years.FirstOrDefault(y => y.Id == sourceYearId);
        var target = years.FirstOrDefault(y => y.Id == targetYearId);
        if (source is null || target is null)
        {
            return Result.Failure(Error.Validation("Reinscription.InvalidYear", "Selecciona años escolares de la institución."));
        }

        if (target.StartDate <= source.StartDate)
        {
            return Result.Failure(Error.Validation("Reinscription.TargetBeforeSource", "El año destino debe empezar después del año de origen."));
        }

        if (requireOpenTarget && target.IsClosed)
        {
            return Result.Failure(Error.Validation("Reinscription.TargetClosed", "El año destino está cerrado."));
        }

        return Result.Success();
    }

    private async Task<PromotionRuleDto> LoadRuleAsync(Guid tenantId, CancellationToken cancellationToken)
    {
        var settings = await dbContext.PromotionRules.AsNoTracking()
            .Where(x => x.TenantId == tenantId)
            .Select(x => new PromotionSettings(x.AllowPendingSubjects, x.MaxPendingSubjects, x.UseSpecialEvaluation, x.TechnicalFailureRepeats))
            .FirstOrDefaultAsync(cancellationToken);
        return ToDto(settings ?? PromotionSettings.Default, settings is null);
    }

    private static PromotionRuleDto ToDto(PromotionSettings settings, bool isDefault) =>
        new(settings.AllowPendingSubjects, settings.MaxPendingSubjects, settings.UseSpecialEvaluation, settings.TechnicalFailureRepeats, isDefault);

    private static PromotionSettings ToSettings(PromotionRuleDto rule) =>
        new(rule.AllowPendingSubjects, rule.MaxPendingSubjects, rule.UseSpecialEvaluation, rule.TechnicalFailureRepeats);

    private async Task<decimal> LoadMinPassingScoreAsync(Guid tenantId, Guid yearId, CancellationToken cancellationToken)
    {
        var json = await dbContext.EvaluationPolicyVersions.AsNoTracking()
            .Where(p => p.TenantId == tenantId && p.AcademicYearId == yearId)
            .OrderByDescending(p => p.VersionNumber)
            .Select(p => p.RulesSpecificationJson)
            .FirstOrDefaultAsync(cancellationToken);
        if (json is null)
        {
            return DefaultMinPassingScore;
        }

        try
        {
            using var doc = JsonDocument.Parse(json);
            return doc.RootElement.TryGetProperty("MinPassingScore", out var value) && value.TryGetDecimal(out var min)
                ? min
                : DefaultMinPassingScore;
        }
        catch (JsonException)
        {
            return DefaultMinPassingScore;
        }
    }

    private Guid? RequireTenant()
    {
        var tenantId = tenantContextAccessor.Current.TenantId;
        return tenantId is null || tenantId == Guid.Empty ? null : tenantId;
    }

    private void AddAudit(Guid tenantId, Guid actorUserId, string action, string resourceType, Guid resourceId, string summary)
    {
        var scope = tenantContextAccessor.Current;
        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId: tenantId,
            actorUserId: actorUserId,
            actorAccessType: scope.AccessType.ToString(),
            supportAccessGrantId: scope.SupportAccessGrantId,
            action: action,
            resourceType: resourceType,
            resourceId: resourceId.ToString(),
            summary: summary));
    }

    private static Error TenantRequired() =>
        Error.Forbidden("Tenant.ContextRequired", "Esta operación requiere un contexto institucional activo.");
}
