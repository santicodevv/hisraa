using Hisraa.SharedKernel.Domain;
using Hisraa.SharedKernel.Results;

namespace Hisraa.Modules.Modules.ReportCards.Domain;

/// <summary>Observación del tutor que se imprime en el boletín de un estudiante para un período o la final.</summary>
public sealed class ReportCardObservation : TenantScopedEntity
{
    public const int MaxLength = 400;
    public static readonly IReadOnlyList<string> PeriodCodes = ["P1", "P2", "P3", "P4", "FINAL"];

    public Guid EnrollmentId { get; private set; }

    public string PeriodCode { get; private set; } = string.Empty;

    public string Text { get; private set; } = string.Empty;

    public Guid AuthorMembershipId { get; private set; }

    private ReportCardObservation()
    {
    }

    public static Result<ReportCardObservation> Create(Guid tenantId, Guid enrollmentId, string periodCode, string text, Guid authorMembershipId)
    {
        if (tenantId == Guid.Empty || enrollmentId == Guid.Empty || authorMembershipId == Guid.Empty || !PeriodCodes.Contains(periodCode))
        {
            return Result.Failure<ReportCardObservation>(Error.Validation("ReportCardObservation.InvalidData", "Faltan datos de la observación."));
        }

        var observation = new ReportCardObservation
        {
            Id = Guid.CreateVersion7(),
            TenantId = tenantId,
            EnrollmentId = enrollmentId,
            PeriodCode = periodCode
        };
        var written = observation.Write(text, authorMembershipId);
        return written.IsSuccess ? Result.Success(observation) : Result.Failure<ReportCardObservation>(written.Error);
    }

    public Result Write(string text, Guid authorMembershipId)
    {
        // Una sola línea lógica: el boletín la acomoda en su recuadro.
        var normalized = string.Join(' ', (text ?? string.Empty).Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
        normalized = string.Concat(normalized.Where(c => !char.IsControl(c)));
        if (normalized.Length is 0 or > MaxLength)
        {
            return Result.Failure(Error.Validation("ReportCardObservation.InvalidText", $"La observación debe tener entre 1 y {MaxLength} caracteres."));
        }

        Text = normalized;
        AuthorMembershipId = authorMembershipId;
        MarkUpdated();
        return Result.Success();
    }
}
