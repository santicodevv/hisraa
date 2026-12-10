using System.Text.Json;
using Knorooms.Modules.Modules.ReportCards.Application;
using Knorooms.Modules.Modules.ReportCards.Contracts;

namespace Knorooms.UnitTests.Domain;

public sealed class ReportCardPdfSnapshotReaderTests
{
    [Fact]
    public void AnnualSnapshot_MapsCatalogById_AndKeepsArchivedStudentAndExactScores()
    {
        var math = Guid.NewGuid();
        var language = Guid.NewGuid();
        var payload = JsonSerializer.Serialize(new
        {
            Kind = "AnnualFinal",
            Student = new FinalStudentDto(Guid.NewGuid(), "EST-ARCHIVED", "Ana Pérez",
                [Score(language, 81.12m), Score(math, 72m)]),
            Subjects = new[] { new FinalSubjectDto(math, "MAT", "Matemáticas"), new FinalSubjectDto(language, "LEN", "Lengua") },
            AcademicYearName = "2026-2027",
            SectionLabel = "Primaria A"
        });
        var result = ReportCardPdfSnapshotReader.Read(payload, 75);
        Assert.True(result.IsSuccess);
        var content = result.Value;
        Assert.Equal("EST-ARCHIVED", content.StudentCode);
        Assert.Equal("Ana Pérez", content.StudentFullName);
        Assert.Equal("2026-2027", content.AcademicYearName);
        Assert.Equal("Primaria A", content.SectionLabel);
        Assert.Equal(76.56m, content.OverallAverage);
        Assert.Equal("Matemáticas", content.Rows[0].SubjectName);
        Assert.Equal("72.00", content.Rows[0].P1);
        Assert.Equal("72.00", content.Rows[0].FinalOrPeriodScore);
        Assert.Equal("Pendiente", content.Rows[0].Status);
        Assert.Equal("Lengua", content.Rows[1].SubjectName);
        Assert.Equal("Aprobada", content.Rows[1].Status);
    }

    [Theory]
    [InlineData("{\"Subjects\":[{\"SubjectName\":\"Historia\",\"NumericScore\":0}]}")]
    [InlineData("{\"subjects\":[{\"subjectName\":\"Historia\",\"numericScore\":0}]}")]
    public void LegacySnapshot_ReadsBothKnownPropertyCasings_AndRetainsZero(string json)
    {
        var result = ReportCardPdfSnapshotReader.Read(json, 75);
        Assert.True(result.IsSuccess);
        var row = Assert.Single(result.Value.Rows);
        Assert.Equal("Historia", row.SubjectName);
        Assert.Equal("0.00", row.FinalOrPeriodScore);
        Assert.Equal("Pendiente", row.Status);
        Assert.Equal(0m, result.Value.OverallAverage);
    }

    [Theory]
    [InlineData("{}")]
    [InlineData("null")]
    [InlineData("[]")]
    [InlineData("not-json")]
    [InlineData("{\"Subjects\":[]}")]
    [InlineData("{\"Subjects\":[null]}")]
    [InlineData("{\"Subjects\":[{\"SubjectName\":\"Historia\"}]}")]
    [InlineData("{\"Subjects\":[{\"SubjectName\":\"Historia\",\"NumericScore\":101}]}")]
    [InlineData("{\"Kind\":\"UnknownVersion\",\"Subjects\":[{\"SubjectName\":\"Historia\",\"NumericScore\":80}]}")]
    public void UnknownOrIncompleteSnapshot_ReturnsConflictInsteadOfAnEmptyPdf(string json)
    {
        var result = ReportCardPdfSnapshotReader.Read(json, 75);
        Assert.True(result.IsFailure);
        Assert.Equal("ReportCard.UnsupportedSnapshotFormat", result.Error.Code);
    }

    [Fact]
    public void AnnualSnapshot_RejectsMissingPeriodsAndMismatchedSubjectIds()
    {
        var id = Guid.NewGuid();
        var incomplete = Score(id, 80) with { PeriodScores = new Dictionary<string, decimal> { ["P1"] = 80 } };
        foreach (var score in new[] { incomplete, Score(Guid.NewGuid(), 80) })
        {
            var json = JsonSerializer.Serialize(new
            {
                Kind = "AnnualFinal",
                Student = new FinalStudentDto(Guid.NewGuid(), "EST", "Ana", [score]),
                Subjects = new[] { new FinalSubjectDto(id, "MAT", "Matemáticas") }
            });
            Assert.True(ReportCardPdfSnapshotReader.Read(json, 75).IsFailure);
        }
    }

    [Fact]
    public void AnnualSnapshot_RejectsNullMembersAndMissingFinalInsteadOfInventingZero()
    {
        var id = Guid.NewGuid();
        var valid = JsonSerializer.Serialize(new
        {
            Kind = "AnnualFinal",
            Student = new FinalStudentDto(Guid.NewGuid(), "EST", "Ana", [Score(id, 80)]),
            Subjects = new[] { new FinalSubjectDto(id, "MAT", "Matemáticas") }
        });
        using var doc = JsonDocument.Parse(valid);
        var root = doc.RootElement;
        var catalog = root.GetProperty("Subjects").GetRawText();
        foreach (var json in new[]
        {
            valid.Replace(catalog, "[null]", StringComparison.Ordinal),
            valid.Replace(root.GetProperty("Student").GetProperty("Subjects").GetRawText(), "[null]", StringComparison.Ordinal),
            valid.Replace("\"FinalScore\":80,", "", StringComparison.Ordinal),
            valid.Replace("\"FinalScore\":80,", "\"FinalScore\":0,", StringComparison.Ordinal)
        })
            Assert.True(ReportCardPdfSnapshotReader.Read(json, 75).IsFailure);
    }

    [Theory]
    [InlineData("{\"MinPassingScore\":75}", 75)]
    [InlineData("{\"minPassingScore\":60}", 60)]
    [InlineData("{\"MinPassingScore\":1}", 1)]
    [InlineData("{\"MinPassingScore\":100}", 100)]
    public void Policy_ReadsThePersistedThreshold(string json, decimal expected) =>
        Assert.Equal(expected, ReportCardPdfSnapshotReader.ReadMinimumPassingScore(json));

    [Theory]
    [InlineData(null)]
    [InlineData("{}")]
    [InlineData("[]")]
    [InlineData("invalid")]
    [InlineData("{\"MinPassingScore\":0}")]
    [InlineData("{\"MinPassingScore\":101}")]
    public void Policy_RejectsInvalidValuesWithoutAssumingSeventy(string? json) =>
        Assert.Null(ReportCardPdfSnapshotReader.ReadMinimumPassingScore(json));

    private static FinalSubjectScoreDto Score(Guid id, decimal score) => new(id,
        new Dictionary<string, decimal> { ["P1"] = score, ["P2"] = score, ["P3"] = score, ["P4"] = score }, score, true);
}
