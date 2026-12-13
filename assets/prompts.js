/* Section 4, parts 7 and 9: the prompts that were actually given and the problems that remain.
   Written by hand as a record of the work. Counts appear as {tokens} that howto.js fills from stats.json. */
window.HOW_PROMPTS = `
<p>The site was built in one working session with Claude (model Claude Fable 5.2), running in the Claude app with Claude Code’s tools: a shell, file editing, a browser and a link to GitHub. The instructor’s “How Claude built this site” page was the brief. Its workflow was followed in order, but the code here was written from scratch; none of the instructor’s source code or data files was copied.</p>

<h3>The prompts, in order</h3>
<div class="prompt"><span class="who">Prompt 1 · Weiyu</span>Pasted the midterm assignment (build your own copy of the atlas; sections 1, 2 and 4 required, section 3 optional; submit the site link, a Datawrapper line chart, a Flourish treemap and an AI statement) and asked Claude, in Chinese, to take a look at it first.</div>
<p>Claude read the instructor’s atlas and its build notes and listed what the assignment needs and what only the student can do. It did not build anything yet.</p>

<div class="prompt"><span class="who">Prompt 2 · Weiyu</span>“Build my U.S. Data Center Atlas midterm assignment from scratch, strictly following the instructor’s original instructions. … First, carefully read Section 4, ‘How Claude built this site,’ and follow the instructor’s workflow and required prompts. Do not copy the instructor’s existing source code. … Never hard-code any statistical counts, percentages, rankings or conclusions. Generate all statistics directly from the source data using reproducible scripts. Follow the instructor’s exact inclusion and exclusion criteria. Validate missing values, duplicates, coordinates, dates, policy statuses and categories. … Do not substitute screenshots, custom replicas or the instructor’s published charts. … Report unresolved errors or discrepancies rather than hiding them. … Do not generate my personal AI statement.”</div>
<p>This one prompt set the rules for everything below. It also named the three required sections, the two sources, the two charts and the GitHub Pages deployment.</p>

<div class="prompt"><span class="who">Prompt 3 · Weiyu</span>“下载好了” (“They’re downloaded”), after saving the two source files to her computer so Claude could read them.</div>
<div class="prompt"><span class="who">Prompts 4 onward · Weiyu</span>Short messages while publishing: choosing to have ChatGPT (which is linked to her Flourish account) build the treemap, asking where to click on GitHub to create the repository and switch on Pages, and pasting the finished Flourish link.</div>
<div class="prompt"><span class="who">Later prompt · Weiyu</span>After the first three sections were live, asked what section 3 was and said, in Chinese, “we want to add it”, then “go ahead, and get the file for me.” Claude had offered a full version (with hubs and a regression) or a simpler one and recommended the simpler one; it was built that way.</div>
<div class="prompt"><span class="who">Prompt written by Claude, given to ChatGPT by Weiyu</span>“Create a Flourish Treemap (Hierarchy template) from the attached CSV and publish it publicly. Use the CSV exactly as given … Nesting: State, then Policy type. Size by: Policies. … Do not change, add, merge or drop any rows. … After publishing, report the public URL, the sum of all values and the number of states shown.”</div>

<h3>What Claude did, step by step</h3>
<ol>
  <li><b>Read the workflow.</b> The instructor’s build notes list 41 prompts in nine groups (A to I). Groups A to D, F, G, H and I were followed. Group E, the optional “Backlash next door” analysis, was added later in a simpler form.</li>
  <li><b>Checked the data before building</b> (instructor’s prompts 1 to 3). Opened both sources in a browser, counted rows by status, type and level, looked for missing coordinates, bad dates, duplicates and misspelled places. Compared the two filtered totals with the instructor’s published figures.</li>
  <li><b>Got the raw files.</b> Claude’s own workspace cannot download from the web, so Weiyu saved the two CSV files from the sources’ own download options and Claude copied them, unchanged, into <code>data/raw/</code>.</li>
  <li><b>Wrote the build script</b> (<code>scripts/build.mjs</code>): filters, cleaning, county matching, the policy-type rule, the state tables, the two chart files and the validation report.</li>
  <li><b>Matched every policy to a county.</b> {corrections} localities did not match by name. Each was looked up and recorded with a reason in <code>data/manual/county_overrides.csv</code>, including a South Carolina county that the database files under Alabama.</li>
  <li><b>Built the local-restrictions map</b> (prompts 6 to 8, 12, 38, 39): county colours by strongest action, lighter for expired moratoria, type buttons, a clickable legend, a “hide expired” box, a county info box and a state table.</li>
  <li><b>Built the operating-sites map</b> (prompts 13 to 16, 36, 37, 40, 41): dots sized by class, orange for pushback, dashed for uncertain locations, zoom, tooltips, a details box with pushback links, search on Enter, and a state table with column definitions.</li>
  <li><b>Combined them</b> into one site with tabs, operating data centers first (prompt 17), and checked desktop and phone widths in light and dark mode (prompt 18).</li>
  <li><b>Wrote an independent check</b> (<code>scripts/verify.py</code>) that recounts everything from the raw files in a second language and compares it with the site (prompt 27).</li>
  <li><b>Made the two charts</b> from files written by the build (prompts 9 to 11, 30 to 32). Claude built and published the per-year line chart in Weiyu’s Datawrapper account through the browser. Claude could not sign in to Flourish, so ChatGPT built the state-by-type treemap in Weiyu’s Flourish account from the build’s CSV. Claude then opened the published treemap, read the data it contains and compared it row by row with the CSV: the rows are identical. Its first version used different colours from the map; Weiyu had ChatGPT restyle it to the map’s three colours and Claude checked the data again afterwards. Both charts are embedded with the embed codes those services provide (prompt 33).</li>
  <li><b>Added section 3 afterwards</b> (prompts 20, 21, 23 and 26, in simplified form). Downloaded the GeoNames U.S. file for town coordinates, grouped the policies into places, measured each place’s distance to every proposal logged before it, and compared the result with every U.S. town on the same dates. No random sampling is used, so the numbers are the same on every run.</li>
  <li><b>Wrote this page</b> (prompt 28) and <b>published</b> the repository to GitHub Pages (prompts 34 and 35).</li>
</ol>

<h3>Where this build differs from the instructor’s</h3>
<ul>
  <li>The instructor’s site is one file with the data beside it. This one separates raw data, scripts, generated data and page code, and adds a second-language recount.</li>
  <li>The policy download no longer has a single type column, so the type rule in part 2 had to be written for this build. The total matches the instructor’s; the split between types may not.</li>
  <li>“Expired” is judged on the retrieval date, and the page has no timeline or play button.</li>
  <li>Section 3 is a simpler version of the instructor’s: distance, timing and a comparison with ordinary towns, without the hubs, state scatter plots, regression or animation. Its figures are not expected to equal his, because the definitions of a proposal, of the comparison towns and of “before” are this build’s own and are stated on the page.</li>
</ul>`;

window.HOW_KNOWN = `
<ul>
  <li><b>Wrong-state errors can hide.</b> A policy filed under the wrong state is caught only when that state has no county of that name. One was caught. Others could exist where the county name is common to both states. The {total} source links were not read one by one.</li>
  <li><b>Towns spanning several counties</b> are drawn in the first county the database lists, which is not always where most of the town is. Aurora, Illinois is listed with DuPage first, so its policies make DuPage County look busier than it is.</li>
  <li><b>Moratoria with an end date earlier than their passage date: {badEnd}.</b> They are shown as expired, as the dates say, but one of each pair of dates is probably a typing error.</li>
  <li><b>“Zoning &amp; other rules” is a catch-all.</b> It includes a few tax exemptions and transmission items that do not restrict data centers. They are kept because the assignment’s rule is “local and passed”, and they are counted in the checks table above.</li>
  <li><b>Section 3 rests on a logging date.</b> FracTracker’s date is when a row was typed in, not when a project was announced, so “the proposal came first” really means “the proposal was logged first”. County-level restrictions are measured from the centre of the county. The section shows an association and cannot show that proposals cause restrictions.</li>
  <li><b>Sites sharing one address</b> sit exactly on top of each other on the map. Use the state list or search to reach each one.</li>
  <li><b>The policy file must be downloaded by hand</b> at every update; the site offers no address a script can fetch.</li>
  <li><b>Both sources change weekly.</b> Every number on this site describes the files retrieved on the date shown in the footer, not today.</li>
</ul>`;
