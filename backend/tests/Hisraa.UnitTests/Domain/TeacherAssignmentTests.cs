using Hisraa.Modules.Modules.Academic.Domain;
using Hisraa.Modules.Modules.TechnicalTracks.Domain;

namespace Hisraa.UnitTests.Domain;

public sealed class TeacherAssignmentTests
{
    [Fact]
    public void Create_WithValidIdentifiers_DoesNotRequireWeeklyHours()
    {
        var tenantId = Guid.NewGuid();
        var yearId = Guid.NewGuid();
        var sectionId = Guid.NewGuid();
        var subjectId = Guid.NewGuid();
        var teacherMembershipId = Guid.NewGuid();

        var result = TeacherAssignment.Create(tenantId, yearId, sectionId, subjectId, teacherMembershipId);

        Assert.True(result.IsSuccess);
        Assert.Equal(tenantId, result.Value.TenantId);
        Assert.Equal(yearId, result.Value.AcademicYearId);
        Assert.Equal(sectionId, result.Value.SectionId);
        Assert.Equal(subjectId, result.Value.SubjectId);
        Assert.Equal(teacherMembershipId, result.Value.TeacherMembershipId);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(1)]
    [InlineData(2)]
    [InlineData(3)]
    [InlineData(4)]
    public void Create_WithMissingIdentifier_RejectsAssignment(int missingIndex)
    {
        var identifiers = Enumerable.Range(0, 5).Select(_ => Guid.NewGuid()).ToArray();
        identifiers[missingIndex] = Guid.Empty;

        var result = TeacherAssignment.Create(
            identifiers[0], identifiers[1], identifiers[2], identifiers[3], identifiers[4]);

        Assert.True(result.IsFailure);
        Assert.Equal("TeacherAssignment.InvalidData", result.Error.Code);
    }

    [Fact]
    public void CreateForTechnicalGroup_BelongsToTheGroupAndNeverToASection()
    {
        var groupId = Guid.NewGuid();

        var technical = TeacherAssignment.CreateForTechnicalGroup(Guid.NewGuid(), Guid.NewGuid(), groupId, Guid.NewGuid(), Guid.NewGuid());
        var general = TeacherAssignment.Create(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());

        Assert.Equal((null, groupId), (technical.Value.SectionId, technical.Value.TechnicalGroupId));
        Assert.Null(general.Value.TechnicalGroupId);
        Assert.Equal("TeacherAssignment.InvalidData",
            TeacherAssignment.CreateForTechnicalGroup(Guid.NewGuid(), Guid.NewGuid(), Guid.Empty, Guid.NewGuid(), Guid.NewGuid()).Error.Code);
    }

    [Fact]
    public void TechnicalGroup_RequiresSchoolYearGradeAndTrack()
    {
        Assert.True(TechnicalGroup.Create(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid()).IsSuccess);
        Assert.Equal("TechnicalGroup.InvalidIds", TechnicalGroup.Create(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.Empty).Error.Code);
    }
}
