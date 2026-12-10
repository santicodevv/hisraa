using System.Net.Mail;
using FluentValidation;
using Knorooms.Modules.Modules.Authorization.Contracts;
using Knorooms.Modules.Modules.Tenants.Contracts;

namespace Knorooms.Api.Contracts;

public sealed class CreateRoleRequestValidator : AbstractValidator<CreateRoleRequest>
{
    public CreateRoleRequestValidator()
    {
        RuleFor(x => x.Name)
            .Must(name => !string.IsNullOrWhiteSpace(name) && name.Trim().Length is >= 2 and <= 120)
            .WithMessage("El nombre del rol debe tener entre 2 y 120 caracteres.");

        RuleFor(x => x.Description)
            .Must(description => description is null || description.Trim().Length <= 500)
            .WithMessage("La descripción del rol no puede exceder los 500 caracteres.");

        RuleFor(x => x.Permissions)
            .NotNull()
            .WithMessage("La lista de permisos es obligatoria.");
    }
}

public sealed class UpdateRoleRequestValidator : AbstractValidator<UpdateRoleRequest>
{
    public UpdateRoleRequestValidator()
    {
        RuleFor(x => x.Name)
            .Must(name => !string.IsNullOrWhiteSpace(name) && name.Trim().Length is >= 2 and <= 120)
            .WithMessage("El nombre del rol debe tener entre 2 y 120 caracteres.");

        RuleFor(x => x.Description)
            .Must(description => description is null || description.Trim().Length <= 500)
            .WithMessage("La descripción del rol no puede exceder los 500 caracteres.");
    }
}

public sealed class UpdateMemberRolesRequestValidator : AbstractValidator<UpdateMemberRolesRequest>
{
    public UpdateMemberRolesRequestValidator()
    {
        RuleFor(x => x.RoleIds)
            .NotNull().WithMessage("Debe seleccionar al menos un rol institucional.")
            .Must(ids => ids is not null && ids.Count > 0)
            .WithMessage("Debe seleccionar al menos un rol institucional.")
            .Must(ids => ids is null || ids.All(id => id != Guid.Empty))
            .WithMessage("Todos los identificadores de rol deben ser válidos.");
    }
}

public sealed class UpdateTenantSettingsProfileCommandValidator : AbstractValidator<UpdateTenantSettingsProfileCommand>
{
    public UpdateTenantSettingsProfileCommandValidator()
    {
        RuleFor(x => x.Name)
            .Must(name => !string.IsNullOrWhiteSpace(name) && name.Trim().Length is >= 3 and <= 160)
            .WithMessage("El nombre del colegio debe tener entre 3 y 160 caracteres.");

        RuleFor(x => x.ContactEmail)
            .Must(email =>
            {
                var normalized = email?.Trim() ?? string.Empty;
                if (normalized.Length == 0)
                {
                    return true;
                }

                if (normalized.Length > 254)
                {
                    return false;
                }

                return MailAddress.TryCreate(normalized, out var parsed) &&
                       string.Equals(parsed.Address, normalized, StringComparison.OrdinalIgnoreCase);
            })
            .WithMessage("El correo de contacto debe ser un correo electrónico válido de hasta 254 caracteres.");

        RuleFor(x => x.Phone)
            .Must(phone => phone is null || phone.Trim().Length <= 40)
            .WithMessage("El teléfono no puede exceder los 40 caracteres.");

        RuleFor(x => x.Address)
            .Must(address => address is null || address.Trim().Length <= 300)
            .WithMessage("La dirección no puede exceder los 300 caracteres.");
    }
}
