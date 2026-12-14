/* Section 4 text. Numbers are filled in from data/site/stats.json; the prose records what was actually done. */
window.renderHowTo = function ({ S, O, R, K, fmt, day, esc, andList, pct, plural, link }) {
  const $ = (s) => document.querySelector(s);
  const snap = S.snapshot, T = S.typeLabel;
  const noSites = O.statesWithNone.filter((s) => s !== 'District of Columbia');
  const check = (name) => (S.checks.find((c) => c.check.startsWith(name)) || {});

  $('#howSources').innerHTML = `
    <h3>FracTracker Alliance — operating data centers</h3>
    <p>“Data Centers Identified by FracTracker Alliance” is a public Google Sheet behind the map at ${link('https://www.fractracker.org/data-centers/', 'fractracker.org/data-centers')}. The tab “${esc(snap.fractracker.tab)}” was exported as CSV on ${day(S.asOf)}: ${fmt(O.allRows)} rows, the newest dated ${day(O.latestRecord)}. FracTracker’s own README calls it “an in-progress tally of permitted, existing, and proposed data centers”, built mainly from media scans, with public records, permits and crowd-sourced listings added.</p>
    <h3>The Data Center Policy Database — local restrictions</h3>
    <p>Compiled by the DIGS Lab at the University of Virginia (Bridges et al., 2026, ${link('https://doi.org/10.17613/PVSTG-4A775', 'doi.org/10.17613/PVSTG-4A775')}). The full dataset was downloaded with the “Download full dataset (CSV)” button at ${link('https://www.datacenterpolicy.com/database', 'datacenterpolicy.com/database')} on ${day(S.asOf)}: ${fmt(R.allRows)} federal, state and local entries, of which ${fmt(R.localRows)} are local.</p>
    <h3>Base map</h3>
    <p>County and state outlines are U.S. Census Bureau cartographic boundaries as packaged in us-atlas 3 (<code>counties-10m.json</code>), projected with d3’s Albers USA projection at build time.</p>
    <h3>GeoNames — town locations for section 3</h3>
    <p>The U.S. file from ${link('https://download.geonames.org/export/dump/', 'download.geonames.org')} (CC BY 4.0), downloaded ${day(S.asOf)}. <code>scripts/prepare_geonames.py</code> keeps only populated places and townships; that extract is in <code>data/geo/</code>. The full 70 MB download is not kept in the repository.</p>
    <p>Both raw files are kept unchanged in <code>data/raw/</code> in the repository, with the retrieval date in the file name.</p>`;

  $('#howRules').innerHTML = `
    <p>The inclusion rules follow the instructor’s workflow for this assignment.</p>
    <ul>
      <li><b>Operating data centers.</b> A row is kept when its <code>status</code> is exactly “Operating”. All location-confidence levels are kept. That gives ${fmt(O.total)} of ${fmt(O.allRows)} rows; the proposed, permitted, expanding, suspended and cancelled projects are left out.</li>
      <li><b>Dot size</b> is FracTracker’s own size class (<code>sizerank</code>). <b>Orange</b> means its <code>community_pushback</code> field says “Yes”. A <b>dashed outline</b> means location confidence is anything other than “High”.</li>
      <li><b>Reported MW</b> adds up only single capacity values. ${fmt(O.mwRange)} sites give a range (such as “150-400”) and ${fmt(O.mwNone)} give nothing; both are left out, so totals are minimums.</li>
      <li><b>Local restrictions.</b> A row is kept when <code>level_of_government</code> is “Local” and <code>status</code> is “Passed” or “Signed/Enacted”. That gives ${fmt(R.total)} of ${fmt(R.localRows)} local rows.</li>
      <li><b>Policy type.</b> The download has no single type column, only a list of mechanisms per policy. Each policy is filed under the strongest action in its list: ban, then moratorium, then zoning and other rules. A row tagged both ban and moratorium counts as a moratorium if it lists an end date. ${fmt(R.mixed)} policies carry more than one kind of mechanism.</li>
      <li><b>Expired.</b> A moratorium counts as expired when its listed end date is before ${day(S.asOf)}, the retrieval date. A moratorium with no end date is treated as still in force.</li>
      ${K ? `<li><b>Section 3.</b> A “proposal” is any FracTracker project that is not yet an existing facility (${fmt(K.proposals)} rows with a usable date). The ${fmt(R.total)} policies are grouped into ${fmt(K.places)} places. A town action is measured from the town’s GeoNames coordinates (${fmt(K.locatedTown)} places); a county action, or a town that could not be found, from the centre of the county (${fmt(K.locatedCounty)}). A place is “linked” when a proposal within ${K.nearMiles} miles was logged before the place’s first restriction.</li>` : ''}
      <li><b>Placement.</b> ${fmt(R.countyLevel)} policies were passed by a county and ${fmt(R.townLevel)} by a town, city or township. Town actions are drawn on the county that contains them. A county takes the colour of its strongest action.</li>
    </ul>`;

  $('#howCleaning').innerHTML = `
    <p>The raw files are never edited. Every fix lives in the build script or in <code>data/manual/county_overrides.csv</code>, where each one has a written reason.</p>
    <ul>
      <li>State codes with stray spaces in FracTracker (${esc(check('State codes with stray spaces').detail || 'none')}) are trimmed.</li>
      <li>${fmt(R.corrections.length)} policies could not be matched to a county by name and were placed by hand: independent cities and consolidated city-counties that are named without the word “County”, misspelled county names, and two state errors. The full list:</li>
    </ul>
    <div class="tablewrap"><table><thead><tr><th class="l">Locality as listed</th><th class="l">State as listed</th><th class="l">Placed in</th><th class="l">Reason</th></tr></thead>
      <tbody>${R.corrections.map((c) => `<tr><td class="l">${esc(c.locality)}</td><td class="l">${esc(c.stateInSource)}</td><td class="l">${esc(c.placedIn)}</td><td class="l wrapcell">${esc(c.reason)}</td></tr>`).join('')}</tbody></table></div>
    <ul>
      <li>${fmt(R.multiCounty)} policies come from towns the database lists across several counties (for example “Atlanta, Fulton, DeKalb Counties”). Each is drawn once, in the first county listed.</li>
      <li>Where a name fits both a county and an independent city (Baltimore, Fairfax), “County” in the listing selects the county.</li>
      <li>${plural(R.undated, 'kept policy has', 'kept policies have')} no date. It stays on the map and in the treemap but cannot appear in the per-year line chart.</li>
      <li>Sites that share one set of coordinates (${esc(check('Coordinates shared').result || '0')}) are kept: they are different facilities in the same building or campus.</li>
    </ul>`;

  $('#howReliability').innerHTML = `
    <p><b>FracTracker Alliance</b> is an advocacy nonprofit. Its list exists to support communities facing proposals, so it logs proposals more thoroughly than facilities that already run. The evidence is in the data: it shows no operating site in ${andList(noSites.slice(0, 4))} and ${fmt(noSites.length - noSites.slice(0, 4).length)} other states, which cannot be right. ${fmt(O.sizeUnknown)} of ${fmt(O.total)} operating sites (${pct(O.sizeUnknown, O.total)}) have no size class. Community pushback is recorded as “Yes” for ${fmt(O.pushback)} sites and “Unknown” or blank for the rest; unknown is not the same as none. The <code>date_created</code> field is the day a row was typed in, not the day a facility opened: ${fmt(O.createdByMonth[0].n)} operating rows were all added in ${esc(O.createdByMonth[0].month)}. For that reason this site shows no timeline of operating sites.</p>
    <p><b>The Data Center Policy Database</b> is an academic project with a DOI and named authors, and most entries link to a news story or the ordinance itself. It is still hand-compiled, and it shows: a state name is misspelled, several county names are misspelled, and one South Carolina county is filed under Alabama. Local actions are found through news coverage, so places with little local news are probably undercounted. Its categories are broad; ${fmt(R.nonZoningOther)} kept “local policies” are tax exemptions, transmission or noise items with no zoning mechanism.</p>
    <p><b>What the maps can support.</b> Where data centers are known to operate, and where local governments are known to have acted. They cannot support counts of all U.S. data centers, comparisons of states by total capacity, or any claim that a blank county has no data center or no rule.</p>`;

  const rows = S.checks;
  $('#howChecks').innerHTML = `<thead><tr><th class="l">Dataset</th><th class="l">Check</th><th class="l">Result</th><th class="l">Detail</th></tr></thead>
    <tbody>${rows.map((c) => `<tr><td class="l">${esc(c.dataset)}</td><td class="l wrapcell">${esc(c.check)}</td><td class="l wrapcell">${esc(c.result)}</td><td class="l wrapcell">${esc(c.detail.length > 420 ? c.detail.slice(0, 420) + '… (full list in docs/VALIDATION.md)' : c.detail)}</td></tr>`).join('')}</tbody>`;

  $('#howVerify').innerHTML = `
    <ul>
      <li><code>scripts/build.mjs</code> (Node) reads the two raw CSVs and writes every file the site uses: the map data, the two chart CSVs, the cleaned tables and <code>stats.json</code>. Headlines, summary boxes, tables and this page read their numbers from <code>stats.json</code>, so no figure is typed into the HTML.</li>
      <li><code>scripts/verify.py</code> (Python, standard library only) recomputes the same figures from the raw CSVs with separate code and compares them with what the build wrote, including the two chart files. It also re-adds the map data to confirm the tables match the dots and counties. It exits with an error on any mismatch.</li>
      <li><code>scripts/build_backlash.mjs</code> produces section 3, and <code>scripts/verify_backlash.py</code> recomputes its distances, links, waits and the full town comparison from the raw files in separate code.</li>
      <li>Two spot checks against the instructor’s published atlas, which uses the same sources and rules: it also reports ${fmt(O.total)} operating sites and ${fmt(R.total)} local policies, and its Virginia example (${fmt(O.top[0].facilities)} sites, ${fmt(O.top[0].withMw)} with a reported capacity, about ${fmt(O.top[0].mw, 0)} MW) matches this build.</li>
      <li>The Datawrapper and Flourish charts were each made from a CSV written by the build, <code>data/charts/policies_per_year.csv</code> and <code>data/charts/policies_by_state_type.csv</code>, so they share the map’s definitions.</li>
    </ul>`;

  const fill = (html) => (html || '').replace(/\{(corrections|total|badEnd|noStates)\}/g, (m, k) => ({ noStates: fmt(noSites.length), corrections: fmt(R.corrections.length), total: fmt(R.total), badEnd: esc(check('Moratoria whose end date is before').result || '0') }[k]));
  $('#howPrompts').innerHTML = fill(window.HOW_PROMPTS);
  $('#howUpdate').innerHTML = `
    <ol>
      <li>Run <code>node scripts/fetch_fractracker.mjs</code>. It downloads the FracTracker sheet as CSV into <code>data/raw/</code> with today’s date.</li>
      <li>Open ${link('https://www.datacenterpolicy.com/database', 'datacenterpolicy.com/database')}, click “Download full dataset (CSV)” and save the file as <code>data/raw/policies_YYYY-MM-DD.csv</code>. This step is manual: the site offers no public download address.</li>
      <li>Point <code>data/snapshot.json</code> at the two new files and set the retrieval date.</li>
      <li>Only if the town list should be refreshed: download <code>US.zip</code> from GeoNames and run <code>python3 scripts/prepare_geonames.py US.zip</code>.</li>
      <li>Run <code>npm run build</code>, then <code>npm run verify</code>. Read <code>docs/VALIDATION.md</code>: new localities that cannot be placed in a county are listed there and need a line in <code>data/manual/county_overrides.csv</code>.</li>
      <li>Re-upload the two chart CSVs to Datawrapper and Flourish and republish, then commit and push. GitHub Pages serves the new version.</li>
    </ol>
    <p>No API key or password is stored in the repository. Both sources are public and need no login.</p>`;
  $('#howKnown').innerHTML = fill(window.HOW_KNOWN);
};
