using System.Globalization;
using System.Text;
using Knorooms.Modules.Modules.ReportCards.Infrastructure;

namespace Knorooms.UnitTests.Domain;

public sealed class ReportCardPdfRendererTests
{
    [Theory]
    [InlineData(0, 1)]
    [InlineData(18, 1)]
    [InlineData(19, 2)]
    [InlineData(40, 3)]
    public void Render_PaginatesEverySubjectAndWritesSummaryOnlyOnce(int subjectCount, int pageCount)
    {
        var rows = Enumerable.Range(1, subjectCount).Select(index =>
            new ReportCardPdfSubjectRow($"Materia {index:000}", "70.0", "75.0", "80.0", "85.0", "77.5", "Aprobada")).ToArray();
        var document = Encoding.ASCII.GetString(ReportCardPdfRenderer.Render(Model(rows)));

        Assert.StartsWith("%PDF-1.4\n", document);
        Assert.Contains($"/Count {pageCount} >>", document);
        Assert.Equal(pageCount, Count(document, "/Type /Page "));
        Assert.Equal(pageCount, Count(document, "(Asignatura)"));
        Assert.Equal(1, Count(document, "(Promedio general:"));
        Assert.Equal(1, Count(document, "(Docente Tutor de Secci\\363n)"));
        for (var index = 1; index <= subjectCount; index++)
        {
            Assert.Equal(1, Count(document, $"(Materia {index:000})"));
        }
        for (var page = 1; page <= pageCount; page++)
        {
            Assert.Contains($"(P\\341gina {page} de {pageCount})", document);
        }

        AssertValidCrossReferences(document, pageCount);
    }

    [Fact]
    public void Render_EscapesSpanishCharactersAndPdfDelimiters()
    {
        var document = Encoding.ASCII.GetString(ReportCardPdfRenderer.Render(Model(
            [new("Matemáticas (niñez) \\ RD", "0.0", "70.0", "75.0", "80.0", "56.25", "Pendiente")])));

        Assert.Contains(@"(Matem\341ticas \(ni\361ez\) \\ RD)", document);
        Assert.Contains(@"Mar\355a N\372\361ez", document);
        Assert.Contains("(0.0)", document);
    }

    [Fact]
    public void Render_PreservesFractionalThresholdAndTwoDecimalAverage()
    {
        var model = Model([]) with { MinPassingScore = 74.5m, OverallAverage = 77.55m };
        var document = Encoding.ASCII.GetString(ReportCardPdfRenderer.Render(model));
        Assert.Contains("74.5 / 100", document);
        Assert.Contains("Promedio general: 77.55", document);
    }
    private static ReportCardPdfModel Model(IReadOnlyList<ReportCardPdfSubjectRow> rows) => new(
        "Colegio de pruebas", "12345", "Dirección de prueba", "Boleta final", "2026-2027", "FINAL (v1)",
        "María Núñez", "EST-001", "5.º de Secundaria - A", "Matutina", "Política de prueba", 75, 77.5m,
        null, new DateTimeOffset(2026, 12, 10, 12, 0, 0, TimeSpan.Zero), rows, false);

    private static int Count(string value, string token) => value.Split(token, StringSplitOptions.None).Length - 1;

    private static void AssertValidCrossReferences(string document, int pageCount)
    {
        var startXref = document.LastIndexOf("startxref\n", StringComparison.Ordinal);
        Assert.True(startXref >= 0);
        var offset = int.Parse(document[(startXref + "startxref\n".Length)..].Split('\n')[0], CultureInfo.InvariantCulture);
        Assert.StartsWith("xref\n", document[offset..]);
        var lines = document[offset..].Split('\n');
        var objectCount = 5 + pageCount * 2;
        Assert.Equal($"0 {objectCount}", lines[1]);
        Assert.Equal("0000000000 65535 f ", lines[2]);
        for (var number = 1; number < objectCount; number++)
        {
            var objectOffset = int.Parse(lines[2 + number][..10], CultureInfo.InvariantCulture);
            Assert.StartsWith($"{number} 0 obj\n", document[objectOffset..]);
        }
    }
}
