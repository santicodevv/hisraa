using FluentValidation;
using Hisraa.Api.Common;
using Hisraa.Api.Contracts;
using Hisraa.Api.Security;
using Hisraa.Modules.Modules.Students.Contracts;
using Hisraa.SharedKernel.Authorization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Hisraa.Api.Controllers;

[ApiController]
[RequiresModule("students")]
[Route("api/tenant/students")]
public sealed class StudentsController(
    IStudentDirectoryService studentDirectoryService,
    IAuthorizationService authorizationService) : ControllerBase
{
    /// <summary>
    /// Resumen para las pestañas Estudiantes y Responsables: cada lista se entrega solo si el rol
    /// puede ver su pestaña.
    /// </summary>
    [HttpGet("overview")]
    [Authorize]
    public async Task<ActionResult<StudentDirectoryOverviewDto>> GetOverview(CancellationToken cancellationToken)
    {
        var canSeeStudents = await this.HasPermissionAsync(authorizationService, PermissionCatalog.InstitutionStudentsRead);
        var canSeeGuardians = await this.HasPermissionAsync(authorizationService, PermissionCatalog.InstitutionGuardiansRead);
        if (!canSeeStudents && !canSeeGuardians)
        {
            return Forbid();
        }

        var overview = await studentDirectoryService.GetOverviewAsync(cancellationToken);
        return Ok(overview with
        {
            Students = canSeeStudents ? overview.Students : [],
            Guardians = canSeeGuardians ? overview.Guardians : [],
        });
    }

    [HttpGet]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsRead)]
    public async Task<ActionResult<IReadOnlyList<StudentDto>>> ListStudents(CancellationToken cancellationToken)
    {
        var students = await studentDirectoryService.ListStudentsAsync(cancellationToken);
        return Ok(students);
    }

    [HttpGet("search")]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsRead)]
    public async Task<ActionResult<IReadOnlyList<StudentQuickSearchItemDto>>> SearchStudents(
        [FromQuery] string? q,
        [FromQuery] int limit = 8,
        CancellationToken cancellationToken = default)
    {
        var results = await studentDirectoryService.SearchStudentsAsync(q, limit, cancellationToken);
        return Ok(results);
    }

    [HttpPost]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsManage)]
    public async Task<ActionResult<StudentDto>> CreateStudent(
        [FromBody] CreateStudentRequest request,
        [FromServices] IValidator<CreateStudentRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var actorUserId = HttpContext.GetAuthenticatedUserId();
        var result = await studentDirectoryService.CreateStudentAsync(
            actorUserId,
            new CreateStudentCommand(
                request.StudentCode,
                request.FirstName,
                request.LastName,
                request.BirthDate,
                request.SigerdExternalId,
                request.Sex,
                request.Nationality,
                request.BirthPlace,
                request.NationalIdNumber,
                request.BirthCertificateReference,
                request.Province,
                request.Municipality,
                request.Sector,
                request.StreetAddress),
            cancellationToken);

        return result.IsSuccess
            ? StatusCode(StatusCodes.Status201Created, result.Value)
            : this.ToProblemResult(result.Error);
    }

    [HttpPut("{id:guid}")]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsManage)]
    public async Task<ActionResult<StudentDto>> UpdateStudent(
        Guid id,
        [FromBody] UpdateStudentRequest request,
        [FromServices] IValidator<UpdateStudentRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var actorUserId = HttpContext.GetAuthenticatedUserId();
        var result = await studentDirectoryService.UpdateStudentAsync(
            actorUserId,
            id,
            new UpdateStudentCommand(
                request.FirstName,
                request.LastName,
                request.BirthDate,
                request.SigerdExternalId,
                request.Sex,
                request.Nationality,
                request.BirthPlace,
                request.NationalIdNumber,
                request.BirthCertificateReference,
                request.Province,
                request.Municipality,
                request.Sector,
                request.StreetAddress),
            cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpGet("{id:guid}/health-profile")]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsRead)]
    public async Task<ActionResult<StudentHealthProfileDto>> GetHealthProfile(
        Guid id,
        CancellationToken cancellationToken)
    {
        var result = await studentDirectoryService.GetHealthProfileAsync(id, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpPut("{id:guid}/health-profile")]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsManage)]
    public async Task<ActionResult<StudentHealthProfileDto>> UpsertHealthProfile(
        Guid id,
        [FromBody] UpsertStudentHealthProfileRequest request,
        [FromServices] IValidator<UpsertStudentHealthProfileRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var actorUserId = HttpContext.GetAuthenticatedUserId();
        var result = await studentDirectoryService.UpsertHealthProfileAsync(
            actorUserId,
            id,
            new UpsertStudentHealthProfileCommand(
                request.BloodType,
                request.InsuranceProvider,
                request.InsurancePolicyNumber,
                request.Allergies,
                request.MedicalConditions,
                request.SpecialEducationalNeeds,
                request.EmergencyContactName,
                request.EmergencyContactRelationship,
                request.EmergencyContactPhone),
            cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpPost("{id:guid}/deactivate")]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsManage)]
    public async Task<IActionResult> DeactivateStudent(Guid id, CancellationToken cancellationToken)
    {
        var actorUserId = HttpContext.GetAuthenticatedUserId();
        var result = await studentDirectoryService.DeactivateStudentAsync(actorUserId, id, cancellationToken);
        return result.IsSuccess ? NoContent() : this.ToProblemResult(result.Error);
    }

    [HttpPost("{id:guid}/activate")]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsManage)]
    public async Task<IActionResult> ActivateStudent(Guid id, CancellationToken cancellationToken)
    {
        var actorUserId = HttpContext.GetAuthenticatedUserId();
        var result = await studentDirectoryService.ActivateStudentAsync(actorUserId, id, cancellationToken);
        return result.IsSuccess ? NoContent() : this.ToProblemResult(result.Error);
    }

    [HttpGet("guardians")]
    [Authorize(Policy = PermissionCatalog.InstitutionGuardiansRead)]
    public async Task<ActionResult<IReadOnlyList<GuardianDto>>> ListGuardians(CancellationToken cancellationToken)
    {
        var guardians = await studentDirectoryService.ListGuardiansAsync(cancellationToken);
        return Ok(guardians);
    }

    [HttpPost("guardians")]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsManage)]
    public async Task<ActionResult<GuardianDto>> CreateGuardian(
        [FromBody] CreateGuardianRequest request,
        [FromServices] IValidator<CreateGuardianRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var actorUserId = HttpContext.GetAuthenticatedUserId();
        var result = await studentDirectoryService.CreateGuardianAsync(
            actorUserId,
            new CreateGuardianCommand(
                request.FullName,
                request.Email,
                request.PhoneNumber,
                request.NationalIdNumber,
                request.SecondaryPhoneNumber,
                request.Occupation,
                request.Workplace),
            cancellationToken);

        return result.IsSuccess
            ? StatusCode(StatusCodes.Status201Created, result.Value)
            : this.ToProblemResult(result.Error);
    }

    [HttpPut("guardians/{id:guid}")]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsManage)]
    public async Task<ActionResult<GuardianDto>> UpdateGuardian(
        Guid id,
        [FromBody] UpdateGuardianRequest request,
        [FromServices] IValidator<UpdateGuardianRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var actorUserId = HttpContext.GetAuthenticatedUserId();
        var result = await studentDirectoryService.UpdateGuardianAsync(
            actorUserId,
            id,
            new UpdateGuardianCommand(
                request.FullName,
                request.Email,
                request.PhoneNumber,
                request.NationalIdNumber,
                request.SecondaryPhoneNumber,
                request.Occupation,
                request.Workplace),
            cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpDelete("{studentId:guid}/guardians/{guardianId:guid}")]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsManage)]
    public async Task<IActionResult> UnlinkGuardian(
        Guid studentId,
        Guid guardianId,
        CancellationToken cancellationToken)
    {
        var actorUserId = HttpContext.GetAuthenticatedUserId();
        var result = await studentDirectoryService.UnlinkGuardianAsync(
            actorUserId, studentId, guardianId, cancellationToken);
        return result.IsSuccess ? NoContent() : this.ToProblemResult(result.Error);
    }

    [HttpPost("{studentId:guid}/guardians")]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsManage)]
    public async Task<ActionResult<StudentGuardianSummaryDto>> LinkGuardian(
        Guid studentId,
        [FromBody] LinkStudentGuardianRequest request,
        [FromServices] IValidator<LinkStudentGuardianRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var actorUserId = HttpContext.GetAuthenticatedUserId();
        var result = await studentDirectoryService.LinkGuardianAsync(
            actorUserId,
            new LinkStudentGuardianCommand(
                studentId,
                request.GuardianId,
                request.RelationshipType,
                request.HasAcademicAccess,
                request.HasFinancialResponsibility,
                request.HasPickupAuthorization),
            cancellationToken);

        return result.IsSuccess
            ? StatusCode(StatusCodes.Status201Created, result.Value)
            : this.ToProblemResult(result.Error);
    }

    [HttpPost("import-csv")]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsManage)]
    public async Task<ActionResult<BulkStudentImportResultDto>> ImportStudentsCsv(
        [FromBody] BulkStudentImportRequest request,
        [FromServices] IValidator<BulkStudentImportRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var actorUserId = HttpContext.GetAuthenticatedUserId();
        var result = await studentDirectoryService.ImportStudentsAsync(
            actorUserId,
            new BulkStudentImportCommand(request.DryRun, request.SectionId, request.Rows),
            cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }
}
