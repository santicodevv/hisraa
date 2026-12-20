using FluentValidation;
using Hisraa.Api.Common;
using Hisraa.Api.Contracts;
using Hisraa.Api.Security;
using Hisraa.Modules.Modules.Attendance.Contracts;
using Hisraa.SharedKernel.Authorization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Hisraa.Api.Controllers;

[ApiController]
[RequiresModule("attendance")]
[Route("api/tenant/attendance")]
[Authorize]
public sealed class AttendanceController(IAttendanceService attendanceService) : ControllerBase
{
    [HttpGet]
    [Authorize(Policy = PermissionCatalog.InstitutionAttendanceRead)]
    [ProducesResponseType<SectionAttendanceOverviewDto>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetOverview(
        [FromQuery] Guid? academicYearId,
        [FromQuery] Guid? sectionId,
        [FromQuery] DateOnly? attendanceDate,
        [FromQuery] Guid? teacherAssignmentId,
        CancellationToken cancellationToken)
    {
        var overview = await attendanceService.GetSectionAttendanceOverviewAsync(
            academicYearId,
            sectionId,
            attendanceDate,
            teacherAssignmentId,
            cancellationToken);

        return overview.IsSuccess ? Ok(overview.Value) : this.ToProblemResult(overview.Error);
    }

    [HttpGet("courses")]
    [Authorize(Policy = PermissionCatalog.InstitutionAttendanceRead)]
    [ProducesResponseType<IReadOnlyList<TeacherAttendanceCourseDto>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> ListMyCourses(
        [FromQuery] DateOnly? attendanceDate,
        CancellationToken cancellationToken)
    {
        var result = await attendanceService.ListMyCoursesAsync(attendanceDate, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpGet("summary")]
    [Authorize(Policy = PermissionCatalog.InstitutionAttendanceRead)]
    [ProducesResponseType<CourseAttendanceSummaryDto>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetSummary(
        [FromQuery] Guid teacherAssignmentId,
        [FromQuery] DateOnly startDate,
        [FromQuery] DateOnly endDate,
        CancellationToken cancellationToken)
    {
        var result = await attendanceService.GetCourseAttendanceSummaryAsync(
            teacherAssignmentId, startDate, endDate, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblemResult(result.Error);
    }

    [HttpPost("batch")]
    [Authorize(Policy = PermissionCatalog.InstitutionAttendanceRecord)]
    [ProducesResponseType<AttendanceBatchRecordResultDto>(StatusCodes.Status200OK)]
    public async Task<IActionResult> RecordBatch(
        [FromBody] RecordSectionAttendanceBatchRequest request,
        [FromServices] IValidator<RecordSectionAttendanceBatchRequest> validator,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return this.ToValidationProblem(validation);
        }

        var result = await attendanceService.RecordSectionAttendanceBatchAsync(
            new RecordSectionAttendanceBatchCommand(
                request.SectionId,
                request.AttendanceDate,
                request.Entries
                    .Select(e => new AttendanceEntryInput(e.EnrollmentId, e.Status, e.JustificationNote))
                    .ToList(),
                request.TeacherAssignmentId),
            cancellationToken);

        return result.IsSuccess
            ? Ok(result.Value)
            : this.ToProblemResult(result.Error);
    }
}
