using Amazon.Runtime;
using Amazon.S3;
using Hisraa.Modules.Common.Persistence;
using Hisraa.Modules.Modules.Academic.Application;
using Hisraa.Modules.Modules.Academic.Contracts;
using Hisraa.Modules.Modules.Attendance.Application;
using Hisraa.Modules.Modules.Attendance.Contracts;
using Hisraa.Modules.Modules.Audit.Application;
using Hisraa.Modules.Modules.Audit.Contracts;
using Hisraa.Modules.Modules.Authorization.Application;
using Hisraa.Modules.Modules.Authorization.Contracts;
using Hisraa.Modules.Modules.Enrollments.Application;
using Hisraa.Modules.Modules.Enrollments.Contracts;
using Hisraa.Modules.Modules.Entitlements.Application;
using Hisraa.Modules.Modules.Entitlements.Contracts;
using Hisraa.Modules.Modules.Files.Application;
using Hisraa.Modules.Modules.Files.Contracts;
using Hisraa.Modules.Modules.Files.Infrastructure;
using Hisraa.Modules.Modules.Grading.Application;
using Hisraa.Modules.Modules.Grading.Contracts;
using Hisraa.Modules.Modules.Identity.Application;
using Hisraa.Modules.Modules.Identity.Contracts;
using Hisraa.Modules.Modules.Identity.Infrastructure;
using Hisraa.Modules.Modules.Platform.Application;
using Hisraa.Modules.Modules.Platform.Contracts;
using Hisraa.Modules.Modules.Platform.Infrastructure;
using Hisraa.Modules.Modules.ReportCards.Application;
using Hisraa.Modules.Modules.ReportCards.Contracts;
using Hisraa.Modules.Modules.Students.Application;
using Hisraa.Modules.Modules.Students.Contracts;
using Hisraa.Modules.Modules.Subscriptions.Application;
using Hisraa.Modules.Modules.Subscriptions.Contracts;
using Hisraa.Modules.Modules.SupportAccess.Application;
using Hisraa.Modules.Modules.SupportAccess.Contracts;
using Hisraa.Modules.Modules.TechnicalTracks.Application;
using Hisraa.Modules.Modules.TechnicalTracks.Contracts;
using Hisraa.Modules.Modules.Tenants.Application;
using Hisraa.Modules.Modules.Tenants.Contracts;
using Hisraa.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace Hisraa.Modules;

public static class ModulesDependencyInjection
{
    public static IServiceCollection AddHisraaModules(
        this IServiceCollection services,
        string? connectionStringOverride = null,
        bool enableOutboxBackgroundWorker = true)
    {
        services.AddSingleton<ITenantContextAccessor, TenantContextAccessor>();
        services.AddSingleton<PostgresRlsInterceptor>();

        services.AddOptions<TokenSigningOptions>()
            .BindConfiguration(TokenSigningOptions.SectionName);

        services.AddOptions<FileStorageOptions>()
            .BindConfiguration(FileStorageOptions.SectionName);

        services.AddSingleton<IAmazonS3>(sp =>
        {
            var storageOptions = sp.GetRequiredService<IOptions<FileStorageOptions>>().Value;

            var credentials = new BasicAWSCredentials(
                storageOptions.AccessKey,
                storageOptions.SecretKey);

            var config = new AmazonS3Config
            {
                ServiceURL = storageOptions.ServiceUrl,
                ForcePathStyle = storageOptions.ForcePathStyle,
                AuthenticationRegion = storageOptions.Region
            };

            return new AmazonS3Client(credentials, config);
        });

        services.AddScoped<IFileStorage, S3FileStorage>();
        services.AddScoped<IStoredFileService, StoredFileService>();

        services.AddDbContext<ApplicationDbContext>((sp, options) =>
        {
            var resolvedConnectionString = !string.IsNullOrWhiteSpace(connectionStringOverride)
                ? connectionStringOverride
                : sp.GetRequiredService<IConfiguration>().GetConnectionString("DefaultConnection")
                  ?? "Host=localhost;Port=5432;Database=hisraa;Username=hisraa_app;Password=CHANGE_ME_LOCAL_DEV_ONLY";

            var rlsInterceptor = sp.GetRequiredService<PostgresRlsInterceptor>();
            options.UseNpgsql(resolvedConnectionString, npgsql =>
            {
                npgsql.MigrationsAssembly(typeof(ApplicationDbContext).Assembly.FullName);
                npgsql.MigrationsHistoryTable("__ef_migrations_history", "public");
            });
            options.AddInterceptors(rlsInterceptor);
        });

        services.AddScoped<ISubscriptionService, SubscriptionService>();
        services.AddScoped<IEntitlementService, EntitlementService>();
        services.AddScoped<IInstitutionModulesService, InstitutionModulesService>();
        services.AddScoped<ITenantLookupService, TenantLookupService>();
        services.AddScoped<IIdentityService, IdentityService>();
        services.AddScoped<IPasswordService, PasswordService>();
        services.AddScoped<IMfaService, MfaService>();
        services.AddOptions<InvitationOptions>().BindConfiguration(InvitationOptions.SectionName);
        services.AddScoped<IAdministratorInvitationService, AdministratorInvitationService>();
        services.AddScoped<IInstitutionStaffInvitationService, InstitutionStaffInvitationService>();
        services.AddSingleton<SmtpInvitationEmailSender>();
        services.AddSingleton<ResendInvitationEmailSender>(sp => new ResendInvitationEmailSender(
            new HttpClient(new SocketsHttpHandler { PooledConnectionLifetime = TimeSpan.FromMinutes(5) }) { Timeout = TimeSpan.FromSeconds(15) },
            sp.GetRequiredService<IOptions<InvitationOptions>>()));
        services.AddSingleton<IInvitationEmailSender>(sp => sp.GetRequiredService<IOptions<InvitationOptions>>().Value.Provider == "Smtp"
            ? sp.GetRequiredService<SmtpInvitationEmailSender>() : sp.GetRequiredService<ResendInvitationEmailSender>());
        services.AddSingleton<IPasswordResetEmailSender>(sp => sp.GetRequiredService<IOptions<InvitationOptions>>().Value.Provider == "Smtp"
            ? sp.GetRequiredService<SmtpInvitationEmailSender>() : sp.GetRequiredService<ResendInvitationEmailSender>());
        services.AddScoped<IInstitutionProfileService, InstitutionProfileService>();
        services.AddScoped<IInstitutionSetupService, InstitutionSetupService>();
        services.AddScoped<IInstitutionManagementService, InstitutionManagementService>();
        services.AddSingleton<ITokenIssuer, JwtTokenIssuer>();
        services.AddSingleton<IIdentityAuthPolicyProvider, TokenSigningOptionsAuthPolicyProvider>();
        services.AddScoped<ITenantAuthorizationService, TenantAuthorizationService>();
        services.AddScoped<ISupportAccessService, SupportAccessService>();
        services.AddScoped<IAuditWriter, AuditWriter>();
        services.AddScoped<IAuditQueryService, AuditQueryService>();
        services.AddScoped<IAcademicStructureService, AcademicStructureService>();
        services.AddScoped<ITechnicalTrackService, TechnicalTrackService>();
        services.AddScoped<ITechnicalEnrollmentService, TechnicalEnrollmentService>();
        services.AddScoped<IStudentDirectoryService, StudentDirectoryService>();
        services.AddScoped<IGuardianIdentityDocumentService, GuardianIdentityDocumentService>();
        services.AddScoped<IStudentDocumentService, StudentDocumentService>();
        services.AddScoped<IAdmissionService, AdmissionService>();
        services.AddScoped<IStudentEnrollmentService, StudentEnrollmentService>();
        services.AddScoped<IReinscriptionService, ReinscriptionService>();
        services.AddScoped<IPlacementService, PlacementService>();
        services.AddScoped<ICourseService, CourseService>();
        services.AddScoped<IAttendanceService, AttendanceService>();
        services.AddScoped<IGradingService, GradingService>();
        services.AddScoped<IReportCardsService, ReportCardsService>();
        services.AddScoped<IPlatformInstitutionService, PlatformInstitutionService>();

        if (enableOutboxBackgroundWorker)
        {
            services.AddHostedService<OutboxProcessorHostedService>();
        }

        return services;
    }
}
