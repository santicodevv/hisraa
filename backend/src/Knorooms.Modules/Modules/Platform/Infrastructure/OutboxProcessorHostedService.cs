using System.Text.Json;
using Knorooms.Modules.Common.Persistence;
using Knorooms.Modules.Modules.Identity.Contracts;
using Knorooms.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Knorooms.Modules.Modules.Platform.Infrastructure;

/// <summary>
/// Procesador en segundo plano del Transactional Outbox.
/// Ejecuta únicamente sobre eventos de transacciones ya confirmadas y establece un contexto de ejecución explícito.
/// </summary>
internal sealed class OutboxProcessorHostedService(
    IServiceScopeFactory scopeFactory,
    ILogger<OutboxProcessorHostedService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(15));
        while (!stoppingToken.IsCancellationRequested && await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                await ProcessPendingBatchAsync(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                logger.LogWarning(ex, "Error while processing Outbox batch.");
            }
        }
    }

    public async Task<int> ProcessPendingBatchAsync(CancellationToken cancellationToken = default)
    {
        await using var scope = scopeFactory.CreateAsyncScope();
        var tenantContextAccessor = scope.ServiceProvider.GetRequiredService<ITenantContextAccessor>();
        var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        using var executionScope = tenantContextAccessor.BeginScope(new ExecutionScopeContext(
            TenantHostKind.Platform,
            TenantId: null,
            TenantSlug: null,
            TenantName: null,
            IsTenantSuspended: false,
            UserId: null,
            ExecutionMode: DatabaseExecutionMode.Platform));

        var pending = await dbContext.OutboxMessages
            .Where(m => m.ProcessedOnUtc == null && m.AttemptCount < 5)
            .OrderBy(m => m.OccurredOnUtc)
            .Take(25)
            .ToListAsync(cancellationToken);

        if (pending.Count == 0)
        {
            return 0;
        }

        var now = DateTimeOffset.UtcNow;
        foreach (var message in pending)
        {
            try
            {
                if (message.EventType == typeof(AdministratorInvitationQueued).FullName)
                {
                    var payload = JsonSerializer.Deserialize<AdministratorInvitationQueued>(message.PayloadJson)
                        ?? throw new InvalidOperationException("Evento de invitación inválido.");
                    await scope.ServiceProvider.GetRequiredService<IAdministratorInvitationService>().DeliverAsync(payload, cancellationToken);
                }
                else if (message.EventType == typeof(InstitutionStaffInvitationQueued).FullName)
                {
                    var staffPayload = JsonSerializer.Deserialize<InstitutionStaffInvitationQueued>(message.PayloadJson)
                        ?? throw new InvalidOperationException("Evento de invitacion de personal invalido.");
                    await scope.ServiceProvider.GetRequiredService<IInstitutionStaffInvitationService>().DeliverAsync(staffPayload, cancellationToken);
                }
                else if (message.EventType == typeof(PasswordResetQueued).FullName)
                {
                    var resetPayload = JsonSerializer.Deserialize<PasswordResetQueued>(message.PayloadJson)
                        ?? throw new InvalidOperationException("Evento de recuperación inválido.");
                    await scope.ServiceProvider.GetRequiredService<IPasswordService>().DeliverAsync(resetPayload, cancellationToken);
                }
                if (logger.IsEnabled(LogLevel.Information))
                {
                    logger.LogInformation(
                        "Dispatched Outbox domain event {EventId} ({EventType}) for TenantId={TenantId}.",
                        message.Id,
                        message.EventType,
                        message.TenantId);
                }

                message.MarkProcessed(now);
            }
            catch (Exception ex)
            {
                if (logger.IsEnabled(LogLevel.Error))
                {
                    logger.LogError(
                        ex,
                        "Failed dispatching Outbox event {EventId} ({EventType}) on attempt {AttemptCount}.",
                        message.Id,
                        message.EventType,
                        message.AttemptCount + 1);
                }

                var isInvitationEvent =
                    message.EventType == typeof(AdministratorInvitationQueued).FullName ||
                    message.EventType == typeof(InstitutionStaffInvitationQueued).FullName ||
                    message.EventType == typeof(PasswordResetQueued).FullName;
                message.MarkFailed(isInvitationEvent ? "No se pudo enviar la invitacion." : ex.Message);
            }
        }

        await dbContext.SaveChangesAsync(cancellationToken);
        return pending.Count;
    }
}
