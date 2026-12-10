using System.Globalization;
using System.Text;

namespace Knorooms.Modules.Modules.ReportCards.Infrastructure;

internal sealed record ReportCardPdfSubjectRow(
    string SubjectName,
    string P1,
    string P2,
    string P3,
    string P4,
    string FinalOrPeriodScore,
    string Status);

internal sealed record ReportCardPdfModel(
    string InstitutionName,
    string CenterCode,
    string InstitutionAddress,
    string Title,
    string AcademicYearLabel,
    string PeriodLabel,
    string StudentFullName,
    string StudentCode,
    string GradeAndSectionLabel,
    string ShiftLabel,
    string PolicyName,
    decimal MinPassingScore,
    decimal? OverallAverage,
    string? AttendanceSummary,
    DateTimeOffset IssuedAtUtc,
    IReadOnlyList<ReportCardPdfSubjectRow> Rows,
    bool IsPeriodPartial);

/// <summary>
/// Generador PDF 1.4 vectorial puro en C# sin dependencias nativas ni licencias externas.
/// Usa codificación WinAnsi (Latin-1) para renderizar correctamente tildes y eñes en español.
/// </summary>
internal static class ReportCardPdfRenderer
{
    private const int RowsPerPage = 18;

    public static byte[] Render(ReportCardPdfModel model)
    {
        var pageCount = Math.Max(1, (model.Rows.Count + RowsPerPage - 1) / RowsPerPage);
        var pages = Enumerable.Range(0, pageCount)
            .Select(pageIndex => RenderPage(model, pageIndex, pageCount))
            .ToArray();
        return AssemblePdfDocument(pages);
    }

    private static string RenderPage(ReportCardPdfModel model, int pageIndex, int pageCount)
    {
        var content = new StringBuilder(4096);

        // Página Letter (612 x 792 pt). Origen (0,0) abajo-izquierda.
        // 1. Encabezado institucional
        DrawRect(content, 40, 705, 532, 55, fillGray: 0.96, strokeGray: 0.85);
        DrawText(content, 54, 740, Truncate(model.InstitutionName, 60), 14, bold: true);
        var metaLine = string.Join("  |  ", new[]
        {
            string.IsNullOrWhiteSpace(model.CenterCode) ? null : $"Código MINERD: {model.CenterCode}",
            string.IsNullOrWhiteSpace(model.InstitutionAddress) ? null : model.InstitutionAddress
        }.Where(x => !string.IsNullOrWhiteSpace(x)));
        if (!string.IsNullOrWhiteSpace(metaLine))
        {
            DrawText(content, 54, 722, Truncate(metaLine, 85), 8.5, bold: false, gray: 0.35);
        }

        DrawText(content, 40, 682, model.Title, 13, bold: true);
        DrawText(content, 40, 667, $"Año escolar: {model.AcademicYearLabel}   ·   {model.PeriodLabel}   ·   Emitida: {model.IssuedAtUtc:dd/MM/yyyy}", 8.5, bold: false, gray: 0.35);

        // 2. Recuadro de datos del estudiante
        DrawRect(content, 40, 608, 532, 48, fillGray: 0.985, strokeGray: 0.86);
        DrawText(content, 52, 639, "Estudiante:", 8.5, bold: true, gray: 0.35);
        DrawText(content, 112, 639, Truncate(model.StudentFullName, 44), 9.5, bold: true);
        DrawText(content, 360, 639, "Código:", 8.5, bold: true, gray: 0.35);
        DrawText(content, 405, 639, model.StudentCode, 9.5, bold: false);

        DrawText(content, 52, 621, "Grado / Sección:", 8.5, bold: true, gray: 0.35);
        DrawText(content, 135, 621, Truncate(model.GradeAndSectionLabel, 38), 9, bold: false);
        DrawText(content, 360, 621, "Tanda:", 8.5, bold: true, gray: 0.35);
        DrawText(content, 405, 621, model.ShiftLabel, 9, bold: false);

        // 3. Tabla de calificaciones
        double y = 584;
        DrawRect(content, 40, y, 532, 22, fillGray: 0.12, strokeGray: 0.12);
        DrawText(content, 50, y + 7, "Asignatura", 8.5, bold: true, gray: 1.0);
        if (model.IsPeriodPartial)
        {
            DrawText(content, 370, y + 7, "Nota Período", 8.5, bold: true, gray: 1.0);
            DrawText(content, 470, y + 7, "Estado", 8.5, bold: true, gray: 1.0);
        }
        else
        {
            DrawText(content, 275, y + 7, "P1", 8.5, bold: true, gray: 1.0);
            DrawText(content, 315, y + 7, "P2", 8.5, bold: true, gray: 1.0);
            DrawText(content, 355, y + 7, "P3", 8.5, bold: true, gray: 1.0);
            DrawText(content, 395, y + 7, "P4", 8.5, bold: true, gray: 1.0);
            DrawText(content, 438, y + 7, "Final", 8.5, bold: true, gray: 1.0);
            DrawText(content, 490, y + 7, "Estado", 8.5, bold: true, gray: 1.0);
        }

        var firstRow = pageIndex * RowsPerPage;
        var endRow = Math.Min(model.Rows.Count, firstRow + RowsPerPage);
        for (var i = firstRow; i < endRow; i++)
        {
            y -= 21;
            var row = model.Rows[i];
            var fill = i % 2 == 1 ? 0.975 : 1.0;
            DrawRect(content, 40, y, 532, 21, fillGray: fill, strokeGray: 0.88);
            DrawText(content, 50, y + 6.5, Truncate(row.SubjectName, model.IsPeriodPartial ? 54 : 38), 8.5, bold: false);

            if (model.IsPeriodPartial)
            {
                DrawText(content, 385, y + 6.5, row.FinalOrPeriodScore, 8.5, bold: true);
                DrawText(content, 470, y + 6.5, row.Status, 8.5, bold: false);
            }
            else
            {
                DrawText(content, 275, y + 6.5, row.P1, 8.5, bold: false);
                DrawText(content, 315, y + 6.5, row.P2, 8.5, bold: false);
                DrawText(content, 355, y + 6.5, row.P3, 8.5, bold: false);
                DrawText(content, 395, y + 6.5, row.P4, 8.5, bold: false);
                DrawText(content, 438, y + 6.5, row.FinalOrPeriodScore, 8.5, bold: true);
                DrawText(content, 490, y + 6.5, row.Status, 8.5, bold: false);
            }
        }

        if (model.Rows.Count == 0)
        {
            y -= 24;
            DrawRect(content, 40, y, 532, 24, fillGray: 1.0, strokeGray: 0.88);
            DrawText(content, 50, y + 8, "No hay calificaciones publicadas registradas para este período.", 8.5, bold: false, gray: 0.45);
        }

        if (pageIndex == pageCount - 1)
        {
            DrawSummaryAndSignatures(content, model, Math.Max(130, y - 76));
        }
        else
        {
            DrawText(content, 40, 155, "Las asignaturas continúan en la página siguiente.", 8.5, bold: false, gray: 0.35);
        }

        DrawText(content, 40, 40, $"Página {pageIndex + 1} de {pageCount}", 8, bold: false, gray: 0.35);
        return content.ToString();
    }

    private static void DrawSummaryAndSignatures(StringBuilder content, ReportCardPdfModel model, double y)
    {
        // El resumen y las firmas aparecen una sola vez, después de la última asignatura.
        DrawRect(content, 40, y, 532, 60, fillGray: 0.97, strokeGray: 0.86);
        var avgText = model.OverallAverage.HasValue
            ? model.OverallAverage.Value.ToString("0.00", CultureInfo.InvariantCulture)
            : "—";
        DrawText(content, 52, y + 44, $"Promedio general: {avgText}   ·   Nota mínima de aprobación: {model.MinPassingScore.ToString("0.##", CultureInfo.InvariantCulture)} / 100", 8.5, bold: true);
        DrawText(content, 52, y + 29, $"Regla: {Truncate(model.PolicyName, 95)}", 8, bold: false);
        if (!string.IsNullOrWhiteSpace(model.AttendanceSummary))
        {
            DrawText(content, 52, y + 12, model.AttendanceSummary, 7.5, bold: false, gray: 0.35);
        }
        else
        {
            DrawText(content, 52, y + 12, "Documento informativo. La promoción oficial corresponde a la dirección del centro.", 8, bold: false, gray: 0.4);
        }

        const double sigY = 82;
        DrawLine(content, 70, sigY, 245, sigY, 0.5);
        DrawText(content, 108, sigY - 13, "Dirección del Centro", 8.5, bold: false, gray: 0.3);
        DrawLine(content, 360, sigY, 535, sigY, 0.5);
        DrawText(content, 392, sigY - 13, "Docente Tutor de Sección", 8.5, bold: false, gray: 0.3);
    }

    private static void DrawRect(StringBuilder sb, double x, double y, double w, double h, double fillGray, double strokeGray)
    {
        sb.Append(CultureInfo.InvariantCulture, $"{fillGray:0.###} g {strokeGray:0.###} G 0.6 w {x:0.##} {y:0.##} {w:0.##} {h:0.##} re B\n");
    }

    private static void DrawLine(StringBuilder sb, double x1, double y1, double x2, double y2, double strokeGray)
    {
        sb.Append(CultureInfo.InvariantCulture, $"{strokeGray:0.###} G 0.7 w {x1:0.##} {y1:0.##} m {x2:0.##} {y2:0.##} l S\n");
    }

    private static void DrawText(StringBuilder sb, double x, double y, string text, double size, bool bold, double gray = 0.08)
    {
        var font = bold ? "/F2" : "/F1";
        sb.Append(CultureInfo.InvariantCulture, $"BT {gray:0.###} g {font} {size:0.##} Tf {x:0.##} {y:0.##} Td ({EscapeWinAnsi(text)}) Tj ET\n");
    }

    private static string Truncate(string value, int max)
    {
        if (string.IsNullOrEmpty(value) || value.Length <= max) return value;
        return value[..(max - 1)] + "…";
    }

    private static string EscapeWinAnsi(string input)
    {
        var sb = new StringBuilder(input.Length + 16);
        foreach (var ch in input)
        {
            if (ch == '\\') { sb.Append(@"\\"); continue; }
            if (ch == '(') { sb.Append(@"\("); continue; }
            if (ch == ')') { sb.Append(@"\)"); continue; }
            if (ch == '·') { sb.Append("\\267"); continue; }
            if (ch == '—' || ch == '–') { sb.Append('-'); continue; }
            if (ch == '…') { sb.Append("..."); continue; }
            if (ch >= 32 && ch <= 126)
            {
                sb.Append(ch);
            }
            else if (ch >= 160 && ch <= 255)
            {
                // Octal WinAnsi para vocales acentuadas, ñ, Ñ, ¡, ¿, º
                sb.Append('\\');
                sb.Append(Convert.ToString((int)ch, 8).PadLeft(3, '0'));
            }
            else
            {
                sb.Append(' ');
            }
        }
        return sb.ToString();
    }

    private static byte[] AssemblePdfDocument(string[] pageStreams)
    {
        using var ms = new MemoryStream();
        var offsets = new List<long> { 0 };

        void WriteAscii(string value) => ms.Write(Encoding.ASCII.GetBytes(value));
        void BeginObject(int number)
        {
            offsets.Add(ms.Position);
            WriteAscii($"{number} 0 obj\n");
        }

        WriteAscii("%PDF-1.4\n");
        BeginObject(1);
        WriteAscii("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

        BeginObject(2);
        var pageReferences = string.Join(" ", Enumerable.Range(0, pageStreams.Length).Select(index => $"{5 + index * 2} 0 R"));
        WriteAscii($"<< /Type /Pages /Kids [{pageReferences}] /Count {pageStreams.Length} >>\nendobj\n");

        BeginObject(3);
        WriteAscii("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n");
        BeginObject(4);
        WriteAscii("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n");

        for (var i = 0; i < pageStreams.Length; i++)
        {
            var pageObject = 5 + i * 2;
            var streamObject = pageObject + 1;
            BeginObject(pageObject);
            WriteAscii($"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {streamObject} 0 R >>\nendobj\n");

            var streamBytes = Encoding.ASCII.GetBytes(pageStreams[i]);
            BeginObject(streamObject);
            WriteAscii($"<< /Length {streamBytes.Length} >>\nstream\n");
            ms.Write(streamBytes);
            WriteAscii("\nendstream\nendobj\n");
        }

        var xrefPosition = ms.Position;
        WriteAscii($"xref\n0 {offsets.Count}\n0000000000 65535 f \n");
        for (var i = 1; i < offsets.Count; i++)
        {
            WriteAscii($"{offsets[i]:D10} 00000 n \n");
        }

        WriteAscii($"trailer\n<< /Size {offsets.Count} /Root 1 0 R >>\nstartxref\n{xrefPosition}\n%%EOF\n");
        return ms.ToArray();
    }
}
