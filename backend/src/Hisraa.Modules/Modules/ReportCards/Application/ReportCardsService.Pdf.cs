using Hisraa.Modules.Modules.ReportCards.Contracts;
using Hisraa.Modules.Modules.ReportCards.Infrastructure;
using Hisraa.SharedKernel.Results;
using Microsoft.EntityFrameworkCore;

namespace Hisraa.Modules.Modules.ReportCards.Application;

internal sealed partial class ReportCardsService
{
    /// <summary>PDF de una versión final concreta, incluidas las anteriores del historial.</summary>
    public async Task<Result<ReportCardPdfDownloadDto>> GenerateSnapshotPdfAsync(Guid snapshotId, CancellationToken cancellationToken = default)
    {
        if (tenantContextAccessor.Current.TenantId is not { } tenantId || tenantId == Guid.Empty)
            return Result.Failure<ReportCardPdfDownloadDto>(TenantRequired());

        var data = await (
            from snap in dbContext.ReportCardSnapshots.AsNoTracking()
            join enr in dbContext.StudentEnrollments.AsNoTracking() on new { snap.TenantId, Id = snap.EnrollmentId } equals new { enr.TenantId, enr.Id }
            join stu in dbContext.Students.AsNoTracking() on new { enr.TenantId, Id = enr.StudentId } equals new { stu.TenantId, stu.Id }
            join yr in dbContext.AcademicYears.AsNoTracking() on new { enr.TenantId, Id = enr.AcademicYearId } equals new { yr.TenantId, yr.Id }
            join sec in dbContext.SchoolSections.AsNoTracking() on new { enr.TenantId, Id = enr.SectionId } equals new { sec.TenantId, sec.Id }
            join grd in dbContext.GradeLevels.AsNoTracking() on new { sec.TenantId, Id = sec.GradeLevelId } equals new { grd.TenantId, grd.Id }
            join pol in dbContext.EvaluationPolicyVersions.AsNoTracking() on new { snap.TenantId, Id = snap.EvaluationPolicyVersionId } equals new { pol.TenantId, pol.Id }
            where snap.TenantId == tenantId && snap.Id == snapshotId
            select new { snap, stu, yr, sec, grd, pol }).SingleOrDefaultAsync(cancellationToken);
        if (data is null)
            return Result.Failure<ReportCardPdfDownloadDto>(Error.NotFound("ReportCard.NotFound", "El boletín publicado no existe."));
        if (ReportCardPdfSnapshotReader.ReadMinimumPassingScore(data.pol.RulesSpecificationJson) is not { } minimum)
            return Result.Failure<ReportCardPdfDownloadDto>(InvalidSnapshotPolicy());
        var content = ReportCardPdfSnapshotReader.Read(data.snap.ImmutablePayloadJson, minimum);
        if (content.IsFailure) return Result.Failure<ReportCardPdfDownloadDto>(content.Error);

        var institution = await dbContext.Institutions.AsNoTracking().SingleAsync(i => i.Id == tenantId, cancellationToken);
        var draft = new ReportCardDocumentDto(data.snap.EnrollmentId, FinalPeriod, institution.Name, institution.CenterCode, institution.Address,
            data.yr.Name, $"{data.grd.DisplayName} · Sección {data.sec.Code}", FormatShift(data.sec.Shift.ToString()),
            $"{data.stu.FirstName} {data.stu.LastName}", data.stu.StudentCode, null, null, minimum, null, data.snap.PublishedAtUtc, null, false, [], [], [], null, false);
        var document = FromSnapshot(draft, content.Value, minimum, data.snap.VersionNumber, data.snap.PublishedAtUtc);
        var pdf = ReportCardPdfRenderer.Render([document], await LoadLogoAsync(cancellationToken));
        return Result.Success(new ReportCardPdfDownloadDto(FileName($"boletin-{data.stu.StudentCode}-final-v{data.snap.VersionNumber}"), pdf));
    }

    private static string FormatShift(string shift) => shift switch
    {
        "Morning" => "Matutina",
        "Afternoon" => "Vespertina",
        "FullDay" => "Jornada extendida",
        _ => shift
    };
}
