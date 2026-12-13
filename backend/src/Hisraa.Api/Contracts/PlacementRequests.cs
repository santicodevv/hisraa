using FluentValidation;

namespace Hisraa.Api.Contracts;

public sealed record PlacementItemRequest(Guid StudentId, Guid SectionId);

public sealed record PlaceStudentsRequest(Guid AcademicYearId, IReadOnlyList<PlacementItemRequest> Items);

public sealed class PlaceStudentsRequestValidator : AbstractValidator<PlaceStudentsRequest>
{
    public PlaceStudentsRequestValidator()
    {
        RuleFor(x => x.AcademicYearId).NotEmpty().WithMessage("Selecciona el año escolar.");
        RuleFor(x => x.Items).NotEmpty().WithMessage("Selecciona al menos un estudiante.")
            .Must(items => items is null || items.Count <= 1000).WithMessage("Máximo 1000 estudiantes por guardado.");
        RuleForEach(x => x.Items).ChildRules(item =>
        {
            item.RuleFor(x => x.StudentId).NotEmpty();
            item.RuleFor(x => x.SectionId).NotEmpty().WithMessage("Elige una sección.");
        });
    }
}
