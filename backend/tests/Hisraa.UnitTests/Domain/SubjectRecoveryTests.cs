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

    private static readonly PromotionSettings Defaults = new(true, 3, false, false);

    private static FailedSubjectOutcome Subject(RecoveryStatus status, bool technical = false, string name = "Materia") =>
        new(status, technical, name);

    private static PromotionResult Eval(FailedSubjectOutcome[] failed, PromotionSettings? settings = null,
        PendingSubjectStatus[]? carried = null, int incomplete = 0) =>
        PromotionRule.Evaluate(incomplete, failed, carried ?? [], settings ?? Defaults).Result;

    [Fact]
    public void Evaluate_AppliesRecoveryAndPendingSubjectLimit()
    {
        var failed = Subject(RecoveryStatus.Failed);
        Assert.Equal(PromotionResult.Promoted, Eval([]));
        Assert.Equal(PromotionResult.Promoted, Eval([Subject(RecoveryStatus.Recovered), Subject(RecoveryStatus.Recovered)]));
        Assert.Equal(PromotionResult.PendingRecovery, Eval([Subject(RecoveryStatus.Recovered), Subject(RecoveryStatus.PendingExtraordinary)]));
        Assert.Equal(PromotionResult.PromotedWithPending, Eval([failed, failed, failed]));
        Assert.Equal(PromotionResult.Repeats, Eval([failed, failed, failed, failed]));
        Assert.Equal(PromotionResult.Incomplete, Eval([failed], incomplete: 1));
    }

    [Fact]
    public void Evaluate_FailedPendingExam_Burns_AndPendingExamBlocksPromotion()
    {
        var burned = PromotionRule.Evaluate(0, [], [PendingSubjectStatus.Passed, PendingSubjectStatus.Failed], Defaults);
        Assert.Equal(PromotionResult.Repeats, burned.Result);
        Assert.Equal(PromotionReasons.CarriedSubjectFailed, burned.Reason);
        Assert.Equal(PromotionResult.PendingRecovery, Eval([], carried: [PendingSubjectStatus.Pending]));
        Assert.Equal(PromotionResult.Promoted, Eval([], carried: [PendingSubjectStatus.Passed]));
    }

    [Fact]
    public void PendingExamAttempts_ResolveStatus_AndOnlyAFailedAttemptOpensARetry()
    {
        var tenant = Guid.NewGuid();
        var admin = Guid.NewGuid();
        var first = PendingExamAttempt.CreateFirst(tenant, Guid.NewGuid(), Guid.NewGuid()).Value;
        Assert.Equal(PendingSubjectStatus.Pending, PendingExamAttempt.Resolve([], 70m));
        Assert.Equal(PendingSubjectStatus.Pending, PendingExamAttempt.Resolve([first], 70m));

        Assert.True(first.Record(69.99m, admin).IsSuccess);
        Assert.Equal(PendingSubjectStatus.Failed, PendingExamAttempt.Resolve([first], 70m));
        Assert.Equal("PendingExam.ReasonRequired", PendingExamAttempt.CreateRetry(tenant, first, 70m, admin, " ").Error.Code);

        var second = PendingExamAttempt.CreateRetry(tenant, first, 70m, admin, "Certificado médico").Value;
        Assert.Equal(2, second.Number);
        Assert.Equal(PendingSubjectStatus.Pending, PendingExamAttempt.Resolve([second, first], 70m));
        Assert.True(second.Record(70m, admin).IsSuccess);
        Assert.Equal(PendingSubjectStatus.Passed, PendingExamAttempt.Resolve([first, second], 70m));
        Assert.Equal("PendingExam.RetryNotAllowed", PendingExamAttempt.CreateRetry(tenant, second, 70m, admin, "Otra vez").Error.Code);
        Assert.Equal("PendingExam.InvalidScore", second.Record(101m, admin).Error.Code);
    }

    [Fact]
    public void Evaluate_TechnicalFailure_RepeatsOnlyWhenEnabled_AndBeatsPendingRecovery()
    {
        var technical = Subject(RecoveryStatus.Failed, technical: true, name: "Electricidad");
        var pending = Subject(RecoveryStatus.PendingCompletive);
        var enabled = Defaults with { TechnicalFailureRepeats = true };

        var suggestion = PromotionRule.Evaluate(0, [technical], [], enabled);
        Assert.Equal(PromotionResult.Repeats, suggestion.Result);
        Assert.Equal(PromotionReasons.TechnicalSubjectFailed, suggestion.Reason);
        Assert.Equal(PromotionResult.Repeats, Eval([technical, pending], enabled));
        Assert.Equal(PromotionResult.PromotedWithPending, Eval([technical]));
        Assert.Equal(PromotionResult.Incomplete, Eval([technical], enabled, incomplete: 1));
        Assert.Equal(PromotionResult.PendingRecovery, Eval([Subject(RecoveryStatus.PendingExtraordinary, technical: true)], enabled));
    }

    [Fact]
    public void Evaluate_SpecialEvaluation_AppliesToOneOrTwoFailedSubjects_BeforePendingSubjects()
    {
        var failed = Subject(RecoveryStatus.Failed);
        var special = Defaults with { UseSpecialEvaluation = true };

        var suggestion = PromotionRule.Evaluate(0, [failed, failed], [], special);
        Assert.Equal(PromotionResult.SpecialEvaluation, suggestion.Result);
        Assert.Equal(PromotionReasons.SpecialEvaluation, suggestion.Reason);
        Assert.Equal(PromotionResult.PromotedWithPending, Eval([failed, failed, failed], special));
        Assert.Equal(PromotionResult.Promoted, Eval([], special));
        Assert.Equal(PromotionResult.PromotedWithPending, Eval([failed, failed]));
    }

    [Fact]
    public void Evaluate_DisabledPendingSubjects_MakesAnyFailedSubjectRepeat()
    {
        var failed = Subject(RecoveryStatus.Failed);
        var strict = Defaults with { AllowPendingSubjects = false };

        var suggestion = PromotionRule.Evaluate(0, [failed], [], strict);
        Assert.Equal(PromotionResult.Repeats, suggestion.Result);
        Assert.Equal(PromotionReasons.TooManyFailedSubjects, suggestion.Reason);
        Assert.Equal(1, strict.MaxFailedBeforeRepeating + 1);
        Assert.Equal(PromotionResult.SpecialEvaluation, Eval([failed], strict with { UseSpecialEvaluation = true }));
    }

    [Fact]
    public void PromotionDecision_AcceptsOnlyFinalResults_AndTrimsNote()
    {
        var tenant = Guid.NewGuid();
        var enrollment = Guid.NewGuid();
        var actor = Guid.NewGuid();

        Assert.True(PromotionDecision.Create(tenant, enrollment, PromotionResult.Promoted, "  ok  ", actor).IsSuccess);
        Assert.Equal("ok", PromotionDecision.Create(tenant, enrollment, PromotionResult.Repeats, "  ok  ", actor).Value.Note);
        Assert.True(PromotionDecision.Create(tenant, enrollment, PromotionResult.Incomplete, null, actor).IsFailure);
        Assert.True(PromotionDecision.Create(tenant, enrollment, PromotionResult.PendingRecovery, null, actor).IsFailure);
        Assert.True(PromotionDecision.Create(tenant, enrollment, PromotionResult.Promoted, new string('x', 501), actor).IsFailure);
        Assert.True(PromotionRule.Create(tenant, Defaults with { MaxPendingSubjects = 21 }).IsFailure);
    }
}
