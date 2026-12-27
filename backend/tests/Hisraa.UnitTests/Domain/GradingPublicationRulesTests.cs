using Hisraa.Modules.Modules.Grading.Contracts;
using Hisraa.Modules.Modules.Grading.Domain;
using Hisraa.Modules.Modules.ReportCards.Domain;
namespace Hisraa.UnitTests.Domain;

public sealed class GradingPublicationRulesTests
{
    [Fact]
    public void PublicationAndFinalReview_RejectInvalidMetadata()
    {
        var id = Guid.NewGuid();
        Assert.True(GradePeriodPublication.Publish(id, id, id, null, id, id, "FINAL", 0, id, "", 0, null).IsFailure);
        Assert.True(GradePeriodPublication.Publish(Guid.Empty, id, id, null, id, id, "P1", 1, id, new string('a', 64), 1, null).IsFailure);
        Assert.True(GradePeriodPublication.Publish(id, id, null, id, id, id, "P1", 1, id, new string('a', 64), 1, null).IsSuccess);
        Assert.True(GradePeriodPublication.Publish(id, id, null, null, id, id, "P1", 1, id, new string('a', 64), 1, null).IsFailure);
        Assert.True(GradePeriodPublication.Publish(id, id, id, id, id, id, "P1", 1, id, new string('a', 64), 1, null).IsFailure);
        Assert.True(SectionFinalReview.Approve(id, id, id, id, new string('a', 64), Guid.NewGuid()).IsFailure);
        Assert.True(SectionFinalReview.Approve(id, id, id, id, "", id).IsFailure);
    }
    [Theory]
    [InlineData(-1)]
    [InlineData(101)]
    [InlineData(69.999)]
    public void PublishedScore_RejectsOutOfRangeOrExcessPrecision(decimal score) =>
        Assert.True(PublishedGradeScore.Capture(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), score).IsFailure);
    [Fact]
    public void ZeroIsRealScore_AndArithmeticMeanUsesFourValues()
    {
        Assert.True(PublishedGradeScore.Capture(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), 0).IsSuccess);
        Assert.Equal(60m, GradingWorkflowRules.Average(new[] { 0m, 80m, 80m, 80m }));
        Assert.Equal(80.13m, GradingWorkflowRules.Average(new[] { 80.12m, 80.12m, 80.13m, 80.13m }));
        Assert.False(GradingWorkflowRules.SupportsAnnualFinal("{\"EnabledPeriods\":[\"P1\",\"P2\",\"P3\",\"P4\"]}"));
    }
    [Fact]
    public void GradeEntry_PreservesAuthor_AndRequiresExplicitReopen()
    {
        var author = Guid.NewGuid();
        var entry = GradeEntry.RecordDraft(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), "P1", 80, author, Guid.NewGuid()).Value;
        Assert.True(entry.UpdateScore(90, Guid.NewGuid()).IsFailure);
        entry.MarkPublished();
        Assert.Equal("GradeEntry.AlreadyPublished", entry.UpdateScore(90, author, "Motivo válido").Error.Code);
        entry.ReopenForCorrection("Revisión explícita");
        Assert.True(entry.UpdateScore(90, author).IsSuccess);
        Assert.Equal(author, entry.RecordedByMembershipId);
        Assert.Equal("Revisión explícita", entry.CorrectionReason);
    }
}
