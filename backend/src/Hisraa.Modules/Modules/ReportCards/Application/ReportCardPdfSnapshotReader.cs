using System.Text.Json;
using Hisraa.Modules.Modules.Grading.Contracts;
using Hisraa.Modules.Modules.ReportCards.Contracts;
using Hisraa.SharedKernel.Results;

namespace Hisraa.Modules.Modules.ReportCards.Application;

internal sealed record ReportCardSnapshotRow(Guid SubjectId, bool IsTechnical, ReportCardRowDto Row);

internal sealed record ReportCardPdfSnapshotContent(
    IReadOnlyList<ReportCardSnapshotRow> Rows,
    decimal OverallAverage,
    string? StudentFullName,
    string? StudentCode,
    string? AcademicYearName,
    string? SectionLabel,
    string? TechnicalTrackName);

internal static class ReportCardPdfSnapshotReader
{
    private static readonly JsonSerializerOptions Options = new() { PropertyNameCaseInsensitive = true };

    public static decimal? ReadMinimumPassingScore(string? rulesJson)
    {
        try
        {
            var policy = JsonSerializer.Deserialize<PolicyPayload>(rulesJson ?? "{}", Options);
            return policy?.MinPassingScore is >= 1 and <= 100 ? policy.MinPassingScore : null;
        }
        catch (JsonException)
        {
            return null;
        }
    }

    public static Result<ReportCardPdfSnapshotContent> Read(string payloadJson, decimal minimum)
    {
        try
        {
            var payload = JsonSerializer.Deserialize<SnapshotPayload>(payloadJson, Options);
            if (payload is null) return Unsupported();

            var rows = new List<ReportCardSnapshotRow>();
            var scores = new List<decimal>();
            if (payload.Kind == "AnnualFinal")
            {
                var student = payload.Student;
                if (student?.Subjects is not { Count: > 0 } || payload.Subjects is not { Count: > 0 } ||
                    student.Subjects.Count != payload.Subjects.Count ||
                    payload.Subjects.Any(x => x is null || x.SubjectId == Guid.Empty || string.IsNullOrWhiteSpace(x.SubjectName)) ||
                    payload.Subjects.Select(x => x.SubjectId).Distinct().Count() != payload.Subjects.Count ||
                    student.Subjects.Where(x => x is not null).Select(x => x.SubjectId).Distinct().Count() != student.Subjects.Count)
                    return Unsupported();

                foreach (var subject in payload.Subjects)
                {
                    if (string.IsNullOrWhiteSpace(subject.SubjectName)) return Unsupported();
                    var result = student.Subjects.SingleOrDefault(x => x.SubjectId == subject.SubjectId);
                    if (result is null || result.PeriodScores is null ||
                        result.PeriodScores.Count != GradingWorkflowRules.Periods.Count ||
                        GradingWorkflowRules.Periods.Any(period => !result.PeriodScores.ContainsKey(period)) ||
                        result.PeriodScores.Values.Any(x => x is < 0 or > 100) || result.FinalScore is not (>= 0 and <= 100) ||
                        result.FinalScore != GradingWorkflowRules.Average(result.PeriodScores.Values))
                        return Unsupported();

                    rows.Add(new(subject.SubjectId, subject.IsTechnical, new(subject.SubjectName, result.PeriodScores["P1"], result.PeriodScores["P2"],
                        result.PeriodScores["P3"], result.PeriodScores["P4"], result.FinalScore, result.FinalScore.Value >= minimum)));
                    scores.Add(result.FinalScore.Value);
                }
            }
            else if (payload.Kind is null && payload.Subjects is { Count: > 0 })
            {
                // Formato histórico: Subjects contiene NumericScore, no un catálogo separado.
                foreach (var subject in payload.Subjects)
                {
                    if (subject is null || string.IsNullOrWhiteSpace(subject.SubjectName) || subject.NumericScore is not (>= 0 and <= 100))
                        return Unsupported();
                    var score = subject.NumericScore.Value;
                    rows.Add(new(subject.SubjectId, false, new(subject.SubjectName, null, null, null, null, score, score >= minimum)));
                    scores.Add(score);
                }
            }
            else return Unsupported();

            return Result.Success(new ReportCardPdfSnapshotContent(rows,
                GradingWorkflowRules.Average(scores), payload.Student?.StudentFullName ?? payload.StudentFullName,
                payload.Student?.StudentCode ?? payload.StudentCode, payload.AcademicYearName, payload.SectionLabel,
                payload.Student?.TechnicalTrackName));
        }
        catch (JsonException)
        {
            return Unsupported();
        }
    }

    private static Result<ReportCardPdfSnapshotContent> Unsupported() => Result.Failure<ReportCardPdfSnapshotContent>(
        Error.Conflict("ReportCard.UnsupportedSnapshotFormat", "El formato de esta boleta histórica no permite generar un PDF completo. Sus datos originales se conservan."));

    private sealed record PolicyPayload(decimal? MinPassingScore);
    private sealed record SubjectPayload(Guid SubjectId, string? SubjectName, decimal? NumericScore, bool IsTechnical = false);
    private sealed record AnnualScorePayload(Guid SubjectId, IReadOnlyDictionary<string, decimal>? PeriodScores, decimal? FinalScore);
    private sealed record AnnualStudentPayload(string? StudentFullName, string? StudentCode, IReadOnlyList<AnnualScorePayload>? Subjects, string? TechnicalTrackName = null);
    private sealed record SnapshotPayload(string? Kind, AnnualStudentPayload? Student,
        IReadOnlyList<SubjectPayload>? Subjects, string? StudentFullName, string? StudentCode,
        string? AcademicYearName, string? SectionLabel);
}
