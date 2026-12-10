using Knorooms.Modules.Modules.Identity.Domain;

namespace Knorooms.UnitTests.Domain;

public sealed class PasswordResetTokenTests
{
    [Fact]
    public void ResetToken_ExpiresAtThirtyMinutesAndStoresOnlyHash()
    {
        var now = DateTimeOffset.UtcNow;
        var result = PasswordResetToken.Create(Guid.NewGuid(), Guid.NewGuid(), new string('A', 64), now);

        Assert.True(result.IsSuccess);
        Assert.True(result.Value.IsActiveAt(now.AddMinutes(29)));
        Assert.False(result.Value.IsActiveAt(now.AddMinutes(30)));
        Assert.Equal(new string('A', 64), result.Value.TokenHash);
    }

    [Theory]
    [InlineData("")]
    [InlineData("not-a-hash")]
    [InlineData("ZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZ")]
    public void ResetToken_RejectsMalformedHash(string hash)
    {
        Assert.True(PasswordResetToken.Create(Guid.NewGuid(), Guid.NewGuid(), hash, DateTimeOffset.UtcNow).IsFailure);
    }

    [Fact]
    public void ResetToken_RequiresUserIdentity()
    {
        Assert.True(PasswordResetToken.Create(Guid.NewGuid(), Guid.Empty, new string('A', 64), DateTimeOffset.UtcNow).IsFailure);
    }
}
