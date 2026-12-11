using System.Net.Mail;
using Hisraa.Modules.Modules.Identity.Contracts;
using Npgsql;

namespace Hisraa.Api.Configuration;

public static class DeploymentIsolationValidator
{
    public static void Validate(IConfiguration config, IHostEnvironment host, bool releaseJob)
    {
        if (host.IsDevelopment() || host.IsEnvironment("Testing"))
        {
            if (!string.IsNullOrWhiteSpace(config["Deployment:Environment"]))
                throw new InvalidOperationException("El entorno desplegado no puede ejecutarse como Development o Testing.");
            return;
        }
        var name = config["Deployment:Environment"];
        var prefix = config["Deployment:ResourcePrefix"] ?? "";
        var domain = config["Deployment:BaseDomain"] ?? "";
        var errors = new List<string>();
        if (name is not ("staging" or "production") || !string.Equals(name, host.EnvironmentName, StringComparison.OrdinalIgnoreCase))
            errors.Add("Deployment:Environment debe coincidir con Staging o Production.");
        if (prefix != "hisraa-" + name || !prefix.EndsWith("-" + name, StringComparison.Ordinal) || prefix.Any(c => !char.IsAsciiLetterLower(c) && !char.IsAsciiDigit(c) && c != '-'))
            errors.Add("Deployment:ResourcePrefix debe identificar explícitamente el entorno.");
        if (!Uri.CheckHostName(domain).Equals(UriHostNameType.Dns) || domain.Contains("localhost", StringComparison.OrdinalIgnoreCase) ||
            (name == "staging" && !domain.StartsWith("staging.", StringComparison.Ordinal)) ||
            (name == "production" && domain.Split('.').Contains("staging", StringComparer.OrdinalIgnoreCase)))
            errors.Add("Deployment:BaseDomain no corresponde al entorno.");
        if (config["Tenancy:BaseDomain"] != domain || config["Invitations:BaseDomain"] != domain || config["Invitations:Scheme"] != "https")
            errors.Add("Los dominios de tenancy e invitaciones deben coincidir con Deployment:BaseDomain usando HTTPS.");
        try
        {
            var connection = new NpgsqlConnectionStringBuilder(config.GetConnectionString("DefaultConnection"));
            var database = prefix.Replace('-', '_');
            if (connection.SslMode != SslMode.VerifyFull || string.IsNullOrWhiteSpace(connection.Password) ||
                connection.Password.Contains("CHANGE_ME", StringComparison.OrdinalIgnoreCase))
                errors.Add("PostgreSQL requiere VerifyFull y una contraseña privada configurada.");
            if (connection.Database != database || connection.Username != database + (releaseJob ? "_migrator" : "_app"))
                errors.Add("La base de datos y el rol no corresponden al entorno o al tipo de proceso.");
        }
        catch (ArgumentException) { errors.Add("La conexión PostgreSQL es inválida."); }
        var storageUrl = config["FileStorage:ServiceUrl"];
        if (!Uri.TryCreate(storageUrl, UriKind.Absolute, out var storage) || storage.Scheme != Uri.UriSchemeHttps ||
            storage.UserInfo.Length != 0 || storage.Query.Length != 0 || storage.Fragment.Length != 0 || storage.IsLoopback ||
            storage.Host.EndsWith(".invalid", StringComparison.OrdinalIgnoreCase) || storage.Host.Equals("example.com", StringComparison.OrdinalIgnoreCase) ||
            storage.Host.EndsWith(".example.com", StringComparison.OrdinalIgnoreCase) || IsPlaceholder(storageUrl))
            errors.Add("FileStorage:ServiceUrl requiere un endpoint HTTPS real sin credenciales, consulta ni fragmento.");
        if (IsPlaceholder(config["FileStorage:AccessKey"]) || IsPlaceholder(config["FileStorage:SecretKey"]))
            errors.Add("Las credenciales de almacenamiento deben ser privadas y no valores de ejemplo.");
        if (!IsEnvironmentBucket(config["FileStorage:BucketName"], prefix)) errors.Add("El bucket no corresponde al entorno.");
        if (config["Authentication:Tokens:Issuer"] != "https://" + domain || config["Authentication:Tokens:Audience"] != prefix + "-api")
            errors.Add("Issuer y Audience deben identificar el entorno.");
        // Producción exige MFA para roles privilegiados. En staging es opcional (decisión del propietario),
        // pero debe declararse de forma explícita para que no quede desactivado por omisión.
        var enforceMfa = config["Authentication:Tokens:EnforceMfaForPrivilegedRoles"];
        if (name == "production" && !config.GetValue<bool>("Authentication:Tokens:EnforceMfaForPrivilegedRoles"))
            errors.Add("MFA debe permanecer obligatorio en producción.");
        if (enforceMfa is not ("true" or "false" or "True" or "False"))
            errors.Add("Authentication:Tokens:EnforceMfaForPrivilegedRoles debe declararse (true o false).");
        if (config.GetValue<bool>("Database:SeedDevelopmentData") || config.GetValue<bool>("Database:AutoMigrateOnStartup"))
            errors.Add("Las semillas de desarrollo y migraciones automáticas deben permanecer desactivadas.");
        if (name == "staging")
        {
            var mail = config.GetSection("Invitations").Get<InvitationOptions>() ?? new();
            // Staging puede abrir el envío a cualquier destinatario (pruebas con varias personas) solo con
            // RestrictRecipients=false explícito; si se restringe, la lista debe ser de buzones exactos.
            if (mail.RestrictRecipients && (mail.AllowedRecipients.Length == 0 || mail.AllowedRecipients.Any(x =>
                x.IndexOfAny(['*', '?']) >= 0 || !MailAddress.TryCreate(x, out var address) || !string.Equals(address.Address, x, StringComparison.OrdinalIgnoreCase))))
                errors.Add("Con RestrictRecipients=true, staging requiere una lista explícita de buzones permitidos.");
        }
        if (errors.Count > 0) throw new InvalidOperationException("Aislamiento de entorno inválido:\n- " + string.Join("\n- ", errors));
    }
    private static bool IsPlaceholder(string? value) => string.IsNullOrWhiteSpace(value) ||
        value.Contains("CHANGE_ME", StringComparison.OrdinalIgnoreCase) || value.Contains("REPLACE_WITH", StringComparison.OrdinalIgnoreCase);


    // Railway Buckets añade un sufijo único al nombre visible (p. ej. hisraa-staging-private-files-x8k2m1):
    // se acepta solo ese sufijo alfanumérico en minúsculas sobre el nombre exacto del entorno.
    private static bool IsEnvironmentBucket(string? bucket, string prefix)
    {
        var expected = prefix + "-private-files";
        if (string.Equals(bucket, expected, StringComparison.Ordinal)) return true;
        if (bucket is null || !bucket.StartsWith(expected + "-", StringComparison.Ordinal)) return false;
        var suffix = bucket[(expected.Length + 1)..];
        return suffix.Length is >= 4 and <= 16 && suffix.All(c => char.IsAsciiLetterLower(c) || char.IsAsciiDigit(c));
    }
}
