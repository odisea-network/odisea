using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Odisea.Modules.Workspace.Features.ExternalReservations;
using Odisea.Modules.Workspace.Features.Inquiries;
using Odisea.Modules.Workspace.Features.Ledger;
using Odisea.Modules.Workspace.Features.Usage;
using Odisea.Modules.Workspace.Infrastructure;

namespace Odisea.Modules.Workspace;

public static class WorkspaceModule
{
    /// Public (anonymous) workspace endpoints are called from agency websites: any origin, no credentials.
    public const string PublicCorsPolicy = "WorkspacePublic";

    /// Per-IP budget for the anonymous endpoints (tracking page, later form submissions).
    public const string PublicRateLimitPolicy = "workspace-public";

    /// Per-IP budget for contract reading: every call is paid for at the model provider.
    public const string ImportRateLimitPolicy = "ledger-import";

    public static IServiceCollection AddWorkspaceModule(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddDbContext<WorkspaceDbContext>(options => options
            .UseNpgsql(
                configuration.GetConnectionString("Default"),
                npgsql => npgsql.MigrationsHistoryTable("__ef_migrations_history", WorkspaceDbContext.Schema))
            .UseSnakeCaseNamingConvention());

        services.AddScoped<ExternalReservationService>();
        services.AddScoped<InquiryFormService>();
        services.AddScoped<WorkspaceUsageService>();

        services.Configure<LedgerOptions>(configuration.GetSection(LedgerOptions.Section));
        services.AddScoped<TourOperatorService>();
        services.AddScoped<LedgerReservationService>();
        services.AddScoped<LedgerDocumentService>();
        services.AddScoped<LedgerDashboardService>();
        services.AddSingleton<IContractReader, AnthropicContractReader>();
        services.AddScoped<LedgerContractImportService>();
        return services;
    }
}
