using Knorooms.Modules.Common.Persistence;
using Knorooms.Modules.Modules.Audit.Domain;
using Knorooms.Modules.Modules.Files.Contracts;
using Knorooms.Modules.Modules.Entitlements.Contracts;
using Knorooms.Modules.Modules.Students.Contracts;
using Knorooms.Modules.Modules.Students.Domain;
using Knorooms.SharedKernel.Results;
using Knorooms.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Npgsql;

namespace Knorooms.Modules.Modules.Students.Application;

internal sealed class GuardianIdentityDocumentService(
    ApplicationDbContext dbContext,
    ITenantContextAccessor tenantContextAccessor,
    IStoredFileService files,
    IEntitlementService entitlements,
    ILogger<GuardianIdentityDocumentService> logger) : IGuardianIdentityDocumentService
{
    public async Task<Result<GuardianIdentityDocumentDto>> GetAsync(Guid guardianId, CancellationToken cancellationToken = default)
    {
        var context = ValidateContext();
        if (context.IsFailure) return Result.Failure<GuardianIdentityDocumentDto>(context.Error);
        if (!await GuardianExistsAsync(guardianId, cancellationToken))
            return Result.Failure<GuardianIdentityDocumentDto>(GuardianNotFound());
        var document = await FindAsync(guardianId, cancellationToken);
        return Result.Success(await ToDtoAsync(guardianId, document, cancellationToken));
    }

    public async Task<Result<GuardianIdentityDocumentDto>> ReplaceAsync(Guid actorUserId, Guid guardianId, GuardianIdentityUploadCommand command, CancellationToken cancellationToken = default)
    {
        var context = ValidateContext(actorUserId);
        if (context.IsFailure) return Result.Failure<GuardianIdentityDocumentDto>(context.Error);
        var writeAccess = await entitlements.EnsureCanWriteAsync("students", cancellationToken);
        if (writeAccess.IsFailure) return Result.Failure<GuardianIdentityDocumentDto>(writeAccess.Error);
        if (!await GuardianExistsAsync(guardianId, cancellationToken))
            return Result.Failure<GuardianIdentityDocumentDto>(GuardianNotFound());
        var isPdf = command.Pdf is not null && command.Front is null && command.Back is null;
        var isImages = command.Pdf is null && command.Front is not null && command.Back is not null;
        if (!isPdf && !isImages)
            return Result.Failure<GuardianIdentityDocumentDto>(Error.Validation("GuardianDocument.InvalidFiles", "Adjunta un PDF con ambas caras o las dos imágenes de frente y reverso."));
        var document = await FindAsync(guardianId, cancellationToken);
        if (document?.Revision != command.ExpectedVersion)
            return Result.Failure<GuardianIdentityDocumentDto>(VersionConflict());

        var previousIds = GetFileIds(document);
        var staged = new List<StoredFileDto>();
        var committed = false;
        try
        {
            foreach (var upload in isPdf ? new[] { command.Pdf! } : new[] { command.Front!, command.Back! })
            {
                var uploaded = await files.StageGuardianIdentityAsync(actorUserId, upload.OriginalFileName, upload.Content, isPdf, cancellationToken);
                if (uploaded.IsFailure) return Result.Failure<GuardianIdentityDocumentDto>(uploaded.Error);
                staged.Add(uploaded.Value);
            }

            var pdfId = isPdf ? staged[0].Id : (Guid?)null;
            var frontId = isImages ? staged[0].Id : (Guid?)null;
            var backId = isImages ? staged[1].Id : (Guid?)null;
            if (document is null)
            {
                var created = GuardianIdentityDocument.Create(tenantContextAccessor.Current.TenantId!.Value, guardianId, pdfId, frontId, backId);
                if (created.IsFailure) return Result.Failure<GuardianIdentityDocumentDto>(created.Error);
                document = created.Value;
                dbContext.GuardianIdentityDocuments.Add(document);
            }
            else
            {
                var replaced = document.Replace(pdfId, frontId, backId);
                if (replaced.IsFailure) return Result.Failure<GuardianIdentityDocumentDto>(replaced.Error);
            }
            foreach (var fileId in previousIds)
            {
                var retired = await files.RetireGuardianIdentityAsync(fileId, cancellationToken);
                if (retired.IsFailure) return Result.Failure<GuardianIdentityDocumentDto>(retired.Error);
            }
            AddAudit(actorUserId, document, "guardian.identity_document_replaced", "Documento de identidad del responsable cargado para revisión.");
            try
            {
                await dbContext.SaveChangesAsync(cancellationToken);
            }
            catch (DbUpdateConcurrencyException)
            {
                return Result.Failure<GuardianIdentityDocumentDto>(VersionConflict());
            }
            catch (DbUpdateException exception) when (exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
            {
                return Result.Failure<GuardianIdentityDocumentDto>(VersionConflict());
            }
            committed = true;
            foreach (var fileId in previousIds)
            {
                try { await files.PurgeRetiredGuardianIdentityAsync(fileId, CancellationToken.None); }
                catch (Exception) { logger.LogWarning("No se pudo purgar el archivo de identidad retirado {FileId}.", fileId); }
            }
            return Result.Success(ToDto(guardianId, document, staged));
        }
        finally
        {
            if (!committed && staged.Count > 0)
            {
                try { await files.DiscardStagedGuardianIdentityAsync(staged.Select(file => file.Id).ToArray(), CancellationToken.None); }
                catch (Exception) { logger.LogWarning("No se pudo completar la limpieza de archivos de identidad preparados."); }
            }
        }
    }

    public async Task<Result<GuardianIdentityDocumentDto>> VerifyAsync(Guid actorUserId, Guid guardianId, Guid expectedVersion, CancellationToken cancellationToken = default)
    {
        var context = ValidateContext(actorUserId);
        if (context.IsFailure) return Result.Failure<GuardianIdentityDocumentDto>(context.Error);
        var writeAccess = await entitlements.EnsureCanWriteAsync("students", cancellationToken);
        if (writeAccess.IsFailure) return Result.Failure<GuardianIdentityDocumentDto>(writeAccess.Error);
        if (!await GuardianExistsAsync(guardianId, cancellationToken))
            return Result.Failure<GuardianIdentityDocumentDto>(GuardianNotFound());
        var document = await FindAsync(guardianId, cancellationToken);
        if (document is null)
            return Result.Failure<GuardianIdentityDocumentDto>(Error.NotFound("GuardianDocument.NotFound", "El responsable todavía no tiene un documento de identidad."));
        if (document.Revision != expectedVersion)
            return Result.Failure<GuardianIdentityDocumentDto>(VersionConflict());
        var verified = document.Verify(actorUserId);
        if (verified.IsFailure) return Result.Failure<GuardianIdentityDocumentDto>(verified.Error);
        AddAudit(actorUserId, document, "guardian.identity_document_verified", "Documento de identidad del responsable revisado y verificado.");
        try { await dbContext.SaveChangesAsync(cancellationToken); }
        catch (DbUpdateConcurrencyException) { return Result.Failure<GuardianIdentityDocumentDto>(VersionConflict()); }
        return Result.Success(await ToDtoAsync(guardianId, document, cancellationToken));
    }

    public async Task<Result<StoredFileDownload>> DownloadAsync(Guid guardianId, Guid fileId, CancellationToken cancellationToken = default)
    {
        var context = ValidateContext();
        if (context.IsFailure) return Result.Failure<StoredFileDownload>(context.Error);
        var document = await FindAsync(guardianId, cancellationToken);
        if (document is null || !GetFileIds(document).Contains(fileId))
            return Result.Failure<StoredFileDownload>(Error.NotFound("GuardianDocument.FileNotFound", "El archivo de identidad solicitado no existe."));
        return await files.DownloadGuardianIdentityAsync(fileId, cancellationToken);
    }

    private Result ValidateContext(Guid? actorUserId = null)
    {
        var scope = tenantContextAccessor.Current;
        return scope.ExecutionMode == DatabaseExecutionMode.Tenant && scope.TenantId is not null && scope.TenantId != Guid.Empty &&
               (actorUserId is null || (actorUserId != Guid.Empty && scope.UserId == actorUserId))
            ? Result.Success()
            : Result.Failure(Error.Forbidden("Tenant.ContextRequired", "Esta operación requiere un usuario autorizado y un colegio activo."));
    }

    private Task<bool> GuardianExistsAsync(Guid guardianId, CancellationToken cancellationToken) =>
        dbContext.Guardians.AnyAsync(guardian => guardian.TenantId == tenantContextAccessor.Current.TenantId && guardian.Id == guardianId, cancellationToken);

    private Task<GuardianIdentityDocument?> FindAsync(Guid guardianId, CancellationToken cancellationToken) =>
        dbContext.GuardianIdentityDocuments.SingleOrDefaultAsync(document => document.TenantId == tenantContextAccessor.Current.TenantId && document.GuardianId == guardianId, cancellationToken);

    private async Task<GuardianIdentityDocumentDto> ToDtoAsync(Guid guardianId, GuardianIdentityDocument? document, CancellationToken cancellationToken) =>
        ToDto(guardianId, document, await files.GetGuardianIdentityMetadataAsync(GetFileIds(document), cancellationToken));

    private static GuardianIdentityDocumentDto ToDto(Guid guardianId, GuardianIdentityDocument? document, IReadOnlyList<StoredFileDto> storedFiles)
    {
        var entries = storedFiles.Select(file => new GuardianIdentityFileDto(
            file.Id == document?.PdfFileId ? "Pdf" : file.Id == document?.FrontFileId ? "Front" : "Back",
            file.Id, file.OriginalFileName, file.ContentType, file.SizeBytes, file.CreatedAtUtc)).ToArray();
        return new GuardianIdentityDocumentDto(guardianId, document is null ? "PendingDocument" : document.VerifiedAtUtc is null ? "PendingReview" : "Verified",
            document?.Revision, entries, document?.VerifiedByUserId, document?.VerifiedAtUtc);
    }

    private static Guid[] GetFileIds(GuardianIdentityDocument? document) => document is null ? [] :
        new[] { document.PdfFileId, document.FrontFileId, document.BackFileId }.Where(id => id.HasValue).Select(id => id!.Value).ToArray();

    private static Error GuardianNotFound() => Error.NotFound("Guardian.NotFound", "El responsable no existe en esta institución.");
    private static Error VersionConflict() => Error.Conflict("GuardianDocument.VersionConflict", "El documento cambió. Actualiza la información antes de continuar.");

    private void AddAudit(Guid actorUserId, GuardianIdentityDocument document, string action, string summary)
    {
        var scope = tenantContextAccessor.Current;
        dbContext.AuditLogs.Add(AuditLogEntry.Create(scope.TenantId, actorUserId, scope.AccessType.ToString(), scope.SupportAccessGrantId,
            action, nameof(GuardianIdentityDocument), document.Id.ToString(), summary,
            new Dictionary<string, string?> { ["guardianId"] = document.GuardianId.ToString(), ["revision"] = document.Revision.ToString() }));
    }
}
