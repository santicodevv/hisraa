using FluentValidation;
using Hisraa.Api.Common;
using Hisraa.Api.Contracts;
using Hisraa.Api.Security;
using Hisraa.Modules.Modules.Grading.Contracts;
using Hisraa.SharedKernel.Authorization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Hisraa.Api.Controllers;

[ApiController]
[RequiresModule("grading")]
[Route("api/tenant/grading")]
[Authorize]
public sealed class GradingController(IGradingService gradingService) : ControllerBase
{
    [HttpGet]
    [Authorize(Policy = PermissionCatalog.InstitutionGradingRead)]
    [ProducesResponseType<GradingWorkspaceOverviewDto>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetOverview(
        [FromQuery] Guid? academicYearId,
        [FromQuery] Guid? sectionId,
        [FromQuery] Guid? subjectId,
        [FromQuery] string? periodCode,
        [FromQuery] Guid? teacherAssignmentId,
        CancellationToken cancellationToken)
    {
        var overview = await gradingService.GetGradingWorkspaceOverviewAsync(
            academicYearId,
            sectionId,
            subjectId,
            periodCode,
            teacherAssignmentId,
            cancellationToken);

        return overview.IsSuccess ? Ok(overview.Value) : this.ToProblemResult(overview.Error);
    }

    [HttpPost("policies")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicManage)]
    [ProducesResponseType<EvaluationPolicyVersionDto>(StatusCodes.Status201Created)]
    public async Task<IActionResult> CreatePolicy(
        [FromBody] CreateEvaluationPolicyRequest request,
        [FromServices] IValidator<CreateEvaluationPolicyRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var result = await gradingService.CreateEvaluationPolicyAsync(
            new CreateEvaluationPolicyCommand(
                request.AcademicYearId,
                request.PolicyCode,
                request.VersionNumber,
                request.Name,
                request.MinPassingScore,
                request.EnabledPeriods ?? ["P1", "P2", "P3", "P4"],
                request.Notes,
                request.IsValidatedWithPilotSchool, request.FinalCalculation),
            cancellationToken);

        return result.IsSuccess
            ? StatusCode(StatusCodes.Status201Created, result.Value)
            : this.ToProblemResult(result.Error);
    }

    [HttpPost("entries/batch")]
    [Authorize(Policy = PermissionCatalog.InstitutionGradingRecord)]
    [ProducesResponseType<GradesBatchRecordResultDto>(StatusCodes.Status200OK)]
    public async Task<IActionResult> RecordBatch(
        [FromBody] RecordSectionGradesBatchRequest request,
        [FromServices] IValidator<RecordSectionGradesBatchRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var result = await gradingService.RecordSectionGradesBatchAsync(
            new RecordSectionGradesBatchCommand(
                request.SectionId,
                request.SubjectId,
                request.EvaluationPolicyVersionId,
                request.PeriodCode,
                request.Grades
                    .Select(g => new StudentGradeInput(g.EnrollmentId, g.NumericScore, g.CorrectionReason))
                    .ToList(), request.TeacherAssignmentId),
            cancellationToken);

        return result.IsSuccess
            ? Ok(result.Value)
            : this.ToProblemResult(result.Error);
    }

    [HttpPost("entries/{gradeEntryId:guid}/approve")]
    [Authorize(Policy = PermissionCatalog.InstitutionGradingApprove)]
    [ProducesResponseType<GradeEntryDto>(StatusCodes.Status200OK)]
    public async Task<IActionResult> ApproveEntry(
        [FromRoute] Guid gradeEntryId,
        CancellationToken cancellationToken)
    {
        var result = await gradingService.ApproveGradeEntryAsync(gradeEntryId, cancellationToken);
        return result.IsSuccess
            ? Ok(result.Value)
            : this.ToProblemResult(result.Error);
    }

    [HttpGet("courses")]
    [Authorize(Policy = PermissionCatalog.InstitutionGradingRead)]
    public async Task<IActionResult> GetCourses(CancellationToken cancellationToken)
    {
        var result = await gradingService.ListMyCoursesAsync(cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpPost("courses/{assignmentId:guid}/periods/{periodCode}/publish")]
    [Authorize(Policy = PermissionCatalog.InstitutionGradingPublish)]
    public async Task<IActionResult> PublishPeriod(Guid assignmentId, string periodCode, PublishGradePeriodRequest request,
        [FromServices] IValidator<PublishGradePeriodRequest> validator, CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid) return this.ToValidationProblem(validation);
        var result = await gradingService.PublishPeriodAsync(assignmentId, periodCode, request.EvaluationPolicyVersionId, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpPost("courses/{assignmentId:guid}/periods/{periodCode}/reopen")]
    [Authorize(Policy = PermissionCatalog.InstitutionGradingPublish)]
    public async Task<IActionResult> ReopenPeriod(Guid assignmentId, string periodCode, ReopenGradePeriodRequest request,
        [FromServices] IValidator<ReopenGradePeriodRequest> validator, CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid) return this.ToValidationProblem(validation);
        var result = await gradingService.ReopenPeriodAsync(assignmentId, periodCode, request.Reason, cancellationToken);
        return result.IsSuccess ? NoContent() : this.ToProblemResult(result.Error);
    }
}
