using FluentValidation;
using Hisraa.Api.Common;
using Hisraa.Api.Contracts;
using Hisraa.Api.Security;
using Hisraa.Modules.Modules.Academic.Contracts;
using Hisraa.SharedKernel.Authorization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Hisraa.Api.Controllers;

[ApiController]
[RequiresModule("academic")]
[Route("api/tenant/academic")]
public sealed class AcademicController(
    IAcademicStructureService academicStructureService,
    IAuthorizationService authorizationService) : ControllerBase
{
    [HttpGet("overview")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicRead)]
    public async Task<ActionResult<AcademicStructureOverviewDto>> GetOverview(CancellationToken cancellationToken)
    {
        // Años, secciones y materias alimentan los selectores de asistencia, calificaciones y
        // matrícula. La carga docente solo se entrega a quien puede ver esa pestaña.
        var overview = await academicStructureService.GetOverviewAsync(cancellationToken);
        if (!await this.HasPermissionAsync(authorizationService, PermissionCatalog.InstitutionAcademicAssignmentsRead))
        {
            overview = overview with { TeacherAssignments = [] };
        }
        return Ok(overview);
    }

    /// <summary>
    /// Años del colegio para el selector global del portal, con el año actual y el siguiente.
    /// Solo expone código y fechas; cualquier miembro del colegio lo necesita para trabajar por año.
    /// </summary>
    [HttpGet("years/options")]
    [SkipModuleCheck]
    [Authorize(Policy = PermissionCatalog.InstitutionContextRead)]
    public async Task<ActionResult<SchoolYearOptionsDto>> ListYearOptions(CancellationToken cancellationToken)
    {
        return Ok(await academicStructureService.ListYearOptionsAsync(cancellationToken));
    }

    [HttpGet("years")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicYearsRead)]
    public async Task<ActionResult<IReadOnlyList<AcademicYearDto>>> ListYears(CancellationToken cancellationToken)
    {
        var years = await academicStructureService.ListAcademicYearsAsync(cancellationToken);
        return Ok(years);
    }

    [HttpPost("years")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicManage)]
    public async Task<ActionResult<AcademicYearDto>> CreateYear(
        [FromBody] CreateAcademicYearRequest request,
        [FromServices] IValidator<CreateAcademicYearRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var actorUserId = HttpContext.GetAuthenticatedUserId();
        var result = await academicStructureService.CreateAcademicYearAsync(
            actorUserId,
            new CreateAcademicYearCommand(request.Code, request.Name, request.StartDate, request.EndDate),
            cancellationToken);

        return result.IsSuccess
            ? StatusCode(StatusCodes.Status201Created, result.Value)
            : this.ToProblemResult(result.Error);
    }

    /// <summary>
    /// Prepara el año siguiente al año indicado: lo crea cerrado si falta y copia los cursos vacíos
    /// (sin estudiantes, tutor ni materias). Idempotente.
    /// </summary>
    [HttpPost("years/{id:guid}/prepare-next")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicManage)]
    public async Task<ActionResult<PrepareNextYearResultDto>> PrepareNextYear(
        Guid id,
        [FromBody] PrepareNextYearRequest? request,
        [FromServices] IValidator<PrepareNextYearRequest> validator,
        CancellationToken cancellationToken)
    {
        request ??= new PrepareNextYearRequest(null, null, null, null);
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var actorUserId = HttpContext.GetAuthenticatedUserId();
        var result = await academicStructureService.PrepareNextYearAsync(
            actorUserId,
            id,
            new PrepareNextYearCommand(request.Code, request.Name, request.StartDate, request.EndDate),
            cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpPost("years/{id:guid}/close")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicManage)]
    public async Task<IActionResult> CloseYear(Guid id, CancellationToken cancellationToken)
    {
        var actorUserId = HttpContext.GetAuthenticatedUserId();
        var result = await academicStructureService.CloseAcademicYearAsync(actorUserId, id, cancellationToken);
        return result.IsSuccess ? NoContent() : this.ToProblemResult(result.Error);
    }

    [HttpPost("years/{id:guid}/reopen")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicManage)]
    public async Task<IActionResult> ReopenYear(Guid id, CancellationToken cancellationToken)
    {
        var actorUserId = HttpContext.GetAuthenticatedUserId();
        var result = await academicStructureService.ReopenAcademicYearAsync(actorUserId, id, cancellationToken);
        return result.IsSuccess ? NoContent() : this.ToProblemResult(result.Error);
    }

    [HttpGet("years/{id:guid}/periods")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicYearsRead)]
    public async Task<ActionResult<IReadOnlyList<AcademicPeriodDto>>> ListYearPeriods(
        Guid id,
        CancellationToken cancellationToken)
    {
        var result = await academicStructureService.ListAcademicPeriodsAsync(id, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpPut("years/{id:guid}/periods")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicManage)]
    public async Task<ActionResult<IReadOnlyList<AcademicPeriodDto>>> UpsertYearPeriods(
        Guid id,
        [FromBody] UpsertAcademicPeriodsRequest request,
        [FromServices] IValidator<UpsertAcademicPeriodsRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var actorUserId = HttpContext.GetAuthenticatedUserId();
        var result = await academicStructureService.UpsertAcademicPeriodsAsync(
            actorUserId,
            id,
            request.Periods,
            cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpGet("grade-levels")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicGradesRead)]
    public async Task<ActionResult<IReadOnlyList<GradeLevelDto>>> ListGradeLevels(CancellationToken cancellationToken)
    {
        var gradeLevels = await academicStructureService.ListGradeLevelsAsync(cancellationToken);
        return Ok(gradeLevels);
    }

    [HttpPost("grade-levels")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicManage)]
    public async Task<ActionResult<GradeLevelDto>> CreateGradeLevel(
        [FromBody] CreateGradeLevelRequest request,
        [FromServices] IValidator<CreateGradeLevelRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var actorUserId = HttpContext.GetAuthenticatedUserId();
        var result = await academicStructureService.CreateGradeLevelAsync(
            actorUserId,
            new CreateGradeLevelCommand(
                request.Stage,
                request.OfficialGradeNumber,
                request.Code,
                request.DisplayName,
                request.Cycle,
                request.Modality),
            cancellationToken);

        return result.IsSuccess
            ? StatusCode(StatusCodes.Status201Created, result.Value)
            : this.ToProblemResult(result.Error);
    }

    [HttpPut("grade-levels/{id:guid}")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicManage)]
    public async Task<ActionResult<GradeLevelDto>> UpdateGradeLevel(
        Guid id,
        [FromBody] UpdateGradeLevelRequest request,
        [FromServices] IValidator<UpdateGradeLevelRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var actorUserId = HttpContext.GetAuthenticatedUserId();
        var result = await academicStructureService.UpdateGradeLevelAsync(
            actorUserId,
            id,
            new UpdateGradeLevelCommand(
                request.Stage,
                request.OfficialGradeNumber,
                request.Code,
                request.DisplayName,
                request.Cycle,
                request.Modality),
            cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpPut("sections/{id:guid}")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicManage)]
    public async Task<ActionResult<SchoolSectionDto>> UpdateSection(
        Guid id,
        [FromBody] UpdateSchoolSectionRequest request,
        [FromServices] IValidator<UpdateSchoolSectionRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var actorUserId = HttpContext.GetAuthenticatedUserId();
        var result = await academicStructureService.UpdateSectionAsync(
            actorUserId,
            id,
            new UpdateSchoolSectionCommand(request.Code, request.Shift, request.Capacity),
            cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpPut("subjects/{id:guid}")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicManage)]
    public async Task<ActionResult<SubjectDto>> UpdateSubject(
        Guid id,
        [FromBody] UpdateSubjectRequest request,
        [FromServices] IValidator<UpdateSubjectRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var actorUserId = HttpContext.GetAuthenticatedUserId();
        var result = await academicStructureService.UpdateSubjectAsync(
            actorUserId,
            id,
            new UpdateSubjectCommand(request.Code, request.Name, request.IsTechnical),
            cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpGet("sections")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicGradesRead)]
    public async Task<ActionResult<IReadOnlyList<SchoolSectionDto>>> ListSections(
        [FromQuery] Guid? academicYearId,
        [FromQuery] Guid? gradeLevelId,
        CancellationToken cancellationToken)
    {
        var sections = await academicStructureService.ListSectionsAsync(academicYearId, gradeLevelId, cancellationToken);
        return Ok(sections);
    }

    [HttpPost("sections")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicManage)]
    public async Task<ActionResult<SchoolSectionDto>> CreateSection(
        [FromBody] CreateSchoolSectionRequest request,
        [FromServices] IValidator<CreateSchoolSectionRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var actorUserId = HttpContext.GetAuthenticatedUserId();
        var result = await academicStructureService.CreateSectionAsync(
            actorUserId,
            new CreateSchoolSectionCommand(
                request.AcademicYearId,
                request.GradeLevelId,
                request.Code,
                request.Shift,
                request.Capacity),
            cancellationToken);

        return result.IsSuccess
            ? StatusCode(StatusCodes.Status201Created, result.Value)
            : this.ToProblemResult(result.Error);
    }

    [HttpGet("subjects")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicSubjectsRead)]
    public async Task<ActionResult<IReadOnlyList<SubjectDto>>> ListSubjects(CancellationToken cancellationToken)
    {
        var subjects = await academicStructureService.ListSubjectsAsync(cancellationToken);
        return Ok(subjects);
    }

    [HttpPost("subjects")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicManage)]
    public async Task<ActionResult<SubjectDto>> CreateSubject(
        [FromBody] CreateSubjectRequest request,
        [FromServices] IValidator<CreateSubjectRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var actorUserId = HttpContext.GetAuthenticatedUserId();
        var result = await academicStructureService.CreateSubjectAsync(
            actorUserId,
            new CreateSubjectCommand(request.Code, request.Name, request.IsTechnical),
            cancellationToken);

        return result.IsSuccess
            ? StatusCode(StatusCodes.Status201Created, result.Value)
            : this.ToProblemResult(result.Error);
    }

    [HttpGet("grade-plans")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicGradesRead)]
    public async Task<ActionResult<IReadOnlyList<GradePlanDto>>> ListGradePlans(CancellationToken cancellationToken)
        => Ok(await academicStructureService.ListGradePlansAsync(cancellationToken));

    [HttpPut("grade-levels/{id:guid}/subjects")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicManage)]
    public async Task<ActionResult<GradePlanDto>> UpdateGradePlan(
        Guid id,
        [FromBody] UpdateGradePlanRequest request,
        [FromServices] IValidator<UpdateGradePlanRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var result = await academicStructureService.UpdateGradePlanAsync(
            HttpContext.GetAuthenticatedUserId(),
            id,
            new UpdateGradePlanCommand(request.SubjectIds ?? []),
            cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpGet("teacher-load")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicAssignmentsRead)]
    public async Task<ActionResult<TeacherLoadBoardDto>> GetTeacherLoadBoard(
        [FromQuery] Guid? academicYearId,
        [FromQuery] string? search,
        [FromQuery] string? status,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        CancellationToken cancellationToken = default)
    {
        var result = await academicStructureService.GetTeacherLoadBoardAsync(
            new TeacherLoadQuery(academicYearId, search, status, page, pageSize),
            cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpGet("teacher-assignments")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicAssignmentsRead)]
    public async Task<ActionResult<IReadOnlyList<TeacherAssignmentDto>>> ListTeacherAssignments(
        [FromQuery] Guid? academicYearId,
        [FromQuery] Guid? sectionId,
        CancellationToken cancellationToken)
    {
        var assignments = await academicStructureService.ListTeacherAssignmentsAsync(
            academicYearId,
            sectionId,
            cancellationToken);
        return Ok(assignments);
    }

    [HttpGet("teacher-assignments/paged")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicAssignmentsRead)]
    public async Task<ActionResult<TeacherAssignmentPageDto>> ListTeacherAssignmentsPage(
        [FromQuery] Guid? academicYearId,
        [FromQuery] string? search,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        CancellationToken cancellationToken = default)
    {
        var result = await academicStructureService.ListTeacherAssignmentsPageAsync(
            academicYearId,
            search,
            page,
            pageSize,
            cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpGet("teacher-assignments/by-teacher")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicAssignmentsRead)]
    public async Task<ActionResult<TeacherAssignmentGroupPageDto>> ListTeacherAssignmentGroups(
        [FromQuery] Guid? academicYearId,
        [FromQuery] string? search,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 5,
        CancellationToken cancellationToken = default)
    {
        var result = await academicStructureService.ListTeacherAssignmentGroupsAsync(
            academicYearId,
            search,
            page,
            pageSize,
            cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpPost("teacher-assignments")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicManage)]
    public async Task<ActionResult<TeacherAssignmentDto>> AssignTeacher(
        [FromBody] AssignTeacherRequest request,
        [FromServices] IValidator<AssignTeacherRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var actorUserId = HttpContext.GetAuthenticatedUserId();
        var result = await academicStructureService.AssignTeacherAsync(
            actorUserId,
            new AssignTeacherCommand(
                request.SectionId,
                request.SubjectId,
                request.TeacherMembershipId),
            cancellationToken);

        return result.IsSuccess
            ? StatusCode(StatusCodes.Status201Created, result.Value)
            : this.ToProblemResult(result.Error);
    }

    [HttpGet("sections/{sectionId:guid}/tutor")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicGradesRead)]
    public async Task<IActionResult> GetSectionTutor(Guid sectionId, CancellationToken cancellationToken)
    {
        var result = await academicStructureService.GetSectionTutorAsync(sectionId, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpPut("sections/{sectionId:guid}/tutor")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicManage)]
    public async Task<IActionResult> AssignSectionTutor(Guid sectionId, AssignSectionTutorRequest request,
        [FromServices] IValidator<AssignSectionTutorRequest> validator, CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid) return this.ToValidationProblem(validation);
        var result = await academicStructureService.AssignSectionTutorAsync(HttpContext.GetAuthenticatedUserId(), sectionId, request.TeacherMembershipId, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpDelete("years/{id:guid}")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicManage)]
    public async Task<IActionResult> DeleteYear(Guid id, CancellationToken cancellationToken)
    {
        var result = await academicStructureService.DeleteAcademicYearAsync(HttpContext.GetAuthenticatedUserId(), id, cancellationToken);
        return result.IsSuccess ? NoContent() : this.ToProblemResult(result.Error);
    }

    [HttpDelete("grade-levels/{id:guid}")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicManage)]
    public async Task<IActionResult> DeleteGradeLevel(Guid id, CancellationToken cancellationToken)
    {
        var result = await academicStructureService.DeleteGradeLevelAsync(HttpContext.GetAuthenticatedUserId(), id, cancellationToken);
        return result.IsSuccess ? NoContent() : this.ToProblemResult(result.Error);
    }

    [HttpDelete("sections/{id:guid}")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicManage)]
    public async Task<IActionResult> DeleteSection(Guid id, CancellationToken cancellationToken)
    {
        var result = await academicStructureService.DeleteSectionAsync(HttpContext.GetAuthenticatedUserId(), id, cancellationToken);
        return result.IsSuccess ? NoContent() : this.ToProblemResult(result.Error);
    }

    [HttpDelete("subjects/{id:guid}")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicManage)]
    public async Task<IActionResult> DeleteSubject(Guid id, CancellationToken cancellationToken)
    {
        var result = await academicStructureService.DeleteSubjectAsync(HttpContext.GetAuthenticatedUserId(), id, cancellationToken);
        return result.IsSuccess ? NoContent() : this.ToProblemResult(result.Error);
    }

    [HttpDelete("teacher-assignments/{id:guid}")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicManage)]
    public async Task<IActionResult> DeleteTeacherAssignment(Guid id, CancellationToken cancellationToken)
    {
        var result = await academicStructureService.DeleteTeacherAssignmentAsync(HttpContext.GetAuthenticatedUserId(), id, cancellationToken);
        return result.IsSuccess ? NoContent() : this.ToProblemResult(result.Error);
    }

    [HttpPut("teacher-assignments/{id:guid}/teacher")]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicManage)]
    public async Task<IActionResult> ChangeAssignmentTeacher(
        Guid id,
        [FromBody] ChangeAssignmentTeacherRequest request,
        [FromServices] IValidator<ChangeAssignmentTeacherRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var result = await academicStructureService.ChangeAssignmentTeacherAsync(
            HttpContext.GetAuthenticatedUserId(), id, request.TeacherMembershipId, cancellationToken);
        return result.IsSuccess ? NoContent() : this.ToProblemResult(result.Error);
    }
}
