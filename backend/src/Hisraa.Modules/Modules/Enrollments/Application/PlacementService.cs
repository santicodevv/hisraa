using Hisraa.Modules.Common.Persistence;
using Hisraa.Modules.Modules.Academic.Domain;
using Hisraa.Modules.Modules.Audit.Domain;
using Hisraa.Modules.Modules.Enrollments.Contracts;
using Hisraa.Modules.Modules.Enrollments.Domain;
using Hisraa.Modules.Modules.Entitlements.Contracts;
using Hisraa.Modules.Modules.Students.Domain;
using Hisraa.SharedKernel.Results;
using Hisraa.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;

namespace Hisraa.Modules.Modules.Enrollments.Application;

/// <summary>
/// Ubicación en cursos (fase 4): asigna a una sección del año a los estudiantes reinscritos y a los inscritos
/// aceptados que aún no tienen matrícula en ese año. Respeta el grado decidido y los cupos de cada sección.
/// Con el módulo de técnicas activo, el reinscrito conserva la técnica de su año anterior (la técnica no cambia
/// de 4.º a 6.º); ese arrastre no se frena por cupo porque el lugar ya era suyo.
/// </summary>
internal sealed class PlacementService(
    ApplicationDbContext dbContext,
    ITenantContextAccessor tenantContextAccessor,
    IEntitlementService entitlementService) : IPlacementService
{
    public async Task<Result<PlacementOverviewDto>> GetOverviewAsync(Guid academicYearId, CancellationToken cancellationToken = default)
    {
        if (RequireTenant() is not { } tenantId)
        {
            return Result.Failure<PlacementOverviewDto>(TenantRequired());
        }

        var overview = await BuildOverviewAsync(tenantId, academicYearId, cancellationToken);
        return overview is null
            ? Result.Failure<PlacementOverviewDto>(InvalidYear())
            : Result.Success(overview);
    }

    public async Task<Result<PlaceStudentsResultDto>> PlaceAsync(Guid actorUserId, Guid academicYearId, IReadOnlyList<PlacementItemCommand> items,
        CancellationToken cancellationToken = default)
    {
        if (RequireTenant() is not { } tenantId)
        {
            return Result.Failure<PlaceStudentsResultDto>(TenantRequired());
        }

        if (items.Count == 0 || items.Count > 1000 || items.Select(x => x.StudentId).Distinct().Count() != items.Count)
        {
            return Result.Failure<PlaceStudentsResultDto>(Error.Validation("Placement.InvalidBatch", "Incluye entre 1 y 1000 estudiantes, sin repetirlos."));
        }

        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantId, cancellationToken);

        var overview = await BuildOverviewAsync(tenantId, academicYearId, cancellationToken);
        if (overview is null)
        {
            return Result.Failure<PlaceStudentsResultDto>(InvalidYear());
        }

        if (overview.IsClosed)
        {
            return Result.Failure<PlaceStudentsResultDto>(Error.Conflict("AcademicYear.Closed", "No se pueden ubicar estudiantes en un año escolar cerrado."));
        }

        var candidates = overview.Candidates.ToDictionary(x => x.StudentId);
        var sections = overview.Sections.ToDictionary(x => x.SectionId);
        var occupancy = overview.Sections.ToDictionary(x => x.SectionId, x => x.ActiveCount);
        var scope = tenantContextAccessor.Current;

        foreach (var item in items)
        {
            if (!candidates.TryGetValue(item.StudentId, out var candidate))
            {
                return Result.Failure<PlaceStudentsResultDto>(Error.Validation("Placement.NotCandidate",
                    "Uno o más estudiantes no están reinscritos ni aceptados para este año, o ya tienen sección."));
            }

            if (!sections.TryGetValue(item.SectionId, out var section))
            {
                return Result.Failure<PlaceStudentsResultDto>(Error.Validation("Placement.InvalidSection", "Una o más secciones no pertenecen a este año escolar."));
            }

            if (section.GradeLevelId != candidate.GradeLevelId)
            {
                return Result.Failure<PlaceStudentsResultDto>(Error.Validation("Placement.GradeMismatch",
                    $"{candidate.StudentFullName} va a {candidate.GradeLevelName}; elige una sección de ese grado."));
            }

            if (occupancy[section.SectionId] >= section.Capacity)
            {
                return Result.Failure<PlaceStudentsResultDto>(Error.Conflict("Enrollment.SectionCapacityExceeded",
                    $"La sección {section.GradeLevelName} {section.SectionCode} no tiene cupos suficientes (capacidad {section.Capacity})."));
            }

            occupancy[section.SectionId]++;
            var created = StudentEnrollment.Create(tenantId, candidate.StudentId, academicYearId, section.SectionId,
                candidate.Source == "Admission" ? EnrollmentAdmissionType.NewAdmission : EnrollmentAdmissionType.Returning,
                candidate.IsRepeatingGrade, previousSchoolName: candidate.PreviousSchoolName,
                technicalTrackId: candidate.TechnicalTrackId);
            if (created.IsFailure)
            {
                return Result.Failure<PlaceStudentsResultDto>(created.Error);
            }

            dbContext.StudentEnrollments.Add(created.Value);
            dbContext.AuditLogs.Add(AuditLogEntry.Create(
                tenantId: tenantId,
                actorUserId: actorUserId,
                actorAccessType: scope.AccessType.ToString(),
                supportAccessGrantId: scope.SupportAccessGrantId,
                action: "enrollment.placed",
                resourceType: nameof(StudentEnrollment),
                resourceId: created.Value.Id.ToString(),
                summary: $"Estudiante '{candidate.StudentCode}' ubicado en {section.GradeLevelName} {section.SectionCode} (Año {overview.AcademicYearCode})."));
        }

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        var refreshed = await BuildOverviewAsync(tenantId, academicYearId, cancellationToken);
        return Result.Success(new PlaceStudentsResultDto(items.Count, refreshed!));
    }

    private async Task<PlacementOverviewDto?> BuildOverviewAsync(Guid tenantId, Guid academicYearId, CancellationToken cancellationToken)
    {
        var year = await dbContext.AcademicYears.AsNoTracking()
            .FirstOrDefaultAsync(y => y.TenantId == tenantId && y.Id == academicYearId, cancellationToken);
        if (year is null)
        {
            return null;
        }

        var enrolled = await dbContext.StudentEnrollments.AsNoTracking()
            .Where(e => e.TenantId == tenantId && e.AcademicYearId == academicYearId)
            .Select(e => e.StudentId).ToListAsync(cancellationToken);
        var enrolledSet = enrolled.ToHashSet();
        var grades = await dbContext.GradeLevels.AsNoTracking().Where(g => g.TenantId == tenantId)
            .ToDictionaryAsync(g => g.Id, cancellationToken);

        var reinscribed = await (
            from r in dbContext.StudentReinscriptions.AsNoTracking()
            join s in dbContext.Students.AsNoTracking() on r.StudentId equals s.Id
            where r.TenantId == tenantId && r.TargetAcademicYearId == academicYearId
                  && r.Status == ReinscriptionStatus.Reinscribed && r.TargetGradeLevelId != null && s.IsActive
            select new { r.StudentId, r.SourceEnrollmentId, s.StudentCode, s.FirstName, s.LastName, GradeId = r.TargetGradeLevelId!.Value, r.FinalResult })
            .ToListAsync(cancellationToken);
        var admitted = await (
            from a in dbContext.AdmissionApplications.AsNoTracking()
            join s in dbContext.Students.AsNoTracking() on a.StudentId equals s.Id
            where a.TenantId == tenantId && a.AcademicYearId == academicYearId
                  && a.Status == AdmissionApplicationStatus.Accepted && s.IsActive
            select new { StudentId = s.Id, s.StudentCode, s.FirstName, s.LastName, GradeId = a.RequestedGradeLevelId, a.PreviousSchoolName })
            .ToListAsync(cancellationToken);

        var carried = await CarriedTechnicalTracksAsync(tenantId, reinscribed.Select(x => x.SourceEnrollmentId).ToList(), cancellationToken);
        var candidates = reinscribed
            .Where(x => !enrolledSet.Contains(x.StudentId))
            .Select(x =>
            {
                var track = grades.GetValueOrDefault(x.GradeId)?.Modality == SecondaryModality.TechnicalProfessional
                    ? carried?.Tracks.GetValueOrDefault(x.SourceEnrollmentId)
                    : null;
                return new PlacementCandidateDto(x.StudentId, x.StudentCode, $"{x.FirstName} {x.LastName}", "Reinscription",
                    x.GradeId, grades.GetValueOrDefault(x.GradeId)?.DisplayName ?? "", x.FinalResult == PromotionResult.Repeats,
                    x.FinalResult.ToString(), null, track?.Id, track?.Name,
                    track is not null && !carried!.Plans.Contains((track.Id, x.GradeId)));
            })
            .Concat(admitted
                .Where(x => !enrolledSet.Contains(x.StudentId))
                .Select(x => new PlacementCandidateDto(x.StudentId, x.StudentCode, $"{x.FirstName} {x.LastName}", "Admission",
                    x.GradeId, grades.GetValueOrDefault(x.GradeId)?.DisplayName ?? "", false, null, x.PreviousSchoolName)))
            .GroupBy(x => x.StudentId).Select(g => g.First())
            .OrderBy(x => grades.GetValueOrDefault(x.GradeLevelId)?.OfficialGradeNumber ?? 0)
            .ThenBy(x => x.StudentFullName)
            .ToList();

        var sections = await dbContext.SchoolSections.AsNoTracking()
            .Where(s => s.TenantId == tenantId && s.AcademicYearId == academicYearId)
            .Select(s => new
            {
                s.Id,
                s.Code,
                s.GradeLevelId,
                s.Shift,
                s.Capacity,
                Active = dbContext.StudentEnrollments.Count(e => e.TenantId == tenantId && e.SectionId == s.Id && e.Status == EnrollmentStatus.Active)
            }).ToListAsync(cancellationToken);
        var sectionDtos = sections
            .OrderBy(s => grades.GetValueOrDefault(s.GradeLevelId)?.OfficialGradeNumber ?? 0).ThenBy(s => s.Code)
            .Select(s => new PlacementSectionDto(s.Id, s.Code, s.GradeLevelId, grades.GetValueOrDefault(s.GradeLevelId)?.DisplayName ?? "",
                s.Shift.ToString(), s.Capacity, s.Active))
            .ToList();

        return new PlacementOverviewDto(year.Id, year.Code, year.IsClosed, enrolledSet.Count, candidates, sectionDtos);
    }

    private sealed record CarriedTrack(Guid Id, string Name);

    private sealed record CarriedTracks(Dictionary<Guid, CarriedTrack> Tracks, HashSet<(Guid TrackId, Guid GradeLevelId)> Plans);

    /// <summary>Técnica de la matrícula anterior de cada reinscrito; null si el colegio no tiene el módulo activo.</summary>
    private async Task<CarriedTracks?> CarriedTechnicalTracksAsync(Guid tenantId, List<Guid> sourceEnrollmentIds, CancellationToken cancellationToken)
    {
        var access = await entitlementService.GetCurrentAsync(cancellationToken);
        if (sourceEnrollmentIds.Count == 0 || !access.Modules.Any(m => m.Code == "technical" && m.CanWrite))
        {
            return null;
        }

        var tracks = await (
            from enrollment in dbContext.StudentEnrollments.AsNoTracking()
            join track in dbContext.TechnicalTracks.AsNoTracking()
                on new { enrollment.TenantId, Id = enrollment.TechnicalTrackId!.Value } equals new { track.TenantId, track.Id }
            where enrollment.TenantId == tenantId && enrollment.TechnicalTrackId != null && sourceEnrollmentIds.Contains(enrollment.Id)
            select new { enrollment.Id, TrackId = track.Id, track.Name })
            .ToDictionaryAsync(x => x.Id, x => new CarriedTrack(x.TrackId, x.Name), cancellationToken);
        var trackIds = tracks.Values.Select(t => t.Id).Distinct().ToList();
        var plans = await dbContext.TechnicalTrackSubjects.AsNoTracking()
            .Where(p => p.TenantId == tenantId && trackIds.Contains(p.TechnicalTrackId))
            .Select(p => new { p.TechnicalTrackId, p.GradeLevelId })
            .Distinct()
            .ToListAsync(cancellationToken);
        return new CarriedTracks(tracks, plans.Select(p => (p.TechnicalTrackId, p.GradeLevelId)).ToHashSet());
    }

    private Guid? RequireTenant()
    {
        var tenantId = tenantContextAccessor.Current.TenantId;
        return tenantId is null || tenantId == Guid.Empty ? null : tenantId;
    }

    private static Error InvalidYear() =>
        Error.Validation("Placement.InvalidYear", "Selecciona un año escolar de la institución.");

    private static Error TenantRequired() =>
        Error.Forbidden("Tenant.ContextRequired", "Esta operación requiere un contexto institucional activo.");
}
