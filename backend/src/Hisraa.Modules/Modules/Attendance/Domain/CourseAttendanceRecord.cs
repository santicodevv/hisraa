using Hisraa.SharedKernel.Domain;
using Hisraa.SharedKernel.Results;

namespace Hisraa.Modules.Modules.Attendance.Domain;

public sealed class CourseAttendanceRecord : TenantScopedEntity
{
    public Guid TeacherAssignmentId { get; private set; }
    public Guid EnrollmentId { get; private set; }
    /// <summary>Clase del registro: exactamente una de las dos, sección o grupo técnico.</summary>
    public Guid? SectionId { get; private set; }
    public Guid? TechnicalGroupId { get; private set; }
    public DateOnly AttendanceDate { get; private set; }
    public AttendanceStatus Status { get; private set; }
    public Guid RecordedByMembershipId { get; private set; }
    public string? JustificationNote { get; private set; }

    private CourseAttendanceRecord()
    {
    }

    public static Result<CourseAttendanceRecord> Create(
        Guid tenantId,
        Guid teacherAssignmentId,
        Guid enrollmentId,
        Guid? sectionId,
        Guid? technicalGroupId,
        DateOnly attendanceDate,
        AttendanceStatus status,
        Guid recordedByMembershipId,
        string? justificationNote = null)
    {
        if (tenantId == Guid.Empty || teacherAssignmentId == Guid.Empty || enrollmentId == Guid.Empty ||
            sectionId == Guid.Empty || technicalGroupId == Guid.Empty || sectionId.HasValue == technicalGroupId.HasValue ||
            recordedByMembershipId == Guid.Empty)
        {
            return Result.Failure<CourseAttendanceRecord>(Error.Validation(
                "Attendance.InvalidIds", "La asignación, matrícula, clase (sección o grupo técnico) y membresía docente son obligatorias."));
        }

        var validation = Validate(status, justificationNote);
        if (validation.IsFailure)
        {
            return Result.Failure<CourseAttendanceRecord>(validation.Error);
        }

        return Result.Success(new CourseAttendanceRecord
        {
            Id = Guid.CreateVersion7(),
            TenantId = tenantId,
            TeacherAssignmentId = teacherAssignmentId,
            EnrollmentId = enrollmentId,
            SectionId = sectionId,
            TechnicalGroupId = technicalGroupId,
            AttendanceDate = attendanceDate,
            Status = status,
            RecordedByMembershipId = recordedByMembershipId,
            JustificationNote = NormalizeNote(justificationNote)
        });
    }

    public Result Update(AttendanceStatus status, string? justificationNote = null)
    {
        var validation = Validate(status, justificationNote);
        if (validation.IsFailure)
        {
            return validation;
        }

        return Status == status && JustificationNote == NormalizeNote(justificationNote)
            ? Result.Success()
            : Result.Failure(Error.Conflict(
                "Attendance.RecordImmutable",
                "La asistencia de este estudiante ya fue guardada y no se puede modificar."));
    }

    private static Result Validate(AttendanceStatus status, string? note)
    {
        if (!Enum.IsDefined(status))
        {
            return Result.Failure(Error.Validation("Attendance.InvalidStatus", "Selecciona un estado de asistencia válido."));
        }

        if (note?.Length > 300)
        {
            return Result.Failure(Error.Validation("Attendance.InvalidNote", "La observación no puede exceder 300 caracteres."));
        }

        if (status == AttendanceStatus.Excused && string.IsNullOrWhiteSpace(note))
        {
            return Result.Failure(Error.Validation(
                "Attendance.ExcuseReasonRequired", "Debes indicar el motivo de la excusa."));
        }

        return Result.Success();
    }

    private static string? NormalizeNote(string? note) => string.IsNullOrWhiteSpace(note) ? null : note.Trim();
}
