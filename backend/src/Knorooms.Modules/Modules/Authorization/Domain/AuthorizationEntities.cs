using Knorooms.SharedKernel.Authorization;
using Knorooms.SharedKernel.Domain;
using Knorooms.SharedKernel.Results;

namespace Knorooms.Modules.Modules.Authorization.Domain;

public enum MembershipStatus
{
    Active = 1,
    Revoked = 2
}

/// <summary>
/// Registro persistido del catÃ¡logo central de permisos.
/// </summary>
public sealed class PermissionRecord
{
    public string Code { get; private set; } = string.Empty;

    public string Name { get; private set; } = string.Empty;

    public string Description { get; private set; } = string.Empty;

    public PermissionScope Scope { get; private set; }

    public string Module { get; private set; } = string.Empty;

    private PermissionRecord()
    {
    }

    public static PermissionRecord FromDefinition(PermissionDefinition definition) =>
        new()
        {
            Code = definition.Code,
            Name = definition.Name,
            Description = definition.Description,
            Scope = definition.Scope,
            Module = definition.Module
        };
}

/// <summary>
/// Rol dentro de una instituciÃ³n educativa (predefinido o personalizado por el colegio).
/// Un rol institucional jamÃ¡s puede contener permisos de Ã¡mbito global (Platform).
/// </summary>
public sealed class InstitutionRole : TenantScopedEntity
{
    private readonly List<InstitutionRolePermission> _permissions = [];

    public string Code { get; private set; } = string.Empty;

    public string Name { get; private set; } = string.Empty;

    public string Description { get; private set; } = string.Empty;

    public bool IsSystemRole { get; private set; }

    public IReadOnlyCollection<InstitutionRolePermission> Permissions => _permissions.AsReadOnly();

    private InstitutionRole()
    {
    }

    public static Result<InstitutionRole> Create(
        Guid tenantId,
        string code,
        string name,
        string description,
        bool isSystemRole,
        IEnumerable<string> permissionCodes,
        Guid? explicitId = null)
    {
        if (tenantId == Guid.Empty)
        {
            return Result.Failure<InstitutionRole>(Error.Validation("Role.InvalidTenant", "TenantId is required."));
        }

        if (string.IsNullOrWhiteSpace(code) || code.Trim().Length is < 2 or > 64)
        {
            return Result.Failure<InstitutionRole>(Error.Validation("Role.InvalidCode", "Role code must be between 2 and 64 characters."));
        }

        if (string.IsNullOrWhiteSpace(name) || name.Trim().Length is < 2 or > 120)
        {
            return Result.Failure<InstitutionRole>(Error.Validation("Role.InvalidName", "El nombre del rol debe tener entre 2 y 120 caracteres."));
        }

        var trimmedDescription = description?.Trim() ?? string.Empty;
        if (trimmedDescription.Length > 500)
        {
            return Result.Failure<InstitutionRole>(Error.Validation("Role.InvalidDescription", "La descripción del rol no puede exceder los 500 caracteres."));
        }

        var distinctPermissions = permissionCodes?.Distinct(StringComparer.Ordinal).ToArray() ?? [];
        foreach (var perm in distinctPermissions)
        {
            if (PermissionCatalog.IsPlatformScoped(perm))
            {
                return Result.Failure<InstitutionRole>(Error.Forbidden(
                    "Role.PlatformPermissionForbidden",
                    $"El permiso global '{perm}' no puede ser asignado a un rol institucional."));
            }

            if (!PermissionCatalog.IsInstitutionScoped(perm))
            {
                return Result.Failure<InstitutionRole>(Error.Validation(
                    "Role.UnknownPermission",
                    $"El permiso '{perm}' no existe en el catÃ¡logo institucional."));
            }
        }

        var role = new InstitutionRole
        {
            Id = explicitId ?? Guid.CreateVersion7(),
            TenantId = tenantId,
            Code = code.Trim(),
            Name = name.Trim(),
            Description = trimmedDescription,
            IsSystemRole = isSystemRole
        };

        foreach (var perm in distinctPermissions)
        {
            role._permissions.Add(new InstitutionRolePermission(tenantId, role.Id, perm));
        }

        return Result.Success(role);
    }

    public Result UpdateDetails(string name, string? description)
    {
        if (IsSystemRole)
        {
            return Result.Failure(Error.Conflict(
                "Role.SystemRoleLocked",
                "No se pueden modificar el nombre ni la descripción de un rol predefinido del sistema."));
        }

        var trimmedName = name?.Trim() ?? string.Empty;
        if (trimmedName.Length is < 2 or > 120)
        {
            return Result.Failure(Error.Validation(
                "Role.InvalidName",
                "El nombre del rol debe tener entre 2 y 120 caracteres."));
        }

        var trimmedDescription = description?.Trim() ?? string.Empty;
        if (trimmedDescription.Length > 500)
        {
            return Result.Failure(Error.Validation(
                "Role.InvalidDescription",
                "La descripción del rol no puede exceder los 500 caracteres."));
        }

        Name = trimmedName;
        Description = trimmedDescription;
        MarkUpdated();
        return Result.Success();
    }

    internal void ReplacePermissions(IReadOnlySet<string> permissions)
    {
        _permissions.RemoveAll(existing => !permissions.Contains(existing.PermissionCode));
        var current = _permissions.Select(existing => existing.PermissionCode).ToHashSet(StringComparer.Ordinal);
        foreach (var permission in permissions.Where(permission => !current.Contains(permission)))
        {
            _permissions.Add(new InstitutionRolePermission(TenantId, Id, permission));
        }

        MarkUpdated();
    }
}

public sealed class InstitutionRolePermission : TenantScopedEntity
{
    public Guid RoleId { get; private set; }

    public string PermissionCode { get; private set; } = string.Empty;

    private InstitutionRolePermission()
    {
    }

    internal InstitutionRolePermission(Guid tenantId, Guid roleId, string permissionCode)
        : base(tenantId)
    {
        RoleId = roleId;
        PermissionCode = permissionCode;
    }
}

public sealed record MembershipRevokedDomainEvent(
    Guid EventId,
    DateTimeOffset OccurredOnUtc,
    Guid TenantId,
    Guid MembershipId,
    Guid UserId,
    string Reason) : IDomainEvent
{
    Guid? IDomainEvent.TenantId => TenantId;
}

/// <summary>
/// MembresÃ­a independiente de un usuario en una instituciÃ³n educativa.
/// Un mismo usuario puede tener membresÃ­as en varios colegios con roles distintos en cada uno.
/// </summary>
public sealed class TenantMembership : TenantScopedEntity
{
    private readonly List<TenantMembershipRole> _roles = [];

    public Guid UserId { get; private set; }

    public MembershipStatus Status { get; private set; } = MembershipStatus.Active;

    public DateTimeOffset? RevokedAtUtc { get; private set; }

    public Guid? RevokedByUserId { get; private set; }

    public string? RevocationReason { get; private set; }

    public IReadOnlyCollection<TenantMembershipRole> Roles => _roles.AsReadOnly();

    private TenantMembership()
    {
    }

    public static Result<TenantMembership> Create(
        Guid tenantId,
        Guid userId,
        IEnumerable<InstitutionRole> initialRoles,
        Guid? explicitId = null)
    {
        if (tenantId == Guid.Empty)
        {
            return Result.Failure<TenantMembership>(Error.Validation("Membership.InvalidTenant", "TenantId is required."));
        }

        if (userId == Guid.Empty)
        {
            return Result.Failure<TenantMembership>(Error.Validation("Membership.InvalidUser", "UserId is required."));
        }

        var roleList = initialRoles?.ToList() ?? [];
        if (roleList.Count == 0)
        {
            return Result.Failure<TenantMembership>(Error.Validation("Membership.EmptyRoles", "A membership must have at least one institutional role."));
        }

        if (roleList.Any(r => r.TenantId != tenantId))
        {
            return Result.Failure<TenantMembership>(Error.Conflict(
                "Membership.CrossTenantRoleDenied",
                "No se puede asignar un rol que pertenece a otra instituciÃ³n."));
        }

        var membership = new TenantMembership
        {
            Id = explicitId ?? Guid.CreateVersion7(),
            TenantId = tenantId,
            UserId = userId,
            Status = MembershipStatus.Active
        };

        foreach (var role in roleList.DistinctBy(r => r.Id))
        {
            membership._roles.Add(new TenantMembershipRole(tenantId, membership.Id, role.Id));
        }

        return Result.Success(membership);
    }

    public Result AssignRole(InstitutionRole role)
    {
        if (role.TenantId != TenantId)
        {
            return Result.Failure(Error.Conflict(
                "Membership.CrossTenantRoleDenied",
                "No se puede asignar un rol de otro colegio."));
        }

        if (_roles.Any(r => r.RoleId == role.Id))
        {
            return Result.Success();
        }

        _roles.Add(new TenantMembershipRole(TenantId, Id, role.Id));
        MarkUpdated();
        return Result.Success();
    }

    public Result ReplaceRoles(IEnumerable<InstitutionRole> roles)
    {
        if (Status != MembershipStatus.Active)
        {
            return Result.Failure(Error.Conflict(
                "Membership.NotActive",
                "Solo se pueden modificar los roles de una membresía activa."));
        }

        var roleList = roles?.DistinctBy(role => role.Id).ToList() ?? [];

        if (roleList.Count == 0)
            return Result.Failure(Error.Validation("Membership.EmptyRoles", "Una membresía debe tener al menos un rol institucional."));

        if (roleList.Any(role => role.TenantId != TenantId))
            return Result.Failure(Error.Conflict("Membership.CrossTenantRoleDenied", "No se puede asignar un rol de otro colegio."));

        var targetRoleIds = roleList.Select(role => role.Id).ToHashSet();
        _roles.RemoveAll(existing => !targetRoleIds.Contains(existing.RoleId));
        var currentRoleIds = _roles.Select(existing => existing.RoleId).ToHashSet();

        foreach (var role in roleList.Where(role => !currentRoleIds.Contains(role.Id)))
            _roles.Add(new TenantMembershipRole(TenantId, Id, role.Id));

        MarkUpdated();
        return Result.Success();
    }
    public Result Revoke(Guid revokedByUserId, string reason = "Revocado por administraciÃ³n institucional")
    {
        if (Status == MembershipStatus.Revoked)
        {
            return Result.Success();
        }

        Status = MembershipStatus.Revoked;
        RevokedAtUtc = DateTimeOffset.UtcNow;
        RevokedByUserId = revokedByUserId;
        RevocationReason = string.IsNullOrWhiteSpace(reason) ? "Revocado" : reason.Trim();
        MarkUpdated();

        RaiseDomainEvent(new MembershipRevokedDomainEvent(
            Guid.CreateVersion7(),
            DateTimeOffset.UtcNow,
            TenantId,
            Id,
            UserId,
            RevocationReason));

        return Result.Success();
    }

    public void Reactivate()
    {
        Status = MembershipStatus.Active;
        RevokedAtUtc = null;
        RevokedByUserId = null;
        RevocationReason = null;
        MarkUpdated();
    }
}

public sealed class TenantMembershipRole : TenantScopedEntity
{
    public Guid MembershipId { get; private set; }

    public Guid RoleId { get; private set; }

    private TenantMembershipRole()
    {
    }

    internal TenantMembershipRole(Guid tenantId, Guid membershipId, Guid roleId)
        : base(tenantId)
    {
        MembershipId = membershipId;
        RoleId = roleId;
    }
}
