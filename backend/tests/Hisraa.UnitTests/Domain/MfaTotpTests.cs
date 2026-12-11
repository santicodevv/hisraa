using System.Security.Cryptography;
using System.Text;
using Hisraa.Modules.Modules.Identity.Domain;

namespace Hisraa.UnitTests.Domain;

public sealed class MfaTotpTests
{
    [Fact]
    public void Rebranding_PreservesLegacyTotpEncryptionDerivation()
    {
        var masterKey = Enumerable.Range(0, 32).Select(value => (byte)value).ToArray();
        Assert.Equal("E70D2B2D73A9DFEC40D6A1B21DDC7EF27151DC0D95F5CC49B88E273DF412A330", Convert.ToHexString(TotpCodeGenerator.DeriveEncryptionKey(masterKey)));
    }

    [Fact]
    public void ComputeCode_MatchesRfc6238Sha1Vector()
    {
        // RFC 6238 Appendix B: secret = "12345678901234567890" (20 bytes), T = 59s (step 1) -> 94287082 (6 digits: 287082)
        var secret = Encoding.ASCII.GetBytes("12345678901234567890");
        var step = TotpCodeGenerator.GetTimeStep(DateTimeOffset.FromUnixTimeSeconds(59));

        var code = TotpCodeGenerator.ComputeCode(secret, step);

        Assert.Equal("287082", code);
    }

    [Fact]
    public void Base32_RoundTrip_PreservesSecretBytes()
    {
        var original = TotpCodeGenerator.GenerateSecret();

        var encoded = TotpCodeGenerator.ToBase32(original);
        var decoded = TotpCodeGenerator.FromBase32(encoded);

        Assert.Equal(original, decoded);
    }

    [Fact]
    public void EncryptAndDecryptSecret_RoundTripAndDetectsTampering()
    {
        var masterKey = RandomNumberGenerator.GetBytes(32);
        var encKey = TotpCodeGenerator.DeriveEncryptionKey(masterKey);
        var secret = TotpCodeGenerator.GenerateSecret();

        var encrypted = TotpCodeGenerator.EncryptSecret(secret, encKey);
        var decrypted = TotpCodeGenerator.DecryptSecret(encrypted, encKey);

        Assert.Equal(secret, decrypted);

        var bytes = Convert.FromBase64String(encrypted);
        bytes[^1] ^= 0xFF;
        var tampered = Convert.ToBase64String(bytes);

        Assert.ThrowsAny<CryptographicException>(() => TotpCodeGenerator.DecryptSecret(tampered, encKey));
    }

    [Fact]
    public void TryVerifyCode_AcceptsCurrentAndAdjacentStep_AndRejectsReplay()
    {
        var secret = TotpCodeGenerator.GenerateSecret();
        var now = DateTimeOffset.FromUnixTimeSeconds(1_700_000_010);
        var currentStep = TotpCodeGenerator.GetTimeStep(now);
        var code = TotpCodeGenerator.ComputeCode(secret, currentStep);

        Assert.True(TotpCodeGenerator.TryVerifyCode(secret, code, now, lastUsedTimeStep: null, out var matchedStep));
        Assert.Equal(currentStep, matchedStep);

        // Reuso del mismo paso temporal debe ser rechazado (anti-replay)
        Assert.False(TotpCodeGenerator.TryVerifyCode(secret, code, now, lastUsedTimeStep: matchedStep, out _));

        // Paso anterior aceptado si no fue usado
        var previousCode = TotpCodeGenerator.ComputeCode(secret, currentStep - 1);
        Assert.True(TotpCodeGenerator.TryVerifyCode(secret, previousCode, now, lastUsedTimeStep: null, out var prevMatched));
        Assert.Equal(currentStep - 1, prevMatched);
    }

    [Fact]
    public void RecoveryCodes_GenerateEightFormattedCodes_AndNormalizeHash()
    {
        var codes = TotpCodeGenerator.GenerateRecoveryCodes();

        Assert.Equal(8, codes.Count);
        Assert.All(codes, c => Assert.Matches("^[A-Z2-9]{4}-[A-Z2-9]{4}$", c));

        var sample = codes[0];
        var hashCanonical = UserMfaRecoveryCode.ComputeHash(sample);
        var hashLowerNoDash = UserMfaRecoveryCode.ComputeHash(sample.Replace("-", string.Empty).ToLowerInvariant());

        Assert.Equal(hashCanonical, hashLowerNoDash);
    }

    [Fact]
    public void MfaLoginChallenge_ExpiresAndLocksAfterMaxAttempts()
    {
        var now = DateTimeOffset.UtcNow;
        var challenge = MfaLoginChallenge.Create(Guid.CreateVersion7(), "raw-token-value", now).Value;

        Assert.True(challenge.IsActiveAt(now.AddMinutes(4)));
        Assert.False(challenge.IsActiveAt(now.AddMinutes(6)));

        for (var i = 0; i < MfaLoginChallenge.MaxAttempts; i++)
        {
            challenge.RegisterFailedAttempt(now.AddSeconds(i));
        }

        Assert.False(challenge.IsActiveAt(now.AddSeconds(10)));
        Assert.NotNull(challenge.ConsumedAtUtc);
    }
}
