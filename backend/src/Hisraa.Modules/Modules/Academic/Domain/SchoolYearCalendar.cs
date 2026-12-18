namespace Hisraa.Modules.Modules.Academic.Domain;

/// <summary>Datos mínimos de un año escolar para ubicar el año actual y el siguiente.</summary>
public sealed record SchoolYearSpan(Guid Id, DateOnly StartDate, DateOnly EndDate, bool IsClosed);

/// <summary>
/// Reglas del año de trabajo: el colegio trabaja con un año actual y su año siguiente (el que empieza después).
/// </summary>
public static class SchoolYearCalendar
{
    public static DateOnly TodayInDominicanRepublic() =>
        DateOnly.FromDateTime(DateTimeOffset.UtcNow.ToOffset(TimeSpan.FromHours(-4)).DateTime);

    /// <summary>
    /// Año actual: el abierto que contiene la fecha; si no hay, el abierto que ya empezó más reciente;
    /// si ninguno empezó, el abierto que empieza antes; sin años abiertos, el más reciente.
    /// </summary>
    public static Guid? Current(IReadOnlyCollection<SchoolYearSpan> years, DateOnly today)
    {
        var open = years.Where(y => !y.IsClosed).ToList();
        var chosen =
            open.Where(y => y.StartDate <= today && today <= y.EndDate).MaxBy(y => y.StartDate)
            ?? open.Where(y => y.StartDate <= today).MaxBy(y => y.StartDate)
            ?? open.MinBy(y => y.StartDate)
            ?? years.MaxBy(y => y.StartDate);
        return chosen?.Id;
    }

    /// <summary>Año siguiente: el primero que empieza después del año dado.</summary>
    public static Guid? Next(IReadOnlyCollection<SchoolYearSpan> years, Guid yearId)
    {
        var year = years.FirstOrDefault(y => y.Id == yearId);
        return year is null
            ? null
            : years.Where(y => y.StartDate > year.StartDate).MinBy(y => y.StartDate)?.Id;
    }
}
