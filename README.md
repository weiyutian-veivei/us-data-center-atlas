# U.S. Data Center Atlas

Two interactive maps and a methods page, built for the DPI 851M midterm (Harvard Kennedy School) by Weiyu Tian with Claude.

1. **Operating data centers** — every site FracTracker Alliance marks as "Operating".
2. **Local restrictions** — local moratoria, bans and zoning rules that have passed, from the Data Center Policy Database.
3. **Backlash next door** — whether places that restricted data centers had a proposal logged within 25 miles first, compared with ordinary U.S. towns. A simpler version of the instructor's analysis.
4. **How Claude built this site** — sources, rules, cleaning decisions, checks, prompts and limits.

## Sources

- FracTracker Alliance, *Data Centers Identified by FracTracker Alliance*. https://www.fractracker.org/data-centers/
- Bridges, L., et al. (2026). *The Data Center Policy Database*. https://doi.org/10.17613/PVSTG-4A775 — https://www.datacenterpolicy.com/
- GeoNames (CC BY 4.0), U.S. populated places and townships, for town coordinates in section 3. https://www.geonames.org/
- Base map: U.S. Census Bureau boundaries via us-atlas 3.

Snapshot dates and file names are in `data/snapshot.json`. FracTracker retains rights in its data; see its terms before reusing `data/raw/fractracker_*.csv`.

## Layout

```
index.html              the page
assets/                 style.css, app.js (maps, tables), howto.js + prompts.js (methods page), vendor/d3.min.js
data/raw/               the two source files exactly as downloaded
data/geo/               county base map
data/manual/            county_overrides.csv: hand placements, each with a reason
data/site/              files the page reads (written by the build)
data/charts/            CSVs behind the Datawrapper and Flourish charts (written by the build)
data/clean/             cleaned tables for checking by hand (written by the build)
docs/VALIDATION.md      data checks (written by the build)
scripts/build.mjs       raw CSVs -> everything above
scripts/build_backlash.mjs   section 3: distances, links and the town comparison
scripts/verify.py       independent recount; fails on any mismatch
scripts/verify_backlash.py   independent recount of section 3
scripts/prepare_geonames.py  cuts the GeoNames download to data/geo/geonames_us_places.tsv.gz
scripts/fetch_fractracker.mjs   downloads a fresh FracTracker CSV
```

## Rebuild

```
npm install
npm run build      # build.mjs, then build_backlash.mjs
npm run verify     # verify.py, then verify_backlash.py
npm run serve      # then open http://localhost:8000
```

No number on the site is typed by hand. The page reads `data/site/stats.json`, which the build writes from the raw files.

## Update the data

1. `npm run fetch` saves today's FracTracker sheet into `data/raw/`.
2. Download the policy CSV by hand from https://www.datacenterpolicy.com/database ("Download full dataset (CSV)") into `data/raw/policies_YYYY-MM-DD.csv`. The site has no public download address.
3. Edit `data/snapshot.json` (two file names and the date).
4. `npm run build && npm run verify`, then read `docs/VALIDATION.md`. Add a line to `data/manual/county_overrides.csv` for any locality that could not be placed.
5. Upload the two files in `data/charts/` to the Datawrapper and Flourish charts, republish them, commit and push.

There are no API keys or passwords in this repository; both sources are public.
