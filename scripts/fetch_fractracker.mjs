// Download today's copy of the FracTracker sheet into data/raw/.
// Usage: node scripts/fetch_fractracker.mjs
// The Policy Database has no public download address: use the button on
// https://www.datacenterpolicy.com/database and save the file into data/raw/ by hand.
import { writeFileSync } from 'node:fs';

const SHEET = '1JJ6kcVo-NjlAYtznwHOki2DVl4WWV6lhy-eXhFCdKKU';
const GID = '386766486'; // tab "FracTracker Data Centers"
const url = `https://docs.google.com/spreadsheets/d/${SHEET}/export?format=csv&gid=${GID}`;
const today = new Date().toISOString().slice(0, 10);

const res = await fetch(url);
if (!res.ok) throw new Error(`FracTracker sheet answered ${res.status}`);
const text = await res.text();
if (!text.startsWith('facility_name,')) throw new Error('Unexpected file: the first column should be facility_name');
const out = `data/raw/fractracker_${today}.csv`;
writeFileSync(out, text);
console.log(`Saved ${out} (${text.split('\n').length - 1} rows). Now update data/snapshot.json and run: npm run build && npm run verify`);
