using System.Globalization;
using System.Security.Cryptography;
using Knorooms.Modules.Common.Persistence;
using Knorooms.Modules.Modules.Audit.Domain;
using Knorooms.Modules.Modules.Authorization.Contracts;
using Knorooms.Modules.Modules.Authorization.Domain;
using Knorooms.Modules.Modules.SupportAccess.Domain;
using Knorooms.SharedKernel.Authorization;
using Knorooms.SharedKernel.Results;
using Knorooms.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;

namespace Knorooms.Modules.Modules.Authorization.Application;

internal sealed class TenantAuthorizationService(
    ApplicationDbContext dbContext,
    ITenantContextAccessor tenantContextAccessor) : ITenantAuthorizationService
{
    private static readonly HashSet<string> MfaRequiredRoleCodes = new(StringComparer.OrdinalIgnoreCase)
    {
        SystemRoleCatalog.InstitutionAdmin,
        SystemRoleCatalog.Principal
    };

    public async Task<ResolvedTenantAccess> ResolveUserAccessInCurrentTenantAsync(
        Guid userId,
        bool isPlatformSupportUser,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (!scope.HasResolvedTenant || scope.TenantId is null)
        {
            return EmptyAccess();
        }

        var tenantId = scope.TenantId.Value;

        // 1. Verificar membresía institucional activa en el colegio actual.
        var membership = await dbContext.TenantMemberships
            .AsNoTracking()
            .Include(m => m.Roles)
            .FirstOrDefaultAsync(
                m => m.TenantId == tenantId &&
                     m.UserId == userId &&
                     m.Status == MembershipStatus.Active,
                cancellationToken);

        if (membership is not null)
        {
            var roleIds = membership.Roles.Select(r => r.RoleId).ToArray();
            var roles = await dbContext.InstitutionRoles
                .AsNoTracking()
                .Include(r => r.Permissions)
                .Where(r => r.TenantId == tenantId && roleIds.Contains(r.Id))
                .ToListAsync(cancellationToken);

            var roleSummaries = roles
                .Select(r => new RoleSummaryDto(r.Id, r.Code, r.Name))
                .ToList();

            var permissions = roles
                .SelectMany(r => r.Permissions)
                .Select(p => p.PermissionCode)
                .Where(PermissionCatalog.IsInstitutionScoped)
                .ToHashSet(StringComparer.Ordinal);

            if (roles.Any(r => r.Code == SystemRoleCatalog.Teacher) &&
                await dbContext.Users.AnyAsync(u => u.Id == userId && u.IsActive, cancellationToken) &&
                await dbContext.SectionTutorAssignments.AnyAsync(t => t.TutorMembershipId == membership.Id, cancellationToken))
            {
                permissions.Add(PermissionCatalog.InstitutionReportCardsReview);
                permissions.Add(PermissionCatalog.InstitutionReportCardsRead);
                permissions.Add(PermissionCatalog.InstitutionReportCardsPublish);
            }

            var requiresMfa = roles.Any(r => MfaRequiredRoleCodes.Contains(r.Code));

            return new ResolvedTenantAccess(
                HasAccess: true,
                AccessType: nameof(TenantAccessType.Member),
                MembershipId: membership.Id,
                SupportAccessGrantId: null,
                SupportAccessExpiresAtUtc: null,
                Roles: roleSummaries,
                EffectivePermissions: permissions,
                RequiresMultiFactor: requiresMfa);
        }

        // 2. Si no es miembro pero pertenece a soporte global, comprobar si existe una concesión temporal aprobada y vigente.
        if (isPlatformSupportUser)
        {
            var now = DateTimeOffset.UtcNow;
            var activeGrant = await dbContext.SupportAccessGrants
                .AsNoTracking()
                .Where(g =>
                    g.TenantId == tenantId &&
                    g.RequestedByUserId == userId &&
                    g.Status == SupportAccessStatus.Approved &&
                    g.ExpiresAtUtc != null &&
                    g.ExpiresAtUtc > now &&
                    g.RevokedAtUtc == null)
                .OrderByDescending(g => g.ExpiresAtUtc)
                .FirstOrDefaultAsync(cancellationToken);

            if (activeGrant is not null)
            {
                var supportPermissions = activeGrant.Permissions
                    .Where(PermissionCatalog.IsInstitutionScoped)
                    .ToHashSet(StringComparer.Ordinal);

                supportPermissions.Add(PermissionCatalog.InstitutionContextRead);

                return new ResolvedTenantAccess(
                    HasAccess: true,
                    AccessType: nameof(TenantAccessType.Support),
                    MembershipId: null,
                    SupportAccessGrantId: activeGrant.Id,
                    SupportAccessExpiresAtUtc: activeGrant.ExpiresAtUtc,
                    Roles: [new RoleSummaryDto(Guid.Empty, SystemRoleCatalog.PlatformSupportAgent, "Soporte técnico temporal")],
                    EffectivePermissions: supportPermissions,
                    RequiresMultiFactor: true);
            }
        }

        return EmptyAccess();
    }

    public async Task<IReadOnlyList<MemberDto>> ListMembersAsync(CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContextAccessor.Current.TenantId;
        if (tenantId is null)
        {
            return [];
        }

        var memberships = await dbContext.TenantMemberships
            .AsNoTracking()
            .Include(m => m.Roles)
            .Where(m => m.TenantId == tenantId.Value)
            .OrderByDescending(m => m.CreatedAtUtc)
            .ToListAsync(cancellationToken);

        var userIds = memberships.Select(m => m.UserId).Distinct().ToArray();
        var users = await dbContext.Users
            .AsNoTracking()
            .Where(u => userIds.Contains(u.Id))
            .ToDictionaryAsync(u => u.Id, cancellationToken);

        var rolesById = await dbContext.InstitutionRoles
            .AsNoTracking()
            .Where(r => r.TenantId == tenantId.Value)
            .ToDictionaryAsync(r => r.Id, r => r.Code, cancellationToken);

        return memberships
            .Select(m =>
            {
                users.TryGetValue(m.UserId, out var user);
                var resolvedRoles = m.Roles
                    .Select(mr => rolesById.TryGetValue(mr.RoleId, out var code) ? (mr.RoleId, Code: code) : ((Guid RoleId, string Code)?)null)
                    .Where(item => item is not null)
                    .Select(item => item!.Value)
                    .OrderBy(item => item.Code, StringComparer.Ordinal)
                    .ToList();

                return new MemberDto(
                    m.Id,
                    m.UserId,
                    user?.DisplayName ?? "Usuario",
                    user?.Email ?? string.Empty,
                    m.Status.ToString(),
                    resolvedRoles.Select(item => item.Code).ToList(),
                    resolvedRoles.Select(item => item.RoleId).ToList(),
                    m.CreatedAtUtc);
            })
            .ToList();
    }

    public async Task<IReadOnlyList<RoleDto>> ListRolesAsync(CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContextAccessor.Current.TenantId;
        if (tenantId is null)
        {
            return [];
        }

        var roles = await dbContext.InstitutionRoles
            .AsNoTracking()
            .Include(r => r.Permissions)
            .Where(r => r.TenantId == tenantId.Value)
            .OrderBy(r => r.Code)
            .ToListAsync(cancellationToken);

        var memberCountsByRoleId = await dbContext.TenantMembershipRoles
            .AsNoTracking()
            .Where(mr => mr.TenantId == tenantId.Value)
            .Join(
                dbContext.TenantMemberships.AsNoTracking()
                    .Where(m => m.TenantId == tenantId.Value && m.Status == MembershipStatus.Active),
                mr => mr.MembershipId,
                m => m.Id,
                (mr, m) => new { mr.RoleId, MemberId = m.Id })
            .GroupBy(x => x.RoleId)
            .Select(g => new { RoleId = g.Key, Count = g.Select(x => x.MemberId).Distinct().Count() })
            .ToDictionaryAsync(x => x.RoleId, x => x.Count, cancellationToken);

        return roles
            .Select(r => new RoleDto(
                r.Id,
                r.Code,
                r.Name,
                r.Description,
                r.IsSystemRole,
                r.Permissions.Select(p => p.PermissionCode).OrderBy(p => p, StringComparer.Ordinal).ToList(),
                memberCountsByRoleId.GetValueOrDefault(r.Id)))
            .ToList();
    }

    public async Task<Result<RoleDto>> CreateRoleAsync(
        CreateRoleRequest request,
        Guid actorUserId,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is not Guid tenantId || scope.UserId != actorUserId)
        {
            return Result.Failure<RoleDto>(Error.Forbidden("Role.TenantRequired", "Se requiere una membresía activa en el colegio."));
        }

        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantId, cancellationToken);
        var access = await ResolveUserAccessInCurrentTenantAsync(actorUserId, false, cancellationToken);
        if (!access.Roles.Any(role => role.Code == SystemRoleCatalog.InstitutionAdmin) ||
            !access.EffectivePermissions.Contains(PermissionCatalog.InstitutionRolesManage))
        {
            return Result.Failure<RoleDto>(Error.Forbidden("Role.AdminRequired", "Solo la administración institucional puede gestionar roles."));
        }

        var normalizedName = request.Name?.Trim() ?? string.Empty;
        if (normalizedName.Length is < 2 or > 120)
        {
            return Result.Failure<RoleDto>(Error.Validation("Role.InvalidName", "El nombre del rol debe tener entre 2 y 120 caracteres."));
        }

        var normalizedDescription = request.Description?.Trim() ?? string.Empty;
        if (normalizedDescription.Length > 500)
        {
            return Result.Failure<RoleDto>(Error.Validation("Role.InvalidDescription", "La descripción del rol no puede exceder los 500 caracteres."));
        }

        var permissions = request.Permissions ?? [];
        if (permissions.Any(code => code is null || !PermissionCatalog.IsInstitutionScoped(code)))
        {
            return Result.Failure<RoleDto>(Error.Validation("Role.InvalidPermission", "Seleccione únicamente permisos institucionales del catálogo."));
        }

        var requested = permissions.ToHashSet(StringComparer.Ordinal);
        if (requested.Any(code => !access.EffectivePermissions.Contains(code)))
        {
            return Result.Failure<RoleDto>(Error.Forbidden("Role.PermissionDenied", "No puede delegar permisos que no tiene."));
        }

        var existingNames = await dbContext.InstitutionRoles
            .AsNoTracking()
            .Where(x => x.TenantId == tenantId)
            .Select(x => x.Name)
            .ToListAsync(cancellationToken);
        if (existingNames.Any(name => string.Equals(name, normalizedName, StringComparison.OrdinalIgnoreCase)))
        {
            return Result.Failure<RoleDto>(Error.Conflict("Role.DuplicateName", "Ya existe un rol con este nombre en el colegio."));
        }

        var code = $"custom-{Convert.ToHexStringLower(RandomNumberGenerator.GetBytes(6))}";
        var creation = InstitutionRole.Create(
            tenantId,
            code,
            normalizedName,
            normalizedDescription,
            isSystemRole: false,
            requested);

        if (creation.IsFailure)
        {
            return Result.Failure<RoleDto>(creation.Error);
        }

        var role = creation.Value;
        dbContext.InstitutionRoles.Add(role);
        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId,
            actorUserId,
            scope.AccessType.ToString(),
            scope.SupportAccessGrantId,
            "institution.role.created",
            nameof(InstitutionRole),
            role.Id.ToString(),
            "Se creó un rol personalizado.",
            new Dictionary<string, string?>
            {
                ["roleCode"] = role.Code,
                ["permissionsCount"] = requested.Count.ToString(CultureInfo.InvariantCulture)
            }));

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return Result.Success(new RoleDto(
            role.Id,
            role.Code,
            role.Name,
            role.Description,
            role.IsSystemRole,
            requested.Order(StringComparer.Ordinal).ToList(),
            MemberCount: 0));
    }

    public async Task<Result> UpdateRoleAsync(
        Guid roleId,
        UpdateRoleRequest request,
        Guid actorUserId,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is not Guid tenantId || scope.UserId != actorUserId)
        {
            return Result.Failure(Error.Forbidden("Role.TenantRequired", "Se requiere una membresía activa en el colegio."));
        }

        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantId, cancellationToken);
        var access = await ResolveUserAccessInCurrentTenantAsync(actorUserId, false, cancellationToken);
        if (!access.Roles.Any(role => role.Code == SystemRoleCatalog.InstitutionAdmin) ||
            !access.EffectivePermissions.Contains(PermissionCatalog.InstitutionRolesManage))
        {
            return Result.Failure(Error.Forbidden("Role.AdminRequired", "Solo la administración institucional puede gestionar roles."));
        }

        var role = await dbContext.InstitutionRoles
            .SingleOrDefaultAsync(x => x.TenantId == tenantId && x.Id == roleId, cancellationToken);
        if (role is null)
        {
            return Result.Failure(Error.NotFound("Role.NotFound", "El rol no existe en este colegio."));
        }

        if (role.IsSystemRole)
        {
            return Result.Failure(Error.Conflict("Role.SystemRoleLocked", "No se pueden modificar el nombre ni la descripción de un rol predefinido del sistema."));
        }

        var normalizedName = request.Name?.Trim() ?? string.Empty;
        if (normalizedName.Length is < 2 or > 120)
        {
            return Result.Failure(Error.Validation("Role.InvalidName", "El nombre del rol debe tener entre 2 y 120 caracteres."));
        }

        var otherRoleNames = await dbContext.InstitutionRoles
            .AsNoTracking()
            .Where(x => x.TenantId == tenantId && x.Id != roleId)
            .Select(x => x.Name)
            .ToListAsync(cancellationToken);
        if (otherRoleNames.Any(name => string.Equals(name, normalizedName, StringComparison.OrdinalIgnoreCase)))
        {
            return Result.Failure(Error.Conflict("Role.DuplicateName", "Ya existe un rol con este nombre en el colegio."));
        }

        var updateResult = role.UpdateDetails(request.Name ?? string.Empty, request.Description);
        if (updateResult.IsFailure)
        {
            return updateResult;
        }

        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId,
            actorUserId,
            scope.AccessType.ToString(),
            scope.SupportAccessGrantId,
            "institution.role.updated",
            nameof(InstitutionRole),
            role.Id.ToString(),
            "Se actualizó un rol personalizado.",
            new Dictionary<string, string?>
            {
                ["roleCode"] = role.Code
            }));

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result> DeleteRoleAsync(
        Guid roleId,
        Guid actorUserId,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is not Guid tenantId || scope.UserId != actorUserId)
        {
            return Result.Failure(Error.Forbidden("Role.TenantRequired", "Se requiere una membresía activa en el colegio."));
        }

        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantId, cancellationToken);
        var access = await ResolveUserAccessInCurrentTenantAsync(actorUserId, false, cancellationToken);
        if (!access.Roles.Any(role => role.Code == SystemRoleCatalog.InstitutionAdmin) ||
            !access.EffectivePermissions.Contains(PermissionCatalog.InstitutionRolesManage))
        {
            return Result.Failure(Error.Forbidden("Role.AdminRequired", "Solo la administración institucional puede gestionar roles."));
        }

        var role = await dbContext.InstitutionRoles
            .SingleOrDefaultAsync(x => x.TenantId == tenantId && x.Id == roleId, cancellationToken);
        if (role is null)
        {
            return Result.Failure(Error.NotFound("Role.NotFound", "El rol no existe en este colegio."));
        }

        if (role.IsSystemRole)
        {
            return Result.Failure(Error.Conflict("Role.SystemRoleLocked", "No se puede eliminar un rol predefinido del sistema."));
        }

        var activeMemberCount = await dbContext.TenantMembershipRoles
            .AsNoTracking()
            .Where(mr => mr.TenantId == tenantId && mr.RoleId == roleId)
            .Join(
                dbContext.TenantMemberships.AsNoTracking()
                    .Where(m => m.TenantId == tenantId && m.Status == MembershipStatus.Active),
                mr => mr.MembershipId,
                m => m.Id,
                (mr, m) => m.Id)
            .Distinct()
            .CountAsync(cancellationToken);

        if (activeMemberCount > 0)
        {
            return Result.Failure(Error.Conflict(
                "Role.InUse",
                $"Este rol lo tienen {activeMemberCount} personas. Asígnales otro rol antes de eliminarlo."));
        }

        var now = DateTimeOffset.UtcNow;
        var hasPendingInvitations = await dbContext.InstitutionStaffInvitationRoles
            .AsNoTracking()
            .Where(ir => ir.TenantId == tenantId && ir.RoleId == roleId)
            .Join(
                dbContext.InstitutionStaffInvitations.AsNoTracking()
                    .Where(inv =>
                        inv.TenantId == tenantId &&
                        inv.AcceptedAtUtc == null &&
                        inv.RevokedAtUtc == null &&
                        inv.ExpiresAtUtc > now),
                ir => ir.InvitationId,
                inv => inv.Id,
                (ir, inv) => inv.Id)
            .AnyAsync(cancellationToken);

        if (hasPendingInvitations)
        {
            return Result.Failure(Error.Conflict(
                "Role.InUseByInvitation",
                "Este rol está referenciado por invitaciones de personal pendientes. Revoca esas invitaciones antes de eliminarlo."));
        }

        var historicalMembershipRoles = await dbContext.TenantMembershipRoles
            .Where(mr => mr.TenantId == tenantId && mr.RoleId == roleId)
            .ToListAsync(cancellationToken);
        if (historicalMembershipRoles.Count > 0)
        {
            dbContext.TenantMembershipRoles.RemoveRange(historicalMembershipRoles);
        }

        var historicalInvitationRoles = await dbContext.InstitutionStaffInvitationRoles
            .Where(ir => ir.TenantId == tenantId && ir.RoleId == roleId)
            .ToListAsync(cancellationToken);
        if (historicalInvitationRoles.Count > 0)
        {
            dbContext.InstitutionStaffInvitationRoles.RemoveRange(historicalInvitationRoles);
        }

        dbContext.InstitutionRoles.Remove(role);
        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId,
            actorUserId,
            scope.AccessType.ToString(),
            scope.SupportAccessGrantId,
            "institution.role.deleted",
            nameof(InstitutionRole),
            role.Id.ToString(),
            "Se eliminó un rol personalizado.",
            new Dictionary<string, string?>
            {
                ["roleCode"] = role.Code
            }));

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result> UpdateRolePermissionsAsync(
        Guid roleId, IReadOnlyList<string> permissions, Guid actorUserId, CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is not Guid tenantId || scope.UserId != actorUserId)
        {
            return Result.Failure(Error.Forbidden("Role.TenantRequired", "Se requiere una membresía activa en el colegio."));
        }

        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantId, cancellationToken);
        var access = await ResolveUserAccessInCurrentTenantAsync(actorUserId, false, cancellationToken);
        if (!access.Roles.Any(role => role.Code == SystemRoleCatalog.InstitutionAdmin) ||
            !access.EffectivePermissions.Contains(PermissionCatalog.InstitutionRolesManage))
        {
            return Result.Failure(Error.Forbidden("Role.AdminRequired", "Solo la administración institucional puede editar permisos."));
        }

        if (permissions.Any(code => code is null || !PermissionCatalog.IsInstitutionScoped(code)))
        {
            return Result.Failure(Error.Validation("Role.InvalidPermission", "Seleccione únicamente permisos institucionales del catálogo."));
        }

        var role = await dbContext.InstitutionRoles.Include(x => x.Permissions)
            .SingleOrDefaultAsync(x => x.TenantId == tenantId && x.Id == roleId, cancellationToken);
        if (role is null)
        {
            return Result.Failure(Error.NotFound("Role.NotFound", "El rol no existe en este colegio."));
        }

        if (role.Code == SystemRoleCatalog.Guardian)
        {
            return Result.Failure(Error.Forbidden("Role.GuardianUnavailable", "El rol familiar se habilitará con el portal de familias."));
        }

        var requested = permissions.ToHashSet(StringComparer.Ordinal);
        var previous = role.Permissions.Select(permission => permission.PermissionCode).ToHashSet(StringComparer.Ordinal);
        if (requested.Except(previous).Any(code => !access.EffectivePermissions.Contains(code) && role.Code != SystemRoleCatalog.InstitutionAdmin))
        {
            return Result.Failure(Error.Forbidden("Role.PermissionDenied", "No puede delegar permisos que no tiene."));
        }

        if (role.Code == SystemRoleCatalog.InstitutionAdmin &&
            (!requested.Contains(PermissionCatalog.InstitutionContextRead) ||
             !requested.Contains(PermissionCatalog.InstitutionRolesRead) ||
             !requested.Contains(PermissionCatalog.InstitutionRolesManage)))
        {
            return Result.Failure(Error.Conflict("Role.RequiredPermissions", "La administración debe conservar el acceso al editor de roles."));
        }

        if (previous.SetEquals(requested))
        {
            return Result.Success();
        }

        role.ReplacePermissions(requested);
        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId, actorUserId, scope.AccessType.ToString(), scope.SupportAccessGrantId,
            "institution.role.permissions.updated", nameof(InstitutionRole), role.Id.ToString(),
            "Se actualizaron los permisos del rol.",
            new Dictionary<string, string?>
            {
                ["added"] = string.Join(", ", requested.Except(previous).Order(StringComparer.Ordinal)),
                ["removed"] = string.Join(", ", previous.Except(requested).Order(StringComparer.Ordinal))
            }));
        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result> UpdateMemberRolesAsync(
        Guid membershipId,
        IReadOnlyList<Guid> roleIds,
        Guid actorUserId,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is not Guid tenantId || scope.UserId != actorUserId)
        {
            return Result.Failure(Error.Forbidden("Membership.TenantRequired", "Se requiere una membresía activa en el colegio."));
        }

        var distinctRoleIds = roleIds?.Where(id => id != Guid.Empty).Distinct().ToArray() ?? [];
        if (distinctRoleIds.Length == 0)
        {
            return Result.Failure(Error.Validation("Membership.EmptyRoles", "Debe seleccionar al menos un rol institucional."));
        }

        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantId, cancellationToken);

        var membership = await dbContext.TenantMemberships
            .Include(m => m.Roles)
            .SingleOrDefaultAsync(m => m.TenantId == tenantId && m.Id == membershipId, cancellationToken);
        if (membership is null)
        {
            return Result.Failure(Error.NotFound("Membership.NotFound", "La membresía solicitada no existe en esta institución."));
        }

        if (membership.Status != MembershipStatus.Active)
        {
            return Result.Failure(Error.Conflict("Membership.NotActive", "Solo se pueden modificar los roles de una membresía activa."));
        }

        var roles = await dbContext.InstitutionRoles
            .Include(r => r.Permissions)
            .Where(r => r.TenantId == tenantId && distinctRoleIds.Contains(r.Id))
            .ToListAsync(cancellationToken);

        if (roles.Count != distinctRoleIds.Length)
        {
            return Result.Failure(Error.NotFound("Role.NotFound", "Uno o más roles seleccionados no existen en este colegio."));
        }

        if (roles.Any(r => r.Code == SystemRoleCatalog.Guardian))
        {
            return Result.Failure(Error.Conflict("Membership.GuardianRoleNotAssignable", "El rol de responsable familiar no puede asignarse desde la gestión de personal."));
        }

        var access = await ResolveUserAccessInCurrentTenantAsync(
            actorUserId,
            scope.AccessType == TenantAccessType.Support,
            cancellationToken);

        var actorIsAdmin = access.Roles.Any(r => r.Code == SystemRoleCatalog.InstitutionAdmin);
        if (!actorIsAdmin)
        {
            var requestedPermissions = roles
                .SelectMany(r => r.Permissions)
                .Select(p => p.PermissionCode);

            if (requestedPermissions.Any(code => !access.EffectivePermissions.Contains(code)))
            {
                return Result.Failure(Error.Forbidden(
                    "Membership.PermissionEscalationDenied",
                    "No puede asignar roles con permisos que usted no posee."));
            }
        }

        var adminRoleId = await dbContext.InstitutionRoles
            .AsNoTracking()
            .Where(r => r.TenantId == tenantId && r.Code == SystemRoleCatalog.InstitutionAdmin)
            .Select(r => (Guid?)r.Id)
            .SingleOrDefaultAsync(cancellationToken);

        var previousRoleIds = membership.Roles.Select(r => r.RoleId).ToHashSet();
        var nextRoleIds = distinctRoleIds.ToHashSet();

        var hadAdmin = adminRoleId.HasValue && previousRoleIds.Contains(adminRoleId.Value);
        var willHaveAdmin = adminRoleId.HasValue && nextRoleIds.Contains(adminRoleId.Value);

        if (hadAdmin && !willHaveAdmin)
        {
            if (membership.UserId == actorUserId)
            {
                return Result.Failure(Error.Conflict(
                    "Membership.CannotRemoveOwnAdmin",
                    "No puede quitarse a sí mismo el rol de administrador institucional."));
            }

            var otherActiveAdminExists = await dbContext.TenantMemberships
                .AsNoTracking()
                .Where(m => m.TenantId == tenantId && m.Status == MembershipStatus.Active && m.Id != membership.Id)
                .AnyAsync(m => m.Roles.Any(mr => mr.RoleId == adminRoleId!.Value), cancellationToken);

            if (!otherActiveAdminExists)
            {
                return Result.Failure(Error.Conflict(
                    "Membership.LastAdmin",
                    "Debe quedar al menos un administrador institucional activo en el colegio."));
            }
        }

        if (previousRoleIds.SetEquals(nextRoleIds))
        {
            return Result.Success();
        }

        var replaceResult = membership.ReplaceRoles(roles);
        if (replaceResult.IsFailure)
        {
            return replaceResult;
        }

        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId: tenantId,
            actorUserId: actorUserId,
            actorAccessType: scope.AccessType.ToString(),
            supportAccessGrantId: scope.SupportAccessGrantId,
            action: "institution.membership.roles.updated",
            resourceType: nameof(TenantMembership),
            resourceId: membership.Id.ToString(),
            summary: "Se actualizaron los roles de la membresía.",
            metadata: new Dictionary<string, string?>
            {
                ["addedRoleIds"] = string.Join(", ", nextRoleIds.Except(previousRoleIds).Order()),
                ["removedRoleIds"] = string.Join(", ", previousRoleIds.Except(nextRoleIds).Order())
            }));

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result> RevokeMemberAsync(
        Guid membershipId,
        Guid actorUserId,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is null)
        {
            return Result.Failure(Error.Forbidden("Tenant.NotResolved", "No hay un contexto institucional activo."));
        }

        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(scope.TenantId.Value, cancellationToken);
        var membership = await dbContext.TenantMemberships
            .FirstOrDefaultAsync(
                m => m.TenantId == scope.TenantId.Value && m.Id == membershipId,
                cancellationToken);

        if (membership is null)
        {
            return Result.Failure(Error.NotFound("Membership.NotFound", "La membresía solicitada no existe en esta institución."));
        }

        if (membership.UserId == actorUserId)
        {
            return Result.Failure(Error.Conflict("Membership.CannotRevokeSelf", "Un administrador no puede revocar su propia membresía activa."));
        }

        var result = membership.Revoke(actorUserId);
        if (result.IsFailure)
        {
            return result;
        }

        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId: scope.TenantId.Value,
            actorUserId: actorUserId,
            actorAccessType: scope.AccessType.ToString(),
            supportAccessGrantId: scope.SupportAccessGrantId,
            action: "institution.membership.revoked",
            resourceType: "TenantMembership",
            resourceId: membership.Id.ToString(),
            summary: $"Membresía {membership.Id} del usuario {membership.UserId} revocada."));

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Result.Success();
    }

    private static ResolvedTenantAccess EmptyAccess() =>
        new(
            HasAccess: false,
            AccessType: nameof(TenantAccessType.None),
            MembershipId: null,
            SupportAccessGrantId: null,
            SupportAccessExpiresAtUtc: null,
            Roles: [],
            EffectivePermissions: new HashSet<string>(StringComparer.Ordinal),
            RequiresMultiFactor: false);
}
