using System.Net;
using Microsoft.AspNetCore.HttpOverrides;

namespace Knorooms.Api.Configuration;

/// <summary>
/// Configuración de cabeceras reenviadas (X-Forwarded-For / X-Forwarded-Proto)
/// para resolver la IP real del cliente cuando la API opera detrás del BFF y reverse proxy.
/// </summary>
public sealed class ReverseProxyOptions
{
    public const string SectionName = "ReverseProxy";

    public bool TrustForwardedHeaders { get; set; } = true;

    public int ForwardLimit { get; set; } = 2;

    public string[] KnownProxies { get; set; } = [];

    public string[] KnownNetworks { get; set; } = [];

    public void ApplyTo(ForwardedHeadersOptions options)
    {
        options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
        options.ForwardLimit = Math.Clamp(ForwardLimit, 1, 10);

        if (!TrustForwardedHeaders)
        {
            return;
        }

        if (KnownProxies.Length == 0 && KnownNetworks.Length == 0)
        {
            // En despliegues en red privada (Docker/Railway/Fly), el BFF y proxy interno se conectan por red privada.
            // Limpiar listas por defecto permite aceptar X-Forwarded-For con límite estricto de saltos (ForwardLimit).
            options.KnownIPNetworks.Clear();
            options.KnownProxies.Clear();
            return;
        }

        foreach (var proxy in KnownProxies)
        {
            if (IPAddress.TryParse(proxy.Trim(), out var ip))
            {
                options.KnownProxies.Add(ip);
            }
        }

        foreach (var cidr in KnownNetworks)
        {
            var parts = cidr.Trim().Split('/', StringSplitOptions.TrimEntries);
            if (parts.Length == 2 &&
                IPAddress.TryParse(parts[0], out var prefix) &&
                int.TryParse(parts[1], out var prefixLength))
            {
                options.KnownIPNetworks.Add(new System.Net.IPNetwork(prefix, prefixLength));
            }
        }
    }
}

public static class ClientIpResolver
{
    public static string Resolve(HttpContext context)
    {
        var ip = context.Connection.RemoteIpAddress;
        if (ip is null)
        {
            return "unknown";
        }

        return ip.IsIPv4MappedToIPv6 ? ip.MapToIPv4().ToString() : ip.ToString();
    }
}
