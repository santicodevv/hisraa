using FluentValidation;

namespace Hisraa.Api.Contracts;

public sealed record UpsertAdmissionApplicationRequest(
    Guid AcademicYearId,
    Guid RequestedGradeLevelId,
    string FirstName,
    string LastName,
    DateOnly BirthDate,
    string GuardianFullName,
    string GuardianRelationship,
    string? Sex = null,
    string? Nationality = null,
    string? BirthPlace = null,
    string? NationalIdNumber = null,
    string? Province = null,
    string? Municipality = null,
    string? Sector = null,
    string? StreetAddress = null,
    string? PreviousSchoolName = null,
    string? PreviousSchoolCode = null,
    string? GuardianPhoneNumber = null,
    string? GuardianEmail = null,
    string? GuardianNationalIdNumber = null,
    string? Notes = null,
    IReadOnlyList<Guid>? ReceivedRequirementIds = null);

public sealed record AcceptAdmissionApplicationRequest(string StudentCode);

public sealed record RejectAdmissionApplicationRequest(string Reason);

public sealed class UpsertAdmissionApplicationRequestValidator : AbstractValidator<UpsertAdmissionApplicationRequest>
{
    private static readonly string[] AllowedSex = ["Unspecified", "Male", "Female"];

    public UpsertAdmissionApplicationRequestValidator()
    {
        RuleFor(x => x.AcademicYearId).NotEmpty().WithMessage("Selecciona el año escolar.");
        RuleFor(x => x.RequestedGradeLevelId).NotEmpty().WithMessage("Selecciona el grado solicitado.");
        RuleFor(x => x.FirstName).NotEmpty().WithMessage("Los nombres del estudiante son obligatorios.").MinimumLength(2).MaximumLength(120);
        RuleFor(x => x.LastName).NotEmpty().WithMessage("Los apellidos del estudiante son obligatorios.").MinimumLength(2).MaximumLength(120);
        RuleFor(x => x.BirthDate)
            .Must(d => d.Year >= 1995 && d <= DateOnly.FromDateTime(DateTime.UtcNow))
            .WithMessage("Indica una fecha de nacimiento válida.");
        RuleFor(x => x.Sex).Must(s => s is null || AllowedSex.Contains(s, StringComparer.OrdinalIgnoreCase))
            .WithMessage("Sexo no válido.");
        RuleFor(x => x.GuardianFullName).NotEmpty().WithMessage("El nombre del tutor es obligatorio.").MaximumLength(160);
        RuleFor(x => x.GuardianRelationship).NotEmpty().WithMessage("El parentesco del tutor es obligatorio.").MaximumLength(40);
        RuleFor(x => x).Must(x => !string.IsNullOrWhiteSpace(x.GuardianPhoneNumber) || !string.IsNullOrWhiteSpace(x.GuardianEmail))
            .WithName("GuardianPhoneNumber").WithMessage("Indica al menos un teléfono o correo del tutor.");
        RuleFor(x => x.GuardianEmail).EmailAddress().WithMessage("El correo del tutor no tiene un formato válido.")
            .MaximumLength(254).When(x => !string.IsNullOrWhiteSpace(x.GuardianEmail));
        RuleFor(x => x.GuardianPhoneNumber).MaximumLength(32);
        RuleFor(x => x.Nationality).MaximumLength(64);
        RuleFor(x => x.BirthPlace).MaximumLength(160);
        RuleFor(x => x.NationalIdNumber).MaximumLength(32);
        RuleFor(x => x.GuardianNationalIdNumber).MaximumLength(32);
        RuleFor(x => x.Province).MaximumLength(64);
        RuleFor(x => x.Municipality).MaximumLength(64);
        RuleFor(x => x.Sector).MaximumLength(80);
        RuleFor(x => x.StreetAddress).MaximumLength(200);
        RuleFor(x => x.PreviousSchoolName).MaximumLength(160);
        RuleFor(x => x.PreviousSchoolCode).MaximumLength(32);
        RuleFor(x => x.Notes).MaximumLength(1000);
        RuleFor(x => x.ReceivedRequirementIds).Must(ids => ids is null || ids.Count <= 50)
            .WithMessage("Demasiados documentos marcados.");
    }
}

public sealed class AcceptAdmissionApplicationRequestValidator : AbstractValidator<AcceptAdmissionApplicationRequest>
{
    public AcceptAdmissionApplicationRequestValidator()
    {
        RuleFor(x => x.StudentCode)
            .NotEmpty().WithMessage("El código de expediente es obligatorio (ej. EST-2026-001).")
            .MinimumLength(3).MaximumLength(32);
    }
}

public sealed class RejectAdmissionApplicationRequestValidator : AbstractValidator<RejectAdmissionApplicationRequest>
{
    public RejectAdmissionApplicationRequestValidator()
    {
        RuleFor(x => x.Reason)
            .NotEmpty().WithMessage("Indica el motivo del rechazo.")
            .MinimumLength(5).WithMessage("El motivo debe tener al menos 5 caracteres.")
            .MaximumLength(500);
    }
}
