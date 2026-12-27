using FluentValidation;
using Hisraa.Api.Common;
using Hisraa.Api.Contracts;
using Hisraa.Api.Security;
using Hisraa.Modules.Modules.ReportCards.Contracts;
using Hisraa.SharedKernel.Authorization;
using Hisraa.SharedKernel.Results;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Net.Http.Headers;

namespace Hisraa.Api.Controllers;

[ApiController]
[RequiresModule("reportcards")]
[Route("api/tenant/report-cards")]
[Authorize]
public sealed class ReportCardsController(IReportCardsService reportCardsService) : ControllerBase
{
    [HttpGet]
    [Authorize(Policy = PermissionCatalog.InstitutionReportCardsRead)]
    [ProducesResponseType<ReportCardsOverviewDto>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetOverview(
        [FromQuery] Guid? academicYearId,
        [FromQuery] Guid? sectionId,
        [FromQuery] string? periodCode,
        CancellationToken cancellationToken)
    {
        var overview = await reportCardsService.GetReportCardsOverviewAsync(
            academicYearId,
            sectionId,
            periodCode,
            cancellationToken);

        return Ok(overview);
    }

    [HttpPost("publish")]
    [Authorize(Policy = PermissionCatalog.InstitutionReportCardsPublish)]
    [ProducesResponseType<ReportCardSnapshotDto>(StatusCodes.Status201Created)]
    public async Task<IActionResult> PublishReportCard(
        [FromBody] PublishReportCardRequest request,
        [FromServices] IValidator<PublishReportCardRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var result = await reportCardsService.PublishReportCardAsync(
            new PublishReportCardCommand(
                request.EnrollmentId,
                request.EvaluationPolicyVersionId,
                request.PeriodCode,
                request.CorrectionReason),
            cancellationToken);

        return result.IsSuccess
            ? StatusCode(StatusCodes.Status201Created, result.Value)
            : this.ToProblemResult(result.Error);
    }

    [HttpGet("tutored-sections")]
    [Authorize(Policy = PermissionCatalog.InstitutionReportCardsRead)]
    public async Task<IActionResult> GetTutoredSections(CancellationToken cancellationToken)
    {
        var result = await reportCardsService.ListTutoredSectionsAsync(cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpGet("final-review")]
    [Authorize(Policy = PermissionCatalog.InstitutionReportCardsReview)]
    public async Task<IActionResult> GetFinalReview([FromQuery] Guid sectionId, CancellationToken cancellationToken)
    {
        var result = await reportCardsService.GetFinalReviewAsync(sectionId, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpPost("final-review/approve")]
    [Authorize(Policy = PermissionCatalog.InstitutionReportCardsReview)]
    public async Task<IActionResult> ApproveFinal(ApproveSectionFinalRequest request,
        [FromServices] IValidator<ApproveSectionFinalRequest> validator, CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid) return this.ToValidationProblem(validation);
        var result = await reportCardsService.ApproveFinalAsync(request.SectionId, request.SourceFingerprint, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpPost("final/publish")]
    [Authorize(Policy = PermissionCatalog.InstitutionReportCardsPublish)]
    public async Task<IActionResult> PublishFinal(PublishSectionFinalRequest request,
        [FromServices] IValidator<PublishSectionFinalRequest> validator, CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid) return this.ToValidationProblem(validation);
        var result = await reportCardsService.PublishFinalAsync(request.SectionId, request.SourceFingerprint, request.CorrectionReason, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpGet("snapshots/{snapshotId:guid}/pdf")]
    [Authorize(Policy = PermissionCatalog.InstitutionReportCardsRead)]
    public async Task<IActionResult> DownloadSnapshotPdf(Guid snapshotId, CancellationToken cancellationToken)
    {
        return Pdf(await reportCardsService.GenerateSnapshotPdfAsync(snapshotId, cancellationToken));
    }

    /// <summary>Boletín de un estudiante en PDF: P1–P4 o FINAL.</summary>
    [HttpGet("enrollments/{enrollmentId:guid}/period-pdf")]
    [Authorize(Policy = PermissionCatalog.InstitutionReportCardsRead)]
    public async Task<IActionResult> DownloadPeriodPdf(
        Guid enrollmentId,
        [FromQuery] string periodCode = "P1",
        CancellationToken cancellationToken = default) =>
        Pdf(await reportCardsService.GeneratePeriodPdfAsync(enrollmentId, periodCode, cancellationToken));

    /// <summary>Secciones del año con el estado de sus boletines por período.</summary>
    [HttpGet("sections")]
    [Authorize(Policy = PermissionCatalog.InstitutionReportCardsRead)]
    [ProducesResponseType<ReportCardSectionListDto>(StatusCodes.Status200OK)]
    public async Task<IActionResult> ListSections([FromQuery] Guid? academicYearId, CancellationToken cancellationToken) =>
        Private(await reportCardsService.ListSectionsAsync(academicYearId, cancellationToken));

    [HttpGet("sections/{sectionId:guid}")]
    [Authorize(Policy = PermissionCatalog.InstitutionReportCardsRead)]
    [ProducesResponseType<ReportCardSectionWorkspaceDto>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetSection(Guid sectionId, CancellationToken cancellationToken) =>
        Private(await reportCardsService.GetSectionAsync(sectionId, cancellationToken));

    /// <summary>Todos los boletines listos de la sección en un solo PDF.</summary>
    [HttpGet("sections/{sectionId:guid}/pdf")]
    [Authorize(Policy = PermissionCatalog.InstitutionReportCardsRead)]
    public async Task<IActionResult> DownloadSectionPdf(Guid sectionId, [FromQuery] string periodCode, CancellationToken cancellationToken) =>
        Pdf(await reportCardsService.GenerateSectionPdfAsync(sectionId, periodCode, cancellationToken));

    [HttpGet("enrollments/{enrollmentId:guid}/document")]
    [Authorize(Policy = PermissionCatalog.InstitutionReportCardsRead)]
    [ProducesResponseType<ReportCardDocumentDto>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetDocument(Guid enrollmentId, [FromQuery] string periodCode, CancellationToken cancellationToken) =>
        Private(await reportCardsService.GetDocumentAsync(enrollmentId, periodCode, cancellationToken));

    /// <summary>Observación del tutor para el boletín de un período; vacía la retira.</summary>
    [HttpPut("enrollments/{enrollmentId:guid}/observation")]
    [Authorize(Policy = PermissionCatalog.InstitutionReportCardsReview)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> SaveObservation(Guid enrollmentId, SaveReportCardObservationRequest request,
        [FromServices] IValidator<SaveReportCardObservationRequest> validator, CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid) return this.ToValidationProblem(validation);
        var result = await reportCardsService.SaveObservationAsync(enrollmentId, request.PeriodCode, request.Text, cancellationToken);
        return result.IsSuccess ? NoContent() : this.ToProblemResult(result.Error);
    }

    private IActionResult Private<T>(Result<T> result)
    {
        if (result.IsFailure) return this.ToProblemResult(result.Error);
        Response.Headers.CacheControl = "no-store";
        return Ok(result.Value);
    }

    private IActionResult Pdf(Result<ReportCardPdfDownloadDto> result)
    {
        if (result.IsFailure) return this.ToProblemResult(result.Error);
        Response.Headers.CacheControl = "no-store";
        Response.Headers.XContentTypeOptions = "nosniff";
        // Se abre en el navegador para imprimirlo; el nombre se usa si el usuario decide guardarlo.
        Response.GetTypedHeaders().ContentDisposition = new ContentDispositionHeaderValue("inline") { FileName = result.Value.FileName };
        return File(result.Value.Content, "application/pdf");
    }
}
