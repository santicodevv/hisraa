using Hisraa.SharedKernel.Domain;
using Hisraa.SharedKernel.Results;

namespace Hisraa.Modules.Modules.TechnicalTracks.Domain;

/// <summary>
/// Técnica de un politécnico (por ejemplo, Informática). Es del colegio y no depende del año:
/// el estudiante la toma de 4.º a 6.º y cada grado tiene su propio plan de módulos técnicos.
/// </summary>
public sealed class TechnicalTrack : TenantScopedEntity
{
    public const int CodeMaxLength = 20;
    public const int NameMaxLength = 120;
    public const int MaxCapacity = 1000;

    public string Code { get; private set; } = string.Empty;

    public string Name { get; private set; } = string.Empty;

    /// <summary>Cupo por grado y año. Vacío significa sin límite.</summary>
    public int? Capacity { get; private set; }

    /// <summary>Una técnica inactiva conserva su historial, pero no recibe estudiantes nuevos.</summary>
    public bool IsActive { get; private set; } = true;

    private TechnicalTrack()
    {
    }

    public static Result<TechnicalTrack> Create(Guid tenantId, string code, string name, int? capacity)
    {
        if (tenantId == Guid.Empty)
        {
            return Result.Failure<TechnicalTrack>(Error.Validation(
                "TechnicalTrack.TenantRequired",
                "El colegio es obligatorio."));
        }

        var track = new TechnicalTrack { Id = Guid.CreateVersion7(), TenantId = tenantId };
        var applied = track.Apply(code, name, capacity, true);
        return applied.IsSuccess ? Result.Success(track) : Result.Failure<TechnicalTrack>(applied.Error);
    }

    public Result Update(string code, string name, int? capacity, bool isActive)
    {
        var applied = Apply(code, name, capacity, isActive);
        if (applied.IsSuccess)
        {
            MarkUpdated();
        }

        return applied;
    }

    public static string NormalizeCode(string? code) => (code ?? string.Empty).Trim().ToUpperInvariant();

    private Result Apply(string code, string name, int? capacity, bool isActive)
    {
        var normalizedCode = NormalizeCode(code);
        var trimmedName = (name ?? string.Empty).Trim();
        if (normalizedCode.Length == 0 || normalizedCode.Length > CodeMaxLength ||
            trimmedName.Length == 0 || trimmedName.Length > NameMaxLength)
        {
            return Result.Failure(Error.Validation(
                "TechnicalTrack.InvalidData",
                $"Escribe un código de hasta {CodeMaxLength} caracteres y un nombre de hasta {NameMaxLength}."));
        }

        if (capacity is < 1 or > MaxCapacity)
        {
            return Result.Failure(Error.Validation(
                "TechnicalTrack.InvalidCapacity",
                $"El cupo debe estar entre 1 y {MaxCapacity}, o quedar vacío para no tener límite."));
        }

        Code = normalizedCode;
        Name = trimmedName;
        Capacity = capacity;
        IsActive = isActive;
        return Result.Success();
    }
}
