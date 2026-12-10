using Knorooms.SharedKernel.Domain;
using Knorooms.SharedKernel.Results;

namespace Knorooms.Modules.Modules.Students.Domain;

public sealed class GuardianIdentityDocument : TenantScopedEntity
{
    public Guid GuardianId { get; private set; }
    public Guid? PdfFileId { get; private set; }
    public Guid? FrontFileId { get; private set; }
    public Guid? BackFileId { get; private set; }
    public Guid Revision { get; private set; } = Guid.NewGuid();
    public Guid? VerifiedByUserId { get; private set; }
    public DateTimeOffset? VerifiedAtUtc { get; private set; }

    private GuardianIdentityDocument() { }

    public static Result<GuardianIdentityDocument> Create(Guid tenantId, Guid guardianId, Guid? pdfFileId, Guid? frontFileId, Guid? backFileId)
    {
        if (tenantId == Guid.Empty || guardianId == Guid.Empty)
            return Result.Failure<GuardianIdentityDocument>(Error.Validation("GuardianDocument.InvalidOwner", "El colegio y el responsable son obligatorios."));
        var document = new GuardianIdentityDocument { TenantId = tenantId, GuardianId = guardianId };
        var result = document.Replace(pdfFileId, frontFileId, backFileId);
        return result.IsFailure ? Result.Failure<GuardianIdentityDocument>(result.Error) : Result.Success(document);
    }

    public Result Replace(Guid? pdfFileId, Guid? frontFileId, Guid? backFileId)
    {
        var pdf = pdfFileId.HasValue && pdfFileId != Guid.Empty && frontFileId is null && backFileId is null;
        var images = pdfFileId is null && frontFileId.HasValue && frontFileId != Guid.Empty && backFileId.HasValue && backFileId != Guid.Empty && frontFileId != backFileId;
        if (!pdf && !images)
            return Result.Failure(Error.Validation("GuardianDocument.InvalidFiles", "Adjunta un PDF con ambas caras o dos imágenes distintas de frente y reverso."));
        PdfFileId = pdfFileId;
        FrontFileId = frontFileId;
        BackFileId = backFileId;
        VerifiedByUserId = null;
        VerifiedAtUtc = null;
        Revision = Guid.NewGuid();
        MarkUpdated();
        return Result.Success();
    }

    public Result Verify(Guid actorUserId)
    {
        if (actorUserId == Guid.Empty)
            return Result.Failure(Error.Validation("GuardianDocument.InvalidReviewer", "El usuario revisor es obligatorio."));
        if (VerifiedAtUtc is not null)
            return Result.Failure(Error.Conflict("GuardianDocument.AlreadyVerified", "Este documento ya está verificado."));
        VerifiedByUserId = actorUserId;
        VerifiedAtUtc = DateTimeOffset.UtcNow;
        Revision = Guid.NewGuid();
        MarkUpdated();
        return Result.Success();
    }
}
