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
/// Cursos (sección de un grado en un año). El alcance por docente se aplica en el servicio:
/// sin acceso de matrícula u organización académica solo se ven los cursos propios.
/// </summary>
[ApiController]
[RequiresModule("academic")]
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

    /// <summary>Clase técnica propia (estudiantes de varias secciones de un grado que cursan la misma técnica).</summary>
    [HttpGet("technical-classes/{teacherAssignmentId:guid}")]
    [RequiresModule("technical")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicCoursesRead)]
    public async Task<ActionResult<TechnicalClassDetailDto>> GetTechnicalClass(Guid teacherAssignmentId, CancellationToken cancellationToken)
    {
        var result = await courseService.GetTechnicalClassAsync(teacherAssignmentId, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    /// <summary>Sugerencia de promoción por estudiante y decisión del encargado del curso.</summary>
    [HttpGet("{sectionId:guid}/promotion")]
    [RequiresModule("enrollments")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicCoursesRead)]
    public async Task<ActionResult<CoursePromotionDto>> GetPromotion(Guid sectionId, CancellationToken cancellationToken)
    {
        var result = await reinscriptionService.GetCoursePromotionAsync(sectionId, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpPut("{sectionId:guid}/promotion/{enrollmentId:guid}")]
    [RequiresModule("enrollments")]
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
    [RequiresModule("enrollments")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicCoursesRead)]
    public async Task<IActionResult> ClearPromotionDecision(Guid sectionId, Guid enrollmentId, CancellationToken cancellationToken)
    {
        var result = await reinscriptionService.ClearPromotionDecisionAsync(HttpContext.GetAuthenticatedUserId(), sectionId, enrollmentId, cancellationToken);
        return result.IsSuccess ? NoContent() : this.ToProblemResult(result.Error);
    }

    /// <summary>Estudiantes reprobados en una materia del curso para registrar completiva y extraordinaria.</summary>
    [HttpGet("{sectionId:guid}/subjects/{subjectId:guid}/recoveries")]
    [RequiresModule("enrollments")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicCoursesRead)]
    public async Task<ActionResult<CourseSubjectRecoveryDto>> GetSubjectRecoveries(
        Guid sectionId,
        Guid subjectId,
        CancellationToken cancellationToken)
    {
        var result = await reinscriptionService.GetCourseSubjectRecoveriesAsync(sectionId, subjectId, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    /// <summary>Registra completiva y extraordinaria de un estudiante en la materia del curso (docente asignado o administración).</summary>
    [HttpPut("{sectionId:guid}/subjects/{subjectId:guid}/recoveries/{enrollmentId:guid}")]
    [RequiresModule("enrollments")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicCoursesRead)]
    public async Task<ActionResult<CourseRecoveryRowDto>> RecordSubjectRecovery(
        Guid sectionId,
        Guid subjectId,
        Guid enrollmentId,
        [FromBody] RecordCourseRecoveryRequest request,
        [FromServices] IValidator<RecordCourseRecoveryRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var result = await reinscriptionService.RecordCourseRecoveryAsync(
            HttpContext.GetAuthenticatedUserId(),
            new RecordCourseRecoveryCommand(sectionId, subjectId, enrollmentId, request.CompletiveScore, request.ExtraordinaryScore),
            cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }
}
