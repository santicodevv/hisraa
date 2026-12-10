using Knorooms.Modules.Modules.Academic.Contracts;
using Knorooms.Modules.Modules.Academic.Domain;
using Knorooms.Modules.Modules.Audit.Domain;
using Knorooms.Modules.Modules.Authorization.Domain;
using Knorooms.SharedKernel.Authorization;
using Knorooms.SharedKernel.Results;
using Knorooms.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;
namespace Knorooms.Modules.Modules.Academic.Application;

internal sealed partial class AcademicStructureService
{
    public async Task<Result<SectionTutorDto?>> GetSectionTutorAsync(Guid sectionId, CancellationToken cancellationToken = default)
    {
        if (tenantContextAccessor.Current.ExecutionMode != DatabaseExecutionMode.Tenant)
            return Result.Failure<SectionTutorDto?>(Error.Forbidden("Tenant.Required", "Se requiere un colegio activo."));
        if (!await dbContext.SchoolSections.AnyAsync(x => x.Id == sectionId, cancellationToken))
            return Result.Failure<SectionTutorDto?>(Error.NotFound("Section.NotFound", "La sección no existe en este colegio."));
        var tutor = await (from t in dbContext.SectionTutorAssignments.AsNoTracking()
                           join m in dbContext.TenantMemberships.AsNoTracking() on t.TutorMembershipId equals m.Id
                           join u in dbContext.Users.AsNoTracking() on m.UserId equals u.Id
                           where t.SectionId == sectionId
                           select new SectionTutorDto(t.Id, t.SectionId, t.TutorMembershipId, u.DisplayName, u.Email)).SingleOrDefaultAsync(cancellationToken);
        return Result.Success(tutor);
    }

    public async Task<Result<SectionTutorDto>> AssignSectionTutorAsync(Guid actorUserId, Guid sectionId, Guid teacherMembershipId, CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.ExecutionMode != DatabaseExecutionMode.Tenant || scope.TenantId is null || scope.UserId != actorUserId)
            return Result.Failure<SectionTutorDto>(Error.Forbidden("Tenant.Required", "Se requiere un colegio y un actor activos."));
        await using var tx = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(scope.TenantId.Value, cancellationToken);
        var section = await (from s in dbContext.SchoolSections.AsNoTracking()
                             join y in dbContext.AcademicYears.AsNoTracking() on s.AcademicYearId equals y.Id
                             where s.Id == sectionId
                             select new { s.Id, y.IsClosed }).SingleOrDefaultAsync(cancellationToken);
        if (section is null) return Result.Failure<SectionTutorDto>(Error.NotFound("Section.NotFound", "La sección no existe en este colegio."));
        if (section.IsClosed) return Result.Failure<SectionTutorDto>(Error.Conflict("AcademicYear.Closed", "El año escolar está cerrado."));
        var teacher = await (from m in dbContext.TenantMemberships.AsNoTracking()
                             join u in dbContext.Users.AsNoTracking() on m.UserId equals u.Id
                             where m.Id == teacherMembershipId && m.TenantId == scope.TenantId && m.Status == MembershipStatus.Active && u.IsActive &&
                             dbContext.TenantMembershipRoles.Any(mr => mr.TenantId == m.TenantId && mr.MembershipId == m.Id && dbContext.InstitutionRoles.Any(r => r.TenantId == mr.TenantId && r.Id == mr.RoleId && r.Code == SystemRoleCatalog.Teacher))
                             select new { u.DisplayName, u.Email }).SingleOrDefaultAsync(cancellationToken);
        if (teacher is null) return Result.Failure<SectionTutorDto>(Error.Validation("SectionTutor.InvalidTeacher", "Selecciona un docente activo del mismo colegio."));
        var tutor = await dbContext.SectionTutorAssignments.SingleOrDefaultAsync(x => x.SectionId == sectionId, cancellationToken);
        if (tutor is null)
        {
            var assigned = SectionTutorAssignment.Assign(scope.TenantId.Value, sectionId, teacherMembershipId);
            if (assigned.IsFailure) return Result.Failure<SectionTutorDto>(assigned.Error);
            tutor = assigned.Value; dbContext.SectionTutorAssignments.Add(tutor);
        }
        else
        {
            var reassigned = tutor.Reassign(teacherMembershipId);
            if (reassigned.IsFailure) return Result.Failure<SectionTutorDto>(reassigned.Error);
        }
        dbContext.AuditLogs.Add(AuditLogEntry.Create(scope.TenantId, actorUserId, scope.AccessType.ToString(), scope.SupportAccessGrantId,
            "academic.section_tutor_assigned", nameof(SectionTutorAssignment), tutor.Id.ToString(), "Tutor de sección designado; requiere una nueva aprobación final."));
        await dbContext.SaveChangesAsync(cancellationToken); await tx.CommitAsync(cancellationToken);
        return Result.Success(new SectionTutorDto(tutor.Id, sectionId, teacherMembershipId, teacher.DisplayName, teacher.Email));
    }
}
