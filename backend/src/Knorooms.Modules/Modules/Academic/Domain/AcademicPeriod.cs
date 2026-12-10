using Knorooms.SharedKernel.Domain;
using Knorooms.SharedKernel.Results;

namespace Knorooms.Modules.Modules.Academic.Domain;

/// <summary>
/// Período académico con fechas explícitas dentro de un año escolar (P1, P2, P3, P4).
/// Permite delimitar reportes de asistencia, calificaciones y boletas parciales.
/// </summary>
public sealed class AcademicPeriod : TenantScopedEntity
{
    public Guid AcademicYearId { get; private set; }

    public string Code { get; private set; } = string.Empty;

    public string Name { get; private set; } = string.Empty;

    public DateOnly StartDate { get; private set; }

    public DateOnly EndDate { get; private set; }

    public int SequenceOrder { get; private set; }

    public bool IsClosed { get; private set; }

    private AcademicPeriod()
    {
    }

    public static Result<AcademicPeriod> Create(
        Guid tenantId,
        Guid academicYearId,
        string code,
        string name,
        DateOnly startDate,
        DateOnly endDate,
        int sequenceOrder,
        bool isClosed = false)
    {
        if (tenantId == Guid.Empty || academicYearId == Guid.Empty)
        {
            return Result.Failure<AcademicPeriod>(
                Error.Validation("AcademicPeriod.InvalidIds", "TenantId y AcademicYearId son obligatorios."));
        }

        var normalizedCode = code?.Trim().ToUpperInvariant() ?? string.Empty;
        if (normalizedCode is not ("P1" or "P2" or "P3" or "P4"))
        {
            return Result.Failure<AcademicPeriod>(
                Error.Validation("AcademicPeriod.InvalidCode", "El código del período debe ser P1, P2, P3 o P4."));
        }

        if (string.IsNullOrWhiteSpace(name) || name.Trim().Length > 80)
        {
            return Result.Failure<AcademicPeriod>(
                Error.Validation("AcademicPeriod.InvalidName", "El nombre del período es obligatorio (máx. 80 caracteres)."));
        }

        if (endDate <= startDate)
        {
            return Result.Failure<AcademicPeriod>(
                Error.Validation("AcademicPeriod.InvalidDates", "La fecha de fin del período debe ser posterior a la fecha de inicio."));
        }

        if (sequenceOrder is < 1 or > 4)
        {
            return Result.Failure<AcademicPeriod>(
                Error.Validation("AcademicPeriod.InvalidOrder", "El orden del período debe estar entre 1 y 4."));
        }

        return Result.Success(new AcademicPeriod
        {
            Id = Guid.CreateVersion7(),
            TenantId = tenantId,
            AcademicYearId = academicYearId,
            Code = normalizedCode,
            Name = name.Trim(),
            StartDate = startDate,
            EndDate = endDate,
            SequenceOrder = sequenceOrder,
            IsClosed = isClosed
        });
    }

    public Result Update(string name, DateOnly startDate, DateOnly endDate, int sequenceOrder, bool isClosed)
    {
        if (string.IsNullOrWhiteSpace(name) || name.Trim().Length > 80)
        {
            return Result.Failure(
                Error.Validation("AcademicPeriod.InvalidName", "El nombre del período es obligatorio (máx. 80 caracteres)."));
        }

        if (endDate <= startDate)
        {
            return Result.Failure(
                Error.Validation("AcademicPeriod.InvalidDates", "La fecha de fin del período debe ser posterior a la fecha de inicio."));
        }

        Name = name.Trim();
        StartDate = startDate;
        EndDate = endDate;
        SequenceOrder = sequenceOrder;
        IsClosed = isClosed;
        MarkUpdated();
        return Result.Success();
    }
}
