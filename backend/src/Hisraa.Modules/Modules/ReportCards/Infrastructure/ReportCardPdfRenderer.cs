using System.Globalization;
using System.Text;
using Hisraa.Modules.Modules.ReportCards.Contracts;

namespace Hisraa.Modules.Modules.ReportCards.Infrastructure;

/// <summary>
/// Boletín imprimible en PDF 1.4 vectorial, sin dependencias nativas ni licencias externas. Cada estudiante empieza en
/// hoja nueva; si sus materias no caben, continúa en otra. La hoja es horizontal, con el formato de registro que usan
/// los centros: una sola cuadrícula con parciales, completiva y extraordinaria. Usa WinAnsi para escribir bien tildes y eñes.
/// </summary>
internal static class ReportCardPdfRenderer
{
    private const double PageWidth = 792, PageHeight = 612;
    private const double Left = 36, Right = PageWidth - 36, Width = Right - Left, Bottom = 40;
    private const double MinRowHeight = 14.5, MaxRowHeight = 21, SubjectWidth = 210, ScoreWidth = 44, ExamWidth = 36.25;
    private const double SignatureHeight = 48, SummaryHeight = 26;
    private const double ExamsLeft = Left + SubjectWidth + 5 * ScoreWidth;

    private const string Ink = "0.059 0.09 0.165", Muted = "0.392 0.455 0.545", Shade = "0.937 0.965 1", White = "1 1 1", Danger = "0.863 0.149 0.149";

    public static byte[] Render(IReadOnlyList<ReportCardDocumentDto> documents, PdfImage? logo = null) =>
        Assemble(documents.SelectMany(document => new Sheet(document, logo).Draw()).ToArray(), logo);

    /// <summary>Hojas de un estudiante: el cursor baja y abre otra hoja cuando lo siguiente no cabe.</summary>
    private sealed class Sheet(ReportCardDocumentDto document, PdfImage? logo)
    {
        private readonly List<StringBuilder> pages = [];
        private double y, rowHeight = MinRowHeight;
        private readonly List<string> observation = Wrap(document.Observation ?? string.Empty, Width - 12, 8.5);
        private StringBuilder Page => pages[^1];

        /// <summary>Sin observación se dejan dos renglones para escribirla a mano.</summary>
        private double ObservationHeight => 22 + Math.Max(2, observation.Count) * 11;
        private bool IsFinal => document.PeriodCode == "FINAL";

        public string[] Draw()
        {
            NewPage();
            // Con pocas materias las filas crecen para aprovechar la hoja, sin quitar sitio a lo que va debajo.
            var rowCount = document.Subjects.Count + document.TechnicalSubjects.Count + 1;
            rowHeight = Math.Clamp((y - Bottom - SummaryHeight - ObservationHeight - SignatureHeight) / rowCount, MinRowHeight, MaxRowHeight);
            Rows(document.Subjects);
            if (document.TechnicalSubjects.Count > 0)
            {
                // El título nunca queda solo al pie de una hoja.
                Reserve(rowHeight * 2);
                SectionRow(string.IsNullOrWhiteSpace(document.TechnicalTrackName) ? "MÓDULOS FORMATIVOS" : $"MÓDULOS FORMATIVOS — {document.TechnicalTrackName.ToUpperInvariant()}");
                Rows(document.TechnicalSubjects);
            }

            Summary();
            Observation();
            Signatures();
            var issued = $"Emitido {ToLocal(document.IssuedAtUtc):dd/MM/yyyy}" + (document.VersionNumber > 1 ? $" · Versión {document.VersionNumber}" : "");
            for (var i = 0; i < pages.Count; i++)
            {
                Text(pages[i], Left, 24, $"{document.StudentFullName} · {document.StudentCode} · {issued}", 7, false, Muted);
                TextRight(pages[i], Right, 24, $"Página {i + 1} de {pages.Count}", 7, false, Muted);
            }
            return pages.Select(x => x.ToString()).ToArray();
        }

        private void NewPage()
        {
            pages.Add(new StringBuilder(8192));
            const double center = PageWidth / 2;
            y = PageHeight - 24;
            if (logo is not null)
            {
                var scale = Math.Min(130d / logo.Width, 36d / logo.Height);
                double w = logo.Width * scale, h = logo.Height * scale;
                y -= 36;
                Page.Append(CultureInfo.InvariantCulture, $"q {w:0.##} 0 0 {h:0.##} {center - w / 2:0.##} {y + (36 - h) / 2:0.##} cm /Logo Do Q\n");
            }

            y -= 14;
            TextCenter(Page, center, y, Fit(document.InstitutionName, Width, 13, true), 13, true, Ink);
            var meta = string.Join(" · ", new[]
            {
                string.IsNullOrWhiteSpace(document.CenterCode) ? null : $"Código MINERD {document.CenterCode}",
                string.IsNullOrWhiteSpace(document.Address) ? null : document.Address,
                string.IsNullOrWhiteSpace(document.ShiftLabel) ? null : $"Tanda {document.ShiftLabel.ToLowerInvariant()}"
            }.OfType<string>());
            y -= 11;
            TextCenter(Page, center, y, Fit(meta, Width, 8, false), 8, false, Muted);
            y -= 13;
            TextCenter(Page, center, y, IsFinal ? "Boletín final" : $"Boletín · Período {document.PeriodCode}", 10.5, true, Ink);

            y -= 24;
            Identity(Left, "ALUMNO/A:", 54, 296, document.StudentFullName);
            Identity(Left + 366, "CÓDIGO:", 42, 82, document.StudentCode);
            Identity(Left + 506, "GRADO:", 38, Width - 544, document.SectionLabel);
            y -= 8;
            GridHeader();
        }

        private void Identity(double x, string label, double labelWidth, double width, string value)
        {
            Text(Page, x, y + 5, label, 8.5, true, Ink);
            Cell(x + labelWidth, y, width, 16, value, 9, false, White, alignLeft: true);
        }

        private void GridHeader()
        {
            const double h = 14, scoresLeft = Left + SubjectWidth;
            var top = y;
            var year = document.AcademicYearName.Trim();
            var title = year.StartsWith("año", StringComparison.OrdinalIgnoreCase) ? year : $"Año escolar {year}";
            Cell(Left, top - h, SubjectWidth + 5 * ScoreWidth, h, $"CALIFICACIÓN DEL {title.ToUpperInvariant()}", 8.5, true, Shade);
            Cell(Left, top - 3 * h, SubjectWidth, 2 * h, "Asignaturas", 9.5, true, Shade);
            Cell(scoresLeft, top - 2 * h, 4 * ScoreWidth, h, "Calificaciones parciales", 8.5, true, Shade);
            for (var i = 0; i < 4; i++) Cell(scoresLeft + i * ScoreWidth, top - 3 * h, ScoreWidth, h, $"P{i + 1}", 8.5, true, Shade);
            Cell(scoresLeft + 4 * ScoreWidth, top - 3 * h, ScoreWidth, 2 * h, "C.F.", 9, true, Shade);
            string[] exams = ["COMPLETIVA", "EXTRAORDINARIA"];
            string[] columns = ["50% C.F.", "C.P.C.", "50% C.P.C.", "C.C.", "30% C.F.", "C.P.EX.", "70% C.P.EX.", "C.EX."];
            for (var i = 0; i < exams.Length; i++)
            {
                var x = ExamsLeft + i * 4 * ExamWidth;
                Cell(x, top - 2 * h, 4 * ExamWidth, 2 * h, string.Empty, 8.5, true, Shade);
                TextCenter(Page, x + 2 * ExamWidth, top - 12, "CALIFICACIÓN", 8, true, Ink);
                TextCenter(Page, x + 2 * ExamWidth, top - 22, exams[i], 8, true, Ink);
            }
            for (var i = 0; i < columns.Length; i++) Cell(ExamsLeft + i * ExamWidth, top - 3 * h, ExamWidth, h, columns[i], i == 6 ? 5.4 : 6, true, Shade);
            y = top - 3 * h;
        }

        private bool Reserve(double height)
        {
            if (y - height >= Bottom) return false;
            NewPage();
            return true;
        }

        private void Rows(IReadOnlyList<ReportCardRowDto> rows)
        {
            // La nota que decide va en negrita; en rojo si no llega al mínimo.
            var decisive = IsFinal ? 4 : document.PeriodCode[1] - '1';
            foreach (var row in rows)
            {
                Reserve(rowHeight);
                y -= rowHeight;
                // Un nombre largo se imprime completo con letra más pequeña antes que cortado.
                var nameSize = Math.Clamp(8.5 * (SubjectWidth - 10.5) / Math.Max(1, Measure(row.SubjectName, 8.5, false)), 6, 8.5);
                Cell(Left, y, SubjectWidth, rowHeight, row.SubjectName, nameSize, false, White, alignLeft: true);
                decimal?[] scores = [row.P1, row.P2, row.P3, row.P4, row.Final];
                for (var i = 0; i < scores.Length; i++)
                    Cell(Left + SubjectWidth + i * ScoreWidth, y, ScoreWidth, rowHeight, Format(scores[i]), 9, i == decisive, White, i == decisive && !row.IsPassing ? Danger : Ink);
                Exam(row.Recovery?.Completive, ExamsLeft, false);
                Exam(row.Recovery?.Extraordinary, ExamsLeft + 4 * ExamWidth, row.Recovery?.Status == "Failed");
            }
        }

        private void Exam(ReportCardExamDto? exam, double x, bool failed)
        {
            decimal?[] values = [exam?.FinalShare, exam?.ExamScore, exam?.ExamShare, exam?.Result];
            for (var i = 0; i < values.Length; i++)
                Cell(x + i * ExamWidth, y, ExamWidth, rowHeight, Format(values[i]), 8, i == 3, White, i == 3 && failed ? Danger : Ink);
        }

        private void SectionRow(string title)
        {
            y -= rowHeight;
            Cell(Left, y, Width, rowHeight, title, 8.5, true, Shade, alignLeft: true);
        }

        private void Cell(double x, double bottom, double width, double height, string? text, double size, bool bold, string fill, string color = Ink, bool alignLeft = false)
        {
            Rect(Page, x, bottom, width, height, fill, Ink);
            if (string.IsNullOrEmpty(text)) return;
            var baseline = bottom + height / 2 - size * 0.35;
            var value = Fit(text, width - (alignLeft ? 10 : 2), size, bold);
            if (alignLeft) Text(Page, x + 5, baseline, value, size, bold, color);
            else TextCenter(Page, x + width / 2, baseline, value, size, bold, color);
        }

        private void Summary()
        {
            Reserve(SummaryHeight);
            y -= 12;
            Text(Page, Left, y, $"{(IsFinal ? "Promedio final" : $"Promedio de {document.PeriodCode}")}: {Format(document.Average)}", 9, true, Ink);
            TextRight(Page, Right, y, $"Mínimo para aprobar: {Format(document.MinPassingScore)}", 8.5, false, Ink);
            y -= 10;
            Text(Page, Left, y, "C.F.: calificación final · C.P.C.: prueba completiva · C.C.: calificación completiva · C.P.EX.: prueba extraordinaria · C.EX.: calificación extraordinaria", 6.5, false, Muted);
            y -= 4;
        }

        private void Observation()
        {
            var lines = observation;
            var height = ObservationHeight - 6;
            Reserve(ObservationHeight);
            y -= ObservationHeight;
            Rect(Page, Left, y, Width, height, White, Ink);
            Text(Page, Left + 6, y + height - 10, "Observación del maestro/a guía:", 8, true, Ink);
            for (var i = 0; i < lines.Count; i++) Text(Page, Left + 6, y + height - 21 - i * 11, lines[i], 8.5, false, Ink);
        }

        private void Signatures()
        {
            Reserve(SignatureHeight);
            y -= SignatureHeight;
            (string Label, string? Name)[] signatures = [("Maestro/a guía", document.TutorName), ("Secretaría docente", null)];
            for (var i = 0; i < signatures.Length; i++)
            {
                const double line = 270;
                var start = i == 0 ? Left + 20 : Right - 20 - line;
                Page.Append(CultureInfo.InvariantCulture, $"{Ink} RG 0.7 w {start:0.##} {y + 20:0.##} m {start + line:0.##} {y + 20:0.##} l S\n");
                TextCenter(Page, start + line / 2, y + 10, signatures[i].Label, 8.5, true, Ink);
                if (!string.IsNullOrWhiteSpace(signatures[i].Name)) TextCenter(Page, start + line / 2, y + 1, Fit(signatures[i].Name!, line, 8, false), 8, false, Ink);
            }
        }
    }

    // República Dominicana no usa horario de verano: UTC-4 todo el año.
    private static DateTimeOffset ToLocal(DateTimeOffset value) => value.ToOffset(TimeSpan.FromHours(-4));

    private static string Format(decimal? value) => value?.ToString("0.##", CultureInfo.InvariantCulture) ?? string.Empty;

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
            Object($"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {PageWidth:0} {PageHeight:0}] /Resources << {resources} >> /Contents {first + i * 2 + 1} 0 R >>");
            StreamObject("", Encoding.ASCII.GetBytes(pages[i]));
        }

        var xref = ms.Position;
        Write($"xref\n0 {offsets.Count + 1}\n0000000000 65535 f \n");
        foreach (var offset in offsets) Write($"{offset:D10} 00000 n \n");
        Write($"trailer\n<< /Size {offsets.Count + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n");
        return ms.ToArray();
    }
}
