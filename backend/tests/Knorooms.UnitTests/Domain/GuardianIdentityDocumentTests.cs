using Knorooms.Modules.Modules.Students.Domain;

namespace Knorooms.UnitTests.Domain;

public sealed class GuardianIdentityDocumentTests
{
    [Fact]
    public void Create_AcceptsOnlyPdfOrDistinctFrontAndBack()
    {
        var tenant = Guid.NewGuid();
        var guardian = Guid.NewGuid();
        var pdfId = Guid.NewGuid();
        var frontId = Guid.NewGuid();
        var backId = Guid.NewGuid();
        var pdf = GuardianIdentityDocument.Create(tenant, guardian, pdfId, null, null).Value;
        Assert.Equal(pdfId, pdf.PdfFileId);
        Assert.Null(pdf.FrontFileId);
        Assert.Null(pdf.BackFileId);
        var pair = GuardianIdentityDocument.Create(tenant, guardian, null, frontId, backId).Value;
        Assert.Null(pair.PdfFileId);
        Assert.Equal(frontId, pair.FrontFileId);
        Assert.Equal(backId, pair.BackFileId);
        Assert.Null(pair.VerifiedAtUtc);
        Assert.NotEqual(Guid.Empty, pair.Revision);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void Create_RejectsEmptyOwner(bool emptyTenant)
    {
        var result = GuardianIdentityDocument.Create(emptyTenant ? Guid.Empty : Guid.NewGuid(),
            emptyTenant ? Guid.NewGuid() : Guid.Empty, Guid.NewGuid(), null, null);
        Assert.True(result.IsFailure);
        Assert.Equal("GuardianDocument.InvalidOwner", result.Error.Code);
    }

    public static TheoryData<Guid?, Guid?, Guid?> InvalidFiles
    {
        get
        {
            var first = Guid.NewGuid();
            var second = Guid.NewGuid();
            return new TheoryData<Guid?, Guid?, Guid?>
            {
                { null, null, null },
                { Guid.Empty, null, null },
                { null, first, null },
                { null, null, first },
                { null, first, first },
                { null, Guid.Empty, second },
                { null, first, Guid.Empty },
                { first, second, null },
                { first, null, second },
                { first, second, Guid.NewGuid() }
            };
        }
    }

    [Theory]
    [MemberData(nameof(InvalidFiles))]
    public void InvalidReplacement_PreservesFilesRevisionAndManualVerification(Guid? pdf, Guid? front, Guid? back)
    {
        var originalId = Guid.NewGuid();
        var document = GuardianIdentityDocument.Create(Guid.NewGuid(), Guid.NewGuid(), originalId, null, null).Value;
        var reviewer = Guid.NewGuid();
        Assert.True(document.Verify(reviewer).IsSuccess);
        var revision = document.Revision;
        var verifiedAt = document.VerifiedAtUtc;

        var result = document.Replace(pdf, front, back);

        Assert.True(result.IsFailure);
        Assert.Equal("GuardianDocument.InvalidFiles", result.Error.Code);
        Assert.Equal(originalId, document.PdfFileId);
        Assert.Equal(revision, document.Revision);
        Assert.Equal(reviewer, document.VerifiedByUserId);
        Assert.Equal(verifiedAt, document.VerifiedAtUtc);
        Assert.True(GuardianIdentityDocument.Create(Guid.NewGuid(), Guid.NewGuid(), pdf, front, back).IsFailure);
    }

    [Fact]
    public void Verify_RequiresReviewer_ChangesRevision_AndRejectsDuplicateReview()
    {
        var document = GuardianIdentityDocument.Create(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), null, null).Value;
        var originalRevision = document.Revision;
        var invalid = document.Verify(Guid.Empty);
        Assert.True(invalid.IsFailure);
        Assert.Equal("GuardianDocument.InvalidReviewer", invalid.Error.Code);
        Assert.Equal(originalRevision, document.Revision);
        Assert.Null(document.VerifiedAtUtc);
        var actor = Guid.NewGuid();
        var earliest = DateTimeOffset.UtcNow;
        Assert.True(document.Verify(actor).IsSuccess);
        Assert.Equal(actor, document.VerifiedByUserId);
        Assert.InRange(document.VerifiedAtUtc!.Value, earliest, DateTimeOffset.UtcNow);
        Assert.NotEqual(originalRevision, document.Revision);
        var verifiedRevision = document.Revision;
        var duplicate = document.Verify(Guid.NewGuid());
        Assert.True(duplicate.IsFailure);
        Assert.Equal("GuardianDocument.AlreadyVerified", duplicate.Error.Code);
        Assert.Equal(verifiedRevision, document.Revision);
        Assert.Equal(actor, document.VerifiedByUserId);
    }

    [Fact]
    public void Replace_ChangesRevision_AndRequiresNewManualReview()
    {
        var document = GuardianIdentityDocument.Create(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), null, null).Value;
        Assert.True(document.Verify(Guid.NewGuid()).IsSuccess);
        var verifiedRevision = document.Revision;
        var front = Guid.NewGuid();
        var back = Guid.NewGuid();
        Assert.True(document.Replace(null, front, back).IsSuccess);
        Assert.NotEqual(verifiedRevision, document.Revision);
        Assert.Null(document.VerifiedAtUtc);
        Assert.Null(document.VerifiedByUserId);
        Assert.Null(document.PdfFileId);
        Assert.Equal(front, document.FrontFileId);
        Assert.Equal(back, document.BackFileId);
        Assert.True(document.Verify(Guid.NewGuid()).IsSuccess);
    }
}
