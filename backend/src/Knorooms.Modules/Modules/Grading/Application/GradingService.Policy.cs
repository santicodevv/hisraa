using System.Text.Json;
using Knorooms.Modules.Modules.Audit.Domain;
using Knorooms.Modules.Modules.Grading.Contracts;
using Knorooms.Modules.Modules.Grading.Domain;
using Knorooms.SharedKernel.Results;
using Knorooms.SharedKernel.Authorization;
using Knorooms.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;
namespace Knorooms.Modules.Modules.Grading.Application;

internal sealed partial class GradingService
{
    public async Task<Result<EvaluationPolicyVersionDto>> CreateEvaluationPolicyAsync(
        CreateEvaluationPolicyCommand command,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (!scope.HasResolvedTenant || scope.TenantId is null)
        {
            return Result.Failure<EvaluationPolicyVersionDto>(Error.Forbidden(
                "Tenant.Required",
                "La operación requiere un contexto institucional activo."));
        }

        if (scope.ExecutionMode != DatabaseExecutionMode.Tenant || scope.UserId is null)
            return Result.Failure<EvaluationPolicyVersionDto>(Error.Forbidden("Tenant.Required", "Se requiere un contexto institucional activo."));
        var access = await authorization.ResolveUserAccessInCurrentTenantAsync(scope.UserId.Value, false, cancellationToken);
        if (!access.EffectivePermissions.Contains(PermissionCatalog.InstitutionAcademicManage))
            return Result.Failure<EvaluationPolicyVersionDto>(Error.Forbidden("EvaluationPolicy.ManagementRequired", "Configurar políticas requiere gestión académica institucional."));

        if (command.FinalCalculation != GradingWorkflowRules.FinalCalculation ||
            command.EnabledPeriods is null || !command.EnabledPeriods.Order().SequenceEqual(DefaultPeriods.Order()))
            return Result.Failure<EvaluationPolicyVersionDto>(Error.Validation("EvaluationPolicy.InvalidAnnualCalculation", "Selecciona explícitamente el promedio de P1, P2, P3 y P4."));

        var tenantId = scope.TenantId.Value;
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantId, cancellationToken);

        if (command.MinPassingScore is < 1 or > 100)
        {
            return Result.Failure<EvaluationPolicyVersionDto>(Error.Validation(
                "EvaluationPolicy.InvalidMinPassingScore",
                "La calificación mínima aprobatoria debe estar entre 1 y 100 puntos."));
        }

        var academicYear = await dbContext.AcademicYears
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.Id == command.AcademicYearId, cancellationToken);

        if (academicYear is null)
        {
            return Result.Failure<EvaluationPolicyVersionDto>(Error.NotFound(
                "Academic.YearNotFound",
                "El año escolar especificado no existe en esta institución."));
        }

        var normalizedCode = command.PolicyCode.Trim().ToUpperInvariant();
        var duplicateExists = await dbContext.EvaluationPolicyVersions
            .AnyAsync(
                x => x.AcademicYearId == command.AcademicYearId &&
                     x.PolicyCode == normalizedCode &&
                     x.VersionNumber == command.VersionNumber,
                cancellationToken);

        if (duplicateExists)
        {
            return Result.Failure<EvaluationPolicyVersionDto>(Error.Conflict(
                "EvaluationPolicy.DuplicateVersion",
                $"Ya existe la versión v{command.VersionNumber} para la política '{normalizedCode}' en el año escolar '{academicYear.Name}'."));
        }

        var enabledPeriods = (command.EnabledPeriods ?? DefaultPeriods)
            .Where(p => !string.IsNullOrWhiteSpace(p))
            .Select(p => p.Trim().ToUpperInvariant())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToArray();

        if (enabledPeriods.Length == 0)
        {
            enabledPeriods = DefaultPeriods;
        }

        var rulesJson = JsonSerializer.Serialize(new
        {
            command.MinPassingScore,
            MaxScore = 100m,
            EnabledPeriods = enabledPeriods,
            Notes = string.IsNullOrWhiteSpace(command.Notes) ? null : command.Notes.Trim(),
            FinalCalculation = GradingWorkflowRules.FinalCalculation,
            Rounding = "TwoDecimalsAwayFromZero"
        });

        var policyResult = EvaluationPolicyVersion.Create(
            tenantId,
            command.AcademicYearId,
            normalizedCode,
            command.VersionNumber,
            command.Name,
            rulesJson,
            command.IsValidatedWithPilotSchool);

        if (policyResult.IsFailure)
        {
            return Result.Failure<EvaluationPolicyVersionDto>(policyResult.Error);
        }

        var policy = policyResult.Value;
        dbContext.EvaluationPolicyVersions.Add(policy);

        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId: tenantId,
            actorUserId: scope.UserId,
            actorAccessType: scope.AccessType.ToString(),
            supportAccessGrantId: scope.SupportAccessGrantId,
            action: "grading.policy_created",
            resourceType: nameof(EvaluationPolicyVersion),
            resourceId: policy.Id.ToString(),
            summary: $"Política de evaluación '{policy.PolicyCode}' v{policy.VersionNumber} ({policy.Name}) creada para el año escolar '{academicYear.Name}'."));

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return Result.Success(MapPolicyDto(policy, academicYear.Name));
    }

    internal static EvaluationPolicyVersionDto MapPolicyDto(EvaluationPolicyVersion policy, string yearName)
    {
        decimal min = 70m;
        IReadOnlyList<string> periods = DefaultPeriods;
        try
        {
            using var json = JsonDocument.Parse(policy.RulesSpecificationJson);
            if (json.RootElement.TryGetProperty("MinPassingScore", out var score)) min = score.GetDecimal();
            if (json.RootElement.TryGetProperty("EnabledPeriods", out var items))
                periods = items.EnumerateArray().Select(x => x.GetString()!).ToArray();
        }
        catch (JsonException) { }
        return new(policy.Id, policy.AcademicYearId, yearName, policy.PolicyCode, policy.VersionNumber,
            policy.Name, policy.RulesSpecificationJson, min, periods, policy.IsValidatedWithPilotSchool, policy.CreatedAtUtc);
    }
}
