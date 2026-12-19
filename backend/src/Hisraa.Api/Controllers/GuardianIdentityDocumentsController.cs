using Hisraa.Api.Common;
using Hisraa.Api.Contracts;
using Hisraa.Api.Security;
using Hisraa.Modules.Modules.Files.Contracts;
using Hisraa.Modules.Modules.Students.Contracts;
using Hisraa.SharedKernel.Authorization;
using Hisraa.SharedKernel.Results;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Hisraa.Api.Controllers;

[ApiController]
[RequiresModule("students")]
[Route("api/tenant/students/guardians/{guardianId:guid}/identity-document")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class GuardianIdentityDocumentsController(
    IGuardianIdentityDocumentService documents) : ControllerBase
{
    [HttpGet]
    [Authorize(Policy = PermissionCatalog.InstitutionDocumentsRead)]
    public async Task<ActionResult<GuardianIdentityDocumentDto>> Get(
        Guid guardianId, CancellationToken cancellationToken)
    {
        var result = await documents.GetAsync(guardianId, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpPut]
    [Authorize(Policy = PermissionCatalog.InstitutionDocumentsManage)]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(FileStorageOptions.GuardianIdentityMaxRequestSizeBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = FileStorageOptions.GuardianIdentityMaxRequestSizeBytes)]
    public async Task<ActionResult<GuardianIdentityDocumentDto>> Replace(
        Guid guardianId,
        [FromForm] GuardianIdentityDocumentUploadRequest request,
        CancellationToken cancellationToken)
    {
        await using var pdf = request.Pdf?.OpenReadStream();
        await using var front = request.Front?.OpenReadStream();
        await using var back = request.Back?.OpenReadStream();
        var result = await documents.ReplaceAsync(
            HttpContext.GetAuthenticatedUserId(), guardianId,
            new GuardianIdentityUploadCommand(
                request.ExpectedVersion,
                pdf is null ? null : new GuardianIdentityUploadFile(request.Pdf!.FileName, pdf),
                front is null ? null : new GuardianIdentityUploadFile(request.Front!.FileName, front),
                back is null ? null : new GuardianIdentityUploadFile(request.Back!.FileName, back)),
            cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpPost("verify")]
    [Authorize(Policy = PermissionCatalog.InstitutionDocumentsManage)]
    public async Task<ActionResult<GuardianIdentityDocumentDto>> Verify(
        Guid guardianId,
        [FromBody] VerifyGuardianIdentityDocumentRequest request,
        CancellationToken cancellationToken)
    {
        if (request.ExpectedVersion == Guid.Empty)
            return this.ToProblemResult(Error.Validation(
                "GuardianDocument.VersionRequired", "Debes indicar la versión del documento que revisaste."));
        var result = await documents.VerifyAsync(
            HttpContext.GetAuthenticatedUserId(), guardianId, request.ExpectedVersion, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpGet("files/{fileId:guid}")]
    [Authorize(Policy = PermissionCatalog.InstitutionDocumentsRead)]
    public async Task<IActionResult> Download(
        Guid guardianId, Guid fileId, CancellationToken cancellationToken)
    {
        var result = await documents.DownloadAsync(guardianId, fileId, cancellationToken);
        if (result.IsFailure) return this.ToProblemResult(result.Error);
        Response.Headers.XContentTypeOptions = "nosniff";
        Response.Headers.ContentSecurityPolicy = "sandbox; default-src 'none'";
        return File(result.Value.Content, result.Value.ContentType);
    }
}

