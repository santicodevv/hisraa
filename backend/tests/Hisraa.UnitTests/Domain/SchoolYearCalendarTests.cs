using Hisraa.Modules.Modules.Academic.Domain;

namespace Hisraa.UnitTests.Domain;

public sealed class SchoolYearCalendarTests
{
    private static readonly Guid Year2026 = Guid.CreateVersion7();
    private static readonly Guid Year2027 = Guid.CreateVersion7();
    private static readonly Guid Year2025 = Guid.CreateVersion7();

    private static SchoolYearSpan Span(Guid id, int startYear, bool closed) =>
        new(id, new DateOnly(startYear, 8, 15), new DateOnly(startYear + 1, 6, 30), closed);

    [Fact]
    public void Current_IsTheOpenYearContainingToday_AndNextIsTheFollowingOne()
    {
        var years = new[] { Span(Year2025, 2025, true), Span(Year2026, 2026, false), Span(Year2027, 2027, true) };
        var today = new DateOnly(2026, 12, 18);

        Assert.Equal(Year2026, SchoolYearCalendar.Current(years, today));
        Assert.Equal(Year2027, SchoolYearCalendar.Next(years, Year2026));
        Assert.Null(SchoolYearCalendar.Next(years, Year2027));
    }

    [Fact]
    public void Current_StaysOnTheYearBeingFinished_DuringTheSummerGap()
    {
        var years = new[] { Span(Year2026, 2026, false), Span(Year2027, 2027, false) };

        Assert.Equal(Year2026, SchoolYearCalendar.Current(years, new DateOnly(2027, 7, 20)));
        Assert.Equal(Year2027, SchoolYearCalendar.Current(years, new DateOnly(2027, 9, 1)));
    }

    [Fact]
    public void Current_FallsBackToTheEarliestOpenYear_OrTheNewestWhenAllAreClosed()
    {
        var future = new[] { Span(Year2026, 2026, false), Span(Year2027, 2027, false) };
        Assert.Equal(Year2026, SchoolYearCalendar.Current(future, new DateOnly(2026, 1, 10)));

        var closed = new[] { Span(Year2025, 2025, true), Span(Year2026, 2026, true) };
        Assert.Equal(Year2026, SchoolYearCalendar.Current(closed, new DateOnly(2026, 12, 18)));

        Assert.Null(SchoolYearCalendar.Current([], new DateOnly(2026, 12, 18)));
    }
}
