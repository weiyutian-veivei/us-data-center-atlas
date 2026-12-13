#!/usr/bin/env python3
"""Independent check of every figure the site shows.

Recomputes the statistics from the two raw CSV snapshots with separate code
(Python standard library only) and compares them with what scripts/build.mjs
wrote. Exits with status 1 on any mismatch.

Usage: python3 scripts/verify.py
"""
import csv
import json
import re
import sys
from collections import Counter, defaultdict

snap = json.load(open('data/snapshot.json'))
stats = json.load(open('data/site/stats.json'))
AS_OF = snap['retrieved']
fails = []
checked = 0


def same(label, mine, theirs):
    global checked
    checked += 1
    if isinstance(mine, float) or isinstance(theirs, float):
        ok = abs(float(mine) - float(theirs)) <= 0.0501  # the site rounds MW to one decimal
    else:
        ok = mine == theirs
    if not ok:
        fails.append(f'{label}: recomputed {mine!r}, site has {theirs!r}')


def rows(path):
    with open(path, encoding='utf-8-sig', newline='') as f:
        return list(csv.DictReader(f))


# ---------------------------------------------------------------- operating sites
frac = rows(snap['fractracker']['file'])
op = [r for r in frac if r['status'] == 'Operating']
O = stats['operating']
same('FracTracker rows', len(frac), O['allRows'])
same('operating sites', len(op), O['total'])


def single_mw(text):
    t = text.strip().replace(',', '')
    try:
        return float(t) if t else None
    except ValueError:
        return None


big = ('Hyperscale (100-999 MW)', 'Mega campus (>1,000 MW)')
same('sites with pushback', sum(r['community_pushback'] == 'Yes' for r in op), O['pushback'])
same('sites with uncertain location', sum(r['location_confidence'] != 'High' for r in op), O['uncertain'])
same('hyperscale or mega', sum(r['sizerank'] in big for r in op), O['hyperMega'])
same('size not listed', sum(r['sizerank'] == 'Unknown' for r in op), O['sizeUnknown'])
mw = [single_mw(r['mw']) for r in op]
same('sites with a single MW value', sum(v is not None for v in mw), O['withMw'])
same('reported MW', float(sum(v for v in mw if v is not None)), O['mw'])
same('sites with an MW range', sum(bool(re.search(r'\d\s*[-–]\s*[\d,.]', r['mw'])) for r in op), O['mwRange'])
same('sites with no MW', sum(r['mw'].strip() == '' for r in op), O['mwNone'])

by_state = defaultdict(list)
for r in op:
    by_state[r['state'].strip()].append(r)
same('states with an operating site', len(by_state), O['states'])
for s in stats['operatingStates']:
    mine = by_state.get(s['abbr'], [])
    same(f"{s['abbr']} facilities", len(mine), s['facilities'])
    same(f"{s['abbr']} hyperscale or mega", sum(r['sizerank'] in big for r in mine), s['hyperMega'])
    vals = [single_mw(r['mw']) for r in mine]
    same(f"{s['abbr']} with reported MW", sum(v is not None for v in vals), s['withMw'])
    same(f"{s['abbr']} reported MW", float(sum(v for v in vals if v is not None)), s['mw'])
    same(f"{s['abbr']} pushback", sum(r['community_pushback'] == 'Yes' for r in mine), s['pushback'])
    ops = Counter(r['operator_name'].strip() for r in mine if r['operator_name'].strip())
    if ops:
        best = sorted(ops.items(), key=lambda kv: (-kv[1], kv[0]))[0]
        same(f"{s['abbr']} top operator count", best[1], s['topOperator']['n'])
same('states with no operating site', sorted(s['name'] for s in stats['operatingStates'] if s['abbr'] not in by_state), sorted(O['statesWithNone']))

site_fac = json.load(open('data/site/facilities.json'))
same('dots on the map', len(site_fac), O['total'])
same('orange dots on the map', sum(f['pushback'] for f in site_fac), O['pushback'])
same('dashed dots on the map', sum(f['uncertain'] for f in site_fac), O['uncertain'])
same('map dots per state', dict(Counter(f['state'] for f in site_fac)), {s['abbr']: s['facilities'] for s in stats['operatingStates'] if s['facilities']})

# -------------------------------------------------------------- local restrictions
pol = rows(snap['policies']['file'])
R = stats['restrictions']
local = [p for p in pol if p['level_of_government'] == 'Local']
kept = [p for p in local if p['status'] in ('Passed', 'Signed/Enacted')]
same('policy rows', len(pol), R['allRows'])
same('local rows', len(local), R['localRows'])
same('kept local policies', len(kept), R['total'])


def kind(p):
    labels = [x.strip().lower() for x in re.split(r'[,/]', p['key_mechanism']) if x.strip()]
    ban = any(re.search(r'\bban\b', x) for x in labels)
    mor = any('moratorium' in x for x in labels)
    has_end = bool(re.fullmatch(r'\d{4}-\d{2}-\d{2}', p['end_date_moratorium'].strip()))
    if ban and not (mor and has_end):
        return 'ban'
    return 'moratorium' if mor else 'zoning'


types = Counter(kind(p) for p in kept)
for t in ('ban', 'moratorium', 'zoning'):
    same(f'{t} count', types[t], R[t])
expired = [p for p in kept if kind(p) == 'moratorium' and p['end_date_moratorium'].strip() and p['end_date_moratorium'].strip() < AS_OF]
same('expired moratoria', len(expired), R['expired'])
same('moratoria in force', types['moratorium'] - len(expired), R['activeMoratoria'])
same('policies with no date', sum(not p['last_action_date'].strip() for p in kept), R['undated'])
same('town-level policies', sum(not (',' not in p['locality'] and re.search(r'\b(County|Parish|Borough)\b', p['locality'])) for p in kept), R['townLevel'])

per_year = defaultdict(Counter)
for p in kept:
    d = p['last_action_date'].strip()
    if d:
        per_year[int(d[:4])][kind(p)] += 1
for row in R['perYear']:
    c = per_year.get(row['year'], Counter())
    same(f"{row['year']} per-year counts", (c['ban'], c['moratorium'], c['zoning'], sum(c.values())), (row['ban'], row['moratorium'], row['zoning'], row['total']))
same('years covered', sorted(per_year), [r['year'] for r in R['perYear'] if r['total']])

# The chart files must equal the recomputed counts.
chart_year = rows('data/charts/policies_per_year.csv')
for r in chart_year:
    c = per_year.get(int(r['Year']), Counter())
    same(f"line chart {r['Year']}", (c['moratorium'], c['ban'], c['zoning'], sum(c.values())), (int(r['Moratorium']), int(r['Ban']), int(r['Zoning & other rules']), int(r['All local actions'])))
same('line chart total', sum(int(r['All local actions']) for r in chart_year), R['total'] - R['undated'])

# State names: apply the same two documented state corrections as the build, read from the overrides file.
fix = {(o['state_in_source'], o['locality_in_source']): o for o in rows('data/manual/county_overrides.csv')}
state_type = Counter()
for p in kept:
    o = fix.get((p['state'], p['locality']))
    st = o['corrected_state'] if o and o['corrected_state'] else p['state'].strip()
    state_type[(st, kind(p))] += 1
label = {'ban': 'Ban', 'moratorium': 'Moratorium', 'zoning': 'Zoning & other rules'}
back = {v: k for k, v in label.items()}
tree = rows('data/charts/policies_by_state_type.csv')
same('treemap cells', {(r['State'], back[r['Policy type']]): int(r['Policies']) for r in tree}, dict(state_type))
same('treemap total', sum(int(r['Policies']) for r in tree), R['total'])
same('states with a policy', len({k[0] for k in state_type}), R['states'])
for s in stats['restrictionStates']:
    same(f"{s['abbr']} policies", sum(v for k, v in state_type.items() if k[0] == s['name']), s['policies'])
    for t in ('ban', 'moratorium', 'zoning'):
        same(f"{s['abbr']} {t}", state_type.get((s['name'], t), 0), s[t])

site_pol = json.load(open('data/site/policies.json'))
same('policies on the map', len(site_pol), R['total'])
same('policy ids on the map', sorted(p['id'] for p in site_pol), sorted(int(p['id']) for p in kept))
same('map policies by type', dict(Counter(p['type'] for p in site_pol)), dict(types))
same('counties with a policy', len({p['fips'] for p in site_pol}), R['counties'])
state_fips = {s['abbr']: s['id'] for s in json.load(open('data/site/basemap.json'))['states']}
same('every policy sits in a county of its own state', [p['id'] for p in site_pol if p['fips'][:2] != state_fips[p['state']]], [])
for s in stats['restrictionStates']:
    mine = [p for p in site_pol if p['state'] == s['abbr']]
    same(f"{s['abbr']} counties", len({p['fips'] for p in mine}), s['counties'])
    same(f"{s['abbr']} expired", sum(p['expired'] for p in mine), s['expired'])

if fails:
    print(f'{len(fails)} of {checked} checks FAILED')
    for f in fails:
        print('  -', f)
    sys.exit(1)
print(f'All {checked} checks passed: the site matches an independent recount of the raw snapshots ({AS_OF}).')
