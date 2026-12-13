// Browser test of the built site. Needs Playwright and a local server:
//   python3 -m http.server 8765 &   then   node tests/site.test.cjs [baseUrl]
const { chromium } = require('playwright');
const fs = require('fs');
const BASE = process.argv[2] || 'http://localhost:8765/';
const SHOTS = process.env.SHOTS;
(async () => {
  const S = JSON.parse(fs.readFileSync('data/site/stats.json', 'utf8'));
  const browser = await chromium.launch();
  const results = []; const errors = [];
  const ok = (name, cond, extra = '') => { results.push([!!cond, name, extra]); };
  const page = await browser.newPage({ viewport: { width: 1360, height: 950 } });
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  const n = (sel) => page.locator(sel).count();
  const txt = (sel) => page.locator(sel).first().innerText();
  await page.goto(BASE + '#operating'); await page.waitForSelector('#opMap .dot');

  // Section 1
  ok('one dot per operating site', (await n('#opMap .dot')) === S.operating.total, await n('#opMap .dot'));
  ok('orange dots = pushback count', (await n('#opMap .dot.push')) === S.operating.pushback);
  ok('dashed dots = uncertain count', (await n('#opMap .dot.unc')) === S.operating.uncertain);
  ok('headline carries the total', (await txt('#opTitle')).includes(S.operating.total.toLocaleString('en-US')));
  ok('state table has one row per state with sites', (await n('#opTable tbody tr')) === S.operating.states);
  await page.locator('#opMap .dot.push').first().hover({ force: true });
  ok('tooltip on hover', await page.locator('#tip').isVisible());
  await page.locator('#opMap .dot.push').first().click({ force: true });
  ok('click a dot opens details', (await txt('#opPanel')).includes('Community pushback'));
  ok('pushback links shown in the info box', (await n('#opPanel .links a')) > 0);
  await page.locator('#opPanel .back').click();
  await page.fill('#opSearch', 'Equinix'); await page.press('#opSearch', 'Enter');
  const hits = await n('#opPanel [data-site]'); const dim = await n('#opMap .dot.dim');
  ok('search on Enter filters the info box', hits > 0 && (await txt('#opPanel')).includes('Equinix'), hits);
  ok('search dims the other dots', dim === S.operating.total - hits, `${dim} dimmed`);
  await page.locator('#opPanel [data-site]').first().hover();
  ok('hovering a result highlights its dot', (await n('#opMap .dot.hl')) === 1);
  await page.click('#opClear'); await page.waitForTimeout(600);
  ok('clear restores every dot', (await n('#opMap .dot.dim')) === 0);
  await page.locator('#opTable thead th[data-k=facilities] .def').hover();
  ok('column heading shows its definition', (await txt('#tip')).includes('Operating'));
  await page.locator('#opTable tbody tr', { hasText: 'Georgia' }).click(); await page.waitForTimeout(800);
  const ga = S.operatingStates.find((s) => s.abbr === 'GA');
  ok('clicking a state row lists its sites', (await n('#opPanel [data-site]')) === ga.facilities);
  ok('map zooms to the state', !/^$|scale\(1\)/.test((await page.locator('#opMap > g').getAttribute('transform')) || ''));
  await page.locator('#opTable thead th[data-k=mw]').click();
  const topMw = [...S.operatingStates].sort((a, b) => b.mw - a.mw)[0].name;
  ok('table sorts by a clicked column', (await txt('#opTable tbody tr td')) === topMw);
  await page.locator('.zoomer[data-map=op] [data-z=reset]').click(); await page.waitForTimeout(700);
  if (SHOTS) await page.screenshot({ path: SHOTS + '/op_state.png' });

  // Section 2
  await page.click('.tabs a[data-tab=restrictions]'); await page.waitForTimeout(400);
  ok('tab navigation shows section 2', await page.locator('#restrictions').isVisible() && !(await page.locator('#operating').isVisible()));
  const R = S.restrictions; const P = JSON.parse(fs.readFileSync('data/site/policies.json', 'utf8'));
  ok('coloured counties = counties with a policy', (await n('#rsMap .county.has')) === R.counties, await n('#rsMap .county.has'));
  ok('summary line carries the totals', (await txt('#rsSummary')).includes(`${R.total} policies`) && (await txt('#rsSummary')).includes(`${R.counties} counties`));
  await page.click('#rsType [data-v=ban]');
  const banCounties = new Set(P.filter((p) => p.type === 'ban').map((p) => p.fips)).size;
  ok('type filter recolours the map', (await n('#rsMap .county.has')) === banCounties && (await n('#rsMap .county.t-ban')) === banCounties);
  ok('summary follows the filter', (await txt('#rsSummary')).includes(`${R.ban} polic`));
  await page.click('#rsLegend [data-v=moratorium]');
  ok('legend item works as a filter', (await n('#rsMap .county.t-ban')) === 0 && (await n('#rsMap .county.has')) === new Set(P.filter((p) => p.type === 'moratorium').map((p) => p.fips)).size);
  await page.check('#rsHideExpired');
  ok('hide expired removes expired-only counties', (await n('#rsMap .county.t-expired')) === 0 && (await txt('#rsSummary')).includes(`${R.activeMoratoria} polic`));
  await page.uncheck('#rsHideExpired'); await page.click('#rsType [data-v=all]');
  const busiest = Object.entries(P.reduce((a, p) => { a[p.fips] = (a[p.fips] || 0) + 1; return a; }, {})).sort((a, b) => b[1] - a[1])[0];
  await page.locator(`#rsMap .county[data-id="${busiest[0]}"]`).dispatchEvent('click');
  ok('clicking a county lists its policies', (await n('#rsPanel .list li')) === busiest[1], `${busiest[0]}: ${busiest[1]}`);
  ok('each policy links to its source', (await n('#rsPanel .list a')) > 0);
  await page.click('#rsType [data-v=zoning]');
  ok('filter also narrows the open info box', (await n('#rsPanel .list li')) === P.filter((p) => p.fips === busiest[0] && p.type === 'zoning').length || (await txt('#rsPanel')).includes('Explore the map'));
  await page.click('#rsType [data-v=all]');
  await page.locator('#rsTable tbody tr', { hasText: 'Michigan' }).click(); await page.waitForTimeout(800);
  ok('clicking a state row lists its policies', (await n('#rsPanel .list li')) === S.restrictionStates.find((s) => s.abbr === 'MI').policies);
  await page.locator('#rsTable thead th[data-k=ban] .def').hover();
  ok('restrictions headings show definitions', (await txt('#tip')).toLowerCase().includes('prohibit'));
  ok('both chart slots present', (await n('#chartLine')) === 1 && (await n('#chartTree')) === 1);
  const frames = await n('#chartLine iframe, #chartTree iframe, #chartTree .flourish-embed');
  ok('charts are embedded (not placeholders)', frames >= 2 && (await n('.pending')) === 0, `${frames} embeds, ${await n('.pending')} placeholders`);
  if (SHOTS) await page.screenshot({ path: SHOTS + '/rs_state.png' });

  // Section 3
  const BK = JSON.parse(fs.readFileSync('data/site/backlash.json', 'utf8'));
  await page.click('.tabs a[data-tab=backlash]'); await page.waitForTimeout(400);
  ok('section 3 opens from its tab', await page.locator('#backlash').isVisible());
  ok('one line per linked place', (await n('#bkMap .linkline')) === BK.stats.linked, await n('#bkMap .linkline'));
  ok('linked view hides unlinked places', (await n('#bkMap .place:not(.hide)')) === BK.stats.linked);
  await page.click('#bkShow [data-v=all]');
  ok('full view shows every place and proposal', (await n('#bkMap .place:not(.hide)')) === BK.places.filter((p) => p.x !== null).length && (await n('#bkMap .prop:not(.hide)')) === BK.proposals.length);
  ok('headline carries the linked count', (await txt('#bkTitle')).includes(String(BK.stats.linked)) && (await txt('#bkTitle')).includes(String(BK.stats.placesDated)));
  await page.locator('#bkPanel [data-place]').first().click(); await page.waitForTimeout(700);
  ok('clicking a pair shows the proposal and distance', (await txt('#bkPanel')).includes('Nearest earlier proposal') && (await n('#bkMap .linkline.hl')) === 1);
  ok('band comparison has four rows', (await n('#bkBands .bandrow')) === BK.stats.bands.length);
  ok('band shares add to 100%', Math.abs(BK.stats.bands.reduce((a, b) => a + b.places, 0) - BK.stats.placesDated) === 0);
  if (SHOTS) await page.screenshot({ path: SHOTS + '/bk_state.png' });

  // Section 4 + links
  await page.goto(BASE + '#howto'); await page.waitForTimeout(400);
  ok('deep link opens section 4', await page.locator('#howto').isVisible());
  ok('checks table is filled from the build', (await n('#howChecks tbody tr')) === S.checks.length);
  ok('corrections table lists every manual placement', (await n('#howCleaning tbody tr')) === R.corrections.length);
  const hrefs = await page.$$eval('a[href^="http"]', (as) => [...new Set(as.map((a) => a.href))]);
  ok('external links are well formed', hrefs.length > 5 && hrefs.every((h) => /^https?:\/\/[^ ]+\.[^ ]+/.test(h)), `${hrefs.length} distinct`);
  for (const f of ['docs/VALIDATION.md', 'data/charts/policies_per_year.csv', 'data/charts/policies_by_state_type.csv']) {
    const r = await page.request.get(BASE + f); ok(`local file served: ${f}`, r.ok());
  }
  if (SHOTS) await page.screenshot({ path: SHOTS + '/how.png', fullPage: true });

  // Phone width and dark mode
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  phone.on('pageerror', (e) => errors.push('phone: ' + String(e).slice(0, 200)));
  for (const tab of ['operating', 'restrictions', 'backlash', 'howto']) {
    await phone.goto(BASE + '#' + tab); await phone.waitForTimeout(700);
    const over = await phone.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(`no sideways scroll on a phone: ${tab}`, over <= 1, `${over}px`);
    if (SHOTS) await phone.screenshot({ path: `${SHOTS}/phone_${tab}.png` });
  }
  await phone.goto(BASE + '#operating'); await phone.waitForSelector('#opMap .dot');
  await phone.locator('#opMap .dot.push').first().tap({ force: true });
  ok('tap a dot on a phone opens details', (await phone.locator('#opPanel').innerText()).includes('Community pushback'));
  const dark = await browser.newPage({ viewport: { width: 1360, height: 950 }, colorScheme: 'dark' });
  await dark.goto(BASE + '#restrictions'); await dark.waitForTimeout(800);
  const bg = await dark.evaluate(() => getComputedStyle(document.body).backgroundColor);
  ok('dark mode applies', bg === 'rgb(19, 22, 26)', bg);
  if (SHOTS) await dark.screenshot({ path: SHOTS + '/dark_rs.png' });

  ok('no script errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  const failed = results.filter((r) => !r[0]);
  for (const [pass, name, extra] of results) console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${extra !== '' && !pass ? '  -> ' + extra : ''}`);
  console.log(`\n${results.length - failed.length} of ${results.length} passed`);
  await browser.close(); process.exit(failed.length ? 1 : 0);
})();
