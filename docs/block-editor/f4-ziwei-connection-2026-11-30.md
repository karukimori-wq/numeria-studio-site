# Zi Wei draft connection — 2026-11-30

This implements the Zi Wei portion of the user's continuing five-workstream
request. User verification follows main deployment. No human acceptance mark,
specialist approval or formal release flag is set by this change.

## Source and calculation

The four recovered Notion source pages are stored under
`test-fixtures/ziwei-source`. `build-ziwei-copy-registry.mjs` recovers exactly
380 nonempty, unique text records, preserving their bodies/source versions and
recording source-text SHA-256 values. Short fields are registered once with
their own version, not cut or summarized at rendering time. All are draft and
release-disabled. Generated labels, brightness and four-transformation tables
come from the pinned iztro 2.6.3 dependency.

Birth input is an explicitly confirmed Japanese clock; the shared historical
Japan normalizer handles DST gaps/folds. Use its standard date/hour directly,
without subtracting an extra hour for China. Unknown time permits input storage
but no invented chart. Calculation sex is separate from the profile.

The fixed configuration is default/normal year/normal horoscope/normal age/
current day, `fixLeap=true`. It passes complete fixed transformation/brightness
overrides so another consumer's global defaults cannot change these results.
Late Zi belongs to the current standard date. Original leap date and effective
calculation month remain separate. Nominal age increments on Chinese lunar
New Year, and annual boundaries are explicit.

The period table uses all 12 intervals returned by the pinned library and records
this coverage. If the complete coverage exceeds 1901–2100, ZIW-06 is unavailable;
the table is not silently shortened. Current/next periods and the boundary year's
annual result are distinct. Birth/current/annual transformations and same-name
stars in different source collections retain separate provenance.

Independent boundary reference: [HKO 2026 conversion table](https://www.hko.gov.hk/en/gts/time/calendar/pdf/files/2026e.pdf)
and [February almanac](https://www.hko.gov.hk/en/gts/astron2026/files/2026cal02.pdf)
identify 2026-02-17 as lunar New Year. The test checks this calendar boundary;
it does not constitute independent validation of every star or chart. Current
[iztro configuration documentation](https://docs.iztro.com/en_US/posts/config-n-plugin)
is supplementary; the implementation uses the inspected pinned 2.6.3 source,
not later 2.6.4 behavior.

## Page/UI connection

- All 14 page projections, registered frame selections and required figure modes.
- ZIW-08 uses the user's chosen subset of 14 candidate comparisons, with a fixed
  rule version and adopted-item manifest. Family comparison has its explicit
  three-palace subset. No automatic compatibility score or merged chart.
- Actual natal/annual 12-palace figures use the shared FIG-ZIW engine with a
  versioned draft-only schema. Formal rendering keeps its default refusal.
- The normal reading screen has the explicit input form. Its Next action opens
  the saved-input page viewer. Old nine-palace estimates, generic Zi Wei visuals
  and duplicate legacy clock/place fields are no longer used on this path.
- Save/restore/reset, text edits, source restoration, one comment per page,
  standard/magazine text layout and narrow-screen fallback are connected.
- The server verifies owner/session and current plan. Free sees 01/02/03/07;
  Pro sees 14 definitions. Browser plan assertions cannot expand that catalog.
- An edit key binds Session/customer, both effective clocks/sexes, reference date,
  family context, calculation version and original copy ID/version. Prior-source
  edits are retained inactive. Per-source original manifests survive A→B→A and
  plan filtering. Client-supplied originals cannot impersonate the registry.
- Reopening a preview retains live unsaved writing/comments; late requests and
  detached/replaced screens cannot overwrite or reopen another reading.

## Persistence and row-size handling

Complete report content freezes original text, edits, comments and figure values.
The stored completed report is replayed from that frozen content rather than
reassembled from a later registry.

A full two-person 14-page draft exceeds one megabyte. Keeping all drafts/reports
inline in one `usage_records` row would exceed D1's 2MB row limit after ordinary
use. Large Zi Wei Session/Report payloads therefore use gzip chunks under a
separate, content-addressed owner namespace in the existing `workspace_states`
table. Each chunk is below the row/cell limit. No table/config migration or new
credential is required. The normal workspace-state key cannot select that
namespace, and archive reads additionally bind both owner columns.

Usage/history retain lightweight metadata. Only active or specifically requested
details are inflated; locked/foreign details are rejected. Decompression size,
SHA-256, owner and Session/report IDs are verified. CAS compares exact prior
stored JSON, not reconstructed large payloads. Failed writes never clear inputs
or advance completion counts. Small/legacy rows remain readable unchanged.

Archive chunks are immutable. Old draft revisions and losing CAS attempts may
leave unreferenced chunks; garbage collection is not implemented. The history
metadata still has a guarded row-size ceiling; this is not a claim of bounded
total storage or infinite metadata scalability. Oversize/corrupt data fails
without deleting existing content.

## Verification and remaining scope

- `verify-ziwei-connection.mjs`: 14 page/frame/figure bindings, 380 records,
  DST/gap/fold, midnight/late Zi, leap half-month, lunar year/nominal age, periods,
  missing inputs, partial comparisons, source-bound edits/originals, creation
  source replay, server entitlement/identity and actual preview→save payload.
- `verify-ziwei-runtime.mjs`: actual modal/form and patched legacy handlers,
  edit/comment close/reopen, source switch, late/detached requests, source restore,
  closed-details keyboard focus and estimator suppression.
- `verify-reading-snapshot-archive.mjs`: multi-chunk roundtrip, 30-item metadata,
  ownership, size/digest/ID/corruption and report payloads.
- Real SQLite tests enforce D1's 2MB row boundary and save three full Pro
  completions plus the next draft, verify content restoration, owner isolation,
  report detail and archived-draft CAS.

These are development fixtures, not an actual Pro subscription acceptance run.
The full package test suite and production build passed on 2026-11-30. Two-axis
review found no remaining blocking issue. Active drafts currently require the
pinned registry version: a future registry update needs a version-history path
before old active-draft originals/edits can be carried across that update.
Completed frozen report content does not have that registry dependency.
Independent full-chart comparison, specialist text/asset approval, measured A4
pagination and complete screen/PDF replay remain separate. The existing minimal
server PDF is not replaced here. Western astrology and Tarot connections also
remain in the overall five-workstream request.
