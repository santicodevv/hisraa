using Hisraa.Modules.Common.Persistence;
using Hisraa.Modules.Modules.Audit.Domain;
using Hisraa.Modules.Modules.Students.Contracts;
using Hisraa.Modules.Modules.Students.Domain;
using Hisraa.SharedKernel.Results;
using Hisraa.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;

namespace Hisraa.Modules.Modules.Students.Application;

/// <summary>
/// Inscripción de estudiantes nuevos: solicitud en revisión → aceptada (crea expediente, tutor y vínculo) o rechazada.
/// </summary>
internal sealed class AdmissionService(
    ApplicationDbContext dbContext,
    ITenantContextAccessor tenantContextAccessor) : IAdmissionService
{
    public async Task<IReadOnlyList<AdmissionApplicationDto>> ListAsync(string? status, CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContextAccessor.Current.TenantId;
        if (tenantId is null || tenantId == Guid.Empty)
        {
            return [];
        }

        var query = dbContext.AdmissionApplications.AsNoTracking().Where(x => x.TenantId == tenantId.Value);
        if (Enum.TryParse<AdmissionApplicationStatus>(status, ignoreCase: true, out var parsed))
        {
            query = query.Where(x => x.Status == parsed);
        }

        var applications = await query.OrderByDescending(x => x.CreatedAtUtc).Take(500).ToListAsync(cancellationToken);
        return await ToDtosAsync(applications, cancellationToken);
    }

    public async Task<Result<AdmissionApplicationDto>> CreateAsync(
        Guid actorUserId,
        UpsertAdmissionApplicationCommand command,
        CancellationToken cancellationToken = default)
    {
        if (RequireTenant() is not { } tenantId)
        {
            return Result.Failure<AdmissionApplicationDto>(TenantRequired());
        }

        var references = await ValidateReferencesAsync(tenantId, command, cancellationToken);
        if (references.IsFailure)
        {
            return Result.Failure<AdmissionApplicationDto>(references.Error);
        }

        var created = AdmissionApplication.Create(tenantId, command.AcademicYearId, command.RequestedGradeLevelId,
            ToApplicantData(command), command.ReceivedRequirementIds ?? [], actorUserId);
        if (created.IsFailure)
        {
            return Result.Failure<AdmissionApplicationDto>(created.Error);
        }

        var application = created.Value;
        dbContext.AdmissionApplications.Add(application);
        AddAudit(tenantId, actorUserId, "admission.created", application,
            $"Solicitud de inscripción de '{application.FirstName} {application.LastName}' registrada.");
        await dbContext.SaveChangesAsync(cancellationToken);
        return Result.Success(await ToDtoAsync(application, cancellationToken));
    }

    public async Task<Result<AdmissionApplicationDto>> UpdateAsync(
        Guid actorUserId,
        Guid applicationId,
        UpsertAdmissionApplicationCommand command,
        CancellationToken cancellationToken = default)
    {
        if (RequireTenant() is not { } tenantId)
        {
            return Result.Failure<AdmissionApplicationDto>(TenantRequired());
        }

        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantId, cancellationToken);

        var application = await FindAsync(tenantId, applicationId, cancellationToken);
        if (application is null)
        {
            return Result.Failure<AdmissionApplicationDto>(NotFound());
        }

        var references = await ValidateReferencesAsync(tenantId, command, cancellationToken);
        if (references.IsFailure)
        {
            return Result.Failure<AdmissionApplicationDto>(references.Error);
        }

        var updated = application.Update(command.AcademicYearId, command.RequestedGradeLevelId,
            ToApplicantData(command), command.ReceivedRequirementIds ?? []);
        if (updated.IsFailure)
        {
            return Result.Failure<AdmissionApplicationDto>(updated.Error);
        }

        AddAudit(tenantId, actorUserId, "admission.updated", application,
            $"Solicitud de inscripción de '{application.FirstName} {application.LastName}' actualizada.");
        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Result.Success(await ToDtoAsync(application, cancellationToken));
    }

    public async Task<Result<AdmissionApplicationDto>> AcceptAsync(
        Guid actorUserId,
        Guid applicationId,
        string studentCode,
        CancellationToken cancellationToken = default)
    {
        if (RequireTenant() is not { } tenantId)
        {
            return Result.Failure<AdmissionApplicationDto>(TenantRequired());
        }

        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantId, cancellationToken);

        var application = await FindAsync(tenantId, applicationId, cancellationToken);
        if (application is null)
        {
            return Result.Failure<AdmissionApplicationDto>(NotFound());
        }

        if (application.Status != AdmissionApplicationStatus.Pending)
        {
            return Result.Failure<AdmissionApplicationDto>(Error.Conflict("Admission.NotPending", "La solicitud ya fue decidida y no se puede modificar."));
        }

        var normalizedCode = (studentCode ?? string.Empty).Trim().ToUpperInvariant();
        if (await dbContext.Students.AnyAsync(s => s.TenantId == tenantId && s.StudentCode == normalizedCode, cancellationToken))
        {
            return Result.Failure<AdmissionApplicationDto>(Error.Conflict("Student.DuplicateCode",
                $"Ya existe un expediente estudiantil con el código '{normalizedCode}' en esta institución."));
        }

        var studentResult = StudentRecord.Create(tenantId, normalizedCode, application.FirstName, application.LastName,
            application.BirthDate, null, application.Sex, application.Nationality, application.BirthPlace,
            application.NationalIdNumber, null, application.Province, application.Municipality,
            application.Sector, application.StreetAddress);
        if (studentResult.IsFailure)
        {
            return Result.Failure<AdmissionApplicationDto>(studentResult.Error);
        }

        var student = studentResult.Value;
        dbContext.Students.Add(student);

        // Hermanos: se reutiliza el tutor existente con el mismo correo o cédula en lugar de duplicarlo.
        var guardianEmail = application.GuardianEmail;
        var guardianNationalId = application.GuardianNationalIdNumber;
        var byEmail = guardianEmail is null
            ? null
            : await dbContext.Guardians.FirstOrDefaultAsync(g => g.TenantId == tenantId && g.Email == guardianEmail, cancellationToken);
        var byNationalId = guardianNationalId is null
            ? null
            : await dbContext.Guardians.FirstOrDefaultAsync(g => g.TenantId == tenantId && g.NationalIdNumber == guardianNationalId, cancellationToken);
        if (byEmail is not null && byNationalId is not null && byEmail.Id != byNationalId.Id)
        {
            return Result.Failure<AdmissionApplicationDto>(Error.Conflict("Admission.GuardianIdentityConflict",
                "El correo y la cédula pertenecen a tutores distintos."));
        }

        var guardian = byEmail ?? byNationalId;
        if (guardian is null)
        {
            var guardianResult = Guardian.Create(tenantId, application.GuardianFullName, application.GuardianEmail,
                application.GuardianPhoneNumber, null, application.GuardianNationalIdNumber);
            if (guardianResult.IsFailure)
            {
                return Result.Failure<AdmissionApplicationDto>(guardianResult.Error);
            }

            guardian = guardianResult.Value;
            dbContext.Guardians.Add(guardian);
        }

        var linkResult = StudentGuardianLink.Create(tenantId, student.Id, guardian.Id, application.GuardianRelationship,
            hasAcademicAccess: true, hasFinancialResponsibility: true, hasPickupAuthorization: true);
        if (linkResult.IsFailure)
        {
            return Result.Failure<AdmissionApplicationDto>(linkResult.Error);
        }

        dbContext.StudentGuardianLinks.Add(linkResult.Value);
        var accepted = application.Accept(student.Id, actorUserId);
        if (accepted.IsFailure)
        {
            return Result.Failure<AdmissionApplicationDto>(accepted.Error);
        }

        AddAudit(tenantId, actorUserId, "admission.accepted", application,
            $"Solicitud de inscripción aceptada; expediente {student.StudentCode} creado.");
        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Result.Success(await ToDtoAsync(application, cancellationToken));
    }

    public async Task<Result<AdmissionApplicationDto>> RejectAsync(
        Guid actorUserId,
        Guid applicationId,
        string reason,
        CancellationToken cancellationToken = default)
    {
        if (RequireTenant() is not { } tenantId)
        {
            return Result.Failure<AdmissionApplicationDto>(TenantRequired());
        }

        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantId, cancellationToken);

        var application = await FindAsync(tenantId, applicationId, cancellationToken);
        if (application is null)
        {
            return Result.Failure<AdmissionApplicationDto>(NotFound());
        }

        var rejected = application.Reject(reason, actorUserId);
        if (rejected.IsFailure)
        {
            return Result.Failure<AdmissionApplicationDto>(rejected.Error);
        }

        AddAudit(tenantId, actorUserId, "admission.rejected", application,
            $"Solicitud de inscripción de '{application.FirstName} {application.LastName}' rechazada.");
        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Result.Success(await ToDtoAsync(application, cancellationToken));
    }

    private Guid? RequireTenant()
    {
        var tenantId = tenantContextAccessor.Current.TenantId;
        return tenantId is null || tenantId == Guid.Empty ? null : tenantId;
    }

    private Task<AdmissionApplication?> FindAsync(Guid tenantId, Guid applicationId, CancellationToken cancellationToken) =>
        dbContext.AdmissionApplications.FirstOrDefaultAsync(x => x.TenantId == tenantId && x.Id == applicationId, cancellationToken);

    private async Task<Result> ValidateReferencesAsync(Guid tenantId, UpsertAdmissionApplicationCommand command, CancellationToken cancellationToken)
    {
        var year = await dbContext.AcademicYears.AsNoTracking()
            .FirstOrDefaultAsync(y => y.TenantId == tenantId && y.Id == command.AcademicYearId, cancellationToken);
        if (year is null)
        {
            return Result.Failure(Error.Validation("Admission.InvalidYear", "Selecciona un año escolar de la institución."));
        }

        if (year.IsClosed)
        {
            return Result.Failure(Error.Validation("Admission.YearClosed", "El año escolar está cerrado; elige uno abierto."));
        }

        if (!await dbContext.GradeLevels.AnyAsync(g => g.TenantId == tenantId && g.Id == command.RequestedGradeLevelId, cancellationToken))
        {
            return Result.Failure(Error.Validation("Admission.InvalidGrade", "Selecciona un grado de la institución."));
        }

        var received = (command.ReceivedRequirementIds ?? []).Where(x => x != Guid.Empty).Distinct().ToArray();
        if (received.Length > 0)
        {
            var valid = await dbContext.EnrollmentDocumentRequirements
                .CountAsync(r => r.TenantId == tenantId && r.IsActive && received.Contains(r.Id) &&
                    (r.AppliesToAdmissionType == "All" || r.AppliesToAdmissionType == "NewAdmission"), cancellationToken);
            if (valid != received.Length)
            {
                return Result.Failure(Error.Validation("Admission.InvalidDocuments", "Uno o más documentos no pertenecen al catálogo activo de la institución o no aplican a estudiantes nuevos."));
            }
        }

        return Result.Success();
    }

    private static AdmissionApplicantData ToApplicantData(UpsertAdmissionApplicationCommand c) => new(
        c.FirstName, c.LastName, c.BirthDate,
        Enum.TryParse<BiologicalSex>(c.Sex, ignoreCase: true, out var sex) ? sex : BiologicalSex.Unspecified,
        c.Nationality, c.BirthPlace, c.NationalIdNumber, c.Province, c.Municipality, c.Sector, c.StreetAddress,
        c.PreviousSchoolName, c.PreviousSchoolCode, c.GuardianFullName, c.GuardianRelationship,
        c.GuardianPhoneNumber, c.GuardianEmail, c.GuardianNationalIdNumber, c.Notes);

    private void AddAudit(Guid tenantId, Guid actorUserId, string action, AdmissionApplication application, string summary)
    {
        var scope = tenantContextAccessor.Current;
        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId: tenantId,
            actorUserId: actorUserId,
            actorAccessType: scope.AccessType.ToString(),
            supportAccessGrantId: scope.SupportAccessGrantId,
            action: action,
            resourceType: nameof(AdmissionApplication),
            resourceId: application.Id.ToString(),
            summary: summary));
    }

    private async Task<AdmissionApplicationDto> ToDtoAsync(AdmissionApplication application, CancellationToken cancellationToken) =>
        (await ToDtosAsync([application], cancellationToken))[0];

    private async Task<List<AdmissionApplicationDto>> ToDtosAsync(List<AdmissionApplication> applications, CancellationToken cancellationToken)
    {
        if (applications.Count == 0)
        {
            return [];
        }

        var yearIds = applications.Select(x => x.AcademicYearId).Distinct().ToArray();
        var gradeIds = applications.Select(x => x.RequestedGradeLevelId).Distinct().ToArray();
        var studentIds = applications.Where(x => x.StudentId.HasValue).Select(x => x.StudentId!.Value).Distinct().ToArray();
        var years = await dbContext.AcademicYears.AsNoTracking().Where(y => yearIds.Contains(y.Id)).ToDictionaryAsync(y => y.Id, y => y.Code, cancellationToken);
        var grades = await dbContext.GradeLevels.AsNoTracking().Where(g => gradeIds.Contains(g.Id)).ToDictionaryAsync(g => g.Id, g => g.DisplayName, cancellationToken);
        var codes = studentIds.Length == 0
            ? new Dictionary<Guid, string>()
            : await dbContext.Students.AsNoTracking().Where(s => studentIds.Contains(s.Id)).ToDictionaryAsync(s => s.Id, s => s.StudentCode, cancellationToken);

        return applications.Select(a => new AdmissionApplicationDto(
            a.Id, a.Status.ToString(), a.AcademicYearId, years.GetValueOrDefault(a.AcademicYearId, ""),
            a.RequestedGradeLevelId, grades.GetValueOrDefault(a.RequestedGradeLevelId, ""),
            a.FirstName, a.LastName, $"{a.FirstName} {a.LastName}", a.BirthDate, a.Sex.ToString(), a.Nationality,
            a.BirthPlace, a.NationalIdNumber, a.Province, a.Municipality, a.Sector, a.StreetAddress,
            a.PreviousSchoolName, a.PreviousSchoolCode, a.GuardianFullName, a.GuardianRelationship,
            a.GuardianPhoneNumber, a.GuardianEmail, a.GuardianNationalIdNumber, a.Notes,
            a.ReceivedRequirementIds, a.DecisionReason, a.DecidedAtUtc, a.StudentId,
            a.StudentId is { } id ? codes.GetValueOrDefault(id) : null, a.CreatedAtUtc)).ToList();
    }

    private static Error TenantRequired() =>
        Error.Forbidden("Tenant.ContextRequired", "Esta operación requiere un contexto institucional activo.");

    private static Error NotFound() =>
        Error.NotFound("Admission.NotFound", "La solicitud de inscripción no existe en esta institución.");
}
