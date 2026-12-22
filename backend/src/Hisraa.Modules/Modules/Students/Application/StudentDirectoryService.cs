using Hisraa.Modules.Common.Persistence;
using Hisraa.Modules.Modules.Academic.Domain;
using Hisraa.Modules.Modules.Audit.Domain;
using Hisraa.Modules.Modules.Students.Contracts;
using Hisraa.Modules.Modules.Students.Domain;
using Hisraa.SharedKernel.Results;
using Hisraa.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;

namespace Hisraa.Modules.Modules.Students.Application;

internal sealed partial class StudentDirectoryService(
    ApplicationDbContext dbContext,
    ITenantContextAccessor tenantContextAccessor) : IStudentDirectoryService
{
    public async Task<StudentDirectoryOverviewDto> GetOverviewAsync(
        CancellationToken cancellationToken = default)
    {
        var students = await ListStudentsAsync(cancellationToken);
        var guardians = await ListGuardiansAsync(cancellationToken);

        return new StudentDirectoryOverviewDto(students, guardians);
    }

    public async Task<IReadOnlyList<StudentDto>> ListStudentsAsync(
        CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContextAccessor.Current.TenantId;
        if (tenantId is null || tenantId == Guid.Empty)
        {
            return [];
        }

        var students = await dbContext.Students
            .AsNoTracking()
            .Where(s => s.TenantId == tenantId.Value)
            .OrderBy(s => s.LastName)
            .ThenBy(s => s.FirstName)
            .ToListAsync(cancellationToken);

        if (students.Count == 0)
        {
            return [];
        }

        var links = await (
            from link in dbContext.StudentGuardianLinks.AsNoTracking()
            join guardian in dbContext.Guardians.AsNoTracking()
                on new { link.TenantId, Id = link.GuardianId } equals new { guardian.TenantId, guardian.Id }
            where link.TenantId == tenantId.Value
            orderby guardian.FullName
            select new
            {
                link.StudentId,
                Dto = new StudentGuardianSummaryDto(
                    link.Id,
                    guardian.Id,
                    guardian.FullName,
                    guardian.Email,
                    guardian.PhoneNumber,
                    link.RelationshipType,
                    link.HasAcademicAccess,
                    link.HasFinancialResponsibility,
                    link.HasPickupAuthorization,
                    guardian.NationalIdNumber,
                    guardian.SecondaryPhoneNumber,
                    guardian.Occupation,
                    guardian.Workplace)
            }).ToListAsync(cancellationToken);

        var linksByStudent = links
            .GroupBy(x => x.StudentId)
            .ToDictionary(g => g.Key, g => (IReadOnlyList<StudentGuardianSummaryDto>)g.Select(x => x.Dto).ToList());

        var enrollments = await (
            from enrollment in dbContext.StudentEnrollments.AsNoTracking()
            join year in dbContext.AcademicYears.AsNoTracking()
                on new { enrollment.TenantId, Id = enrollment.AcademicYearId } equals new { year.TenantId, year.Id }
            join section in dbContext.SchoolSections.AsNoTracking()
                on new { enrollment.TenantId, Id = enrollment.SectionId } equals new { section.TenantId, section.Id }
            join grade in dbContext.GradeLevels.AsNoTracking()
                on new { section.TenantId, Id = section.GradeLevelId } equals new { grade.TenantId, grade.Id }
            from track in dbContext.TechnicalTracks.AsNoTracking()
                .Where(t => t.TenantId == enrollment.TenantId && t.Id == enrollment.TechnicalTrackId)
                .DefaultIfEmpty()
            where enrollment.TenantId == tenantId.Value
            orderby year.StartDate descending, enrollment.EnrolledAtUtc descending
            select new
            {
                enrollment.StudentId,
                Dto = new StudentEnrollmentSummaryDto(
                    enrollment.Id,
                    year.Id,
                    year.Code,
                    section.Id,
                    section.Code,
                    grade.Code,
                    grade.DisplayName,
                    enrollment.Status.ToString(),
                    enrollment.TechnicalTrackId,
                    track == null ? null : track.Name,
                    grade.Modality == SecondaryModality.TechnicalProfessional)
            }).ToListAsync(cancellationToken);

        var latestEnrollmentByStudent = enrollments
            .GroupBy(x => x.StudentId)
            .ToDictionary(g => g.Key, g => g.First().Dto);

        return students
            .Select(s => ToStudentDto(
                s,
                linksByStudent.GetValueOrDefault(s.Id, []),
                latestEnrollmentByStudent.GetValueOrDefault(s.Id)))
            .ToList();
    }

    public async Task<IReadOnlyList<StudentQuickSearchItemDto>> SearchStudentsAsync(
        string? query,
        int limit = 8,
        CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContextAccessor.Current.TenantId;
        if (tenantId is null || tenantId == Guid.Empty)
        {
            return [];
        }

        var clampedLimit = Math.Clamp(limit, 1, 20);
        var trimmed = (query ?? string.Empty).Trim();

        var studentsQuery = dbContext.Students
            .AsNoTracking()
            .Where(s => s.TenantId == tenantId.Value);

        if (!string.IsNullOrWhiteSpace(trimmed))
        {
            var escaped = trimmed
                .Replace("\\", "\\\\", StringComparison.Ordinal)
                .Replace("%", "\\%", StringComparison.Ordinal)
                .Replace("_", "\\_", StringComparison.Ordinal);
            var pattern = $"%{escaped}%";

            studentsQuery = studentsQuery.Where(s =>
                EF.Functions.ILike(s.StudentCode, pattern, "\\") ||
                EF.Functions.ILike(s.FirstName, pattern, "\\") ||
                EF.Functions.ILike(s.LastName, pattern, "\\") ||
                EF.Functions.ILike(s.FirstName + " " + s.LastName, pattern, "\\") ||
                (s.SigerdExternalId != null && EF.Functions.ILike(s.SigerdExternalId, pattern, "\\")) ||
                dbContext.StudentGuardianLinks.Any(link =>
                    link.TenantId == tenantId.Value &&
                    link.StudentId == s.Id &&
                    dbContext.Guardians.Any(guardian =>
                        guardian.TenantId == tenantId.Value &&
                        guardian.Id == link.GuardianId &&
                        EF.Functions.ILike(guardian.FullName, pattern, "\\"))));
        }

        var matchedStudents = await studentsQuery
            .OrderByDescending(s => s.IsActive)
            .ThenBy(s => s.LastName)
            .ThenBy(s => s.FirstName)
            .Take(clampedLimit)
            .Select(s => new
            {
                s.Id,
                s.StudentCode,
                s.FirstName,
                s.LastName,
                s.IsActive
            })
            .ToListAsync(cancellationToken);

        if (matchedStudents.Count == 0)
        {
            return [];
        }

        var studentIds = matchedStudents.Select(s => s.Id).ToList();

        var primaryGuardians = await (
            from link in dbContext.StudentGuardianLinks.AsNoTracking()
            join guardian in dbContext.Guardians.AsNoTracking()
                on new { link.TenantId, Id = link.GuardianId } equals new { guardian.TenantId, guardian.Id }
            where link.TenantId == tenantId.Value && studentIds.Contains(link.StudentId)
            orderby guardian.FullName
            select new { link.StudentId, guardian.FullName }
        ).ToListAsync(cancellationToken);

        var primaryGuardianByStudent = primaryGuardians
            .GroupBy(x => x.StudentId)
            .ToDictionary(g => g.Key, g => g.First().FullName);

        var latestSections = await (
            from enrollment in dbContext.StudentEnrollments.AsNoTracking()
            join year in dbContext.AcademicYears.AsNoTracking()
                on new { enrollment.TenantId, Id = enrollment.AcademicYearId } equals new { year.TenantId, year.Id }
            join section in dbContext.SchoolSections.AsNoTracking()
                on new { enrollment.TenantId, Id = enrollment.SectionId } equals new { section.TenantId, section.Id }
            join grade in dbContext.GradeLevels.AsNoTracking()
                on new { section.TenantId, Id = section.GradeLevelId } equals new { grade.TenantId, grade.Id }
            where enrollment.TenantId == tenantId.Value && studentIds.Contains(enrollment.StudentId)
            orderby year.StartDate descending, enrollment.EnrolledAtUtc descending
            select new
            {
                enrollment.StudentId,
                Label = grade.DisplayName + " " + section.Code
            }
        ).ToListAsync(cancellationToken);

        var latestSectionByStudent = latestSections
            .GroupBy(x => x.StudentId)
            .ToDictionary(g => g.Key, g => g.First().Label);

        return matchedStudents
            .Select(s => new StudentQuickSearchItemDto(
                s.Id,
                s.StudentCode,
                $"{s.FirstName} {s.LastName}".Trim(),
                s.IsActive,
                primaryGuardianByStudent.GetValueOrDefault(s.Id),
                latestSectionByStudent.GetValueOrDefault(s.Id)))
            .ToList();
    }

    public async Task<Result<StudentDto>> CreateStudentAsync(
        Guid actorUserId,
        CreateStudentCommand command,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is null || scope.TenantId == Guid.Empty)
        {
            return Result.Failure<StudentDto>(Error.Forbidden(
                "Tenant.ContextRequired",
                "Esta operación requiere un contexto institucional activo."));
        }

        var tenantId = scope.TenantId.Value;
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantId, cancellationToken);
        var normalizedCode = command.StudentCode.Trim().ToUpperInvariant();

        var codeExists = await dbContext.Students
            .AnyAsync(s => s.TenantId == tenantId && s.StudentCode == normalizedCode, cancellationToken);

        if (codeExists)
        {
            return Result.Failure<StudentDto>(Error.Conflict(
                "Student.DuplicateCode",
                $"Ya existe un expediente estudiantil con la matrícula/código '{normalizedCode}' en esta institución."));
        }

        var sex = Enum.TryParse<BiologicalSex>(command.Sex, ignoreCase: true, out var parsedSex)
            ? parsedSex
            : BiologicalSex.Unspecified;

        var studentResult = StudentRecord.Create(
            tenantId,
            normalizedCode,
            command.FirstName,
            command.LastName,
            command.BirthDate,
            command.SigerdExternalId,
            sex,
            command.Nationality,
            command.BirthPlace,
            command.NationalIdNumber,
            command.BirthCertificateReference,
            command.Province,
            command.Municipality,
            command.Sector,
            command.StreetAddress);

        if (studentResult.IsFailure)
        {
            return Result.Failure<StudentDto>(studentResult.Error);
        }

        var student = studentResult.Value;
        dbContext.Students.Add(student);

        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId: tenantId,
            actorUserId: actorUserId,
            actorAccessType: scope.AccessType.ToString(),
            supportAccessGrantId: scope.SupportAccessGrantId,
            action: "student.created",
            resourceType: nameof(StudentRecord),
            resourceId: student.Id.ToString(),
            summary: $"Expediente estudiantil '{student.FirstName} {student.LastName}' ({student.StudentCode}) registrado."));

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return Result.Success(ToStudentDto(student, [], null));
    }

    public async Task<Result<StudentDto>> UpdateStudentAsync(
        Guid actorUserId,
        Guid studentId,
        UpdateStudentCommand command,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is null || scope.TenantId == Guid.Empty)
        {
            return Result.Failure<StudentDto>(Error.Forbidden(
                "Tenant.ContextRequired",
                "Esta operación requiere un contexto institucional activo."));
        }

        var tenantId = scope.TenantId.Value;
        var student = await dbContext.Students
            .SingleOrDefaultAsync(s => s.TenantId == tenantId && s.Id == studentId, cancellationToken);

        if (student is null)
        {
            return Result.Failure<StudentDto>(Error.NotFound(
                "Student.NotFound",
                "El expediente estudiantil no existe en esta institución."));
        }

        var sex = Enum.TryParse<BiologicalSex>(command.Sex, ignoreCase: true, out var parsedSex)
            ? parsedSex
            : student.Sex;

        var updateResult = student.UpdateProfile(
            command.FirstName,
            command.LastName,
            command.BirthDate,
            command.SigerdExternalId,
            sex,
            command.Nationality,
            command.BirthPlace,
            command.NationalIdNumber,
            command.BirthCertificateReference,
            command.Province,
            command.Municipality,
            command.Sector,
            command.StreetAddress);

        if (updateResult.IsFailure)
        {
            return Result.Failure<StudentDto>(updateResult.Error);
        }

        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId: tenantId,
            actorUserId: actorUserId,
            actorAccessType: scope.AccessType.ToString(),
            supportAccessGrantId: scope.SupportAccessGrantId,
            action: "student.updated",
            resourceType: nameof(StudentRecord),
            resourceId: student.Id.ToString(),
            summary: $"Expediente estudiantil '{student.FirstName} {student.LastName}' ({student.StudentCode}) actualizado."));

        await dbContext.SaveChangesAsync(cancellationToken);

        var refreshed = (await ListStudentsAsync(cancellationToken)).FirstOrDefault(s => s.Id == student.Id);
        return Result.Success(refreshed ?? ToStudentDto(student, [], null));
    }

    public async Task<Result<StudentHealthProfileDto>> GetHealthProfileAsync(
        Guid studentId,
        CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContextAccessor.Current.TenantId;
        if (tenantId is null || tenantId == Guid.Empty)
        {
            return Result.Failure<StudentHealthProfileDto>(Error.Forbidden(
                "Tenant.ContextRequired",
                "Esta operación requiere un contexto institucional activo."));
        }

        var exists = await dbContext.Students
            .AsNoTracking()
            .AnyAsync(s => s.TenantId == tenantId.Value && s.Id == studentId, cancellationToken);

        if (!exists)
        {
            return Result.Failure<StudentHealthProfileDto>(Error.NotFound(
                "Student.NotFound",
                "El expediente estudiantil no existe en esta institución."));
        }

        var profile = await dbContext.StudentHealthProfiles
            .AsNoTracking()
            .SingleOrDefaultAsync(p => p.TenantId == tenantId.Value && p.StudentId == studentId, cancellationToken);

        return Result.Success(profile is null
            ? new StudentHealthProfileDto(studentId, null, null, null, null, null, null, null, null, null, null)
            : new StudentHealthProfileDto(
                profile.StudentId,
                profile.BloodType,
                profile.InsuranceProvider,
                profile.InsurancePolicyNumber,
                profile.Allergies,
                profile.MedicalConditions,
                profile.SpecialEducationalNeeds,
                profile.EmergencyContactName,
                profile.EmergencyContactRelationship,
                profile.EmergencyContactPhone,
                profile.UpdatedAtUtc ?? profile.CreatedAtUtc));
    }

    public async Task<Result<StudentHealthProfileDto>> UpsertHealthProfileAsync(
        Guid actorUserId,
        Guid studentId,
        UpsertStudentHealthProfileCommand command,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is null || scope.TenantId == Guid.Empty)
        {
            return Result.Failure<StudentHealthProfileDto>(Error.Forbidden(
                "Tenant.ContextRequired",
                "Esta operación requiere un contexto institucional activo."));
        }

        var tenantId = scope.TenantId.Value;
        var exists = await dbContext.Students
            .AsNoTracking()
            .AnyAsync(s => s.TenantId == tenantId && s.Id == studentId, cancellationToken);

        if (!exists)
        {
            return Result.Failure<StudentHealthProfileDto>(Error.NotFound(
                "Student.NotFound",
                "El expediente estudiantil no existe en esta institución."));
        }

        var profile = await dbContext.StudentHealthProfiles
            .SingleOrDefaultAsync(p => p.TenantId == tenantId && p.StudentId == studentId, cancellationToken);

        if (profile is null)
        {
            var created = StudentHealthProfile.Create(
                tenantId,
                studentId,
                command.BloodType,
                command.InsuranceProvider,
                command.InsurancePolicyNumber,
                command.Allergies,
                command.MedicalConditions,
                command.SpecialEducationalNeeds,
                command.EmergencyContactName,
                command.EmergencyContactRelationship,
                command.EmergencyContactPhone);

            if (created.IsFailure)
            {
                return Result.Failure<StudentHealthProfileDto>(created.Error);
            }

            profile = created.Value;
            dbContext.StudentHealthProfiles.Add(profile);
        }
        else
        {
            profile.Update(
                command.BloodType,
                command.InsuranceProvider,
                command.InsurancePolicyNumber,
                command.Allergies,
                command.MedicalConditions,
                command.SpecialEducationalNeeds,
                command.EmergencyContactName,
                command.EmergencyContactRelationship,
                command.EmergencyContactPhone);
        }

        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId: tenantId,
            actorUserId: actorUserId,
            actorAccessType: scope.AccessType.ToString(),
            supportAccessGrantId: scope.SupportAccessGrantId,
            action: "student.health_profile.updated",
            resourceType: nameof(StudentHealthProfile),
            resourceId: studentId.ToString(),
            summary: "Perfil de salud y contacto de emergencia del estudiante actualizado."));

        await dbContext.SaveChangesAsync(cancellationToken);

        return Result.Success(new StudentHealthProfileDto(
            profile.StudentId,
            profile.BloodType,
            profile.InsuranceProvider,
            profile.InsurancePolicyNumber,
            profile.Allergies,
            profile.MedicalConditions,
            profile.SpecialEducationalNeeds,
            profile.EmergencyContactName,
            profile.EmergencyContactRelationship,
            profile.EmergencyContactPhone,
            profile.UpdatedAtUtc ?? profile.CreatedAtUtc));
    }

    public async Task<Result> DeactivateStudentAsync(
        Guid actorUserId,
        Guid studentId,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is null || scope.TenantId == Guid.Empty)
        {
            return Result.Failure(Error.Forbidden(
                "Tenant.ContextRequired",
                "Esta operación requiere un contexto institucional activo."));
        }

        var tenantId = scope.TenantId.Value;
        var student = await dbContext.Students
            .SingleOrDefaultAsync(s => s.TenantId == tenantId && s.Id == studentId, cancellationToken);

        if (student is null)
        {
            return Result.Failure(Error.NotFound(
                "Student.NotFound",
                "El expediente estudiantil solicitado no existe en esta institución."));
        }

        var deactivateResult = student.Deactivate();
        if (deactivateResult.IsFailure)
        {
            return deactivateResult;
        }

        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId: tenantId,
            actorUserId: actorUserId,
            actorAccessType: scope.AccessType.ToString(),
            supportAccessGrantId: scope.SupportAccessGrantId,
            action: "student.deactivated",
            resourceType: nameof(StudentRecord),
            resourceId: student.Id.ToString(),
            summary: $"Expediente estudiantil '{student.StudentCode}' desactivado."));

        await dbContext.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result> ActivateStudentAsync(
        Guid actorUserId,
        Guid studentId,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is null || scope.TenantId == Guid.Empty)
        {
            return Result.Failure(Error.Forbidden(
                "Tenant.ContextRequired",
                "Esta operación requiere un contexto institucional activo."));
        }

        var tenantId = scope.TenantId.Value;
        var student = await dbContext.Students
            .SingleOrDefaultAsync(s => s.TenantId == tenantId && s.Id == studentId, cancellationToken);

        if (student is null)
        {
            return Result.Failure(Error.NotFound(
                "Student.NotFound",
                "El expediente estudiantil solicitado no existe en esta institución."));
        }

        var activateResult = student.Activate();
        if (activateResult.IsFailure)
        {
            return activateResult;
        }

        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId: tenantId,
            actorUserId: actorUserId,
            actorAccessType: scope.AccessType.ToString(),
            supportAccessGrantId: scope.SupportAccessGrantId,
            action: "student.activated",
            resourceType: nameof(StudentRecord),
            resourceId: student.Id.ToString(),
            summary: $"Expediente estudiantil '{student.StudentCode}' reactivado."));

        await dbContext.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<IReadOnlyList<GuardianDto>> ListGuardiansAsync(
        CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContextAccessor.Current.TenantId;
        if (tenantId is null || tenantId == Guid.Empty)
        {
            return [];
        }

        var guardians = await dbContext.Guardians
            .AsNoTracking()
            .Where(g => g.TenantId == tenantId.Value)
            .OrderBy(g => g.FullName)
            .ToListAsync(cancellationToken);

        var linkCounts = await dbContext.StudentGuardianLinks
            .AsNoTracking()
            .Where(l => l.TenantId == tenantId.Value)
            .GroupBy(l => l.GuardianId)
            .Select(g => new { GuardianId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.GuardianId, x => x.Count, cancellationToken);

        return guardians
            .Select(g => ToGuardianDto(g, linkCounts.GetValueOrDefault(g.Id, 0)))
            .ToList();
    }

    public async Task<Result<GuardianDto>> CreateGuardianAsync(
        Guid actorUserId,
        CreateGuardianCommand command,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is null || scope.TenantId == Guid.Empty)
        {
            return Result.Failure<GuardianDto>(Error.Forbidden(
                "Tenant.ContextRequired",
                "Esta operación requiere un contexto institucional activo."));
        }

        var tenantId = scope.TenantId.Value;
        var normalizedEmail = string.IsNullOrWhiteSpace(command.Email)
            ? null
            : command.Email.Trim().ToLowerInvariant();
        var normalizedNationalId = string.IsNullOrWhiteSpace(command.NationalIdNumber)
            ? null
            : command.NationalIdNumber.Trim();

        if (normalizedEmail is not null)
        {
            var emailExists = await dbContext.Guardians
                .AnyAsync(g => g.TenantId == tenantId && g.Email == normalizedEmail, cancellationToken);

            if (emailExists)
            {
                return Result.Failure<GuardianDto>(Error.Conflict(
                    "Guardian.DuplicateEmail",
                    $"Ya existe un responsable familiar registrado con el correo '{normalizedEmail}' en esta institución."));
            }
        }

        if (normalizedNationalId is not null)
        {
            var idExists = await dbContext.Guardians
                .AnyAsync(g => g.TenantId == tenantId && g.NationalIdNumber == normalizedNationalId, cancellationToken);

            if (idExists)
            {
                return Result.Failure<GuardianDto>(Error.Conflict(
                    "Guardian.DuplicateNationalId",
                    $"Ya existe un responsable familiar registrado con la cédula/documento '{normalizedNationalId}' en esta institución."));
            }
        }

        Guid? existingUserAccountId = null;
        if (normalizedEmail is not null)
        {
            existingUserAccountId = await dbContext.Users
                .AsNoTracking()
                .Where(u => u.Email == normalizedEmail)
                .Select(u => (Guid?)u.Id)
                .SingleOrDefaultAsync(cancellationToken);
        }

        var guardianResult = Guardian.Create(
            tenantId,
            command.FullName,
            normalizedEmail,
            command.PhoneNumber,
            existingUserAccountId,
            normalizedNationalId,
            command.SecondaryPhoneNumber,
            command.Occupation,
            command.Workplace);

        if (guardianResult.IsFailure)
        {
            return Result.Failure<GuardianDto>(guardianResult.Error);
        }

        var guardian = guardianResult.Value;
        dbContext.Guardians.Add(guardian);

        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId: tenantId,
            actorUserId: actorUserId,
            actorAccessType: scope.AccessType.ToString(),
            supportAccessGrantId: scope.SupportAccessGrantId,
            action: "guardian.created",
            resourceType: nameof(Guardian),
            resourceId: guardian.Id.ToString(),
            summary: $"Responsable familiar '{guardian.FullName}' registrado."));

        await dbContext.SaveChangesAsync(cancellationToken);

        return Result.Success(ToGuardianDto(guardian, 0));
    }

    public async Task<Result<GuardianDto>> UpdateGuardianAsync(
        Guid actorUserId,
        Guid guardianId,
        UpdateGuardianCommand command,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is null || scope.TenantId == Guid.Empty)
        {
            return Result.Failure<GuardianDto>(Error.Forbidden(
                "Tenant.ContextRequired",
                "Esta operación requiere un contexto institucional activo."));
        }

        var tenantId = scope.TenantId.Value;
        var guardian = await dbContext.Guardians
            .SingleOrDefaultAsync(g => g.TenantId == tenantId && g.Id == guardianId, cancellationToken);

        if (guardian is null)
        {
            return Result.Failure<GuardianDto>(Error.NotFound(
                "Guardian.NotFound",
                "El responsable familiar no existe en esta institución."));
        }

        var normalizedEmail = string.IsNullOrWhiteSpace(command.Email)
            ? null
            : command.Email.Trim().ToLowerInvariant();
        var normalizedNationalId = string.IsNullOrWhiteSpace(command.NationalIdNumber)
            ? null
            : command.NationalIdNumber.Trim();

        if (normalizedEmail is not null)
        {
            var emailExists = await dbContext.Guardians
                .AnyAsync(g => g.TenantId == tenantId && g.Id != guardianId && g.Email == normalizedEmail, cancellationToken);

            if (emailExists)
            {
                return Result.Failure<GuardianDto>(Error.Conflict(
                    "Guardian.DuplicateEmail",
                    $"Ya existe otro responsable familiar con el correo '{normalizedEmail}'."));
            }
        }

        if (normalizedNationalId is not null)
        {
            var idExists = await dbContext.Guardians
                .AnyAsync(g => g.TenantId == tenantId && g.Id != guardianId && g.NationalIdNumber == normalizedNationalId, cancellationToken);

            if (idExists)
            {
                return Result.Failure<GuardianDto>(Error.Conflict(
                    "Guardian.DuplicateNationalId",
                    $"Ya existe otro responsable familiar con la cédula/documento '{normalizedNationalId}'."));
            }
        }

        var updateResult = guardian.Update(
            command.FullName,
            normalizedEmail,
            command.PhoneNumber,
            normalizedNationalId,
            command.SecondaryPhoneNumber,
            command.Occupation,
            command.Workplace);

        if (updateResult.IsFailure)
        {
            return Result.Failure<GuardianDto>(updateResult.Error);
        }

        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId: tenantId,
            actorUserId: actorUserId,
            actorAccessType: scope.AccessType.ToString(),
            supportAccessGrantId: scope.SupportAccessGrantId,
            action: "guardian.updated",
            resourceType: nameof(Guardian),
            resourceId: guardian.Id.ToString(),
            summary: $"Responsable familiar '{guardian.FullName}' actualizado."));

        await dbContext.SaveChangesAsync(cancellationToken);

        var linkCount = await dbContext.StudentGuardianLinks
            .AsNoTracking()
            .CountAsync(l => l.TenantId == tenantId && l.GuardianId == guardianId, cancellationToken);

        return Result.Success(ToGuardianDto(guardian, linkCount));
    }

    private static StudentDto ToStudentDto(
        StudentRecord s,
        IReadOnlyList<StudentGuardianSummaryDto> guardians,
        StudentEnrollmentSummaryDto? latestEnrollment) =>
        new(
            s.Id,
            s.StudentCode,
            s.FirstName,
            s.LastName,
            $"{s.FirstName} {s.LastName}",
            s.BirthDate,
            s.SigerdExternalId,
            s.IsActive,
            guardians,
            latestEnrollment,
            s.CreatedAtUtc,
            s.Sex.ToString(),
            s.Nationality,
            s.BirthPlace,
            s.NationalIdNumber,
            s.BirthCertificateReference,
            s.Province,
            s.Municipality,
            s.Sector,
            s.StreetAddress);

    private static GuardianDto ToGuardianDto(Guardian g, int linkedStudentsCount) =>
        new(
            g.Id,
            g.FullName,
            g.Email,
            g.PhoneNumber,
            g.UserAccountId,
            linkedStudentsCount,
            g.CreatedAtUtc,
            g.NationalIdNumber,
            g.SecondaryPhoneNumber,
            g.Occupation,
            g.Workplace);

    public async Task<Result> UnlinkGuardianAsync(
        Guid actorUserId,
        Guid studentId,
        Guid guardianId,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.ExecutionMode != DatabaseExecutionMode.Tenant ||
            scope.TenantId is null || scope.TenantId == Guid.Empty)
        {
            return Result.Failure(Error.Forbidden(
                "Tenant.ContextRequired",
                "Esta operación requiere un contexto institucional activo."));
        }

        var tenantId = scope.TenantId.Value;
        var link = await dbContext.StudentGuardianLinks
            .SingleOrDefaultAsync(
                l => l.TenantId == tenantId &&
                     l.StudentId == studentId &&
                     l.GuardianId == guardianId,
                cancellationToken);

        if (link is null)
        {
            return Result.Failure(Error.NotFound(
                "StudentGuardian.NotFound",
                "El vínculo del responsable con el estudiante no existe en esta institución."));
        }

        dbContext.StudentGuardianLinks.Remove(link);
        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId: tenantId,
            actorUserId: actorUserId,
            actorAccessType: scope.AccessType.ToString(),
            supportAccessGrantId: scope.SupportAccessGrantId,
            action: "student.guardian_unlinked",
            resourceType: nameof(StudentGuardianLink),
            resourceId: link.Id.ToString(),
            summary: "Responsable desvinculado del expediente estudiantil.",
            metadata: new Dictionary<string, string?>
            {
                ["studentId"] = studentId.ToString(),
                ["guardianId"] = guardianId.ToString()
            }));

        await dbContext.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result<StudentGuardianSummaryDto>> LinkGuardianAsync(
        Guid actorUserId,
        LinkStudentGuardianCommand command,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is null || scope.TenantId == Guid.Empty)
        {
            return Result.Failure<StudentGuardianSummaryDto>(Error.Forbidden(
                "Tenant.ContextRequired",
                "Esta operación requiere un contexto institucional activo."));
        }

        var tenantId = scope.TenantId.Value;

        var student = await dbContext.Students
            .AsNoTracking()
            .SingleOrDefaultAsync(s => s.TenantId == tenantId && s.Id == command.StudentId, cancellationToken);

        if (student is null)
        {
            return Result.Failure<StudentGuardianSummaryDto>(Error.NotFound(
                "Student.NotFound",
                "El estudiante seleccionado no existe en esta institución."));
        }

        var guardian = await dbContext.Guardians
            .AsNoTracking()
            .SingleOrDefaultAsync(g => g.TenantId == tenantId && g.Id == command.GuardianId, cancellationToken);

        if (guardian is null)
        {
            return Result.Failure<StudentGuardianSummaryDto>(Error.NotFound(
                "Guardian.NotFound",
                "El responsable familiar seleccionado no existe en esta institución."));
        }

        var alreadyLinked = await dbContext.StudentGuardianLinks
            .AnyAsync(
                l => l.TenantId == tenantId &&
                     l.StudentId == command.StudentId &&
                     l.GuardianId == command.GuardianId,
                cancellationToken);

        if (alreadyLinked)
        {
            return Result.Failure<StudentGuardianSummaryDto>(Error.Conflict(
                "StudentGuardian.DuplicateLink",
                "Este responsable familiar ya se encuentra vinculado al estudiante."));
        }

        var linkResult = StudentGuardianLink.Create(
            tenantId,
            command.StudentId,
            command.GuardianId,
            command.RelationshipType,
            command.HasAcademicAccess,
            command.HasFinancialResponsibility,
            command.HasPickupAuthorization);

        if (linkResult.IsFailure)
        {
            return Result.Failure<StudentGuardianSummaryDto>(linkResult.Error);
        }

        var link = linkResult.Value;
        dbContext.StudentGuardianLinks.Add(link);

        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId: tenantId,
            actorUserId: actorUserId,
            actorAccessType: scope.AccessType.ToString(),
            supportAccessGrantId: scope.SupportAccessGrantId,
            action: "student.guardian_linked",
            resourceType: nameof(StudentGuardianLink),
            resourceId: link.Id.ToString(),
            summary: $"Responsable '{guardian.FullName}' vinculado al estudiante '{student.StudentCode}' como {link.RelationshipType}."));

        await dbContext.SaveChangesAsync(cancellationToken);

        return Result.Success(new StudentGuardianSummaryDto(
            link.Id,
            guardian.Id,
            guardian.FullName,
            guardian.Email,
            guardian.PhoneNumber,
            link.RelationshipType,
            link.HasAcademicAccess,
            link.HasFinancialResponsibility,
            link.HasPickupAuthorization));
    }
}
