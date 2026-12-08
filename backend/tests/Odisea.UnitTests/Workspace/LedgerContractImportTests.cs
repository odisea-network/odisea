using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Odisea.Modules.Agencies.PublicApi;
using Odisea.Modules.Workspace.Domain.Ledger;
using Odisea.Modules.Workspace.Features.Ledger;
using Odisea.Modules.Workspace.Infrastructure;
using Xunit;

namespace Odisea.UnitTests.Workspace;

public class LedgerContractImportTests
{
    private sealed class FakeEntitlements : IAgencyEntitlements
    {
        public HashSet<Guid> WithLedger { get; } = [];

        public Task<AgencyEntitlements?> GetAsync(Guid agencyId, CancellationToken ct) =>
            Task.FromResult<AgencyEntitlements?>(null);

        public Task RequireAsync(Guid agencyId, AgencyFeature feature, CancellationToken ct) =>
            WithLedger.Contains(agencyId) && feature == AgencyFeature.ReservationLedger
                ? Task.CompletedTask
                : throw new FeatureNotInPlanException(feature, "Core");
    }

    private sealed class FakeReader : IContractReader
    {
        public bool IsConfigured { get; set; } = true;
        public ContractReading Reading { get; set; } = Empty;
        public List<string> Calls { get; } = [];

        public Task<ContractReading> ReadAsync(byte[] content, string contentType, CancellationToken ct)
        {
            Calls.Add(contentType);
            return Task.FromResult(Reading);
        }
    }

    private static readonly CancellationToken Ct = CancellationToken.None;
    private static readonly byte[] PdfBytes = "%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF"u8.ToArray();
    private static readonly ContractReading Empty = new(null, null, null, null, null, null, null, null, null, null, null, null, null);

    private static readonly ContractReading Full = new(
        "  Sunny   Travel ", "ST-48213", "Иван Петров", "2026-11-10", "2027-02-14", "2027-02-21", 2000.004m, "eur", 2300m,
        7m, null,
        [new("Balance", 1400m, "2027-01-15"), new("deposit", 600m, "2026-11-20")],
        ["operatorTotal", "commissionPercent", "somethingElse"]);

    private readonly WorkspaceDbContext _db;
    private readonly FakeEntitlements _entitlements = new();
    private readonly FakeReader _reader = new();
    private readonly LedgerOptions _options = new() { Import = { PerMinute = 3, PerDay = 100, Concurrent = 2 } };
    private readonly LedgerContractImportService _import;
    private readonly Guid _agencyId = Guid.NewGuid();
    private readonly Guid _otherAgencyId = Guid.NewGuid();

    public LedgerContractImportTests()
    {
        _db = new WorkspaceDbContext(new DbContextOptionsBuilder<WorkspaceDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);
        _import = new LedgerContractImportService(_db, _entitlements, _reader, new ContractImportBudget(Options.Create(_options)));
        _entitlements.WithLedger.Add(_agencyId);
    }

    private async Task<TourOperator> OperatorAsync(Guid agencyId, string name, bool archived = false)
    {
        var tourOperator = new TourOperator
        {
            AgencyId = agencyId, Name = name, NameKey = TourOperator.KeyOf(name), IsArchived = archived,
        };
        _db.TourOperators.Add(tourOperator);
        await _db.SaveChangesAsync(Ct);
        return tourOperator;
    }

    [Fact]
    public void Draft_keeps_what_the_form_can_take()
    {
        var draft = ContractDraft.From(Full, []);

        Assert.Null(draft.TourOperatorId);
        Assert.Equal("Sunny Travel", draft.OperatorName);
        Assert.Equal("ST-48213", draft.Reference);
        Assert.Equal("Иван Петров", draft.HolderName);
        Assert.Equal(new DateOnly(2026, 11, 10), draft.BookedOn);
        Assert.Equal(new DateOnly(2027, 2, 14), draft.TravelStart);
        Assert.Equal(new DateOnly(2027, 2, 21), draft.TravelEnd);
        Assert.Equal(2000m, draft.OperatorTotal);
        Assert.Equal("EUR", draft.Currency);
        Assert.Equal(2300m, draft.CustomerSaleAmount);
        Assert.Equal(new CommissionRequest(CommissionType.Percent, 7m, CommissionBase.OperatorTotal, null), draft.Commission);
        // Sorted by due date, labels read case-insensitively.
        Assert.Equal(
            [
                new InstallmentRequest(LedgerInstallmentLabel.Deposit, 600m, new DateOnly(2026, 11, 20)),
                new InstallmentRequest(LedgerInstallmentLabel.Balance, 1400m, new DateOnly(2027, 1, 15)),
            ],
            draft.Installments);
        // Unknown names are dropped; the two commission fields are one field on the form.
        Assert.Equal(["commission", "operatorTotal"], draft.ReviewFields);
    }

    [Fact]
    public void Draft_drops_implausible_values_and_asks_for_a_review()
    {
        var reading = Empty with
        {
            Reference = new string('9', 80),
            BookedOn = "10.11.2026",
            TravelStart = "2027-02-14",
            TravelEnd = "2027-02-01",
            OperatorTotal = -5m,
            Currency = "лева",
            CommissionPercent = 250m,
            Installments = [new("Other", 0m, "2027-01-15"), new("Weird", 100m, "2027-01-20"), new("Deposit", 50m, null)],
        };

        var draft = ContractDraft.From(reading, []);

        Assert.Equal(50, draft.Reference!.Length);
        Assert.Null(draft.BookedOn);
        Assert.Equal(new DateOnly(2027, 2, 14), draft.TravelStart);
        Assert.Null(draft.TravelEnd);
        Assert.Null(draft.OperatorTotal);
        Assert.Null(draft.Currency);
        Assert.Null(draft.Commission);
        Assert.Equal([new InstallmentRequest(LedgerInstallmentLabel.Other, 100m, new DateOnly(2027, 1, 20))], draft.Installments);
        Assert.Equal(["bookedOn", "commission", "currency", "installments", "operatorTotal", "travelEnd"], draft.ReviewFields);
    }

    [Fact]
    public void Draft_reads_a_fixed_commission_and_caps_the_schedule()
    {
        var rows = Enumerable.Range(1, 30).Select(i => new ContractInstallmentReading("Other", 10m, $"2027-01-{i:00}")).ToList();
        var draft = ContractDraft.From(Empty with { CommissionAmount = 120m, Installments = rows }, []);

        Assert.Equal(new CommissionRequest(CommissionType.Fixed, null, CommissionBase.Manual, 120m), draft.Commission);
        Assert.Equal(LedgerContractImportService.MaxInstallments, draft.Installments.Count);
        Assert.Contains("installments", draft.ReviewFields);
    }

    [Fact]
    public void An_empty_reading_is_an_empty_draft()
    {
        var draft = ContractDraft.From(Empty, []);

        Assert.Null(draft.OperatorName);
        Assert.Null(draft.Commission);
        Assert.Empty(draft.Installments);
        Assert.Empty(draft.ReviewFields);
    }

    [Fact]
    public async Task Matches_the_operator_among_the_agencys_own_active_ones()
    {
        await OperatorAsync(_otherAgencyId, "Sunny Travel");
        await OperatorAsync(_agencyId, "Sunny Travel Archive", archived: true);
        _reader.Reading = Full;

        var unknown = await _import.ReadAsync(_agencyId, PdfBytes, Ct);
        Assert.Null(unknown.TourOperatorId);
        Assert.Equal("Sunny Travel", unknown.OperatorName);

        var own = await OperatorAsync(_agencyId, "SUNNY travel");
        var known = await _import.ReadAsync(_agencyId, PdfBytes, Ct);
        Assert.Equal(own.Id, known.TourOperatorId);
        Assert.Equal([LedgerFile.Pdf, LedgerFile.Pdf], _reader.Calls);
    }

    [Fact]
    public async Task An_archived_operator_is_not_offered()
    {
        await OperatorAsync(_agencyId, "Sunny Travel", archived: true);
        _reader.Reading = Full;

        Assert.Null((await _import.ReadAsync(_agencyId, PdfBytes, Ct)).TourOperatorId);
    }

    [Fact]
    public async Task Nothing_is_sent_without_the_plan_a_real_document_or_a_configured_reader()
    {
        await Assert.ThrowsAsync<FeatureNotInPlanException>(() => _import.ReadAsync(_otherAgencyId, PdfBytes, Ct));

        var script = "<script>alert(1)</script>"u8.ToArray();
        var refused = await Assert.ThrowsAsync<LedgerValidationException>(() => _import.ReadAsync(_agencyId, script, Ct));
        Assert.Equal("file_type_unsupported", refused.Code);

        await Assert.ThrowsAsync<FeatureNotInPlanException>(() => _import.IsAvailableAsync(_otherAgencyId, Ct));
        Assert.True(await _import.IsAvailableAsync(_agencyId, Ct));
        _reader.IsConfigured = false;
        Assert.False(await _import.IsAvailableAsync(_agencyId, Ct));
        await Assert.ThrowsAsync<LedgerImportUnavailableException>(() => _import.ReadAsync(_agencyId, PdfBytes, Ct));

        Assert.Empty(_reader.Calls);
        Assert.Empty(_db.ChangeTracker.Entries());
    }

    [Fact]
    public async Task The_reading_budget_is_per_agency_and_untouched_by_refused_requests()
    {
        _entitlements.WithLedger.Add(_otherAgencyId);
        var script = "<script>alert(1)</script>"u8.ToArray();
        for (var i = 0; i < 10; i++)
            await Assert.ThrowsAsync<LedgerValidationException>(() => _import.ReadAsync(_agencyId, script, Ct));

        for (var i = 0; i < 3; i++)
            await _import.ReadAsync(_agencyId, PdfBytes, Ct);
        await Assert.ThrowsAsync<LedgerImportLimitException>(() => _import.ReadAsync(_agencyId, PdfBytes, Ct));

        // Another agency still has its own budget.
        await _import.ReadAsync(_otherAgencyId, PdfBytes, Ct);
        Assert.Equal(4, _reader.Calls.Count);
    }

    [Fact]
    public void Amounts_that_round_to_nothing_are_dropped_and_a_guessed_commission_base_is_flagged()
    {
        var draft = ContractDraft.From(Empty with
        {
            OperatorTotal = 0.004m,
            CommissionPercent = 0.004m,
            Installments = [new("Deposit", 0.004m, "2027-01-15"), null!],
        }, []);
        Assert.Null(draft.OperatorTotal);
        Assert.Null(draft.Commission);
        Assert.Empty(draft.Installments);
        Assert.Equal(["commission", "installments", "operatorTotal"], draft.ReviewFields);

        var twoPrices = ContractDraft.From(Empty with { OperatorTotal = 2070m, CustomerSaleAmount = 2300m, CommissionPercent = 10m }, []);
        Assert.Equal(CommissionBase.OperatorTotal, twoPrices.Commission!.Base);
        Assert.Equal(["commission"], twoPrices.ReviewFields);
    }
}
