#!/usr/bin/env python3
"""Independent recount of section 3 ("Backlash next door").

Recomputes distances, timing and the town comparison from the raw FracTracker
snapshot and the GeoNames extract, in separate code from scripts/build_backlash.mjs.
Place coordinates and first-action dates are read from data/site/backlash.json and
cross-checked against data/site/policies.json.

Usage: python3 scripts/verify_backlash.py
"""
import bisect
import csv
import gzip
import json
import math
import sys
from datetime import date

snap = json.load(open('data/snapshot.json'))
site = json.load(open('data/site/backlash.json'))
S = site['stats']
fails, checked = [], 0


def same(label, mine, theirs, tol=0):
    global checked
    checked += 1
    ok = abs(mine - theirs) <= tol if tol else mine == theirs
    if not ok:
        fails.append(f'{label}: recomputed {mine!r}, site has {theirs!r}')


def dist(a_lat, a_lon, b_lat, b_lon):
    p1, p2 = math.radians(a_lat), math.radians(b_lat)
    h = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(b_lon - a_lon) / 2) ** 2
    return 3958.7613 * 2 * math.asin(math.sqrt(h))


def day(iso):
    return date.fromisoformat(iso).toordinal()


STATUSES = {'Proposed', 'Pre-proposal', 'Approved/Permitted/Under construction', 'Suspended', 'Cancelled'}
props = []
with open(snap['fractracker']['file'], encoding='utf-8-sig', newline='') as f:
    for r in csv.DictReader(f):
        if r['status'] not in STATUSES:
            continue
        m, d, y = (r['date_created'].split('/') + ['', '', ''])[:3]
        if not (len(y) == 4 and m.isdigit() and d.isdigit()):
            continue
        props.append((date(int(y), int(m), int(d)).toordinal(), float(r['lat']), float(r['long']), r['status']))
props.sort()
same('proposals used', len(props), S['proposals'])

# Places: one per (state, locality); first dated policy.
pol = json.load(open('data/site/policies.json'))
first = {}
for p in pol:
    k = (p['state'], p['locality'])
    if p['date'] and (k not in first or p['date'] < first[k]):
        first[k] = p['date']
same('places', len({(p['state'], p['locality']) for p in pol}), S['places'])
places = site['places']
same('place first-action dates', {(p['state'], p['name']): p['date'] for p in places if p['date']}, first)

near = S['nearMiles']
bands = [0, 0, 0, 0]
linked, gaps, strict, after = 0, [], 0, [0, 0]
start = props[0][0]
for p in places:
    if not p['date']:
        continue
    d0 = day(p['date'])
    best, earliest, strict_hit = float('inf'), None, False
    for pd, la, lo, status in props:
        if pd >= d0:
            break
        m = dist(p['lat'], p['lon'], la, lo)
        best = min(best, m)
        if m <= near and earliest is None:
            earliest = pd
        if m < near and status == 'Proposed':
            strict_hit = True
    bands[0 if best < 25 else 1 if best < 50 else 2 if best < 100 else 3] += 1
    if best < near:
        linked += 1
        gaps.append(d0 - earliest)
    strict += strict_hit
    if d0 > start:
        after[0] += 1
        after[1] += best < near
    same(f"link flag for {p['name']}, {p['state']}", best < near, 'link' in p)
gaps.sort()
med = gaps[len(gaps) // 2] if len(gaps) % 2 else (gaps[len(gaps) // 2 - 1] + gaps[len(gaps) // 2]) / 2
same('places that followed a nearby proposal', linked, S['linked'])
same('share that followed', round(100 * linked / S['placesDated'], 1), S['linkedShare'], 0.051)
same('median gap in days', med, S['medianGapDays'])
same('strict-definition count', strict, S['strictLinked'])
same('after-logging-began places', after[0], S['afterStart'])
same('after-logging-began linked', after[1], S['afterStartLinked'])
for i, b in enumerate(S['bands']):
    same(f"band {b['label']} places", bands[i], b['places'])

# Town comparison: every populated place with a listed population, on every restriction date.
dates = sorted({day(p['date']) for p in places if p['date']})
weight = {}
for p in places:
    if p['date']:
        weight[day(p['date'])] = weight.get(day(p['date']), 0) + 1
states = set('AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split())
plat = [x[1] for x in sorted(props, key=lambda x: x[1])]
by_lat = sorted(props, key=lambda x: x[1])
tot = [0.0, 0.0, 0.0, 0.0]
n_towns = 0
with gzip.open('data/geo/geonames_us_places.tsv.gz', 'rt', encoding='utf8') as f:
    head = f.readline().rstrip('\n').split('\t')
    ix = {h: i for i, h in enumerate(head)}
    for line in f:
        g = line.rstrip('\n').split('\t')
        if g[ix['feature_class']] != 'P' or g[ix['state']] not in states or not g[ix['population']] or int(g[ix['population']]) <= 0:
            continue
        n_towns += 1
        la, lo = float(g[ix['lat']]), float(g[ix['lon']])
        cand = by_lat[bisect.bisect_left(plat, la - 1.5):bisect.bisect_right(plat, la + 1.5)]
        hits = sorted((pd, dist(la, lo, pla, plo)) for pd, pla, plo, _ in cand)
        hits = [h for h in hits if h[1] < 100]
        k, best = 0, float('inf')
        for d0 in dates:
            while k < len(hits) and hits[k][0] < d0:
                best = min(best, hits[k][1])
                k += 1
            tot[0 if best < 25 else 1 if best < 50 else 2 if best < 100 else 3] += weight[d0]
same('comparison towns', n_towns, S['comparisonTowns'])
for i, b in enumerate(S['bands']):
    same(f"band {b['label']} towns", round(100 * tot[i] / (n_towns * S['placesDated']), 1), b['towns'], 0.051)

if fails:
    print(f'{len(fails)} of {checked} section-3 checks FAILED')
    for x in fails[:30]:
        print('  -', x)
    sys.exit(1)
print(f'All {checked} section-3 checks passed.')
