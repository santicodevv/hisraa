using Hisraa.Modules.Common.Persistence;
using Hisraa.Modules.Modules.Enrollments.Contracts;
using Hisraa.Modules.Modules.Enrollments.Domain;
using Hisraa.SharedKernel.Authorization;
using Hisraa.SharedKernel.Results;
using Microsoft.EntityFrameworkCore;

namespace Hisraa.Modules.Modules.Enrollments.Application;

/// <summary>
/// Exámenes de asignaturas pendientes: el estudiante pasó de grado debiendo materias y las salda en el año en curso.
/// Registra la nota el docente de esa materia en la sección actual del estudiante o la administración; solo la
/// administración corrige una nota ya registrada o abre otra oportunidad después de un examen reprobado.
/// </summary>
internal sealed partial class ReinscriptionService
{
    private const int MaxPendingExamPageSize = 50;

    public async Task<Result<PendingExamListDto>> ListPendingExamsAsync(PendingExamQuery query, CancellationToken cancellationToken = default)
    {
        var viewer = await ResolvePendingExamViewerAsync(cancellationToken);
        if (viewer.IsFailure)
        {
            return Result.Failure<PendingExamListDto>(viewer.Error);
        }

        var (tenantId, isAdmin, membershipId) = viewer.Value;
        var pageSize = Math.Clamp(query.PageSize, 1, MaxPendingExamPageSize);
        var page = Math.Max(query.Page, 1);
        var year = await ResolveExamYearAsync(tenantId, query.AcademicYearId, cancellationToken);
        if (year is null)
        {
            return Result.Success(new PendingExamListDto(null, null, false, isAdmin, 0, page, pageSize, 0, 0, 0, []));
        }

        var items = await LoadCarriedItemsAsync(tenantId, year.Id, null, cancellationToken);
        var studentIds = items.Select(x => x.StudentId).Distinct().ToArray();
        var students = await dbContext.Students.AsNoTracking()
            .Where(s => s.TenantId == tenantId && studentIds.Contains(s.Id))
            .Select(s => new { s.Id, Code = s.StudentCode, FullName = s.FirstName + " " + s.LastName })
            .ToDictionaryAsync(s => s.Id, s => new { StudentCode = s.Code, s.FullName }, cancellationToken);
        var sections = await CurrentSectionsAsync(tenantId, year.Id, studentIds, cancellationToken);
        var taught = await TaughtSubjectsAsync(tenantId, year.Id, membershipId, cancellationToken);
        var taughtTechnical = await TaughtTechnicalModulesAsync(tenantId, year.Id, membershipId, cancellationToken);
        var userIds = items.SelectMany(x => x.Attempts)
            .SelectMany(a => new[] { a.RecordedByUserId, a.GrantedByUserId })
            .OfType<Guid>().Distinct().ToArray();
        var userNames = await dbContext.Users.AsNoTracking()
            .Where(u => userIds.Contains(u.Id)).ToDictionaryAsync(u => u.Id, u => u.DisplayName, cancellationToken);

        var visible = items
            .Select(item =>
            {
                (Guid SectionId, string Label)? section = sections.TryGetValue(item.StudentId, out var found) ? found : null;
                var teaches = (section is { } current && taught.Contains((current.SectionId, item.SubjectId)))
                    || taughtTechnical.Contains((item.StudentId, item.SubjectId));
                return (Item: item, Section: section, Teaches: teaches);
            })
            .Where(x => isAdmin || x.Teaches)
            .ToList();

        var search = query.Search?.Trim();
        var filtered = visible
            .Where(x => string.IsNullOrEmpty(search)
                || students.GetValueOrDefault(x.Item.StudentId)?.FullName.Contains(search, StringComparison.OrdinalIgnoreCase) == true
                || students.GetValueOrDefault(x.Item.StudentId)?.StudentCode.Contains(search, StringComparison.OrdinalIgnoreCase) == true
                || x.Item.SubjectName.Contains(search, StringComparison.OrdinalIgnoreCase))
            .ToList();
        var counts = filtered.GroupBy(x => x.Item.Status).ToDictionary(g => g.Key, g => g.Count());
        if (Enum.TryParse<PendingSubjectStatus>(query.Status, ignoreCase: true, out var status))
        {
            filtered = filtered.Where(x => x.Item.Status == status).ToList();
        }

        var rows = filtered
            .OrderBy(x => x.Item.Status == PendingSubjectStatus.Pending ? 0 : x.Item.Status == PendingSubjectStatus.Failed ? 1 : 2)
            .ThenBy(x => students.GetValueOrDefault(x.Item.StudentId)?.FullName)
            .ThenBy(x => x.Item.SubjectName)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(x =>
            {
                var student = students.GetValueOrDefault(x.Item.StudentId);
                var latestScored = x.Item.Latest?.Score.HasValue == true;
                return new PendingExamItemDto(x.Item.SourceEnrollmentId, x.Item.StudentId, student?.StudentCode ?? string.Empty,
                    student?.FullName ?? "Estudiante", x.Section?.Label, x.Item.SubjectId, x.Item.SubjectName,
                    x.Item.OriginGradeName, x.Item.OriginYearCode, x.Item.MinPassingScore, x.Item.Status.ToString(),
                    x.Item.Attempts.Select(a => new PendingExamAttemptDto(a.Number, a.Score, a.RecordedAt,
                        a.RecordedByUserId is { } r ? userNames.GetValueOrDefault(r) : null, a.GrantReason,
                        a.GrantedByUserId is { } g ? userNames.GetValueOrDefault(g) : null)).ToList(),
                    !year.IsClosed && (isAdmin || !latestScored),
                    !year.IsClosed && isAdmin && x.Item.Status == PendingSubjectStatus.Failed);
            })
            .ToList();

        return Result.Success(new PendingExamListDto(year.Id, year.Code, year.IsClosed, isAdmin, filtered.Count, page, pageSize,
            counts.GetValueOrDefault(PendingSubjectStatus.Pending), counts.GetValueOrDefault(PendingSubjectStatus.Passed),
            counts.GetValueOrDefault(PendingSubjectStatus.Failed), rows));
    }

    public async Task<Result<CarriedSubjectDto>> RecordPendingExamAsync(Guid actorUserId, RecordPendingExamCommand command, CancellationToken cancellationToken = default)
    {
        var viewer = await ResolvePendingExamViewerAsync(cancellationToken);
        if (viewer.IsFailure)
        {
            return Result.Failure<CarriedSubjectDto>(viewer.Error);
        }

        var (tenantId, isAdmin, membershipId) = viewer.Value;
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantId, cancellationToken);
        var owed = await LoadOwedSubjectAsync(tenantId, command.SourceEnrollmentId, command.SubjectId, cancellationToken);
        if (owed.IsFailure)
        {
            return Result.Failure<CarriedSubjectDto>(owed.Error);
        }

        var item = owed.Value;
        if (!isAdmin && !await TeachesOwedSubjectAsync(tenantId, item, membershipId, cancellationToken))
        {
            return Result.Failure<CarriedSubjectDto>(PendingExamForbidden(
                "Solo el docente de esa asignatura en el curso actual del estudiante o la administración registran este examen."));
        }

        var attempt = item.Latest is null ? null : await dbContext.PendingExamAttempts
            .FirstAsync(x => x.TenantId == tenantId && x.Id == item.Latest.Id, cancellationToken);
        if (attempt?.Score is not null && !isAdmin)
        {
            return Result.Failure<CarriedSubjectDto>(PendingExamForbidden(
                "La nota de este intento ya está registrada: solo la administración puede corregirla."));
        }

        if (attempt is null)
        {
            if (command.ExamScore is null)
            {
                return Result.Failure<CarriedSubjectDto>(Error.Validation("PendingExam.ScoreRequired", "Escribe la nota del examen."));
            }

            var created = PendingExamAttempt.CreateFirst(tenantId, item.SourceEnrollmentId, item.SubjectId);
            if (created.IsFailure)
            {
                return Result.Failure<CarriedSubjectDto>(created.Error);
            }

            attempt = created.Value;
            dbContext.PendingExamAttempts.Add(attempt);
        }

        var recorded = attempt.Record(command.ExamScore, actorUserId);
        if (recorded.IsFailure)
        {
            return Result.Failure<CarriedSubjectDto>(recorded.Error);
        }

        await dbContext.SaveChangesAsync(cancellationToken);
        var result = await ReloadOwedAsync(tenantId, item, cancellationToken);
        AddAudit(tenantId, actorUserId, "pending_exam.score_recorded", nameof(PendingExamAttempt), attempt.Id,
            $"Examen de {result.SubjectName} ({result.OriginYearCode}), intento {attempt.Number}: " +
            (command.ExamScore is { } score ? $"{score:0.##} → {result.Status}." : "nota borrada."));
        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Result.Success(result);
    }

    public async Task<Result<CarriedSubjectDto>> GrantPendingExamRetryAsync(Guid actorUserId, GrantPendingExamRetryCommand command, CancellationToken cancellationToken = default)
    {
        var viewer = await ResolvePendingExamViewerAsync(cancellationToken);
        if (viewer.IsFailure)
        {
            return Result.Failure<CarriedSubjectDto>(viewer.Error);
        }

        var (tenantId, isAdmin, _) = viewer.Value;
        if (!isAdmin)
        {
            return Result.Failure<CarriedSubjectDto>(PendingExamForbidden("Solo la administración puede dar otra oportunidad."));
        }

        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantId, cancellationToken);
        var owed = await LoadOwedSubjectAsync(tenantId, command.SourceEnrollmentId, command.SubjectId, cancellationToken);
        if (owed.IsFailure)
        {
            return Result.Failure<CarriedSubjectDto>(owed.Error);
        }

        var item = owed.Value;
        if (item.Status != PendingSubjectStatus.Failed || item.Latest is null)
        {
            return Result.Failure<CarriedSubjectDto>(Error.Conflict("PendingExam.RetryNotAllowed",
                "Solo se puede dar otra oportunidad después de un examen reprobado."));
        }

        var retry = PendingExamAttempt.CreateRetry(tenantId, item.Latest, item.MinPassingScore, actorUserId, command.Reason);
        if (retry.IsFailure)
        {
            return Result.Failure<CarriedSubjectDto>(retry.Error);
        }

        dbContext.PendingExamAttempts.Add(retry.Value);
        await dbContext.SaveChangesAsync(cancellationToken);
        var result = await ReloadOwedAsync(tenantId, item, cancellationToken);
        AddAudit(tenantId, actorUserId, "pending_exam.retry_granted", nameof(PendingExamAttempt), retry.Value.Id,
            $"Nueva oportunidad (intento {retry.Value.Number}) en {result.SubjectName} ({result.OriginYearCode}): {retry.Value.GrantReason}");
        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Result.Success(result);
    }

    private async Task<Result<(Guid TenantId, bool IsAdmin, Guid? MembershipId)>> ResolvePendingExamViewerAsync(CancellationToken cancellationToken)
    {
        if (RequireTenant() is not { } tenantId || tenantContextAccessor.Current.UserId is not { } userId)
        {
            return Result.Failure<(Guid, bool, Guid?)>(TenantRequired());
        }

        var access = await authorization.ResolveUserAccessInCurrentTenantAsync(userId, false, cancellationToken);
        if (!access.HasAccess)
        {
            return Result.Failure<(Guid, bool, Guid?)>(TenantRequired());
        }

        return Result.Success((tenantId, access.EffectivePermissions.Contains(PermissionCatalog.InstitutionStudentsManage), access.MembershipId));
    }

    /// <summary>La asignatura que el estudiante debe, si su año en curso sigue abierto.</summary>
    private async Task<Result<CarriedItem>> LoadOwedSubjectAsync(Guid tenantId, Guid sourceEnrollmentId, Guid subjectId, CancellationToken cancellationToken)
    {
        var decision = await dbContext.StudentReinscriptions.AsNoTracking()
            .FirstOrDefaultAsync(x => x.TenantId == tenantId && x.SourceEnrollmentId == sourceEnrollmentId, cancellationToken);
        var notFound = Error.NotFound("PendingSubject.NotFound", "El estudiante no debe esa asignatura.");
        if (decision is null || decision.Status != ReinscriptionStatus.Reinscribed || decision.FinalResult != PromotionResult.PromotedWithPending
            || !decision.PendingSubjectIds.Contains(subjectId))
        {
            return Result.Failure<CarriedItem>(notFound);
        }

        var yearClosed = await dbContext.AcademicYears.AsNoTracking()
            .Where(y => y.TenantId == tenantId && y.Id == decision.TargetAcademicYearId).Select(y => y.IsClosed).FirstOrDefaultAsync(cancellationToken);
        if (yearClosed)
        {
            return Result.Failure<CarriedItem>(Error.Conflict("PendingSubject.YearClosed",
                "El año escolar en curso ya cerró: no se pueden registrar exámenes de asignaturas pendientes."));
        }

        var items = await LoadCarriedItemsAsync(tenantId, decision.TargetAcademicYearId, [decision.StudentId], cancellationToken);
        var item = items.SingleOrDefault(x => x.SourceEnrollmentId == sourceEnrollmentId && x.SubjectId == subjectId);
        return item is null ? Result.Failure<CarriedItem>(notFound) : Result.Success(item);
    }

    private async Task<CarriedSubjectDto> ReloadOwedAsync(Guid tenantId, CarriedItem item, CancellationToken cancellationToken)
    {
        var items = await LoadCarriedItemsAsync(tenantId, item.TargetYearId, [item.StudentId], cancellationToken);
        return items.Single(x => x.SourceEnrollmentId == item.SourceEnrollmentId && x.SubjectId == item.SubjectId).ToDto();
    }

    private async Task<bool> TeachesOwedSubjectAsync(Guid tenantId, CarriedItem item, Guid? membershipId, CancellationToken cancellationToken)
    {
        if (membershipId is not { } member)
        {
            return false;
        }

        var sections = await CurrentSectionsAsync(tenantId, item.TargetYearId, [item.StudentId], cancellationToken);
        return (sections.TryGetValue(item.StudentId, out var section) && await dbContext.TeacherAssignments.AsNoTracking()
            .AnyAsync(a => a.TenantId == tenantId && a.AcademicYearId == item.TargetYearId && a.SectionId == section.SectionId
                && a.SubjectId == item.SubjectId && a.TeacherMembershipId == member, cancellationToken))
            || (await TaughtTechnicalModulesAsync(tenantId, item.TargetYearId, member, cancellationToken)).Contains((item.StudentId, item.SubjectId));
    }

    /// <summary>Módulos técnicos que imparte el docente este año, por estudiante que los cursa.</summary>
    private async Task<HashSet<(Guid StudentId, Guid SubjectId)>> TaughtTechnicalModulesAsync(
        Guid tenantId, Guid yearId, Guid? membershipId, CancellationToken cancellationToken)
    {
        if (membershipId is not { } member || !await TechnicalEnabledAsync(cancellationToken))
        {
            return [];
        }

        var rows = await (
            from a in dbContext.TeacherAssignments.AsNoTracking()
            join r in dbContext.ClassRoster() on a.Id equals r.TeacherAssignmentId
            where a.TenantId == tenantId && a.AcademicYearId == yearId && a.TeacherMembershipId == member && a.TechnicalGroupId != null
            select new { r.StudentId, a.SubjectId }).ToListAsync(cancellationToken);
        return rows.Select(x => (x.StudentId, x.SubjectId)).ToHashSet();
    }

    /// <summary>Sección donde cursa cada estudiante el año indicado.</summary>
    private async Task<Dictionary<Guid, (Guid SectionId, string Label)>> CurrentSectionsAsync(
        Guid tenantId, Guid yearId, Guid[] studentIds, CancellationToken cancellationToken)
    {
        var rows = await (
            from e in dbContext.StudentEnrollments.AsNoTracking()
            join s in dbContext.SchoolSections.AsNoTracking() on e.SectionId equals s.Id
            join g in dbContext.GradeLevels.AsNoTracking() on s.GradeLevelId equals g.Id
            where e.TenantId == tenantId && e.AcademicYearId == yearId && studentIds.Contains(e.StudentId)
            select new { e.StudentId, SectionId = s.Id, Label = g.DisplayName + " " + s.Code })
            .ToListAsync(cancellationToken);
        return rows.GroupBy(x => x.StudentId).ToDictionary(g => g.Key, g => (g.First().SectionId, g.First().Label));
    }

    private async Task<HashSet<(Guid SectionId, Guid SubjectId)>> TaughtSubjectsAsync(
        Guid tenantId, Guid yearId, Guid? membershipId, CancellationToken cancellationToken)
    {
        if (membershipId is not { } member)
        {
            return [];
        }

        var rows = await dbContext.TeacherAssignments.AsNoTracking()
            .Where(a => a.TenantId == tenantId && a.AcademicYearId == yearId && a.TeacherMembershipId == member && a.SectionId != null)
            .Select(a => new { SectionId = a.SectionId!.Value, a.SubjectId })
            .ToListAsync(cancellationToken);
        return rows.Select(x => (x.SectionId, x.SubjectId)).ToHashSet();
    }

    /// <summary>El año pedido o, si no se indica, el año escolar actual del colegio.</summary>
    private async Task<ExamYear?> ResolveExamYearAsync(Guid tenantId, Guid? yearId, CancellationToken cancellationToken)
    {
        var years = await dbContext.AcademicYears.AsNoTracking()
            .Where(y => y.TenantId == tenantId)
            .Select(y => new { y.Id, y.Code, y.StartDate, y.EndDate, y.IsClosed })
            .ToListAsync(cancellationToken);
        if (yearId is { } requested)
        {
            var match = years.FirstOrDefault(y => y.Id == requested);
            return match is null ? null : new ExamYear(match.Id, match.Code, match.IsClosed);
        }

        var currentId = Academic.Domain.SchoolYearCalendar.Current(
            years.Select(y => new Academic.Domain.SchoolYearSpan(y.Id, y.StartDate, y.EndDate, y.IsClosed)).ToList(),
            Academic.Domain.SchoolYearCalendar.TodayInDominicanRepublic());
        var current = years.FirstOrDefault(y => y.Id == currentId);
        return current is null ? null : new ExamYear(current.Id, current.Code, current.IsClosed);
    }

    private sealed record ExamYear(Guid Id, string Code, bool IsClosed);

    private static Error PendingExamForbidden(string message) => Error.Forbidden("PendingExam.Forbidden", message);
}
