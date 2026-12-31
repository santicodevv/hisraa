using Hisraa.Modules.Modules.Enrollments.Domain;
using Hisraa.Modules.Modules.ReportCards.Contracts;

namespace Hisraa.Modules.Modules.ReportCards.Application;

/// <summary>Desglose de una recuperación para el boletín, con los mismos pesos y redondeo que decide <see cref="SubjectRecovery"/>.</summary>
internal static class ReportCardRecoveryColumns
{
    public static ReportCardRecoveryDto Create(decimal final, decimal? completive, decimal? extraordinary, decimal minimum)
    {
        var (completiveStatus, completiveResult) = SubjectRecovery.Resolve(final, completive, null, minimum);
        // Si aprobó en la completiva no hay extraordinaria que mostrar.
        var applicable = completiveStatus == RecoveryStatus.PendingExtraordinary ? extraordinary : null;
        var (status, result) = SubjectRecovery.Resolve(final, completive, applicable, minimum);
        return new(status.ToString(),
            Exam(final, completive, completiveResult, SubjectRecovery.CompletiveFinalWeight),
            Exam(final, applicable, result, SubjectRecovery.ExtraordinaryFinalWeight));
    }

    private static ReportCardExamDto? Exam(decimal final, decimal? score, decimal? result, decimal finalWeight)
    {
        if (score is not { } exam || result is not { } total) return null;
        // La regla solo redondea el total: la parte del examen es lo que falta para que ambas sumen el resultado impreso.
        var finalShare = Math.Round(final * finalWeight, 2, MidpointRounding.AwayFromZero);
        return new(finalShare, exam, total - finalShare, total);
    }
}
