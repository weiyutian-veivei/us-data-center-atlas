// Section 3, "Backlash next door": do local restrictions follow nearby data center proposals?
// Usage: node scripts/build_backlash.mjs   (run scripts/build.mjs first)
// Writes data/site/backlash.json. Every figure on the section-3 page comes from that file.
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { geoAlbersUsa, geoCentroid } from 'd3-geo';
import { tsvParse } from 'd3-dsv';
import { readCsv, count, sortDesc, stateByAbbr, stateByFips, topoFeatures } from './lib.mjs';

const snap = JSON.parse(readFileSync('data/snapshot.json', 'utf8'));
const policies = JSON.parse(readFileSync('data/site/policies.json', 'utf8'));
const projection = geoAlbersUsa().scale(1300).translate([487.5, 305]);
const NEAR = 25; // miles: "next door"
const BANDS = [[0, 25, 'Under 25 miles'], [25, 50, '25–50 miles'], [50, 100, '50–100 miles'], [100, Infinity, '100 miles or more, or none']];
const band = (d) => (d >= 100 ? 3 : BANDS.findIndex(([lo, hi]) => d >= lo && d < hi)); // no earlier proposal at all counts as the last band
const RAD = Math.PI / 180;
const miles = (la1, lo1, la2, lo2) => {
  const a = Math.sin(((la2 - la1) * RAD) / 2) ** 2 + Math.cos(la1 * RAD) * Math.cos(la2 * RAD) * Math.sin(((lo2 - lo1) * RAD) / 2) ** 2;
  return 3958.7613 * 2 * Math.asin(Math.sqrt(a));
};
const dayNum = (iso) => Math.round(Date.parse(iso + 'T00:00:00Z') / 86400000);
const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null; };
const notes = [];

/* ---------------------------------------------------------------- proposals */
// A proposal is any FracTracker project that is not an existing facility: proposed, pre-proposal,
// approved or under construction, suspended or cancelled. "Operating" and "Expanding" rows are existing sites.
const PROPOSAL_STATUS = ['Proposed', 'Pre-proposal', 'Approved/Permitted/Under construction', 'Suspended', 'Cancelled'];
const frac = readCsv(snap.fractracker.file);
const isoDate = (s) => (/^\d{2}\/\d{2}\/\d{4}$/.test(s) ? `${s.slice(6)}-${s.slice(0, 2)}-${s.slice(3, 5)}` : null);
const candidates = frac.map((r, i) => ({ r, line: i + 2 })).filter(({ r }) => PROPOSAL_STATUS.includes(r.status));
const proposals = [];
let noDate = 0, noPlace = 0;
for (const { r, line } of candidates) {
  const lat = +r.lat, lon = +r.long, created = isoDate(r.date_created), st = stateByAbbr[r.state.trim()];
  if (!created) { noDate++; continue; }
  if (r.lat === '' || r.long === '' || !isFinite(lat) || !isFinite(lon) || !st) { noPlace++; continue; }
  const xy = projection([lon, lat]);
  proposals.push({ id: line, name: r.facility_name.trim(), city: r.city.trim(), state: st.abbr, status: r.status, lat, lon, created, day: dayNum(created), x: xy ? +xy[0].toFixed(1) : null, y: xy ? +xy[1].toFixed(1) : null });
}
proposals.sort((a, b) => a.day - b.day || a.id - b.id);
const firstLogged = proposals[0].created;

/* ------------------------------------------------- where each restriction happened */
const topo = JSON.parse(readFileSync(snap.basemap.file, 'utf8'));
const countyCentre = Object.fromEntries(topoFeatures(topo, 'counties').map((f) => [f.id, geoCentroid(f)]));
const geo = tsvParse(gunzipSync(readFileSync('data/geo/geonames_us_places.tsv.gz')).toString('utf8'));
const normTown = (s) => s.toLowerCase().replace(/\b(charter township|township|town|city|village|borough|municipality|of|the)\b/g, ' ').replace(/\bsaint\b/g, 'st').replace(/\bmount\b/g, 'mt').replace(/[.'’-]/g, ' ').replace(/\s+/g, ' ').trim();
const geoIndex = new Map();
const towns = []; // comparison set: populated places with a listed population
for (const g of geo) {
  if (!stateByAbbr[g.state]) continue;
  const rec = { name: g.name, lat: +g.lat, lon: +g.lon, cls: g.feature_class, code: g.feature_code, state: g.state, county: g.county_fips3, pop: +g.population || 0 };
  const key = `${g.state}|${normTown(g.asciiname)}`;
  if (!geoIndex.has(key)) geoIndex.set(key, []);
  geoIndex.get(key).push(rec);
  if (rec.cls === 'P' && rec.pop > 0) towns.push(rec);
}
const typeRank = { ban: 3, moratorium: 2, zoning: 1 };
const groups = new Map();
for (const p of policies) {
  const key = `${p.state}|${p.locality}`;
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(p);
}
const places = [];
for (const [key, rows] of groups) {
  const p0 = rows[0];
  const dated = rows.filter((p) => p.date).sort((a, b) => a.date.localeCompare(b.date));
  const type = [...rows].sort((a, b) => typeRank[b.type] - typeRank[a.type])[0].type;
  let lat, lon, located = 'county centre', matched = '';
  if (p0.level === 'town') {
    const townName = p0.locality.split(',')[0].trim();
    const cands = geoIndex.get(`${p0.state}|${normTown(townName)}`) || [];
    const inCounty = cands.filter((c) => c.county === p0.fips.slice(2));
    const pick = inCounty.filter((c) => c.cls === 'P').sort((a, b) => b.pop - a.pop)[0]
      || inCounty.filter((c) => c.code === 'ADM3')[0]
      || (cands.filter((c) => c.cls === 'P').length === 1 ? cands.filter((c) => c.cls === 'P')[0] : null);
    if (pick) { lat = pick.lat; lon = pick.lon; located = 'town'; matched = pick.name; }
  }
  if (lat === undefined) { [lon, lat] = countyCentre[p0.fips]; }
  const xy = projection([lon, lat]);
  places.push({
    key, name: p0.locality, state: p0.state, fips: p0.fips, level: p0.level, located, matched, lat: +lat.toFixed(5), lon: +lon.toFixed(5),
    x: xy ? +xy[0].toFixed(1) : null, y: xy ? +xy[1].toFixed(1) : null,
    type, policies: rows.length, policyIds: rows.map((p) => p.id), date: dated.length ? dated[0].date : null,
  });
}

/* ------------------------------------------------------ distance and timing per place */
for (const pl of places) {
  if (!pl.date) continue;
  const d0 = dayNum(pl.date);
  let nearest = null, nearestMi = Infinity, first = null, anyTime = Infinity;
  for (const pr of proposals) {
    const mi = miles(pl.lat, pl.lon, pr.lat, pr.lon);
    if (mi < anyTime) anyTime = mi;
    if (pr.day >= d0) continue; // only proposals logged before the restriction passed
    if (mi < nearestMi) { nearestMi = mi; nearest = pr; }
    if (mi <= NEAR && !first) first = pr; // proposals are sorted by date, so this is the earliest one nearby
  }
  pl.nearestPriorMiles = nearest ? +nearestMi.toFixed(1) : null;
  pl.band = band(nearest ? nearestMi : Infinity);
  pl.nearAnyTime = anyTime < NEAR;
  if (nearest && nearestMi < NEAR) {
    pl.link = { proposal: nearest.id, miles: +nearestMi.toFixed(1), firstNearby: first.id, gapDays: d0 - first.day };
  }
}
const dated = places.filter((p) => p.date);
const linked = dated.filter((p) => p.link);

/* --------------------------------------------- comparison: ordinary towns on the same dates */
// For every comparison town, on each date a restriction place first acted, find the distance to the
// nearest proposal already logged. No random sampling: every town is used on every such date.
const dates = [...new Set(dated.map((p) => dayNum(p.date)))].sort((a, b) => a - b);
const dateIndex = new Map(dates.map((d, i) => [d, i]));
const stateList = [...new Set(towns.map((t) => t.state))].sort();
const stIdx = Object.fromEntries(stateList.map((s, i) => [s, i]));
const tally = dates.map(() => stateList.map(() => [0, 0, 0, 0]));
const townsPerState = stateList.map(() => 0);
for (const t of towns) {
  const near = [];
  for (const pr of proposals) {
    if (Math.abs(pr.lat - t.lat) > 1.5) continue; // 100 miles is under 1.5 degrees of latitude
    const mi = miles(t.lat, t.lon, pr.lat, pr.lon);
    if (mi < 100) near.push([pr.day, mi]);
  }
  // proposals are date-sorted, so walk the dates once, carrying the running minimum distance
  let k = 0, best = Infinity;
  const s = stIdx[t.state];
  townsPerState[s]++;
  for (let i = 0; i < dates.length; i++) {
    while (k < near.length && near[k][0] < dates[i]) { if (near[k][1] < best) best = near[k][1]; k++; }
    tally[i][s][band(best)]++;
  }
}
const totalTowns = towns.length;
const natl = [0, 0, 0, 0], matchedBase = [0, 0, 0, 0];
let matchedN = 0;
for (const pl of dated) {
  const i = dateIndex.get(dayNum(pl.date));
  for (let b = 0; b < 4; b++) natl[b] += tally[i].reduce((a, st) => a + st[b], 0) / totalTowns;
  const s = stIdx[pl.state];
  if (s !== undefined && townsPerState[s]) { matchedN++; for (let b = 0; b < 4; b++) matchedBase[b] += tally[i][s][b] / townsPerState[s]; }
}
const share = (n, d) => (d ? +(100 * n / d).toFixed(1) : null);
const observed = BANDS.map((_, b) => dated.filter((p) => p.band === b).length);
const wilson = (k, n) => { const z = 1.96, ph = k / n, den = 1 + z * z / n, c = ph + z * z / (2 * n), h = z * Math.sqrt(ph * (1 - ph) / n + z * z / (4 * n * n)); return [+(100 * (c - h) / den).toFixed(1), +(100 * (c + h) / den).toFixed(1)]; };

// Sensitivity: the same test using only rows whose status is exactly "Proposed".
const strict = proposals.filter((p) => p.status === 'Proposed');
const strictLinked = dated.filter((pl) => { const d0 = dayNum(pl.date); return strict.some((pr) => pr.day < d0 && miles(pl.lat, pl.lon, pr.lat, pr.lon) < NEAR); }).length;
// Sensitivity: only places that acted after FracTracker began logging, when a prior proposal was possible at all.
const afterStart = dated.filter((p) => p.date > firstLogged);

const stats = {
  asOf: snap.retrieved, nearMiles: NEAR,
  proposals: proposals.length, proposalRows: candidates.length, proposalsNoDate: noDate, proposalsNoPlace: noPlace,
  proposalsByStatus: Object.fromEntries(sortDesc(count(proposals, 'status'))), firstLogged,
  policies: policies.length, places: places.length, placesDated: dated.length, placesUndated: places.length - dated.length,
  locatedTown: places.filter((p) => p.located === 'town').length, locatedCounty: places.filter((p) => p.located !== 'town').length,
  townLevelFallback: places.filter((p) => p.level === 'town' && p.located !== 'town').length,
  linked: linked.length, linkedShare: share(linked.length, dated.length), linkedInterval: wilson(linked.length, dated.length),
  nearAnyTime: dated.filter((p) => p.nearAnyTime).length, nearAnyTimeShare: share(dated.filter((p) => p.nearAnyTime).length, dated.length),
  medianGapDays: median(linked.map((p) => p.link.gapDays)), medianLinkMiles: median(linked.map((p) => p.link.miles)),
  comparisonTowns: totalTowns,
  bands: BANDS.map(([, , label], b) => ({ label, places: observed[b], share: share(observed[b], dated.length), towns: +(100 * natl[b] / dated.length).toFixed(1), townsSameState: +(100 * matchedBase[b] / matchedN).toFixed(1) })),
  strictProposals: strict.length, strictLinked, strictLinkedShare: share(strictLinked, dated.length),
  afterStart: afterStart.length, afterStartLinked: afterStart.filter((p) => p.link).length, afterStartLinkedShare: share(afterStart.filter((p) => p.link).length, afterStart.length),
  linkedByType: Object.fromEntries(['moratorium', 'ban', 'zoning'].map((t) => [t, { places: dated.filter((p) => p.type === t).length, linked: linked.filter((p) => p.type === t).length, share: share(linked.filter((p) => p.type === t).length, dated.filter((p) => p.type === t).length) }])),
};
stats.linkedVsTowns = +(stats.linkedShare - stats.bands[0].towns).toFixed(1);
stats.linkedVsTownsSameState = +(stats.linkedShare - stats.bands[0].townsSameState).toFixed(1);

const used = new Set(linked.flatMap((p) => [p.link.proposal, p.link.firstNearby]));
writeFileSync('data/site/backlash.json', JSON.stringify({
  stats,
  proposals: proposals.filter((p) => p.x !== null).map((p) => ({ id: p.id, name: p.name, city: p.city, state: p.state, status: p.status, created: p.created, x: p.x, y: p.y, lat: p.lat, lon: p.lon, linked: used.has(p.id) })),
  places: places.map(({ key, ...p }) => p),
}));
console.log(`section 3: ${proposals.length} proposals, ${places.length} places (${dated.length} dated), ${linked.length} followed a proposal within ${NEAR} miles (${stats.linkedShare}%); towns ${stats.bands[0].towns}%, same-state towns ${stats.bands[0].townsSameState}%`);
console.log(stats.bands.map((b) => `${b.label}: places ${b.share}% · towns ${b.towns}% · same-state ${b.townsSameState}%`).join('\n'));
console.log(`located: town ${stats.locatedTown}, county centre ${stats.locatedCounty} (town-level fallback ${stats.townLevelFallback}); median gap ${stats.medianGapDays} days; strict ${stats.strictLinkedShare}%; after start ${stats.afterStartLinkedShare}% of ${stats.afterStart}; near any time ${stats.nearAnyTimeShare}%`);
