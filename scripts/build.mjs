// Build every data file the site reads, from the two raw snapshots.
// Usage: node scripts/build.mjs
// Nothing on the site is typed by hand: maps, tables, chart CSVs and the numbers
// in the text all come from the files this script writes.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { geoAlbersUsa, geoPath } from 'd3-geo';
import { readCsv, toCsv, count, sortDesc, STATES, stateByAbbr, stateByName, stateByFips, topoFeatures, normCounty } from './lib.mjs';

const snap = JSON.parse(readFileSync('data/snapshot.json', 'utf8'));
const AS_OF = snap.retrieved; // every "expired" / "partial year" judgement uses this date
const problems = []; // everything the checks find; written to docs/VALIDATION.md
const note = (dataset, check, result, detail = '') => problems.push({ dataset, check, result, detail });
['data/site', 'data/charts', 'data/clean', 'docs'].forEach((d) => mkdirSync(d, { recursive: true }));

/* ------------------------------------------------------------------ base map */
const topo = JSON.parse(readFileSync(snap.basemap.file, 'utf8'));
const projection = geoAlbersUsa().scale(1300).translate([487.5, 305]); // 975 x 610 canvas
const path = geoPath(projection).digits(1);
const inScope = (fips) => !!stateByFips[fips.slice(0, 2)];
const countyFeatures = topoFeatures(topo, 'counties').filter((f) => inScope(f.id));
const stateFeatures = topoFeatures(topo, 'states').filter((f) => inScope(f.id));
const counties = countyFeatures.map((f) => ({ id: f.id, name: f.properties.name, d: path(f) })).filter((c) => c.d);
const countyName = Object.fromEntries(counties.map((c) => [c.id, c.name]));
writeFileSync('data/site/basemap.json', JSON.stringify({
  width: 975, height: 610,
  states: stateFeatures.map((f) => ({ id: f.id, abbr: stateByFips[f.id].abbr, name: f.properties.name, d: path(f), c: path.centroid(f).map((v) => +v.toFixed(1)) })),
  counties,
}));
const countyIndex = {};
for (const c of counties) (countyIndex[c.id.slice(0, 2) + '|' + normCounty(c.name)] ||= []).push(c.id);

/* --------------------------------------------------------- operating data centers */
const fracAll = readCsv(snap.fractracker.file);
note('FracTracker', 'Rows in the snapshot', String(fracAll.length));
note('FracTracker', 'Rows by status', sortDesc(count(fracAll, 'status')).map(([k, v]) => `${k || '(blank)'}: ${v}`).join('; '));

const untrimmed = fracAll.filter((r) => r.state !== r.state.trim());
note('FracTracker', 'State codes with stray spaces (trimmed before use)', String(untrimmed.length), [...new Set(untrimmed.map((r) => JSON.stringify(r.state)))].join(', '));
const badState = fracAll.filter((r) => !stateByAbbr[r.state.trim()]);
note('FracTracker', 'Rows whose state is not a U.S. state or DC', String(badState.length), [...new Set(badState.map((r) => r.state))].join(', '));
const isDate = (s) => /^\d{2}\/\d{2}\/\d{4}$/.test(s);
const iso = (s) => (isDate(s) ? `${s.slice(6)}-${s.slice(0, 2)}-${s.slice(3, 5)}` : null);
note('FracTracker', 'Rows with a missing or malformed date_created', String(fracAll.filter((r) => !isDate(r.date_created)).length), fracAll.filter((r) => !isDate(r.date_created)).map((r) => r.facility_name).join('; '));
const lastFrac = fracAll.map((r) => iso(r.date_updated) || iso(r.date_created)).filter(Boolean).sort().pop();

// Inclusion rule (instructor's prompt 13): status is exactly "Operating", every location-confidence level.
const SIZE = {
  'Small (0-10 MW)': { key: 'small', rank: 1 }, 'Medium (11-50 MW)': { key: 'medium', rank: 2 }, 'Large (51-99 MW)': { key: 'large', rank: 3 },
  'Hyperscale (100-999 MW)': { key: 'hyperscale', rank: 4 }, 'Mega campus (>1,000 MW)': { key: 'mega', rank: 5 }, Unknown: { key: 'unknown', rank: 0 },
};
const parseMw = (s) => {
  const t = s.trim();
  if (!t) return { kind: 'none', value: null };
  if (/^[\d,]*\.?\d+$/.test(t)) return { kind: 'single', value: +t.replace(/,/g, '') };
  if (/^[\d,.]+\s*[-–]\s*[\d,.]+$/.test(t)) return { kind: 'range', value: null };
  return { kind: 'other', value: null };
};
const operatingRaw = fracAll.map((r, i) => ({ r, line: i + 2 })).filter(({ r }) => r.status === 'Operating');
const facilities = [];
const dropped = [];
for (const { r, line } of operatingRaw) {
  const st = stateByAbbr[r.state.trim()];
  const lat = +r.lat, lon = +r.long;
  const xy = r.lat !== '' && r.long !== '' && isFinite(lat) && isFinite(lon) ? projection([lon, lat]) : null;
  if (!st || !xy) { dropped.push(`${r.facility_name} (line ${line})`); continue; }
  if (!SIZE[r.sizerank]) note('FracTracker', 'Unrecognised size class', r.sizerank, r.facility_name);
  const mw = parseMw(r.mw);
  const links = [];
  if (r.community_group_website_1) links.push({ label: 'Community group', url: r.community_group_website_1 });
  if (r.community_group_website_2) links.push({ label: 'Community group', url: r.community_group_website_2 });
  if (r.petition_url) links.push({ label: 'Petition', url: r.petition_url });
  const sources = [];
  for (let k = 1; k <= 8; k++) if (/^https?:\/\//.test(r[`info_source_${k}`])) sources.push(r[`info_source_${k}`]);
  facilities.push({
    id: line, name: r.facility_name.trim(), operator: r.operator_name.trim(), tenant: r.tenant.trim(), purpose: r.purpose.trim(),
    address: r.address.trim(), city: r.city.trim(), county: r.county.trim(), state: st.abbr, lat, lon,
    x: +xy[0].toFixed(1), y: +xy[1].toFixed(1),
    size: (SIZE[r.sizerank] || SIZE.Unknown).key, sizeLabel: r.sizerank, mw: mw.value, mwKind: mw.kind, mwText: r.mw.trim(),
    confidence: r.location_confidence, uncertain: r.location_confidence !== 'High',
    pushback: r.community_pushback === 'Yes', pushbackRaw: r.community_pushback, resistance: r.resistance_status.trim(), advocacy: r.advocacy_information.trim(),
    links, sources, created: iso(r.date_created), updated: iso(r.date_updated),
  });
}
note('FracTracker', 'Operating rows (status = "Operating")', String(operatingRaw.length));
note('FracTracker', 'Operating rows dropped for a missing state or unmappable coordinates', String(dropped.length), dropped.join('; '));
const outOfBox = facilities.filter((f) => f.lat < 17 || f.lat > 72 || f.lon > -64 || f.lon < -180);
note('FracTracker', 'Operating sites with coordinates outside the U.S. bounding box', String(outOfBox.length), outOfBox.map((f) => f.name).join('; '));
const byCoord = {};
for (const f of facilities) (byCoord[`${f.lat},${f.lon}`] ||= []).push(f.name);
const shared = Object.values(byCoord).filter((v) => v.length > 1);
note('FracTracker', 'Coordinates shared by more than one operating site (kept: different facilities at one address)', `${shared.length} locations, ${shared.reduce((a, v) => a + v.length, 0)} sites`, shared.map((v) => v.join(' / ')).join('; '));
const dupKey = count(facilities, (f) => `${f.name}|${f.lat}|${f.lon}`);
note('FracTracker', 'Exact duplicates among operating sites (same name and coordinates)', String(Object.values(dupKey).filter((v) => v > 1).length));
note('FracTracker', 'Operating sites by location confidence', sortDesc(count(facilities, 'confidence')).map(([k, v]) => `${k}: ${v}`).join('; '));
note('FracTracker', 'Operating sites by size class', sortDesc(count(facilities, 'sizeLabel')).map(([k, v]) => `${k}: ${v}`).join('; '));
note('FracTracker', 'Operating sites by community_pushback value', sortDesc(count(facilities, (f) => f.pushbackRaw || '(blank)')).map(([k, v]) => `${k}: ${v}`).join('; '));
note('FracTracker', 'Operating sites by capacity field', sortDesc(count(facilities, 'mwKind')).map(([k, v]) => `${({ single: 'single value', range: 'range (excluded from totals)', none: 'blank', other: 'unparsed' })[k]}: ${v}`).join('; '));

const sum = (a) => a.reduce((x, y) => x + y, 0);
const topOperator = (rows) => {
  const c = sortDesc(count(rows.filter((f) => f.operator), 'operator'));
  return c.length ? { name: c[0][0], n: c[0][1] } : null;
};
const opStates = STATES.map((s) => {
  const rows = facilities.filter((f) => f.state === s.abbr);
  const withMw = rows.filter((f) => f.mwKind === 'single');
  return {
    abbr: s.abbr, name: s.name, facilities: rows.length,
    hyperMega: rows.filter((f) => f.size === 'hyperscale' || f.size === 'mega').length,
    withMw: withMw.length, mw: +sum(withMw.map((f) => f.mw)).toFixed(1),
    pushback: rows.filter((f) => f.pushback).length, topOperator: topOperator(rows),
  };
});
const withMwAll = facilities.filter((f) => f.mwKind === 'single');
const opStats = {
  total: facilities.length, allRows: fracAll.length,
  states: opStates.filter((s) => s.facilities > 0).length,
  statesWithNone: opStates.filter((s) => s.facilities === 0).map((s) => s.name),
  statesWithOne: opStates.filter((s) => s.facilities === 1).map((s) => s.name),
  pushback: facilities.filter((f) => f.pushback).length,
  pushbackUnknown: facilities.filter((f) => !f.pushback).length,
  uncertain: facilities.filter((f) => f.uncertain).length,
  hyperMega: facilities.filter((f) => f.size === 'hyperscale' || f.size === 'mega').length,
  sizeUnknown: facilities.filter((f) => f.size === 'unknown').length,
  bySize: count(facilities, 'size'),
  withMw: withMwAll.length, mw: +sum(withMwAll.map((f) => f.mw)).toFixed(1),
  mwRange: facilities.filter((f) => f.mwKind === 'range').length, mwNone: facilities.filter((f) => f.mwKind === 'none').length,
  top: [...opStates].sort((a, b) => b.facilities - a.facilities).slice(0, 3).map((s) => ({ name: s.name, abbr: s.abbr, facilities: s.facilities, withMw: s.withMw, mw: s.mw })),
  createdByMonth: sortDesc(count(facilities, (f) => (f.created || '').slice(0, 7))).slice(0, 3).map(([month, n]) => ({ month, n })),
  latestRecord: lastFrac,
};

/* ------------------------------------------------------------- local restrictions */
const polAll = readCsv(snap.policies.file);
note('Policy Database', 'Rows in the snapshot', String(polAll.length));
note('Policy Database', 'Rows by level of government', sortDesc(count(polAll, 'level_of_government')).map(([k, v]) => `${k}: ${v}`).join('; '));
const localAll = polAll.filter((p) => p.level_of_government === 'Local');
note('Policy Database', 'Local rows by status', sortDesc(count(localAll, (p) => p.status || '(blank)')).map(([k, v]) => `${k}: ${v}`).join('; '));
note('Policy Database', 'Duplicate ids', String(Object.values(count(polAll, 'id')).filter((v) => v > 1).length));

// Inclusion rule (instructor's prompt 2): local policies whose status is Passed or Signed/Enacted.
const KEEP = ['Passed', 'Signed/Enacted'];
const kept = localAll.filter((p) => KEEP.includes(p.status));
const overrides = readCsv('data/manual/county_overrides.csv');
const ovr = Object.fromEntries(overrides.map((o) => [`${o.state_in_source}|${o.locality_in_source}`, o]));
const usedOvr = new Set();

// Policy type. The export has no single type column, only a comma-separated list of mechanisms.
// A policy takes the strongest action among its mechanisms: ban, then moratorium, then zoning and other rules.
const TYPE_LABEL = { ban: 'Ban', moratorium: 'Moratorium', zoning: 'Zoning & other rules' };
// Exception: a row tagged both ban and moratorium that lists a moratorium end date is a temporary pause, so it counts as a moratorium.
const classify = (mech, hasEnd) => {
  const m = mech.toLowerCase();
  const has = { ban: /\bban\b/.test(m), moratorium: /moratorium/.test(m) };
  const labels = mech.split(/[,/]/).map((s) => s.trim()).filter(Boolean);
  const other = labels.filter((l) => !/\bban\b|moratorium/i.test(l));
  const type = has.ban && !(has.moratorium && hasEnd) ? 'ban' : has.moratorium ? 'moratorium' : 'zoning';
  return { type, mixed: (has.ban ? 1 : 0) + (has.moratorium ? 1 : 0) + (other.length ? 1 : 0) > 1, other };
};
const validDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));

const policies = [];
const unmatched = [];
const corrections = [];
const multiCounty = [];
for (const p of kept) {
  const o = ovr[`${p.state}|${p.locality}`];
  let stateName = p.state.trim();
  let fips = null;
  const segs = p.locality.split(',').map((s) => s.trim());
  const level = segs.length === 1 && /\b(County|Parish|Borough)\b/.test(segs[0]) ? 'county' : 'town';
  if (o) {
    usedOvr.add(`${p.state}|${p.locality}`);
    if (o.corrected_state) stateName = o.corrected_state;
    fips = o.county_fips;
    if (countyName[fips] !== o.county_name_expected) throw new Error(`Override ${p.locality}: base map calls ${fips} "${countyName[fips]}"`);
    corrections.push({ id: p.id, locality: p.locality, stateInSource: p.state, placedIn: `${countyName[fips]}, ${stateName}`, reason: o.reason });
  } else {
    const st = stateByName[stateName];
    const ci = segs.findIndex((s) => /\b(County|Counties|Parish|Borough)\b/.test(s));
    const names = ci < 0 ? [] : segs.length > 2 ? segs.slice(1) : [segs[ci]];
    const hit = st && names.length ? countyIndex[`${st.fips}|${normCounty(names[0])}`] : null;
    // A name such as "Baltimore County" or "Fairfax County" also matches an independent city of the same name; the county has the lower FIPS code.
    if (hit) fips = [...hit].sort()[0];
    if (names.length > 1) multiCounty.push({ id: p.id, locality: p.locality, state: stateName, placedIn: fips ? countyName[fips] : null });
  }
  if (!fips || !stateByName[stateName] || fips.slice(0, 2) !== stateByName[stateName].fips) { unmatched.push(`${p.locality}, ${p.state} (id ${p.id})`); continue; }
  const date = validDate(p.last_action_date) ? p.last_action_date : null;
  const end = validDate(p.end_date_moratorium) ? p.end_date_moratorium : null;
  const cls = classify(p.key_mechanism, !!end);
  policies.push({
    id: +p.id, state: stateByName[stateName].abbr, stateName, locality: p.locality.trim(), level, fips, county: countyName[fips],
    name: p.name.trim(), status: p.status, type: cls.type, mixed: cls.mixed, mechanisms: p.key_mechanism.trim(),
    date, year: date ? +date.slice(0, 4) : null, end, expired: cls.type === 'moratorium' && !!end && end < AS_OF,
    description: p.description.trim().length > 420 ? p.description.trim().slice(0, 417).replace(/\s+\S*$/, '') + '…' : p.description.trim(),
    url: /^https?:\/\//.test(p.source_info) ? p.source_info.trim() : '',
  });
}
const unusedOvr = overrides.filter((o) => !usedOvr.has(`${o.state_in_source}|${o.locality_in_source}`));
note('Policy Database', `Local rows kept (status ${KEEP.join(' or ')})`, String(kept.length));
note('Policy Database', 'Kept rows that could not be placed in a county (dropped from the site)', String(unmatched.length), unmatched.join('; '));
note('Policy Database', 'Kept rows placed with a manual correction (data/manual/county_overrides.csv)', String(corrections.length), corrections.map((c) => `${c.locality}, ${c.stateInSource} → ${c.placedIn}`).join('; '));
note('Policy Database', 'Manual corrections no longer matching any row', String(unusedOvr.length), unusedOvr.map((o) => o.locality_in_source).join('; '));
note('Policy Database', 'Towns listed across several counties (placed in the first county listed)', String(multiCounty.length), [...new Set(multiCounty.map((m) => `${m.locality}, ${m.state} → ${m.placedIn}`))].join('; '));
note('Policy Database', 'Kept rows by type (strongest mechanism)', sortDesc(count(policies, (p) => TYPE_LABEL[p.type])).map(([k, v]) => `${k}: ${v}`).join('; '));
note('Policy Database', 'Kept rows by raw key_mechanism value', sortDesc(count(kept, 'key_mechanism')).map(([k, v]) => `${k}: ${v}`).join('; '));
const noZoning = policies.filter((p) => p.type === 'zoning' && !/zoning|land use|setback/i.test(p.mechanisms));
note('Policy Database', '"Zoning & other rules" rows with no zoning, land-use or setback mechanism', String(noZoning.length), sortDesc(count(noZoning, 'mechanisms')).map(([k, v]) => `${k}: ${v}`).join('; '));
const undated = policies.filter((p) => !p.date);
note('Policy Database', 'Kept rows with no valid last_action_date (left out of the per-year chart only)', String(undated.length), undated.map((p) => `${p.name} (${p.locality}, ${p.state})`).join('; '));
const future = policies.filter((p) => p.date && p.date > AS_OF);
note('Policy Database', 'Kept rows dated after the snapshot date', String(future.length), future.map((p) => `${p.locality} ${p.date}`).join('; '));
const moratoria = policies.filter((p) => p.type === 'moratorium');
note('Policy Database', 'Moratoria with no listed end date (treated as still in force)', String(moratoria.filter((p) => !p.end).length), moratoria.filter((p) => !p.end).map((p) => `${p.locality}, ${p.state}`).join('; '));
note('Policy Database', 'Moratoria whose end date is before their passage date', String(moratoria.filter((p) => p.end && p.date && p.end < p.date).length), moratoria.filter((p) => p.end && p.date && p.end < p.date).map((p) => `${p.locality}, ${p.state}`).join('; '));
const both = policies.filter((p) => /\bban\b/i.test(p.mechanisms) && /moratorium/i.test(p.mechanisms));
note('Policy Database', 'Rows tagged both ban and moratorium', String(both.length), both.map((p) => `${p.locality}, ${p.state}: ${p.end ? 'has an end date, counted as a moratorium' : 'no end date, counted as a ban'}`).join('; '));
note('Policy Database', 'End dates on policies that are not moratoria', String(policies.filter((p) => p.type !== 'moratorium' && p.end).length), policies.filter((p) => p.type !== 'moratorium' && p.end).map((p) => `${p.locality}, ${p.state} (${p.mechanisms})`).join('; '));
note('Policy Database', 'Possible duplicates (same place, name and date)', String(Object.values(count(policies, (p) => `${p.fips}|${p.locality}|${p.name}|${p.date}`)).filter((v) => v > 1).length));

const typeCount = (rows) => ({ ban: rows.filter((p) => p.type === 'ban').length, moratorium: rows.filter((p) => p.type === 'moratorium').length, zoning: rows.filter((p) => p.type === 'zoning').length });
const polStates = STATES.map((s) => {
  const rows = policies.filter((p) => p.state === s.abbr);
  return { abbr: s.abbr, name: s.name, policies: rows.length, counties: new Set(rows.map((p) => p.fips)).size, ...typeCount(rows), expired: rows.filter((p) => p.expired).length };
});
const years = [...new Set(policies.filter((p) => p.year).map((p) => p.year))].sort();
const perYear = [];
for (let y = years[0]; y <= years[years.length - 1]; y++) {
  const rows = policies.filter((p) => p.year === y);
  perYear.push({ year: y, ...typeCount(rows), total: rows.length });
}
const lastPol = policies.map((p) => p.date).filter(Boolean).sort().pop();
const polStats = {
  total: policies.length, allRows: polAll.length, localRows: localAll.length,
  ...typeCount(policies), expired: policies.filter((p) => p.expired).length, mixed: policies.filter((p) => p.mixed).length,
  activeMoratoria: moratoria.filter((p) => !p.expired).length,
  counties: new Set(policies.map((p) => p.fips)).size, states: polStates.filter((s) => s.policies > 0).length,
  statesWithNone: polStates.filter((s) => s.policies === 0).map((s) => s.name),
  townLevel: policies.filter((p) => p.level === 'town').length, countyLevel: policies.filter((p) => p.level === 'county').length,
  undated: undated.length, perYear, firstYear: years[0], lastYear: years[years.length - 1],
  peak: [...perYear].sort((a, b) => b.total - a.total)[0],
  top: [...polStates].sort((a, b) => b.policies - a.policies).slice(0, 3).map((s) => ({ name: s.name, abbr: s.abbr, policies: s.policies })),
  nonZoningOther: noZoning.length, corrections, multiCounty: multiCounty.length, latestRecord: lastPol,
};

/* ----------------------------------------------------------------- write outputs */
writeFileSync('data/site/facilities.json', JSON.stringify(facilities));
writeFileSync('data/site/policies.json', JSON.stringify(policies));
writeFileSync('data/site/stats.json', JSON.stringify({
  asOf: AS_OF, snapshot: snap, typeLabel: TYPE_LABEL,
  operating: opStats, operatingStates: opStates, restrictions: polStats, restrictionStates: polStates, checks: problems,
}, null, 1));

// Chart inputs: both come from the same `policies` array as the map and the tables.
writeFileSync('data/charts/policies_per_year.csv', toCsv(perYear.map((r) => ({ Year: r.year, Moratorium: r.moratorium, Ban: r.ban, 'Zoning & other rules': r.zoning, 'All local actions': r.total })), ['Year', 'Moratorium', 'Ban', 'Zoning & other rules', 'All local actions']));
const treemap = [];
for (const s of polStates) for (const t of ['moratorium', 'ban', 'zoning']) if (s[t]) treemap.push({ State: s.name, 'Policy type': TYPE_LABEL[t], Policies: s[t] });
writeFileSync('data/charts/policies_by_state_type.csv', toCsv(treemap, ['State', 'Policy type', 'Policies']));

// Cleaned tables, for anyone who wants to check the site against a spreadsheet.
writeFileSync('data/clean/operating_sites.csv', toCsv(facilities.map((f) => ({ source_line: f.id, facility_name: f.name, operator: f.operator, city: f.city, county: f.county, state: f.state, lat: f.lat, lon: f.lon, size_class: f.sizeLabel, mw_as_listed: f.mwText, mw_single_value: f.mw ?? '', location_confidence: f.confidence, community_pushback: f.pushbackRaw, date_created: f.created ?? '' })), ['source_line', 'facility_name', 'operator', 'city', 'county', 'state', 'lat', 'lon', 'size_class', 'mw_as_listed', 'mw_single_value', 'location_confidence', 'community_pushback', 'date_created']));
writeFileSync('data/clean/local_policies.csv', toCsv(policies.map((p) => ({ id: p.id, state: p.state, locality: p.locality, county_fips: p.fips, county: p.county, level: p.level, name: p.name, status: p.status, type: TYPE_LABEL[p.type], mechanisms_as_listed: p.mechanisms, last_action_date: p.date ?? '', end_date_moratorium: p.end ?? '', expired_at_snapshot: p.expired ? 'yes' : 'no', source: p.url })), ['id', 'state', 'locality', 'county_fips', 'county', 'level', 'name', 'status', 'type', 'mechanisms_as_listed', 'last_action_date', 'end_date_moratorium', 'expired_at_snapshot', 'source']));

const md = ['# Data validation report', '', `Generated by \`scripts/build.mjs\` from the snapshots retrieved on ${AS_OF}. Do not edit by hand.`, ''];
for (const ds of ['FracTracker', 'Policy Database']) {
  md.push(`## ${ds}`, '', '| Check | Result | Detail |', '|---|---|---|');
  for (const c of problems.filter((p) => p.dataset === ds)) md.push(`| ${c.check} | ${c.result.replace(/\|/g, '/')} | ${c.detail.replace(/\|/g, '/')} |`);
  md.push('');
}
writeFileSync('docs/VALIDATION.md', md.join('\n'));

console.log(`operating sites: ${facilities.length} of ${fracAll.length} rows · local policies: ${policies.length} of ${polAll.length} rows · snapshot ${AS_OF}`);
