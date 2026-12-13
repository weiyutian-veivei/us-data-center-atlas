// Shared helpers for the build. No statistics live here.
import { readFileSync } from 'node:fs';
import { csvParse, csvFormat } from 'd3-dsv';

export const readCsv = (path) => csvParse(readFileSync(path, 'utf8').replace(/^﻿/, ''));
export const toCsv = (rows, columns) => csvFormat(rows, columns) + '\n';

export const count = (rows, key) => {
  const out = {};
  for (const r of rows) { const k = typeof key === 'function' ? key(r) : r[key]; out[k] = (out[k] || 0) + 1; }
  return out;
};
export const sortDesc = (obj) => Object.entries(obj).sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));

// State names and postal codes keyed by FIPS, used to join the two sources to the base map.
export const STATES = [
  ['01', 'AL', 'Alabama'], ['02', 'AK', 'Alaska'], ['04', 'AZ', 'Arizona'], ['05', 'AR', 'Arkansas'], ['06', 'CA', 'California'],
  ['08', 'CO', 'Colorado'], ['09', 'CT', 'Connecticut'], ['10', 'DE', 'Delaware'], ['11', 'DC', 'District of Columbia'], ['12', 'FL', 'Florida'],
  ['13', 'GA', 'Georgia'], ['15', 'HI', 'Hawaii'], ['16', 'ID', 'Idaho'], ['17', 'IL', 'Illinois'], ['18', 'IN', 'Indiana'],
  ['19', 'IA', 'Iowa'], ['20', 'KS', 'Kansas'], ['21', 'KY', 'Kentucky'], ['22', 'LA', 'Louisiana'], ['23', 'ME', 'Maine'],
  ['24', 'MD', 'Maryland'], ['25', 'MA', 'Massachusetts'], ['26', 'MI', 'Michigan'], ['27', 'MN', 'Minnesota'], ['28', 'MS', 'Mississippi'],
  ['29', 'MO', 'Missouri'], ['30', 'MT', 'Montana'], ['31', 'NE', 'Nebraska'], ['32', 'NV', 'Nevada'], ['33', 'NH', 'New Hampshire'],
  ['34', 'NJ', 'New Jersey'], ['35', 'NM', 'New Mexico'], ['36', 'NY', 'New York'], ['37', 'NC', 'North Carolina'], ['38', 'ND', 'North Dakota'],
  ['39', 'OH', 'Ohio'], ['40', 'OK', 'Oklahoma'], ['41', 'OR', 'Oregon'], ['42', 'PA', 'Pennsylvania'], ['44', 'RI', 'Rhode Island'],
  ['45', 'SC', 'South Carolina'], ['46', 'SD', 'South Dakota'], ['47', 'TN', 'Tennessee'], ['48', 'TX', 'Texas'], ['49', 'UT', 'Utah'],
  ['50', 'VT', 'Vermont'], ['51', 'VA', 'Virginia'], ['53', 'WA', 'Washington'], ['54', 'WV', 'West Virginia'], ['55', 'WI', 'Wisconsin'],
  ['56', 'WY', 'Wyoming'],
].map(([fips, abbr, name]) => ({ fips, abbr, name }));
export const stateByAbbr = Object.fromEntries(STATES.map((s) => [s.abbr, s]));
export const stateByName = Object.fromEntries(STATES.map((s) => [s.name, s]));
export const stateByFips = Object.fromEntries(STATES.map((s) => [s.fips, s]));

// Minimal TopoJSON decoder (polygons only): returns GeoJSON features for one object.
export function topoFeatures(topo, objectName) {
  const { scale, translate } = topo.transform;
  const arcs = topo.arcs.map((arc) => {
    let x = 0, y = 0;
    return arc.map(([dx, dy]) => { x += dx; y += dy; return [x * scale[0] + translate[0], y * scale[1] + translate[1]]; });
  });
  const ring = (ids) => {
    const pts = [];
    ids.forEach((id, n) => {
      let a = id < 0 ? arcs[~id].slice().reverse() : arcs[id];
      pts.push(...(n ? a.slice(1) : a));
    });
    return pts;
  };
  const poly = (rings) => rings.map(ring);
  return topo.objects[objectName].geometries.filter((g) => g.type).map((g) => ({
    type: 'Feature', id: g.id, properties: g.properties || {},
    geometry: g.type === 'Polygon'
      ? { type: 'Polygon', coordinates: poly(g.arcs) }
      : { type: 'MultiPolygon', coordinates: g.arcs.map(poly) },
  }));
}

export const normCounty = (s) => s.toLowerCase()
  .replace(/\b(county|counties|parish|borough|census area|municipality|city and borough)\b/g, '')
  .replace(/\bsaint\b/g, 'st').replace(/[.'’]/g, '').replace(/\s+/g, ' ').trim();
