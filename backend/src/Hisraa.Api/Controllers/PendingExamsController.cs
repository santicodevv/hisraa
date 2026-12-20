using FluentValidation;
using Hisraa.Api.Common;
using Hisraa.Api.Contracts;
using Hisraa.Api.Security;
using Hisraa.Modules.Modules.Enrollments.Contracts;
using Hisraa.SharedKernel.Authorization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Hisraa.Api.Controllers;

/// <summary>
/// Exámenes de asignaturas pendientes del año anterior. La lista se filtra en el servicio: la administración ve todo y
/// el docente solo las asignaturas que imparte en la sección actual de cada estudiante.
/// </summary>
[ApiController]
[RequiresModule("enrollments")]
[Route("api/tenant/pending-exams")]
public sealed class PendingExamsController(IReinscriptionService reinscriptionService) : ControllerBase
{
    [HttpGet]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicCoursesRead)]
    public async Task<ActionResult<PendingExamListDto>> List(
        [FromQuery] Guid? academicYearId,
        [FromQuery] string? search,
        [FromQuery] string? status,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        CancellationToken cancellationToken = default)
    {
        var result = await reinscriptionService.ListPendingExamsAsync(
            new PendingExamQuery(academicYearId, search is { Length: > 100 } ? search[..100] : search, status, page, pageSize),
            cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    /// <summary>Registra la nota del intento abierto; corregir una nota ya registrada es solo de la administración.</summary>
    [HttpPut("score")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicCoursesRead)]
    public async Task<ActionResult<CarriedSubjectDto>> RecordScore(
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

    /// <summary>Abre otra oportunidad después de un examen reprobado. Solo la administración, con motivo.</summary>
    [HttpPost("retry")]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsManage)]
    public async Task<ActionResult<CarriedSubjectDto>> GrantRetry(
        [FromBody] GrantPendingExamRetryRequest request,
        [FromServices] IValidator<GrantPendingExamRetryRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var result = await reinscriptionService.GrantPendingExamRetryAsync(HttpContext.GetAuthenticatedUserId(),
            new GrantPendingExamRetryCommand(request.SourceEnrollmentId, request.SubjectId, request.Reason), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }
}
