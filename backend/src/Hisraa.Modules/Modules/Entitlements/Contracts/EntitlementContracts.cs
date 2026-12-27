using Hisraa.SharedKernel.Results;
namespace Hisraa.Modules.Modules.Entitlements.Contracts;

public sealed record ProductModuleDto(string Code, string Name, string[] Dependencies, bool Available);
/// <summary>
/// Acceso efectivo a un módulo. <see cref="State"/> es la fuente de verdad para el portal:
/// <c>Enabled</c> (contratado y vigente), <c>ReadOnly</c> (contratado, pero la suscripción no está vigente:
/// solo consulta histórica) o <c>Disabled</c> (no contratado, sin sus dependencias o no disponible: no se muestra).
/// </summary>
public sealed record ModuleAccessDto(string Code, string Name, bool CanRead, bool CanWrite, string? Reason, string State);
public static class ModuleStates
{
    public const string Enabled = "Enabled";
    public const string ReadOnly = "ReadOnly";
    public const string Disabled = "Disabled";
}
public sealed record EffectiveAccessDto(string Status, DateTimeOffset? EndsAtUtc, int? MaxActiveStudents, int? MaxSections, IReadOnlyList<ModuleAccessDto> Modules);
public interface IEntitlementService
{
    Task<EffectiveAccessDto> GetCurrentAsync(CancellationToken cancellationToken = default);
    Task<Result> EnsureCanWriteAsync(string moduleCode, CancellationToken cancellationToken = default);
}
public static class ProductModuleCatalog
{
    public static readonly IReadOnlyList<ProductModuleDto> All = [
        new("students", "Estudiantes y responsables", [], true),
        new("academic", "Organización académica", [], true),
        new("enrollments", "Matrículas", ["students", "academic"], true),
        new("attendance", "Asistencia", ["enrollments"], true),
        new("grading", "Evaluación", ["enrollments"], true),
        new("reportcards", "Boletines", ["grading"], true),
        new("technical", "Técnicas (politécnico)", ["academic", "enrollments"], true),
        new("moodle", "Integración Moodle", ["enrollments", "grading"], false)
    ];
    public static bool IsValidSelection(IEnumerable<string> modules)
    {
        var set = modules.ToHashSet(StringComparer.Ordinal);
        return set.All(code => All.Any(m => m.Code == code && m.Dependencies.All(set.Contains)));
    }
    public static IReadOnlyList<ModuleAccessDto> Resolve(IEnumerable<string> enabled, string status)
    {
        var set = enabled.ToHashSet(StringComparer.Ordinal);
        // Contratado: seleccionado, disponible en el producto y con todas sus dependencias contratadas.
        bool Contracted(string code) => set.Contains(code)
            && All.First(m => m.Code == code).Available
            && All.First(m => m.Code == code).Dependencies.All(Contracted);
        return All.Select(m =>
        {
            var state = !Contracted(m.Code) ? ModuleStates.Disabled : status == "Active" ? ModuleStates.Enabled : ModuleStates.ReadOnly;
            var reason = !m.Available ? "Disponible en una próxima etapa."
                : !set.Contains(m.Code) ? "Módulo no habilitado para este colegio."
                : state == ModuleStates.Disabled ? "Falta habilitar un módulo requerido."
                : state == ModuleStates.ReadOnly ? "Suscripción sin vigencia activa. Consulta histórica disponible."
                : null;
            return new ModuleAccessDto(m.Code, m.Name, state != ModuleStates.Disabled, state == ModuleStates.Enabled, reason, state);
        }).ToArray();
    }
}
public sealed class CommercialAccessException(string code, string message) : Exception(message)
{
    public string Code { get; } = code;
}
