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
/// Ubicación en cursos: asigna sección a reinscritos e inscritos aceptados del año, respetando grado y cupos.
/// </summary>
[ApiController]
[RequiresModule("enrollments")]
[Route("api/tenant/placements")]
public sealed class PlacementsController(IPlacementService placementService) : ControllerBase
{
    [HttpGet]
    [Authorize(Policy = PermissionCatalog.InstitutionEnrollmentsRead)]
    public async Task<ActionResult<PlacementOverviewDto>> GetOverview([FromQuery] Guid academicYearId, CancellationToken cancellationToken)
    {
        var result = await placementService.GetOverviewAsync(academicYearId, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpPost]
    [Authorize(Policy = PermissionCatalog.InstitutionEnrollmentsManage)]
    public async Task<ActionResult<PlaceStudentsResultDto>> Place(
        [FromBody] PlaceStudentsRequest request,
        [FromServices] IValidator<PlaceStudentsRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var items = request.Items.Select(x => new PlacementItemCommand(x.StudentId, x.SectionId)).ToList();
        var result = await placementService.PlaceAsync(HttpContext.GetAuthenticatedUserId(), request.AcademicYearId, items, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }
}
