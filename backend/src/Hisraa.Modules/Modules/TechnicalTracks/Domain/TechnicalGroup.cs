using Hisraa.SharedKernel.Domain;
using Hisraa.SharedKernel.Results;

namespace Hisraa.Modules.Modules.TechnicalTracks.Domain;

/// <summary>
/// Clase de una técnica en un grado y año: reúne a sus estudiantes de todas las secciones.
/// Nace con el primer docente asignado y se retira con el último.
/// </summary>
public sealed class TechnicalGroup : TenantScopedEntity
{
    public Guid AcademicYearId { get; private set; }
    public Guid GradeLevelId { get; private set; }
    public Guid TechnicalTrackId { get; private set; }

    private TechnicalGroup()
    {
    }

    public static Result<TechnicalGroup> Create(Guid tenantId, Guid academicYearId, Guid gradeLevelId, Guid technicalTrackId)
    {
        if (tenantId == Guid.Empty || academicYearId == Guid.Empty || gradeLevelId == Guid.Empty || technicalTrackId == Guid.Empty)
        {
            return Result.Failure<TechnicalGroup>(Error.Validation(
                "TechnicalGroup.InvalidIds",
                "El colegio, el año, el grado y la técnica son obligatorios."));
        }

        return Result.Success(new TechnicalGroup
        {
            Id = Guid.CreateVersion7(),
            TenantId = tenantId,
            AcademicYearId = academicYearId,
            GradeLevelId = gradeLevelId,
            TechnicalTrackId = technicalTrackId
        });
    }
}
