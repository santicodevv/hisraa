using FluentValidation;
using Hisraa.Api.Common;
using Hisraa.Api.Contracts;
using Hisraa.Api.Security;
using Hisraa.Modules.Modules.ReportCards.Contracts;
using Hisraa.SharedKernel.Authorization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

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
        var result = await reportCardsService.GenerateSnapshotPdfAsync(snapshotId, cancellationToken);
        if (result.IsFailure) return this.ToProblemResult(result.Error);

        Response.Headers.CacheControl = "no-store";
        Response.Headers.XContentTypeOptions = "nosniff";
        return File(result.Value.Content, "application/pdf", result.Value.FileName);
    }

    [HttpGet("enrollments/{enrollmentId:guid}/period-pdf")]
    [Authorize(Policy = PermissionCatalog.InstitutionReportCardsRead)]
    public async Task<IActionResult> DownloadPeriodPdf(
        Guid enrollmentId,
        [FromQuery] string periodCode = "P1",
        CancellationToken cancellationToken = default)
    {
        var result = await reportCardsService.GeneratePeriodPdfAsync(enrollmentId, periodCode, cancellationToken);
        if (result.IsFailure) return this.ToProblemResult(result.Error);

        Response.Headers.CacheControl = "no-store";
        Response.Headers.XContentTypeOptions = "nosniff";
        return File(result.Value.Content, "application/pdf", result.Value.FileName);
    }
}
