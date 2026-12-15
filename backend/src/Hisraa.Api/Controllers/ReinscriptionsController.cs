using FluentValidation;
using Hisraa.Api.Common;
using Hisraa.Api.Contracts;
using Hisraa.Modules.Modules.Enrollments.Contracts;
using Hisraa.SharedKernel.Authorization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Hisraa.Api.Controllers;

/// <summary>
/// Reinscripción y promoción de fin de año (RD): resultado por estudiante según notas finales y regla del colegio.
/// </summary>
[ApiController]
[Route("api/tenant/reinscriptions")]
public sealed class ReinscriptionsController(IReinscriptionService reinscriptionService) : ControllerBase
{
    [HttpGet("rule")]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsRead)]
    public async Task<ActionResult<PromotionRuleDto>> GetRule(CancellationToken cancellationToken)
    {
        var result = await reinscriptionService.GetRuleAsync(cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpPut("rule")]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsManage)]
    public async Task<ActionResult<PromotionRuleDto>> UpdateRule(
        [FromBody] UpdatePromotionRuleRequest request,
        [FromServices] IValidator<UpdatePromotionRuleRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var result = await reinscriptionService.UpdateRuleAsync(HttpContext.GetAuthenticatedUserId(),
            new UpdatePromotionRuleCommand(request.AllowPendingSubjects, request.MaxPendingSubjects, request.UseSpecialEvaluation, request.TechnicalFailureRepeats),
            cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpGet]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsRead)]
    public async Task<ActionResult<ReinscriptionOverviewDto>> GetOverview(
        [FromQuery] Guid sourceAcademicYearId,
        [FromQuery] Guid targetAcademicYearId,
        CancellationToken cancellationToken)
    {
        var result = await reinscriptionService.GetOverviewAsync(sourceAcademicYearId, targetAcademicYearId, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpPost]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsManage)]
    public async Task<ActionResult<SaveReinscriptionsResultDto>> Save(
        [FromBody] SaveReinscriptionsRequest request,
        [FromServices] IValidator<SaveReinscriptionsRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var items = request.Items.Select(x => new ReinscriptionItemCommand(
            x.SourceEnrollmentId, x.Status, x.FinalResult, x.TargetGradeLevelId, x.ReceivedRequirementIds, x.Notes)).ToList();
        var result = await reinscriptionService.SaveAsync(HttpContext.GetAuthenticatedUserId(),
            request.SourceAcademicYearId, request.TargetAcademicYearId, items, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpPut("recoveries")]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsManage)]
    public async Task<ActionResult<SubjectOutcomeDto>> RecordRecovery(
        [FromBody] RecordSubjectRecoveryRequest request,
        [FromServices] IValidator<RecordSubjectRecoveryRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var result = await reinscriptionService.RecordRecoveryAsync(HttpContext.GetAuthenticatedUserId(),
            new RecordSubjectRecoveryCommand(request.SourceAcademicYearId, request.SourceEnrollmentId, request.SubjectId,
                request.CompletiveScore, request.ExtraordinaryScore), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpPut("pending-exams")]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsManage)]
    public async Task<ActionResult<CarriedSubjectDto>> RecordPendingExam(
        [FromBody] RecordPendingExamRequest request,
        [FromServices] IValidator<RecordPendingExamRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var result = await reinscriptionService.RecordPendingExamAsync(HttpContext.GetAuthenticatedUserId(),
            new RecordPendingExamCommand(request.SourceEnrollmentId, request.SubjectId, request.ExamScore), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }
}
