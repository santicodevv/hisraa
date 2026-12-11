using System.Threading.RateLimiting;
using FluentValidation;
using Knorooms.Api.Configuration;
using Knorooms.Api.Security;
using Knorooms.Modules;
using Knorooms.Modules.Common.Persistence;
using Knorooms.Modules.Modules.Entitlements.Contracts;
using Knorooms.Modules.Modules.Identity.Contracts;
using Knorooms.Modules.Modules.Platform.Contracts;
using Knorooms.SharedKernel.Tenancy;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);
if (builder.Environment.IsDevelopment())
{
    builder.Configuration.AddJsonFile("appsettings.Local.json", optional: true, reloadOnChange: true)
        .AddEnvironmentVariables();
}

builder.Logging.ClearProviders();
builder.Logging.AddJsonConsole(options =>
{
    options.IncludeScopes = true;
    options.TimestampFormat = "yyyy-MM-ddTHH:mm:ss.fffZ";
    options.UseUtcTimestamp = true;
});

builder.Services.Configure<TenancyOptions>(
    builder.Configuration.GetSection(TenancyOptions.SectionName));
builder.Services.Configure<TokenSigningOptions>(
    builder.Configuration.GetSection(TokenSigningOptions.SectionName));
builder.Services.Configure<PasswordPolicyOptions>(
    builder.Configuration.GetSection(PasswordPolicyOptions.SectionName));
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    var proxyOptions = builder.Configuration.GetSection(ReverseProxyOptions.SectionName).Get<ReverseProxyOptions>()
        ?? new ReverseProxyOptions();
    proxyOptions.ApplyTo(options);
});

var isMigrateAndSeedCommand = args.Contains("--migrate-and-seed", StringComparer.OrdinalIgnoreCase);
var isBootstrapAdminCommand = args.Contains("--bootstrap-platform-admin", StringComparer.OrdinalIgnoreCase);
var enableOutboxWorker = !isMigrateAndSeedCommand && !isBootstrapAdminCommand &&
    builder.Configuration.GetValue("Database:EnableOutboxWorker", true);

builder.Services.AddKnoroomsModules(connectionStringOverride: null, enableOutboxWorker);

builder.Services.AddHttpContextAccessor();
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<CommercialExceptionHandler>();
builder.Services.AddExceptionHandler<Knorooms.Api.Security.InstitutionStaffInvitationExceptionHandler>();
builder.Services.AddControllers();
builder.Services.AddValidatorsFromAssemblyContaining<Program>();
builder.Services.AddOpenApi();
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("auth-login", context =>
    {
        var tenancy = context.RequestServices.GetRequiredService<IOptions<TenancyOptions>>().Value;
        var host = HostSubdomainParser.Resolve(
            context.Request.Headers["X-Forwarded-Host"].FirstOrDefault() ?? context.Request.Host.Value,
            tenancy.BaseDomain, tenancy.PlatformSubdomain);
        var hostKey = host.IsValid ? $"{host.HostKind}:{host.TenantSlug}" : "invalid";
        var clientIp = ClientIpResolver.Resolve(context);
        var partition = $"login:{hostKey}:{clientIp}";
        return RateLimitPartition.GetFixedWindowLimiter(partition,
            _ => new FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 });
    });
    options.AddPolicy("auth-refresh", context =>
    {
        var clientIp = ClientIpResolver.Resolve(context);
        return RateLimitPartition.GetFixedWindowLimiter($"refresh:{clientIp}",
            _ => new FixedWindowRateLimiterOptions { PermitLimit = 30, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 });
    });
    options.AddPolicy("invitation-acceptance", context => RateLimitPartition.GetFixedWindowLimiter(
        ClientIpResolver.Resolve(context),
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 20, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
    options.AddPolicy("password-recovery", context =>
    {
        var tenancy = context.RequestServices.GetRequiredService<IOptions<TenancyOptions>>().Value;
        var host = HostSubdomainParser.Resolve(
            context.Request.Headers["X-Forwarded-Host"].FirstOrDefault() ?? context.Request.Host.Value,
            tenancy.BaseDomain, tenancy.PlatformSubdomain);
        var hostKey = host.IsValid ? $"{host.HostKind}:{host.TenantSlug}" : "invalid";
        var clientIp = ClientIpResolver.Resolve(context);
        var partition = $"{hostKey}:{context.Request.Path.Value?.ToLowerInvariant()}:{clientIp}";
        return RateLimitPartition.GetFixedWindowLimiter(partition,
            _ => new FixedWindowRateLimiterOptions { PermitLimit = 20, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 });
    });
    options.OnRejected = async (rejection, cancellationToken) =>
    {
        var response = rejection.HttpContext.Response;
        response.Headers.RetryAfter = "60";
        response.ContentType = "application/problem+json";
        await response.WriteAsJsonAsync(new Microsoft.AspNetCore.Mvc.ProblemDetails
        {
            Status = StatusCodes.Status429TooManyRequests,
            Title = "Demasiadas solicitudes",
            Detail = "Espere un minuto antes de volver a intentarlo.",
            Type = "https://knorooms.com/problems/rate-limit",
            Instance = rejection.HttpContext.Request.Path,
            Extensions = { ["traceId"] = rejection.HttpContext.TraceIdentifier }
        }, options: null, contentType: "application/problem+json", cancellationToken: cancellationToken);
    };
});

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer();

builder.Services
    .AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
    .Configure<IOptions<TokenSigningOptions>>((options, tokenOptionsAccessor) =>
    {
        var tokenSettings = tokenOptionsAccessor.Value;
        options.MapInboundClaims = false;
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = tokenSettings.Issuer,
            ValidateAudience = true,
            ValidAudience = tokenSettings.Audience,
            ValidateLifetime = true,
            RequireExpirationTime = true,
            RequireSignedTokens = true,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(tokenSettings.GetSigningKeyBytes()),
            ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
            ClockSkew = TimeSpan.FromSeconds(Math.Clamp(tokenSettings.ClockSkewSeconds, 0, 120)),
            NameClaimType = "name",
            RoleClaimType = "roles"
        };
    });

// AutorizaciÃ³n RBAC + ABAC con denegaciÃ³n por defecto para cualquier endpoint no marcado con [AllowAnonymous].
builder.Services.AddSingleton<IAuthorizationPolicyProvider, KnoroomsAuthorizationPolicyProvider>();
builder.Services.AddScoped<IAuthorizationHandler, PermissionAuthorizationHandler>();
builder.Services.AddSingleton<IAuthorizationMiddlewareResultHandler, ProblemDetailsAuthorizationMiddlewareResultHandler>();

builder.Services.AddAuthorizationBuilder()
    .SetFallbackPolicy(new AuthorizationPolicyBuilder()
        .RequireAuthenticatedUser()
        .Build());

ProductionConfigurationValidator.ValidateOrThrow(builder.Configuration, builder.Environment, isMigrateAndSeedCommand || isBootstrapAdminCommand);

var app = builder.Build();

if (isMigrateAndSeedCommand)
{
    await using var scope = app.Services.CreateAsyncScope();
    var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
    var tenantAccessor = scope.ServiceProvider.GetRequiredService<ITenantContextAccessor>();
    var logger = scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("DatabaseRelease");

    await DatabaseSeedAndInitializer.MigrateAndSeedCatalogAsync(db, tenantAccessor, logger);
    return;
}

if (isBootstrapAdminCommand)
{
    await using var scope = app.Services.CreateAsyncScope();
    var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
    var tenantAccessor = scope.ServiceProvider.GetRequiredService<ITenantContextAccessor>();
    var tokenOptions = scope.ServiceProvider.GetRequiredService<IOptions<TokenSigningOptions>>().Value;
    var logger = scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("DatabaseRelease");

    var email = app.Configuration["BOOTSTRAP_ADMIN_EMAIL"] ?? string.Empty;
    var password = app.Configuration["BOOTSTRAP_ADMIN_PASSWORD"] ?? string.Empty;
    var displayName = app.Configuration["BOOTSTRAP_ADMIN_NAME"];

    await DatabaseSeedAndInitializer.BootstrapPlatformAdminAsync(
        db,
        tenantAccessor,
        email,
        password,
        displayName,
        tokenOptions.Issuer,
        logger);
    return;
}



if (app.Environment.IsDevelopment())
{
    app.MapOpenApi().AllowAnonymous();
}

// La clave interna BFF→API se valida ANTES de UseForwardedHeaders y del resto del pipeline:
// un llamador sin clave no puede influir en IP, esquema ni host reenviados.
app.UseMiddleware<InternalApiKeyMiddleware>(app.Configuration[InternalApiKeyMiddleware.ConfigurationKey] ?? string.Empty);
app.UseForwardedHeaders();
app.UseExceptionHandler();
app.UseStatusCodePages();

app.UseRateLimiter();
app.UseAuthentication();
app.UseMiddleware<TenantAndIdentityResolutionMiddleware>();
app.UseAuthorization();

app.MapControllers();

if (app.Configuration.GetValue("Database:AutoMigrateOnStartup", false))
{
    await using var scope = app.Services.CreateAsyncScope();
    var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
    var tenantAccessor = scope.ServiceProvider.GetRequiredService<ITenantContextAccessor>();
    var logger = scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("DatabaseStartup");

    await DatabaseSeedAndInitializer.MigrateAndSeedCatalogAsync(db, tenantAccessor, logger);

    if (app.Environment.IsDevelopment() && app.Configuration.GetValue("Database:SeedDevelopmentData", false))
    {
        var platformService = scope.ServiceProvider.GetRequiredService<IPlatformInstitutionService>();
        var tokenOptions = scope.ServiceProvider.GetRequiredService<IOptions<TokenSigningOptions>>().Value;
        await DatabaseSeedAndInitializer.SeedDevelopmentSampleDataAsync(
            db,
            tenantAccessor,
            platformService,
            scope.ServiceProvider.GetRequiredService<IInstitutionModulesService>(),
            tokenOptions.Issuer,
            logger);
    }
}

await app.RunAsync();

public partial class Program;
