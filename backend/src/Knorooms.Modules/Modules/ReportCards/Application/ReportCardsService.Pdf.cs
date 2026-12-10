using System.Globalization;
using Knorooms.Modules.Modules.Grading.Contracts;
using Knorooms.Modules.Modules.ReportCards.Contracts;
using Knorooms.Modules.Modules.ReportCards.Infrastructure;
using Knorooms.SharedKernel.Results;
using Microsoft.EntityFrameworkCore;

namespace Knorooms.Modules.Modules.ReportCards.Application;

internal sealed partial class ReportCardsService
{
    public async Task<Result<ReportCardPdfDownloadDto>> GenerateSnapshotPdfAsync(
        Guid snapshotId,
        CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContextAccessor.Current.TenantId;
        if (tenantId is null || tenantId == Guid.Empty)
        {
            return Result.Failure<ReportCardPdfDownloadDto>(Error.Forbidden("Tenant.NotResolved", "No hay contexto institucional."));
        }

        var data = await (
            from snap in dbContext.ReportCardSnapshots.AsNoTracking()
            join enr in dbContext.StudentEnrollments.AsNoTracking()
                on new { snap.TenantId, Id = snap.EnrollmentId } equals new { enr.TenantId, enr.Id }
            join stu in dbContext.Students.AsNoTracking()
                on new { enr.TenantId, Id = enr.StudentId } equals new { stu.TenantId, stu.Id }
            join yr in dbContext.AcademicYears.AsNoTracking()
                on new { enr.TenantId, Id = enr.AcademicYearId } equals new { yr.TenantId, yr.Id }
            join sec in dbContext.SchoolSections.AsNoTracking()
                on new { enr.TenantId, Id = enr.SectionId } equals new { sec.TenantId, sec.Id }
            join grd in dbContext.GradeLevels.AsNoTracking()
                on new { sec.TenantId, Id = sec.GradeLevelId } equals new { grd.TenantId, grd.Id }
            join pol in dbContext.EvaluationPolicyVersions.AsNoTracking()
                on new { snap.TenantId, Id = snap.EvaluationPolicyVersionId } equals new { pol.TenantId, pol.Id }
            where snap.TenantId == tenantId.Value && snap.Id == snapshotId
            select new { snap, stu, yr, sec, grd, pol })
            .SingleOrDefaultAsync(cancellationToken);

        if (data is null)
        {
            return Result.Failure<ReportCardPdfDownloadDto>(Error.NotFound("ReportCard.NotFound", "La boleta publicada no existe."));
        }

        var institution = await dbContext.Institutions.AsNoTracking().SingleAsync(i => i.Id == tenantId.Value, cancellationToken);
        var minimum = ReportCardPdfSnapshotReader.ReadMinimumPassingScore(data.pol.RulesSpecificationJson);
        if (!minimum.HasValue) return InvalidPdfPolicy();
        var minPassing = minimum.Value;
        var snapshot = ReportCardPdfSnapshotReader.Read(data.snap.ImmutablePayloadJson, minPassing);
        if (snapshot.IsFailure) return Result.Failure<ReportCardPdfDownloadDto>(snapshot.Error);
        var content = snapshot.Value;

        var isPartial = !string.Equals(data.snap.PeriodCode, "FINAL", StringComparison.OrdinalIgnoreCase);
        var model = new ReportCardPdfModel(
            InstitutionName: institution.Name,
            CenterCode: institution.CenterCode,
            InstitutionAddress: institution.Address,
            Title: isPartial ? $"Boleta de Calificaciones — Período {data.snap.PeriodCode}" : "Boleta Oficial de Calificaciones — Cierre Final",
            AcademicYearLabel: content.AcademicYearName ?? data.yr.Name,
            PeriodLabel: $"{data.snap.PeriodCode} (v{data.snap.VersionNumber})",
            StudentFullName: content.StudentFullName ?? $"{data.stu.FirstName} {data.stu.LastName}",
            StudentCode: content.StudentCode ?? data.stu.StudentCode,
            GradeAndSectionLabel: content.SectionLabel ?? $"{data.grd.DisplayName} — Sección {data.sec.Code}",
            ShiftLabel: FormatShift(data.sec.Shift.ToString()),
            PolicyName: data.pol.Name,
            MinPassingScore: minPassing,
            OverallAverage: content.OverallAverage,
            AttendanceSummary: null,
            IssuedAtUtc: data.snap.PublishedAtUtc,
            Rows: content.Rows,
            IsPeriodPartial: isPartial);

        var pdfBytes = ReportCardPdfRenderer.Render(model);
        var fileName = $"boleta-{data.stu.StudentCode}-{data.snap.PeriodCode}-v{data.snap.VersionNumber}.pdf".ToLowerInvariant();
        return Result.Success(new ReportCardPdfDownloadDto(fileName, pdfBytes));
    }

    public async Task<Result<ReportCardPdfDownloadDto>> GeneratePeriodPdfAsync(
        Guid enrollmentId,
        string periodCode,
        CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContextAccessor.Current.TenantId;
        if (tenantId is null || tenantId == Guid.Empty)
        {
            return Result.Failure<ReportCardPdfDownloadDto>(Error.Forbidden("Tenant.NotResolved", "No hay contexto institucional."));
        }

        var normalizedPeriod = periodCode?.Trim().ToUpperInvariant() ?? string.Empty;
        if (normalizedPeriod is not ("P1" or "P2" or "P3" or "P4"))
        {
            return Result.Failure<ReportCardPdfDownloadDto>(Error.Validation("ReportCard.InvalidPeriod", "El período debe ser P1, P2, P3 o P4."));
        }

        var enrData = await (
            from enr in dbContext.StudentEnrollments.AsNoTracking()
            join stu in dbContext.Students.AsNoTracking()
                on new { enr.TenantId, Id = enr.StudentId } equals new { stu.TenantId, stu.Id }
            join yr in dbContext.AcademicYears.AsNoTracking()
                on new { enr.TenantId, Id = enr.AcademicYearId } equals new { yr.TenantId, yr.Id }
            join sec in dbContext.SchoolSections.AsNoTracking()
                on new { enr.TenantId, Id = enr.SectionId } equals new { sec.TenantId, sec.Id }
            join grd in dbContext.GradeLevels.AsNoTracking()
                on new { sec.TenantId, Id = sec.GradeLevelId } equals new { grd.TenantId, grd.Id }
            where enr.TenantId == tenantId.Value && enr.Id == enrollmentId
            select new { enr, stu, yr, sec, grd })
            .SingleOrDefaultAsync(cancellationToken);

        if (enrData is null)
        {
            return Result.Failure<ReportCardPdfDownloadDto>(Error.NotFound("Enrollment.NotFound", "La matrícula no existe."));
        }

        // Los parciales conservan la puerta anual del tutor; no son una vía alternativa a notas privadas.
        var memberId = await ResolveTeacherAsync(cancellationToken);
        if (memberId is null) return Result.Failure<ReportCardPdfDownloadDto>(NotTutor());
        var review = await BuildReviewAsync(enrData.sec.Id, memberId.Value, cancellationToken);
        if (review.IsFailure) return Result.Failure<ReportCardPdfDownloadDto>(review.Error);
        if (!review.Value.CanReview)
            return Result.Failure<ReportCardPdfDownloadDto>(Error.Conflict(
                "ReportCard.AnnualReviewRequired", "La boleta parcial solo está disponible al completar las publicaciones P1–P4 de toda la sección."));

        var institution = await dbContext.Institutions.AsNoTracking().SingleAsync(i => i.Id == tenantId.Value, cancellationToken);
        if (!review.Value.Students.Any(student => student.EnrollmentId == enrollmentId))
            return Result.Failure<ReportCardPdfDownloadDto>(Error.NotFound("Enrollment.NotFound", "La matrícula no pertenece al cierre vigente."));
        var policy = await dbContext.EvaluationPolicyVersions.AsNoTracking()
            .SingleOrDefaultAsync(p => p.TenantId == tenantId.Value && p.Id == review.Value.EvaluationPolicyVersionId, cancellationToken);

        var minimum = ReportCardPdfSnapshotReader.ReadMinimumPassingScore(policy?.RulesSpecificationJson);
        if (!minimum.HasValue) return InvalidPdfPolicy();
        var minPassing = minimum.Value;

        var publishedScores = await (
            from pub in dbContext.GradePeriodPublications.AsNoTracking()
            join score in dbContext.PublishedGradeScores.AsNoTracking()
                on new { pub.TenantId, PublicationId = pub.Id } equals new { score.TenantId, score.PublicationId }
            join ta in dbContext.TeacherAssignments.AsNoTracking()
                on new { pub.TenantId, Id = pub.TeacherAssignmentId } equals new { ta.TenantId, ta.Id }
            join sub in dbContext.Subjects.AsNoTracking()
                on new { ta.TenantId, Id = ta.SubjectId } equals new { sub.TenantId, sub.Id }
            where pub.TenantId == tenantId.Value &&
                  pub.IsCurrent &&
                  pub.PeriodCode == normalizedPeriod &&
                  ta.SectionId == enrData.sec.Id &&
                  score.EnrollmentId == enrollmentId
            orderby sub.Name
            select new { sub.Name, score.NumericScore })
            .ToListAsync(cancellationToken);

        if (publishedScores.Count != review.Value.Subjects.Count)
            return Result.Failure<ReportCardPdfDownloadDto>(Error.Conflict(
                "ReportCard.IncompletePeriod", "No se puede generar una boleta de período con materias pendientes o incompatibles."));

        var rows = publishedScores
            .Select(s => new ReportCardPdfSubjectRow(
                s.Name,
                "—", "—", "—", "—",
                s.NumericScore.ToString("0.00", CultureInfo.InvariantCulture),
                s.NumericScore >= minPassing ? "Aprobada" : "En proceso"))
            .ToList();

        decimal? avg = publishedScores.Count > 0 ? GradingWorkflowRules.Average(publishedScores.Select(x => x.NumericScore)) : null;

        // La asistencia por materia no equivale a días institucionales: se mantiene fuera de la boleta.
        var periodDates = await dbContext.AcademicPeriods.AsNoTracking()
            .FirstOrDefaultAsync(p => p.TenantId == tenantId.Value && p.AcademicYearId == enrData.yr.Id && p.Code == normalizedPeriod, cancellationToken);

        var model = new ReportCardPdfModel(
            InstitutionName: institution.Name,
            CenterCode: institution.CenterCode,
            InstitutionAddress: institution.Address,
            Title: $"Boleta Parcial de Calificaciones — Período {normalizedPeriod}",
            AcademicYearLabel: enrData.yr.Name,
            PeriodLabel: periodDates is null ? $"Período {normalizedPeriod}" : $"{periodDates.Name} ({periodDates.StartDate:dd/MM} al {periodDates.EndDate:dd/MM})",
            StudentFullName: $"{enrData.stu.FirstName} {enrData.stu.LastName}",
            StudentCode: enrData.stu.StudentCode,
            GradeAndSectionLabel: $"{enrData.grd.DisplayName} — Sección {enrData.sec.Code}",
            ShiftLabel: FormatShift(enrData.sec.Shift.ToString()),
            PolicyName: policy?.Name ?? "Regla institucional",
            MinPassingScore: minPassing,
            OverallAverage: avg,
            AttendanceSummary: null,
            IssuedAtUtc: DateTimeOffset.UtcNow,
            Rows: rows,
            IsPeriodPartial: true);

        var pdfBytes = ReportCardPdfRenderer.Render(model);
        var fileName = $"boleta-parcial-{enrData.stu.StudentCode}-{normalizedPeriod}.pdf".ToLowerInvariant();
        return Result.Success(new ReportCardPdfDownloadDto(fileName, pdfBytes));
    }

    private static Result<ReportCardPdfDownloadDto> InvalidPdfPolicy() => Result.Failure<ReportCardPdfDownloadDto>(
        Error.Conflict("ReportCard.InvalidPolicy", "La política de evaluación no define una nota mínima de aprobación válida."));

    private static string FormatShift(string shift) => shift switch
    {
        "Morning" => "Matutina",
        "Afternoon" => "Vespertina",
        "FullDay" => "Jornada Extendida",
        _ => shift
    };
}
