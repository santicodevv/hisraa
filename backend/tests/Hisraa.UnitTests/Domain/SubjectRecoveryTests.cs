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
    public void Evaluate_AppliesRecoveryAndPendingSubjectLimit()
    {
        PromotionResult Eval(RecoveryStatus[] failed, PendingSubjectStatus[]? carried = null, int incomplete = 0) =>
            PromotionRule.Evaluate(incomplete, failed, carried ?? [], 3);

        Assert.Equal(PromotionResult.Promoted, Eval([]));
        Assert.Equal(PromotionResult.Promoted, Eval([RecoveryStatus.Recovered, RecoveryStatus.Recovered]));
        Assert.Equal(PromotionResult.PendingRecovery, Eval([RecoveryStatus.Recovered, RecoveryStatus.PendingExtraordinary]));
        Assert.Equal(PromotionResult.PromotedWithPending, Eval([RecoveryStatus.Failed, RecoveryStatus.Failed, RecoveryStatus.Failed]));
        Assert.Equal(PromotionResult.Repeats, Eval([RecoveryStatus.Failed, RecoveryStatus.Failed, RecoveryStatus.Failed, RecoveryStatus.Failed]));
        Assert.Equal(PromotionResult.Incomplete, Eval([RecoveryStatus.Failed], incomplete: 1));
    }

    [Fact]
    public void Evaluate_FailedPendingExam_Burns_AndPendingExamBlocksPromotion()
    {
        Assert.Equal(PromotionResult.Repeats, PromotionRule.Evaluate(0, [], [PendingSubjectStatus.Passed, PendingSubjectStatus.Failed], 3));
        Assert.Equal(PromotionResult.PendingRecovery, PromotionRule.Evaluate(0, [], [PendingSubjectStatus.Pending], 3));
        Assert.Equal(PromotionResult.Promoted, PromotionRule.Evaluate(0, [], [PendingSubjectStatus.Passed], 3));
        Assert.Equal(PendingSubjectStatus.Failed, SubjectRecovery.ResolvePendingExam(69.99m, 70m));
        Assert.Equal(PendingSubjectStatus.Passed, SubjectRecovery.ResolvePendingExam(70m, 70m));
        Assert.Equal(PendingSubjectStatus.Pending, SubjectRecovery.ResolvePendingExam(null, 70m));
    }
}
