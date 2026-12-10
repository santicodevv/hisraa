using Knorooms.Modules.Common.Persistence;
using Knorooms.SharedKernel.Authorization;
using Knorooms.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Knorooms.IntegrationTests.Infrastructure;

internal static class TeacherAssignmentTestData
{
    internal static async Task AddTeacherRoleAsync(IServiceProvider provider, Guid tenantId, Guid membershipId)
    {
        await using var scope = provider.CreateAsyncScope();
        var context = scope.ServiceProvider.GetRequiredService<ITenantContextAccessor>();
        using var tenant = context.BeginScope(ExecutionScopeContext.Anonymous with
        {
            HostKind = TenantHostKind.Institution,
            TenantId = tenantId,
            ExecutionMode = DatabaseExecutionMode.Tenant
        });
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var member = await db.TenantMemberships.Include(x => x.Roles).SingleAsync(x => x.Id == membershipId);
        var teacherRole = await db.InstitutionRoles.SingleAsync(x => x.Code == SystemRoleCatalog.Teacher);
        Assert.True(member.AssignRole(teacherRole).IsSuccess);
        await db.SaveChangesAsync();
    }
    internal static async Task KeepOnlyTeacherRoleAsync(IServiceProvider provider, Guid tenantId, Guid membershipId)
    {
        await using var scope = provider.CreateAsyncScope();
        var context = scope.ServiceProvider.GetRequiredService<ITenantContextAccessor>();
        using var tenant = context.BeginScope(ExecutionScopeContext.Anonymous with
        { HostKind = TenantHostKind.Institution, TenantId = tenantId, ExecutionMode = DatabaseExecutionMode.Tenant });
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var roleId = await db.InstitutionRoles.Where(x => x.Code == SystemRoleCatalog.Teacher).Select(x => x.Id).SingleAsync();
        db.TenantMembershipRoles.RemoveRange(await db.TenantMembershipRoles.Where(x => x.MembershipId == membershipId && x.RoleId != roleId).ToListAsync());
        await db.SaveChangesAsync();
    }
}
