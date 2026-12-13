using Hisraa.Modules.Common.Persistence;
using Hisraa.Modules.Modules.Audit.Domain;
using Hisraa.Modules.Modules.Files.Contracts;
using Hisraa.Modules.Modules.Tenants.Contracts;
using Hisraa.Modules.Modules.Tenants.Domain;
using Hisraa.SharedKernel.Results;
using Hisraa.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;

namespace Hisraa.Modules.Modules.Tenants.Application;

internal sealed class InstitutionProfileService(
    ApplicationDbContext db,
    ITenantContextAccessor tenantContextAccessor,
    IStoredFileService storedFileService) : IInstitutionProfileService
{
    public async Task<Result<InstitutionProfileDto>> GetAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var institution = await db.Institutions.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, cancellationToken);
        return institution is null
            ? Result.Failure<InstitutionProfileDto>(Error.NotFound("Institution.NotFound", "El colegio no existe."))
            : Result.Success(Map(institution));
    }

    public async Task<Result<InstitutionProfileDto>> UpdateAsync(Guid id, Guid actorUserId,
        UpdateInstitutionProfileCommand command, CancellationToken cancellationToken = default)
    {
        var institution = await db.Institutions.FirstOrDefaultAsync(x => x.Id == id, cancellationToken);
        if (institution is null)
            return Result.Failure<InstitutionProfileDto>(Error.NotFound("Institution.NotFound", "El colegio no existe."));
        if (institution.Version != command.Version)
            return Result.Failure<InstitutionProfileDto>(Error.Conflict("Institution.Modified", "La ficha cambió. Actualícela antes de guardar."));
        var result = institution.UpdateProfile(command.Name, command.ContactName, command.ContactEmail,
            command.Phone, command.Address, command.CenterCode, command.LogoUrl, command.TimeZoneId,
            command.OnboardingOwner, command.WelcomeMeetingCompleted, command.OnboardingNotes);
        if (result.IsFailure) return Result.Failure<InstitutionProfileDto>(result.Error);
        db.AuditLogs.Add(AuditLogEntry.Create(id, actorUserId, "PlatformAdmin", null,
            "platform.institution.profile_updated", "Institution", id.ToString(), "Ficha y seguimiento inicial del colegio actualizados."));
        try { await db.SaveChangesAsync(cancellationToken); }
        catch (DbUpdateConcurrencyException)
        {
            return Result.Failure<InstitutionProfileDto>(Error.Conflict("Institution.Modified", "La ficha cambió. Actualícela antes de guardar."));
        }
        return Result.Success(Map(institution));
    }

    public async Task<Result<TenantSettingsProfileDto>> GetCurrentTenantSettingsAsync(CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.ExecutionMode != DatabaseExecutionMode.Tenant || scope.TenantId is not Guid tenantId)
        {
            return Result.Failure<TenantSettingsProfileDto>(Error.Forbidden("Tenant.NotResolved", "No hay un contexto institucional activo."));
        }

        var institution = await db.Institutions
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.Id == tenantId, cancellationToken);

        return institution is null
            ? Result.Failure<TenantSettingsProfileDto>(Error.NotFound("Institution.NotFound", "El colegio no existe."))
            : Result.Success(MapTenantSettings(institution));
    }

    public async Task<Result<TenantSettingsProfileDto>> UpdateCurrentTenantSettingsAsync(
        Guid actorUserId,
        UpdateTenantSettingsProfileCommand command,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.ExecutionMode != DatabaseExecutionMode.Tenant || scope.TenantId is not Guid tenantId)
        {
            return Result.Failure<TenantSettingsProfileDto>(Error.Forbidden("Tenant.NotResolved", "No hay un contexto institucional activo."));
        }

        var institution = await db.Institutions
            .FirstOrDefaultAsync(x => x.Id == tenantId, cancellationToken);

        if (institution is null)
        {
            return Result.Failure<TenantSettingsProfileDto>(Error.NotFound("Institution.NotFound", "El colegio no existe."));
        }

        if (institution.Version != command.Version)
        {
            return Result.Failure<TenantSettingsProfileDto>(Error.Conflict(
                "Institution.Modified",
                "Los datos del colegio cambiaron. Actualice la página antes de guardar."));
        }

        var result = institution.UpdateTenantSettings(
            command.Name,
            command.ContactEmail,
            command.Phone,
            command.Address);

        if (result.IsFailure)
        {
            return Result.Failure<TenantSettingsProfileDto>(result.Error);
        }

        db.AuditLogs.Add(AuditLogEntry.Create(
            tenantId: tenantId,
            actorUserId: actorUserId,
            actorAccessType: scope.AccessType.ToString(),
            supportAccessGrantId: scope.SupportAccessGrantId,
            action: "institution.profile.updated",
            resourceType: nameof(Institution),
            resourceId: tenantId.ToString(),
            summary: "Datos del colegio actualizados desde el portal institucional."));

        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            return Result.Failure<TenantSettingsProfileDto>(Error.Conflict(
                "Institution.Modified",
                "Los datos del colegio cambiaron. Actualice la página antes de guardar."));
        }

        return Result.Success(MapTenantSettings(institution));
    }

    public async Task<Result<TenantSettingsProfileDto>> UploadCurrentTenantLogoAsync(
        Guid actorUserId,
        string originalFileName,
        Stream content,
        InstitutionLogoVariant variant = InstitutionLogoVariant.Full,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.ExecutionMode != DatabaseExecutionMode.Tenant || scope.TenantId is not Guid tenantId)
        {
            return Result.Failure<TenantSettingsProfileDto>(Error.Forbidden("Tenant.NotResolved", "No hay un contexto institucional activo."));
        }

        var ext = Path.GetExtension(originalFileName).ToLowerInvariant();
        if (ext is not (".png" or ".jpg" or ".jpeg"))
        {
            return Result.Failure<TenantSettingsProfileDto>(Error.Validation("Institution.InvalidLogoFormat", "El logo debe ser una imagen PNG o JPG."));
        }

        // Se lee completo (el controlador limita a 6 MB) para validar medidas antes de guardar.
        using var buffer = new MemoryStream();
        await content.CopyToAsync(buffer, cancellationToken);
        var validation = InstitutionLogoImage.Validate(variant, buffer.GetBuffer().AsSpan(0, (int)buffer.Length));
        if (validation.IsFailure)
        {
            return Result.Failure<TenantSettingsProfileDto>(validation.Error);
        }
        buffer.Position = 0;

        var institution = await db.Institutions.FirstOrDefaultAsync(x => x.Id == tenantId, cancellationToken);
        if (institution is null)
        {
            return Result.Failure<TenantSettingsProfileDto>(Error.NotFound("Institution.NotFound", "El colegio no existe."));
        }

        var uploadResult = await storedFileService.UploadAsync(actorUserId, originalFileName, buffer, cancellationToken);
        if (uploadResult.IsFailure)
        {
            return Result.Failure<TenantSettingsProfileDto>(uploadResult.Error);
        }

        var fileId = uploadResult.Value.Id;
        if (variant == InstitutionLogoVariant.Compact)
            institution.SetCompactLogoFile(fileId, $"/api/bff/tenant/settings/logo/compact?v={fileId:N}");
        else
            institution.SetLogoFile(fileId, $"/api/bff/tenant/settings/logo?v={fileId:N}");

        db.AuditLogs.Add(AuditLogEntry.Create(
            tenantId: tenantId,
            actorUserId: actorUserId,
            actorAccessType: scope.AccessType.ToString(),
            supportAccessGrantId: scope.SupportAccessGrantId,
            action: variant == InstitutionLogoVariant.Compact ? "institution.compact_logo.updated" : "institution.logo.updated",
            resourceType: nameof(Institution),
            resourceId: tenantId.ToString(),
            summary: variant == InstitutionLogoVariant.Compact
                ? "Logo del menú compacto actualizado."
                : "Logo institucional actualizado."));

        await db.SaveChangesAsync(cancellationToken);
        return Result.Success(MapTenantSettings(institution));
    }

    public async Task<Result<InstitutionLogoDownloadDto>> DownloadCurrentTenantLogoAsync(
        InstitutionLogoVariant variant = InstitutionLogoVariant.Full,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.ExecutionMode != DatabaseExecutionMode.Tenant || scope.TenantId is not Guid tenantId)
        {
            return Result.Failure<InstitutionLogoDownloadDto>(Error.Forbidden("Tenant.NotResolved", "No hay un contexto institucional activo."));
        }

        var logos = await db.Institutions
            .AsNoTracking()
            .Where(x => x.Id == tenantId)
            .Select(x => new { x.LogoFileId, x.CompactLogoFileId })
            .FirstOrDefaultAsync(cancellationToken);
        var logoFileId = variant == InstitutionLogoVariant.Compact ? logos?.CompactLogoFileId : logos?.LogoFileId;

        if (logoFileId is null)
        {
            return Result.Failure<InstitutionLogoDownloadDto>(Error.NotFound("Institution.LogoNotFound", "La institución no tiene un logo cargado."));
        }

        var download = await storedFileService.DownloadAsync(logoFileId.Value, cancellationToken);
        if (download.IsFailure)
        {
            return Result.Failure<InstitutionLogoDownloadDto>(download.Error);
        }

        return Result.Success(new InstitutionLogoDownloadDto(
            download.Value.OriginalFileName,
            download.Value.ContentType,
            download.Value.Content));
    }

    public async Task<Result<TenantSettingsProfileDto>> DeleteCurrentTenantLogoAsync(
        Guid actorUserId,
        InstitutionLogoVariant variant = InstitutionLogoVariant.Full,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.ExecutionMode != DatabaseExecutionMode.Tenant || scope.TenantId is not Guid tenantId)
        {
            return Result.Failure<TenantSettingsProfileDto>(Error.Forbidden("Tenant.NotResolved", "No hay un contexto institucional activo."));
        }

        var institution = await db.Institutions.FirstOrDefaultAsync(x => x.Id == tenantId, cancellationToken);
        if (institution is null)
        {
            return Result.Failure<TenantSettingsProfileDto>(Error.NotFound("Institution.NotFound", "El colegio no existe."));
        }

        if (variant == InstitutionLogoVariant.Compact) institution.ClearCompactLogoFile();
        else institution.ClearLogoFile();

        db.AuditLogs.Add(AuditLogEntry.Create(
            tenantId: tenantId,
            actorUserId: actorUserId,
            actorAccessType: scope.AccessType.ToString(),
            supportAccessGrantId: scope.SupportAccessGrantId,
            action: variant == InstitutionLogoVariant.Compact ? "institution.compact_logo.deleted" : "institution.logo.deleted",
            resourceType: nameof(Institution),
            resourceId: tenantId.ToString(),
            summary: variant == InstitutionLogoVariant.Compact
                ? "Logo del menú compacto eliminado."
                : "Logo institucional eliminado."));

        await db.SaveChangesAsync(cancellationToken);
        return Result.Success(MapTenantSettings(institution));
    }

    private static InstitutionProfileDto Map(Institution x) => new(x.Id, x.Slug, x.Name, x.Status.ToString(),
        x.ContactName, x.ContactEmail, x.Phone, x.Address, x.CenterCode, x.LogoUrl, x.TimeZoneId,
        x.OnboardingOwner, x.WelcomeMeetingCompleted, x.OnboardingNotes, x.Version);

    private static TenantSettingsProfileDto MapTenantSettings(Institution x) => new(
        x.Name,
        x.Slug,
        x.ContactEmail,
        x.Phone,
        x.Address,
        x.Version,
        x.LogoUrl,
        x.CompactLogoUrl);
}
