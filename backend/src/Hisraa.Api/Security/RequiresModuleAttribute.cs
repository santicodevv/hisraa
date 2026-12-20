using Hisraa.Modules.Modules.Entitlements.Contracts;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
namespace Hisraa.Api.Security;

/// <summary>
/// Oculta los endpoints de un módulo que el colegio no tiene contratado: responde 404 como si no existieran.
/// Un módulo en solo lectura (suscripción vencida) sigue respondiendo; sus escrituras las bloquea
/// <c>CommercialWriteGuard</c>. Se evalúa después de la autorización, así que un anónimo sigue recibiendo 401.
/// </summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method, AllowMultiple = true)]
public sealed class RequiresModuleAttribute(string moduleCode) : Attribute, IAsyncActionFilter
{
    public string ModuleCode { get; } = moduleCode;

    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        if (context.ActionDescriptor.EndpointMetadata.OfType<SkipModuleCheckAttribute>().Any())
        {
            await next();
            return;
        }
        var entitlements = context.HttpContext.RequestServices.GetRequiredService<IEntitlementService>();
        var access = await entitlements.GetCurrentAsync(context.HttpContext.RequestAborted);
        var module = access.Modules.FirstOrDefault(x => x.Code == ModuleCode);
        if (module is null || module.State == ModuleStates.Disabled)
        {
            context.Result = new NotFoundObjectResult(new ProblemDetails
            {
                Status = StatusCodes.Status404NotFound,
                Title = "Entitlement.ModuleDisabled",
                Detail = module?.Reason ?? "Módulo no habilitado para este colegio.",
                Extensions = { ["traceId"] = context.HttpContext.TraceIdentifier }
            });
            return;
        }
        await next();
    }
}

/// <summary>
/// Excluye un endpoint de <see cref="RequiresModuleAttribute"/> cuando es contexto del portal que necesita
/// cualquier miembro del colegio (por ejemplo, el selector global de año escolar).
/// </summary>
[AttributeUsage(AttributeTargets.Method)]
public sealed class SkipModuleCheckAttribute : Attribute;
