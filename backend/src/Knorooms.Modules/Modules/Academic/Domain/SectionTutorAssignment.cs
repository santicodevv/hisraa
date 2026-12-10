using Knorooms.SharedKernel.Domain;
using Knorooms.SharedKernel.Results;
namespace Knorooms.Modules.Modules.Academic.Domain;

public sealed class SectionTutorAssignment : TenantScopedEntity
{
    public int RevisionNumber { get; private set; } = 1;
    public Guid SectionId { get; private set; }
    public Guid TutorMembershipId { get; private set; }
    private SectionTutorAssignment() { }
    public static Result<SectionTutorAssignment> Assign(Guid tenantId, Guid sectionId, Guid tutorMembershipId)
    {
        if (tenantId == Guid.Empty || sectionId == Guid.Empty || tutorMembershipId == Guid.Empty)
            return Result.Failure<SectionTutorAssignment>(Error.Validation("SectionTutor.InvalidIds", "La institución, sección y membresía docente son obligatorias."));
        return Result.Success(new SectionTutorAssignment
        { Id = Guid.CreateVersion7(), TenantId = tenantId, SectionId = sectionId, TutorMembershipId = tutorMembershipId });
    }
    public Result Reassign(Guid tutorMembershipId)
    {
        if (tutorMembershipId == Guid.Empty) return Result.Failure(Error.Validation("SectionTutor.InvalidTeacher", "Selecciona un docente válido."));
        TutorMembershipId = tutorMembershipId; RevisionNumber++; MarkUpdated();
        return Result.Success();
    }
}
