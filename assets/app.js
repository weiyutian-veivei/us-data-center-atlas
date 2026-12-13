/* U.S. Data Center Atlas — page logic.
   Every number shown comes from the JSON files written by scripts/build.mjs. */
(async function () {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n, d = 0) => Number(n).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: 0 });
  const pct = (a, b) => (b ? Math.round((a / b) * 100) + '%' : '–');
  const day = (iso) => (iso ? new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }) : 'no date listed');
  const andList = (a) => (a.length < 2 ? a.join('') : a.length === 2 ? a.join(' and ') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return 'link'; } };
  const link = (u, t) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t || host(u))} ↗</a>`;
  const plural = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many || one + 's'}`;

  let base, facilities, policies, S, B = null;
  try {
    [base, facilities, policies, S] = await Promise.all(['basemap', 'facilities', 'policies', 'stats'].map((f) => fetch(`data/site/${f}.json`).then((r) => { if (!r.ok) throw new Error(f); return r.json(); })));
  } catch (e) {
    $('#loading').textContent = 'The data files could not be loaded. If you opened index.html directly, serve the folder with a local web server instead.';
    return;
  }
  try { B = await fetch('data/site/backlash.json').then((r) => (r.ok ? r.json() : null)); } catch { B = null; }
  $('#loading').remove();
  const O = S.operating, R = S.restrictions, T = S.typeLabel;
  const stName = Object.fromEntries(base.states.map((s) => [s.abbr, s.name]));
  const asOfYear = +S.asOf.slice(0, 4);

  /* ------------------------------------------------------------------ tooltip */
  const tip = $('#tip');
  const showTip = (html, ev) => {
    tip.innerHTML = html; tip.hidden = false;
    const x = ev.clientX ?? ev.target.getBoundingClientRect().left, y = ev.clientY ?? ev.target.getBoundingClientRect().bottom;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, x + 14)) + 'px';
    tip.style.top = (y + h + 24 > innerHeight ? y - h - 12 : y + 16) + 'px';
  };
  const hideTip = () => { tip.hidden = true; };
  document.addEventListener('scroll', hideTip, { passive: true });

  /* ------------------------------------------------------------------- routing */
  const pages = ['operating', 'restrictions', 'backlash', 'howto'];
  const route = () => {
    const id = pages.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'operating';
    pages.forEach((p) => { $('#' + p).hidden = p !== id; });
    $$('.tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === id));
    document.title = `${$(`.tabs a[data-tab="${id}"]`).textContent} · U.S. Data Center Atlas`;
    hideTip(); window.scrollTo(0, 0);
  };
  addEventListener('hashchange', route);

  /* --------------------------------------------------------------- map plumbing */
  const maps = {};
  function makeMap(key, svgSel, onZoom) {
    const svg = d3.select(svgSel);
    const g = svg.append('g');
    const zoom = d3.zoom().scaleExtent([1, 14]).translateExtent([[0, 0], [base.width, base.height]])
      .on('zoom', (ev) => { g.attr('transform', ev.transform); onZoom && onZoom(ev.transform.k); hideTip(); });
    svg.call(zoom).on('dblclick.zoom', null);
    const m = {
      svg, g, zoom,
      reset: () => svg.transition().duration(450).call(zoom.transform, d3.zoomIdentity),
      by: (f) => svg.transition().duration(250).call(zoom.scaleBy, f),
      to: (box) => {
        if (!box || !box.width) return;
        const k = Math.max(1, Math.min(9, 0.8 / Math.max(box.width / base.width, box.height / base.height)));
        svg.transition().duration(550).call(zoom.transform, d3.zoomIdentity.translate(base.width / 2, base.height / 2).scale(k).translate(-(box.x + box.width / 2), -(box.y + box.height / 2)));
      },
    };
    maps[key] = m;
    return m;
  }
  $$('.zoomer').forEach((z) => z.addEventListener('click', (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    const m = maps[z.dataset.map];
    if (b.dataset.z === 'reset') m.reset(); else m.by(b.dataset.z === 'in' ? 1.6 : 1 / 1.6);
  }));

  /* sortable table */
  function table(el, cols, rows, opts = {}) {
    let sortKey = opts.sort, dir = -1;
    const draw = () => {
      const sorted = [...rows].sort((a, b) => {
        const c = cols.find((c) => c.key === sortKey), va = c.sortVal ? c.sortVal(a) : a[sortKey], vb = c.sortVal ? c.sortVal(b) : b[sortKey];
        return (typeof va === 'string' ? va.localeCompare(vb) : va - vb) * dir || a.name.localeCompare(b.name);
      });
      el.innerHTML = `<thead><tr>${cols.map((c) => `<th scope="col" data-k="${c.key}" class="${c.left ? 'l' : ''} ${c.key === sortKey ? 'sorted' : ''}" aria-sort="${c.key === sortKey ? (dir < 0 ? 'descending' : 'ascending') : 'none'}"><span class="def" tabindex="0" data-def="${esc(c.def)}">${esc(c.label)}</span>${c.key === sortKey ? (dir < 0 ? ' ▾' : ' ▴') : ''}</th>`).join('')}</tr></thead>
        <tbody>${sorted.map((r) => `<tr class="pick" data-id="${r.abbr}" tabindex="0">${cols.map((c) => `<td class="${c.left ? 'l' : ''} ${c.wrap ? 'wrapcell' : ''}">${c.cell ? c.cell(r) : fmt(r[c.key])}</td>`).join('')}</tr>`).join('')}</tbody>`;
    };
    el.addEventListener('click', (ev) => {
      const th = ev.target.closest('th'), tr = ev.target.closest('tbody tr');
      if (th) { const k = th.dataset.k; if (k === sortKey) dir = -dir; else { sortKey = k; dir = cols.find((c) => c.key === k).left ? 1 : -1; } draw(); }
      else if (tr && opts.onRow) opts.onRow(tr.dataset.id);
    });
    el.addEventListener('keydown', (ev) => { const tr = ev.target.closest('tbody tr'); if (tr && ev.key === 'Enter' && opts.onRow) opts.onRow(tr.dataset.id); });
    el.addEventListener('mouseover', (ev) => { const d = ev.target.closest('.def'); if (d) showTip(esc(d.dataset.def), ev); });
    el.addEventListener('focusin', (ev) => { const d = ev.target.closest('.def'); if (d) showTip(esc(d.dataset.def), ev); });
    el.addEventListener('mouseout', hideTip); el.addEventListener('focusout', hideTip);
    draw();
  }

  /* ================================================================ SECTION 1 */
  const RAD = { unknown: 2.6, small: 3.2, medium: 4.4, large: 5.8, hyperscale: 7.6, mega: 10.5 };
  const RANK = { unknown: 0, small: 1, medium: 2, large: 3, hyperscale: 4, mega: 5 };
  const SIZE_NAME = { unknown: 'Size not listed', small: 'Small (0–10 MW)', medium: 'Medium (11–50 MW)', large: 'Large (51–99 MW)', hyperscale: 'Hyperscale (100–999 MW)', mega: 'Mega campus (over 1,000 MW)' };
  const top1 = O.top[0];

  $('#opTitle').textContent = `${fmt(O.total)} operating data centers are mapped here, and ${top1.name} has ${fmt(top1.facilities)} of them`;
  $('#opLede').innerHTML = `FracTracker Alliance tracks ${fmt(O.allRows)} data center projects in the United States. This map shows the ${fmt(O.total)} it marks as <b>Operating</b>, in ${fmt(O.states)} states. Capacity is patchy: only ${fmt(O.withMw)} sites (${pct(O.withMw, O.total)}) list a single megawatt figure, so every MW total here is a minimum.`;
  $('#opKpis').innerHTML = [
    [fmt(O.total), 'operating data centers', `in ${fmt(O.states)} states`],
    [fmt(O.hyperMega), 'hyperscale or mega campuses', `100 MW or more; ${fmt(O.sizeUnknown)} sites list no size`],
    [fmt(O.mw) + ' MW', 'reported capacity', `from the ${fmt(O.withMw)} sites with a single value`],
    [fmt(O.pushback), 'sites with reported pushback', `the other ${fmt(O.pushbackUnknown)} are not marked “Yes”`],
  ].map(([b, s, m]) => `<div class="kpi"><b>${b}</b><span>${s}</span><small>${m}</small></div>`).join('');

  const fById = Object.fromEntries(facilities.map((f) => [f.id, f]));
  const op = makeMap('op', '#opMap', (k) => { dots.attr('r', (d) => RAD[d.size] / Math.pow(k, 0.62)); });
  const opState = { sel: null, state: null, query: '' };
  op.g.append('g').selectAll('path').data(base.states).join('path')
    .attr('class', 'state pick').attr('d', (d) => d.d).attr('data-st', (d) => d.abbr)
    .on('click', (ev, d) => pickOpState(d.abbr))
    .on('mousemove', (ev, d) => { const s = S.operatingStates.find((x) => x.abbr === d.abbr); showTip(`<b>${esc(d.name)}</b>${plural(s.facilities, 'operating site')}`, ev); })
    .on('mouseleave', hideTip);
  const order = [...facilities].sort((a, b) => (a.pushback - b.pushback) || (RANK[b.size] - RANK[a.size]));
  const dots = op.g.append('g').selectAll('circle').data(order).join('circle')
    .attr('class', (d) => `dot${d.pushback ? ' push' : ''}${d.uncertain ? ' unc' : ''}`)
    .attr('cx', (d) => d.x).attr('cy', (d) => d.y).attr('r', (d) => RAD[d.size]).attr('data-id', (d) => d.id)
    .attr('tabindex', 0).attr('aria-label', (d) => `${d.name}, ${d.city}, ${d.state}`)
    .on('mousemove', (ev, d) => showTip(`<b>${esc(d.name)}</b>${esc([d.city, d.state].filter(Boolean).join(', '))}<br>${esc(SIZE_NAME[d.size])}${d.pushback ? '<br>Community pushback reported' : ''}${d.uncertain ? `<br>Location confidence: ${esc(d.confidence.toLowerCase())}` : ''}`, ev))
    .on('mouseleave', hideTip)
    .on('click', (ev, d) => { ev.stopPropagation(); showSite(d.id); })
    .on('keydown', (ev, d) => { if (ev.key === 'Enter') showSite(d.id); });

  const mark = (id, cls, on) => { const el = $(`#opMap .dot[data-id="${id}"]`); if (el) { el.classList.toggle(cls, on); if (on) el.parentNode.appendChild(el); } };
  const matches = (f, q) => [f.name, f.operator, f.tenant, f.city, f.county, f.state, stName[f.state], f.purpose].join(' ').toLowerCase().includes(q);
  const siteLine = (f) => `<li><button class="row" data-site="${f.id}"><b>${esc(f.name)}</b>${f.pushback ? ' <span class="badge push">pushback</span>' : ''}<small>${esc([f.operator, [f.city, f.state].filter(Boolean).join(', ')].filter(Boolean).join(' · '))}${f.mwKind === 'single' ? ` · ${fmt(f.mw, 1)} MW` : f.mwKind === 'range' ? ` · ${esc(f.mwText)} MW (range)` : ''}</small></button></li>`;
  const bySize = (a, b) => (RANK[b.size] - RANK[a.size]) || ((b.mw || 0) - (a.mw || 0)) || a.name.localeCompare(b.name);
  const opPanel = $('#opPanel');

  function opHome() {
    opState.sel = null; opState.state = null;
    $$('#opMap .dot.sel').forEach((e) => e.classList.remove('sel')); $$('#opMap .state.sel').forEach((e) => e.classList.remove('sel'));
    const push = facilities.filter((f) => f.pushback).sort((a, b) => a.state.localeCompare(b.state) || a.name.localeCompare(b.name));
    opPanel.innerHTML = `<h3>Explore the map</h3><p class="hint">Click a dot for a site’s details, or a state for its list. Search filters the map when you press Enter.</p>
      <h3 style="margin-top:16px">Sites with reported community pushback</h3><p class="meta">${fmt(push.length)} of ${fmt(O.total)} operating sites. Hover a name to find it on the map.</p><ul class="list">${push.map(siteLine).join('')}</ul>`;
  }
  function showSite(id) {
    const f = fById[id]; if (!f) return;
    $$('#opMap .dot.sel').forEach((e) => e.classList.remove('sel')); mark(id, 'sel', true); opState.sel = id;
    const back = opState.query ? `Back to results for “${esc(opState.query)}”` : opState.state ? `Back to ${esc(stName[opState.state])}` : 'Back to overview';
    const rows = [
      ['Operator', f.operator], ['Tenant', f.tenant], ['Purpose', f.purpose],
      ['Size class', SIZE_NAME[f.size]],
      ['Capacity', f.mwKind === 'single' ? `${fmt(f.mw, 1)} MW` : f.mwKind === 'range' ? `${f.mwText} MW (a range, left out of totals)` : 'Not listed'],
      ['Address', [f.address, f.city, f.county && f.county + ' County', f.state].filter(Boolean).join(', ')],
      ['Location', `${f.confidence || 'Unknown'} confidence${f.uncertain ? ' — the dot may be off' : ''}`],
      ['Community pushback', f.pushback ? `Yes${f.resistance && f.resistance !== 'Unknown' ? ` (${f.resistance.toLowerCase()})` : ''}` : (f.pushbackRaw || 'Not recorded')],
      ['Record added', f.created ? day(f.created) : 'Not listed'],
    ].filter((r) => r[1]);
    opPanel.innerHTML = `<button class="back" data-back="1">← ${back}</button><h3>${esc(f.name)}</h3><p class="meta">${esc([f.city, stName[f.state]].filter(Boolean).join(', '))}</p>
      <dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
      ${f.advocacy ? `<p>${esc(f.advocacy)}</p>` : ''}
      ${f.links.length ? `<h3>Community pushback links</h3><p class="links">${f.links.map((l) => link(l.url, `${l.label}: ${host(l.url)}`)).join('')}</p>` : ''}
      ${f.sources.length ? `<h3>FracTracker’s sources</h3><p class="links">${f.sources.map((u) => link(u)).join('')}</p>` : '<p class="hint">FracTracker lists no source link for this record.</p>'}`;
  }
  function pickOpState(abbr) {
    opState.state = abbr; opState.query = ''; $('#opSearch').value = ''; applyQuery('');
    $$('#opMap .state').forEach((e) => e.classList.toggle('sel', e.dataset.st === abbr));
    const el = $(`#opMap .state[data-st="${abbr}"]`); op.to(el.getBBox());
    listState(abbr);
  }
  function listState(abbr) {
    const rows = facilities.filter((f) => f.state === abbr).sort(bySize), s = S.operatingStates.find((x) => x.abbr === abbr);
    opPanel.innerHTML = `<button class="back" data-home="1">← Back to overview</button><h3>${esc(stName[abbr])}</h3>
      <p class="meta">${plural(s.facilities, 'operating site')} · ${fmt(s.hyperMega)} hyperscale or mega · ${fmt(s.mw, 1)} MW reported by ${plural(s.withMw, 'site')}</p>
      ${rows.length ? `<ul class="list">${rows.map(siteLine).join('')}</ul>` : '<p class="hint">FracTracker lists no operating data center in this state. That reflects the list, which is incomplete, not necessarily the ground.</p>'}`;
  }
  function applyQuery(q) {
    dots.classed('dim', (d) => !!q && !matches(d, q));
  }
  function search(raw) {
    const q = raw.trim().toLowerCase(); opState.query = raw.trim(); opState.state = null;
    $$('#opMap .state.sel').forEach((e) => e.classList.remove('sel'));
    applyQuery(q);
    if (!q) { opHome(); return; }
    const hits = facilities.filter((f) => matches(f, q)).sort(bySize);
    opPanel.innerHTML = `<button class="back" data-home="1">← Clear search</button><h3>${plural(hits.length, 'site')} match “${esc(raw.trim())}”</h3>
      <p class="meta">The map shows only these. Hover a name to find it.</p><ul class="list">${hits.slice(0, 200).map(siteLine).join('')}</ul>${hits.length > 200 ? `<p class="hint">Showing the first 200.</p>` : ''}`;
  }
  $('#opSearchForm').addEventListener('submit', (ev) => { ev.preventDefault(); search($('#opSearch').value); });
  $('#opClear').addEventListener('click', () => { $('#opSearch').value = ''; search(''); op.reset(); });
  opPanel.addEventListener('click', (ev) => {
    const row = ev.target.closest('[data-site]'), back = ev.target.closest('[data-back]'), home = ev.target.closest('[data-home]');
    if (row) showSite(+row.dataset.site);
    else if (home) { $('#opSearch').value = ''; opState.query = ''; applyQuery(''); opHome(); op.reset(); }
    else if (back) { $$('#opMap .dot.sel').forEach((e) => e.classList.remove('sel')); if (opState.query) search(opState.query); else if (opState.state) listState(opState.state); else opHome(); }
  });
  const hover = (ev, on) => { const row = ev.target.closest('[data-site]'); if (row) mark(+row.dataset.site, 'hl', on); };
  opPanel.addEventListener('mouseover', (ev) => hover(ev, true)); opPanel.addEventListener('mouseout', (ev) => hover(ev, false));
  opPanel.addEventListener('focusin', (ev) => hover(ev, true)); opPanel.addEventListener('focusout', (ev) => hover(ev, false));
  opHome();

  const circ = (r, cls) => `<svg width="${2 * r + 4}" height="${2 * r + 4}" aria-hidden="true"><circle class="dot ${cls}" cx="${r + 2}" cy="${r + 2}" r="${r}"/></svg>`;
  $('#opLegend').innerHTML = ['small', 'medium', 'large', 'hyperscale', 'mega'].map((k) => `<span class="it">${circ(RAD[k], '')}${SIZE_NAME[k].replace(/ \(.*/, '')}</span>`).join('')
    + `<span class="it">${circ(RAD.unknown, '')}Size not listed</span><span class="it">${circ(5, 'push')}Community pushback reported</span><span class="it">${circ(5, 'unc')}Uncertain location</span>`;

  const maxFac = Math.max(...S.operatingStates.map((s) => s.facilities));
  table($('#opTable'), [
    { key: 'name', label: 'State', left: true, def: 'Click a row to zoom the map to that state and list its sites.', cell: (r) => esc(r.name) },
    { key: 'facilities', label: 'Facilities', def: 'Rows in FracTracker’s list whose status is “Operating”. Proposed, permitted, expanding, suspended and cancelled projects are not counted.', cell: (r) => `<span class="bar" style="width:${Math.round((r.facilities / maxFac) * 70)}px"></span>${fmt(r.facilities)}` },
    { key: 'hyperMega', label: 'Hyperscale or mega', def: 'Operating sites FracTracker classes as Hyperscale (100–999 MW) or Mega campus (over 1,000 MW).' },
    { key: 'withMw', label: 'With reported MW', def: 'Operating sites that list one capacity figure. Sites with no figure, or only a range such as “150-400”, are not counted.' },
    { key: 'mw', label: 'Reported MW', def: 'Capacity added up for the sites in the previous column only. It is a minimum, not the state’s real total.', cell: (r) => (r.withMw ? fmt(r.mw, 1) : '–') },
    { key: 'pushback', label: 'Pushback', def: 'Operating sites where FracTracker’s community_pushback field says “Yes”.' },
    { key: 'topOperator', label: 'Top operator', left: true, def: 'The operator named on the most operating sites in the state, with its number of sites. Ties go to the first name alphabetically; sites with no operator listed are skipped.', sortVal: (r) => (r.topOperator ? r.topOperator.name : '~'), cell: (r) => (r.topOperator ? `${esc(r.topOperator.name)} (${fmt(r.topOperator.n)})` : '–') },
  ], S.operatingStates.filter((s) => s.facilities > 0), { sort: 'facilities', onRow: (abbr) => { pickOpState(abbr); $('#opMap').scrollIntoView({ behavior: 'smooth', block: 'center' }); } });
  $('#opTableNote').innerHTML = `${fmt(O.states)} states have at least one operating site on the list. Hover a column heading for its definition, click it to sort, and click a row to see that state on the map. ${top1.name} shows why the MW column needs care: ${fmt(top1.facilities)} sites, but only ${fmt(top1.withMw)} report a capacity, adding up to ${fmt(top1.mw, 0)} MW.`;
  $('#opSource').innerHTML = `<p><b>Source.</b> Data provided by FracTracker Alliance (${asOfYear}). Accessed via <a href="https://www.fractracker.org/data-centers/" target="_blank" rel="noopener">fractracker.org/data-centers</a>; snapshot of the “${esc(S.snapshot.fractracker.tab)}” sheet taken ${day(S.asOf)}. Its most recent record is dated ${day(O.latestRecord)}.</p>
    <p><b>The list is incomplete.</b> FracTracker describes it as an in-progress tally focused on proposals, with existing data centers “slowly being added”. It shows no operating site in ${andList(O.statesWithNone.filter((s) => s !== 'District of Columbia'))}, and only one in ${andList(O.statesWithOne)}. A blank state means nobody has logged a site there yet.</p>
    <p><b>Last updated</b> ${day(S.asOf)}.</p>`;

  /* ================================================================ SECTION 2 */
  const rsState = { type: 'all', hideExpired: false, sel: null, selState: null };
  const visible = (p) => (rsState.type === 'all' || p.type === rsState.type) && !(rsState.hideExpired && p.expired);
  const byCounty = d3.group(policies, (p) => p.fips);
  const cName = Object.fromEntries(base.counties.map((c) => [c.id, c.name]));
  const stOfFips = (id) => base.states.find((s) => s.id === id.slice(0, 2));
  const strongest = (rows) => {
    if (!rows.length) return null;
    if (rows.some((p) => p.type === 'ban')) return 'ban';
    const mor = rows.filter((p) => p.type === 'moratorium');
    if (mor.length) return mor.every((p) => p.expired) ? 'expired' : 'moratorium';
    return 'zoning';
  };
  const rs = makeMap('rs', '#rsMap');
  const countyPaths = rs.g.append('g').selectAll('path').data(base.counties).join('path')
    .attr('class', 'county').attr('d', (d) => d.d).attr('data-id', (d) => d.id)
    .on('mousemove', (ev, d) => {
      const rows = (byCounty.get(d.id) || []).filter(visible), st = stOfFips(d.id);
      showTip(`<b>${esc(d.name)}, ${st.abbr}</b>${rows.length ? `${plural(rows.length, 'policy', 'policies')}: ${Object.entries(d3.rollup(rows, (v) => v.length, (p) => p.type)).map(([t, n]) => `${n} ${T[t].toLowerCase()}`).join(', ')}` : 'No local restriction in the database'}`, ev);
    })
    .on('mouseleave', hideTip)
    .on('click', (ev, d) => { if ((byCounty.get(d.id) || []).some(visible)) showCounty(d.id); });
  rs.g.append('g').selectAll('path').data(base.states).join('path').attr('class', 'stateline').attr('d', (d) => d.d);

  $('#rsTitle').textContent = `${fmt(R.total)} local restrictions on data centers have passed, in ${fmt(R.counties)} counties across ${fmt(R.states)} states`;
  $('#rsLede').innerHTML = `Most are temporary: ${fmt(R.moratorium)} of the ${fmt(R.total)} (${pct(R.moratorium, R.total)}) are <b>moratoria</b>, which pause new projects for a set time. Another ${fmt(R.ban)} are bans and ${fmt(R.zoning)} are zoning and other rules. Nearly all of this is recent: ${fmt(R.peak.total)} passed in ${R.peak.year}${R.peak.year === asOfYear ? ' so far' : ''}.`;
  $('#rsKpis').innerHTML = [
    [fmt(R.total), 'local policies passed or enacted', `of ${fmt(R.localRows)} local entries in the database`],
    [fmt(R.moratorium), 'moratoria', `${fmt(R.activeMoratoria)} still in force, ${fmt(R.expired)} expired by ${day(S.asOf)}`],
    [fmt(R.ban), 'bans', 'on data centers or on a class of them'],
    [fmt(R.zoning), 'zoning & other rules', 'siting, land use, noise, water and similar'],
  ].map(([b, s, m]) => `<div class="kpi"><b>${b}</b><span>${s}</span><small>${m}</small></div>`).join('');

  const polLine = (p) => `<li><span class="badge ${p.type}">${esc(T[p.type])}</span>${p.expired ? '<span class="badge exp">expired</span>' : ''}<br><b>${esc(p.name)}</b>
    <small>${esc(p.locality)}, ${p.state} · ${p.status === 'Passed' ? 'passed' : 'enacted'} ${p.date ? day(p.date) : '(no date listed)'}${p.end ? ` · ${p.expired ? 'ended' : 'runs to'} ${day(p.end)}` : ''}</small>
    ${p.description ? `<span>${esc(p.description)}</span><br>` : ''}<small>Mechanisms as listed: ${esc(p.mechanisms)}${p.url ? ` · ${link(p.url, 'Source')}` : ''}</small></li>`;
  const newest = (a, b) => (b.date || '').localeCompare(a.date || '');
  const rsPanel = $('#rsPanel');
  const filterText = () => `${rsState.type === 'all' ? 'all types' : T[rsState.type].toLowerCase()}${rsState.hideExpired ? ', expired moratoria hidden' : ''}`;
  function rsHome() {
    rsState.sel = null; rsState.selState = null; $$('#rsMap .county.sel').forEach((e) => e.classList.remove('sel'));
    const vis = policies.filter(visible);
    const topC = [...d3.rollup(vis, (v) => v.length, (p) => p.fips)].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8);
    rsPanel.innerHTML = `<h3>Explore the map</h3><p class="hint">Click a coloured county to read its policies, or a row in the table below for a whole state. The buttons and the legend filter both the map and this box.</p>
      <h3 style="margin-top:16px">Counties with the most policies</h3><p class="meta">Showing ${filterText()}. Hover a name to find it.</p>
      <ul class="list">${topC.map(([id, n]) => `<li><button class="row" data-county="${id}"><b>${esc(cName[id])}, ${stOfFips(id).abbr}</b><small>${plural(n, 'policy', 'policies')}</small></button></li>`).join('')}</ul>`;
  }
  function showCounty(id) {
    rsState.sel = id; rsState.selState = null;
    $$('#rsMap .county.sel').forEach((e) => e.classList.remove('sel'));
    const el = $(`#rsMap .county[data-id="${id}"]`); el.classList.add('sel'); el.parentNode.appendChild(el);
    const all = byCounty.get(id) || [], rows = all.filter(visible).sort(newest), st = stOfFips(id);
    rsPanel.innerHTML = `<button class="back" data-home="1">← Back to overview</button><h3>${esc(cName[id])}, ${esc(st.name)}</h3>
      <p class="meta">${plural(rows.length, 'policy', 'policies')} shown (${filterText()})${rows.length < all.length ? `; ${fmt(all.length - rows.length)} hidden by the filter` : ''}. Town and township actions appear under the county that contains them.</p>
      <ul class="list">${rows.map(polLine).join('')}</ul>`;
  }
  function showRsState(abbr) {
    rsState.selState = abbr; rsState.sel = null; $$('#rsMap .county.sel').forEach((e) => e.classList.remove('sel'));
    const rows = policies.filter((p) => p.state === abbr && visible(p)).sort(newest);
    rsPanel.innerHTML = `<button class="back" data-home="1">← Back to overview</button><h3>${esc(stName[abbr])}</h3>
      <p class="meta">${plural(rows.length, 'policy', 'policies')} shown (${filterText()}), newest first.</p><ul class="list">${rows.map(polLine).join('')}</ul>`;
  }
  function paint() {
    const vis = policies.filter(visible);
    countyPaths.each(function (d) {
      const t = strongest((byCounty.get(d.id) || []).filter(visible));
      this.setAttribute('class', `county${t ? ` has t-${t}` : ''}${rsState.sel === d.id ? ' sel' : ''}`);
    });
    $('#rsSummary').innerHTML = `Showing <b>${plural(vis.length, 'policy', 'policies')}</b> in <b>${plural(new Set(vis.map((p) => p.fips)).size, 'county', 'counties')}</b> across <b>${plural(new Set(vis.map((p) => p.state)).size, 'state')}</b> (${filterText()}). A county takes the colour of its strongest action: ban, then moratorium, then zoning.`;
    $$('#rsType button').forEach((b) => b.classList.toggle('on', b.dataset.v === rsState.type));
    $$('#rsLegend button').forEach((b) => b.classList.toggle('on', b.dataset.v === rsState.type));
    if (rsState.sel) { if ((byCounty.get(rsState.sel) || []).some(visible)) showCounty(rsState.sel); else rsHome(); }
    else if (rsState.selState) showRsState(rsState.selState); else rsHome();
  }
  const setType = (v) => { rsState.type = rsState.type === v && v !== 'all' ? 'all' : v; paint(); };
  $('#rsType').addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (b) setType(b.dataset.v); });
  $('#rsHideExpired').addEventListener('change', (ev) => { rsState.hideExpired = ev.target.checked; paint(); });
  $('#rsLegend').innerHTML = [['ban', 'var(--ban)', 'Ban'], ['moratorium', 'var(--mor)', 'Moratorium in force'], ['zoning', 'var(--zon)', 'Zoning & other rules']]
    .map(([v, c, t]) => `<button type="button" class="it" data-v="${v}"><span class="sw" style="background:${c}"></span>${t}</button>`).join('')
    + `<span class="it"><span class="sw" style="background:var(--mor-exp)"></span>Moratorium, all expired</span><span class="it"><span class="sw" style="background:var(--land);border:1px solid var(--line)"></span>No local restriction listed</span>`;
  $('#rsLegend').addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (b) setType(b.dataset.v); });
  rsPanel.addEventListener('click', (ev) => {
    const c = ev.target.closest('[data-county]');
    if (c) { showCounty(c.dataset.county); rs.to($(`#rsMap .county[data-id="${c.dataset.county}"]`).getBBox().width ? padBox($(`#rsMap .county[data-id="${c.dataset.county}"]`).getBBox(), 5) : null); }
    else if (ev.target.closest('[data-home]')) { rsState.sel = null; rsState.selState = null; rsHome(); rs.reset(); }
  });
  const padBox = (b, f) => ({ x: b.x - (b.width * (f - 1)) / 2, y: b.y - (b.height * (f - 1)) / 2, width: b.width * f, height: b.height * f });
  const hl = (ev, on) => { const c = ev.target.closest('[data-county]'); if (c) { const el = $(`#rsMap .county[data-id="${c.dataset.county}"]`); el.classList.toggle('hl', on); if (on) el.parentNode.appendChild(el); } };
  rsPanel.addEventListener('mouseover', (ev) => hl(ev, true)); rsPanel.addEventListener('mouseout', (ev) => hl(ev, false));
  rsPanel.addEventListener('focusin', (ev) => hl(ev, true)); rsPanel.addEventListener('focusout', (ev) => hl(ev, false));
  paint();

  const maxPol = Math.max(...S.restrictionStates.map((s) => s.policies));
  table($('#rsTable'), [
    { key: 'name', label: 'State', left: true, def: 'Click a row to zoom the map to that state and list its policies.', cell: (r) => esc(r.name) },
    { key: 'policies', label: 'Policies', def: 'Local policies in the Data Center Policy Database whose status is “Passed” or “Signed/Enacted”. Proposed, introduced, pending and failed local items, and all state and federal bills, are not counted.', cell: (r) => `<span class="bar" style="width:${Math.round((r.policies / maxPol) * 70)}px;background:var(--accent)"></span>${fmt(r.policies)}` },
    { key: 'counties', label: 'Counties', def: 'Distinct counties with at least one such policy. A town or township action counts toward the county that contains it.' },
    { key: 'moratorium', label: 'Moratoria', def: 'Policies that pause new data center approvals for a set time, whether or not the pause has since expired.' },
    { key: 'ban', label: 'Bans', def: 'Policies that prohibit data centers, or a class of them, without an end date.' },
    { key: 'zoning', label: 'Zoning & other', def: 'Everything else: zoning and land-use rules, setbacks, noise, water and energy conditions, and a few items such as tax exemptions that the database files as local policies.' },
    { key: 'expired', label: 'Expired moratoria', def: `Moratoria whose listed end date was before ${day(S.asOf)}, the day the data was retrieved.` },
  ], S.restrictionStates.filter((s) => s.policies > 0), { sort: 'policies', onRow: (abbr) => { showRsState(abbr); rs.to($(`#opMap .state[data-st="${abbr}"]`) ? stateBox(abbr) : null); $('#rsMap').scrollIntoView({ behavior: 'smooth', block: 'center' }); } });
  function stateBox(abbr) {
    const st = base.states.find((s) => s.abbr === abbr); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    $$(`#rsMap .county`).forEach((el) => { if (el.dataset.id.slice(0, 2) === st.id) { const b = el.getBBox(); x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.width); y1 = Math.max(y1, b.y + b.height); } });
    return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
  }
  $('#rsTableNote').innerHTML = `${fmt(R.states)} states have at least one passed local restriction; ${andList(R.top.map((s) => `${s.name} (${fmt(s.policies)})`))} have the most. Hover a column heading for its definition, click it to sort, and click a row to see that state.`;
  const py = R.perYear, first = py[0], last = py[py.length - 1];
  $('#rsChartNote').innerHTML = `Both charts are drawn from the same ${fmt(R.total)} policies as the map. They always show all of them; the map’s filters do not change them. The line chart leaves out ${plural(R.undated, 'policy', 'policies')} with no date listed, and ${last.year} is a partial year: the data ends on ${day(S.asOf)}.`;
  $('#rsSource').innerHTML = `<p><b>Source.</b> Bridges, L., et al. (2026). <i>The Data Center Policy Database</i>. DIGS Lab, University of Virginia. <a href="https://doi.org/10.17613/PVSTG-4A775" target="_blank" rel="noopener">https://doi.org/10.17613/PVSTG-4A775</a>. Full dataset downloaded from <a href="https://www.datacenterpolicy.com/database" target="_blank" rel="noopener">datacenterpolicy.com/database</a> on ${day(S.asOf)}; the most recent local action in it is dated ${day(R.latestRecord)}.</p>
    <p><b>What counts.</b> Of ${fmt(R.allRows)} entries in the database, ${fmt(R.localRows)} are local. The map keeps the ${fmt(R.total)} with status “Passed” or “Signed/Enacted”. The database lists mechanisms, not one type per policy, so each policy is filed under its strongest one. ${fmt(R.nonZoningOther)} of the “zoning &amp; other rules” have no zoning or land-use mechanism at all (for example tax exemptions), so not every item here restricts data centers.</p>
    <p><b>Last updated</b> ${day(S.asOf)}.</p>`;

  /* ================================================================ SECTION 3 */
  if (B) {
    const K = B.stats, near = K.nearMiles, b0 = K.bands[0];
    const propById = Object.fromEntries(B.proposals.map((p) => [p.id, p]));
    const polById = Object.fromEntries(policies.map((p) => [p.id, p]));
    const dayCount = (n) => (n >= 60 ? `${fmt(Math.round(n / 30.44))} months` : `${fmt(n)} days`);
    $('#bkTitle').textContent = `${fmt(K.linked)} of ${fmt(K.placesDated)} places that restricted data centers had a proposal within ${near} miles first`;
    $('#bkLede').innerHTML = `That is ${K.linkedShare}%. For an ordinary U.S. town on the same dates, the figure is ${b0.towns}%, or ${b0.townsSameState}% when each place is compared only with towns in its own state. Restrictions cluster near proposals, but ${fmt(K.placesDated - K.linked)} places acted with no proposal on record within ${near} miles.`;
    $('#bkKpis').innerHTML = [
      [fmt(K.places), 'places that passed a restriction', `the ${fmt(K.policies)} policies come from ${fmt(K.places)} towns and counties`],
      [K.linkedShare + '%', `followed a proposal within ${near} miles`, `${fmt(K.linked)} places; likely range ${K.linkedInterval[0]}–${K.linkedInterval[1]}%`],
      [b0.towns + '%', 'of ordinary towns, same dates', `${b0.townsSameState}% for towns in the same states`],
      [dayCount(K.medianGapDays), 'median wait', 'from the first nearby proposal being logged to the restriction'],
    ].map(([b, s, m]) => `<div class="kpi"><b>${b}</b><span>${s}</span><small>${m}</small></div>`).join('');

    const bkState = { show: 'linked', sel: null };
    const bk = makeMap('bk', '#bkMap', (k) => {
      const f = 1 / Math.pow(k, 0.62);
      bkPlaces.attr('r', (d) => (d.link ? 4.2 : 3.2) * f);
      bkProps.attr('transform', (d) => `translate(${d.x},${d.y}) scale(${f})`);
    });
    bk.g.append('g').selectAll('path').data(base.states).join('path').attr('class', 'state').attr('d', (d) => d.d);
    const placesXY = B.places.filter((p) => p.x !== null);
    const links = placesXY.filter((p) => p.link && propById[p.link.proposal]);
    const bkLines = bk.g.append('g').selectAll('line').data(links).join('line').attr('class', 'linkline')
      .attr('x1', (d) => d.x).attr('y1', (d) => d.y).attr('x2', (d) => propById[d.link.proposal].x).attr('y2', (d) => propById[d.link.proposal].y);
    const bkProps = bk.g.append('g').selectAll('path').data(B.proposals).join('path')
      .attr('class', (d) => `prop${d.linked ? '' : ' faint'}`).attr('d', 'M0,-4.2L4.2,0L0,4.2L-4.2,0Z').attr('transform', (d) => `translate(${d.x},${d.y})`)
      .on('mousemove', (ev, d) => showTip(`<b>${esc(d.name)}</b>${esc([d.city, d.state].filter(Boolean).join(', '))}<br>${esc(d.status)}<br>Logged ${day(d.created)}`, ev))
      .on('mouseleave', hideTip);
    const bkPlaces = bk.g.append('g').selectAll('circle').data(placesXY).join('circle')
      .attr('class', (d) => `place t-${d.type}${d.link ? '' : ' unlinked'}`).attr('cx', (d) => d.x).attr('cy', (d) => d.y).attr('r', (d) => (d.link ? 4.2 : 3.2))
      .attr('tabindex', 0).attr('aria-label', (d) => `${d.name}, ${d.state}`)
      .on('mousemove', (ev, d) => showTip(`<b>${esc(d.name)}, ${d.state}</b>${esc(T[d.type])}, first passed ${day(d.date)}<br>${d.link ? `Proposal ${d.link.miles} miles away, logged earlier` : d.nearestPriorMiles === null ? 'No earlier proposal on record' : `Nearest earlier proposal: ${d.nearestPriorMiles} miles`}`, ev))
      .on('mouseleave', hideTip)
      .on('click', (ev, d) => showPlace(d)).on('keydown', (ev, d) => { if (ev.key === 'Enter') showPlace(d); });
    const bkPanel = $('#bkPanel');
    const bkPaint = () => {
      const all = bkState.show === 'all';
      bkProps.classed('hide', (d) => !all && !d.linked);
      bkPlaces.classed('hide', (d) => !all && !d.link);
      $$('#bkShow button').forEach((b) => b.classList.toggle('on', b.dataset.v === bkState.show));
      $('#bkSummary').innerHTML = all
        ? `Showing all <b>${fmt(B.proposals.length)} proposals</b> and all <b>${fmt(placesXY.length)} places</b>. Faded marks have no link.`
        : `Showing the <b>${fmt(links.length)} places</b> that acted after a proposal had been logged within ${near} miles, each joined to the nearest such proposal.`;
    };
    function bkHome() {
      bkState.sel = null; $$('#bkMap .sel,#bkMap .hl').forEach((e) => e.classList.remove('sel', 'hl'));
      const closest = [...links].sort((a, b) => a.link.miles - b.link.miles || a.name.localeCompare(b.name)).slice(0, 8);
      bkPanel.innerHTML = `<h3>How to read the map</h3><p class="hint">A purple diamond is a data center proposal. A circle is a town or county that passed a restriction. A line joins a restriction to the nearest proposal that was logged before it, if one lay within ${near} miles. Click a circle for the details.</p>
        <h3 style="margin-top:16px">Closest pairs</h3><p class="meta">Restrictions passed nearest to an earlier proposal.</p>
        <ul class="list">${closest.map((p) => `<li><button class="row" data-place="${B.places.indexOf(p)}"><b>${esc(p.name)}, ${p.state}</b><small>${p.link.miles} miles from ${esc(propById[p.link.proposal].name)}</small></button></li>`).join('')}</ul>`;
    }
    function showPlace(d) {
      bkState.sel = d; $$('#bkMap .sel,#bkMap .hl').forEach((e) => e.classList.remove('sel', 'hl'));
      bkPlaces.filter((x) => x === d).classed('sel', true).raise();
      bkLines.filter((x) => x === d).classed('hl', true);
      if (d.link) bkProps.filter((x) => x.id === d.link.proposal).classed('hl', true).raise();
      const pr = d.link && propById[d.link.proposal], fp = d.link && propById[d.link.firstNearby];
      const rows = d.policyIds.map((id) => polById[id]).filter(Boolean).sort(newest);
      bkPanel.innerHTML = `<button class="back" data-home="1">← Back to overview</button><h3>${esc(d.name)}, ${esc(stName[d.state])}</h3>
        <p class="meta">${plural(d.policies, 'policy', 'policies')} · first passed ${day(d.date)} · placed at the ${d.located === 'town' ? `town of ${esc(d.matched)}` : 'centre of the county'}</p>
        ${d.link ? `<dl><dt>Nearest earlier proposal</dt><dd>${esc(pr.name)}${pr.city ? `, ${esc(pr.city)}` : ''}, ${pr.state} (${esc(pr.status.toLowerCase())})</dd><dt>Distance</dt><dd>${d.link.miles} miles</dd><dt>Logged</dt><dd>${day(pr.created)}</dd>
          <dt>First nearby proposal</dt><dd>${fp && fp.id !== pr.id ? `${esc(fp.name)}, logged ${day(fp.created)}` : 'the same one'}</dd><dt>Wait</dt><dd>${dayCount(d.link.gapDays)} from the first nearby proposal to this restriction</dd></dl>`
      : `<p><b>No link.</b> ${d.nearestPriorMiles === null ? 'No proposal had been logged anywhere before this place acted.' : `The nearest proposal logged before this place acted was ${d.nearestPriorMiles} miles away.`}${d.nearAnyTime ? ` A proposal within ${near} miles was logged later.` : ''}</p>`}
        <ul class="list">${rows.map(polLine).join('')}</ul>`;
    }
    $('#bkShow').addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (b) { bkState.show = b.dataset.v; bkPaint(); } });
    bkPanel.addEventListener('click', (ev) => {
      const r = ev.target.closest('[data-place]');
      if (r) { const d = B.places[+r.dataset.place]; showPlace(d); bk.to({ x: d.x - 45, y: d.y - 30, width: 90, height: 60 }); }
      else if (ev.target.closest('[data-home]')) { bkHome(); bk.reset(); }
    });
    const bkHover = (ev, on) => { const r = ev.target.closest('[data-place]'); if (r) { const d = B.places[+r.dataset.place]; bkPlaces.filter((x) => x === d).classed('hl', on); bkLines.filter((x) => x === d).classed('hl', on); } };
    bkPanel.addEventListener('mouseover', (ev) => bkHover(ev, true)); bkPanel.addEventListener('mouseout', (ev) => bkHover(ev, false));
    bkPaint(); bkHome();
    $('#bkLegend').innerHTML = `<span class="it"><svg width="14" height="14" aria-hidden="true"><path class="prop" d="M7,1L13,7L7,13L1,7Z"/></svg>Data center proposal</span>`
      + [['ban', 'Ban'], ['moratorium', 'Moratorium'], ['zoning', 'Zoning & other rules']].map(([t, l]) => `<span class="it"><svg width="14" height="14" aria-hidden="true"><circle class="place t-${t}" cx="7" cy="7" r="5"/></svg>${l}</span>`).join('')
      + `<span class="it"><svg width="26" height="14" aria-hidden="true"><line class="linkline" x1="1" y1="7" x2="25" y2="7"/></svg>Restriction followed a proposal within ${near} miles</span>`;

    const maxShare = Math.max(...K.bands.flatMap((b) => [b.share, b.towns, b.townsSameState]));
    const barLine = (label, v, col) => `<div class="barline"><span>${label}</span><i style="width:${(v / maxShare) * 100}%;background:${col}"></i><b>${v}%</b></div>`;
    $('#bkBands').innerHTML = `<div class="bandkey"><span class="it"><span class="sw" style="background:var(--accent)"></span> Places that restricted</span><span class="it"><span class="sw" style="background:var(--mute)"></span> All U.S. towns</span><span class="it"><span class="sw" style="background:var(--line)"></span> Towns in the same states</span></div>`
      + K.bands.map((b) => `<div class="bandrow"><div class="lab">${esc(b.label)}</div><div class="bars">${barLine(`Restricted (${fmt(b.places)})`, b.share, 'var(--accent)')}${barLine('All towns', b.towns, 'var(--mute)')}${barLine('Same-state towns', b.townsSameState, 'var(--line)')}</div></div>`).join('');
    $('#bkBandNote').innerHTML = `Each of the ${fmt(K.placesDated)} places is sorted by the distance to the nearest proposal logged before its first restriction. The comparison uses all ${fmt(K.comparisonTowns)} U.S. towns with a listed population, measured on the same dates. If restrictions were unrelated to proposals, the three bars in each row would be about the same length.`;
    const diff = (a, b) => `${a > b ? 'more' : 'less'} common`;
    $('#bkReading').innerHTML = `<ul>
      <li><b>Places that restrict are more often close to a proposal.</b> ${K.linkedShare}% had one logged within ${near} miles beforehand, against ${b0.towns}% of towns in general, a gap of ${Math.abs(K.linkedVsTowns)} points. Comparing only within the same states the gap is ${Math.abs(K.linkedVsTownsSameState)} points, so part of the pattern is simply that restrictions and proposals are in the same states.</li>
      <li><b>It differs by type.</b> ${['ban', 'moratorium', 'zoning'].map((t) => `${K.linkedByType[t].share}% of places whose strongest action is a ${T[t].toLowerCase().replace(/ rules$/, ' rule').replace('zoning & other rule', 'zoning or other rule')} (${fmt(K.linkedByType[t].linked)} of ${fmt(K.linkedByType[t].places)})`).join(', ')} followed a nearby proposal.</li>
      <li><b>The wait is short.</b> Half of the linked places acted within ${dayCount(K.medianGapDays)} of the first nearby proposal being logged.</li>
      <li><b>This is not proof of cause.</b> A proposal being logged nearby first does not show the restriction was a response to it. Towns near proposals may differ in other ways, and one large proposal can sit within ${near} miles of many towns.</li>
      <li><b>“Before” means logged before.</b> FracTracker records the day a row was added, not the day a project was announced, and its log starts on ${day(K.firstLogged)}. A project can be public for months before it is logged, so some real links are missed: ${K.nearAnyTimeShare}% of places have a proposal within ${near} miles if timing is ignored. Counting only the ${fmt(K.afterStart)} places that acted after the log began gives ${K.afterStartLinkedShare}%.</li>
      <li><b>The definition of a proposal matters.</b> Here it is every project that is not yet an existing facility (${fmt(K.proposals)} rows: ${Object.entries(K.proposalsByStatus).map(([k, v]) => `${fmt(v)} ${k.toLowerCase()}`).join(', ')}). With only the rows marked “Proposed” (${fmt(K.strictProposals)}), the share falls to ${K.strictLinkedShare}%.</li>
      <li><b>Locations are approximate.</b> ${fmt(K.locatedTown)} places are measured from the town itself and ${fmt(K.locatedCounty)} from the centre of their county, which in a large county can be tens of miles from where people live. ${fmt(K.townLevelFallback)} town actions could not be found in the gazetteer and also use the county centre.</li>
      <li><b>The comparison towns are a choice.</b> They are every U.S. populated place with a listed population in GeoNames. A different set, for example only larger towns, would give a different baseline.</li>
    </ul>`;
    $('#bkSource').innerHTML = `<p><b>Sources.</b> Proposals: data provided by FracTracker Alliance (${asOfYear}), <a href="https://www.fractracker.org/data-centers/" target="_blank" rel="noopener">fractracker.org/data-centers</a>. Restrictions: Bridges et al. (2026), The Data Center Policy Database, <a href="https://doi.org/10.17613/PVSTG-4A775" target="_blank" rel="noopener">doi.org/10.17613/PVSTG-4A775</a>. Town locations and the comparison towns: <a href="https://www.geonames.org/" target="_blank" rel="noopener">GeoNames</a>, CC BY 4.0.</p>
      <p><b>Method.</b> Straight-line distance between each restricting place and each proposal; a link needs the proposal to be logged on an earlier day and to lie within ${near} miles. The comparison is exact, not sampled: every town is measured on every date. ${fmt(K.proposalsNoDate)} proposal rows with no usable date are left out. This is a simpler version of the instructor’s analysis: it has no hubs, state scatter plots or regression.</p>
      <p><b>Last updated</b> ${day(S.asOf)}.</p>`;
  } else {
    $('#backlash').innerHTML = '<p class="loading">The section 3 data file is missing. Run node scripts/build_backlash.mjs.</p>';
  }

  /* ================================================================ SECTION 4 + footer */
  if (window.renderHowTo) window.renderHowTo({ S, O, R, K: B && B.stats, fmt, day, esc, andList, pct, plural, link });
  $('#footer').innerHTML = `<p><b>U.S. Data Center Atlas</b> · Weiyu Tian · DPI 851M midterm, Harvard Kennedy School · Data retrieved ${day(S.asOf)}</p>
    <p>Operating sites: data provided by FracTracker Alliance (${asOfYear}), <a href="https://www.fractracker.org/data-centers/" target="_blank" rel="noopener">fractracker.org/data-centers</a>. Local restrictions: Bridges et al. (2026), The Data Center Policy Database, <a href="https://doi.org/10.17613/PVSTG-4A775" target="_blank" rel="noopener">doi.org/10.17613/PVSTG-4A775</a>. Town locations in section 3: GeoNames, CC BY 4.0. Base map: U.S. Census Bureau boundaries via us-atlas.</p>
    <p>Both sources are still being compiled. A blank area means nothing has been logged there, not that nothing exists.</p>`;
  route();
})();
