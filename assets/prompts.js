/* Section 4, parts 7 and 9: the prompts that were actually given and the problems that remain.
   Written by hand as a record of the work. Counts appear as {tokens} that howto.js fills from stats.json. */
window.HOW_PROMPTS = `
<h3>The prompts, in order</h3>
<div class="prompt"><span class="who">Prompt 1 · Weiyu</span>Pasted the midterm assignment (build your own copy of the atlas; sections 1, 2 and 4 required, section 3 optional; submit the site link, a Datawrapper line chart, a Flourish treemap and an AI statement) and asked Claude, in Chinese, to take a look at it first.</div>
<p>Claude read the instructor’s atlas and its build notes and listed what the assignment needs and what only the student can do. It did not build anything yet.</p>

<div class="prompt"><span class="who">Prompt 2 · Weiyu</span>“Build my U.S. Data Center Atlas midterm assignment from scratch, strictly following the instructor’s original instructions. … First, carefully read Section 4, ‘How Claude built this site,’ and follow the instructor’s workflow and required prompts. Do not copy the instructor’s existing source code. … Never hard-code any statistical counts, percentages, rankings or conclusions. Generate all statistics directly from the source data using reproducible scripts. Follow the instructor’s exact inclusion and exclusion criteria. Validate missing values, duplicates, coordinates, dates, policy statuses and categories. … Do not substitute screenshots, custom replicas or the instructor’s published charts. … Report unresolved errors or discrepancies rather than hiding them. … Do not generate my personal AI statement.”</div>
<p>This one prompt set the rules for everything below. It also named the three required sections, the two sources, the two charts and the GitHub Pages deployment.</p>

<div class="prompt"><span class="who">Prompt 3 · Weiyu</span>“下载好了” (“They’re downloaded”), after saving the two source files to her computer so Claude could read them.</div>
<div class="prompt"><span class="who">Prompts 4 onward · Weiyu</span>Short messages while publishing: choosing to have ChatGPT (which is linked to her Flourish account) build the treemap, asking where to click on GitHub to create the repository and switch on Pages, and pasting the finished Flourish link.</div>
<div class="prompt"><span class="who">Later prompt · Weiyu</span>After the first three sections were live, asked what section 3 was and said, in Chinese, “we want to add it”, then “go ahead, and get the file for me.” Claude had offered a full version (with hubs and a regression) or a simpler one and recommended the simpler one; it was built that way.</div>
<div class="prompt"><span class="who">Prompt written by Claude, given to ChatGPT by Weiyu</span>“Create a Flourish Treemap (Hierarchy template) from the attached CSV and publish it publicly. Use the CSV exactly as given … Nesting: State, then Policy type. Size by: Policies. … Do not change, add, merge or drop any rows. … After publishing, report the public URL, the sum of all values and the number of states shown.”</div>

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
