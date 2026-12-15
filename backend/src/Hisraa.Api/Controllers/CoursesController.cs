using Hisraa.Api.Common;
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
public sealed class CoursesController(ICourseService courseService) : ControllerBase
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
}
