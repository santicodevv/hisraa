using FluentValidation;
using Hisraa.Api.Common;
using Hisraa.Api.Security;
using Hisraa.Modules.Modules.Audit.Contracts;
using Hisraa.Modules.Modules.Authorization.Contracts;
using Hisraa.Modules.Modules.SupportAccess.Contracts;
using Hisraa.Modules.Modules.Tenants.Contracts;
using Hisraa.SharedKernel.Authorization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Hisraa.Api.Controllers;

[ApiController]
[Route("api/tenant")]
public sealed class TenantController(
    ITenantAuthorizationService tenantAuthorizationService,
    IInstitutionProfileService institutionProfileService,
    ISupportAccessService supportAccessService,
    IAuditQueryService auditQueryService) : ControllerBase
{
    [HttpGet("context")]
    [Authorize(Policy = PermissionCatalog.InstitutionContextRead)]
    public ActionResult<TenantAccessContextDto> GetContext()
    {
        var institution = HttpContext.Items[TenantAndIdentityResolutionMiddleware.TenantInstitutionDtoItemKey] as InstitutionDto;
        var resolvedAccess = HttpContext.Items[TenantAndIdentityResolutionMiddleware.TenantAccessHttpContextItemKey] as ResolvedTenantAccess;

        if (institution is null || resolvedAccess is null || !resolvedAccess.HasAccess)
        {
            return Forbid();
        }

        return Ok(new TenantAccessContextDto(
            institution,
            resolvedAccess.AccessType,
            resolvedAccess.MembershipId,
            resolvedAccess.Roles,
            resolvedAccess.EffectivePermissions.OrderBy(p => p, StringComparer.Ordinal).ToList(),
            resolvedAccess.SupportAccessExpiresAtUtc));
    }

    [HttpGet("members")]
    [Authorize(Policy = PermissionCatalog.InstitutionMembersRead)]
    public async Task<ActionResult<IReadOnlyList<MemberDto>>> ListMembers(CancellationToken cancellationToken)
    {
        var members = await tenantAuthorizationService.ListMembersAsync(cancellationToken);
        return Ok(members);
    }

    [HttpPut("members/{membershipId:guid}/roles")]
    [Authorize(Policy = PermissionCatalog.InstitutionMembersManage)]
    public async Task<IActionResult> UpdateMemberRoles(
        Guid membershipId,
        [FromBody] UpdateMemberRolesRequest request,
        IValidator<UpdateMemberRolesRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var actorUserId = HttpContext.GetAuthenticatedUserId();
        var result = await tenantAuthorizationService.UpdateMemberRolesAsync(
            membershipId,
            request.RoleIds,
            actorUserId,
            cancellationToken);
        return result.IsSuccess ? NoContent() : this.ToProblemResult(result.Error);
    }

    [HttpPost("members/{membershipId:guid}/revoke")]
    [Authorize(Policy = PermissionCatalog.InstitutionMembersManage)]
    public async Task<IActionResult> RevokeMember(Guid membershipId, CancellationToken cancellationToken)
    {
        var actorUserId = HttpContext.GetAuthenticatedUserId();
        var result = await tenantAuthorizationService.RevokeMemberAsync(membershipId, actorUserId, cancellationToken);
        return result.IsSuccess ? NoContent() : this.ToProblemResult(result.Error);
    }

    [HttpGet("roles")]
    [Authorize(Policy = PermissionCatalog.InstitutionRolesRead)]
    public async Task<ActionResult<IReadOnlyList<RoleDto>>> ListRoles(CancellationToken cancellationToken)
    {
        var roles = await tenantAuthorizationService.ListRolesAsync(cancellationToken);
        return Ok(roles);
    }

    [HttpGet("roles/permissions")]
    [Authorize(Policy = PermissionCatalog.InstitutionRolesManage)]
    public IActionResult ListInstitutionPermissions() =>
        Ok(PermissionCatalog.All.Where(permission => permission.Scope == PermissionScope.Institution)
            .Select(permission => new { permission.Code, permission.Name, permission.Description, permission.Module }));

    [HttpPost("roles")]
    [Authorize(Policy = PermissionCatalog.InstitutionRolesManage)]
    public async Task<ActionResult<RoleDto>> CreateRole(
        [FromBody] CreateRoleRequest request,
        IValidator<CreateRoleRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var result = await tenantAuthorizationService.CreateRoleAsync(
            request,
            HttpContext.GetAuthenticatedUserId(),
            cancellationToken);
        return result.IsSuccess
            ? StatusCode(StatusCodes.Status201Created, result.Value)
            : this.ToProblemResult(result.Error);
    }

    [HttpPut("roles/{roleId:guid}")]
    [Authorize(Policy = PermissionCatalog.InstitutionRolesManage)]
    public async Task<IActionResult> UpdateRole(
        Guid roleId,
        [FromBody] UpdateRoleRequest request,
        IValidator<UpdateRoleRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var result = await tenantAuthorizationService.UpdateRoleAsync(
            roleId,
            request,
            HttpContext.GetAuthenticatedUserId(),
            cancellationToken);
        return result.IsSuccess ? NoContent() : this.ToProblemResult(result.Error);
    }

    [HttpDelete("roles/{roleId:guid}")]
    [Authorize(Policy = PermissionCatalog.InstitutionRolesManage)]
    public async Task<IActionResult> DeleteRole(
        Guid roleId,
        CancellationToken cancellationToken)
    {
        var result = await tenantAuthorizationService.DeleteRoleAsync(
            roleId,
            HttpContext.GetAuthenticatedUserId(),
            cancellationToken);
        return result.IsSuccess ? NoContent() : this.ToProblemResult(result.Error);
    }

    [HttpPut("roles/{roleId:guid}/permissions")]
    [Authorize(Policy = PermissionCatalog.InstitutionRolesManage)]
    public async Task<IActionResult> UpdateRolePermissions(
        Guid roleId, UpdateRolePermissionsRequest request, CancellationToken cancellationToken)
    {
        var result = await tenantAuthorizationService.UpdateRolePermissionsAsync(
            roleId, request.Permissions, HttpContext.GetAuthenticatedUserId(), cancellationToken);
        return result.IsSuccess ? NoContent() : this.ToProblemResult(result.Error);
    }

    [HttpGet("settings/profile")]
    [Authorize(Policy = PermissionCatalog.InstitutionContextRead)]
    public async Task<ActionResult<TenantSettingsProfileDto>> GetSettingsProfile(CancellationToken cancellationToken)
    {
        var result = await institutionProfileService.GetCurrentTenantSettingsAsync(cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpPut("settings/profile")]
    [Authorize(Policy = PermissionCatalog.InstitutionSettingsManage)]
    public async Task<ActionResult<TenantSettingsProfileDto>> UpdateSettingsProfile(
        [FromBody] UpdateTenantSettingsProfileCommand command,
        IValidator<UpdateTenantSettingsProfileCommand> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(command, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var result = await institutionProfileService.UpdateCurrentTenantSettingsAsync(
            HttpContext.GetAuthenticatedUserId(),
            command,
            cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpGet("settings/logo")]
    [Authorize(Policy = PermissionCatalog.InstitutionContextRead)]
    public Task<IActionResult> GetInstitutionLogo(CancellationToken cancellationToken)
        => DownloadLogoAsync(InstitutionLogoVariant.Full, cancellationToken);

    /// <summary>Logo cuadrado del menú compacto del portal escolar.</summary>
    [HttpGet("settings/logo/compact")]
    [Authorize(Policy = PermissionCatalog.InstitutionContextRead)]
    public Task<IActionResult> GetInstitutionCompactLogo(CancellationToken cancellationToken)
        => DownloadLogoAsync(InstitutionLogoVariant.Compact, cancellationToken);

    [HttpPost("settings/logo")]
    [Authorize(Policy = PermissionCatalog.InstitutionSettingsManage)]
    [RequestSizeLimit(6 * 1024 * 1024)]
    [RequestFormLimits(MultipartBodyLengthLimit = 6 * 1024 * 1024)]
    public Task<ActionResult<TenantSettingsProfileDto>> UploadInstitutionLogo(
        IFormFile? file,
        CancellationToken cancellationToken)
        => UploadLogoAsync(file, InstitutionLogoVariant.Full, cancellationToken);

    [HttpPost("settings/logo/compact")]
    [Authorize(Policy = PermissionCatalog.InstitutionSettingsManage)]
    [RequestSizeLimit(6 * 1024 * 1024)]
    [RequestFormLimits(MultipartBodyLengthLimit = 6 * 1024 * 1024)]
    public Task<ActionResult<TenantSettingsProfileDto>> UploadInstitutionCompactLogo(
        IFormFile? file,
        CancellationToken cancellationToken)
        => UploadLogoAsync(file, InstitutionLogoVariant.Compact, cancellationToken);

    [HttpDelete("settings/logo")]
    [Authorize(Policy = PermissionCatalog.InstitutionSettingsManage)]
    public Task<ActionResult<TenantSettingsProfileDto>> DeleteInstitutionLogo(
        CancellationToken cancellationToken)
        => DeleteLogoAsync(InstitutionLogoVariant.Full, cancellationToken);

    [HttpDelete("settings/logo/compact")]
    [Authorize(Policy = PermissionCatalog.InstitutionSettingsManage)]
    public Task<ActionResult<TenantSettingsProfileDto>> DeleteInstitutionCompactLogo(
        CancellationToken cancellationToken)
        => DeleteLogoAsync(InstitutionLogoVariant.Compact, cancellationToken);

    private async Task<IActionResult> DownloadLogoAsync(
        InstitutionLogoVariant variant,
        CancellationToken cancellationToken)
    {
        var result = await institutionProfileService.DownloadCurrentTenantLogoAsync(variant, cancellationToken);
        if (result.IsFailure)
        {
            return this.ToProblemResult(result.Error);
        }

        Response.Headers.CacheControl = "private, max-age=300";
        Response.Headers.XContentTypeOptions = "nosniff";
        return File(result.Value.Content, result.Value.ContentType);
    }

    private async Task<ActionResult<TenantSettingsProfileDto>> UploadLogoAsync(
        IFormFile? file,
        InstitutionLogoVariant variant,
        CancellationToken cancellationToken)
    {
        if (file is null || file.Length == 0)
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Archivo requerido",
                Detail = "Adjunta una imagen PNG o JPG para el logo del colegio.",
                Instance = HttpContext.Request.Path
            });
        }

        await using var stream = file.OpenReadStream();
        var result = await institutionProfileService.UploadCurrentTenantLogoAsync(
            HttpContext.GetAuthenticatedUserId(),
            file.FileName,
            stream,
            variant,
            cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    private async Task<ActionResult<TenantSettingsProfileDto>> DeleteLogoAsync(
        InstitutionLogoVariant variant,
        CancellationToken cancellationToken)
    {
        var result = await institutionProfileService.DeleteCurrentTenantLogoAsync(
            HttpContext.GetAuthenticatedUserId(),
            variant,
            cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpGet("support-access")]
    [Authorize(Policy = PermissionCatalog.InstitutionSupportAccessRead)]
    public async Task<ActionResult<IReadOnlyList<SupportAccessGrantDto>>> ListSupportAccessGrants(
        CancellationToken cancellationToken)
    {
        var grants = await supportAccessService.ListForCurrentTenantAsync(cancellationToken);
        return Ok(grants);
    }

    [HttpPost("support-access/{id:guid}/approve")]
    [Authorize(Policy = PermissionCatalog.InstitutionSupportAccessManage)]
    public async Task<IActionResult> ApproveSupportAccess(Guid id, CancellationToken cancellationToken)
    {
        var actorUserId = HttpContext.GetAuthenticatedUserId();
        var result = await supportAccessService.ApproveAsync(id, actorUserId, cancellationToken);
        return result.IsSuccess ? NoContent() : this.ToProblemResult(result.Error);
    }

    [HttpPost("support-access/{id:guid}/reject")]
    [Authorize(Policy = PermissionCatalog.InstitutionSupportAccessManage)]
    public async Task<IActionResult> RejectSupportAccess(Guid id, CancellationToken cancellationToken)
    {
        var actorUserId = HttpContext.GetAuthenticatedUserId();
        var result = await supportAccessService.RejectAsync(id, actorUserId, cancellationToken);
        return result.IsSuccess ? NoContent() : this.ToProblemResult(result.Error);
    }

    [HttpPost("support-access/{id:guid}/revoke")]
    [Authorize(Policy = PermissionCatalog.InstitutionSupportAccessManage)]
    public async Task<IActionResult> RevokeSupportAccess(Guid id, CancellationToken cancellationToken)
    {
        var actorUserId = HttpContext.GetAuthenticatedUserId();
        var result = await supportAccessService.RevokeAsync(id, actorUserId, cancellationToken);
        return result.IsSuccess ? NoContent() : this.ToProblemResult(result.Error);
    }

    [HttpGet("audit-logs")]
    [Authorize(Policy = PermissionCatalog.InstitutionAuditRead)]
    public async Task<ActionResult<IReadOnlyList<AuditLogEntryDto>>> ListTenantAuditLogs(
        [FromQuery] int limit = 50,
        CancellationToken cancellationToken = default)
    {
        var entries = await auditQueryService.ListForCurrentTenantAsync(limit, cancellationToken);
        return Ok(entries);
    }
}
