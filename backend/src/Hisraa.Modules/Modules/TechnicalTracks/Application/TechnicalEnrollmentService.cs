using Hisraa.Modules.Common.Persistence;
using Hisraa.Modules.Modules.Academic.Domain;
using Hisraa.Modules.Modules.Audit.Domain;
using Hisraa.Modules.Modules.Enrollments.Domain;
using Hisraa.Modules.Modules.Entitlements.Contracts;
using Hisraa.Modules.Modules.TechnicalTracks.Contracts;
using Hisraa.SharedKernel.Results;
using Hisraa.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;

namespace Hisraa.Modules.Modules.TechnicalTracks.Application;

/// <summary>
/// Técnica de cada estudiante. Se guarda en su matrícula del año y el cupo se cuenta por técnica, grado y año,
/// siempre bajo el bloqueo del colegio para que dos personas no ocupen a la vez el último lugar.
/// </summary>
internal sealed class TechnicalEnrollmentService(
    ApplicationDbContext dbContext,
    ITenantContextAccessor tenantContextAccessor,
    IEntitlementService entitlementService) : ITechnicalEnrollmentService
{
    public const int MaxPageSize = 50;

    /// <summary>Una matrícula retirada o trasladada fuera del colegio deja libre su lugar en la técnica.</summary>
    internal static readonly EnrollmentStatus[] FreeSeatStatuses = [EnrollmentStatus.Withdrawn, EnrollmentStatus.Transferred];

    public async Task<Result<IReadOnlyList<TechnicalTrackAvailabilityDto>>> GetAvailabilityAsync(
        Guid academicYearId,
        Guid gradeLevelId,
        CancellationToken cancellationToken = default)
    {
        if (tenantContextAccessor.Current.TenantId is not Guid tenantId)
        {
            return Result.Failure<IReadOnlyList<TechnicalTrackAvailabilityDto>>(TenantRequired());
        }

        var tracks = await dbContext.TechnicalTracks.AsNoTracking()
            .Where(t => t.TenantId == tenantId && t.IsActive)
            .OrderBy(t => t.Name).ThenBy(t => t.Code)
            .Select(t => new { t.Id, t.Code, t.Name, t.Capacity })
            .ToListAsync(cancellationToken);
        var counts = await CountOccupiedAsync(tenantId, academicYearId, gradeLevelId, null, cancellationToken);
        var planned = await dbContext.TechnicalTrackSubjects.AsNoTracking()
            .Where(p => p.TenantId == tenantId && p.GradeLevelId == gradeLevelId)
            .Select(p => p.TechnicalTrackId).Distinct()
            .ToListAsync(cancellationToken);

        return Result.Success<IReadOnlyList<TechnicalTrackAvailabilityDto>>(tracks
            .Select(t =>
            {
                var enrolled = counts.GetValueOrDefault(t.Id);
                return new TechnicalTrackAvailabilityDto(t.Id, t.Code, t.Name, t.Capacity, enrolled,
                    t.Capacity is int capacity ? Math.Max(0, capacity - enrolled) : null, planned.Contains(t.Id));
            })
            .ToList());
    }

    public async Task<Result<StudentsWithoutTechnicalTrackPageDto>> ListStudentsWithoutTrackAsync(
        Guid academicYearId,
        int page,
        int pageSize,
        CancellationToken cancellationToken = default)
    {
        if (page < 1 || pageSize < 1 || pageSize > MaxPageSize)
        {
            return Result.Failure<StudentsWithoutTechnicalTrackPageDto>(Error.Validation(
                "TechnicalEnrollment.InvalidQuery",
                "Revise la paginación."));
        }

        if (tenantContextAccessor.Current.TenantId is not Guid tenantId)
        {
            return Result.Failure<StudentsWithoutTechnicalTrackPageDto>(TenantRequired());
        }

        var query =
            from enrollment in dbContext.StudentEnrollments.AsNoTracking()
            join student in dbContext.Students.AsNoTracking()
                on new { enrollment.TenantId, Id = enrollment.StudentId } equals new { student.TenantId, student.Id }
            join section in dbContext.SchoolSections.AsNoTracking()
                on new { enrollment.TenantId, Id = enrollment.SectionId } equals new { section.TenantId, section.Id }
            join grade in dbContext.GradeLevels.AsNoTracking()
                on new { section.TenantId, Id = section.GradeLevelId } equals new { grade.TenantId, grade.Id }
            where enrollment.TenantId == tenantId &&
                  enrollment.AcademicYearId == academicYearId &&
                  enrollment.TechnicalTrackId == null &&
                  !FreeSeatStatuses.Contains(enrollment.Status) &&
                  grade.Modality == SecondaryModality.TechnicalProfessional
            select new { enrollment, student, section, grade };

        var total = await query.CountAsync(cancellationToken);
        var items = await query
            .OrderBy(x => x.grade.OfficialGradeNumber).ThenBy(x => x.section.Code)
            .ThenBy(x => x.student.LastName).ThenBy(x => x.student.FirstName).ThenBy(x => x.enrollment.Id)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(x => new StudentWithoutTechnicalTrackDto(
                x.enrollment.Id,
                x.student.Id,
                x.student.StudentCode,
                x.student.FirstName + " " + x.student.LastName,
                x.grade.Id,
                x.grade.DisplayName,
                x.section.Code,
                x.enrollment.Status.ToString()))
            .ToListAsync(cancellationToken);

        return Result.Success(new StudentsWithoutTechnicalTrackPageDto(total, page, pageSize, items));
    }

    public async Task<Result<EnrollmentTechnicalTrackDto>> AssignAsync(
        Guid actorUserId,
        Guid enrollmentId,
        Guid? technicalTrackId,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.ExecutionMode != DatabaseExecutionMode.Tenant || scope.TenantId is not Guid tenantId || scope.UserId != actorUserId)
        {
            return Result.Failure<EnrollmentTechnicalTrackDto>(TenantRequired());
        }

        var trackId = technicalTrackId == Guid.Empty ? null : technicalTrackId;
        await using var tx = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantId, cancellationToken);

        var tracked = await dbContext.StudentEnrollments
            .SingleOrDefaultAsync(e => e.TenantId == tenantId && e.Id == enrollmentId, cancellationToken);
        var context = tracked is null ? null : await (
            from student in dbContext.Students.AsNoTracking()
            from section in dbContext.SchoolSections.AsNoTracking()
            from year in dbContext.AcademicYears.AsNoTracking()
            where student.TenantId == tenantId && student.Id == tracked.StudentId &&
                  section.TenantId == tenantId && section.Id == tracked.SectionId &&
                  year.TenantId == tenantId && year.Id == tracked.AcademicYearId
            select new { student.StudentCode, section.GradeLevelId, year.IsClosed })
            .SingleOrDefaultAsync(cancellationToken);
        if (tracked is null || context is null)
        {
            return Result.Failure<EnrollmentTechnicalTrackDto>(Error.NotFound(
                "Enrollment.NotFound",
                "La matrícula indicada no existe en esta institución."));
        }

        if (context.IsClosed)
        {
            return Result.Failure<EnrollmentTechnicalTrackDto>(Error.Conflict(
                "AcademicYear.Closed",
                "No se puede cambiar la técnica en un año escolar cerrado."));
        }

        if (FreeSeatStatuses.Contains(tracked.Status))
        {
            return Result.Failure<EnrollmentTechnicalTrackDto>(Error.Conflict(
                "TechnicalEnrollment.EnrollmentInactive",
                "La matrícula está retirada o trasladada; no se le puede registrar una técnica."));
        }

        if (trackId is Guid newTrackId)
        {
            var valid = await ValidateAssignmentAsync(tenantId, tracked.AcademicYearId, context.GradeLevelId,
                newTrackId, tracked.Id, cancellationToken);
            if (valid.IsFailure)
            {
                return Result.Failure<EnrollmentTechnicalTrackDto>(valid.Error);
            }
        }
        else
        {
            var canWrite = await entitlementService.EnsureCanWriteAsync("technical", cancellationToken);
            if (canWrite.IsFailure)
            {
                return Result.Failure<EnrollmentTechnicalTrackDto>(canWrite.Error);
            }
        }

        var previousTrackId = tracked.TechnicalTrackId;
        var changed = tracked.SetTechnicalTrack(trackId);
        if (changed.IsFailure)
        {
            return Result.Failure<EnrollmentTechnicalTrackDto>(changed.Error);
        }

        var names = await dbContext.TechnicalTracks.AsNoTracking()
            .Where(t => t.TenantId == tenantId && (t.Id == trackId || t.Id == previousTrackId))
            .ToDictionaryAsync(t => t.Id, t => t.Name, cancellationToken);
        var newName = trackId is Guid id ? names.GetValueOrDefault(id) : null;
        var summary = (previousTrackId, trackId) switch
        {
            (null, not null) => $"Técnica '{newName}' registrada al estudiante '{context.StudentCode}'.",
            (not null, null) => $"Técnica '{names.GetValueOrDefault(previousTrackId.Value)}' retirada al estudiante '{context.StudentCode}'.",
            _ => $"Técnica del estudiante '{context.StudentCode}' cambiada de '{names.GetValueOrDefault(previousTrackId!.Value)}' a '{newName}'."
        };
        dbContext.AuditLogs.Add(AuditLogEntry.Create(tenantId, actorUserId, scope.AccessType.ToString(), scope.SupportAccessGrantId,
            "technical.enrollment_track_changed", nameof(StudentEnrollment), tracked.Id.ToString(), summary));
        await dbContext.SaveChangesAsync(cancellationToken);
        await tx.CommitAsync(cancellationToken);

        return Result.Success(new EnrollmentTechnicalTrackDto(tracked.Id, trackId, newName));
    }

    public async Task<Result> ValidateAssignmentAsync(
        Guid tenantId,
        Guid academicYearId,
        Guid gradeLevelId,
        Guid technicalTrackId,
        Guid? exceptEnrollmentId,
        CancellationToken cancellationToken = default)
    {
        var canWrite = await entitlementService.EnsureCanWriteAsync("technical", cancellationToken);
        if (canWrite.IsFailure)
        {
            return canWrite;
        }

        var grade = await dbContext.GradeLevels.AsNoTracking()
            .Where(g => g.TenantId == tenantId && g.Id == gradeLevelId)
            .Select(g => new { g.DisplayName, g.Modality })
            .SingleOrDefaultAsync(cancellationToken);
        if (grade is null || grade.Modality != SecondaryModality.TechnicalProfessional)
        {
            return Result.Failure(Error.Validation(
                "TechnicalEnrollment.GradeNotTechnical",
                $"{grade?.DisplayName ?? "Este grado"} no es de modalidad Técnico-Profesional; sus estudiantes no llevan técnica."));
        }

        var track = await dbContext.TechnicalTracks.AsNoTracking()
            .Where(t => t.TenantId == tenantId && t.Id == technicalTrackId)
            .Select(t => new { t.Name, t.Capacity, t.IsActive })
            .SingleOrDefaultAsync(cancellationToken);
        if (track is null)
        {
            return Result.Failure(Error.NotFound("TechnicalTrack.NotFound", "La técnica no existe en este colegio."));
        }

        if (!track.IsActive)
        {
            return Result.Failure(Error.Validation(
                "TechnicalEnrollment.TrackInactive",
                $"La técnica '{track.Name}' está inactiva; actívala para registrar estudiantes."));
        }

        if (track.Capacity is int capacity)
        {
            var counts = await CountOccupiedAsync(tenantId, academicYearId, gradeLevelId, exceptEnrollmentId, cancellationToken);
            if (counts.GetValueOrDefault(technicalTrackId) >= capacity)
            {
                return Result.Failure(Error.Conflict(
                    "TechnicalEnrollment.CapacityExceeded",
                    $"La técnica '{track.Name}' ya completó su cupo de {capacity} en {grade.DisplayName}. Elige otra técnica."));
            }
        }

        return Result.Success();
    }

    /// <summary>Lugares ocupados por técnica en un grado y año (las matrículas retiradas o trasladadas no cuentan).</summary>
    private Task<Dictionary<Guid, int>> CountOccupiedAsync(
        Guid tenantId,
        Guid academicYearId,
        Guid gradeLevelId,
        Guid? exceptEnrollmentId,
        CancellationToken cancellationToken) =>
        (from enrollment in dbContext.StudentEnrollments.AsNoTracking()
         join section in dbContext.SchoolSections.AsNoTracking()
             on new { enrollment.TenantId, Id = enrollment.SectionId } equals new { section.TenantId, section.Id }
         where enrollment.TenantId == tenantId &&
               enrollment.AcademicYearId == academicYearId &&
               section.GradeLevelId == gradeLevelId &&
               enrollment.TechnicalTrackId != null &&
               !FreeSeatStatuses.Contains(enrollment.Status) &&
               (exceptEnrollmentId == null || enrollment.Id != exceptEnrollmentId)
         group enrollment by enrollment.TechnicalTrackId!.Value into g
         select new { TrackId = g.Key, Count = g.Count() })
        .ToDictionaryAsync(x => x.TrackId, x => x.Count, cancellationToken);

    private static Error TenantRequired() =>
        Error.Forbidden("Tenant.Required", "Se requiere un colegio y un actor activos.");
}
