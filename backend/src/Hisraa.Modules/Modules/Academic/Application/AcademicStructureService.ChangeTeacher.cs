using Hisraa.Modules.Modules.Audit.Domain;
using Hisraa.Modules.Modules.Authorization.Domain;
using Hisraa.SharedKernel.Authorization;
using Hisraa.SharedKernel.Results;
using Hisraa.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;

namespace Hisraa.Modules.Modules.Academic.Application;

/// <summary>Cambio de docente de una asignación: la asistencia y las notas registradas se conservan.</summary>
internal sealed partial class AcademicStructureService
{
    public async Task<Result<Guid>> ChangeAssignmentTeacherAsync(
        Guid actorUserId,
        Guid teacherAssignmentId,
        Guid teacherMembershipId,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is null || scope.ExecutionMode != DatabaseExecutionMode.Tenant)
        {
            return Result.Failure<Guid>(Error.Forbidden("Tenant.NotResolved", "No existe un contexto institucional activo."));
        }

        var tenantId = scope.TenantId.Value;
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantId, cancellationToken);
        var assignment = await dbContext.TeacherAssignments
            .SingleOrDefaultAsync(a => a.TenantId == tenantId && a.Id == teacherAssignmentId, cancellationToken);
        if (assignment is null)
        {
            return Result.Failure<Guid>(Error.NotFound("TeacherAssignment.NotFound", "La asignación no existe en esta institución."));
        }

        var yearClosed = await dbContext.AcademicYears.AsNoTracking()
            .AnyAsync(y => y.TenantId == tenantId && y.Id == assignment.AcademicYearId && y.IsClosed, cancellationToken);
        if (yearClosed)
        {
            return Result.Failure<Guid>(Error.Conflict("AcademicYear.Closed", "No se puede cambiar el docente en un año escolar cerrado."));
        }

        var teacher = await FindAssignableTeacherAsync(tenantId, teacherMembershipId, cancellationToken);
        if (teacher.IsFailure)
        {
            return Result.Failure<Guid>(teacher.Error);
        }

        var change = assignment.ChangeTeacher(teacherMembershipId);
        if (change.IsFailure)
        {
            return Result.Failure<Guid>(change.Error);
        }

        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId: tenantId,
            actorUserId: actorUserId,
            actorAccessType: scope.AccessType.ToString(),
            supportAccessGrantId: scope.SupportAccessGrantId,
            action: "academic.teacher_assignment_teacher_changed",
            resourceType: "TeacherAssignment",
            resourceId: assignment.Id.ToString(),
            summary: $"Materia pasada al docente {teacher.Value.Email}."));
        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Result.Success(assignment.Id);
    }

    /// <summary>Docente al que se le puede dar una clase: cuenta y membresía activas, con el rol de docente.</summary>
    private async Task<Result<AssignableTeacher>> FindAssignableTeacherAsync(
        Guid tenantId,
        Guid membershipId,
        CancellationToken cancellationToken)
    {
        var teacher = await (
            from m in dbContext.TenantMemberships.AsNoTracking()
            join u in dbContext.Users.AsNoTracking() on m.UserId equals u.Id
            where m.TenantId == tenantId && m.Id == membershipId
            select new { m.Status, u.IsActive, u.DisplayName, u.Email }).FirstOrDefaultAsync(cancellationToken);
        if (teacher is null || teacher.Status != MembershipStatus.Active || !teacher.IsActive)
        {
            return Result.Failure<AssignableTeacher>(Error.Validation(
                "TeacherAssignment.InactiveOrMissingMember",
                "El docente seleccionado debe tener una cuenta y una membresía activas en esta institución."));
        }

        var hasTeacherRole = await (
            from mr in dbContext.TenantMembershipRoles.AsNoTracking()
            join r in dbContext.InstitutionRoles.AsNoTracking() on new { mr.TenantId, Id = mr.RoleId } equals new { r.TenantId, r.Id }
            where mr.TenantId == tenantId && mr.MembershipId == membershipId && r.Code == SystemRoleCatalog.Teacher
            select mr.Id).AnyAsync(cancellationToken);
        return hasTeacherRole
            ? Result.Success(new AssignableTeacher(membershipId, teacher.DisplayName, teacher.Email))
            : Result.Failure<AssignableTeacher>(Error.Validation(
                "TeacherAssignment.NotTeacher",
                "El miembro seleccionado debe tener el rol de docente en esta institución."));
    }

    private sealed record AssignableTeacher(Guid MembershipId, string DisplayName, string Email);
}
