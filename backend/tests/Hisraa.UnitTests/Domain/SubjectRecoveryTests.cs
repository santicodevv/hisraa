using Hisraa.Modules.Modules.Enrollments.Domain;

namespace Hisraa.UnitTests.Domain;

public sealed class SubjectRecoveryTests
{
    [Theory]
    [InlineData(null, null, RecoveryStatus.PendingCompletive, null)]
    [InlineData(80.0, null, RecoveryStatus.Recovered, 70.0)]
    [InlineData(70.0, null, RecoveryStatus.PendingExtraordinary, 65.0)]
    [InlineData(70.0, 75.0, RecoveryStatus.Recovered, 70.5)]
    [InlineData(70.0, 65.0, RecoveryStatus.Failed, 63.5)]
    public void Resolve_AppliesMinerdWeights(double? completive, double? extraordinary, RecoveryStatus expected, double? score)
    {
        var (status, result) = SubjectRecovery.Resolve(60m, (decimal?)completive, (decimal?)extraordinary, 70m);
        Assert.Equal(expected, status);
        Assert.Equal((decimal?)score, result);
    }

    [Fact]
    public void EvaluateWithRecovery_PromotesOnlyWhenAllFailedSubjectsAreRecovered()
    {
        Assert.Equal(PromotionResult.Promoted, SubjectRecovery.EvaluateWithRecovery(2, 0, 3, [RecoveryStatus.Recovered, RecoveryStatus.Recovered]));
        Assert.Equal(PromotionResult.PendingRecovery, SubjectRecovery.EvaluateWithRecovery(2, 0, 3, [RecoveryStatus.Recovered, RecoveryStatus.PendingExtraordinary]));
        Assert.Equal(PromotionResult.Repeats, SubjectRecovery.EvaluateWithRecovery(2, 0, 3, [RecoveryStatus.Recovered, RecoveryStatus.Failed]));
        Assert.Equal(PromotionResult.Repeats, SubjectRecovery.EvaluateWithRecovery(3, 0, 3, [RecoveryStatus.Recovered, RecoveryStatus.Recovered, RecoveryStatus.Recovered]));
        Assert.Equal(PromotionResult.Promoted, SubjectRecovery.EvaluateWithRecovery(0, 0, 3, []));
    }
}
