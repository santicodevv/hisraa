using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Hisraa.Api.Common;

/// <summary>
/// Comprobación imperativa de permisos dentro de una acción, con las mismas reglas que
/// <c>[Authorize(Policy = ...)]</c> (membresía activa, host del colegio y MFA).
/// </summary>
public static class ControllerPermissionExtensions
{
    public static async Task<bool> HasPermissionAsync(
        this ControllerBase controller,
        IAuthorizationService authorizationService,
        string permissionCode)
    {
        var result = await authorizationService.AuthorizeAsync(controller.User, null, permissionCode);
        return result.Succeeded;
    }
}
