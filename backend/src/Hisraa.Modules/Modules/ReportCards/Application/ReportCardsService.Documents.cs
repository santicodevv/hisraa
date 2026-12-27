using Hisraa.Modules.Modules.Enrollments.Domain;
using Hisraa.Modules.Modules.Grading.Contracts;
using Hisraa.Modules.Modules.ReportCards.Contracts;
using Hisraa.Modules.Modules.ReportCards.Infrastructure;
using Hisraa.Modules.Modules.Tenants.Contracts;
using Hisraa.SharedKernel.Results;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Hisraa.Modules.Modules.ReportCards.Application;

/// <summary>
/// Contenido del boletín. La vista previa y el PDF salen del mismo documento, así que siempre dicen lo mismo.
/// El de un período se arma con las notas publicadas; el final, con la versión inmutable que aprobó el tutor.
/// </summary>
internal sealed partial class ReportCardsService
{
    public async Task<Result<ReportCardDocumentDto>> GetDocumentAsync(Guid enrollmentId, string periodCode, CancellationToken cancellationToken = default)
    {
        var document = await BuildStudentDocumentAsync(enrollmentId, periodCode, cancellationToken);
        return document;
    }

    public async Task<Result<ReportCardPdfDownloadDto>> GeneratePeriodPdfAsync(Guid enrollmentId, string periodCode, CancellationToken cancellationToken = default)
    {
        var document = await BuildStudentDocumentAsync(enrollmentId, periodCode, cancellationToken);
        if (document.IsFailure) return Result.Failure<ReportCardPdfDownloadDto>(document.Error);
        var content = ReportCardPdfRenderer.Render([document.Value], await LoadLogoAsync(cancellationToken));
        return Result.Success(new ReportCardPdfDownloadDto(FileName($"boletin-{document.Value.StudentCode}-{document.Value.PeriodCode}"), content));
    }

    public async Task<Result<ReportCardPdfDownloadDto>> GenerateSectionPdfAsync(Guid sectionId, string periodCode, CancellationToken cancellationToken = default)
    {
        var period = NormalizePeriod(periodCode);
        if (period is null) return Result.Failure<ReportCardPdfDownloadDto>(InvalidPeriod());
        var resolved = await ResolveSectionAsync(sectionId, cancellationToken);
        if (resolved.IsFailure) return Result.Failure<ReportCardPdfDownloadDto>(resolved.Error);
        var (viewer, data) = resolved.Value;
        var documents = await BuildDocumentsAsync(viewer, data, period, null, cancellationToken);
        if (documents.IsFailure) return Result.Failure<ReportCardPdfDownloadDto>(documents.Error);
        if (documents.Value.Count == 0) return Result.Failure<ReportCardPdfDownloadDto>(NotReady(data, period));
        var content = ReportCardPdfRenderer.Render(documents.Value, await LoadLogoAsync(cancellationToken));
        return Result.Success(new ReportCardPdfDownloadDto(FileName($"boletines-{data.Section.Label}-{period}"), content));
    }

    private async Task<Result<ReportCardDocumentDto>> BuildStudentDocumentAsync(Guid enrollmentId, string periodCode, CancellationToken ct)
    {
        var period = NormalizePeriod(periodCode);
        if (period is null) return Result.Failure<ReportCardDocumentDto>(InvalidPeriod());
        var resolved = await ResolveEnrollmentAsync(enrollmentId, ct);
        if (resolved.IsFailure) return Result.Failure<ReportCardDocumentDto>(resolved.Error);
        var (viewer, data) = resolved.Value;
        var documents = await BuildDocumentsAsync(viewer, data, period, enrollmentId, ct);
        if (documents.IsFailure) return Result.Failure<ReportCardDocumentDto>(documents.Error);
        return documents.Value.Count == 1
            ? Result.Success(documents.Value[0])
            : Result.Failure<ReportCardDocumentDto>(NotReady(data, period, data.Roster.Single(x => x.EnrollmentId == enrollmentId)));
    }

    /// <summary>Boletines listos de la sección (o de un solo estudiante); los que no están listos se omiten.</summary>
    private async Task<Result<IReadOnlyList<ReportCardDocumentDto>>> BuildDocumentsAsync(
        Viewer viewer, SectionData data, string period, Guid? onlyEnrollmentId, CancellationToken ct)
    {
        if (data.Policy?.MinPassingScore is not { } minimum)
            return Result.Failure<IReadOnlyList<ReportCardDocumentDto>>(Error.Conflict("ReportCard.InvalidPolicy", "La política de evaluación no define una nota mínima de aprobación válida."));

        var roster = data.Roster.Where(x => onlyEnrollmentId is null || x.EnrollmentId == onlyEnrollmentId).ToArray();
        var enrollmentIds = roster.Select(x => x.EnrollmentId).ToArray();
        var institution = await dbContext.Institutions.AsNoTracking().SingleAsync(i => i.Id == viewer.TenantId, ct);
        var observations = await dbContext.ReportCardObservations.AsNoTracking()
            .Where(x => enrollmentIds.Contains(x.EnrollmentId) && x.PeriodCode == period).ToDictionaryAsync(x => x.EnrollmentId, x => x.Text, ct);
        var canWrite = await CanWriteObservationsAsync(viewer, data, ct);
        var draft = new ReportCardDocumentDto(Guid.Empty, period, institution.Name, institution.CenterCode, institution.Address,
            data.Section.YearName, data.Section.Label, data.Section.Shift, string.Empty, string.Empty, null, data.Tutor?.Name, minimum, null,
            DateTimeOffset.UtcNow, null, false, [], [], [], null, canWrite);
        ReportCardDocumentDto For(RosterStudent student) => draft with
        {
            EnrollmentId = student.EnrollmentId,
            StudentFullName = student.FullName,
            StudentCode = student.StudentCode,
            TechnicalTrackName = student.TrackName,
            Observation = observations.GetValueOrDefault(student.EnrollmentId)
        };

        return period == FinalPeriod
            ? await BuildFinalDocumentsAsync(data, roster, For, ct)
            : Result.Success<IReadOnlyList<ReportCardDocumentDto>>(BuildPeriodDocuments(data, roster, await LoadScoresAsync(data, ct), period, minimum, For));
    }

    private static ReportCardDocumentDto[] BuildPeriodDocuments(SectionData data, IEnumerable<RosterStudent> roster,
        Dictionary<(Guid EnrollmentId, Guid AssignmentId, string Period), decimal> scores, string period, decimal minimum, Func<RosterStudent, ReportCardDocumentDto> draft)
    {
        var periods = GradingWorkflowRules.Periods.TakeWhile(x => x != period).Append(period).ToArray();
        return roster.Where(student => IsReady(data, scores, student, period)).Select(student =>
        {
            var rows = data.Classes.Where(x => x.Includes(student) && scores.ContainsKey((student.EnrollmentId, x.AssignmentId, period))).Select(item =>
            {
                decimal? Score(string code) => periods.Contains(code) && scores.TryGetValue((student.EnrollmentId, item.AssignmentId, code), out var value) ? value : null;
                return (item.IsTechnical, Score: Score(period)!.Value,
                    Row: new ReportCardRowDto(item.SubjectName, Score("P1"), Score("P2"), Score("P3"), Score("P4"), null, Score(period) >= minimum));
            }).ToArray();
            return draft(student) with
            {
                Average = GradingWorkflowRules.Average(rows.Select(x => x.Score)),
                Subjects = rows.Where(x => !x.IsTechnical).Select(x => x.Row).ToArray(),
                TechnicalSubjects = rows.Where(x => x.IsTechnical).Select(x => x.Row).ToArray()
            };
        }).ToArray();
    }

    private async Task<Result<IReadOnlyList<ReportCardDocumentDto>>> BuildFinalDocumentsAsync(SectionData data, IReadOnlyList<RosterStudent> roster,
        Func<RosterStudent, ReportCardDocumentDto> draft, CancellationToken ct)
    {
        var finals = await LoadPublishedFinalsAsync([data.Section.Id], ct);
        var snapshotIds = roster.Where(x => finals.ContainsKey(x.EnrollmentId)).Select(x => finals[x.EnrollmentId].SnapshotId).ToArray();
        var snapshots = await (from snapshot in dbContext.ReportCardSnapshots.AsNoTracking()
                               join policy in dbContext.EvaluationPolicyVersions.AsNoTracking() on new { snapshot.TenantId, Id = snapshot.EvaluationPolicyVersionId } equals new { policy.TenantId, policy.Id }
                               where snapshotIds.Contains(snapshot.Id)
                               select new { snapshot.EnrollmentId, snapshot.ImmutablePayloadJson, policy.RulesSpecificationJson }).ToDictionaryAsync(x => x.EnrollmentId, ct);
        var recoveries = (await dbContext.SubjectRecoveries.AsNoTracking().Where(x => snapshots.Keys.Contains(x.EnrollmentId)).ToListAsync(ct)).ToLookup(x => x.EnrollmentId);
        var fingerprint = data.Fingerprint();
        var documents = new List<ReportCardDocumentDto>();
        foreach (var student in roster)
        {
            if (!snapshots.TryGetValue(student.EnrollmentId, out var snapshot)) continue;
            // La final se juzga con la política con la que se aprobó, no con una posterior.
            if (ReportCardPdfSnapshotReader.ReadMinimumPassingScore(snapshot.RulesSpecificationJson) is not { } minimum)
                return Result.Failure<IReadOnlyList<ReportCardDocumentDto>>(InvalidSnapshotPolicy());
            var content = ReportCardPdfSnapshotReader.Read(snapshot.ImmutablePayloadJson, minimum);
            if (content.IsFailure) return Result.Failure<IReadOnlyList<ReportCardDocumentDto>>(content.Error);
            var final = finals[student.EnrollmentId];
            documents.Add(FromSnapshot(draft(student), content.Value, minimum, final.VersionNumber, final.PublishedAtUtc) with
            {
                IsOutdated = !data.Section.YearClosed && final.ReviewFingerprint != fingerprint,
                Recoveries = RecoveryRows(content.Value, recoveries[student.EnrollmentId], minimum)
            });
        }

        return Result.Success<IReadOnlyList<ReportCardDocumentDto>>(documents);
    }

    private static ReportCardDocumentDto FromSnapshot(ReportCardDocumentDto draft, ReportCardPdfSnapshotContent content, decimal minimum, int version, DateTimeOffset publishedAt) => draft with
    {
        AcademicYearName = content.AcademicYearName ?? draft.AcademicYearName,
        SectionLabel = content.SectionLabel ?? draft.SectionLabel,
        StudentFullName = content.StudentFullName ?? draft.StudentFullName,
        StudentCode = content.StudentCode ?? draft.StudentCode,
        TechnicalTrackName = content.TechnicalTrackName ?? draft.TechnicalTrackName,
        MinPassingScore = minimum,
        Average = content.OverallAverage,
        IssuedAtUtc = publishedAt,
        VersionNumber = version,
        Subjects = content.Rows.Where(x => !x.IsTechnical).Select(x => x.Row).ToArray(),
        TechnicalSubjects = content.Rows.Where(x => x.IsTechnical).Select(x => x.Row).ToArray()
    };

    /// <summary>Completivo y extraordinario se registran después de cerrar el año: se muestran aparte, sin tocar la final aprobada.</summary>
    private static ReportCardRecoveryDto[] RecoveryRows(ReportCardPdfSnapshotContent content, IEnumerable<SubjectRecovery> recoveries, decimal minimum)
    {
        var bySubject = recoveries.ToDictionary(x => x.SubjectId);
        return content.Rows.Where(x => x.Row is { IsPassing: false, Final: not null } && bySubject.ContainsKey(x.SubjectId)).Select(x =>
        {
            var recovery = bySubject[x.SubjectId];
            var (status, score) = SubjectRecovery.Resolve(x.Row.Final!.Value, recovery.CompletiveScore, recovery.ExtraordinaryScore, minimum);
            return new ReportCardRecoveryDto(x.Row.SubjectName, x.Row.Final!.Value, recovery.CompletiveScore, recovery.ExtraordinaryScore, status.ToString(), score);
        }).ToArray();
    }

    private async Task<PdfImage?> LoadLogoAsync(CancellationToken ct)
    {
        foreach (var variant in new[] { InstitutionLogoVariant.Compact, InstitutionLogoVariant.Full })
        {
            try
            {
                var logo = await institutionProfile.DownloadCurrentTenantLogoAsync(variant, ct);
                if (logo.IsFailure) continue;
                await using var stream = logo.Value.Content;
                using var buffer = new MemoryStream();
                await stream.CopyToAsync(buffer, ct);
                if (PdfImage.TryCreate(buffer.ToArray()) is { } image) return image;
            }
            catch (Exception exception) when (exception is not OperationCanceledException)
            {
                // El logo es decorativo: si el almacenamiento falla, el boletín se imprime con las iniciales del colegio.
                logger.LogWarning(exception, "No se pudo cargar el logo institucional para el boletín.");
            }
        }

        return null;
    }

    private static string FileName(string value)
    {
        var plain = new string(value.Normalize(System.Text.NormalizationForm.FormD)
            .Where(c => System.Globalization.CharUnicodeInfo.GetUnicodeCategory(c) != System.Globalization.UnicodeCategory.NonSpacingMark)
            .Select(c => char.IsAsciiLetterOrDigit(c) ? char.ToLowerInvariant(c) : '-').ToArray());
        return string.Join('-', plain.Split('-', StringSplitOptions.RemoveEmptyEntries)) + ".pdf";
    }

    private static Error NotReady(SectionData data, string period, RosterStudent? student = null)
    {
        if (period == FinalPeriod)
            return Error.Conflict("ReportCard.FinalNotPublished", "El boletín final estará disponible cuando el tutor lo apruebe.");
        var pending = data.PendingClasses(period).Where(x => student is null || x.Includes(student)).Select(x => x.SubjectName).Distinct().ToArray();
        return Error.Conflict("ReportCard.IncompletePeriod", pending.Length > 0
            ? $"El boletín de {period} estará listo cuando publiquen: {string.Join(", ", pending)}."
            : $"El estudiante no tiene todas sus notas publicadas en {period}.");
    }

    private static Error InvalidSnapshotPolicy() =>
        Error.Conflict("ReportCard.InvalidPolicy", "La política de evaluación no define una nota mínima de aprobación válida.");
}
