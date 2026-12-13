using Hisraa.Modules.Modules.Academic.Domain;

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
}
