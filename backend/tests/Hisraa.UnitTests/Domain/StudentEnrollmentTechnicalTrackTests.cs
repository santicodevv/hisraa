using Hisraa.Modules.Modules.Enrollments.Domain;

namespace Hisraa.UnitTests.Domain;

public sealed class StudentEnrollmentTechnicalTrackTests
{
    [Fact]
    public void Create_KeepsTheTrack_AndTreatsEmptyAsNone()
    {
        var track = Guid.NewGuid();
        Assert.Equal(track, NewEnrollment(track).TechnicalTrackId);
        Assert.Null(NewEnrollment(Guid.Empty).TechnicalTrackId);
        Assert.Null(NewEnrollment(null).TechnicalTrackId);
    }

    [Fact]
    public void SetTechnicalTrack_ChangesOrClears_AndRejectsTheSameValue()
    {
        var enrollment = NewEnrollment(null);
        var track = Guid.NewGuid();

        Assert.True(enrollment.SetTechnicalTrack(track).IsSuccess);
        Assert.Equal(track, enrollment.TechnicalTrackId);
        Assert.Equal("Enrollment.SameTechnicalTrack", enrollment.SetTechnicalTrack(track).Error.Code);

        Assert.True(enrollment.SetTechnicalTrack(Guid.Empty).IsSuccess);
        Assert.Null(enrollment.TechnicalTrackId);
        Assert.True(enrollment.SetTechnicalTrack(null).IsFailure);
    }

    private static StudentEnrollment NewEnrollment(Guid? track) =>
        StudentEnrollment.Create(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), technicalTrackId: track).Value;
}
