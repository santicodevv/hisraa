using Hisraa.SharedKernel.Results;

namespace Hisraa.Modules.Modules.Academic.Contracts;

public sealed record AcademicYearDto(
    Guid Id,
    string Code,
    string Name,
    DateOnly StartDate,
    DateOnly EndDate,
    bool IsClosed,
    int SectionsCount,
    DateTimeOffset CreatedAtUtc);

/// <summary>Año escolar para el selector global del portal; lo puede leer cualquier miembro del colegio.</summary>
public sealed record SchoolYearOptionDto(Guid Id, string Code, DateOnly StartDate, DateOnly EndDate, bool IsClosed);

/// <summary>Años del colegio con el año actual y el siguiente calculados por el servidor.</summary>
public sealed record SchoolYearOptionsDto(Guid? CurrentYearId, Guid? NextYearId, IReadOnlyList<SchoolYearOptionDto> Years);

public sealed record GradeLevelDto(
    Guid Id,
    string Stage,
    int OfficialGradeNumber,
    string Code,
    string DisplayName,
    int SectionsCount,
    DateTimeOffset CreatedAtUtc,
    string Cycle = "FirstCycle",
    string Modality = "General");

public sealed record SchoolSectionDto(
    Guid Id,
    Guid AcademicYearId,
    string AcademicYearCode,
    Guid GradeLevelId,
    string GradeLevelCode,
    string GradeLevelName,
    string Code,
    string Shift,
    int Capacity,
    int AssignedSubjectsCount,
    DateTimeOffset CreatedAtUtc);

public sealed record SubjectDto(
    Guid Id,
    string Code,
    string Name,
    int AssignedSectionsCount,
    DateTimeOffset CreatedAtUtc,
    bool IsTechnical = false);

/// <summary>
/// Materia asignada a un docente en una clase. La clase es una sección (<c>SectionId</c>) o un grupo
/// técnico (<c>TechnicalGroupId</c> y <c>TechnicalTrackName</c>); los campos de la otra llegan en <c>null</c>.
/// </summary>
public sealed record TeacherAssignmentDto(
    Guid Id,
    Guid AcademicYearId,
    string AcademicYearCode,
    Guid? SectionId,
    string? SectionCode,
    string GradeLevelName,
    Guid SubjectId,
    string SubjectCode,
    string SubjectName,
    Guid TeacherMembershipId,
    string TeacherDisplayName,
    string TeacherEmail,
    DateTimeOffset CreatedAtUtc,
    Guid? TechnicalGroupId = null,
    string? TechnicalTrackName = null);

public sealed record TeacherAssignmentGroupDto(
    Guid TeacherMembershipId,
    string TeacherDisplayName,
    IReadOnlyList<TeacherAssignmentDto> Assignments);

public sealed record TeacherAssignmentPageDto(
    IReadOnlyList<TeacherAssignmentDto> Items,
    int Total,
    int Page,
    int PageSize);

public sealed record TeacherAssignmentGroupPageDto(
    IReadOnlyList<TeacherAssignmentGroupDto> Items,
    int Total,
    int Page,
    int PageSize);

public sealed record AcademicStructureOverviewDto(
    IReadOnlyList<AcademicYearDto> AcademicYears,
    IReadOnlyList<GradeLevelDto> GradeLevels,
    IReadOnlyList<SchoolSectionDto> Sections,
    IReadOnlyList<SubjectDto> Subjects,
    IReadOnlyList<TeacherAssignmentDto> TeacherAssignments);

public sealed record CreateAcademicYearCommand(
    string Code,
    string Name,
    DateOnly StartDate,
    DateOnly EndDate);

/// <summary>Datos del año siguiente si aún no existe; lo que falte se deduce del año actual (+1 año).</summary>
public sealed record PrepareNextYearCommand(
    string? Code,
    string? Name,
    DateOnly? StartDate,
    DateOnly? EndDate);

/// <summary>Resultado de preparar el año siguiente: año usado y cursos copiados (vacíos).</summary>
public sealed record PrepareNextYearResultDto(
    Guid NextYearId,
    string NextYearCode,
    bool YearCreated,
    int SectionsCreated,
    int SectionsSkipped);

public sealed record CreateGradeLevelCommand(
    string Stage,
    int OfficialGradeNumber,
    string Code,
    string DisplayName,
    string? Cycle = null,
    string? Modality = null);

public sealed record UpdateGradeLevelCommand(
    string Stage,
    int OfficialGradeNumber,
    string Code,
    string DisplayName,
    string Cycle,
    string Modality);

public sealed record CreateSchoolSectionCommand(
    Guid AcademicYearId,
    Guid GradeLevelId,
    string Code,
    string Shift,
    int Capacity);

public sealed record UpdateSchoolSectionCommand(
    string Code,
    string Shift,
    int Capacity);

public sealed record CreateSubjectCommand(
    string Code,
    string Name,
    bool IsTechnical = false);

public sealed record UpdateSubjectCommand(
    string Code,
    string Name,
    bool IsTechnical = false);

public sealed record AssignTeacherCommand(
    Guid SectionId,
    Guid SubjectId,
    Guid TeacherMembershipId);

/// <summary>Plan de materias de un grado: las materias que debe tener cada curso del grado.</summary>
public sealed record GradePlanDto(
    Guid GradeLevelId,
    string GradeLevelName,
    int SectionsCount,
    IReadOnlyList<Guid> SubjectIds);

public sealed record UpdateGradePlanCommand(IReadOnlyList<Guid> SubjectIds);

public sealed record TeacherLoadQuery(
    Guid? AcademicYearId,
    string? Search,
    string? Status,
    int Page = 1,
    int PageSize = 10);

/// <summary>Una materia del curso: del plan del grado o asignada fuera del plan.</summary>
public sealed record TeacherLoadSlotDto(
    Guid SubjectId,
    string SubjectCode,
    string SubjectName,
    bool IsTechnical,
    bool InPlan,
    Guid? AssignmentId,
    Guid? TeacherMembershipId,
    string? TeacherDisplayName);

public sealed record TeacherLoadSectionDto(
    Guid SectionId,
    Guid GradeLevelId,
    string GradeLevelName,
    string SectionCode,
    string Shift,
    string? TutorDisplayName,
    int StudentsCount,
    int PlannedCount,
    int CoveredCount,
    IReadOnlyList<TeacherLoadSlotDto> Slots);

public sealed record TeacherLoadBoardDto(
    Guid? AcademicYearId,
    string? AcademicYearCode,
    bool YearClosed,
    int Total,
    int Page,
    int PageSize,
    int SectionsCount,
    int CompleteSections,
    int MissingAssignments,
    int GradesWithoutPlan,
    IReadOnlyList<TeacherLoadSectionDto> Items);

public sealed record AssignTechnicalTeacherCommand(
    Guid AcademicYearId,
    Guid GradeLevelId,
    Guid TechnicalTrackId,
    Guid SubjectId,
    Guid TeacherMembershipId);

/// <summary>Clase de una técnica en un grado: reúne a sus estudiantes de todas las secciones del año.</summary>
public sealed record TechnicalLoadGroupDto(
    Guid TechnicalTrackId,
    string TechnicalTrackCode,
    string TechnicalTrackName,
    bool IsTrackActive,
    Guid GradeLevelId,
    string GradeLevelName,
    int StudentsCount,
    int PlannedCount,
    int CoveredCount,
    IReadOnlyList<TeacherLoadSlotDto> Slots);

public sealed record TechnicalLoadBoardDto(
    Guid? AcademicYearId,
    string? AcademicYearCode,
    bool YearClosed,
    int Total,
    int Page,
    int PageSize,
    int GroupsCount,
    int CompleteGroups,
    int MissingAssignments,
    int GroupsWithoutPlan,
    IReadOnlyList<TechnicalLoadGroupDto> Items);

public interface IAcademicStructureService
{
    Task<Result<Guid>> DeleteAcademicYearAsync(Guid actorUserId, Guid academicYearId, CancellationToken cancellationToken = default);
    Task<Result<Guid>> DeleteGradeLevelAsync(Guid actorUserId, Guid gradeLevelId, CancellationToken cancellationToken = default);
    Task<Result<Guid>> DeleteSectionAsync(Guid actorUserId, Guid sectionId, CancellationToken cancellationToken = default);
    Task<Result<Guid>> DeleteSubjectAsync(Guid actorUserId, Guid subjectId, CancellationToken cancellationToken = default);
    Task<Result<Guid>> ChangeAssignmentTeacherAsync(Guid actorUserId, Guid teacherAssignmentId, Guid teacherMembershipId, CancellationToken cancellationToken = default);
    Task<Result<Guid>> DeleteTeacherAssignmentAsync(Guid actorUserId, Guid teacherAssignmentId, CancellationToken cancellationToken = default);

    Task<Result<SectionTutorDto?>> GetSectionTutorAsync(Guid sectionId, CancellationToken cancellationToken = default);
    Task<Result<SectionTutorDto>> AssignSectionTutorAsync(Guid actorUserId, Guid sectionId, Guid teacherMembershipId, CancellationToken cancellationToken = default);

    Task<AcademicStructureOverviewDto> GetOverviewAsync(
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<AcademicYearDto>> ListAcademicYearsAsync(
        CancellationToken cancellationToken = default);

    Task<SchoolYearOptionsDto> ListYearOptionsAsync(
        CancellationToken cancellationToken = default);

    Task<Result<PrepareNextYearResultDto>> PrepareNextYearAsync(
        Guid actorUserId,
        Guid sourceYearId,
        PrepareNextYearCommand command,
        CancellationToken cancellationToken = default);

    Task<Result<AcademicYearDto>> CreateAcademicYearAsync(
        Guid actorUserId,
        CreateAcademicYearCommand command,
        CancellationToken cancellationToken = default);

    Task<Result> CloseAcademicYearAsync(
        Guid actorUserId,
        Guid academicYearId,
        CancellationToken cancellationToken = default);

    Task<Result> ReopenAcademicYearAsync(
        Guid actorUserId,
        Guid academicYearId,
        CancellationToken cancellationToken = default);

    Task<Result<IReadOnlyList<AcademicPeriodDto>>> ListAcademicPeriodsAsync(
        Guid academicYearId,
        CancellationToken cancellationToken = default);

    Task<Result<IReadOnlyList<AcademicPeriodDto>>> UpsertAcademicPeriodsAsync(
        Guid actorUserId,
        Guid academicYearId,
        IReadOnlyList<UpsertAcademicPeriodItem> periods,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<GradeLevelDto>> ListGradeLevelsAsync(
        CancellationToken cancellationToken = default);

    Task<Result<GradeLevelDto>> CreateGradeLevelAsync(
        Guid actorUserId,
        CreateGradeLevelCommand command,
        CancellationToken cancellationToken = default);

    Task<Result<GradeLevelDto>> UpdateGradeLevelAsync(
        Guid actorUserId,
        Guid gradeLevelId,
        UpdateGradeLevelCommand command,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<SchoolSectionDto>> ListSectionsAsync(
        Guid? academicYearId = null,
        Guid? gradeLevelId = null,
        CancellationToken cancellationToken = default);

    Task<Result<SchoolSectionDto>> CreateSectionAsync(
        Guid actorUserId,
        CreateSchoolSectionCommand command,
        CancellationToken cancellationToken = default);

    Task<Result<SchoolSectionDto>> UpdateSectionAsync(
        Guid actorUserId,
        Guid sectionId,
        UpdateSchoolSectionCommand command,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<SubjectDto>> ListSubjectsAsync(
        CancellationToken cancellationToken = default);

    Task<Result<SubjectDto>> CreateSubjectAsync(
        Guid actorUserId,
        CreateSubjectCommand command,
        CancellationToken cancellationToken = default);

    Task<Result<SubjectDto>> UpdateSubjectAsync(
        Guid actorUserId,
        Guid subjectId,
        UpdateSubjectCommand command,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<TeacherAssignmentDto>> ListTeacherAssignmentsAsync(
        Guid? academicYearId = null,
        Guid? sectionId = null,
        CancellationToken cancellationToken = default);

    Task<Result<TeacherAssignmentPageDto>> ListTeacherAssignmentsPageAsync(
        Guid? academicYearId,
        string? search,
        int page,
        int pageSize,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<GradePlanDto>> ListGradePlansAsync(CancellationToken cancellationToken = default);

    Task<Result<GradePlanDto>> UpdateGradePlanAsync(
        Guid actorUserId,
        Guid gradeLevelId,
        UpdateGradePlanCommand command,
        CancellationToken cancellationToken = default);

    Task<Result<TeacherLoadBoardDto>> GetTeacherLoadBoardAsync(
        TeacherLoadQuery query,
        CancellationToken cancellationToken = default);

    /// <summary>Tablero de carga docente de las técnicas: cobertura del plan por técnica y grado.</summary>
    Task<Result<TechnicalLoadBoardDto>> GetTechnicalLoadBoardAsync(
        TeacherLoadQuery query,
        CancellationToken cancellationToken = default);

    /// <summary>Asigna el docente de un módulo técnico para todo el grupo; crea el grupo si es el primero.</summary>
    Task<Result<TeacherAssignmentDto>> AssignTechnicalTeacherAsync(
        Guid actorUserId,
        AssignTechnicalTeacherCommand command,
        CancellationToken cancellationToken = default);

    Task<Result<TeacherAssignmentGroupPageDto>> ListTeacherAssignmentGroupsAsync(
        Guid? academicYearId,
        string? search,
        int page,
        int pageSize,
        CancellationToken cancellationToken = default);

    Task<Result<TeacherAssignmentDto>> AssignTeacherAsync(
        Guid actorUserId,
        AssignTeacherCommand command,
        CancellationToken cancellationToken = default);
}

public sealed record AcademicPeriodDto(
    Guid Id,
    Guid AcademicYearId,
    string Code,
    string Name,
    DateOnly StartDate,
    DateOnly EndDate,
    int SequenceOrder,
    bool IsClosed);

public sealed record UpsertAcademicPeriodItem(
    string Code,
    string Name,
    DateOnly StartDate,
    DateOnly EndDate,
    int SequenceOrder,
    bool IsClosed = false);

public sealed record SectionTutorDto(Guid Id, Guid SectionId, Guid TutorMembershipId, string TutorDisplayName, string TutorEmail);
