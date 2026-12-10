using Knorooms.Modules.Modules.Academic.Contracts;
using Knorooms.Modules.Modules.Academic.Domain;
using Knorooms.Modules.Modules.Audit.Domain;
using Knorooms.SharedKernel.Results;
using Microsoft.EntityFrameworkCore;

namespace Knorooms.Modules.Modules.Academic.Application;

internal sealed partial class AcademicStructureService
{
    public async Task<Result<IReadOnlyList<AcademicPeriodDto>>> ListAcademicPeriodsAsync(
        Guid academicYearId,
        CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContextAccessor.Current.TenantId;
        if (tenantId is null)
        {
            return Result.Failure<IReadOnlyList<AcademicPeriodDto>>(
                Error.Forbidden("Tenant.NotResolved", "No existe un contexto institucional activo."));
        }

        var yearExists = await dbContext.AcademicYears
            .AsNoTracking()
            .AnyAsync(y => y.TenantId == tenantId.Value && y.Id == academicYearId, cancellationToken);

        if (!yearExists)
        {
            return Result.Failure<IReadOnlyList<AcademicPeriodDto>>(
                Error.NotFound("AcademicYear.NotFound", "El año escolar no existe en este colegio."));
        }

        var items = await dbContext.AcademicPeriods
            .AsNoTracking()
            .Where(p => p.TenantId == tenantId.Value && p.AcademicYearId == academicYearId)
            .OrderBy(p => p.SequenceOrder)
            .ThenBy(p => p.Code)
            .Select(p => new AcademicPeriodDto(
                p.Id,
                p.AcademicYearId,
                p.Code,
                p.Name,
                p.StartDate,
                p.EndDate,
                p.SequenceOrder,
                p.IsClosed))
            .ToListAsync(cancellationToken);

        return Result.Success<IReadOnlyList<AcademicPeriodDto>>(items);
    }

    public async Task<Result<IReadOnlyList<AcademicPeriodDto>>> UpsertAcademicPeriodsAsync(
        Guid actorUserId,
        Guid academicYearId,
        IReadOnlyList<UpsertAcademicPeriodItem> periods,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is null)
        {
            return Result.Failure<IReadOnlyList<AcademicPeriodDto>>(
                Error.Forbidden("Tenant.NotResolved", "No existe un contexto institucional activo."));
        }

        if (periods is null || periods.Count == 0 || periods.Count > 4)
        {
            return Result.Failure<IReadOnlyList<AcademicPeriodDto>>(
                Error.Validation("AcademicPeriod.InvalidCount", "Debe indicar entre 1 y 4 períodos académicos (P1–P4)."));
        }

        var tenantId = scope.TenantId.Value;
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantId, cancellationToken);
        var year = await dbContext.AcademicYears
            .AsNoTracking()
            .SingleOrDefaultAsync(y => y.TenantId == tenantId && y.Id == academicYearId, cancellationToken);

        if (year is null)
        {
            return Result.Failure<IReadOnlyList<AcademicPeriodDto>>(
                Error.NotFound("AcademicYear.NotFound", "El año escolar no existe en este colegio."));
        }

        if (year.IsClosed)
        {
            return Result.Failure<IReadOnlyList<AcademicPeriodDto>>(
                Error.Conflict("AcademicYear.Closed", "No se pueden modificar los períodos de un año escolar cerrado."));
        }

        var ordered = periods.OrderBy(p => p.SequenceOrder).ToList();
        var seenCodes = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var candidates = new List<AcademicPeriod>();
        foreach (var item in ordered)
        {
            var candidate = AcademicPeriod.Create(tenantId, academicYearId, item.Code, item.Name,
                item.StartDate, item.EndDate, item.SequenceOrder, item.IsClosed);
            if (candidate.IsFailure)
            {
                return Result.Failure<IReadOnlyList<AcademicPeriodDto>>(candidate.Error);
            }
            if (!seenCodes.Add(candidate.Value.Code))
            {
                return Result.Failure<IReadOnlyList<AcademicPeriodDto>>(
                    Error.Validation("AcademicPeriod.DuplicateCode", $"El período '{candidate.Value.Code}' está repetido."));
            }
            if (item.StartDate < year.StartDate || item.EndDate > year.EndDate)
            {
                return Result.Failure<IReadOnlyList<AcademicPeriodDto>>(
                    Error.Validation("AcademicPeriod.OutOfYearRange",
                        $"Las fechas del período {candidate.Value.Code} deben estar dentro del año escolar ({year.StartDate:yyyy-MM-dd} a {year.EndDate:yyyy-MM-dd})."));
            }
            candidates.Add(candidate.Value);
        }

        var existing = await dbContext.AcademicPeriods
            .Where(p => p.TenantId == tenantId && p.AcademicYearId == academicYearId)
            .ToListAsync(cancellationToken);
        // Validar el resultado completo, también cuando se actualiza un solo período.
        var effective = existing.Where(p => !seenCodes.Contains(p.Code)).Concat(candidates)
            .OrderBy(p => p.SequenceOrder).ThenBy(p => p.Code).ToList();
        for (var i = 1; i < effective.Count; i++)
        {
            if (effective[i].StartDate <= effective[i - 1].EndDate)
            {
                return Result.Failure<IReadOnlyList<AcademicPeriodDto>>(
                    Error.Validation("AcademicPeriod.OverlappingDates",
                        $"El período {effective[i].Code} se solapa con el período anterior ({effective[i - 1].Code})."));
            }
        }
        var existingByCode = existing.ToDictionary(p => p.Code, StringComparer.OrdinalIgnoreCase);

        foreach (var item in ordered)
        {
            var code = item.Code.Trim().ToUpperInvariant();
            if (existingByCode.TryGetValue(code, out var entity))
            {
                var updated = entity.Update(item.Name, item.StartDate, item.EndDate, item.SequenceOrder, item.IsClosed);
                if (updated.IsFailure)
                {
                    return Result.Failure<IReadOnlyList<AcademicPeriodDto>>(updated.Error);
                }
            }
            else
            {
                var created = AcademicPeriod.Create(
                    tenantId,
                    academicYearId,
                    code,
                    item.Name,
                    item.StartDate,
                    item.EndDate,
                    item.SequenceOrder,
                    item.IsClosed);

                if (created.IsFailure)
                {
                    return Result.Failure<IReadOnlyList<AcademicPeriodDto>>(created.Error);
                }

                dbContext.AcademicPeriods.Add(created.Value);
            }
        }

        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId: tenantId,
            actorUserId: actorUserId,
            actorAccessType: scope.AccessType.ToString(),
            supportAccessGrantId: scope.SupportAccessGrantId,
            action: "academic.periods_updated",
            resourceType: nameof(AcademicYear),
            resourceId: academicYearId.ToString(),
            summary: $"Períodos académicos ({string.Join(", ", ordered.Select(p => p.Code.ToUpperInvariant()))}) actualizados para el año {year.Code}."));

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return await ListAcademicPeriodsAsync(academicYearId, cancellationToken);
    }
}
