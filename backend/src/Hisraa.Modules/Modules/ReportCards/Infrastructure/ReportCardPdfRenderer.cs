using System.Globalization;
using System.Text;
using Hisraa.Modules.Modules.ReportCards.Contracts;

namespace Hisraa.Modules.Modules.ReportCards.Infrastructure;

/// <summary>
/// Boletín imprimible en PDF 1.4 vectorial, sin dependencias nativas ni licencias externas. Cada estudiante empieza en
/// hoja nueva; si sus materias no caben, continúa en otra. Usa WinAnsi para escribir bien tildes y eñes.
/// </summary>
internal static class ReportCardPdfRenderer
{
    private const double Left = 40, Right = 572, Width = Right - Left, Bottom = 56, RowHeight = 17;
    private const double SignatureHeight = 62;
    private static readonly double[] ScoreColumns = [330, 376, 422, 468, 526];

    private const string Blue = "0.145 0.388 0.922", BlueSoft = "0.937 0.965 1", Ink = "0.059 0.09 0.165",
        Muted = "0.392 0.455 0.545", Line = "0.886 0.91 0.941", Soft = "0.973 0.98 0.988", White = "1 1 1", Danger = "0.863 0.149 0.149";

    public static byte[] Render(IReadOnlyList<ReportCardDocumentDto> documents, PdfImage? logo = null) =>
        Assemble(documents.SelectMany(document => new Sheet(document, logo).Draw()).ToArray(), logo);

    /// <summary>Hojas de un estudiante: el cursor baja y abre otra hoja cuando lo siguiente no cabe.</summary>
    private sealed class Sheet(ReportCardDocumentDto document, PdfImage? logo)
    {
        private readonly List<StringBuilder> pages = [];
        private double y;
        private StringBuilder Page => pages[^1];
        private bool IsFinal => document.PeriodCode == "FINAL";

        public string[] Draw()
        {
            NewPage();
            Table(document.Subjects, "Asignatura");
            if (document.TechnicalSubjects.Count > 0)
            {
                y -= 12;
                Table(document.TechnicalSubjects, string.IsNullOrWhiteSpace(document.TechnicalTrackName) ? "Módulos técnicos" : $"Módulos técnicos — {document.TechnicalTrackName}");
            }

            Summary();
            Recoveries();
            Observation();
            Signatures();
            for (var i = 0; i < pages.Count; i++)
            {
                Text(pages[i], Left, 32, $"{document.StudentFullName} · {document.StudentCode}", 7.5, false, Muted);
                TextRight(pages[i], Right, 32, $"Página {i + 1} de {pages.Count}", 7.5, false, Muted);
            }
            return pages.Select(x => x.ToString()).ToArray();
        }

        private void NewPage()
        {
            pages.Add(new StringBuilder(4096));
            // Encabezado: logo (o iniciales), colegio y título del boletín.
            if (logo is not null)
            {
                var scale = Math.Min(120d / logo.Width, 48d / logo.Height);
                double w = logo.Width * scale, h = logo.Height * scale;
                Page.Append(CultureInfo.InvariantCulture, $"q {w:0.##} 0 0 {h:0.##} {Left:0.##} {700 + (48 - h) / 2:0.##} cm /Logo Do Q\n");
                Heading(Left + w + 14);
            }
            else
            {
                Rect(Page, Left, 700, 48, 48, BlueSoft, BlueSoft);
                TextCenter(Page, Left + 24, 717, Initials(document.InstitutionName), 18, true, Blue);
                Heading(Left + 62);
            }

            Rect(Page, Left, 688, Width, 2, Blue, Blue);
            Rect(Page, Left, 634, Width, 44, Soft, Line);
            Field(Left + 12, 662, "Estudiante", document.StudentFullName, 215);
            Field(Left + 240, 662, "Código", document.StudentCode, 90);
            Field(Left + 345, 662, "Grado y sección", document.SectionLabel, 178);
            y = 634 - 14;

            void Heading(double x)
            {
                var meta = string.Join("  ·  ", new[]
                {
                    string.IsNullOrWhiteSpace(document.CenterCode) ? null : $"Código MINERD {document.CenterCode}",
                    string.IsNullOrWhiteSpace(document.Address) ? null : document.Address
                }.OfType<string>());
                var title = IsFinal ? "Boletín final" : $"Boletín · Período {document.PeriodCode}";
                var titleX = Right - Measure(title, 13, true);
                Text(Page, x, 730, Fit(document.InstitutionName, titleX - x - 14, 14, true), 14, true, Ink);
                Text(Page, x, 714, Fit(meta, 420 - x, 8, false), 8, false, Muted);
                Text(Page, titleX, 730, title, 13, true, Blue);
                TextRight(Page, Right, 714, $"{document.AcademicYearName}  ·  {document.ShiftLabel}", 8, false, Muted);
                var issued = $"Emitido {ToLocal(document.IssuedAtUtc):dd/MM/yyyy}" + (document.VersionNumber > 1 ? $"  ·  Versión {document.VersionNumber}" : "");
                TextRight(Page, Right, 702, issued, 8, false, Muted);
            }
        }

        private void Field(double x, double top, string label, string value, double width)
        {
            Text(Page, x, top, label, 7.5, false, Muted);
            Text(Page, x, top - 15, Fit(value, width, 10, true), 10, true, Ink);
        }

        private bool Reserve(double height)
        {
            if (y - height >= Bottom) return false;
            NewPage();
            return true;
        }

        private void Table(IReadOnlyList<ReportCardRowDto> rows, string title)
        {
            Reserve(20 + RowHeight * Math.Min(2, Math.Max(1, rows.Count)));
            Header();
            if (rows.Count == 0)
            {
                y -= RowHeight;
                Text(Page, Left + 10, y + 5.5, "Sin materias registradas.", 8.5, false, Muted);
            }

            for (var i = 0; i < rows.Count; i++)
            {
                if (Reserve(RowHeight)) Header();
                y -= RowHeight;
                var row = rows[i];
                Rect(Page, Left, y, Width, RowHeight, i % 2 == 1 ? Soft : White, Line);
                Text(Page, Left + 10, y + 5.5, Fit(row.SubjectName, 262, 9, false), 9, false, Ink);
                decimal?[] scores = [row.P1, row.P2, row.P3, row.P4, row.Final];
                // La nota que decide se resalta; en rojo si no llega al mínimo.
                var decisive = IsFinal ? 4 : document.PeriodCode[1] - '1';
                for (var column = 0; column < scores.Length; column++)
                {
                    var main = column == decisive;
                    TextCenter(Page, ScoreColumns[column], y + 5.5, Format(scores[column]), 9, main,
                        scores[column] is null ? Muted : main && !row.IsPassing ? Danger : Ink);
                }
            }

            void Header()
            {
                y -= 20;
                Rect(Page, Left, y, Width, 20, Blue, Blue);
                Text(Page, Left + 10, y + 6.5, Fit(title, 268, 9, true), 9, true, White);
                string[] labels = ["P1", "P2", "P3", "P4", "Final"];
                for (var column = 0; column < labels.Length; column++) TextCenter(Page, ScoreColumns[column], y + 6.5, labels[column], 9, true, White);
            }
        }

        private void Summary()
        {
            Reserve(36);
            y -= 36;
            Rect(Page, Left, y, Width, 24, BlueSoft, BlueSoft);
            Text(Page, Left + 10, y + 8, $"{(IsFinal ? "Promedio final" : $"Promedio de {document.PeriodCode}")}: {Format(document.Average)}", 9.5, true, Ink);
            TextRight(Page, Right - 10, y + 8, $"Mínimo para aprobar: {Format(document.MinPassingScore)}", 8.5, false, Muted);
        }

        private void Recoveries()
        {
            if (document.Recoveries.Count == 0) return;
            y -= 12;
            Reserve(20 + RowHeight);
            Header();
            foreach (var item in document.Recoveries)
            {
                if (Reserve(RowHeight)) Header();
                y -= RowHeight;
                Rect(Page, Left, y, Width, RowHeight, White, Line);
                Text(Page, Left + 10, y + 5.5, Fit(item.SubjectName, 200, 9, false), 9, false, Ink);
                TextCenter(Page, 280, y + 5.5, Format(item.FinalScore), 9, false, Ink);
                TextCenter(Page, 345, y + 5.5, Format(item.CompletiveScore), 9, false, Ink);
                TextCenter(Page, 420, y + 5.5, Format(item.ExtraordinaryScore), 9, false, Ink);
                var outcome = item.Status switch
                {
                    "Recovered" => $"Aprobada {Format(item.ResultScore)}",
                    "Failed" => $"Reprobada {Format(item.ResultScore)}",
                    _ => "En proceso"
                };
                TextCenter(Page, 520, y + 5.5, outcome, 9, true, item.Status == "Failed" ? Danger : Ink);
            }

            void Header()
            {
                y -= 20;
                Rect(Page, Left, y, Width, 20, BlueSoft, Line);
                Text(Page, Left + 10, y + 6.5, "Recuperaciones", 9, true, Blue);
                TextCenter(Page, 280, y + 6.5, "Final", 8.5, true, Blue);
                TextCenter(Page, 345, y + 6.5, "Completivo", 8.5, true, Blue);
                TextCenter(Page, 420, y + 6.5, "Extraordinario", 8.5, true, Blue);
                TextCenter(Page, 520, y + 6.5, "Resultado", 8.5, true, Blue);
            }
        }

        private void Observation()
        {
            // Sin observación se deja el recuadro para escribirla a mano.
            var lines = Wrap(document.Observation ?? string.Empty, Width - 20, 9);
            var height = 24 + Math.Max(2, lines.Count) * 12;
            y -= 12;
            Reserve(height);
            y -= height;
            Rect(Page, Left, y, Width, height, White, Line);
            Text(Page, Left + 10, y + height - 14, "Observación del tutor", 8.5, true, Muted);
            for (var i = 0; i < lines.Count; i++) Text(Page, Left + 10, y + height - 27 - i * 12, lines[i], 9, false, Ink);
        }

        private void Signatures()
        {
            Reserve(SignatureHeight);
            y -= SignatureHeight;
            (string Label, string? Name)[] signatures = [("Dirección", null), ("Tutor", document.TutorName), ("Padre, madre o tutor", null)];
            for (var i = 0; i < signatures.Length; i++)
            {
                var start = Left + i * 186;
                Page.Append(CultureInfo.InvariantCulture, $"{Muted} RG 0.7 w {start:0.##} {y + 24:0.##} m {start + 160:0.##} {y + 24:0.##} l S\n");
                TextCenter(Page, start + 80, y + 12, signatures[i].Label, 8.5, false, Muted);
                if (!string.IsNullOrWhiteSpace(signatures[i].Name)) TextCenter(Page, start + 80, y + 1, Fit(signatures[i].Name!, 160, 8, false), 8, false, Ink);
            }
        }
    }

    // República Dominicana no usa horario de verano: UTC-4 todo el año.
    private static DateTimeOffset ToLocal(DateTimeOffset value) => value.ToOffset(TimeSpan.FromHours(-4));

    private static string Format(decimal? value) => value?.ToString("0.##", CultureInfo.InvariantCulture) ?? "—";

    private static string Initials(string name)
    {
        var words = name.Split(' ', StringSplitOptions.RemoveEmptyEntries).Where(x => x.Length > 2).ToArray();
        return string.Concat((words.Length > 0 ? words : [name.Trim() + " "]).Take(2).Select(x => char.ToUpperInvariant(x[0])));
    }

    private static void Rect(StringBuilder sb, double x, double y, double w, double h, string fill, string stroke) =>
        sb.Append(CultureInfo.InvariantCulture, $"{fill} rg {stroke} RG 0.6 w {x:0.##} {y:0.##} {w:0.##} {h:0.##} re B\n");

    private static void Text(StringBuilder sb, double x, double y, string text, double size, bool bold, string color) =>
        sb.Append(CultureInfo.InvariantCulture, $"BT {color} rg {(bold ? "/F2" : "/F1")} {size:0.##} Tf {x:0.##} {y:0.##} Td ({Escape(text)}) Tj ET\n");

    private static void TextCenter(StringBuilder sb, double x, double y, string text, double size, bool bold, string color) =>
        Text(sb, x - Measure(text, size, bold) / 2, y, text, size, bold, color);

    private static void TextRight(StringBuilder sb, double x, double y, string text, double size, bool bold, string color) =>
        Text(sb, x - Measure(text, size, bold), y, text, size, bold, color);

    // Anchos Helvetica (AFM) de los caracteres 32 a 126, en milésimas del tamaño de letra.
    private static readonly int[] Widths =
    [
        278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556,
        278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667,
        611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833,
        556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584
    ];

    private static double Measure(string text, double size, bool bold) => text.Normalize(NormalizationForm.FormD)
        .Where(c => CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark)
        .Sum(c => c is >= ' ' and <= '~' ? Widths[c - 32] : c is '—' or '…' ? 1000 : c == '·' ? 278 : 556) * size / 1000 * (bold ? 1.06 : 1);

    private static string Fit(string? value, double width, double size, bool bold)
    {
        var text = value?.Trim() ?? string.Empty;
        if (Measure(text, size, bold) <= width) return text;
        while (text.Length > 1 && Measure(text + "…", size, bold) > width) text = text[..^1];
        return text.TrimEnd() + "…";
    }

    private static List<string> Wrap(string text, double width, double size)
    {
        var lines = new List<string>();
        var line = string.Empty;
        foreach (var word in text.Split(' ', StringSplitOptions.RemoveEmptyEntries))
        {
            var candidate = line.Length == 0 ? word : $"{line} {word}";
            if (line.Length > 0 && Measure(candidate, size, false) > width)
            {
                lines.Add(line);
                candidate = word;
            }
            line = Fit(candidate, width, size, false);
        }
        if (line.Length > 0) lines.Add(line);
        return lines;
    }

    private static string Escape(string input)
    {
        var sb = new StringBuilder(input.Length + 16);
        foreach (var ch in input.Normalize(NormalizationForm.FormC))
        {
            switch (ch)
            {
                case '\\' or '(' or ')': sb.Append('\\').Append(ch); break;
                case '—': sb.Append(@"\227"); break;
                case '–': sb.Append(@"\226"); break;
                case '…': sb.Append(@"\205"); break;
                case '“' or '”': sb.Append('"'); break;
                case '‘' or '’': sb.Append('\''); break;
                case >= ' ' and <= '~': sb.Append(ch); break;
                case >= (char)160 and <= (char)255: sb.Append('\\').Append(Convert.ToString(ch, 8).PadLeft(3, '0')); break;
                default: sb.Append(' '); break;
            }
        }
        return sb.ToString();
    }

    private static byte[] Assemble(string[] pages, PdfImage? logo)
    {
        using var ms = new MemoryStream();
        var offsets = new List<long>();
        void Write(string value) => ms.Write(Encoding.ASCII.GetBytes(value));
        void Object(string body)
        {
            Begin();
            Write(body);
            Write("\nendobj\n");
        }
        void Begin()
        {
            offsets.Add(ms.Position);
            Write($"{offsets.Count} 0 obj\n");
        }
        void StreamObject(string dictionary, byte[] data)
        {
            Begin();
            Write($"<< {dictionary} /Length {data.Length} >>\nstream\n");
            ms.Write(data);
            Write("\nendstream\nendobj\n");
        }

        var first = logo is null ? 5 : 6;
        Write("%PDF-1.4\n");
        Object("<< /Type /Catalog /Pages 2 0 R /Lang (es-DO) >>");
        Object($"<< /Type /Pages /Kids [{string.Join(" ", pages.Select((_, i) => $"{first + i * 2} 0 R"))}] /Count {pages.Length} >>");
        Object("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
        Object("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
        if (logo is not null) StreamObject(logo.Dictionary, logo.Data);
        var resources = $"/Font << /F1 3 0 R /F2 4 0 R >>{(logo is null ? "" : " /XObject << /Logo 5 0 R >>")}";
        for (var i = 0; i < pages.Length; i++)
        {
            Object($"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << {resources} >> /Contents {first + i * 2 + 1} 0 R >>");
            StreamObject("", Encoding.ASCII.GetBytes(pages[i]));
        }

        var xref = ms.Position;
        Write($"xref\n0 {offsets.Count + 1}\n0000000000 65535 f \n");
        foreach (var offset in offsets) Write($"{offset:D10} 00000 n \n");
        Write($"trailer\n<< /Size {offsets.Count + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n");
        return ms.ToArray();
    }
}
