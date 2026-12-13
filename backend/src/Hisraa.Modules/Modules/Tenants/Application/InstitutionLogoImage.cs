using System.Buffers.Binary;
using Hisraa.Modules.Modules.Tenants.Contracts;
using Hisraa.SharedKernel.Results;

namespace Hisraa.Modules.Modules.Tenants.Application;

/// <summary>
/// Valida formato y medidas de los logos institucionales leyendo solo la cabecera PNG/JPG,
/// sin decodificar la imagen. Cada variante tiene una proporción fija para que el logo encaje
/// en el espacio del sidebar sin deformarse.
/// </summary>
internal static class InstitutionLogoImage
{
    private const int MaxSide = 4000;

    // Logo grande: horizontal, entre 2:1 y 6:1, al menos 64 px de alto.
    public const double FullMinRatio = 2.0;
    public const double FullMaxRatio = 6.0;
    public const int FullMinHeight = 64;

    // Logo compacto: cuadrado (tolerancia 10 %), al menos 128 × 128 px.
    public const double CompactMinRatio = 0.9;
    public const double CompactMaxRatio = 1.1;
    public const int CompactMinSide = 128;

    public static Result Validate(InstitutionLogoVariant variant, ReadOnlySpan<byte> header)
    {
        if (!TryReadSize(header, out var width, out var height))
        {
            return Result.Failure(Error.Validation(
                "Institution.InvalidLogoFormat",
                "El logo debe ser una imagen PNG o JPG válida."));
        }

        if (width > MaxSide || height > MaxSide)
        {
            return Result.Failure(Error.Validation(
                "Institution.InvalidLogoDimensions",
                $"La imagen mide {width} × {height} px; el máximo es {MaxSide} px por lado."));
        }

        var ratio = (double)width / height;
        return variant switch
        {
            InstitutionLogoVariant.Compact when ratio < CompactMinRatio || ratio > CompactMaxRatio
                => Result.Failure(Error.Validation(
                    "Institution.InvalidLogoDimensions",
                    $"El logo del menú compacto debe ser cuadrado. La imagen mide {width} × {height} px.")),
            InstitutionLogoVariant.Compact when width < CompactMinSide || height < CompactMinSide
                => Result.Failure(Error.Validation(
                    "Institution.InvalidLogoDimensions",
                    $"El logo del menú compacto debe medir al menos {CompactMinSide} × {CompactMinSide} px. La imagen mide {width} × {height} px.")),
            InstitutionLogoVariant.Full when ratio < FullMinRatio || ratio > FullMaxRatio
                => Result.Failure(Error.Validation(
                    "Institution.InvalidLogoDimensions",
                    $"El logo grande debe ser horizontal: de 2 a 6 veces más ancho que alto. La imagen mide {width} × {height} px.")),
            InstitutionLogoVariant.Full when height < FullMinHeight
                => Result.Failure(Error.Validation(
                    "Institution.InvalidLogoDimensions",
                    $"El logo grande debe medir al menos {FullMinHeight} px de alto. La imagen mide {width} × {height} px.")),
            _ => Result.Success(),
        };
    }

    internal static bool TryReadSize(ReadOnlySpan<byte> data, out int width, out int height)
    {
        width = height = 0;
        return TryReadPng(data, ref width, ref height) || TryReadJpeg(data, ref width, ref height);
    }

    private static bool TryReadPng(ReadOnlySpan<byte> data, ref int width, ref int height)
    {
        ReadOnlySpan<byte> signature = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];
        if (data.Length < 24 || !data[..8].SequenceEqual(signature) || !data.Slice(12, 4).SequenceEqual("IHDR"u8))
            return false;
        var w = BinaryPrimitives.ReadUInt32BigEndian(data.Slice(16, 4));
        var h = BinaryPrimitives.ReadUInt32BigEndian(data.Slice(20, 4));
        if (w is 0 or > int.MaxValue || h is 0 or > int.MaxValue) return false;
        width = (int)w;
        height = (int)h;
        return true;
    }

    private static bool TryReadJpeg(ReadOnlySpan<byte> data, ref int width, ref int height)
    {
        if (data.Length < 4 || data[0] != 0xFF || data[1] != 0xD8) return false;
        var i = 2;
        while (i + 4 <= data.Length)
        {
            if (data[i] != 0xFF) return false;
            var marker = data[i + 1];
            if (marker == 0xFF) { i++; continue; }
            if (marker is 0xD8 or 0x01 or (>= 0xD0 and <= 0xD7)) { i += 2; continue; }
            if (marker is 0xD9 or 0xDA) return false;
            var length = BinaryPrimitives.ReadUInt16BigEndian(data.Slice(i + 2, 2));
            if (length < 2) return false;
            var isStartOfFrame = marker is >= 0xC0 and <= 0xCF and not (0xC4 or 0xC8 or 0xCC);
            if (isStartOfFrame)
            {
                if (i + 9 > data.Length) return false;
                height = BinaryPrimitives.ReadUInt16BigEndian(data.Slice(i + 5, 2));
                width = BinaryPrimitives.ReadUInt16BigEndian(data.Slice(i + 7, 2));
                return width > 0 && height > 0;
            }
            i += 2 + length;
        }
        return false;
    }
}
