using Hisraa.Modules.Common.Persistence;
using Hisraa.Modules.Modules.Attendance.Contracts;
using Hisraa.Modules.Modules.Attendance.Domain;
using Hisraa.Modules.Modules.Audit.Domain;
using Hisraa.Modules.Modules.Authorization.Domain;
using Hisraa.Modules.Modules.Entitlements.Contracts;
using Hisraa.SharedKernel.Results;
using Hisraa.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;

namespace Hisraa.Modules.Modules.Attendance.Application;

internal sealed class AttendanceService(
    ApplicationDbContext dbContext,
    ITenantContextAccessor tenantContextAccessor,
    IEntitlementService entitlements) : IAttendanceService
{
    public async Task<Result<CourseAttendanceSummaryDto>> GetCourseAttendanceSummaryAsync(
        Guid teacherAssignmentId,
        DateOnly startDate,
        DateOnly endDate,
        CancellationToken cancellationToken = default)
    {
        var membershipId = await ResolveActiveMembershipIdAsync(cancellationToken);
        if (membershipId is null)
        {
            return Result.Failure<CourseAttendanceSummaryDto>(MembershipRequired());
        }

        var course = await FindOwnCourseAsync(teacherAssignmentId, membershipId.Value, cancellationToken);
        if (course is null)
        {
            return Result.Failure<CourseAttendanceSummaryDto>(CourseNotFound());
        }

        if (startDate > endDate || endDate > TodayInDominicanRepublic())
        {
            return Result.Failure<CourseAttendanceSummaryDto>(Error.Validation(
                "Attendance.InvalidDateRange", "Selecciona un rango de fechas ordenado que no incluya días futuros."));
        }

        if (startDate < course.StartDate || endDate > course.EndDate)
        {
            return Result.Failure<CourseAttendanceSummaryDto>(Error.Validation(
                "Attendance.DateOutsideAcademicYear", "El rango debe estar dentro de las fechas del año escolar de la materia."));
        }

        var tenantId = tenantContextAccessor.Current.TenantId!.Value;
        var records = await dbContext.CourseAttendanceRecords.AsNoTracking()
            .Where(r => r.TenantId == tenantId && r.TeacherAssignmentId == teacherAssignmentId &&
                r.RecordedByMembershipId == membershipId.Value && r.AttendanceDate >= startDate && r.AttendanceDate <= endDate)
            .Select(r => new { r.EnrollmentId, r.AttendanceDate, r.Status })
            .ToListAsync(cancellationToken);
        var recordedEnrollmentIds = records.Select(r => r.EnrollmentId).Distinct().ToArray();
        var classRoster = dbContext.ClassRoster();
        var enrollments = await (
            from enrollment in dbContext.StudentEnrollments.AsNoTracking()
            join student in dbContext.Students.AsNoTracking() on enrollment.StudentId equals student.Id
            join section in dbContext.SchoolSections.AsNoTracking() on enrollment.SectionId equals section.Id
            where enrollment.TenantId == tenantId &&
                (classRoster.Any(member => member.TeacherAssignmentId == teacherAssignmentId && member.EnrollmentId == enrollment.Id) ||
                 recordedEnrollmentIds.Contains(enrollment.Id))
            orderby student.FirstName, student.LastName, student.StudentCode
            select new { Enrollment = enrollment, Student = student, SectionCode = section.Code })
            .ToListAsync(cancellationToken);
        var recordsByEnrollment = records.ToLookup(r => r.EnrollmentId);
        var students = enrollments.Select(item =>
        {
            var studentRecords = recordsByEnrollment[item.Enrollment.Id].ToArray();
            var present = studentRecords.Count(r => r.Status == AttendanceStatus.Present);
            var absent = studentRecords.Count(r => r.Status == AttendanceStatus.Absent);
            var late = studentRecords.Count(r => r.Status == AttendanceStatus.Late);
            var excused = studentRecords.Count(r => r.Status == AttendanceStatus.Excused);
            return new StudentAttendanceRangeSummaryDto(item.Enrollment.Id, item.Student.Id,
                item.Student.StudentCode, $"{item.Student.FirstName} {item.Student.LastName}".Trim(),
                studentRecords.Length, present, absent, late, excused,
                Percentage(present + late + excused, studentRecords.Length),
                course.TechnicalGroupId is null ? null : item.SectionCode);
        }).ToArray();
        var presentCount = records.Count(r => r.Status == AttendanceStatus.Present);
        var absentCount = records.Count(r => r.Status == AttendanceStatus.Absent);
        var lateCount = records.Count(r => r.Status == AttendanceStatus.Late);
        var excusedCount = records.Count(r => r.Status == AttendanceStatus.Excused);
        return Result.Success(new CourseAttendanceSummaryDto(course.TeacherAssignmentId, course.AcademicYearId,
            course.AcademicYearName, course.SectionId, course.Label, course.SubjectName, startDate, endDate,
            new AttendanceRangeMetricsDto(students.Length, records.Select(r => r.AttendanceDate).Distinct().Count(),
                records.Count, presentCount, absentCount, lateCount, excusedCount,
                Percentage(presentCount + lateCount + excusedCount, records.Count)), students, course.TechnicalGroupId));
    }

    public async Task<Result<IReadOnlyList<TeacherAttendanceCourseDto>>> ListMyCoursesAsync(
        DateOnly? attendanceDate = null,
        CancellationToken cancellationToken = default)
    {
        var membershipId = await ResolveActiveMembershipIdAsync(cancellationToken);
        if (membershipId is null)
        {
            return Result.Failure<IReadOnlyList<TeacherAttendanceCourseDto>>(MembershipRequired());
        }

        var selectedDate = attendanceDate ?? TodayInDominicanRepublic();
        var classRoster = dbContext.ClassRoster();
        var courses = await (await OwnClassesAsync(membershipId.Value, cancellationToken))
            .OrderBy(c => c.IsClosed).ThenByDescending(c => c.StartDate).ThenBy(c => c.GradeLevelName)
            .ThenBy(c => c.SectionCode).ThenBy(c => c.TechnicalTrackName).ThenBy(c => c.SubjectName)
            .Select(c => new
            {
                Class = c,
                Students = classRoster.Count(member => member.TeacherAssignmentId == c.TeacherAssignmentId),
                Recorded = dbContext.CourseAttendanceRecords.Count(r =>
                    r.TeacherAssignmentId == c.TeacherAssignmentId && r.RecordedByMembershipId == membershipId.Value &&
                    r.AttendanceDate == selectedDate && classRoster.Any(member =>
                        member.TeacherAssignmentId == c.TeacherAssignmentId && member.EnrollmentId == r.EnrollmentId))
            })
            .ToListAsync(cancellationToken);

        return Result.Success<IReadOnlyList<TeacherAttendanceCourseDto>>(courses.Select(x => new TeacherAttendanceCourseDto(
            x.Class.TeacherAssignmentId, x.Class.AcademicYearId, x.Class.AcademicYearName, x.Class.IsClosed, x.Class.SectionId,
            x.Class.Label, x.Class.SubjectId, x.Class.SubjectName, x.Students, x.Recorded, x.Class.TechnicalGroupId)).ToArray());
    }

    public async Task<Result<SectionAttendanceOverviewDto>> GetSectionAttendanceOverviewAsync(
        Guid? academicYearId = null,
        Guid? sectionId = null,
        DateOnly? attendanceDate = null,
        Guid? teacherAssignmentId = null,
        CancellationToken cancellationToken = default)
    {
        var membershipId = await ResolveActiveMembershipIdAsync(cancellationToken);
        if (membershipId is null)
        {
            return Result.Failure<SectionAttendanceOverviewDto>(MembershipRequired());
        }

        var selectedDate = attendanceDate ?? TodayInDominicanRepublic();
        if (teacherAssignmentId is null)
        {
            return Result.Success(new SectionAttendanceOverviewDto(
                null, null, null, null, selectedDate, new AttendanceDailyMetricsDto(0, 0, 0, 0, 0, 0, 0m), []));
        }

        var course = await FindOwnCourseAsync(teacherAssignmentId.Value, membershipId.Value, cancellationToken);
        if (course is null || (academicYearId.HasValue && course.AcademicYearId != academicYearId.Value) ||
            (sectionId.HasValue && course.SectionId != sectionId.Value))
        {
            return Result.Failure<SectionAttendanceOverviewDto>(CourseNotFound());
        }

        var enrollments = await (
            from member in dbContext.ClassRoster()
            join section in dbContext.SchoolSections.AsNoTracking() on member.SectionId equals section.Id
            where member.TeacherAssignmentId == course.TeacherAssignmentId
            select new { Id = member.EnrollmentId, member.StudentId, SectionCode = section.Code })
            .ToListAsync(cancellationToken);
        var studentIds = enrollments.Select(e => e.StudentId).ToArray();
        var studentsById = await dbContext.Students.AsNoTracking()
            .Where(s => studentIds.Contains(s.Id)).ToDictionaryAsync(s => s.Id, cancellationToken);
        var enrollmentIds = enrollments.Select(e => e.Id).ToArray();
        var records = await dbContext.CourseAttendanceRecords.AsNoTracking()
            .Where(r => r.TeacherAssignmentId == course.TeacherAssignmentId &&
                r.RecordedByMembershipId == membershipId.Value && enrollmentIds.Contains(r.EnrollmentId))
            .ToListAsync(cancellationToken);
        var recorderName = await dbContext.Users.AsNoTracking()
            .Where(u => u.Id == tenantContextAccessor.Current.UserId)
            .Select(u => u.DisplayName).FirstOrDefaultAsync(cancellationToken);
        var recordsByEnrollment = records.ToLookup(r => r.EnrollmentId);
        var roster = enrollments.Select(enrollment =>
        {
            var student = studentsById.GetValueOrDefault(enrollment.StudentId);
            var studentRecords = recordsByEnrollment[enrollment.Id].ToArray();
            var today = studentRecords.SingleOrDefault(r => r.AttendanceDate == selectedDate);
            var present = studentRecords.Count(r => r.Status == AttendanceStatus.Present);
            var absent = studentRecords.Count(r => r.Status == AttendanceStatus.Absent);
            var late = studentRecords.Count(r => r.Status == AttendanceStatus.Late);
            var excused = studentRecords.Count(r => r.Status == AttendanceStatus.Excused);
            return new SectionAttendanceRosterItemDto(
                enrollment.Id, enrollment.StudentId, student?.StudentCode ?? "N/D",
                student is null ? "Estudiante" : $"{student.FirstName} {student.LastName}".Trim(),
                student?.SigerdExternalId, today?.Id, today?.Status.ToString(), today?.JustificationNote,
                today?.RecordedByMembershipId, today is null ? null : recorderName,
                today?.UpdatedAtUtc ?? today?.CreatedAtUtc,
                new StudentAttendanceSummaryDto(studentRecords.Length, present, absent, late, excused,
                    Percentage(present + late + excused, studentRecords.Length)),
                course.TechnicalGroupId is null ? null : enrollment.SectionCode);
        }).OrderBy(r => r.StudentFullName, StringComparer.OrdinalIgnoreCase).ToList();

        var recordedCount = roster.Count(r => r.Status is not null);
        var presentCount = roster.Count(r => r.Status == nameof(AttendanceStatus.Present));
        var absentCount = roster.Count(r => r.Status == nameof(AttendanceStatus.Absent));
        var lateCount = roster.Count(r => r.Status == nameof(AttendanceStatus.Late));
        var excusedCount = roster.Count(r => r.Status == nameof(AttendanceStatus.Excused));
        return Result.Success(new SectionAttendanceOverviewDto(
            course.AcademicYearId, course.AcademicYearName, course.SectionId, course.Label, selectedDate,
            new AttendanceDailyMetricsDto(roster.Count, recordedCount, presentCount, absentCount, lateCount,
                excusedCount, Percentage(presentCount + lateCount + excusedCount, recordedCount)),
            roster, course.TeacherAssignmentId, course.SubjectName, course.TechnicalGroupId));
    }

    public async Task<Result<AttendanceBatchRecordResultDto>> RecordSectionAttendanceBatchAsync(
        RecordSectionAttendanceBatchCommand command,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.ExecutionMode != DatabaseExecutionMode.Tenant || !scope.HasResolvedTenant)
        {
            return Result.Failure<AttendanceBatchRecordResultDto>(MembershipRequired());
        }

        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(scope.TenantId!.Value, cancellationToken);
        var membershipId = await ResolveActiveMembershipIdAsync(cancellationToken);
        if (membershipId is null)
        {
            return Result.Failure<AttendanceBatchRecordResultDto>(MembershipRequired());
        }

        if (command.TeacherAssignmentId == Guid.Empty)
        {
            return Result.Failure<AttendanceBatchRecordResultDto>(Error.Validation(
                "Attendance.AssignmentRequired", "Selecciona la materia y el curso asignados para pasar asistencia."));
        }

        var course = await FindOwnCourseAsync(command.TeacherAssignmentId, membershipId.Value, cancellationToken);
        if (course is null || (command.SectionId.HasValue && course.SectionId != command.SectionId))
        {
            return Result.Failure<AttendanceBatchRecordResultDto>(CourseNotFound());
        }

        if (course.IsClosed)
        {
            return Result.Failure<AttendanceBatchRecordResultDto>(Error.Conflict(
                "AcademicYear.Closed", "No se puede modificar la asistencia de un año escolar cerrado."));
        }

        if (command.AttendanceDate < course.StartDate || command.AttendanceDate > course.EndDate ||
            command.AttendanceDate > TodayInDominicanRepublic())
        {
            return Result.Failure<AttendanceBatchRecordResultDto>(Error.Validation(
                "Attendance.InvalidDate", "La fecha debe pertenecer al año escolar y no puede ser posterior a hoy."));
        }

        if (command.Entries.Count == 0)
        {
            return Result.Failure<AttendanceBatchRecordResultDto>(Error.Validation(
                "Attendance.EmptyBatch", "Debe incluir al menos un registro de asistencia en el lote."));
        }

        var enrollmentIds = command.Entries.Select(e => e.EnrollmentId).Distinct().ToArray();
        if (enrollmentIds.Length != command.Entries.Count)
        {
            return Result.Failure<AttendanceBatchRecordResultDto>(Error.Validation(
                "Attendance.DuplicateEnrollmentInBatch", "El lote contiene varias entradas para la misma matrícula."));
        }

        foreach (var entry in command.Entries)
        {
            if (!Enum.TryParse<AttendanceStatus>(entry.Status, true, out var status) || !Enum.IsDefined(status))
            {
                return Result.Failure<AttendanceBatchRecordResultDto>(Error.Validation(
                    "Attendance.InvalidStatus", "Selecciona Presente, Ausente, Tardanza o Excusa para cada estudiante."));
            }

            if (status == AttendanceStatus.Excused && string.IsNullOrWhiteSpace(entry.JustificationNote))
            {
                return Result.Failure<AttendanceBatchRecordResultDto>(Error.Validation(
                    "Attendance.ExcuseReasonRequired", "Debes indicar el motivo de la excusa."));
            }

            if (entry.JustificationNote?.Length > 300)
            {
                return Result.Failure<AttendanceBatchRecordResultDto>(Error.Validation(
                    "Attendance.InvalidNote", "La observación no puede exceder 300 caracteres."));
            }
        }

        var validEnrollments = await dbContext.ClassRoster()
            .CountAsync(member => member.TeacherAssignmentId == course.TeacherAssignmentId &&
                enrollmentIds.Contains(member.EnrollmentId), cancellationToken);
        if (validEnrollments != enrollmentIds.Length)
        {
            return Result.Failure<AttendanceBatchRecordResultDto>(Error.Validation(
                "Attendance.InvalidSectionEnrollment", "Una o más matrículas no pertenecen a este curso o no están activas."));
        }

        var existingRecords = await dbContext.CourseAttendanceRecords
            .Where(r => r.TeacherAssignmentId == command.TeacherAssignmentId &&
                r.RecordedByMembershipId == membershipId.Value && r.AttendanceDate == command.AttendanceDate &&
                enrollmentIds.Contains(r.EnrollmentId))
            .ToDictionaryAsync(r => r.EnrollmentId, cancellationToken);
        // Verificar todos los guardados antes de agregar nuevas filas al contexto.
        foreach (var entry in command.Entries)
        {
            if (existingRecords.TryGetValue(entry.EnrollmentId, out var existing))
            {
                var unchanged = existing.Update(Enum.Parse<AttendanceStatus>(entry.Status, true), entry.JustificationNote);
                if (unchanged.IsFailure)
                {
                    return Result.Failure<AttendanceBatchRecordResultDto>(unchanged.Error);
                }
            }
        }

        var createdCount = 0;
        foreach (var entry in command.Entries)
        {
            if (existingRecords.ContainsKey(entry.EnrollmentId))
            {
                continue;
            }

            var status = Enum.Parse<AttendanceStatus>(entry.Status, true);
            var create = CourseAttendanceRecord.Create(scope.TenantId.Value, command.TeacherAssignmentId,
                entry.EnrollmentId, course.SectionId, course.TechnicalGroupId, command.AttendanceDate, status, membershipId.Value,
                entry.JustificationNote);
            if (create.IsFailure)
            {
                return Result.Failure<AttendanceBatchRecordResultDto>(create.Error);
            }

            dbContext.CourseAttendanceRecords.Add(create.Value);
            createdCount++;
        }

        if (createdCount == 0)
        {
            await transaction.CommitAsync(cancellationToken);
            return Result.Success(new AttendanceBatchRecordResultDto(
                course.SectionId, command.AttendanceDate, command.Entries.Count, 0, 0));
        }

        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId: scope.TenantId.Value, actorUserId: scope.UserId, actorAccessType: scope.AccessType.ToString(),
            supportAccessGrantId: scope.SupportAccessGrantId, action: "attendance.course_batch_recorded",
            resourceType: nameof(CourseAttendanceRecord),
            resourceId: $"{command.TeacherAssignmentId}:{command.AttendanceDate:yyyy-MM-dd}",
            summary: $"Asistencia propia de la asignación {command.TeacherAssignmentId} en fecha {command.AttendanceDate:yyyy-MM-dd}: {createdCount} nuevos, {command.Entries.Count - createdCount} sin cambios."));
        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Result.Success(new AttendanceBatchRecordResultDto(
            course.SectionId, command.AttendanceDate, command.Entries.Count, createdCount, 0));
    }

    private async Task<Guid?> ResolveActiveMembershipIdAsync(CancellationToken cancellationToken)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.ExecutionMode != DatabaseExecutionMode.Tenant || !scope.HasResolvedTenant || scope.UserId is null)
        {
            return null;
        }

        return await dbContext.TenantMemberships.AsNoTracking()
            .Where(m => m.TenantId == scope.TenantId && m.UserId == scope.UserId && m.Status == MembershipStatus.Active &&
                (scope.MembershipId == null || m.Id == scope.MembershipId))
            .Select(m => (Guid?)m.Id).FirstOrDefaultAsync(cancellationToken);
    }

    private async Task<TeacherClass?> FindOwnCourseAsync(Guid assignmentId, Guid membershipId, CancellationToken cancellationToken) =>
        await (await OwnClassesAsync(membershipId, cancellationToken))
            .FirstOrDefaultAsync(c => c.TeacherAssignmentId == assignmentId, cancellationToken);

    /// <summary>Clases propias, de sección y técnicas; las técnicas desaparecen si el colegio no tiene ese módulo.</summary>
    private async Task<IQueryable<TeacherClass>> OwnClassesAsync(Guid membershipId, CancellationToken cancellationToken)
    {
        var access = await entitlements.GetCurrentAsync(cancellationToken);
        return dbContext.TeacherClasses(membershipId, access.Modules.Any(m => m.Code == "technical" && m.CanRead));
    }

    private static Error MembershipRequired() => Error.Forbidden(
        "Attendance.MembershipRequired", "La asistencia requiere una membresía activa en el colegio.");

    private static Error CourseNotFound() => Error.NotFound(
        "Attendance.CourseNotFound", "El curso y la materia no están disponibles entre tus asignaciones docentes.");

    private static decimal Percentage(int count, int total) => total == 0 ? 0m : Math.Round((decimal)count / total * 100m, 1);

    private static DateOnly TodayInDominicanRepublic() => DateOnly.FromDateTime(DateTimeOffset.UtcNow.ToOffset(TimeSpan.FromHours(-4)).DateTime);
}
