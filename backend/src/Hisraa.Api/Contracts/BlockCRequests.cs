using FluentValidation;
using Hisraa.Modules.Modules.Academic.Contracts;
using Hisraa.Modules.Modules.Students.Contracts;

namespace Hisraa.Api.Contracts;

public sealed record UpsertAcademicPeriodsRequest(IReadOnlyList<UpsertAcademicPeriodItem> Periods);

public sealed record BulkStudentImportRequest(
    bool DryRun,
    Guid? SectionId,
    IReadOnlyList<BulkStudentImportRow> Rows);

public sealed class UpsertAcademicPeriodsRequestValidator : AbstractValidator<UpsertAcademicPeriodsRequest>
{
    public UpsertAcademicPeriodsRequestValidator()
    {
        RuleFor(x => x.Periods)
            .NotEmpty().WithMessage("Debe proporcionar al menos un período académico.")
            .Must(p => p.Count <= 4).WithMessage("El máximo permitido es de 4 períodos (P1–P4).");
    }
}

public sealed class BulkStudentImportRequestValidator : AbstractValidator<BulkStudentImportRequest>
{
    public BulkStudentImportRequestValidator()
    {
        RuleFor(x => x.Rows)
            .NotEmpty().WithMessage("Debe incluir al menos una fila para importar.")
            .Must(r => r.Count <= 500).WithMessage("El máximo permitido por lote es de 500 filas.");
    }
}
