using System.Globalization;
using System.IO.Compression;
using System.Text;
using Hisraa.Modules.Modules.ReportCards.Application;
using Hisraa.Modules.Modules.ReportCards.Contracts;
using Hisraa.Modules.Modules.ReportCards.Infrastructure;

namespace Hisraa.UnitTests.Domain;

public sealed class ReportCardPdfRendererTests
{
    [Theory]
    [InlineData(0, 1)]
    [InlineData(12, 1)]
    [InlineData(40, 2)]
    [InlineData(90, 4)]
    public void Render_PaginatesEverySubjectAndSignsOnlyOnce(int subjectCount, int pageCount)
    {
        var document = Render(Document() with
        {
            Subjects = Enumerable.Range(1, subjectCount).Select(index => Row($"Materia {index:000}")).ToArray()
        });

        Assert.StartsWith("%PDF-1.4\n", document);
        Assert.Contains($"/Count {pageCount} >>", document);
        Assert.Equal(pageCount, Count(document, "/Type /Page "));
        Assert.Equal(1, Count(document, "(Promedio final:"));
        Assert.Equal(1, Count(document, "(Secretar\\355a docente)"));
        for (var index = 1; index <= subjectCount; index++) Assert.Equal(1, Count(document, $"(Materia {index:000})"));
        for (var page = 1; page <= pageCount; page++) Assert.Contains($"(P\\341gina {page} de {pageCount})", document);
        AssertValidCrossReferences(document);
    }

    [Fact]
    public void Render_EscapesSpanishCharactersAndPdfDelimiters()
    {
        var document = Render(Document() with { Subjects = [Row("Matemáticas (niñez) \\ RD")] });
        Assert.Contains(@"(Matem\341ticas \(ni\361ez\) \\ RD)", document);
        Assert.Contains(@"Mar\355a N\372\361ez", document);
    }

    [Fact]
    public void Render_KeepsDecimalsAndHighlightsTheFailedScoreOfThePeriod()
    {
        var document = Render(Document() with
        {
            PeriodCode = "P2",
            MinPassingScore = 74.5m,
            Average = 77.55m,
            Subjects = [new("Historia", 90, 74.25m, null, null, null, false)]
        });
        Assert.Contains("(Bolet\\355n \\267 Per\\355odo P2)", document);
        Assert.Contains("Promedio de P2: 77.55", document);
        Assert.Contains("aprobar: 74.5)", document);
        // Solo la nota del período va en rojo; las que faltan quedan en blanco, como en el registro.
        Assert.Equal(1, Count(document, "0.863 0.149 0.149 rg /F2"));
        Assert.Contains("/MediaBox [0 0 792 612]", document);
    }

    [Fact]
    public void Render_SeparatesTechnicalModulesAndShowsRecoveriesAndObservation()
    {
        var document = Render(Document() with
        {
            TechnicalTrackName = "Informática",
            TechnicalSubjects = [Row("Redes I")],
            Subjects = [Row("Historia") with { Final = 60, IsPassing = false, Recovery = ReportCardRecoveryColumns.Create(60, 71, 80, 70) }],
            Observation = string.Join(' ', Enumerable.Repeat("Participa", 40))
        });
        Assert.Contains(@"(M\323DULOS FORMATIVOS \227 INFORM\301TICA)", document);
        Assert.Contains("(Redes I)", document);
        // 60 y 71 dan 65.5 en la completiva; con 80 en la extraordinaria llega a 74.
        foreach (var value in new[] { "30", "71", "35.5", "65.5", "18", "80", "56", "74" }) Assert.Contains($"({value})", document);
        Assert.Equal(40, Count(document, "Participa"));

        Assert.DoesNotContain("FORMATIVOS", Render(Document()));
    }

    [Fact]
    public void Render_KeepsLongModuleNamesComplete()
    {
        const string name = "Mantenimiento e instalacion de equipos y sistemas informaticos";
        Assert.Contains($"({name})", Render(Document() with { Subjects = [Row(name)] }));
    }

    [Fact]
    public void Recovery_ShowsOnlyTheExamsThatApply()
    {
        var pending = ReportCardRecoveryColumns.Create(60, null, null, 70);
        Assert.Equal(("PendingCompletive", null, null), (pending.Status, pending.Completive, pending.Extraordinary));

        var recovered = ReportCardRecoveryColumns.Create(60, 80, 90, 70);
        Assert.Equal("Recovered", recovered.Status);
        Assert.Equal(new ReportCardExamDto(30, 80, 40, 70), recovered.Completive);
        Assert.Null(recovered.Extraordinary);

        var failed = ReportCardRecoveryColumns.Create(60, 60, 50, 70);
        Assert.Equal("Failed", failed.Status);
        Assert.Equal(new ReportCardExamDto(18, 50, 35, 53), failed.Extraordinary);
    }

    [Fact]
    public void Recovery_SharesAddUpToTheRoundedResult()
    {
        var completive = ReportCardRecoveryColumns.Create(60.01m, 80.01m, null, 70).Completive;
        Assert.Equal(new ReportCardExamDto(30.01m, 80.01m, 40.00m, 70.01m), completive);

        var extraordinary = ReportCardRecoveryColumns.Create(50.05m, 50, 60.05m, 70).Extraordinary!;
        Assert.Equal(new ReportCardExamDto(15.02m, 60.05m, 42.03m, 57.05m), extraordinary);
    }

    [Fact]
    public void Render_PutsEachStudentOnTheirOwnPageAndSharesOneLogo()
    {
        var logo = PdfImage.TryCreate(Png(2, 2, [255, 0, 0, 255, 0, 0, 0, 0, 0, 0, 255, 255, 0, 255, 0, 128]))!;
        var pdf = Encoding.Latin1.GetString(ReportCardPdfRenderer.Render([Document(), Document() with { StudentFullName = "Pedro Gil" }], logo));
        Assert.Contains("/Count 2 >>", pdf);
        Assert.Equal(1, Count(pdf, "/Subtype /Image"));
        Assert.Equal(2, Count(pdf, "/Logo Do"));
        AssertValidCrossReferences(pdf);
    }

    [Fact]
    public void Image_BlendsPngTransparencyOverWhite()
    {
        var logo = PdfImage.TryCreate(Png(2, 1, [255, 0, 0, 255, 10, 20, 30, 0]))!;
        Assert.Equal((2, 1), (logo.Width, logo.Height));
        using var stream = new ZLibStream(new MemoryStream(logo.Data), CompressionMode.Decompress);
        using var pixels = new MemoryStream();
        stream.CopyTo(pixels);
        Assert.Equal(new byte[] { 255, 0, 0, 255, 255, 255 }, pixels.ToArray());
    }

    [Fact]
    public void Image_RejectsDamagedOrUnsupportedFilesInsteadOfFailing()
    {
        var valid = Png(2, 2, new byte[16]);
        Assert.Null(PdfImage.TryCreate([]));
        Assert.Null(PdfImage.TryCreate("<svg/>"u8.ToArray()));
        Assert.Null(PdfImage.TryCreate(Png(2, 3, new byte[16])));
        Assert.Null(PdfImage.TryCreate([0xFF, 0xD8, 0xFF, 0xC0, 0, 17]));
        for (var length = 0; length < valid.Length - 12; length++) Assert.Null(PdfImage.TryCreate(valid[..length]));
    }

    private static string Render(ReportCardDocumentDto document) => Encoding.ASCII.GetString(ReportCardPdfRenderer.Render([document]));

    private static ReportCardRowDto Row(string name) => new(name, 70, 75, 80, 85, 77.5m, true);

    private static ReportCardDocumentDto Document() => new(Guid.NewGuid(), "FINAL", "Colegio de pruebas", "12345", "Dirección de prueba",
        "2026-2027", "5.º de Secundaria · Sección A", "Matutina", "María Núñez", "EST-001", null, "Luis Tutor", 75, 77.5m,
        new DateTimeOffset(2026, 12, 10, 12, 0, 0, TimeSpan.Zero), 1, false, [Row("Lengua Española")], [], null, false);

    private static byte[] Png(int width, int height, byte[] rgba)
    {
        using var file = new MemoryStream();
        file.Write([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
        void Chunk(string type, byte[] data)
        {
            file.Write([(byte)(data.Length >> 24), (byte)(data.Length >> 16), (byte)(data.Length >> 8), (byte)data.Length]);
            file.Write(Encoding.ASCII.GetBytes(type));
            file.Write(data);
            file.Write(new byte[4]);
        }
        using var raw = new MemoryStream();
        using (var zlib = new ZLibStream(raw, CompressionLevel.Fastest, leaveOpen: true))
            foreach (var row in rgba.Chunk(width * 4)) { zlib.WriteByte(0); zlib.Write(row); }
        Chunk("IHDR", [0, 0, 0, (byte)width, 0, 0, 0, (byte)height, 8, 6, 0, 0, 0]);
        Chunk("IDAT", raw.ToArray());
        Chunk("IEND", []);
        return file.ToArray();
    }

    private static int Count(string value, string token) => value.Split(token, StringSplitOptions.None).Length - 1;

    private static void AssertValidCrossReferences(string document)
    {
        var startXref = document.LastIndexOf("startxref\n", StringComparison.Ordinal);
        var offset = int.Parse(document[(startXref + "startxref\n".Length)..].Split('\n')[0], CultureInfo.InvariantCulture);
        Assert.StartsWith("xref\n", document[offset..]);
        var lines = document[offset..].Split('\n');
        var objectCount = int.Parse(lines[1].Split(' ')[1], CultureInfo.InvariantCulture);
        for (var number = 1; number < objectCount; number++)
        {
            var objectOffset = int.Parse(lines[2 + number][..10], CultureInfo.InvariantCulture);
            Assert.StartsWith($"{number} 0 obj\n", document[objectOffset..]);
        }
    }
}
