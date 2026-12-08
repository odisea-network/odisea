using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Odisea.Modules.Agencies.PublicApi;
using Odisea.Modules.Workspace.Domain.Ledger;
using Odisea.Modules.Workspace.Features.Ledger;
using Odisea.SharedKernel;

namespace Odisea.Modules.Workspace.Controllers;

/// Pre-fills a new ledger reservation from the operator's contract. Reading saves nothing: the
/// answer is a draft for the form, and the user decides what is kept.
[ApiController]
[Route("api/v1/agency/ledger/import")]
[Authorize(Policy = AuthPolicies.Agency)]
public class AgencyLedgerImportController(LedgerContractImportService import, ICurrentUser currentUser)
    : LedgerControllerBase(currentUser)
{
    private const long UploadLimit = LedgerDocument.MaxBytes + 64 * 1024;

    /// Lets the portal hide the action in deployments without a configured reader.
    [HttpGet]
    public IActionResult Status() => Ok(new LedgerImportStatusDto(import.IsAvailable));

    [HttpPost("contract")]
    [EnableRateLimiting(WorkspaceModule.ImportRateLimitPolicy)]
    [RequestSizeLimit(UploadLimit)]
    [RequestFormLimits(MultipartBodyLengthLimit = UploadLimit)]
    public Task<IActionResult> ReadContract(IFormFile? file, CancellationToken ct) =>
        Execute(async (agencyId, _) =>
        {
            if (file is null || file.Length == 0)
                throw new LedgerValidationException("file_required", "Upload a file in the 'file' form field.");
            if (file.Length > LedgerDocument.MaxBytes)
                throw new LedgerValidationException("file_too_large",
                    $"The file exceeds {LedgerDocument.MaxBytes / 1024 / 1024} MB.");
            using var buffer = new MemoryStream((int)file.Length);
            await file.CopyToAsync(buffer, ct);
            return Ok(await import.ReadAsync(agencyId, buffer.ToArray(), ct));
        });
}
