using Hisraa.Modules.Common.Persistence;
using Hisraa.Modules.Modules.Audit.Contracts;
using Hisraa.Modules.Modules.Audit.Domain;
using Hisraa.SharedKernel.Tenancy;
namespace Hisraa.Modules.Modules.Audit.Application;

internal sealed class AuditWriter(ApplicationDbContext db, ITenantContextAccessor context) : IAuditWriter
{
    public void Record(Guid? tenantId, string action, string resourceId, string summary, IReadOnlyDictionary<string, string?>? metadata = null) =>
        db.AuditLogs.Add(AuditLogEntry.Create(tenantId, context.Current.UserId, context.Current.ExecutionMode.ToString(), context.Current.SupportAccessGrantId,
            action, "Subscription", resourceId, summary, metadata));
}
