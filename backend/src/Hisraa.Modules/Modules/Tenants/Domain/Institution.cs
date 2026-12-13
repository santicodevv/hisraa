using System.Net.Mail;
using Hisraa.SharedKernel.Domain;
using Hisraa.SharedKernel.Results;
using Hisraa.SharedKernel.Tenancy;

namespace Hisraa.Modules.Modules.Tenants.Domain;

public enum InstitutionStatus
{
    Active = 1,
    Suspended = 2
}

public enum AcademicProfileType
{
    K12School = 1,
    HigherEducation = 2
}

public sealed record InstitutionCreatedDomainEvent(
    Guid EventId,
    DateTimeOffset OccurredOnUtc,
    Guid InstitutionId,
    string Slug,
    string Name) : IDomainEvent
{
    public Guid? TenantId => InstitutionId;
}

public sealed record InstitutionStatusChangedDomainEvent(
    Guid EventId,
    DateTimeOffset OccurredOnUtc,
    Guid InstitutionId,
    InstitutionStatus NewStatus) : IDomainEvent
{
    public Guid? TenantId => InstitutionId;
}

/// <summary>
/// Representa una institución educativa (colegio o universidad) registrada en Hisraa.
/// Su Id actúa como el TenantId canónico en todas las entidades institucionales.
/// </summary>
public sealed class Institution : Entity
{
    public string Slug { get; private set; } = string.Empty;

    public string Name { get; private set; } = string.Empty;

    public InstitutionStatus Status { get; private set; } = InstitutionStatus.Active;

    public AcademicProfileType AcademicProfile { get; private set; } = AcademicProfileType.K12School;

    public string TimeZoneId { get; private set; } = "America/Santo_Domingo";

    public uint Version { get; private set; }

    public string ContactName { get; private set; } = string.Empty;
    public string ContactEmail { get; private set; } = string.Empty;
    public string Phone { get; private set; } = string.Empty;
    public string Address { get; private set; } = string.Empty;
    public string CenterCode { get; private set; } = string.Empty;
    public string LogoUrl { get; private set; } = string.Empty;
    public Guid? LogoFileId { get; private set; }
    public string CompactLogoUrl { get; private set; } = string.Empty;
    public Guid? CompactLogoFileId { get; private set; }
    public string OnboardingOwner { get; private set; } = string.Empty;
    public string OnboardingNotes { get; private set; } = string.Empty;
    public bool WelcomeMeetingCompleted { get; private set; }

    private Institution()
    {
    }

    public static Result<Institution> Create(
        string slug,
        string name,
        AcademicProfileType academicProfile = AcademicProfileType.K12School,
        Guid? explicitId = null)
    {
        var normalizedSlug = slug?.Trim().ToLowerInvariant() ?? string.Empty;
        if (!HostSubdomainParser.IsValidTenantSlug(normalizedSlug))
        {
            return Result.Failure<Institution>(Error.Validation(
                "Institution.InvalidSlug",
                "El subdominio institucional (slug) debe contener solo letras minúsculas, números o guiones y no usar nombres reservados."));
        }

        var trimmedName = name?.Trim() ?? string.Empty;
        if (trimmedName.Length is < 3 or > 160)
        {
            return Result.Failure<Institution>(Error.Validation(
                "Institution.InvalidName",
                "El nombre de la institución debe tener entre 3 y 160 caracteres."));
        }

        var institution = new Institution
        {
            Id = explicitId ?? Guid.CreateVersion7(),
            Slug = normalizedSlug,
            Name = trimmedName,
            Status = InstitutionStatus.Active,
            AcademicProfile = academicProfile,
            TimeZoneId = "America/Santo_Domingo"
        };

        institution.RaiseDomainEvent(new InstitutionCreatedDomainEvent(
            Guid.CreateVersion7(),
            DateTimeOffset.UtcNow,
            institution.Id,
            institution.Slug,
            institution.Name));

        return Result.Success(institution);
    }

    public Result UpdateProfile(string name, string contactName, string contactEmail, string phone,
        string address, string centerCode, string logoUrl, string timeZoneId, string onboardingOwner,
        bool welcomeMeetingCompleted, string onboardingNotes)
    {
        if (string.IsNullOrWhiteSpace(name) || name.Trim().Length is < 3 or > 160)
            return Result.Failure(Error.Validation("Institution.InvalidName", "El nombre debe tener entre 3 y 160 caracteres."));
        if (!string.IsNullOrWhiteSpace(logoUrl) && (!Uri.TryCreate(logoUrl, UriKind.Absolute, out var uri)
            || uri.Scheme != "https" || !string.IsNullOrEmpty(uri.UserInfo)))
            return Result.Failure(Error.Validation("Institution.InvalidLogo", "El logo debe tener una dirección HTTPS válida."));
        if (!TimeZoneInfo.TryFindSystemTimeZoneById(timeZoneId, out _))
            return Result.Failure(Error.Validation("Institution.InvalidTimeZone", "La zona horaria no es válida."));
        Name = name.Trim();
        ContactName = contactName.Trim();
        ContactEmail = contactEmail.Trim().ToLowerInvariant();
        Phone = phone.Trim();
        Address = address.Trim();
        CenterCode = centerCode.Trim();
        LogoUrl = logoUrl.Trim();
        TimeZoneId = timeZoneId.Trim();
        OnboardingOwner = onboardingOwner.Trim();
        OnboardingNotes = onboardingNotes.Trim();
        WelcomeMeetingCompleted = welcomeMeetingCompleted;
        MarkUpdated();
        return Result.Success();
    }

    public Result UpdateTenantSettings(string name, string? contactEmail, string? phone, string? address)
    {
        var trimmedName = name?.Trim() ?? string.Empty;
        if (trimmedName.Length is < 3 or > 160)
        {
            return Result.Failure(Error.Validation(
                "Institution.InvalidName",
                "El nombre del colegio debe tener entre 3 y 160 caracteres."));
        }

        var normalizedEmail = contactEmail?.Trim().ToLowerInvariant() ?? string.Empty;
        if (normalizedEmail.Length > 254)
        {
            return Result.Failure(Error.Validation(
                "Institution.InvalidContactEmail",
                "El correo de contacto no puede exceder los 254 caracteres."));
        }

        if (normalizedEmail.Length > 0 &&
            (!MailAddress.TryCreate(normalizedEmail, out var parsedEmail) ||
             !string.Equals(parsedEmail.Address, normalizedEmail, StringComparison.OrdinalIgnoreCase)))
        {
            return Result.Failure(Error.Validation(
                "Institution.InvalidContactEmail",
                "El formato del correo de contacto no es válido."));
        }

        var trimmedPhone = phone?.Trim() ?? string.Empty;
        if (trimmedPhone.Length > 40)
        {
            return Result.Failure(Error.Validation(
                "Institution.InvalidPhone",
                "El teléfono no puede exceder los 40 caracteres."));
        }

        var trimmedAddress = address?.Trim() ?? string.Empty;
        if (trimmedAddress.Length > 300)
        {
            return Result.Failure(Error.Validation(
                "Institution.InvalidAddress",
                "La dirección no puede exceder los 300 caracteres."));
        }

        Name = trimmedName;
        ContactEmail = normalizedEmail;
        Phone = trimmedPhone;
        Address = trimmedAddress;
        MarkUpdated();
        return Result.Success();
    }

    public void SetLogoFile(Guid fileId, string logoUrl)
    {
        LogoFileId = fileId;
        LogoUrl = logoUrl.Trim();
        MarkUpdated();
    }

    public void ClearLogoFile()
    {
        LogoFileId = null;
        LogoUrl = string.Empty;
        MarkUpdated();
    }

    /// <summary>Logo cuadrado que se muestra en el menú compacto del portal escolar.</summary>
    public void SetCompactLogoFile(Guid fileId, string logoUrl)
    {
        CompactLogoFileId = fileId;
        CompactLogoUrl = logoUrl.Trim();
        MarkUpdated();
    }

    public void ClearCompactLogoFile()
    {
        CompactLogoFileId = null;
        CompactLogoUrl = string.Empty;
        MarkUpdated();
    }

    public Result Suspend()
    {
        if (Status == InstitutionStatus.Suspended)
        {
            return Result.Success();
        }

        Status = InstitutionStatus.Suspended;
        MarkUpdated();
        RaiseDomainEvent(new InstitutionStatusChangedDomainEvent(
            Guid.CreateVersion7(),
            DateTimeOffset.UtcNow,
            Id,
            Status));
        return Result.Success();
    }

    public Result Activate()
    {
        if (Status == InstitutionStatus.Active)
        {
            return Result.Success();
        }

        Status = InstitutionStatus.Active;
        MarkUpdated();
        RaiseDomainEvent(new InstitutionStatusChangedDomainEvent(
            Guid.CreateVersion7(),
            DateTimeOffset.UtcNow,
            Id,
            Status));
        return Result.Success();
    }
}
