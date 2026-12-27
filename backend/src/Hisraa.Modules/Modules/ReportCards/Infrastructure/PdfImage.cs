using System.Buffers.Binary;
using System.Globalization;
using System.IO.Compression;

namespace Hisraa.Modules.Modules.ReportCards.Infrastructure;

/// <summary>
/// Imagen lista para incrustar en un PDF 1.4 sin dependencias externas: el JPG pasa tal cual y el PNG de 8 bits se
/// decodifica, se funde sobre blanco si tiene transparencia y se reduce al tamaño que necesita la hoja.
/// </summary>
internal sealed record PdfImage(int Width, int Height, string Dictionary, byte[] Data)
{
    private const int MaxSide = 4000;
    private const int TargetSide = 480;

    public static PdfImage? TryCreate(byte[] file) => TryJpeg(file) ?? TryPng(file);

    private static PdfImage Create(int width, int height, string colorSpace, string filter, byte[] data) => new(width, height,
        string.Create(CultureInfo.InvariantCulture, $"/Type /XObject /Subtype /Image /Width {width} /Height {height} /ColorSpace /{colorSpace} /BitsPerComponent 8 /Filter /{filter}"), data);

    private static PdfImage? TryJpeg(byte[] file)
    {
        if (file.Length < 4 || file[0] != 0xFF || file[1] != 0xD8) return null;
        for (var i = 2; i + 10 < file.Length && file[i] == 0xFF;)
        {
            var marker = file[i + 1];
            if (marker == 0xFF) { i++; continue; }
            var length = BinaryPrimitives.ReadUInt16BigEndian(file.AsSpan(i + 2, 2));
            if (marker is 0xDA or 0xD9 || length < 2) return null;
            if (marker is >= 0xC0 and <= 0xCF and not (0xC4 or 0xC8 or 0xCC))
            {
                int height = BinaryPrimitives.ReadUInt16BigEndian(file.AsSpan(i + 5, 2)), width = BinaryPrimitives.ReadUInt16BigEndian(file.AsSpan(i + 7, 2));
                // CMYK necesita invertir canales según el programa que lo creó: mejor sin logo que con colores falsos.
                var colorSpace = file[i + 9] switch { 1 => "DeviceGray", 3 => "DeviceRGB", _ => null };
                return colorSpace is null || file[i + 4] != 8 || width is 0 or > MaxSide || height is 0 or > MaxSide
                    ? null : Create(width, height, colorSpace, "DCTDecode", file);
            }
            i += 2 + length;
        }
        return null;
    }

    private static PdfImage? TryPng(byte[] file)
    {
        ReadOnlySpan<byte> signature = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];
        if (file.Length < 45 || !file.AsSpan(0, 8).SequenceEqual(signature)) return null;
        int width = 0, height = 0, channels = 0, colorType = -1;
        byte[] palette = [], transparency = [];
        using var compressed = new MemoryStream();
        for (var i = 8; i + 12 <= file.Length;)
        {
            var length = BinaryPrimitives.ReadUInt32BigEndian(file.AsSpan(i, 4));
            if (length > file.Length - i - 12) return null;
            var type = file.AsSpan(i + 4, 4);
            var chunk = file.AsSpan(i + 8, (int)length);
            if (type.SequenceEqual("IHDR"u8))
            {
                if (length != 13) return null;
                var (w, h) = (BinaryPrimitives.ReadUInt32BigEndian(chunk), BinaryPrimitives.ReadUInt32BigEndian(chunk[4..]));
                colorType = chunk[9];
                channels = colorType switch { 0 or 3 => 1, 2 => 3, 4 => 2, 6 => 4, _ => 0 };
                // Solo 8 bits sin entrelazar: lo que exportan los programas de diseño habituales.
                if (w is 0 or > MaxSide || h is 0 or > MaxSide || chunk[8] != 8 || channels == 0 || chunk[12] != 0) return null;
                (width, height) = ((int)w, (int)h);
            }
            else if (type.SequenceEqual("PLTE"u8)) palette = chunk.ToArray();
            else if (type.SequenceEqual("tRNS"u8)) transparency = chunk.ToArray();
            else if (type.SequenceEqual("IDAT"u8)) compressed.Write(chunk);
            else if (type.SequenceEqual("IEND"u8)) break;
            i += 12 + (int)length;
        }

        if (channels == 0 || compressed.Length == 0 || (colorType == 3 && palette.Length == 0)) return null;
        compressed.Position = 0;
        var step = Math.Max(1, (Math.Max(width, height) + TargetSide - 1) / TargetSide);
        int outWidth = Math.Max(1, width / step), outHeight = Math.Max(1, height / step);
        var totals = new int[outWidth * 3];
        var output = new byte[outWidth * outHeight * 3];
        var stride = width * channels;
        byte[] previous = new byte[stride], row = new byte[stride];
        try
        {
            using var pixels = new ZLibStream(compressed, CompressionMode.Decompress);
            // Se lee fila a fila: una imagen dañada o mal declarada nunca reserva más memoria que dos filas.
            for (var y = 0; y < outHeight * step; y++)
            {
                var filter = pixels.ReadByte();
                pixels.ReadExactly(row);
                if (!Unfilter(filter, row, previous, channels)) return null;
                for (var x = 0; x < outWidth * step; x++)
                {
                    var (r, g, b, alpha) = Pixel(row, x * channels, colorType, palette, transparency);
                    var target = x / step * 3;
                    totals[target] += (r * alpha + 255 * (255 - alpha)) / 255;
                    totals[target + 1] += (g * alpha + 255 * (255 - alpha)) / 255;
                    totals[target + 2] += (b * alpha + 255 * (255 - alpha)) / 255;
                }
                if ((y + 1) % step == 0)
                {
                    var start = y / step * outWidth * 3;
                    for (var c = 0; c < totals.Length; c++) output[start + c] = (byte)(totals[c] / (step * step));
                    Array.Clear(totals);
                }
                (previous, row) = (row, previous);
            }
        }
        catch (Exception exception) when (exception is InvalidDataException or EndOfStreamException or IndexOutOfRangeException)
        {
            return null;
        }

        using var result = new MemoryStream();
        using (var deflate = new ZLibStream(result, CompressionLevel.Optimal, leaveOpen: true)) deflate.Write(output);
        return Create(outWidth, outHeight, "DeviceRGB", "FlateDecode", result.ToArray());
    }

    private static (int R, int G, int B, int Alpha) Pixel(byte[] row, int at, int colorType, byte[] palette, byte[] transparency)
    {
        switch (colorType)
        {
            case 0: return (row[at], row[at], row[at], 255);
            case 2: return (row[at], row[at + 1], row[at + 2], 255);
            case 4: return (row[at], row[at], row[at], row[at + 1]);
            case 6: return (row[at], row[at + 1], row[at + 2], row[at + 3]);
            default:
                var index = row[at];
                return index * 3 + 2 >= palette.Length ? (255, 255, 255, 255)
                    : (palette[index * 3], palette[index * 3 + 1], palette[index * 3 + 2], index < transparency.Length ? transparency[index] : 255);
        }
    }

    private static bool Unfilter(int filter, byte[] row, byte[] previous, int channels)
    {
        if (filter is < 0 or > 4) return false;
        for (var i = 0; i < row.Length && filter != 0; i++)
        {
            int left = i >= channels ? row[i - channels] : 0, up = previous[i], corner = i >= channels ? previous[i - channels] : 0;
            row[i] += (byte)(filter switch { 1 => left, 2 => up, 3 => (left + up) / 2, _ => Paeth(left, up, corner) });
        }
        return true;
    }

    private static int Paeth(int left, int up, int corner)
    {
        var estimate = left + up - corner;
        int a = Math.Abs(estimate - left), b = Math.Abs(estimate - up), c = Math.Abs(estimate - corner);
        return a <= b && a <= c ? left : b <= c ? up : corner;
    }
}
