# Western astrology calculation increment — 2026-12-01

This increment implements exact-time natal positions/houses and two-person
synastry/composite data as prerequisites for the user's 16-page connection.
It does not yet connect the application screen, persistence or annual events.
No page availability, specialist approval or human acceptance marks change.

## Implemented

- Pinned Astronomy Engine 2.1.19, GeoVector(body,time,true) → Ecliptic:
  apparent geocentric true ecliptic/equinox of date, tropical ten bodies.
- Explicit confirmed Japanese birth clocks use the existing historical clock
  normalizer. Missing place does not fabricate Tokyo; planets remain available
  and axes/houses remain unavailable. Unknown time retains its actual UTC
  interval and currently withholds the chart; interval-stable signs are pending.
- Placidus is independently implemented from temporal semi-arcs. Intermediate
  cusps converge with a checked residual and ordered circular spans. ASC/MC use
  true sidereal time/obliquity. There is no fallback to another house system.
- A location carries municipality, confirmed JP coordinates and source inputs;
  municipal coordinate lookup/UI remains pending. The numeric JP envelope is
  an input sanity bound, not geographic proof of membership in a municipality.
- House membership is cusp-inclusive / following-cusp-exclusive in longitude,
  deliberately following the user's rule rather than mundane latitude position.
- Ten-body one-vote element/modality counts exclude axes and preserve zeroes.
- Natal and cross-chart aspects use the adopted existing five-angle/orb rules.
  Endpoint person/chart/body references retain their direction. No axis pairs.
- Corresponding short-arc composite planets reject exactly opposing ambiguity.
  Optional midpoint cusps/axes are retained only as one ordered coherent circle;
  the resulting houses are explicitly midpoint houses, not natal Placidus.
- 308 user-owned registered draft records were recovered from the three Notion
  source pages, with pinned source hashes, original versions and registered
  short fields. All records remain draft and release-disabled.

## Numerical references and validation

Primary definition reference: [Swiss Ephemeris house documentation](https://www.astro.com/swisseph/swisseph.htm?lang=r&nho2=14).
API reference: [Astronomy Engine](https://github.com/cosinekitty/astronomy/blob/master/source/js/README.md),
with the inspected installed 2.1.19 source controlling the implementation.

Thirty synthetic Placidus cases combine five JP-range latitudes with six ARMC
values, including the 0/360 wrap. Independent numerical outputs were generated
offline with Swiss Ephemeris 2.10.03 through pyswisseph 2.10.3.2 in `/tmp` only.
No Swiss source, binary, runtime dependency or purchased contract is included.
The stored fixture contains numerical outputs and attribution. Maximum observed
cusp difference is below 0.000000006 degrees with identical ARMC/obliquity.
This validates semi-arc geometry, not an independent ephemeris/sidereal-time
comparison for all supported dates or formal astrological approval.

Five additional dated synthetic charts span 1901/1948/2000/2026/2100. Planet
longitude/latitude are compared with the independent Moshier calculation at the
identical adopted TT instant (one arcminute tolerance); dated cusps use a two
arcsecond tolerance. Raw UTC outputs are retained too: the two engines use
different delta-T predictions, causing a 0.0193-degree Moon difference in 2100.
That difference is not silently absorbed into a looser planetary tolerance.
At matched TT, the maximum observed longitude difference is 0.00463 degrees;
dated-cusp maximum difference is 0.000453 degrees. These limited checks do not
replace the specified JPL reference coverage or a full-range regression.

`verify-astrology-calculation.mjs` checks those numerical references, every cusp
boundary, count denominators, invalid reference dates, missing place/time,
historical DST gaps, endpoint direction, composite ambiguity and text coverage.
The full existing package test suite and production build passed. Spec and
standards reviewers found no blocking finding in this limited increment.

## Still required

Unknown-time interval-stable results; independently compared planetary positions
and dated chart axes; fixed-year transit entry/exact/exit events including
retrograde repeats; all 16 page/frame/figure selectors; municipal input and
save/restore UI; plan/owner-bound preview; immutable completed content; shared
screen/PDF replay. The overall Tarot and PDF workstreams also remain open.
