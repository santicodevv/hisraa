using System.Globalization;
using System.Text.RegularExpressions;
using Hisraa.Modules.Common.Persistence;
using Hisraa.Modules.Modules.Academic.Contracts;
using Hisraa.Modules.Modules.Academic.Domain;
using Hisraa.Modules.Modules.Audit.Domain;
using Hisraa.SharedKernel.Results;
using Microsoft.EntityFrameworkCore;

namespace Hisraa.Modules.Modules.Academic.Application;

internal sealed partial class AcademicStructureService
{
    /// <summary>
    /// Prepara el año siguiente al año <paramref name="sourceYearId"/>: lo crea (cerrado) si no existe y copia sus
    /// cursos vacíos (grado, sección, tanda y cupo). No copia estudiantes, tutor ni materias con docente.
    /// Es idempotente: un curso que ya existe en el año siguiente no se duplica.
    /// </summary>
    public async Task<Result<PrepareNextYearResultDto>> PrepareNextYearAsync(
        Guid actorUserId,
        Guid sourceYearId,
        PrepareNextYearCommand command,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is null)
        {
            return Result.Failure<PrepareNextYearResultDto>(Error.Forbidden(
                "Tenant.NotResolved",
                "No existe un contexto institucional activo."));
        }

        var tenantId = scope.TenantId.Value;
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantId, cancellationToken);

        var years = await dbContext.AcademicYears
            .Where(y => y.TenantId == tenantId)
            .ToListAsync(cancellationToken);
        var source = years.FirstOrDefault(y => y.Id == sourceYearId);
        if (source is null)
        {
            return Result.Failure<PrepareNextYearResultDto>(Error.NotFound(
                "AcademicYear.NotFound",
                "El año escolar seleccionado no existe en este colegio."));
        }

        var next = years
            .Where(y => y.StartDate > source.StartDate)
            .MinBy(y => y.StartDate);
        var yearCreated = false;
        if (next is null)
        {
            var code = (string.IsNullOrWhiteSpace(command.Code) ? SuggestNextCode(source.Code) : command.Code)
                .Trim().ToUpperInvariant();
            if (years.Any(y => y.Code == code))
            {
                return Result.Failure<PrepareNextYearResultDto>(Error.Conflict(
                    "AcademicYear.DuplicateCode",
                    $"Ya existe un año escolar con el código '{code}' en esta institución."));
            }

            var startDate = command.StartDate ?? source.StartDate.AddYears(1);
            var endDate = command.EndDate ?? source.EndDate.AddYears(1);
            if (startDate <= source.StartDate)
            {
                return Result.Failure<PrepareNextYearResultDto>(Error.Validation(
                    "AcademicYear.NotAfterSource",
                    $"El año siguiente debe empezar después de {source.Code}."));
            }

            var name = string.IsNullOrWhiteSpace(command.Name) ? $"Año Escolar {code}" : command.Name.Trim();
            var created = AcademicYear.Create(tenantId, code, name, startDate, endDate, isClosed: true);
            if (created.IsFailure)
            {
                return Result.Failure<PrepareNextYearResultDto>(created.Error);
            }

            next = created.Value;
            dbContext.AcademicYears.Add(next);
            yearCreated = true;
        }

        var sourceSections = await dbContext.SchoolSections
            .AsNoTracking()
            .Where(s => s.TenantId == tenantId && s.AcademicYearId == source.Id)
            .OrderBy(s => s.GradeLevelId).ThenBy(s => s.Code)
            .ToListAsync(cancellationToken);
        var existing = yearCreated
            ? []
            : await dbContext.SchoolSections
                .AsNoTracking()
                .Where(s => s.TenantId == tenantId && s.AcademicYearId == next.Id)
                .Select(s => new { s.GradeLevelId, s.Code })
                .ToListAsync(cancellationToken);
        var taken = existing.Select(s => (s.GradeLevelId, s.Code)).ToHashSet();

        var createdSections = 0;
        foreach (var section in sourceSections)
        {
            if (!taken.Add((section.GradeLevelId, section.Code)))
            {
                continue;
            }

            var copy = SchoolSection.Create(tenantId, next.Id, section.GradeLevelId, section.Code, section.Shift, section.Capacity);
            if (copy.IsFailure)
            {
                return Result.Failure<PrepareNextYearResultDto>(copy.Error);
            }

            dbContext.SchoolSections.Add(copy.Value);
            createdSections++;
        }

        var skipped = sourceSections.Count - createdSections;
        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId: tenantId,
            actorUserId: actorUserId,
            actorAccessType: scope.AccessType.ToString(),
            supportAccessGrantId: scope.SupportAccessGrantId,
            action: "academic.year_prepared",
            resourceType: "AcademicYear",
            resourceId: next.Id.ToString(),
            summary: $"Año {next.Code} preparado desde {source.Code}: " +
                     (yearCreated ? "año creado en estado cerrado, " : string.Empty) +
                     $"{createdSections} curso(s) copiado(s) sin estudiantes, tutor ni materias; {skipped} ya existía(n)."));

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return Result.Success(new PrepareNextYearResultDto(next.Id, next.Code, yearCreated, createdSections, skipped));
    }

    /// <summary>"2026-2027" → "2027-2028"; cualquier otro formato recibe el sufijo "-SIG".</summary>
    internal static string SuggestNextCode(string code)
    {
        var match = Regex.Match(code.Trim(), @"^(\d{4})-(\d{4})$");
        return match.Success
            ? $"{int.Parse(match.Groups[1].Value, CultureInfo.InvariantCulture) + 1}-{int.Parse(match.Groups[2].Value, CultureInfo.InvariantCulture) + 1}"
            : $"{code.Trim()}-SIG";
    }
}
