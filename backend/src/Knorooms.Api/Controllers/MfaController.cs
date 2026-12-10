using FluentValidation;
using Knorooms.Api.Common;
using Knorooms.Api.Contracts;
using Knorooms.Modules.Modules.Identity.Contracts;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Knorooms.Api.Controllers;

/// <summary>
/// Gestión de autenticación multifactor (TOTP RFC 6238) y verificación del segundo factor en login.
/// </summary>
[ApiController]
[Authorize]
[Route("api/auth/mfa")]
public sealed class MfaController(
    IMfaService mfaService,
    IValidator<VerifyMfaLoginRequest> verifyLoginValidator,
    IValidator<EnableMfaRequest> enableValidator,
    IValidator<MfaSensitiveActionRequest> sensitiveActionValidator) : ControllerBase
{
    [HttpPost("verify-login")]
    [AllowAnonymous]
    [EnableRateLimiting("auth-login")]
    public async Task<ActionResult<IssuedTokensDto>> VerifyLogin(
        [FromBody] VerifyMfaLoginRequest request,
        CancellationToken cancellationToken)
    {
        var validation = await verifyLoginValidator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var result = await mfaService.VerifyLoginChallengeAsync(
            request.ChallengeToken,
            request.Code,
            cancellationToken);

        return result.IsFailure ? this.ToProblemResult(result.Error) : Ok(result.Value);
    }

    [HttpGet("status")]
    public async Task<ActionResult<MfaStatusDto>> GetStatus(CancellationToken cancellationToken)
    {
        var status = await mfaService.GetStatusAsync(HttpContext.GetAuthenticatedUserId(), cancellationToken);
        if (status is null)
        {
            return NotFound();
        }

        return Ok(status);
    }

    [HttpPost("setup")]
    [EnableRateLimiting("password-recovery")]
    public async Task<ActionResult<MfaSetupDto>> BeginSetup(CancellationToken cancellationToken)
    {
        var result = await mfaService.BeginSetupAsync(HttpContext.GetAuthenticatedUserId(), cancellationToken);
        return result.IsFailure ? this.ToProblemResult(result.Error) : Ok(result.Value);
    }

    [HttpPost("enable")]
    [EnableRateLimiting("password-recovery")]
    public async Task<ActionResult<MfaEnabledResultDto>> Enable(
        [FromBody] EnableMfaRequest request,
        CancellationToken cancellationToken)
    {
        var validation = await enableValidator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var result = await mfaService.EnableAsync(
            HttpContext.GetAuthenticatedUserId(),
            request.Code,
            cancellationToken);

        return result.IsFailure ? this.ToProblemResult(result.Error) : Ok(result.Value);
    }

    [HttpPost("disable")]
    [EnableRateLimiting("password-recovery")]
    public async Task<ActionResult> Disable(
        [FromBody] MfaSensitiveActionRequest request,
        CancellationToken cancellationToken)
    {
        var validation = await sensitiveActionValidator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var result = await mfaService.DisableAsync(
            HttpContext.GetAuthenticatedUserId(),
            request.CurrentPassword,
            request.Code,
            cancellationToken);

        return result.IsFailure ? this.ToProblemResult(result.Error) : NoContent();
    }

    [HttpPost("recovery-codes/regenerate")]
    [EnableRateLimiting("password-recovery")]
    public async Task<ActionResult<MfaRecoveryCodesDto>> RegenerateRecoveryCodes(
        [FromBody] MfaSensitiveActionRequest request,
        CancellationToken cancellationToken)
    {
        var validation = await sensitiveActionValidator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var result = await mfaService.RegenerateRecoveryCodesAsync(
            HttpContext.GetAuthenticatedUserId(),
            request.CurrentPassword,
            request.Code,
            cancellationToken);

        return result.IsFailure ? this.ToProblemResult(result.Error) : Ok(result.Value);
    }
}
