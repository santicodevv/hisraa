using FluentValidation;
using Knorooms.Api.Common;
using Knorooms.Api.Contracts;
using Knorooms.Modules.Modules.Identity.Contracts;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Knorooms.Api.Controllers;

/// <summary>Recuperación de credenciales sin revelar la existencia de cuentas.</summary>
[ApiController]
[AllowAnonymous]
[EnableRateLimiting("password-recovery")]
[Route("api/auth/password")]
public sealed class PasswordRecoveryController(IPasswordService passwords,
    IValidator<ForgotPasswordRequest> forgotValidator,
    IValidator<ResetPasswordRequest> resetValidator) : ControllerBase
{
    /// <summary>Solicita un enlace de recuperación; la respuesta no confirma si existe la cuenta.</summary>
    [HttpPost("forgot")]
    public async Task<ActionResult> Forgot(ForgotPasswordRequest request, CancellationToken cancellationToken)
    {
        var validation = await forgotValidator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid) return this.ToValidationProblem(validation);
        var result = await passwords.RequestResetAsync(request.Email, cancellationToken);
        return result.IsFailure ? this.ToProblemResult(result.Error) : Accepted(new ForgotPasswordResponse(
            "Si existe una cuenta con ese correo, recibirá un enlace para restablecer su contraseña."));
    }

    /// <summary>Consume un enlace vigente una sola vez y revoca las sesiones anteriores.</summary>
    [HttpPost("reset")]
    public async Task<ActionResult> Reset(ResetPasswordRequest request, CancellationToken cancellationToken)
    {
        var validation = await resetValidator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid) return this.ToValidationProblem(validation);
        var result = await passwords.ResetAsync(request.Token, request.NewPassword, cancellationToken);
        return result.IsFailure ? this.ToProblemResult(result.Error) : NoContent();
    }
}
