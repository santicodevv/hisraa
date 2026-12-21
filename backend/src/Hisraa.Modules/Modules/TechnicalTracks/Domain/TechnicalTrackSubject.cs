using Hisraa.SharedKernel.Domain;
using Hisraa.SharedKernel.Results;

namespace Hisraa.Modules.Modules.TechnicalTracks.Domain;

/// <summary>
/// Módulo técnico que forma parte del plan de una técnica en un grado
/// (por ejemplo, "Redes I" en Informática de 4.º).
/// </summary>
public sealed class TechnicalTrackSubject : TenantScopedEntity
{
    public Guid TechnicalTrackId { get; private set; }
    public Guid GradeLevelId { get; private set; }
    public Guid SubjectId { get; private set; }

    private TechnicalTrackSubject()
    {
    }

    public static Result<TechnicalTrackSubject> Create(Guid tenantId, Guid technicalTrackId, Guid gradeLevelId, Guid subjectId)
    {
        if (tenantId == Guid.Empty || technicalTrackId == Guid.Empty || gradeLevelId == Guid.Empty || subjectId == Guid.Empty)
        {
            return Result.Failure<TechnicalTrackSubject>(Error.Validation(
                "TechnicalPlan.InvalidIds",
                "El colegio, la técnica, el grado y la materia son obligatorios."));
        }

        return Result.Success(new TechnicalTrackSubject
        {
            Id = Guid.CreateVersion7(),
            TenantId = tenantId,
            TechnicalTrackId = technicalTrackId,
            GradeLevelId = gradeLevelId,
            SubjectId = subjectId
        });
    }
}
