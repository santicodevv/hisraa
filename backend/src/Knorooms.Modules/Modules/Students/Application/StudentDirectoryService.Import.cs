using System.Globalization;
using Knorooms.Modules.Modules.Audit.Domain;
using Knorooms.Modules.Modules.Enrollments.Domain;
using Knorooms.Modules.Modules.Students.Contracts;
using Knorooms.Modules.Modules.Students.Domain;
using Knorooms.SharedKernel.Results;
using Microsoft.EntityFrameworkCore;

namespace Knorooms.Modules.Modules.Students.Application;

internal sealed partial class StudentDirectoryService
{
    public async Task<Result<BulkStudentImportResultDto>> ImportStudentsAsync(
        Guid actorUserId,
        BulkStudentImportCommand command,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is null || scope.TenantId == Guid.Empty)
        {
            return Result.Failure<BulkStudentImportResultDto>(
                Error.Forbidden("Tenant.ContextRequired", "Esta operación requiere un contexto institucional activo."));
        }

        if (command.Rows is null || command.Rows.Count == 0)
        {
            return Result.Failure<BulkStudentImportResultDto>(
                Error.Validation("Students.EmptyImport", "El archivo CSV no contiene filas para importar."));
        }

        if (command.Rows.Count > 500)
        {
            return Result.Failure<BulkStudentImportResultDto>(
                Error.Validation("Students.ImportLimitExceeded", "El máximo permitido por lote es de 500 estudiantes."));
        }

        var tenantId = scope.TenantId.Value;
        // La importación definitiva consulta códigos, año y cupos después del mismo
        // bloqueo que usan las matrículas individuales; la vista previa no escribe.
        await using var transaction = command.DryRun
            ? null
            : await dbContext.Database.BeginTransactionAsync(cancellationToken);
        if (transaction is not null)
        {
            await dbContext.LockCommercialTenantAsync(tenantId, cancellationToken);
        }

        var existingCodes = await dbContext.Students
            .AsNoTracking()
            .Where(s => s.TenantId == tenantId)
            .Select(s => s.StudentCode)
            .ToHashSetAsync(StringComparer.OrdinalIgnoreCase, cancellationToken);

        Guid? targetAcademicYearId = null;
        int availableSeats = int.MaxValue;

        if (command.SectionId.HasValue && command.SectionId.Value != Guid.Empty)
        {
            var sectionInfo = await (
                from sec in dbContext.SchoolSections.AsNoTracking()
                join yr in dbContext.AcademicYears.AsNoTracking()
                    on new { sec.TenantId, Id = sec.AcademicYearId } equals new { yr.TenantId, yr.Id }
                where sec.TenantId == tenantId && sec.Id == command.SectionId.Value
                select new { sec.Id, sec.AcademicYearId, sec.Capacity, yr.IsClosed })
                .SingleOrDefaultAsync(cancellationToken);

            if (sectionInfo is null)
            {
                return Result.Failure<BulkStudentImportResultDto>(
                    Error.NotFound("Section.NotFound", "La sección seleccionada para matricular el lote no existe."));
            }

            if (sectionInfo.IsClosed)
            {
                return Result.Failure<BulkStudentImportResultDto>(
                    Error.Conflict("AcademicYear.Closed", "No se pueden matricular estudiantes en un año escolar cerrado."));
            }

            var activeCount = await dbContext.StudentEnrollments
                .AsNoTracking()
                .CountAsync(e => e.TenantId == tenantId && e.SectionId == sectionInfo.Id && e.Status == EnrollmentStatus.Active, cancellationToken);

            targetAcademicYearId = sectionInfo.AcademicYearId;
            availableSeats = Math.Max(0, sectionInfo.Capacity - activeCount);
        }

        var seenInBatch = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var rowResults = new List<BulkStudentImportRowResult>(command.Rows.Count);
        var validRecords = new List<StudentRecord>();
        var today = DateOnly.FromDateTime(DateTime.UtcNow);

        foreach (var row in command.Rows)
        {
            var code = row.StudentCode?.Trim().ToUpperInvariant() ?? string.Empty;
            var fullName = $"{row.FirstName?.Trim()} {row.LastName?.Trim()}".Trim();

            if (string.IsNullOrWhiteSpace(code) || code.Length > 32)
            {
                rowResults.Add(new(row.RowNumber, code, fullName, "Error", "Código obligatorio (máx. 32 caracteres)."));
                continue;
            }

            if (existingCodes.Contains(code))
            {
                rowResults.Add(new(row.RowNumber, code, fullName, "Error", $"El código '{code}' ya existe en el colegio."));
                continue;
            }

            if (!seenInBatch.Add(code))
            {
                rowResults.Add(new(row.RowNumber, code, fullName, "Error", $"El código '{code}' está duplicado en el archivo CSV."));
                continue;
            }

            if (!DateOnly.TryParseExact(row.BirthDate?.Trim(), ["yyyy-MM-dd", "dd/MM/yyyy"], CultureInfo.InvariantCulture, DateTimeStyles.None, out var birthDate) ||
                birthDate.Year < 1995 || birthDate > today)
            {
                rowResults.Add(new(row.RowNumber, code, fullName, "Error", "Fecha de nacimiento inválida (use YYYY-MM-DD o DD/MM/YYYY)."));
                continue;
            }

            var sex = ParseSex(row.Sex);
            var created = StudentRecord.Create(
                tenantId,
                code,
                row.FirstName ?? string.Empty,
                row.LastName ?? string.Empty,
                birthDate,
                row.SigerdExternalId,
                sex,
                row.Nationality,
                birthPlace: null,
                nationalIdNumber: null,
                birthCertificateReference: null,
                row.Province,
                row.Municipality,
                row.Sector,
                row.StreetAddress);

            if (created.IsFailure)
            {
                rowResults.Add(new(row.RowNumber, code, fullName, "Error", created.Error.Description));
                continue;
            }

            if (command.SectionId.HasValue && validRecords.Count >= availableSeats)
            {
                rowResults.Add(new(row.RowNumber, code, fullName, "Error", $"Sin cupo disponible en la sección (disponibles: {availableSeats})."));
                continue;
            }

            validRecords.Add(created.Value);
            rowResults.Add(new(row.RowNumber, code, $"{created.Value.FirstName} {created.Value.LastName}", command.DryRun ? "Valid" : "Imported", null));
        }

        var validCount = validRecords.Count;
        var errorCount = rowResults.Count(r => r.Status == "Error");
        var importedCount = 0;
        var enrolledCount = 0;

        if (!command.DryRun && validRecords.Count > 0)
        {
            dbContext.Students.AddRange(validRecords);
            importedCount = validRecords.Count;

            if (command.SectionId.HasValue && targetAcademicYearId.HasValue)
            {
                foreach (var student in validRecords)
                {
                    var enrollment = StudentEnrollment.Create(
                        tenantId,
                        student.Id,
                        targetAcademicYearId.Value,
                        command.SectionId.Value);

                    if (enrollment.IsSuccess)
                    {
                        dbContext.StudentEnrollments.Add(enrollment.Value);
                        enrolledCount++;
                    }
                }
            }

            dbContext.AuditLogs.Add(AuditLogEntry.Create(
                tenantId: tenantId,
                actorUserId: actorUserId,
                actorAccessType: scope.AccessType.ToString(),
                supportAccessGrantId: scope.SupportAccessGrantId,
                action: "students.bulk_imported",
                resourceType: nameof(StudentRecord),
                resourceId: tenantId.ToString(),
                summary: $"Importación masiva CSV completada: {importedCount} expedientes creados, {enrolledCount} matriculados, {errorCount} filas con error."));

            await dbContext.SaveChangesAsync(cancellationToken);
            await transaction!.CommitAsync(cancellationToken);
        }

        return Result.Success(new BulkStudentImportResultDto(
            command.DryRun,
            command.Rows.Count,
            validCount,
            errorCount,
            importedCount,
            enrolledCount,
            rowResults));
    }

    private static BiologicalSex ParseSex(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return BiologicalSex.Unspecified;
        var v = raw.Trim().ToLowerInvariant();
        return v switch
        {
            "f" or "female" or "femenino" => BiologicalSex.Female,
            "m" or "male" or "masculino" => BiologicalSex.Male,
            _ => BiologicalSex.Unspecified
        };
    }
}
