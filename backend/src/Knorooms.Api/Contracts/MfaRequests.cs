using FluentValidation;

namespace Knorooms.Api.Contracts;

public sealed record MfaChallengeResponse(
    bool MfaRequired,
    string ChallengeToken,
    DateTimeOffset ChallengeExpiresAtUtc);

public sealed record VerifyMfaLoginRequest(string ChallengeToken, string Code);

public sealed record EnableMfaRequest(string Code);

public sealed record MfaSensitiveActionRequest(string CurrentPassword, string Code);

public sealed class VerifyMfaLoginRequestValidator : AbstractValidator<VerifyMfaLoginRequest>
{
    public VerifyMfaLoginRequestValidator()
    {
        RuleFor(x => x.ChallengeToken)
            .NotEmpty()
            .MaximumLength(512)
            .WithMessage("El token de desafío MFA es obligatorio.");

        RuleFor(x => x.Code)
            .NotEmpty()
            .MaximumLength(32)
            .WithMessage("Ingresa el código de 6 dígitos o un código de recuperación.");
    }
}

public sealed class EnableMfaRequestValidator : AbstractValidator<EnableMfaRequest>
{
    public EnableMfaRequestValidator()
    {
        RuleFor(x => x.Code)
            .NotEmpty()
            .MaximumLength(16)
            .WithMessage("Ingresa el código de 6 dígitos generado por tu aplicación autenticadora.");
    }
}

public sealed class MfaSensitiveActionRequestValidator : AbstractValidator<MfaSensitiveActionRequest>
{
    public MfaSensitiveActionRequestValidator()
    {
        RuleFor(x => x.CurrentPassword)
            .NotEmpty()
            .MaximumLength(256)
            .WithMessage("La contraseña actual es obligatoria.");

        RuleFor(x => x.Code)
            .NotEmpty()
            .MaximumLength(32)
            .WithMessage("Ingresa un código de verificación válido.");
    }
}
