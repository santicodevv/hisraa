using Hisraa.Modules.Modules.Attendance.Domain;

namespace Hisraa.UnitTests.Domain;

public sealed class CourseAttendanceRecordTests
{
    [Fact]
    public void Update_RejectsChangesAndPreservesCourseDateAndOwner()
    {
        var tenant = Guid.NewGuid();
        var assignment = Guid.NewGuid();
        var enrollment = Guid.NewGuid();
        var section = Guid.NewGuid();
        var teacher = Guid.NewGuid();
        var date = new DateOnly(2026, 11, 30);
        var record = CourseAttendanceRecord.Create(tenant, assignment, enrollment, section, null, date,
            AttendanceStatus.Present, teacher, "  Observación inicial  ").Value;

        var updated = record.Update(AttendanceStatus.Late, "  Tránsito  ");

        Assert.True(updated.IsFailure);
        Assert.Equal("Attendance.RecordImmutable", updated.Error.Code);
        Assert.Equal(AttendanceStatus.Present, record.Status);
        Assert.Equal("Observación inicial", record.JustificationNote);
        Assert.Null(record.UpdatedAtUtc);
        Assert.Equal(tenant, record.TenantId);
        Assert.Equal(assignment, record.TeacherAssignmentId);
        Assert.Equal(enrollment, record.EnrollmentId);
        Assert.Equal(section, record.SectionId);
        Assert.Equal(teacher, record.RecordedByMembershipId);
        Assert.Equal(date, record.AttendanceDate);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(999)]
    public void InvalidStatus_DoesNotChangeExistingAttendance(int invalidStatus)
    {
        var record = CreateRecord();
        var updated = record.Update((AttendanceStatus)invalidStatus, "Cambio rechazado");

        Assert.True(updated.IsFailure);
        Assert.Equal("Attendance.InvalidStatus", updated.Error.Code);
        Assert.Equal(AttendanceStatus.Present, record.Status);
        Assert.Null(record.JustificationNote);
    }

    [Fact]
    public void InvalidOwnerOrAssignment_IsRejected()
    {
        var result = CourseAttendanceRecord.Create(Guid.NewGuid(), Guid.Empty, Guid.NewGuid(),
            Guid.NewGuid(), null, new DateOnly(2026, 11, 30), AttendanceStatus.Present, Guid.NewGuid());

        Assert.True(result.IsFailure);
        Assert.Equal("Attendance.InvalidIds", result.Error.Code);
    }

    [Fact]
    public void LongNote_IsRejectedWithoutChangingAttendance()
    {
        var record = CreateRecord();
        var updated = record.Update(AttendanceStatus.Absent, new string('a', 301));

        Assert.True(updated.IsFailure);
        Assert.Equal("Attendance.InvalidNote", updated.Error.Code);
        Assert.Equal(AttendanceStatus.Present, record.Status);
        Assert.Null(record.JustificationNote);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void Excused_RequiresReasonOnCreationAndUpdate(string? reason)
    {
        var creation = CourseAttendanceRecord.Create(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(),
            Guid.NewGuid(), null, new DateOnly(2026, 11, 30), AttendanceStatus.Excused, Guid.NewGuid(), reason);
        Assert.True(creation.IsFailure);
        Assert.Equal("Attendance.ExcuseReasonRequired", creation.Error.Code);

        var existing = CreateRecord();
        var update = existing.Update(AttendanceStatus.Excused, reason);
        Assert.True(update.IsFailure);
        Assert.Equal("Attendance.ExcuseReasonRequired", update.Error.Code);
        Assert.Equal(AttendanceStatus.Present, existing.Status);
        Assert.Null(existing.JustificationNote);
    }

    [Fact]
    public void Excused_StoresTrimmedReasonAndOnlyAcceptsIdenticalRetry()
    {
        var existing = CourseAttendanceRecord.Create(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(),
            Guid.NewGuid(), null, new DateOnly(2026, 11, 30), AttendanceStatus.Excused, Guid.NewGuid(), "  Cita médica  ").Value;
        Assert.Equal("Cita médica", existing.JustificationNote);
        Assert.True(existing.Update(AttendanceStatus.Excused, " Cita médica ").IsSuccess);
        Assert.Null(existing.UpdatedAtUtc);
        Assert.True(existing.Update(AttendanceStatus.Excused, "  ").IsFailure);
        Assert.Equal("Attendance.RecordImmutable", existing.Update(AttendanceStatus.Excused, "Otro motivo").Error.Code);
        Assert.Equal("Attendance.RecordImmutable", existing.Update(AttendanceStatus.Present).Error.Code);
        Assert.Equal(AttendanceStatus.Excused, existing.Status);
        Assert.Equal("Cita médica", existing.JustificationNote);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void IdenticalRetry_DoesNotChangeTimestamp(string? emptyNote)
    {
        var existing = CreateRecord();
        Assert.True(existing.Update(AttendanceStatus.Present, emptyNote).IsSuccess);
        Assert.Null(existing.JustificationNote);
        Assert.Null(existing.UpdatedAtUtc);
    }

    [Fact]
    public void Class_IsExactlyOneSectionOrTechnicalGroup()
    {
        static bool Accepts(Guid? section, Guid? group) => CourseAttendanceRecord.Create(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(),
            section, group, new DateOnly(2026, 11, 30), AttendanceStatus.Present, Guid.NewGuid()).IsSuccess;

        Assert.True(Accepts(Guid.NewGuid(), null));
        Assert.True(Accepts(null, Guid.NewGuid()));
        Assert.False(Accepts(null, null));
        Assert.False(Accepts(Guid.NewGuid(), Guid.NewGuid()));
        Assert.False(Accepts(null, Guid.Empty));
    }

    private static CourseAttendanceRecord CreateRecord() => CourseAttendanceRecord.Create(
        Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), null, new DateOnly(2026, 11, 30),
        AttendanceStatus.Present, Guid.NewGuid()).Value;
}
