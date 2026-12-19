using Hisraa.SharedKernel.Domain;
using Hisraa.SharedKernel.Results;

namespace Hisraa.Modules.Modules.Academic.Domain;

/// <summary>
/// Materia que forma parte del plan de un grado. El plan es del colegio y no depende del año:
/// cada curso del grado debe tener un docente para cada materia del plan.
/// </summary>
public sealed class GradeLevelSubject : TenantScopedEntity
{
    public Guid GradeLevelId { get; private set; }
    public Guid SubjectId { get; private set; }

    private GradeLevelSubject()
    {
    }

    public static Result<GradeLevelSubject> Create(Guid tenantId, Guid gradeLevelId, Guid subjectId)
    {
        if (tenantId == Guid.Empty || gradeLevelId == Guid.Empty || subjectId == Guid.Empty)
        {
            return Result.Failure<GradeLevelSubject>(Error.Validation(
                "GradePlan.InvalidIds",
                "El colegio, el grado y la materia son obligatorios."));
        }

        return Result.Success(new GradeLevelSubject
        {
            Id = Guid.CreateVersion7(),
            TenantId = tenantId,
            GradeLevelId = gradeLevelId,
            SubjectId = subjectId
        });
    }
}
