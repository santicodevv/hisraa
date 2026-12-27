using Hisraa.Modules.Modules.Academic.Domain;
using Hisraa.Modules.Modules.Grading.Contracts;
using Hisraa.Modules.Modules.ReportCards.Contracts;
using Hisraa.Modules.Modules.ReportCards.Domain;
using Hisraa.SharedKernel.Results;
using Hisraa.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;

namespace Hisraa.Modules.Modules.ReportCards.Application;

/// <summary>Boletines por sección: qué períodos están listos, qué falta y la observación del tutor.</summary>
internal sealed partial class ReportCardsService
{
    private const string FinalPeriod = "FINAL";

    /// <summary>Boletín final más reciente de un estudiante y la huella de la revisión que lo aprobó.</summary>
    private sealed record PublishedFinal(Guid SnapshotId, Guid EnrollmentId, int VersionNumber, DateTimeOffset PublishedAtUtc, string ReviewFingerprint);

    private sealed record Viewer(Guid TenantId, bool IsOffice, Guid? TeacherMembershipId)
    {
        public bool IsTutorOf(SectionData data) => TeacherMembershipId is { } member && data.Tutor?.MembershipId == member;
        public bool CanView(SectionData data) => IsOffice || IsTutorOf(data);
    }

    public async Task<Result<ReportCardSectionListDto>> ListSectionsAsync(Guid? academicYearId, CancellationToken cancellationToken = default)
    {
        if (await ResolveViewerAsync(cancellationToken) is not { } viewer) return Result.Failure<ReportCardSectionListDto>(TenantRequired());
        var years = await dbContext.AcademicYears.AsNoTracking().ToListAsync(cancellationToken);
        var yearId = academicYearId ?? SchoolYearCalendar.Current(
            years.Select(y => new SchoolYearSpan(y.Id, y.StartDate, y.EndDate, y.IsClosed)).ToList(), SchoolYearCalendar.TodayInDominicanRepublic());
        var year = years.SingleOrDefault(y => y.Id == yearId);
        if (year is null) return Result.Success(new ReportCardSectionListDto(null, null, []));

        var member = viewer.TeacherMembershipId;
        var sectionIds = await dbContext.SchoolSections.AsNoTracking()
            .Where(s => s.AcademicYearId == year.Id && (viewer.IsOffice
                || dbContext.SectionTutorAssignments.Any(t => t.SectionId == s.Id && t.TutorMembershipId == member)))
            .Select(s => s.Id).ToArrayAsync(cancellationToken);
        var sections = await LoadSectionsAsync(sectionIds, cancellationToken);
        var finals = await LoadPublishedFinalsAsync(sectionIds, cancellationToken);
        return Result.Success(new ReportCardSectionListDto(year.Id, year.Name, sections.Select(data => new ReportCardSectionDto(
            data.Section.Id, data.Section.Label, data.Roster.Count, data.Tutor?.Name, viewer.IsTutorOf(data), PeriodStatuses(data, null, finals))).ToArray()));
    }

    public async Task<Result<ReportCardSectionWorkspaceDto>> GetSectionAsync(Guid sectionId, CancellationToken cancellationToken = default)
    {
        var resolved = await ResolveSectionAsync(sectionId, cancellationToken);
        if (resolved.IsFailure) return Result.Failure<ReportCardSectionWorkspaceDto>(resolved.Error);
        var (viewer, data) = resolved.Value;
        var scores = await LoadScoresAsync(data, cancellationToken);
        var finals = await LoadPublishedFinalsAsync([sectionId], cancellationToken);
        var minimum = data.Policy?.MinPassingScore;
        var students = data.Roster.Select(student =>
        {
            var ready = GradingWorkflowRules.Periods.Where(period => IsReady(data, scores, student, period)).ToList();
            if (finals.ContainsKey(student.EnrollmentId)) ready.Add(FinalPeriod);
            return new ReportCardStudentDto(student.EnrollmentId, student.StudentCode, student.FullName, student.TrackName, ready,
                minimum is { } min ? AtRiskPeriods(data, scores, student, min) : []);
        }).ToArray();
        var blocked = data.Policy is null ? "Configura una política de evaluación para el año escolar antes de emitir boletines."
            : minimum is null ? "La política de evaluación no define una nota mínima de aprobación válida."
            : data.Roster.Count == 0 ? "La sección no tiene estudiantes con matrícula activa."
            : data.Classes.Count == 0 ? "La sección no tiene materias con asignación docente." : null;
        return Result.Success(new ReportCardSectionWorkspaceDto(data.Section.Id, data.Section.Label, data.Section.YearId, data.Section.YearName,
            data.Section.YearClosed, data.Tutor?.Name, viewer.IsTutorOf(data), await CanWriteObservationsAsync(viewer, data, cancellationToken),
            minimum, blocked, PeriodStatuses(data, scores, finals), students));
    }

    public async Task<Result> SaveObservationAsync(Guid enrollmentId, string periodCode, string? text, CancellationToken cancellationToken = default)
    {
        var period = NormalizePeriod(periodCode);
        if (period is null) return Result.Failure(InvalidPeriod());
        var resolved = await ResolveEnrollmentAsync(enrollmentId, cancellationToken);
        if (resolved.IsFailure) return Result.Failure(resolved.Error);
        var (viewer, data) = resolved.Value;
        if (!viewer.IsTutorOf(data)) return Result.Failure(Error.Forbidden("ReportCard.TutorRequired", "Solo el tutor de la sección escribe la observación del boletín."));
        if (data.Section.YearClosed) return Result.Failure(Error.Conflict("AcademicYear.Closed", "El año escolar está cerrado."));

        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(viewer.TenantId, cancellationToken);
        var observation = await dbContext.ReportCardObservations.SingleOrDefaultAsync(x => x.EnrollmentId == enrollmentId && x.PeriodCode == period, cancellationToken);
        if (string.IsNullOrWhiteSpace(text))
        {
            if (observation is null) return Result.Success();
            dbContext.ReportCardObservations.Remove(observation);
        }
        else if (observation is null)
        {
            var created = ReportCardObservation.Create(viewer.TenantId, enrollmentId, period, text, viewer.TeacherMembershipId!.Value);
            if (created.IsFailure) return Result.Failure(created.Error);
            observation = created.Value;
            dbContext.ReportCardObservations.Add(observation);
        }
        else
        {
            var written = observation.Write(text, viewer.TeacherMembershipId!.Value);
            if (written.IsFailure) return written;
        }

        Audit("report_card.observation_saved", nameof(ReportCardObservation), observation.Id, $"Observación del boletín {period} actualizada por el tutor.");
        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Result.Success();
    }

    private async Task<Viewer?> ResolveViewerAsync(CancellationToken ct)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.ExecutionMode != DatabaseExecutionMode.Tenant || scope.TenantId is not { } tenantId) return null;
        // La misma función que usan las políticas RLS: la pantalla nunca ofrece más de lo que la base de datos entrega.
        var office = await dbContext.Database.SqlQuery<bool>($"SELECT public.app_report_cards_office() AS \"Value\"").SingleAsync(ct);
        return new Viewer(tenantId, office, await ResolveTeacherAsync(ct));
    }

    private async Task<Result<(Viewer Viewer, SectionData Data)>> ResolveSectionAsync(Guid sectionId, CancellationToken ct)
    {
        if (await ResolveViewerAsync(ct) is not { } viewer) return Result.Failure<(Viewer, SectionData)>(TenantRequired());
        var data = (await LoadSectionsAsync([sectionId], ct)).SingleOrDefault();
        return data is null || !viewer.CanView(data)
            ? Result.Failure<(Viewer, SectionData)>(Error.NotFound("ReportCard.SectionNotFound", "La sección no existe o no tienes acceso a sus boletines."))
            : Result.Success((viewer, data));
    }

    private async Task<Result<(Viewer Viewer, SectionData Data)>> ResolveEnrollmentAsync(Guid enrollmentId, CancellationToken ct)
    {
        var sectionId = await dbContext.StudentEnrollments.AsNoTracking().Where(x => x.Id == enrollmentId).Select(x => (Guid?)x.SectionId).SingleOrDefaultAsync(ct);
        var notFound = Error.NotFound("Enrollment.NotFound", "La matrícula no existe o no tienes acceso a su boletín.");
        if (sectionId is null) return Result.Failure<(Viewer, SectionData)>(notFound);
        var resolved = await ResolveSectionAsync(sectionId.Value, ct);
        return resolved.IsSuccess && resolved.Value.Data.Roster.Any(x => x.EnrollmentId == enrollmentId)
            ? resolved
            : Result.Failure<(Viewer, SectionData)>(notFound);
    }

    private async Task<bool> CanWriteObservationsAsync(Viewer viewer, SectionData data, CancellationToken ct) =>
        viewer.IsTutorOf(data) && !data.Section.YearClosed
        && (await entitlements.GetCurrentAsync(ct)).Modules.Any(x => x.Code == "reportcards" && x.CanWrite);

    private async Task<Dictionary<Guid, PublishedFinal>> LoadPublishedFinalsAsync(IReadOnlyCollection<Guid> sectionIds, CancellationToken ct)
    {
        var rows = await (from snapshot in dbContext.ReportCardSnapshots.AsNoTracking()
                          join review in dbContext.SectionFinalReviews.AsNoTracking() on new { snapshot.TenantId, Id = snapshot.FinalReviewId } equals new { review.TenantId, Id = (Guid?)review.Id }
                          where sectionIds.Contains(review.SectionId) && snapshot.PeriodCode == FinalPeriod
                          select new PublishedFinal(snapshot.Id, snapshot.EnrollmentId, snapshot.VersionNumber, snapshot.PublishedAtUtc, review.SourceFingerprint))
            .ToListAsync(ct);
        return rows.GroupBy(x => x.EnrollmentId).ToDictionary(g => g.Key, g => g.MaxBy(x => x.VersionNumber)!);
    }

    private static bool IsReady(SectionData data, Dictionary<(Guid EnrollmentId, Guid AssignmentId, string Period), decimal> scores, RosterStudent student, string period)
    {
        var classes = data.Classes.Where(x => x.Includes(student) && data.IsExpected(x, period)).ToArray();
        return classes.Length > 0 && classes.All(x => scores.ContainsKey((student.EnrollmentId, x.AssignmentId, period)));
    }

    /// <summary>Períodos en los que el promedio acumulado de alguna materia no llega a la nota mínima.</summary>
    private static List<string> AtRiskPeriods(SectionData data, Dictionary<(Guid EnrollmentId, Guid AssignmentId, string Period), decimal> scores, RosterStudent student, decimal minimum) =>
        GradingWorkflowRules.Periods.Where((period, index) => IsReady(data, scores, student, period) && data.Classes.Where(x => x.Includes(student)).Any(item =>
        {
            var accumulated = GradingWorkflowRules.Periods.Take(index + 1)
                .Select(p => scores.TryGetValue((student.EnrollmentId, item.AssignmentId, p), out var score) ? score : (decimal?)null)
                .OfType<decimal>().ToArray();
            return accumulated.Length > 0 && GradingWorkflowRules.Average(accumulated) < minimum;
        })).ToList();

    private static List<ReportCardPeriodStatusDto> PeriodStatuses(SectionData data,
        Dictionary<(Guid EnrollmentId, Guid AssignmentId, string Period), decimal>? scores, IReadOnlyDictionary<Guid, PublishedFinal> finals)
    {
        var statuses = GradingWorkflowRules.Periods.Select(period =>
        {
            var pending = data.PendingClasses(period);
            var status = data.Classes.Count == 0 || data.Roster.Count == 0 || data.Publications.All(x => x.PeriodCode != period) ? "NotStarted" : pending.Length > 0 ? "Missing" : "Ready";
            // Sin notas cargadas (lista de secciones) basta con saber qué clases publicaron.
            var ready = data.Roster.Count(student => scores is null
                ? data.Classes.Any(x => x.Includes(student)) && !pending.Any(x => x.Includes(student)) && status != "NotStarted"
                : IsReady(data, scores, student, period));
            return new ReportCardPeriodStatusDto(period, status, ready, pending.Select(x => x.SubjectName).Distinct().ToArray());
        }).ToList();

        var missing = statuses.SelectMany(x => x.PendingSubjects).Distinct().ToArray();
        var published = data.Roster.Count(x => finals.ContainsKey(x.EnrollmentId));
        var fingerprint = data.Fingerprint();
        var current = published > 0 && published == data.Roster.Count && fingerprint is not null
            && data.Roster.All(x => finals[x.EnrollmentId].ReviewFingerprint == fingerprint);
        // Con el año cerrado la final publicada es definitiva, aunque luego cambie el tutor o la carga.
        var finalStatus = current || (published > 0 && data.Section.YearClosed) ? "Ready"
            : published > 0 ? "Outdated"
            : statuses.All(x => x.Status == "Ready") ? "AwaitingTutor"
            : statuses.All(x => x.Status == "NotStarted") ? "NotStarted" : "Missing";
        statuses.Add(new ReportCardPeriodStatusDto(FinalPeriod, finalStatus, published, missing));
        return statuses;
    }

    private static string? NormalizePeriod(string? periodCode)
    {
        var period = periodCode?.Trim().ToUpperInvariant();
        return period is not null && ReportCardObservation.PeriodCodes.Contains(period) ? period : null;
    }

    private static Error InvalidPeriod() => Error.Validation("ReportCard.InvalidPeriod", "El período debe ser P1, P2, P3, P4 o FINAL.");

    private static Error TenantRequired() => Error.Forbidden("Tenant.NotResolved", "No hay contexto institucional.");
}
