using FluentValidation;
using Hisraa.Api.Common;
using Hisraa.Api.Contracts;
using Hisraa.Api.Security;
using Hisraa.Modules.Modules.TechnicalTracks.Contracts;
using Hisraa.SharedKernel.Authorization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Hisraa.Api.Controllers;

/// <summary>Catálogo de técnicas del politécnico: cupo y plan de módulos técnicos por grado.</summary>
[ApiController]
[RequiresModule("technical")]
[Route("api/tenant/technical-tracks")]
public sealed class TechnicalTracksController(ITechnicalTrackService technicalTrackService) : ControllerBase
{
    [HttpGet]
    [Authorize(Policy = PermissionCatalog.InstitutionAcademicGradesRead)]
    public async Task<ActionResult<TechnicalTrackPageDto>> List(
        [FromQuery] string? search,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        CancellationToken cancellationToken = default)
    {
        var result = await technicalTrackService.ListAsync(new TechnicalTrackQuery(search, page, pageSize), cancellationToken);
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
}
