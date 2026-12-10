using Knorooms.Modules.Common.Persistence;
using Knorooms.Modules.Modules.Audit.Domain;
using Knorooms.Modules.Modules.Files.Contracts;
using Knorooms.Modules.Modules.Students.Contracts;
using Knorooms.Modules.Modules.Students.Domain;
using Knorooms.SharedKernel.Results;
using Knorooms.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;

namespace Knorooms.Modules.Modules.Students.Application;

internal sealed class StudentDocumentService(
    ApplicationDbContext dbContext,
    ITenantContextAccessor tenantContextAccessor,
    IStoredFileService storedFileService) : IStudentDocumentService
{
    public async Task<IReadOnlyList<DocumentRequirementDto>> ListRequirementsAsync(
        CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContextAccessor.Current.TenantId;
        if (tenantId is null || tenantId == Guid.Empty)
        {
            return [];
        }

        await EnsureDefaultCatalogSeededAsync(tenantId.Value, cancellationToken);

        return await dbContext.EnrollmentDocumentRequirements
            .AsNoTracking()
            .Where(r => r.TenantId == tenantId.Value)
            .OrderByDescending(r => r.IsMandatory)
            .ThenBy(r => r.DisplayName)
            .Select(r => new DocumentRequirementDto(
                r.Id,
                r.DocumentTypeCode,
                r.DisplayName,
                r.Description,
                r.Scope.ToString(),
                r.AppliesToStage,
                r.AppliesToAdmissionType,
                r.IsMandatory,
                r.IsActive))
            .ToListAsync(cancellationToken);
    }

    public async Task<Result<DocumentRequirementDto>> CreateRequirementAsync(
        Guid actorUserId,
        UpsertDocumentRequirementCommand command,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is null || scope.TenantId == Guid.Empty)
        {
            return Result.Failure<DocumentRequirementDto>(Error.Forbidden("Tenant.ContextRequired", "Requiere contexto institucional."));
        }

        if (!Enum.TryParse<DocumentScope>(command.Scope, ignoreCase: true, out var docScope))
        {
            return Result.Failure<DocumentRequirementDto>(Error.Validation("DocumentRequirement.InvalidScope", "Alcance inválido (StudentPermanent o AnnualEnrollment)."));
        }

        var tenantId = scope.TenantId.Value;
        var code = command.DocumentTypeCode.Trim().ToUpperInvariant();
        var exists = await dbContext.EnrollmentDocumentRequirements
            .AsNoTracking()
            .AnyAsync(r => r.TenantId == tenantId && r.DocumentTypeCode == code, cancellationToken);

        if (exists)
        {
            return Result.Failure<DocumentRequirementDto>(Error.Conflict("DocumentRequirement.DuplicateCode", $"Ya existe un requisito documental con el código '{code}'."));
        }

        var created = EnrollmentDocumentRequirement.Create(
            tenantId,
            code,
            command.DisplayName,
            command.Description,
            docScope,
            command.AppliesToStage,
            command.AppliesToAdmissionType,
            command.IsMandatory);

        if (created.IsFailure)
        {
            return Result.Failure<DocumentRequirementDto>(created.Error);
        }

        var entity = created.Value;
        dbContext.EnrollmentDocumentRequirements.Add(entity);
        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId,
            actorUserId,
            scope.AccessType.ToString(),
            scope.SupportAccessGrantId,
            "student_document_requirement.created",
            nameof(EnrollmentDocumentRequirement),
            entity.Id.ToString(),
            $"Requisito documental '{entity.DisplayName}' ({entity.DocumentTypeCode}) creado."));

        await dbContext.SaveChangesAsync(cancellationToken);

        return Result.Success(ToRequirementDto(entity));
    }

    public async Task<Result<DocumentRequirementDto>> UpdateRequirementAsync(
        Guid actorUserId,
        Guid requirementId,
        UpsertDocumentRequirementCommand command,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is null || scope.TenantId == Guid.Empty)
        {
            return Result.Failure<DocumentRequirementDto>(Error.Forbidden("Tenant.ContextRequired", "Requiere contexto institucional."));
        }

        if (!Enum.TryParse<DocumentScope>(command.Scope, ignoreCase: true, out var docScope))
        {
            return Result.Failure<DocumentRequirementDto>(Error.Validation("DocumentRequirement.InvalidScope", "Alcance inválido."));
        }

        var tenantId = scope.TenantId.Value;
        var entity = await dbContext.EnrollmentDocumentRequirements
            .SingleOrDefaultAsync(r => r.TenantId == tenantId && r.Id == requirementId, cancellationToken);

        if (entity is null)
        {
            return Result.Failure<DocumentRequirementDto>(Error.NotFound("DocumentRequirement.NotFound", "Requisito documental no encontrado."));
        }

        var updated = entity.Update(
            command.DisplayName,
            command.Description,
            docScope,
            command.AppliesToStage,
            command.AppliesToAdmissionType,
            command.IsMandatory,
            command.IsActive);

        if (updated.IsFailure)
        {
            return Result.Failure<DocumentRequirementDto>(updated.Error);
        }

        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId,
            actorUserId,
            scope.AccessType.ToString(),
            scope.SupportAccessGrantId,
            "student_document_requirement.updated",
            nameof(EnrollmentDocumentRequirement),
            entity.Id.ToString(),
            $"Requisito documental '{entity.DisplayName}' actualizado."));

        await dbContext.SaveChangesAsync(cancellationToken);

        return Result.Success(ToRequirementDto(entity));
    }

    public async Task<Result<StudentDocumentChecklistDto>> GetStudentChecklistAsync(
        Guid studentId,
        Guid? enrollmentId = null,
        CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContextAccessor.Current.TenantId;
        if (tenantId is null || tenantId == Guid.Empty)
        {
            return Result.Failure<StudentDocumentChecklistDto>(Error.Forbidden("Tenant.ContextRequired", "Requiere contexto institucional."));
        }

        var studentExists = await dbContext.Students
            .AsNoTracking()
            .AnyAsync(s => s.TenantId == tenantId.Value && s.Id == studentId, cancellationToken);

        if (!studentExists)
        {
            return Result.Failure<StudentDocumentChecklistDto>(Error.NotFound("Student.NotFound", "El expediente estudiantil no existe en esta institución."));
        }

        await EnsureDefaultCatalogSeededAsync(tenantId.Value, cancellationToken);

        // Resolver matrícula seleccionada o última matrícula del estudiante para filtrar requisitos anuales.
        var enrollmentContext = await (
            from e in dbContext.StudentEnrollments.AsNoTracking()
            join sec in dbContext.SchoolSections.AsNoTracking()
                on new { e.TenantId, Id = e.SectionId } equals new { sec.TenantId, sec.Id }
            join g in dbContext.GradeLevels.AsNoTracking()
                on new { sec.TenantId, Id = sec.GradeLevelId } equals new { g.TenantId, g.Id }
            where e.TenantId == tenantId.Value && e.StudentId == studentId &&
                  (enrollmentId == null || e.Id == enrollmentId.Value)
            orderby e.EnrolledAtUtc descending
            select new
            {
                e.Id,
                Stage = g.Stage.ToString(),
                AdmissionType = e.AdmissionType.ToString()
            }).FirstOrDefaultAsync(cancellationToken);

        var resolvedEnrollmentId = enrollmentContext?.Id;

        var requirements = await dbContext.EnrollmentDocumentRequirements
            .AsNoTracking()
            .Where(r => r.TenantId == tenantId.Value && r.IsActive)
            .OrderByDescending(r => r.IsMandatory)
            .ThenBy(r => r.DisplayName)
            .ToListAsync(cancellationToken);

        var applicable = requirements
            .Where(r =>
                (r.AppliesToStage == "All" || enrollmentContext is null || string.Equals(r.AppliesToStage, enrollmentContext.Stage, StringComparison.OrdinalIgnoreCase)) &&
                (r.AppliesToAdmissionType == "All" || enrollmentContext is null || string.Equals(r.AppliesToAdmissionType, enrollmentContext.AdmissionType, StringComparison.OrdinalIgnoreCase)))
            .ToList();

        var submissions = await dbContext.StudentDocumentSubmissions
            .AsNoTracking()
            .Where(s => s.TenantId == tenantId.Value && s.StudentId == studentId &&
                        (s.EnrollmentId == null || (resolvedEnrollmentId != null && s.EnrollmentId == resolvedEnrollmentId.Value)))
            .ToListAsync(cancellationToken);

        var fileIds = submissions.Where(s => s.StoredFileId.HasValue).Select(s => s.StoredFileId!.Value).Distinct().ToList();
        var filesById = fileIds.Count == 0
            ? new Dictionary<Guid, (string Name, string ContentType, long Size)>()
            : await dbContext.StoredFiles
                .AsNoTracking()
                .Where(f => f.TenantId == tenantId.Value && fileIds.Contains(f.Id))
                .ToDictionaryAsync(f => f.Id, f => (f.OriginalFileName, f.ContentType, f.SizeBytes), cancellationToken);

        var items = new List<StudentDocumentChecklistItemDto>(applicable.Count);
        foreach (var req in applicable)
        {
            var sub = req.Scope == DocumentScope.StudentPermanent
                ? submissions.FirstOrDefault(s => s.RequirementId == req.Id && s.EnrollmentId == null)
                : submissions.FirstOrDefault(s => s.RequirementId == req.Id && s.EnrollmentId == resolvedEnrollmentId);

            (string Name, string ContentType, long Size)? fileInfo = sub?.StoredFileId is Guid fid && filesById.TryGetValue(fid, out var fi)
                ? fi
                : null;

            items.Add(new StudentDocumentChecklistItemDto(
                req.Id,
                req.DocumentTypeCode,
                req.DisplayName,
                req.Description,
                req.Scope.ToString(),
                req.IsMandatory,
                sub?.Id,
                sub?.EnrollmentId ?? (req.Scope == DocumentScope.AnnualEnrollment ? resolvedEnrollmentId : null),
                sub?.StoredFileId,
                fileInfo?.Name,
                fileInfo?.ContentType,
                fileInfo?.Size,
                sub?.Status.ToString() ?? DocumentSubmissionStatus.Pending.ToString(),
                sub?.Revision,
                sub?.ReviewedAtUtc,
                sub?.ReviewNotes,
                sub?.ExpiresAtDate,
                sub?.UpdatedAtUtc ?? sub?.CreatedAtUtc));
        }

        var mandatoryTotal = items.Count(i => i.IsMandatory);
        var mandatoryCompleted = items.Count(i => i.IsMandatory && i.Status is "Verified" or "Waived");
        var uploadedCount = items.Count(i => i.Status is "Uploaded" or "Verified");
        var verifiedCount = items.Count(i => i.Status is "Verified" or "Waived");

        return Result.Success(new StudentDocumentChecklistDto(
            studentId,
            resolvedEnrollmentId,
            mandatoryTotal,
            mandatoryCompleted,
            uploadedCount,
            verifiedCount,
            items));
    }

    public async Task<Result<StudentDocumentChecklistItemDto>> UploadDocumentAsync(
        Guid actorUserId,
        UploadStudentDocumentCommand command,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is null || scope.TenantId == Guid.Empty)
        {
            return Result.Failure<StudentDocumentChecklistItemDto>(Error.Forbidden("Tenant.ContextRequired", "Requiere contexto institucional."));
        }

        var tenantId = scope.TenantId.Value;

        var requirement = await dbContext.EnrollmentDocumentRequirements
            .AsNoTracking()
            .SingleOrDefaultAsync(r => r.TenantId == tenantId && r.Id == command.RequirementId && r.IsActive, cancellationToken);
        if (requirement is null)
        {
            return Result.Failure<StudentDocumentChecklistItemDto>(Error.NotFound("DocumentRequirement.NotFound", "El requisito documental no existe o está inactivo."));
        }

        var context = await ResolveDocumentEnrollmentAsync(tenantId, command.StudentId, requirement.Scope, command.EnrollmentId, cancellationToken);
        if (context.IsFailure)
        {
            return Result.Failure<StudentDocumentChecklistItemDto>(context.Error);
        }
        var targetEnrollmentId = context.Value;

        var uploadResult = await storedFileService.UploadAsync(
            actorUserId,
            command.OriginalFileName,
            command.Content,
            cancellationToken);

        if (uploadResult.IsFailure)
        {
            return Result.Failure<StudentDocumentChecklistItemDto>(uploadResult.Error);
        }

        var uploadedFile = uploadResult.Value;

        var existing = await dbContext.StudentDocumentSubmissions
            .SingleOrDefaultAsync(
                s => s.TenantId == tenantId &&
                     s.StudentId == command.StudentId &&
                     s.RequirementId == requirement.Id &&
                     s.EnrollmentId == targetEnrollmentId,
                cancellationToken);

        if (existing is null)
        {
            var created = StudentDocumentSubmission.CreateUploaded(
                tenantId,
                command.StudentId,
                targetEnrollmentId,
                requirement.Id,
                uploadedFile.Id,
                command.ExpiresAtDate);

            if (created.IsFailure)
            {
                return Result.Failure<StudentDocumentChecklistItemDto>(created.Error);
            }

            existing = created.Value;
            dbContext.StudentDocumentSubmissions.Add(existing);
        }
        else
        {
            existing.ReplaceFile(uploadedFile.Id, command.ExpiresAtDate);
        }

        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId,
            actorUserId,
            scope.AccessType.ToString(),
            scope.SupportAccessGrantId,
            "student_document.uploaded",
            nameof(StudentDocumentSubmission),
            existing.Id.ToString(),
            $"Documento '{requirement.DisplayName}' cargado para el estudiante {command.StudentId}."));

        await dbContext.SaveChangesAsync(cancellationToken);

        return Result.Success(new StudentDocumentChecklistItemDto(
            requirement.Id,
            requirement.DocumentTypeCode,
            requirement.DisplayName,
            requirement.Description,
            requirement.Scope.ToString(),
            requirement.IsMandatory,
            existing.Id,
            existing.EnrollmentId,
            existing.StoredFileId,
            uploadedFile.OriginalFileName,
            uploadedFile.ContentType,
            uploadedFile.SizeBytes,
            existing.Status.ToString(),
            existing.Revision,
            existing.ReviewedAtUtc,
            existing.ReviewNotes,
            existing.ExpiresAtDate,
            existing.UpdatedAtUtc ?? existing.CreatedAtUtc));
    }

    public async Task<Result<StudentDocumentChecklistItemDto>> ReviewDocumentAsync(
        Guid actorUserId,
        ReviewStudentDocumentCommand command,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is null || scope.TenantId == Guid.Empty)
        {
            return Result.Failure<StudentDocumentChecklistItemDto>(Error.Forbidden("Tenant.ContextRequired", "Requiere contexto institucional."));
        }

        var tenantId = scope.TenantId.Value;
        var requirement = await dbContext.EnrollmentDocumentRequirements
            .AsNoTracking()
            .SingleOrDefaultAsync(r => r.TenantId == tenantId && r.Id == command.RequirementId, cancellationToken);
        if (requirement is null)
        {
            return Result.Failure<StudentDocumentChecklistItemDto>(Error.NotFound("DocumentRequirement.NotFound", "Requisito documental no encontrado."));
        }

        var context = await ResolveDocumentEnrollmentAsync(tenantId, command.StudentId, requirement.Scope, command.EnrollmentId, cancellationToken);
        if (context.IsFailure)
        {
            return Result.Failure<StudentDocumentChecklistItemDto>(context.Error);
        }
        var targetEnrollmentId = context.Value;
        var submission = await dbContext.StudentDocumentSubmissions
            .SingleOrDefaultAsync(
                s => s.TenantId == tenantId &&
                     s.StudentId == command.StudentId &&
                     s.RequirementId == command.RequirementId &&
                     s.EnrollmentId == targetEnrollmentId,
                cancellationToken);

        var decision = command.Decision.Trim().ToLowerInvariant();
        if (submission is null)
        {
            if (decision == "waive")
            {
                var waived = StudentDocumentSubmission.CreateWaived(
                    tenantId,
                    command.StudentId,
                    targetEnrollmentId,
                    command.RequirementId,
                    actorUserId,
                    command.Notes);
                if (waived.IsFailure)
                {
                    return Result.Failure<StudentDocumentChecklistItemDto>(waived.Error);
                }

                submission = waived.Value;
                dbContext.StudentDocumentSubmissions.Add(submission);
            }
            else
            {
                return Result.Failure<StudentDocumentChecklistItemDto>(Error.NotFound("StudentDocument.NotFound", "No hay un documento cargado para revisar."));
            }
        }
        else
        {
            if (command.ExpectedRevision.HasValue && submission.Revision != command.ExpectedRevision.Value)
            {
                return Result.Failure<StudentDocumentChecklistItemDto>(Error.Conflict("StudentDocument.StaleRevision", "El documento cambió recientemente. Recarga la ficha antes de revisarlo."));
            }

            Result reviewResult = decision switch
            {
                "verify" => submission.Verify(actorUserId, command.Notes),
                "reject" => submission.Reject(actorUserId, command.Notes),
                "waive" => submission.Waive(actorUserId, command.Notes),
                _ => Result.Failure(Error.Validation("StudentDocument.InvalidDecision", "Decisión inválida. Usa Verify, Reject o Waive."))
            };

            if (reviewResult.IsFailure)
            {
                return Result.Failure<StudentDocumentChecklistItemDto>(reviewResult.Error);
            }
        }

        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId,
            actorUserId,
            scope.AccessType.ToString(),
            scope.SupportAccessGrantId,
            $"student_document.{decision}",
            nameof(StudentDocumentSubmission),
            submission.Id.ToString(),
            $"Revisión '{decision}' registrada para '{requirement.DisplayName}' del estudiante {command.StudentId}."));

        await dbContext.SaveChangesAsync(cancellationToken);

        var file = submission.StoredFileId.HasValue
            ? await dbContext.StoredFiles.AsNoTracking().SingleOrDefaultAsync(f => f.TenantId == tenantId && f.Id == submission.StoredFileId.Value, cancellationToken)
            : null;

        return Result.Success(new StudentDocumentChecklistItemDto(
            requirement.Id,
            requirement.DocumentTypeCode,
            requirement.DisplayName,
            requirement.Description,
            requirement.Scope.ToString(),
            requirement.IsMandatory,
            submission.Id,
            submission.EnrollmentId,
            submission.StoredFileId,
            file?.OriginalFileName,
            file?.ContentType,
            file?.SizeBytes,
            submission.Status.ToString(),
            submission.Revision,
            submission.ReviewedAtUtc,
            submission.ReviewNotes,
            submission.ExpiresAtDate,
            submission.UpdatedAtUtc ?? submission.CreatedAtUtc));
    }

    public async Task<Result<StudentDocumentFileDownloadDto>> DownloadDocumentFileAsync(
        Guid studentId,
        Guid submissionId,
        CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContextAccessor.Current.TenantId;
        if (tenantId is null || tenantId == Guid.Empty)
        {
            return Result.Failure<StudentDocumentFileDownloadDto>(Error.Forbidden("Tenant.ContextRequired", "Requiere contexto institucional."));
        }

        var submission = await dbContext.StudentDocumentSubmissions
            .AsNoTracking()
            .SingleOrDefaultAsync(s => s.TenantId == tenantId.Value && s.Id == submissionId && s.StudentId == studentId, cancellationToken);

        if (submission?.StoredFileId is null)
        {
            return Result.Failure<StudentDocumentFileDownloadDto>(Error.NotFound("StudentDocument.FileNotFound", "No existe un archivo asociado a esta entrega."));
        }

        var download = await storedFileService.DownloadAsync(submission.StoredFileId.Value, cancellationToken);
        if (download.IsFailure)
        {
            return Result.Failure<StudentDocumentFileDownloadDto>(download.Error);
        }

        return Result.Success(new StudentDocumentFileDownloadDto(
            download.Value.OriginalFileName,
            download.Value.ContentType,
            download.Value.Content));
    }

    private async Task<Result<Guid?>> ResolveDocumentEnrollmentAsync(
        Guid tenantId, Guid studentId, DocumentScope scope, Guid? enrollmentId, CancellationToken cancellationToken)
    {
        if (!await dbContext.Students.AsNoTracking().AnyAsync(s => s.TenantId == tenantId && s.Id == studentId, cancellationToken))
        {
            return Result.Failure<Guid?>(Error.NotFound("Student.NotFound", "El expediente estudiantil no existe en esta institución."));
        }
        if (scope != DocumentScope.AnnualEnrollment)
        {
            return Result.Success<Guid?>(null);
        }
        var resolved = await dbContext.StudentEnrollments.AsNoTracking()
            .Where(e => e.TenantId == tenantId && e.StudentId == studentId && (enrollmentId == null || e.Id == enrollmentId.Value))
            .OrderByDescending(e => e.EnrolledAtUtc).Select(e => (Guid?)e.Id).FirstOrDefaultAsync(cancellationToken);
        return resolved.HasValue
            ? Result.Success(resolved)
            : Result.Failure<Guid?>(Error.NotFound("Enrollment.NotFound", "La matrícula no pertenece al estudiante de esta institución."));
    }

    private async Task EnsureDefaultCatalogSeededAsync(Guid tenantId, CancellationToken cancellationToken)
    {
        var hasAny = await dbContext.EnrollmentDocumentRequirements
            .AsNoTracking()
            .AnyAsync(r => r.TenantId == tenantId, cancellationToken);

        if (hasAny)
        {
            return;
        }

        var defaults = EnrollmentDocumentRequirement.CreateDefaultDominicanCatalog(tenantId);
        dbContext.EnrollmentDocumentRequirements.AddRange(defaults);
        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            // Otro request concurrente ya insertó el catálogo inicial del colegio.
            dbContext.ChangeTracker.Clear();
        }
    }

    private static DocumentRequirementDto ToRequirementDto(EnrollmentDocumentRequirement r) =>
        new(r.Id, r.DocumentTypeCode, r.DisplayName, r.Description, r.Scope.ToString(), r.AppliesToStage, r.AppliesToAdmissionType, r.IsMandatory, r.IsActive);
}
