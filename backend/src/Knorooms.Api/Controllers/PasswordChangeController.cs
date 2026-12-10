using FluentValidation;
using Knorooms.Api.Common;
using Knorooms.Api.Contracts;
using Knorooms.Modules.Modules.Identity.Contracts;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Knorooms.Api.Controllers;

/// <summary>Autoservicio de contraseña sobre la identidad autenticada, sin seleccionar otra cuenta.</summary>
[ApiController]
[Authorize]
[EnableRateLimiting("password-recovery")]
[Route("api/auth/password")]
public sealed class PasswordChangeController(IPasswordService passwords,
    IValidator<ChangePasswordRequest> validator) : ControllerBase
{
    /// <summary>Verifica la contraseña actual, cambia la credencial y revoca las sesiones anteriores.</summary>
    [HttpPost("change")]
    public async Task<ActionResult> Change(ChangePasswordRequest request, CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid) return this.ToValidationProblem(validation);
        var result = await passwords.ChangeAsync(HttpContext.GetAuthenticatedUserId(), request.CurrentPassword,
            request.NewPassword, cancellationToken);
        return result.IsFailure ? this.ToProblemResult(result.Error) : NoContent();
    }
}
