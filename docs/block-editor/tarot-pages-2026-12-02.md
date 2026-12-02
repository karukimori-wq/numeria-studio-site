# Tarot 13-page draft connection — 2026-12-02

Continues the user's five-workstream request. The user checks after main
deployment. No human acceptance checkbox, specialist/content/asset approval or
formal publication flag is set by this implementation.

## Registered content and adopted page rules

The two recovered user-owned Notion pages are pinned in
`test-fixtures/tarot-source`. The registry generator recovers exactly 242 unique
draft records: 156 upright/reversed card texts and 86 spread/position/purpose
records. It registers short fields once, preserves source URLs/versions and
hashes, rejects content changes reusing a version, and retains superseded
records in controlled history. Runtime does not summarize text with AI.

All 104 combinations of eight spreads and 13 page definitions are tested:
42 supported candidates and 62 unsupported combinations. All required cards of
the original spread must be confirmed; a page showing a subset does not relax
that requirement. Unsupported pages remain visible with a reason. Free's
01/02/05/06 catalog and Pro's 13-definition catalog are server-derived.

Frame counts and copy selection follow the pinned source:

- 01: one spread-reading frame; 02: one full card text per actual position.
- 03: past/present/future (near-future where specified), preserving source IDs.
- 04: two frames and only the seven registered endpoint manifests. Celtic
  contrasts/time/references have distinct legend labels; no scores or causal
  correlation is added.
- 05/06: two purpose frames with their specified card references/short text.
  Problem-solving action does not invent a future or outcome position.
- 07/09: six relationship-position frames; 08: other-feeling/relationship-now.
  Partner identity and required relationship context are explicit inputs.
- 10: five work-choice frames; 11: A/B process/outcome plus one comparison,
  retaining the present card in the figure without creating a sixth frame.
- 12: three actual calendar months, including year rollover; 13: three fixed
  problem/background/action frames. Tarot does not inherit 1901–2100 limits.

Each page has one independent comment. Existing situation/summary/advice/action
and position-note inputs are retained as explicitly separate comment defaults;
blanking a page comment remains blank. Registered system text is never replaced
with a legacy handwritten note or generic fallback card interpretation.

## Card images and figures

The legacy repository has 18 illustrated major-card sets and four suit images
per illustrated set. Those suit images are Aces, not 56 distinct minor cards.
They are not reused as other ranks. This change adds original SVG faces showing
each minor card's rank/court and actual wand/coin/sword/cup symbol. The 12 styles
without illustrated sheets use distinct symbolic faces for all 78 IDs.
The diagram explicitly labels symbolic art; it does not claim detailed scenes
or individual third-party artwork for those cards.

Thirty existing visual-style IDs each resolve exactly 78 distinct card IDs.
Existing major faces are pinned by the adopted 0–XXI index (including VIII
Strength / XI Justice); representative VIII/XI source faces were inspected.
Every runtime face is copied/generated under
`assets/tarot-decks/frozen/<sha256>.<extension>`. URLs and digests are embedded
in figure snapshots. The generator does not remove earlier hashed files, so
completed snapshots keep their original bytes after later source replacement.
All current bindings and every stored hashed file are digest-tested; the build
checks that every referenced URL exists under `dist/assets` with the same hash.
No formal rights/asset approval is inferred from repository presence or hashing.

Shared FIG-SPREAD/CARDS/TIME renderers now display pinned card images. Image
rotation for upright/reversed is independent from layout rotation; Celtic
challenge keeps 90° placement without forcing reversed meaning. A missing style
or image is not replaced by another card. Only local content-addressed image
URLs are accepted. Positions, names, orientations and placement angles also
remain available as text alongside the diagram.

## Save, completion and compatibility

The native Tarot reading screen captures the visual style, relationship kind,
copy edits and page comments. Its registered viewer supports both layouts,
source restoration, keyboard focus, save and explicit completed-content storage.
The old minimal PDF path is suppressed; PDF parity is a separate workstream.

Selection confirmation binds customer, question, date, spread, card IDs,
orientations and purpose. Adding relationship kind changed that payload, so an
exact legacy-key comparison migrates previously confirmed inputs only when all
old input values still match and no new relationship kind was supplied. A changed
card/date/question/customer or newly supplied kind does not inherit confirmation.
TAR-07 without the new required relationship kind remains unavailable.

The server recomputes card input, discards submitted registered/origin fields,
derives Session identity/plan from owned records, and uses only server-held
prior manifests. Edits bind source revision, page/frame/card/copy version.
Changing cards cannot move writing onto another card. A→B→A, plan filtering and
controlled registry updates preserve original text and its edit key. Restoring
an original does not trust a client-supplied arbitrary body.

The reference day locks after save. Existing large-reading chunk storage now
archives Tarot records over 8 KiB, retaining its owner/hash/decompression/CAS
bounds; no migration or credential is added. Completion captures the actual text,
comments and image references. It disables viewer editing while saving and opens
the stored result read-only. Retry/detail/report paths return the same captured
content. The native completion request also supplies the acknowledged draft
version; a competing saved revision causes 409 before completion/counter writes.
Old completed records without a registered snapshot are identified as
old format instead of being regenerated from current texts.

## Verification and remaining work

- 242 text records, all 104 page/spread decisions, prescribed frame counts,
  short/full uses, registered relation endpoints, exact card/position bindings.
- 30×78 image references, per-style unique faces, distinct 56 minor ranks,
  immutable-file digests and production asset paths.
- Reverse/90° separation; real month/year rollover and auxiliary end dates;
  missing cards, duplicate/invalid cards, partner/context/style insufficiency.
- Actual modal and patched native-component handlers: edit/comment retention,
  original restore, source changes, late/unmounted responses, hidden focus,
  completion lock/read-only replay, live-ref saves and old-PDF suppression.
- Server-owned Free/Pro filtering, foreign Session refusal, original version
  update simulation and safe legacy-confirmation migration.
- Real Worker SQL on SQLite with D1's 2 MB row ceiling: Free then Pro, three
  spread completions, edited/original text, pinned images, immutable retry/detail/
  report, owner/reference locks, next draft and concurrent CAS 201/409.

These are development fixtures. Authenticated human acceptance, specialist text/
asset approval, measured A4 pagination and the separate all-method Japanese PDF
replay are not claimed.
