using Knorooms.Modules.Modules.Files.Contracts;
using Knorooms.Modules.Modules.Identity.Contracts;

namespace Knorooms.Api.Configuration;

/// <summary>
/// Valida al arranque que todos los secretos y parámetros críticos estén configurados
/// en entornos no locales (staging / producción), fallando rápido antes de aceptar tráfico.
/// </summary>
public static class ProductionConfigurationValidator
{
    public static void ValidateOrThrow(IConfiguration configuration, IHostEnvironment environment, bool releaseJob = false)
    {
        if (environment.IsDevelopment() || environment.IsEnvironment("Testing"))
        {
            if (!string.IsNullOrWhiteSpace(configuration["Deployment:Environment"]))
                throw new InvalidOperationException("El entorno desplegado no puede ejecutarse como Development o Testing.");
            return;
        }

        var errors = new List<string>();

        var connectionString = configuration.GetConnectionString("DefaultConnection");
        if (string.IsNullOrWhiteSpace(connectionString) ||
            connectionString.Contains("CHANGE_ME_LOCAL_DEV_ONLY", StringComparison.OrdinalIgnoreCase))
        {
            errors.Add("ConnectionStrings:DefaultConnection debe configurarse con las credenciales reales de knorooms_app.");
        }

        var tokenOptions = configuration.GetSection(TokenSigningOptions.SectionName).Get<TokenSigningOptions>()
            ?? new TokenSigningOptions();
        try
        {
            var key = tokenOptions.GetSigningKeyBytes();
            if (key.All(value => value == 0)) errors.Add("La clave JWT no puede ser el valor de ejemplo cero.");
        }
        catch (InvalidOperationException ex)
        {
            errors.Add(ex.Message);
        }

        var invitationOptions = configuration.GetSection(InvitationOptions.SectionName).Get<InvitationOptions>()
            ?? new InvitationOptions();
        if (string.IsNullOrWhiteSpace(invitationOptions.SigningKey) || invitationOptions.SigningKey.Trim().Length < 32 ||
            invitationOptions.SigningKey.Distinct().Count() <= 1 || invitationOptions.SigningKey.Contains("CHANGE_ME", StringComparison.OrdinalIgnoreCase))
        {
            errors.Add("Invitations:SigningKey debe configurarse con al menos 32 caracteres.");
        }

        if (string.IsNullOrWhiteSpace(invitationOptions.BaseDomain) ||
            invitationOptions.BaseDomain.Contains("localhost", StringComparison.OrdinalIgnoreCase))
        {
            errors.Add("Invitations:BaseDomain debe apuntar al dominio público real (no localhost).");
        }

        if (string.IsNullOrWhiteSpace(invitationOptions.FromAddress))
        {
            errors.Add("Invitations:FromAddress es obligatorio para enviar correos.");
        }

        if (string.Equals(invitationOptions.Provider, "Resend", StringComparison.OrdinalIgnoreCase) &&
            string.IsNullOrWhiteSpace(invitationOptions.ResendApiKey))
        {
            errors.Add("Invitations:ResendApiKey es obligatorio cuando Invitations:Provider es Resend.");
        }

        var fileStorage = configuration.GetSection(FileStorageOptions.SectionName).Get<FileStorageOptions>()
            ?? new FileStorageOptions();
        if (string.IsNullOrWhiteSpace(fileStorage.ServiceUrl) ||
            fileStorage.ServiceUrl.Contains("localhost", StringComparison.OrdinalIgnoreCase))
        {
            errors.Add("FileStorage:ServiceUrl debe apuntar al almacenamiento S3/R2 real (no localhost).");
        }

        if (string.IsNullOrWhiteSpace(fileStorage.AccessKey) ||
            string.IsNullOrWhiteSpace(fileStorage.SecretKey) ||
            string.IsNullOrWhiteSpace(fileStorage.BucketName))
        {
            errors.Add("FileStorage:AccessKey, FileStorage:SecretKey y FileStorage:BucketName son obligatorios.");
        }

        if (errors.Count > 0)
        {
            throw new InvalidOperationException(
                "Configuración de producción incompleta o insegura:\n- " + string.Join("\n- ", errors));
        }
        DeploymentIsolationValidator.Validate(configuration, environment, releaseJob);
    }
}
