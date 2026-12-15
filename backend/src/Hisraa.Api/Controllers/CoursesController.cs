using FluentValidation;
using Hisraa.Api.Common;
using Hisraa.Api.Contracts;
using Hisraa.Modules.Modules.Enrollments.Contracts;
using Hisraa.SharedKernel.Authorization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Hisraa.Api.Controllers;

/// <summary>
/// Cursos (sección de un grado en un año). El alcance por docente se aplica en el servicio:
/// sin acceso de matrícula u organización académica solo se ven los cursos propios.
/// </summary>
[ApiController]
[Route("api/tenant/courses")]
public sealed class CoursesController(ICourseService courseService, IReinscriptionService reinscriptionService) : ControllerBase
{
    [HttpGet]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicCoursesRead)]
    public async Task<ActionResult<CourseListDto>> List([FromQuery] Guid? academicYearId, CancellationToken cancellationToken)
    {
        var result = await courseService.ListAsync(academicYearId, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpGet("{sectionId:guid}")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicCoursesRead)]
    public async Task<ActionResult<CourseDetailDto>> Get(Guid sectionId, CancellationToken cancellationToken)
    {
        var result = await courseService.GetAsync(sectionId, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    /// <summary>Sugerencia de promoción por estudiante y decisión del encargado del curso.</summary>
    [HttpGet("{sectionId:guid}/promotion")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicCoursesRead)]
    public async Task<ActionResult<CoursePromotionDto>> GetPromotion(Guid sectionId, CancellationToken cancellationToken)
    {
        var result = await reinscriptionService.GetCoursePromotionAsync(sectionId, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpPut("{sectionId:guid}/promotion/{enrollmentId:guid}")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicCoursesRead)]
    public async Task<IActionResult> SetPromotionDecision(
        Guid sectionId,
        Guid enrollmentId,
        [FromBody] SetPromotionDecisionRequest request,
        [FromServices] IValidator<SetPromotionDecisionRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var result = await reinscriptionService.SetPromotionDecisionAsync(HttpContext.GetAuthenticatedUserId(),
            new SetPromotionDecisionCommand(sectionId, enrollmentId, request.Result, request.Note), cancellationToken);
        return result.IsSuccess ? NoContent() : this.ToProblemResult(result.Error);
    }

    [HttpDelete("{sectionId:guid}/promotion/{enrollmentId:guid}")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicCoursesRead)]
    public async Task<IActionResult> ClearPromotionDecision(Guid sectionId, Guid enrollmentId, CancellationToken cancellationToken)
    {
        var result = await reinscriptionService.ClearPromotionDecisionAsync(HttpContext.GetAuthenticatedUserId(), sectionId, enrollmentId, cancellationToken);
        return result.IsSuccess ? NoContent() : this.ToProblemResult(result.Error);
    }
}
