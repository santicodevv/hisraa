using Hisraa.Modules.Modules.Academic.Contracts;
using Hisraa.Modules.Modules.Academic.Domain;
using Hisraa.Modules.Modules.Audit.Domain;
using Hisraa.Modules.Modules.Enrollments.Domain;
using Hisraa.Modules.Modules.TechnicalTracks.Domain;
using Hisraa.SharedKernel.Results;
using Hisraa.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;

namespace Hisraa.Modules.Modules.Academic.Application;

/// <summary>Carga docente de las técnicas: la clase es el grupo (técnica + grado + año), no la sección.</summary>
internal sealed partial class AcademicStructureService
{
    public async Task<Result<TechnicalLoadBoardDto>> GetTechnicalLoadBoardAsync(
        TeacherLoadQuery query,
        CancellationToken cancellationToken = default)
    {
        var status = string.IsNullOrWhiteSpace(query.Status) ? "all" : query.Status.Trim().ToLowerInvariant();
        if (query.Page < 1 || query.PageSize < 1 || query.PageSize > MaxTeacherLoadPageSize ||
            (query.Search?.Length ?? 0) > MaxTeacherGroupSearchLength || !TeacherLoadStatuses.Contains(status))
        {
            return Result.Failure<TechnicalLoadBoardDto>(Error.Validation(
                "TeacherLoad.InvalidQuery",
                "Revise los filtros y la paginación."));
        }

        var empty = new TechnicalLoadBoardDto(null, null, false, 0, query.Page, query.PageSize, 0, 0, 0, 0, []);
        if (tenantContextAccessor.Current.TenantId is not { } tenantId)
        {
            return Result.Success(empty);
        }

        var year = await FindLoadYearAsync(tenantId, query.AcademicYearId, cancellationToken);
        if (year is null)
        {
            return query.AcademicYearId is null
                ? Result.Success(empty)
                : Result.Failure<TechnicalLoadBoardDto>(Error.NotFound("AcademicYear.NotFound", "El año escolar no existe en este colegio."));
        }

        var grades = await dbContext.GradeLevels.AsNoTracking()
            .Where(g => g.TenantId == tenantId)
            .OrderBy(g => g.Stage).ThenBy(g => g.OfficialGradeNumber).ThenBy(g => g.Code)
            .Select(g => new
            {
                g.Id,
                g.DisplayName,
                OffersTracks = g.Modality == SecondaryModality.TechnicalProfessional &&
                    dbContext.SchoolSections.Any(s => s.TenantId == g.TenantId && s.GradeLevelId == g.Id && s.AcademicYearId == year.Id)
            })
            .ToListAsync(cancellationToken);
        var tracks = await dbContext.TechnicalTracks.AsNoTracking()
            .Where(t => t.TenantId == tenantId)
            .OrderBy(t => t.Name).ThenBy(t => t.Id)
            .Select(t => new { t.Id, t.Code, t.Name, t.IsActive })
            .ToListAsync(cancellationToken);
        var subjects = (await dbContext.Subjects.AsNoTracking()
                .Where(s => s.TenantId == tenantId)
                .Select(s => new { s.Id, s.Code, s.Name, s.IsTechnical })
                .ToListAsync(cancellationToken))
            .ToDictionary(s => s.Id);
        var plans = (await dbContext.TechnicalTrackSubjects.AsNoTracking()
                .Where(p => p.TenantId == tenantId)
                .Select(p => new { p.TechnicalTrackId, p.GradeLevelId, p.SubjectId })
                .ToListAsync(cancellationToken))
            .ToLookup(p => (p.TechnicalTrackId, p.GradeLevelId), p => p.SubjectId);
        var assignments = (await (
                from a in dbContext.TeacherAssignments.AsNoTracking()
                join g in dbContext.TechnicalGroups.AsNoTracking()
                    on new { a.TenantId, Id = a.TechnicalGroupId } equals new { g.TenantId, Id = (Guid?)g.Id }
                join m in dbContext.TenantMemberships.AsNoTracking()
                    on new { a.TenantId, Id = a.TeacherMembershipId } equals new { m.TenantId, m.Id }
                join u in dbContext.Users.AsNoTracking() on m.UserId equals u.Id
                where a.TenantId == tenantId && g.AcademicYearId == year.Id
                select new { a.Id, g.TechnicalTrackId, g.GradeLevelId, a.SubjectId, a.TeacherMembershipId, u.DisplayName })
                .ToListAsync(cancellationToken))
            .ToLookup(a => (a.TechnicalTrackId, a.GradeLevelId));
        var students = await (
                from e in dbContext.StudentEnrollments.AsNoTracking()
                join s in dbContext.SchoolSections.AsNoTracking()
                    on new { e.TenantId, Id = e.SectionId } equals new { s.TenantId, s.Id }
                where e.TenantId == tenantId && e.AcademicYearId == year.Id &&
                      e.TechnicalTrackId != null && e.Status == EnrollmentStatus.Active
                group e by new { TrackId = e.TechnicalTrackId!.Value, s.GradeLevelId } into g
                select new { g.Key.TrackId, g.Key.GradeLevelId, Count = g.Count() })
            .ToDictionaryAsync(x => (x.TrackId, x.GradeLevelId), x => x.Count, cancellationToken);

        var rows = new List<TechnicalLoadGroupDto>();
        foreach (var grade in grades)
        {
            foreach (var track in tracks)
            {
                var key = (track.Id, grade.Id);
                var planned = plans[key].Where(subjects.ContainsKey).ToHashSet();
                var assigned = assignments[key].Where(a => subjects.ContainsKey(a.SubjectId)).ToDictionary(a => a.SubjectId);
                var studentsCount = students.GetValueOrDefault(key);
                var offered = grade.OffersTracks && track.IsActive && planned.Count > 0;
                // Con estudiantes o docentes, el grupo se muestra aunque la técnica se desactive o pierda su plan.
                if (!offered && assigned.Count == 0 && studentsCount == 0)
                {
                    continue;
                }

                var slots = planned.Union(assigned.Keys)
                    .Select(subjectId =>
                    {
                        var subject = subjects[subjectId];
                        var assignment = assigned.GetValueOrDefault(subjectId);
                        return new TeacherLoadSlotDto(
                            subject.Id,
                            subject.Code,
                            subject.Name,
                            subject.IsTechnical,
                            planned.Contains(subjectId),
                            assignment?.Id,
                            assignment?.TeacherMembershipId,
                            assignment?.DisplayName);
                    })
                    .OrderByDescending(slot => slot.InPlan)
                    .ThenBy(slot => slot.SubjectName, StringComparer.CurrentCulture)
                    .ToList();
                rows.Add(new TechnicalLoadGroupDto(
                    track.Id,
                    track.Code,
                    track.Name,
                    track.IsActive,
                    grade.Id,
                    grade.DisplayName,
                    studentsCount,
                    planned.Count,
                    slots.Count(slot => slot.InPlan && slot.AssignmentId is not null),
                    slots));
            }
        }

        static bool IsComplete(TechnicalLoadGroupDto row) => row.PlannedCount > 0 && row.CoveredCount == row.PlannedCount;

        var filtered = rows.Where(row => status switch
        {
            "incomplete" => !IsComplete(row),
            "complete" => IsComplete(row),
            _ => true
        });
        foreach (var term in SplitSearchTerms(query.Search))
        {
            filtered = filtered.Where(row =>
                row.TechnicalTrackName.Contains(term, StringComparison.CurrentCultureIgnoreCase) ||
                row.TechnicalTrackCode.Contains(term, StringComparison.CurrentCultureIgnoreCase) ||
                row.GradeLevelName.Contains(term, StringComparison.CurrentCultureIgnoreCase) ||
                row.Slots.Any(slot =>
                    slot.SubjectName.Contains(term, StringComparison.CurrentCultureIgnoreCase) ||
                    (slot.TeacherDisplayName?.Contains(term, StringComparison.CurrentCultureIgnoreCase) ?? false)));
        }

        var matching = filtered.ToList();
        return Result.Success(new TechnicalLoadBoardDto(
            year.Id,
            year.Code,
            year.IsClosed,
            matching.Count,
            query.Page,
            query.PageSize,
            rows.Count,
            rows.Count(IsComplete),
            rows.Sum(row => row.PlannedCount - row.CoveredCount),
            rows.Count(row => row.PlannedCount == 0),
            matching.Skip((query.Page - 1) * query.PageSize).Take(query.PageSize).ToList()));
    }

    public async Task<Result<TeacherAssignmentDto>> AssignTechnicalTeacherAsync(
        Guid actorUserId,
        AssignTechnicalTeacherCommand command,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.ExecutionMode != DatabaseExecutionMode.Tenant || scope.TenantId is not { } tenantId || scope.UserId != actorUserId)
        {
            return Failure(Error.Forbidden("Tenant.Required", "Se requiere un colegio y un actor activos."));
        }

        await using var tx = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantId, cancellationToken);

        var year = await dbContext.AcademicYears.AsNoTracking()
            .Where(y => y.TenantId == tenantId && y.Id == command.AcademicYearId)
            .Select(y => new { y.Id, y.Code, y.IsClosed })
            .SingleOrDefaultAsync(cancellationToken);
        if (year is null)
        {
            return Failure(Error.NotFound("AcademicYear.NotFound", "El año escolar no existe en este colegio."));
        }

        if (year.IsClosed)
        {
            return Failure(Error.Conflict("AcademicYear.Closed", "No se pueden asignar docentes en un año escolar cerrado."));
        }

        var grade = await dbContext.GradeLevels.AsNoTracking()
            .Where(g => g.TenantId == tenantId && g.Id == command.GradeLevelId)
            .Select(g => new { g.Id, g.Code, g.DisplayName, g.Modality })
            .SingleOrDefaultAsync(cancellationToken);
        if (grade is null)
        {
            return Failure(Error.NotFound("GradeLevel.NotFound", "El grado no existe en este colegio."));
        }

        if (grade.Modality != SecondaryModality.TechnicalProfessional)
        {
            return Failure(Error.Validation(
                "TechnicalLoad.GradeNotTechnical",
                $"{grade.DisplayName} no es de modalidad Técnico-Profesional."));
        }

        var track = await dbContext.TechnicalTracks.AsNoTracking()
            .Where(t => t.TenantId == tenantId && t.Id == command.TechnicalTrackId)
            .Select(t => new { t.Id, t.Code, t.Name, t.IsActive })
            .SingleOrDefaultAsync(cancellationToken);
        if (track is null)
        {
            return Failure(Error.NotFound("TechnicalTrack.NotFound", "La técnica no existe en este colegio."));
        }

        if (!track.IsActive)
        {
            return Failure(Error.Conflict("TechnicalLoad.TrackInactive", $"La técnica '{track.Name}' está inactiva."));
        }

        var subject = await (
                from p in dbContext.TechnicalTrackSubjects.AsNoTracking()
                join s in dbContext.Subjects.AsNoTracking()
                    on new { p.TenantId, Id = p.SubjectId } equals new { s.TenantId, s.Id }
                where p.TenantId == tenantId && p.TechnicalTrackId == track.Id &&
                      p.GradeLevelId == grade.Id && p.SubjectId == command.SubjectId
                select new { s.Id, s.Code, s.Name })
            .SingleOrDefaultAsync(cancellationToken);
        if (subject is null)
        {
            return Failure(Error.Validation(
                "TechnicalLoad.SubjectNotInPlan",
                $"El módulo elegido no está en el plan de {track.Name} para {grade.DisplayName}."));
        }

        var teacher = await FindAssignableTeacherAsync(tenantId, command.TeacherMembershipId, cancellationToken);
        if (teacher.IsFailure)
        {
            return Failure(teacher.Error);
        }

        var groupId = await dbContext.TechnicalGroups.AsNoTracking()
            .Where(g => g.TenantId == tenantId && g.AcademicYearId == year.Id && g.GradeLevelId == grade.Id && g.TechnicalTrackId == track.Id)
            .Select(g => (Guid?)g.Id)
            .SingleOrDefaultAsync(cancellationToken);
        if (groupId is not null && await dbContext.TeacherAssignments.AsNoTracking()
                .AnyAsync(a => a.TenantId == tenantId && a.TechnicalGroupId == groupId && a.SubjectId == subject.Id, cancellationToken))
        {
            return Failure(Error.Conflict(
                "TeacherAssignment.Duplicate",
                $"'{subject.Name}' ya tiene un docente asignado en {track.Name} de {grade.DisplayName}."));
        }

        if (groupId is null)
        {
            var group = TechnicalGroup.Create(tenantId, year.Id, grade.Id, track.Id);
            if (group.IsFailure)
            {
                return Failure(group.Error);
            }

            dbContext.TechnicalGroups.Add(group.Value);
            groupId = group.Value.Id;
        }

        var created = TeacherAssignment.CreateForTechnicalGroup(tenantId, year.Id, groupId.Value, subject.Id, teacher.Value.MembershipId);
        if (created.IsFailure)
        {
            return Failure(created.Error);
        }

        var assignment = created.Value;
        dbContext.TeacherAssignments.Add(assignment);
        dbContext.AuditLogs.Add(AuditLogEntry.Create(tenantId, actorUserId, scope.AccessType.ToString(), scope.SupportAccessGrantId,
            "technical.teacher_assigned", nameof(TeacherAssignment), assignment.Id.ToString(),
            $"Docente {teacher.Value.Email} asignado a {subject.Code} en la técnica {track.Code} de {grade.Code}."));
        await dbContext.SaveChangesAsync(cancellationToken);
        await tx.CommitAsync(cancellationToken);

        return Result.Success(new TeacherAssignmentDto(
            assignment.Id,
            year.Id,
            year.Code,
            SectionId: null,
            SectionCode: null,
            grade.DisplayName,
            subject.Id,
            subject.Code,
            subject.Name,
            teacher.Value.MembershipId,
            teacher.Value.DisplayName,
            teacher.Value.Email,
            assignment.CreatedAtUtc,
            groupId,
            track.Name));

        static Result<TeacherAssignmentDto> Failure(Error error) => Result.Failure<TeacherAssignmentDto>(error);
    }
}
