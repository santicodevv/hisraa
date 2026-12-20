using FluentValidation;
using Hisraa.Api.Common;
using Hisraa.Api.Contracts;
using Hisraa.Api.Security;
using Hisraa.Modules.Modules.Students.Contracts;
using Hisraa.SharedKernel.Authorization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Hisraa.Api.Controllers;

/// <summary>
/// Inscripción de estudiantes nuevos (RD): solicitudes en revisión, aceptación (crea el expediente) y rechazo con motivo.
/// </summary>
[ApiController]
[RequiresModule("students")]
[Route("api/tenant/admissions")]
public sealed class AdmissionsController(IAdmissionService admissionService) : ControllerBase
{
    [HttpGet]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsRead)]
    public async Task<ActionResult<IReadOnlyList<AdmissionApplicationDto>>> List(
        [FromQuery] string? status,
        CancellationToken cancellationToken) =>
        Ok(await admissionService.ListAsync(status, cancellationToken));

    [HttpPost]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsManage)]
    public async Task<ActionResult<AdmissionApplicationDto>> Create(
        [FromBody] UpsertAdmissionApplicationRequest request,
        [FromServices] IValidator<UpsertAdmissionApplicationRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var result = await admissionService.CreateAsync(HttpContext.GetAuthenticatedUserId(), ToCommand(request), cancellationToken);
        return result.IsSuccess
            ? StatusCode(StatusCodes.Status201Created, result.Value)
            : this.ToProblemResult(result.Error);
    }

    [HttpPut("{applicationId:guid}")]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsManage)]
    public async Task<ActionResult<AdmissionApplicationDto>> Update(
        Guid applicationId,
        [FromBody] UpsertAdmissionApplicationRequest request,
        [FromServices] IValidator<UpsertAdmissionApplicationRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var result = await admissionService.UpdateAsync(HttpContext.GetAuthenticatedUserId(), applicationId, ToCommand(request), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpPost("{applicationId:guid}/accept")]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsManage)]
    public async Task<ActionResult<AdmissionApplicationDto>> Accept(
        Guid applicationId,
        [FromBody] AcceptAdmissionApplicationRequest request,
        [FromServices] IValidator<AcceptAdmissionApplicationRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var result = await admissionService.AcceptAsync(HttpContext.GetAuthenticatedUserId(), applicationId, request.StudentCode, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpPost("{applicationId:guid}/reject")]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsManage)]
    public async Task<ActionResult<AdmissionApplicationDto>> Reject(
        Guid applicationId,
        [FromBody] RejectAdmissionApplicationRequest request,
        [FromServices] IValidator<RejectAdmissionApplicationRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var result = await admissionService.RejectAsync(HttpContext.GetAuthenticatedUserId(), applicationId, request.Reason, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    private static UpsertAdmissionApplicationCommand ToCommand(UpsertAdmissionApplicationRequest r) => new(
        r.AcademicYearId, r.RequestedGradeLevelId, r.FirstName, r.LastName, r.BirthDate, r.Sex, r.Nationality,
        r.BirthPlace, r.NationalIdNumber, r.Province, r.Municipality, r.Sector, r.StreetAddress,
        r.PreviousSchoolName, r.PreviousSchoolCode, r.GuardianFullName, r.GuardianRelationship,
        r.GuardianPhoneNumber, r.GuardianEmail, r.GuardianNationalIdNumber, r.Notes, r.ReceivedRequirementIds);
}
