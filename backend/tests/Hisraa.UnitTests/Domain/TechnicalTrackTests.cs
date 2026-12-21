using Hisraa.Modules.Modules.Entitlements.Contracts;
using Hisraa.Modules.Modules.TechnicalTracks.Domain;

namespace Hisraa.UnitTests.Domain;

public sealed class TechnicalTrackTests
{
    private static readonly Guid Tenant = Guid.NewGuid();

    [Fact]
    public void Create_NormalizesCode_AndAllowsNoCapacityLimit()
    {
        var track = TechnicalTrack.Create(Tenant, " inf ", " Informática ", null);

        Assert.True(track.IsSuccess);
        Assert.Equal(("INF", "Informática", (int?)null, true), (track.Value.Code, track.Value.Name, track.Value.Capacity, track.Value.IsActive));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    [InlineData(1001)]
    public void Create_RejectsCapacityOutOfRange(int capacity)
    {
        var track = TechnicalTrack.Create(Tenant, "INF", "Informática", capacity);

        Assert.True(track.IsFailure);
        Assert.Equal("TechnicalTrack.InvalidCapacity", track.Error.Code);
    }

    [Theory]
    [InlineData("", "Informática")]
    [InlineData("INF", " ")]
    [InlineData("CODIGO-DEMASIADO-LARGO", "Informática")]
    public void Create_RejectsMissingOrLongCodeAndName(string code, string name)
    {
        Assert.Equal("TechnicalTrack.InvalidData", TechnicalTrack.Create(Tenant, code, name, 45).Error.Code);
    }

    [Fact]
    public void Update_ChangesDataAndActiveFlag_ButKeepsItWhenInvalid()
    {
        var track = TechnicalTrack.Create(Tenant, "CON", "Contabilidad", 25).Value;

        Assert.True(track.Update("cont", "Contabilidad y Finanzas", null, false).IsSuccess);
        Assert.Equal(("CONT", (int?)null, false), (track.Code, track.Capacity, track.IsActive));
        Assert.True(track.Update("CONT", "Contabilidad", 0, true).IsFailure);
        Assert.Equal(("Contabilidad y Finanzas", false), (track.Name, track.IsActive));
    }

    [Fact]
    public void PlanEntry_RequiresAllIds()
    {
        Assert.True(TechnicalTrackSubject.Create(Tenant, Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid()).IsSuccess);
        Assert.True(TechnicalTrackSubject.Create(Tenant, Guid.NewGuid(), Guid.Empty, Guid.NewGuid()).IsFailure);
    }

    [Fact]
    public void Module_DependsOnAcademicAndEnrollments_AndIsHiddenWithoutThem()
    {
        var module = ProductModuleCatalog.All.Single(m => m.Code == "technical");
        Assert.Equal(new[] { "academic", "enrollments" }, module.Dependencies);
        Assert.True(module.Available);
        Assert.False(ProductModuleCatalog.IsValidSelection(["technical", "academic"]));

        var withoutEnrollments = ProductModuleCatalog.Resolve(["students", "academic", "technical"], "Active");
        Assert.Equal(ModuleStates.Disabled, withoutEnrollments.Single(m => m.Code == "technical").State);
        var contracted = ProductModuleCatalog.Resolve(["students", "academic", "enrollments", "technical"], "Active");
        Assert.Equal(ModuleStates.Enabled, contracted.Single(m => m.Code == "technical").State);
    }
}
