using FluentValidation;
using Hisraa.Api.Common;
using Hisraa.Api.Contracts;
using Hisraa.Api.Security;
using Hisraa.Modules.Modules.Files.Contracts;
using Hisraa.Modules.Modules.Students.Contracts;
using Hisraa.SharedKernel.Authorization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Hisraa.Api.Controllers;

/// <summary>
/// Gestión de requisitos documentales de inscripción (MINERD/RD) y entregas verificables del expediente estudiantil.
/// </summary>
[ApiController]
[RequiresModule("students")]
[Route("api/tenant/students")]
public sealed class StudentDocumentsController(
    IStudentDocumentService documentService) : ControllerBase
{
    [HttpGet("document-requirements")]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsRead)]
    public async Task<ActionResult<IReadOnlyList<DocumentRequirementDto>>> ListRequirements(
        CancellationToken cancellationToken)
    {
        var items = await documentService.ListRequirementsAsync(cancellationToken);
        return Ok(items);
    }

    [HttpPost("document-requirements")]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsManage)]
    public async Task<ActionResult<DocumentRequirementDto>> CreateRequirement(
        [FromBody] UpsertDocumentRequirementRequest request,
        [FromServices] IValidator<UpsertDocumentRequirementRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var actorUserId = HttpContext.GetAuthenticatedUserId();
        var result = await documentService.CreateRequirementAsync(
            actorUserId,
            new UpsertDocumentRequirementCommand(
                request.DocumentTypeCode,
                request.DisplayName,
                request.Description,
                request.Scope,
                request.AppliesToStage,
                request.AppliesToAdmissionType,
                request.IsMandatory,
                request.IsActive),
            cancellationToken);

        return result.IsSuccess
            ? StatusCode(StatusCodes.Status201Created, result.Value)
            : this.ToProblemResult(result.Error);
    }

    [HttpPut("document-requirements/{requirementId:guid}")]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsManage)]
    public async Task<ActionResult<DocumentRequirementDto>> UpdateRequirement(
        Guid requirementId,
        [FromBody] UpsertDocumentRequirementRequest request,
        [FromServices] IValidator<UpsertDocumentRequirementRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var actorUserId = HttpContext.GetAuthenticatedUserId();
        var result = await documentService.UpdateRequirementAsync(
            actorUserId,
            requirementId,
            new UpsertDocumentRequirementCommand(
                request.DocumentTypeCode,
                request.DisplayName,
                request.Description,
                request.Scope,
                request.AppliesToStage,
                request.AppliesToAdmissionType,
                request.IsMandatory,
                request.IsActive),
            cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpGet("{studentId:guid}/documents")]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsRead)]
    public async Task<ActionResult<StudentDocumentChecklistDto>> GetChecklist(
        Guid studentId,
        [FromQuery] Guid? enrollmentId,
        CancellationToken cancellationToken)
    {
        var result = await documentService.GetStudentChecklistAsync(studentId, enrollmentId, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpPut("{studentId:guid}/documents/{requirementId:guid}")]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsManage)]
    [RequestSizeLimit(FileStorageOptions.GuardianIdentityMaxFileSizeBytes + 1024 * 1024)]
    [RequestFormLimits(MultipartBodyLengthLimit = FileStorageOptions.GuardianIdentityMaxFileSizeBytes + 1024 * 1024)]
    public async Task<ActionResult<StudentDocumentChecklistItemDto>> UploadDocument(
        Guid studentId,
        Guid requirementId,
        IFormFile? file,
        [FromForm] Guid? enrollmentId,
        [FromForm] DateOnly? expiresAtDate,
        CancellationToken cancellationToken)
    {
        if (file is null || file.Length == 0)
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Archivo requerido",
                Detail = "Debe adjuntar un archivo PDF, JPG o PNG válido.",
                Instance = HttpContext.Request.Path
            });
        }

        var actorUserId = HttpContext.GetAuthenticatedUserId();
        await using var stream = file.OpenReadStream();
        var result = await documentService.UploadDocumentAsync(
            actorUserId,
            new UploadStudentDocumentCommand(
                studentId,
                requirementId,
                enrollmentId,
                file.FileName,
                file.ContentType ?? "application/octet-stream",
                stream,
                file.Length,
                expiresAtDate),
            cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpPost("{studentId:guid}/documents/{requirementId:guid}/review")]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsManage)]
    public async Task<ActionResult<StudentDocumentChecklistItemDto>> ReviewDocument(
        Guid studentId,
        Guid requirementId,
        [FromBody] ReviewStudentDocumentRequest request,
        [FromServices] IValidator<ReviewStudentDocumentRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var actorUserId = HttpContext.GetAuthenticatedUserId();
        var result = await documentService.ReviewDocumentAsync(
            actorUserId,
            new ReviewStudentDocumentCommand(
                studentId,
                requirementId,
                request.EnrollmentId,
                request.Decision,
                request.Notes,
                request.ExpectedRevision),
            cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpGet("{studentId:guid}/documents/submissions/{submissionId:guid}/file")]
    [Authorize(Policy = PermissionCatalog.InstitutionStudentsRead)]
    public async Task<IActionResult> DownloadFile(
        Guid studentId,
        Guid submissionId,
        CancellationToken cancellationToken)
    {
        var result = await documentService.DownloadDocumentFileAsync(studentId, submissionId, cancellationToken);
        if (result.IsFailure)
        {
            return this.ToProblemResult(result.Error);
        }

        Response.Headers.CacheControl = "no-store";
        Response.Headers.XContentTypeOptions = "nosniff";
        Response.Headers.ContentSecurityPolicy = "sandbox";

        return File(result.Value.Content, result.Value.ContentType, result.Value.OriginalFileName);
    }
}
