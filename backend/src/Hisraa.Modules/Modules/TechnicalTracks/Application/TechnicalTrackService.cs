using Hisraa.Modules.Common.Persistence;
using Hisraa.Modules.Modules.Academic.Domain;
using Hisraa.Modules.Modules.Audit.Domain;
using Hisraa.Modules.Modules.TechnicalTracks.Contracts;
using Hisraa.Modules.Modules.TechnicalTracks.Domain;
using Hisraa.SharedKernel.Results;
using Hisraa.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;

namespace Hisraa.Modules.Modules.TechnicalTracks.Application;

/// <summary>
/// Catálogo de técnicas del colegio y su plan de módulos técnicos por grado.
/// Las escrituras quedan además protegidas por la invariante comercial del módulo "technical".
/// </summary>
internal sealed class TechnicalTrackService(
    ApplicationDbContext dbContext,
    ITenantContextAccessor tenantContextAccessor) : ITechnicalTrackService
{
    public const int MaxPageSize = 50;
    public const int MaxSearchLength = 100;
    public const int MaxPlanSubjects = 30;

    public async Task<Result<TechnicalTrackPageDto>> ListAsync(TechnicalTrackQuery query, CancellationToken cancellationToken = default)
    {
        if (query.Page < 1 || query.PageSize < 1 || query.PageSize > MaxPageSize || (query.Search?.Length ?? 0) > MaxSearchLength)
        {
            return Result.Failure<TechnicalTrackPageDto>(Error.Validation(
                "TechnicalTrack.InvalidQuery",
                "Revise la búsqueda y la paginación."));
        }

        var tenantId = tenantContextAccessor.Current.TenantId;
        if (tenantId is null)
        {
            return Result.Success(new TechnicalTrackPageDto(0, query.Page, query.PageSize, []));
        }

        var tracks = dbContext.TechnicalTracks.AsNoTracking().Where(t => t.TenantId == tenantId.Value);
        foreach (var term in (query.Search ?? string.Empty).Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            var pattern = "%" + term.Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_") + "%";
            tracks = tracks.Where(t => EF.Functions.ILike(t.Code, pattern, "\\") || EF.Functions.ILike(t.Name, pattern, "\\"));
        }

        var total = await tracks.CountAsync(cancellationToken);
        var page = await tracks
            .OrderByDescending(t => t.IsActive).ThenBy(t => t.Name).ThenBy(t => t.Id)
            .Skip((query.Page - 1) * query.PageSize).Take(query.PageSize)
            .ToListAsync(cancellationToken);
        var items = await ToDtosAsync(tenantId.Value, page, cancellationToken, query.AcademicYearId);
        return Result.Success(new TechnicalTrackPageDto(total, query.Page, query.PageSize, items));
    }

    public async Task<TechnicalTrackOptionsDto> GetOptionsAsync(CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContextAccessor.Current.TenantId;
        if (tenantId is null)
        {
            return new TechnicalTrackOptionsDto([], []);
        }

        var grades = await TechnicalGrades(tenantId.Value)
            .Select(g => new TechnicalGradeOptionDto(g.Id, g.DisplayName))
            .ToListAsync(cancellationToken);
        var subjects = await dbContext.Subjects.AsNoTracking()
            .Where(s => s.TenantId == tenantId.Value && s.IsTechnical)
            .OrderBy(s => s.Name).ThenBy(s => s.Code)
            .Select(s => new TechnicalSubjectOptionDto(s.Id, s.Code, s.Name))
            .ToListAsync(cancellationToken);
        return new TechnicalTrackOptionsDto(grades, subjects);
    }

    public async Task<Result<TechnicalTrackDto>> CreateAsync(
        Guid actorUserId,
        SaveTechnicalTrackCommand command,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (!IsTenantActor(scope, actorUserId))
        {
            return TenantRequired();
        }

        var tenantId = scope.TenantId!.Value;
        var created = TechnicalTrack.Create(tenantId, command.Code, command.Name, command.Capacity);
        if (created.IsFailure)
        {
            return Result.Failure<TechnicalTrackDto>(created.Error);
        }

        var track = created.Value;
        await using var tx = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantId, cancellationToken);
        if (await CodeTakenAsync(tenantId, track.Code, null, cancellationToken))
        {
            return DuplicateCode(track.Code);
        }

        dbContext.TechnicalTracks.Add(track);
        dbContext.AuditLogs.Add(AuditLogEntry.Create(scope.TenantId, actorUserId, scope.AccessType.ToString(), scope.SupportAccessGrantId,
            "technical.track_created", nameof(TechnicalTrack), track.Id.ToString(),
            $"Técnica '{track.Name}' ({track.Code}) creada."));
        await dbContext.SaveChangesAsync(cancellationToken);
        await tx.CommitAsync(cancellationToken);
        return Result.Success((await ToDtosAsync(tenantId, [track], cancellationToken))[0]);
    }

    public async Task<Result<TechnicalTrackDto>> UpdateAsync(
        Guid actorUserId,
        Guid id,
        SaveTechnicalTrackCommand command,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (!IsTenantActor(scope, actorUserId))
        {
            return TenantRequired();
        }

        var tenantId = scope.TenantId!.Value;
        await using var tx = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantId, cancellationToken);
        var track = await dbContext.TechnicalTracks.SingleOrDefaultAsync(t => t.TenantId == tenantId && t.Id == id, cancellationToken);
        if (track is null)
        {
            return NotFound();
        }

        var code = TechnicalTrack.NormalizeCode(command.Code);
        if (await CodeTakenAsync(tenantId, code, id, cancellationToken))
        {
            return DuplicateCode(code);
        }

        var updated = track.Update(command.Code, command.Name, command.Capacity, command.IsActive);
        if (updated.IsFailure)
        {
            return Result.Failure<TechnicalTrackDto>(updated.Error);
        }

        dbContext.AuditLogs.Add(AuditLogEntry.Create(scope.TenantId, actorUserId, scope.AccessType.ToString(), scope.SupportAccessGrantId,
            "technical.track_updated", nameof(TechnicalTrack), track.Id.ToString(),
            $"Técnica '{track.Name}' ({track.Code}) actualizada."));
        await dbContext.SaveChangesAsync(cancellationToken);
        await tx.CommitAsync(cancellationToken);
        return Result.Success((await ToDtosAsync(tenantId, [track], cancellationToken))[0]);
    }

    public async Task<Result<TechnicalTrackDto>> UpdatePlanAsync(
        Guid actorUserId,
        Guid id,
        Guid gradeLevelId,
        UpdateTechnicalPlanCommand command,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (!IsTenantActor(scope, actorUserId))
        {
            return TenantRequired();
        }

        var subjectIds = (command.SubjectIds ?? []).Distinct().ToList();
        if (subjectIds.Count > MaxPlanSubjects || subjectIds.Contains(Guid.Empty))
        {
            return Result.Failure<TechnicalTrackDto>(Error.Validation(
                "TechnicalPlan.InvalidSubjects",
                $"Elige hasta {MaxPlanSubjects} módulos técnicos válidos para el grado."));
        }

        var tenantId = scope.TenantId!.Value;
        await using var tx = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantId, cancellationToken);
        var track = await dbContext.TechnicalTracks.AsNoTracking()
            .SingleOrDefaultAsync(t => t.TenantId == tenantId && t.Id == id, cancellationToken);
        if (track is null)
        {
            return NotFound();
        }

        var grade = await dbContext.GradeLevels.AsNoTracking()
            .Where(g => g.TenantId == tenantId && g.Id == gradeLevelId)
            .Select(g => new { g.Id, g.DisplayName, g.Modality })
            .SingleOrDefaultAsync(cancellationToken);
        if (grade is null)
        {
            return Result.Failure<TechnicalTrackDto>(Error.NotFound("GradeLevel.NotFound", "El grado no existe en este colegio."));
        }

        if (grade.Modality != SecondaryModality.TechnicalProfessional)
        {
            return Result.Failure<TechnicalTrackDto>(Error.Validation(
                "TechnicalPlan.GradeNotTechnical",
                $"{grade.DisplayName} no es de modalidad Técnico-Profesional. Cámbiala en el grado para planificar técnicas."));
        }

        var subjects = await dbContext.Subjects.AsNoTracking()
            .Where(s => s.TenantId == tenantId && subjectIds.Contains(s.Id))
            .Select(s => new { s.Id, s.IsTechnical })
            .ToListAsync(cancellationToken);
        if (subjects.Count != subjectIds.Count)
        {
            return Result.Failure<TechnicalTrackDto>(Error.Validation(
                "TechnicalPlan.UnknownSubject",
                "Una de las materias elegidas no existe en este colegio."));
        }

        if (subjects.Any(s => !s.IsTechnical))
        {
            return Result.Failure<TechnicalTrackDto>(Error.Validation(
                "TechnicalPlan.SubjectNotTechnical",
                "El plan de una técnica solo admite materias técnicas. Márcalas como técnicas en Materias."));
        }

        var current = await dbContext.TechnicalTrackSubjects
            .Where(p => p.TenantId == tenantId && p.TechnicalTrackId == id && p.GradeLevelId == gradeLevelId)
            .ToListAsync(cancellationToken);
        dbContext.TechnicalTrackSubjects.RemoveRange(current.Where(p => !subjectIds.Contains(p.SubjectId)));
        var existing = current.Select(p => p.SubjectId).ToHashSet();
        foreach (var subjectId in subjectIds.Where(subjectId => !existing.Contains(subjectId)))
        {
            var created = TechnicalTrackSubject.Create(tenantId, id, gradeLevelId, subjectId);
            if (created.IsFailure)
            {
                return Result.Failure<TechnicalTrackDto>(created.Error);
            }

            dbContext.TechnicalTrackSubjects.Add(created.Value);
        }

        dbContext.AuditLogs.Add(AuditLogEntry.Create(scope.TenantId, actorUserId, scope.AccessType.ToString(), scope.SupportAccessGrantId,
            "technical.plan_updated", nameof(TechnicalTrack), id.ToString(),
            $"Plan de '{track.Name}' en {grade.DisplayName} actualizado: {subjectIds.Count} módulos."));
        await dbContext.SaveChangesAsync(cancellationToken);
        await tx.CommitAsync(cancellationToken);
        return Result.Success((await ToDtosAsync(tenantId, [track], cancellationToken))[0]);
    }

    private IQueryable<GradeLevel> TechnicalGrades(Guid tenantId) => dbContext.GradeLevels.AsNoTracking()
        .Where(g => g.TenantId == tenantId && g.Modality == SecondaryModality.TechnicalProfessional)
        .OrderBy(g => g.Stage).ThenBy(g => g.OfficialGradeNumber).ThenBy(g => g.Code);

    /// <summary>
    /// Cada técnica con su plan en todos los grados Técnico-Profesional, más los grados que ya
    /// tengan módulos aunque luego hayan cambiado de modalidad (no se oculta un plan guardado).
    /// </summary>
    private async Task<List<TechnicalTrackDto>> ToDtosAsync(
        Guid tenantId,
        List<TechnicalTrack> tracks,
        CancellationToken cancellationToken,
        Guid? academicYearId = null)
    {
        if (tracks.Count == 0)
        {
            return [];
        }

        var ids = tracks.Select(t => t.Id).ToList();
        var plans = await dbContext.TechnicalTrackSubjects.AsNoTracking()
            .Where(p => p.TenantId == tenantId && ids.Contains(p.TechnicalTrackId))
            .Select(p => new { p.TechnicalTrackId, p.GradeLevelId, p.SubjectId })
            .ToListAsync(cancellationToken);
        var plannedGrades = plans.Select(p => p.GradeLevelId).Distinct().ToList();
        var grades = await dbContext.GradeLevels.AsNoTracking()
            .Where(g => g.TenantId == tenantId &&
                (g.Modality == SecondaryModality.TechnicalProfessional || plannedGrades.Contains(g.Id)))
            .OrderBy(g => g.Stage).ThenBy(g => g.OfficialGradeNumber).ThenBy(g => g.Code)
            .Select(g => new { g.Id, g.DisplayName })
            .ToListAsync(cancellationToken);
        var byTrackAndGrade = plans.ToLookup(p => (p.TechnicalTrackId, p.GradeLevelId), p => p.SubjectId);
        var occupancy = academicYearId is Guid yearId
            ? await (from enrollment in dbContext.StudentEnrollments.AsNoTracking()
                     join section in dbContext.SchoolSections.AsNoTracking()
                         on new { enrollment.TenantId, Id = enrollment.SectionId } equals new { section.TenantId, section.Id }
                     where enrollment.TenantId == tenantId &&
                           enrollment.AcademicYearId == yearId &&
                           enrollment.TechnicalTrackId != null &&
                           ids.Contains(enrollment.TechnicalTrackId.Value) &&
                           !TechnicalEnrollmentService.FreeSeatStatuses.Contains(enrollment.Status)
                     group enrollment by new { TrackId = enrollment.TechnicalTrackId!.Value, section.GradeLevelId } into g
                     select new { g.Key.TrackId, g.Key.GradeLevelId, Count = g.Count() })
                .ToDictionaryAsync(x => (x.TrackId, x.GradeLevelId), x => x.Count, cancellationToken)
            : [];

        return tracks.Select(t => new TechnicalTrackDto(
                t.Id,
                t.Code,
                t.Name,
                t.Capacity,
                t.IsActive,
                grades.Select(g => new TechnicalTrackPlanDto(g.Id, g.DisplayName, byTrackAndGrade[(t.Id, g.Id)].ToList(),
                    occupancy.GetValueOrDefault((t.Id, g.Id)))).ToList()))
            .ToList();
    }

    private Task<bool> CodeTakenAsync(Guid tenantId, string code, Guid? exceptId, CancellationToken cancellationToken) =>
        dbContext.TechnicalTracks.AsNoTracking()
            .AnyAsync(t => t.TenantId == tenantId && t.Code == code && (exceptId == null || t.Id != exceptId), cancellationToken);

    private static bool IsTenantActor(ExecutionScopeContext scope, Guid actorUserId) =>
        scope.ExecutionMode == DatabaseExecutionMode.Tenant && scope.TenantId is not null && scope.UserId == actorUserId;

    private static Result<TechnicalTrackDto> TenantRequired() =>
        Result.Failure<TechnicalTrackDto>(Error.Forbidden("Tenant.Required", "Se requiere un colegio y un actor activos."));

    private static Result<TechnicalTrackDto> NotFound() =>
        Result.Failure<TechnicalTrackDto>(Error.NotFound("TechnicalTrack.NotFound", "La técnica no existe en este colegio."));

    private static Result<TechnicalTrackDto> DuplicateCode(string code) =>
        Result.Failure<TechnicalTrackDto>(Error.Conflict(
            "TechnicalTrack.DuplicateCode",
            $"Ya existe una técnica con el código '{code}' en este colegio."));
}
