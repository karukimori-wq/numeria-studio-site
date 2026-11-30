# Western astrology 16-page draft connection — 2026-12-01

Continues the user's five-workstream development request. User screen acceptance
follows main deployment and is not a merge prerequisite. No human acceptance,
mathematical/editorial approval or formal release flag is set here.

## Calculation and page content

- Exact-time charts use the previously compared Astronomy Engine/Placidus core.
  Unknown-time input now traverses all actual UTC intervals of the Japanese
  birth date, including historical DST. Longitude extrema delimit stable signs.
  These records have `longitude:null`, no invented latitude/house/axes, and
  explicitly lower precision. Ten-body ratios require all ten stable signs.
- Annual coverage starts at reference-day 00:00 JST and ends one calendar year
  later, exclusive; February 29 clamps to February 28. A required year beyond
  2100 is unavailable, never shortened. All ten transit bodies and confirmed
  natal ten bodies/ASC/MC use the five adopted aspects with a 2° orb. No transit
  axes or axis-axis relationships are added.
- The numerical search uses 3-hour samples plus velocity sign changes to split
  at stationary points. Each monotone span is searched for both orb boundaries
  and exact angles by fresh position evaluations; bisection brackets reach
  250 milliseconds. A grazing visit can therefore be found between regular
  samples. Exact passes in retrograde remain separate timestamps; intervals
  reaching the year endpoints explicitly identify clipping. This numerical
  root tolerance is not a claim of subsecond independent ephemeris accuracy.
- All 16 page projections connect the pinned 308 registered draft records.
  Frame counts follow the source tables. Birth/synastry/composite/transit copy
  and endpoint directions stay distinct. Composite sections use the fixed
  Sun/Moon, Mercury/Venus/Mars and remaining-five manifest. Family comparisons
  use only Sun/Moon/Mercury across the two people. AST-15 is the Saturn/Uranus/
  Neptune/Pluto subset of the same AST-14 year and retains event IDs.
- Figures use shared renderers: ten-body/axis/cusp wheels and comparison charts,
  placement tables, zero-preserving ratios, and event timelines. House themes
  are highlighted. Full chart JSON is accepted only with the explicit draft
  option and draft-only/publication-disabled flags; formal default guards stay.

## Input, authorization and storage

The normal reading screen captures confirmed Japanese clocks, DST fold choice,
municipality/coordinates, fixed reference day, optional partner and relationship
context. Legacy placeholder estimates and the legacy minimal PDF path are
suppressed for this method. Next opens the saved-content viewer. Both layouts,
source restoration, text edits and one comment per page are connected.

An explicit lookup sends only the municipality name to the GSI address-search
service; it never sends names or birth dates. Results require a user selection
and coordinate confirmation; manual correction is available. The service is
bounded by method/authentication, query alphabet/length, timeout, response size,
JP coordinate envelope and candidate count. Failure retains inputs and invents
no default location. Representative coordinates are not a claim of exact birth
coordinates. The official endpoint was checked with a public municipality query:
`https://msearch.gsi.go.jp/address-search/AddressSearch`.

Save, restore/reset, canonical recalculation, completion and detail reads include
the method input. The reference day is locked after save. The preview derives
owner identity and plan from the server, not browser assertions; Free gets
AST-01/02/03/08, Pro gets all 16 definitions. Late responses, replaced forms and
concurrent edits cannot overwrite another reading. Modal focus excludes hidden
source links, supports Escape and returns focus to the opening control.

Source-bound edit IDs include effective birth inputs, identity, reference day
and context. Old-source edits remain inactive rather than moving to another
configuration. Compact per-source manifests retain creation-time copy versions
and segment IDs across A→B→A and plan filtering. Superseded registered records
are retained by the generator in controlled history; reusing a version with
changed text is rejected. Saved originals must match that controlled history,
so imported arbitrary text cannot impersonate registered copy. Preview/save/
completion use server-owned prior manifests. Completion freezes actual text,
comments and figure values independently of later registry lookups.

Full annual drafts can be several megabytes. The existing owner-scoped chunk
archive now also handles Western astrology; row-size safety, immutable chunks,
digest/decompression bounds and raw-storage CAS remain shared. No migration or
new credential is needed. The existing 16 MiB payload bound and metadata ceiling
remain explicit; overflow fails without deleting prior content. Unreferenced
archive-revision garbage collection is still not implemented.

## Verification and limits

- The 16 pages, prescribed frame counts, all source references and both render
  layouts; all ten-body distributions and partial-input states.
- Analytic narrow grazing, retrograde double pass, 360° wrap, leap-year clamp,
  year-range refusal; fresh astronomical exact-angle residual checks.
- Server-owned Free/Pro filtering and foreign-session refusal; municipality-only
  lookup authorization and sanitized results.
- Actual modal/form and patched bundle handlers: source-bound edits, original
  restoration, close/reopen, comments, late/detached responses, focus, reset and
  deep capture. Old estimators are not invoked.
- Real SQLite with a simulated D1 2 MB row ceiling: full 16-page annual draft,
  edit/comment save, completion and exact replay, next draft, owner isolation,
  report detail, reference lock and concurrent 201/409 CAS.
- Registry-update simulation checks retained original/edit keys and rejects
  fabricated originals; A→B→A and Free filtering retain prior Pro originals.

The full package suite and production build passed. Two-axis review identified
and resolved active-draft original-version retention; the subsequent review
reported no remaining mandatory finding. The final targeted suite also checks
the normalized source identity used after that fix.

Independent event searches across the entire supported century range, specialist
copy review, measured A4 pagination and actual paid-Pro human acceptance are not
claimed. This increment provides draft screen replay; the separate all-method
Japanese PDF replay workstream and Tarot's 13-page connection remain open.
