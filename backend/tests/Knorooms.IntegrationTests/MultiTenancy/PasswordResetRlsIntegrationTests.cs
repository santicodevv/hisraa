using Knorooms.IntegrationTests.Infrastructure;
using Knorooms.Modules.Common.Persistence;
using Knorooms.Modules.Modules.Identity.Domain;
using Knorooms.Modules.Modules.Tenants.Domain;
using Knorooms.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;

namespace Knorooms.IntegrationTests.MultiTenancy;

[Collection(PostgresDatabaseCollection.Name)]
public sealed class PasswordResetRlsIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    [Fact]
    public async Task ResetTokens_RequireInternalPlatformScope_EvenWithoutEfFilters()
    {
        await using var provider = fixture.CreateAppRoleServiceProvider();
        Guid userId;
        Guid resetId;
        Guid tenantA;
        Guid tenantB;
        await using (var setup = provider.CreateAsyncScope())
        {
            var db = setup.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var accessor = setup.ServiceProvider.GetRequiredService<ITenantContextAccessor>();
            using var execution = accessor.BeginScope(Scope(DatabaseExecutionMode.Platform));
            var user = UserAccount.Create(Guid.NewGuid().ToString("N"), "urn:knorooms:test",
                $"reset-rls-{Guid.NewGuid():N}@knorooms.test", "Prueba de recuperación").Value;
            var schoolA = Institution.Create($"colegio-a-{Guid.NewGuid():N}", "Colegio A").Value;
            var schoolB = Institution.Create($"colegio-b-{Guid.NewGuid():N}", "Colegio B").Value;
            var reset = PasswordResetToken.Create(Guid.NewGuid(), user.Id, new string('A', 64), DateTimeOffset.UtcNow).Value;
            db.Users.Add(user);
            db.Institutions.AddRange(schoolA, schoolB);
            db.PasswordResetTokens.Add(reset);
            await db.SaveChangesAsync();
            userId = user.Id;
            resetId = reset.Id;
            tenantA = schoolA.Id;
            tenantB = schoolB.Id;
            Assert.False(db.Database.HasPendingModelChanges());
        }

        foreach (var executionContext in new[]
        {
            Scope(DatabaseExecutionMode.None),
            Scope(DatabaseExecutionMode.Tenant, tenantA),
            Scope(DatabaseExecutionMode.Tenant, tenantB),
            Scope(DatabaseExecutionMode.PlatformDirectory)
        })
        {
            await using var scope = provider.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var accessor = scope.ServiceProvider.GetRequiredService<ITenantContextAccessor>();
            using var execution = accessor.BeginScope(executionContext);
            Assert.Empty(await db.PasswordResetTokens.IgnoreQueryFilters().Where(x => x.Id == resetId).ToListAsync());
            Assert.Equal(0, await db.PasswordResetTokens.IgnoreQueryFilters().Where(x => x.Id == resetId)
                .ExecuteUpdateAsync(s => s.SetProperty(x => x.ConsumedAtUtc, DateTimeOffset.UtcNow)));
            Assert.Equal(0, await db.PasswordResetTokens.IgnoreQueryFilters().Where(x => x.Id == resetId).ExecuteDeleteAsync());
            db.PasswordResetTokens.Add(PasswordResetToken.Create(Guid.NewGuid(), userId,
                Guid.NewGuid().ToString("N") + Guid.NewGuid().ToString("N"), DateTimeOffset.UtcNow).Value);
            var exception = await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
            Assert.Equal(PostgresErrorCodes.InsufficientPrivilege, Assert.IsType<PostgresException>(exception.InnerException).SqlState);
        }

        await using var finalScope = provider.CreateAsyncScope();
        var finalDb = finalScope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var finalAccessor = finalScope.ServiceProvider.GetRequiredService<ITenantContextAccessor>();
        using var platformExecution = finalAccessor.BeginScope(Scope(DatabaseExecutionMode.Platform));
        Assert.True(await finalDb.PasswordResetTokens.AnyAsync(x => x.Id == resetId && x.ConsumedAtUtc == null));
        Assert.Equal(1, await finalDb.PasswordResetTokens.Where(x => x.Id == resetId).ExecuteDeleteAsync());

        await using var connection = new NpgsqlConnection(fixture.AppRoleConnectionString);
        await connection.OpenAsync();
        await using var command = connection.CreateCommand();
        command.CommandText = """
            SELECT c.relrowsecurity, c.relforcerowsecurity, r.rolsuper, r.rolbypassrls
            FROM pg_class c CROSS JOIN pg_roles r
            WHERE c.oid = 'public.password_reset_tokens'::regclass AND r.rolname = current_user;
            """;
        await using var reader = await command.ExecuteReaderAsync();
        Assert.True(await reader.ReadAsync());
        Assert.True(reader.GetBoolean(0));
        Assert.True(reader.GetBoolean(1));
        Assert.False(reader.GetBoolean(2));
        Assert.False(reader.GetBoolean(3));
    }

    private static ExecutionScopeContext Scope(DatabaseExecutionMode mode, Guid? tenantId = null) => new(
        tenantId.HasValue ? TenantHostKind.Institution : TenantHostKind.Platform,
        tenantId, null, null, false, null, mode);
}
