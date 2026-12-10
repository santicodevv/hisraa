using System.Text.Json.Serialization;
using FluentValidation;

namespace Knorooms.Api.Contracts;

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record ForgotPasswordRequest(string Email);

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record ResetPasswordRequest(string Token, string NewPassword);

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record ChangePasswordRequest(string CurrentPassword, string NewPassword);

public sealed record ForgotPasswordResponse(string Message);

public sealed class ForgotPasswordRequestValidator : AbstractValidator<ForgotPasswordRequest>
{
    public ForgotPasswordRequestValidator()
    {
        RuleFor(x => x.Email).NotEmpty().WithMessage("El correo electrónico es obligatorio.")
            .MaximumLength(254).WithMessage("El correo electrónico no puede superar 254 caracteres.")
            .EmailAddress().WithMessage("Indique un correo electrónico válido.");
    }
}

public sealed class ResetPasswordRequestValidator : AbstractValidator<ResetPasswordRequest>
{
    public ResetPasswordRequestValidator()
    {
        RuleFor(x => x.Token).NotEmpty().WithMessage("El enlace de recuperación es obligatorio.")
            .Matches("\\A[a-fA-F0-9]{32}\\.[a-fA-F0-9]{64}\\z").WithMessage("El enlace no es válido, venció o ya fue utilizado.");
        RuleFor(x => x.NewPassword).Must(PasswordRequestRules.IsValidNewPassword)
            .WithMessage(PasswordRequestRules.NewPasswordMessage);
    }
}

public sealed class ChangePasswordRequestValidator : AbstractValidator<ChangePasswordRequest>
{
    public ChangePasswordRequestValidator()
    {
        RuleFor(x => x.CurrentPassword).NotEmpty().WithMessage("La contraseña actual es obligatoria.")
            .MaximumLength(256).WithMessage("La contraseña actual no puede superar 256 caracteres.");
        RuleFor(x => x.NewPassword).Must(PasswordRequestRules.IsValidNewPassword)
            .WithMessage(PasswordRequestRules.NewPasswordMessage);
    }
}

internal static class PasswordRequestRules
{
    internal const string NewPasswordMessage = "Use entre 12 y 128 caracteres, mayúsculas, minúsculas y números.";

    internal static bool IsValidNewPassword(string? password) => password is { Length: >= 12 and <= 128 }
        && password.Any(char.IsUpper) && password.Any(char.IsLower) && password.Any(char.IsDigit);
}
