using System.Security.Cryptography;
using System.Text;

namespace Knorooms.Api.Security;

/// <summary>
/// Exige la clave interna compartida BFF → API (cabecera <see cref="HeaderName"/>) cuando
/// <c>Deployment:InternalApiKey</c> está configurada. Debe registrarse antes de UseForwardedHeaders
/// y del resto del pipeline para que un llamador sin clave no pueda influir en nada.
/// Sin clave configurada (p. ej. Development local) el middleware no hace nada.
/// </summary>
public sealed class InternalApiKeyMiddleware(RequestDelegate next, string? expectedKey)
{
    public const string HeaderName = "X-Internal-Api-Key";
    public const string ConfigurationKey = "Deployment:InternalApiKey";

    private readonly byte[]? expectedBytes = string.IsNullOrEmpty(expectedKey)
        ? null
        : Encoding.UTF8.GetBytes(expectedKey);

    public async Task InvokeAsync(HttpContext context)
    {
        if (expectedBytes is null || IsHealthPath(context.Request.Path.Value))
        {
            await next(context);
            return;
        }

        var values = context.Request.Headers[HeaderName];
        if (values.Count == 1 && values[0] is { Length: > 0 } provided &&
            CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(provided), expectedBytes))
        {
            await next(context);
            return;
        }

        // Respuesta deliberadamente genérica: no revela si la cabecera faltaba o era incorrecta
        // y nunca registra el valor recibido.
        context.Response.StatusCode = StatusCodes.Status401Unauthorized;
        await context.Response.WriteAsJsonAsync(new Microsoft.AspNetCore.Mvc.ProblemDetails
        {
            Status = StatusCodes.Status401Unauthorized,
            Title = "Unauthorized",
            Detail = "Solicitud no autorizada.",
            Type = "https://knorooms.com/problems/unauthorized",
            Instance = context.Request.Path,
            Extensions = { ["traceId"] = context.TraceIdentifier }
        }, options: null, contentType: "application/problem+json", cancellationToken: context.RequestAborted);
    }

    // Solo la sonda de vida (sin base de datos) queda exenta; /health/ready consulta PostgreSQL
    // y exigirle la clave evita que terceros generen carga sobre la BD.
    private static bool IsHealthPath(string? path) =>
        path is not null &&
        (path.Equals("/health/live", StringComparison.OrdinalIgnoreCase) ||
         path.Equals("/health/live/", StringComparison.OrdinalIgnoreCase));
}
