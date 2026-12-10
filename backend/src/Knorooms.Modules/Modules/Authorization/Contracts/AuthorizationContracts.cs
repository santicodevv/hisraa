using Knorooms.Modules.Modules.Tenants.Contracts;
using Knorooms.SharedKernel.Results;

namespace Knorooms.Modules.Modules.Authorization.Contracts;

public sealed record RoleSummaryDto(
    Guid Id,
    string Code,
    string Name);

public sealed record RoleDto(
    Guid Id,
    string Code,
    string Name,
    string Description,
    bool IsSystem,
    IReadOnlyList<string> Permissions,
    int MemberCount);

public sealed record CreateRoleRequest(
    string Name,
    string? Description,
    IReadOnlyList<string> Permissions);

public sealed record UpdateRoleRequest(
    string Name,
    string? Description);

public sealed record UpdateRolePermissionsRequest(string[] Permissions);

public sealed record UpdateMemberRolesRequest(IReadOnlyList<Guid> RoleIds);

public sealed record MemberDto(
    Guid MembershipId,
    Guid UserId,
    string DisplayName,
    string Email,
    string Status,
    IReadOnlyList<string> Roles,
    IReadOnlyList<Guid> RoleIds,
    DateTimeOffset CreatedAt);

public sealed record TenantAccessContextDto(
    InstitutionDto Tenant,
    string AccessType,
    Guid? MembershipId,
    IReadOnlyList<RoleSummaryDto> Roles,
    IReadOnlyList<string> Permissions,
    DateTimeOffset? SupportAccessExpiresAt);

public sealed record ResolvedTenantAccess(
    bool HasAccess,
    string AccessType,
    Guid? MembershipId,
    Guid? SupportAccessGrantId,
    DateTimeOffset? SupportAccessExpiresAtUtc,
    IReadOnlyList<RoleSummaryDto> Roles,
    IReadOnlySet<string> EffectivePermissions,
    bool RequiresMultiFactor);

public interface ITenantAuthorizationService
{
    Task<ResolvedTenantAccess> ResolveUserAccessInCurrentTenantAsync(
        Guid userId,
        bool isPlatformSupportUser,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<MemberDto>> ListMembersAsync(CancellationToken cancellationToken = default);

    Task<IReadOnlyList<RoleDto>> ListRolesAsync(CancellationToken cancellationToken = default);

    Task<Result<RoleDto>> CreateRoleAsync(
        CreateRoleRequest request,
        Guid actorUserId,
        CancellationToken cancellationToken = default);

    Task<Result> UpdateRoleAsync(
        Guid roleId,
        UpdateRoleRequest request,
        Guid actorUserId,
        CancellationToken cancellationToken = default);

    Task<Result> DeleteRoleAsync(
        Guid roleId,
        Guid actorUserId,
        CancellationToken cancellationToken = default);

    Task<Result> UpdateRolePermissionsAsync(
        Guid roleId, IReadOnlyList<string> permissions, Guid actorUserId, CancellationToken cancellationToken = default);

    Task<Result> UpdateMemberRolesAsync(
        Guid membershipId,
        IReadOnlyList<Guid> roleIds,
        Guid actorUserId,
        CancellationToken cancellationToken = default);

    Task<Result> RevokeMemberAsync(
        Guid membershipId,
        Guid actorUserId,
        CancellationToken cancellationToken = default);
}
