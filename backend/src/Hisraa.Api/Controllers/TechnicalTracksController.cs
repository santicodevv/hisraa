using FluentValidation;
using Hisraa.Api.Common;
using Hisraa.Api.Contracts;
using Hisraa.Api.Security;
using Hisraa.Modules.Modules.Academic.Contracts;
using Hisraa.Modules.Modules.TechnicalTracks.Contracts;
using Hisraa.SharedKernel.Authorization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Hisraa.Api.Controllers;

/// <summary>Catálogo de técnicas del politécnico: cupo y plan de módulos técnicos por grado.</summary>
[ApiController]
[RequiresModule("technical")]
[Route("api/tenant/technical-tracks")]
public sealed class TechnicalTracksController(
    ITechnicalTrackService technicalTrackService,
    ITechnicalEnrollmentService technicalEnrollmentService,
    IAcademicStructureService academicStructureService) : ControllerBase
{
    /// <summary>Lista las técnicas; con <c>academicYearId</c> incluye la ocupación de ese año por grado.</summary>
    [HttpGet]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicGradesRead)]
    public async Task<ActionResult<TechnicalTrackPageDto>> List(
        [FromQuery] string? search,
        [FromQuery] Guid? academicYearId,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        CancellationToken cancellationToken = default)
    {
        var result = await technicalTrackService.ListAsync(new TechnicalTrackQuery(search, page, pageSize, academicYearId), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpGet("options")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicGradesRead)]
    public async Task<ActionResult<TechnicalTrackOptionsDto>> GetOptions(CancellationToken cancellationToken)
        => Ok(await technicalTrackService.GetOptionsAsync(cancellationToken));

    [HttpPost]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicManage)]
    public async Task<ActionResult<TechnicalTrackDto>> Create(
        [FromBody] SaveTechnicalTrackRequest request,
        [FromServices] IValidator<SaveTechnicalTrackRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var result = await technicalTrackService.CreateAsync(
            HttpContext.GetAuthenticatedUserId(),
            new SaveTechnicalTrackCommand(request.Code, request.Name, request.Capacity, request.IsActive ?? true),
            cancellationToken);
        return result.IsSuccess ? StatusCode(StatusCodes.Status201Created, result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpPut("{id:guid}")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicManage)]
    public async Task<ActionResult<TechnicalTrackDto>> Update(
        Guid id,
        [FromBody] SaveTechnicalTrackRequest request,
        [FromServices] IValidator<SaveTechnicalTrackRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var result = await technicalTrackService.UpdateAsync(
            HttpContext.GetAuthenticatedUserId(),
            id,
            new SaveTechnicalTrackCommand(request.Code, request.Name, request.Capacity, request.IsActive ?? true),
            cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpPut("{id:guid}/grade-levels/{gradeLevelId:guid}/subjects")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicManage)]
    public async Task<ActionResult<TechnicalTrackDto>> UpdatePlan(
        Guid id,
        Guid gradeLevelId,
        [FromBody] UpdateTechnicalPlanRequest request,
        [FromServices] IValidator<UpdateTechnicalPlanRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var result = await technicalTrackService.UpdatePlanAsync(
            HttpContext.GetAuthenticatedUserId(),
            id,
            gradeLevelId,
            new UpdateTechnicalPlanCommand(request.SubjectIds ?? []),
            cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    /// <summary>Técnicas activas que se pueden elegir en un grado y año, con el cupo que les queda.</summary>
    [HttpGet("availability")]
    [Authorize(Policy = PermissionCatalog.InstitutionEnrollmentsRead)]
    public async Task<ActionResult<IReadOnlyList<TechnicalTrackAvailabilityDto>>> GetAvailability(
        [FromQuery] Guid academicYearId,
        [FromQuery] Guid gradeLevelId,
        CancellationToken cancellationToken)
    {
        var result = await technicalEnrollmentService.GetAvailabilityAsync(academicYearId, gradeLevelId, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    /// <summary>Estudiantes de grados Técnico-Profesional sin técnica registrada en el año.</summary>
    [HttpGet("students-without-track")]
    [Authorize(Policy = PermissionCatalog.InstitutionEnrollmentsRead)]
    public async Task<ActionResult<StudentsWithoutTechnicalTrackPageDto>> ListStudentsWithoutTrack(
        [FromQuery] Guid academicYearId,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        CancellationToken cancellationToken = default)
    {
        var result = await technicalEnrollmentService.ListStudentsWithoutTrackAsync(academicYearId, page, pageSize, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    /// <summary>Registra, cambia o quita la técnica de una matrícula, respetando el cupo.</summary>
    [HttpPut("enrollments/{enrollmentId:guid}")]
    [Authorize(Policy = PermissionCatalog.InstitutionEnrollmentsManage)]
    public async Task<ActionResult<EnrollmentTechnicalTrackDto>> AssignEnrollmentTrack(
        Guid enrollmentId,
        [FromBody] AssignEnrollmentTechnicalTrackRequest request,
        [FromServices] IValidator<AssignEnrollmentTechnicalTrackRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var result = await technicalEnrollmentService.AssignAsync(
            HttpContext.GetAuthenticatedUserId(),
            enrollmentId,
            request.TechnicalTrackId,
            cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    /// <summary>Carga docente de las técnicas: módulos con y sin docente por técnica y grado.</summary>
    [HttpGet("teacher-load")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicAssignmentsRead)]
    public async Task<ActionResult<TechnicalLoadBoardDto>> GetTeacherLoad(
        [FromQuery] Guid? academicYearId,
        [FromQuery] string? search,
        [FromQuery] string? status,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        CancellationToken cancellationToken = default)
    {
        var result = await academicStructureService.GetTechnicalLoadBoardAsync(
            new TeacherLoadQuery(academicYearId, search, status, page, pageSize),
            cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    /// <summary>
    /// Asigna el docente de un módulo técnico para todo el grupo. Cambiarlo o retirarlo usa los
    /// mismos endpoints de carga docente (<c>academic/teacher-assignments/{id}</c>).
    /// </summary>
    [HttpPost("teacher-assignments")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicManage)]
    public async Task<ActionResult<TeacherAssignmentDto>> AssignTeacher(
        [FromBody] AssignTechnicalTeacherRequest request,
        [FromServices] IValidator<AssignTechnicalTeacherRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var result = await academicStructureService.AssignTechnicalTeacherAsync(
            HttpContext.GetAuthenticatedUserId(),
            new AssignTechnicalTeacherCommand(
                request.AcademicYearId,
                request.GradeLevelId,
                request.TechnicalTrackId,
                request.SubjectId,
                request.TeacherMembershipId),
            cancellationToken);
        return result.IsSuccess ? StatusCode(StatusCodes.Status201Created, result.Value) : this.ToProblemResult(result.Error);
    }
}
