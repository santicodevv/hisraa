using System.Buffers.Binary;
using System.Security.Cryptography;
using System.Text;

namespace Knorooms.Modules.Modules.Identity.Domain;

/// <summary>
/// Implementación pura RFC 6238 (TOTP) / RFC 4226 (HOTP) + RFC 4648 (Base32)
/// y cifrado autenticado AES-256-GCM para secretos TOTP en reposo.
/// </summary>
public static class TotpCodeGenerator
{
    public const int SecretSizeBytes = 20; // 160 bits (RFC 4226 recomendado)
    public const int CodeDigits = 6;
    public const int PeriodSeconds = 30;
    public const int AllowedStepDrift = 1; // ±30s
    public const int RecoveryCodeCount = 8;

    private const string Base32Alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    private const string RecoveryAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // Sin 0/O/1/I para evitar confusión

    public static byte[] GenerateSecret()
    {
        return RandomNumberGenerator.GetBytes(SecretSizeBytes);
    }

    public static string ToBase32(ReadOnlySpan<byte> data)
    {
        if (data.IsEmpty)
        {
            return string.Empty;
        }

        var outputLength = (data.Length * 8 + 4) / 5;
        var result = new char[outputLength];
        var buffer = 0;
        var bitsLeft = 0;
        var index = 0;

        foreach (var b in data)
        {
            buffer = (buffer << 8) | b;
            bitsLeft += 8;
            while (bitsLeft >= 5)
            {
                bitsLeft -= 5;
                result[index++] = Base32Alphabet[(buffer >> bitsLeft) & 0x1F];
            }
        }

        if (bitsLeft > 0)
        {
            result[index++] = Base32Alphabet[(buffer << (5 - bitsLeft)) & 0x1F];
        }

        return new string(result, 0, index);
    }

    public static byte[] FromBase32(string base32)
    {
        if (string.IsNullOrWhiteSpace(base32))
        {
            throw new FormatException("El secreto Base32 está vacío.");
        }

        var cleaned = base32.Trim().Replace(" ", string.Empty, StringComparison.Ordinal)
            .Replace("-", string.Empty, StringComparison.Ordinal)
            .TrimEnd('=')
            .ToUpperInvariant();

        var output = new List<byte>((cleaned.Length * 5) / 8);
        var buffer = 0;
        var bitsLeft = 0;

        foreach (var c in cleaned)
        {
            var value = Base32Alphabet.IndexOf(c, StringComparison.Ordinal);
            if (value < 0)
            {
                throw new FormatException($"Carácter Base32 inválido: '{c}'.");
            }

            buffer = (buffer << 5) | value;
            bitsLeft += 5;
            if (bitsLeft >= 8)
            {
                bitsLeft -= 8;
                output.Add((byte)((buffer >> bitsLeft) & 0xFF));
            }
        }

        return [.. output];
    }

    public static long GetTimeStep(DateTimeOffset timestampUtc)
    {
        return timestampUtc.ToUnixTimeSeconds() / PeriodSeconds;
    }

    public static string ComputeCode(ReadOnlySpan<byte> secret, long timeStep)
    {
        Span<byte> counter = stackalloc byte[8];
        BinaryPrimitives.WriteInt64BigEndian(counter, timeStep);

        Span<byte> hash = stackalloc byte[20];
#pragma warning disable CA5350 // RFC 6238 / RFC 4226 exige HMAC-SHA1 para compatibilidad universal con Google Authenticator y Authy.
        HMACSHA1.HashData(secret, counter, hash);
#pragma warning restore CA5350

        var offset = hash[19] & 0x0F;
        var binaryCode =
            ((hash[offset] & 0x7F) << 24) |
            ((hash[offset + 1] & 0xFF) << 16) |
            ((hash[offset + 2] & 0xFF) << 8) |
            (hash[offset + 3] & 0xFF);

        var otp = binaryCode % 1_000_000;
        return otp.ToString("D6", System.Globalization.CultureInfo.InvariantCulture);
    }

    public static bool TryVerifyCode(
        ReadOnlySpan<byte> secret,
        string candidateCode,
        DateTimeOffset nowUtc,
        long? lastUsedTimeStep,
        out long matchedTimeStep)
    {
        matchedTimeStep = 0;

        var normalized = NormalizeTotpCode(candidateCode);
        if (normalized is null)
        {
            return false;
        }

        var candidateBytes = Encoding.ASCII.GetBytes(normalized);
        var currentStep = GetTimeStep(nowUtc);

        for (var drift = -AllowedStepDrift; drift <= AllowedStepDrift; drift++)
        {
            var step = currentStep + drift;
            if (lastUsedTimeStep.HasValue && step <= lastUsedTimeStep.Value)
            {
                continue;
            }

            var expected = ComputeCode(secret, step);
            var expectedBytes = Encoding.ASCII.GetBytes(expected);

            if (CryptographicOperations.FixedTimeEquals(candidateBytes, expectedBytes))
            {
                matchedTimeStep = step;
                return true;
            }
        }

        return false;
    }

    public static string? NormalizeTotpCode(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            return null;
        }

        var sb = new StringBuilder(CodeDigits);
        foreach (var ch in raw)
        {
            if (char.IsWhiteSpace(ch) || ch == '-')
            {
                continue;
            }

            if (!char.IsAsciiDigit(ch))
            {
                return null;
            }

            sb.Append(ch);
        }

        return sb.Length == CodeDigits ? sb.ToString() : null;
    }

    public static string BuildOtpauthUri(string issuer, string accountName, string base32Secret)
    {
        var encodedIssuer = Uri.EscapeDataString(issuer.Trim());
        var encodedAccount = Uri.EscapeDataString(accountName.Trim());
        return $"otpauth://totp/{encodedIssuer}:{encodedAccount}?secret={base32Secret}&issuer={encodedIssuer}&algorithm=SHA1&digits={CodeDigits}&period={PeriodSeconds}";
    }

    public static IReadOnlyList<string> GenerateRecoveryCodes(int count = RecoveryCodeCount)
    {
        var codes = new List<string>(count);
        Span<char> chars = stackalloc char[9];
        for (var i = 0; i < count; i++)
        {
            for (var j = 0; j < 4; j++)
            {
                chars[j] = RecoveryAlphabet[RandomNumberGenerator.GetInt32(RecoveryAlphabet.Length)];
            }

            chars[4] = '-';
            for (var j = 5; j < 9; j++)
            {
                chars[j] = RecoveryAlphabet[RandomNumberGenerator.GetInt32(RecoveryAlphabet.Length)];
            }

            codes.Add(new string(chars));
        }

        return codes;
    }

    public static byte[] DeriveEncryptionKey(byte[] masterKey)
    {
        // Derivación con separación de dominio para no reutilizar directamente la clave HMAC de JWT.
        return HMACSHA256.HashData(masterKey, "knorooms:mfa:totp-secret:v1"u8);
    }

    public static string EncryptSecret(ReadOnlySpan<byte> secret, byte[] encryptionKey)
    {
        var nonce = RandomNumberGenerator.GetBytes(12);
        var ciphertext = new byte[secret.Length];
        var tag = new byte[16];

        using var aes = new AesGcm(encryptionKey, 16);
        aes.Encrypt(nonce, secret, ciphertext, tag);

        var combined = new byte[nonce.Length + tag.Length + ciphertext.Length];
        Buffer.BlockCopy(nonce, 0, combined, 0, nonce.Length);
        Buffer.BlockCopy(tag, 0, combined, nonce.Length, tag.Length);
        Buffer.BlockCopy(ciphertext, 0, combined, nonce.Length + tag.Length, ciphertext.Length);
        return Convert.ToBase64String(combined);
    }

    public static byte[] DecryptSecret(string encryptedBase64, byte[] encryptionKey)
    {
        var combined = Convert.FromBase64String(encryptedBase64);
        if (combined.Length <= 28)
        {
            throw new CryptographicException("Secreto MFA cifrado con longitud inválida.");
        }

        var nonce = combined.AsSpan(0, 12);
        var tag = combined.AsSpan(12, 16);
        var ciphertext = combined.AsSpan(28);
        var plaintext = new byte[ciphertext.Length];

        using var aes = new AesGcm(encryptionKey, 16);
        aes.Decrypt(nonce, ciphertext, tag, plaintext);
        return plaintext;
    }
}
