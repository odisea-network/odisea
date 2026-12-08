using System.Globalization;
using System.Threading.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Odisea.Modules.Agencies.PublicApi;
using Odisea.Modules.Workspace.Domain.Ledger;
using Odisea.Modules.Workspace.Infrastructure;
using Odisea.SharedKernel;

namespace Odisea.Modules.Workspace.Features.Ledger;

public sealed class LedgerImportOptions
{
    /// Empty switches contract reading off. Comes from user-secrets or the environment, never from committed config.
    public string ApiKey { get; set; } = "";

    public string Model { get; set; } = "claude-opus-5-5";

    /// Readings one agency may start per minute and per day, and how many may run at once.
    /// Every reading is paid for at the provider, so the budget is per agency, not per address.
    public int PerMinute { get; set; } = 5;

    public int PerDay { get; set; } = 100;

    public int Concurrent { get; set; } = 2;
}

/// The reading budget of each agency, kept in memory for the life of the process. It is checked
/// after the caller is known and the file is accepted, so anonymous or refused requests never use it.
public sealed class ContractImportBudget(Microsoft.Extensions.Options.IOptions<LedgerOptions> options) : IDisposable
{
    private readonly PartitionedRateLimiter<Guid> _limiter = PartitionedRateLimiter.CreateChained(
        PartitionedRateLimiter.Create<Guid, Guid>(agency => RateLimitPartition.GetConcurrencyLimiter(agency,
            _ => new ConcurrencyLimiterOptions { PermitLimit = Math.Max(1, options.Value.Import.Concurrent), QueueLimit = 0 })),
        PartitionedRateLimiter.Create<Guid, Guid>(agency => RateLimitPartition.GetFixedWindowLimiter(agency,
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = Math.Max(1, options.Value.Import.PerMinute), Window = TimeSpan.FromMinutes(1), QueueLimit = 0,
            })),
        PartitionedRateLimiter.Create<Guid, Guid>(agency => RateLimitPartition.GetFixedWindowLimiter(agency,
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = Math.Max(1, options.Value.Import.PerDay), Window = TimeSpan.FromDays(1), QueueLimit = 0,
            })));

    /// The lease is held while the reading runs; disposing it frees the concurrency slot.
    public RateLimitLease Take(Guid agencyId)
    {
        var lease = _limiter.AttemptAcquire(agencyId);
        if (lease.IsAcquired)
            return lease;
        lease.Dispose();
        throw new LedgerImportLimitException();
    }

    public void Dispose() => _limiter.Dispose();
}

/// What a reader found in a contract, as written by the model: nothing here is trusted yet.
public sealed record ContractReading(
    string? OperatorName,
    string? Reference,
    string? HolderName,
    string? BookedOn,
    string? TravelStart,
    string? TravelEnd,
    decimal? OperatorTotal,
    string? Currency,
    decimal? CustomerSaleAmount,
    decimal? CommissionPercent,
    decimal? CommissionAmount,
    List<ContractInstallmentReading>? Installments,
    List<string>? Uncertain);

public sealed record ContractInstallmentReading(string? Label, decimal? Amount, string? DueDate);

/// Reads a tour operator contract. The document leaves the deployment for the model provider, so the
/// reader is only called on an explicit user action and never for stored documents in the background.
public interface IContractReader
{
    bool IsConfigured { get; }

    Task<ContractReading> ReadAsync(byte[] content, string contentType, CancellationToken ct);
}

/// A pre-filled new-reservation form. Nothing is saved: the user reviews it and saves as usual.
/// ReviewFields names the fields the reader was unsure about or that were dropped as implausible.
public sealed record LedgerContractDraftDto(
    Guid? TourOperatorId,
    string? OperatorName,
    string? Reference,
    string? HolderName,
    DateOnly? BookedOn,
    DateOnly? TravelStart,
    DateOnly? TravelEnd,
    decimal? OperatorTotal,
    string? Currency,
    decimal? CustomerSaleAmount,
    CommissionRequest? Commission,
    List<InstallmentRequest> Installments,
    List<string> ReviewFields);

public sealed record LedgerImportStatusDto(bool Available);

/// Contract reading is switched off in this deployment.
public sealed class LedgerImportUnavailableException() : DomainException("Contract reading is not configured.");

/// The reader could not produce a draft; the user fills the form by hand.
public sealed class LedgerImportFailedException(string code, string message) : DomainException(message)
{
    public string Code { get; } = code;
}

/// The agency used up its reading budget for now.
public sealed class LedgerImportLimitException() : DomainException("Too many contract readings. Try again later.");

public sealed class LedgerContractImportService(
    WorkspaceDbContext db, IAgencyEntitlements entitlements, IContractReader reader, ContractImportBudget budget)
{
    public const int MaxInstallments = 24;

    public async Task<bool> IsAvailableAsync(Guid agencyId, CancellationToken ct)
    {
        await entitlements.RequireAsync(agencyId, AgencyFeature.ReservationLedger, ct);
        return reader.IsConfigured;
    }

    public async Task<LedgerContractDraftDto> ReadAsync(Guid agencyId, byte[] bytes, CancellationToken ct)
    {
        await entitlements.RequireAsync(agencyId, AgencyFeature.ReservationLedger, ct);
        var contentType = LedgerFile.Inspect(bytes);
        if (!reader.IsConfigured)
            throw new LedgerImportUnavailableException();

        ContractReading reading;
        using (budget.Take(agencyId))
            reading = await reader.ReadAsync(bytes, contentType, ct);

        var operators = await db.TourOperators.AsNoTracking()
            .Where(o => o.AgencyId == agencyId && !o.IsArchived)
            .Select(o => new KeyValuePair<string, Guid>(o.NameKey, o.Id))
            .ToListAsync(ct);
        return ContractDraft.From(reading, operators);
    }
}

/// Turns a raw reading into a draft the form can take: values that would be refused on save are
/// dropped and flagged for review instead of being passed on.
public static class ContractDraft
{
    private static readonly HashSet<string> Fields = new(StringComparer.OrdinalIgnoreCase)
    {
        "operatorName", "reference", "holderName", "bookedOn", "travelStart", "travelEnd", "operatorTotal",
        "currency", "customerSaleAmount", "commission", "installments",
    };

    public static LedgerContractDraftDto From(ContractReading reading, IEnumerable<KeyValuePair<string, Guid>> operators)
    {
        var review = new SortedSet<string>(StringComparer.Ordinal);
        foreach (var field in reading.Uncertain ?? [])
        {
            var name = field is "commissionPercent" or "commissionAmount" ? "commission" : field;
            if (Fields.TryGetValue(name ?? "", out var known))
                review.Add(known);
        }

        var operatorName = Text(reading.OperatorName, 200);
        Guid? operatorId = null;
        if (operatorName is not null)
        {
            var key = TourOperator.KeyOf(operatorName);
            var match = operators.FirstOrDefault(o => o.Key == key);
            operatorId = match.Key is null ? null : match.Value;
        }

        var bookedOn = Date(reading.BookedOn, "bookedOn", review);
        var travelStart = Date(reading.TravelStart, "travelStart", review);
        var travelEnd = Date(reading.TravelEnd, "travelEnd", review);
        if (travelStart is { } start && travelEnd is { } end && end < start)
        {
            travelEnd = null;
            review.Add("travelEnd");
        }

        var currency = reading.Currency?.Trim().ToUpperInvariant();
        if (currency is not null && (currency.Length != 3 || !currency.All(char.IsAsciiLetterUpper)))
        {
            currency = null;
            review.Add("currency");
        }

        var installments = new List<InstallmentRequest>();
        foreach (var row in reading.Installments ?? [])
        {
            if (row is null)
                continue;
            var amount = Amount(row.Amount, "installments", review);
            var due = Date(row.DueDate, "installments", review);
            if (amount is null || due is null)
            {
                review.Add("installments");
                continue;
            }
            var label = Enum.TryParse<LedgerInstallmentLabel>(row.Label, ignoreCase: true, out var parsed)
                        && Enum.IsDefined(parsed)
                ? parsed
                : LedgerInstallmentLabel.Other;
            installments.Add(new InstallmentRequest(label, amount.Value, due.Value));
        }
        installments = [.. installments.OrderBy(i => i.DueDate)];
        if (installments.Count > LedgerContractImportService.MaxInstallments)
        {
            installments = installments[..LedgerContractImportService.MaxInstallments];
            review.Add("installments");
        }

        var customerSale = Amount(reading.CustomerSaleAmount, "customerSaleAmount", review);
        CommissionRequest? commission = null;
        if (reading.CommissionPercent is { } percent && LedgerCalculator.Round(percent) is > 0 and <= 100)
        {
            commission = new CommissionRequest(
                CommissionType.Percent, LedgerCalculator.Round(percent), CommissionBase.OperatorTotal, null);
            // With two prices in the document the base of the percentage is a guess.
            if (customerSale is not null)
                review.Add("commission");
        }
        else if (Amount(reading.CommissionAmount, "commission", review) is { } fixedAmount)
            commission = new CommissionRequest(CommissionType.Fixed, null, CommissionBase.Manual, fixedAmount);
        else if (reading.CommissionPercent is not null)
            review.Add("commission");

        return new LedgerContractDraftDto(
            operatorId,
            operatorName,
            Text(reading.Reference, 50),
            Text(reading.HolderName, 200),
            bookedOn,
            travelStart,
            travelEnd,
            Amount(reading.OperatorTotal, "operatorTotal", review),
            currency,
            customerSale,
            commission,
            installments,
            [.. review]);
    }

    private static string? Text(string? value, int maxLength)
    {
        var text = string.Join(' ', (value ?? "").Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
        text = new string([.. text.Where(c => !char.IsControl(c))]);
        if (text.Length == 0)
            return null;
        return text.Length > maxLength ? text[..maxLength] : text;
    }

    private static DateOnly? Date(string? value, string field, SortedSet<string> review)
    {
        if (string.IsNullOrWhiteSpace(value))
            return null;
        if (DateOnly.TryParseExact(value.Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date)
            && date.Year is >= 2000 and <= 2100)
            return date;
        review.Add(field);
        return null;
    }

    private static decimal? Amount(decimal? value, string field, SortedSet<string> review)
    {
        if (value is null)
            return null;
        // Rounded first: half a cent must not pass as an amount and then be refused on save.
        var rounded = Math.Abs(value.Value) > LedgerRules.MaxAmount ? value.Value : LedgerCalculator.Round(value.Value);
        if (rounded <= 0 || rounded > LedgerRules.MaxAmount)
        {
            review.Add(field);
            return null;
        }
        return rounded;
    }
}
