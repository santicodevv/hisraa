using System.Buffers.Binary;
using Hisraa.Modules.Modules.Tenants.Application;
using Hisraa.Modules.Modules.Tenants.Contracts;

namespace Hisraa.UnitTests.Tenants;

public sealed class InstitutionLogoImageTests
{
    [Theory]
    [InlineData(512, 128)] // 4:1
    [InlineData(256, 64)]  // 4:1, alto mínimo
    [InlineData(600, 300)] // 2:1
    [InlineData(1200, 200)] // 6:1
    public void FullLogo_AcceptsHorizontalImages(int width, int height)
    {
        var result = InstitutionLogoImage.Validate(InstitutionLogoVariant.Full, Png(width, height));
        Assert.True(result.IsSuccess);
    }

    [Theory]
    [InlineData(500, 500)]  // cuadrado
    [InlineData(300, 200)]  // 1.5:1
    [InlineData(1400, 200)] // 7:1
    [InlineData(200, 40)]   // muy bajo
    [InlineData(8000, 2000)] // demasiado grande
    public void FullLogo_RejectsImagesThatDoNotFit(int width, int height)
    {
        var result = InstitutionLogoImage.Validate(InstitutionLogoVariant.Full, Png(width, height));
        Assert.True(result.IsFailure);
        Assert.Equal("Institution.InvalidLogoDimensions", result.Error.Code);
    }

    [Theory]
    [InlineData(128, 128)]
    [InlineData(512, 512)]
    [InlineData(520, 500)]
    public void CompactLogo_AcceptsSquareImages(int width, int height)
    {
        var result = InstitutionLogoImage.Validate(InstitutionLogoVariant.Compact, Jpeg(width, height));
        Assert.True(result.IsSuccess);
    }

    [Theory]
    [InlineData(512, 128)] // horizontal
    [InlineData(100, 100)] // muy pequeño
    [InlineData(300, 400)] // vertical
    public void CompactLogo_RejectsImagesThatAreNotSquareOrTooSmall(int width, int height)
    {
        var result = InstitutionLogoImage.Validate(InstitutionLogoVariant.Compact, Jpeg(width, height));
        Assert.True(result.IsFailure);
        Assert.Equal("Institution.InvalidLogoDimensions", result.Error.Code);
    }

    [Fact]
    public void RejectsFilesThatAreNotPngOrJpeg()
    {
        var result = InstitutionLogoImage.Validate(InstitutionLogoVariant.Full, "GIF89a-not-an-image"u8.ToArray());
        Assert.True(result.IsFailure);
        Assert.Equal("Institution.InvalidLogoFormat", result.Error.Code);
    }

    [Fact]
    public void ReadsJpegSizeAfterMetadataSegments()
    {
        Assert.True(InstitutionLogoImage.TryReadSize(Jpeg(640, 160, withExif: true), out var w, out var h));
        Assert.Equal((640, 160), (w, h));
    }

    private static byte[] Png(int width, int height)
    {
        var data = new byte[33];
        byte[] signature = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];
        signature.CopyTo(data, 0);
        BinaryPrimitives.WriteUInt32BigEndian(data.AsSpan(8), 13);
        "IHDR"u8.CopyTo(data.AsSpan(12));
        BinaryPrimitives.WriteUInt32BigEndian(data.AsSpan(16), (uint)width);
        BinaryPrimitives.WriteUInt32BigEndian(data.AsSpan(20), (uint)height);
        return data;
    }

    private static byte[] Jpeg(int width, int height, bool withExif = false)
    {
        var bytes = new List<byte> { 0xFF, 0xD8 };
        if (withExif)
        {
            bytes.AddRange([0xFF, 0xE1, 0x00, 0x10]);
            bytes.AddRange(new byte[14]);
        }
        bytes.AddRange([0xFF, 0xC0, 0x00, 0x11, 0x08]);
        bytes.AddRange([(byte)(height >> 8), (byte)height, (byte)(width >> 8), (byte)width]);
        bytes.AddRange(new byte[10]);
        return [.. bytes];
    }
}
