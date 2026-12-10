using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace Knorooms.Modules.Modules.Grading.Contracts;

public static class GradingWorkflowRules
{
    public static readonly IReadOnlyList<string> Periods = new[] { "P1", "P2", "P3", "P4" };
    public const string FinalCalculation = "FourPeriodArithmeticMean";
    public static string Hash(IEnumerable<string> values) => Convert.ToHexStringLower(SHA256.HashData(
        Encoding.UTF8.GetBytes(string.Join(",", values.Order(StringComparer.Ordinal)))));
    public static string RosterFingerprint(IEnumerable<Guid> ids) => Hash(ids.Select(x => x.ToString("D")));
    public static decimal Average(IEnumerable<decimal> scores) => Math.Round(scores.Average(), 2, MidpointRounding.AwayFromZero);
    public static bool SupportsAnnualFinal(string json)
    {
        try
        {
            using var doc = JsonDocument.Parse(json);
            var root = doc.RootElement;
            return root.TryGetProperty("FinalCalculation", out var formula) && formula.GetString() == FinalCalculation &&
                root.TryGetProperty("EnabledPeriods", out var periods) && periods.ValueKind == JsonValueKind.Array &&
                periods.EnumerateArray().Select(x => x.GetString()).Order().SequenceEqual(Periods.Order());
        }
        catch (JsonException) { return false; }
    }
}
