/* Section 4, parts 7 and 9: the prompts that were actually given and the problems that remain.
   Written by hand as a record of the work. Counts appear as {tokens} that howto.js fills from stats.json. */
window.HOW_PROMPTS = `
<p>I gave Claude some rules to use when cleaning the two datasets and building the site, including not using any of the instructor’s code to calculate the values in the datasets. While doing this, I also had GPT create a treemap to show some of the information and realized the colors didn’t match the colors on the map. I had GPT correct this for me. While looking at FracTracker’s map to get the colors, I saw they have no operating sites shown in {noStates} states and D.C. They admit their list is not complete. Of the two datasets, the one created by the university to include policies relating to data centers, and has a DOI, also has errors, including one county in South Carolina listed as being in Alabama.</p>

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
  <li><b>Both sources change weekly.</b> Every number on this site describes the files retrieved on the “Last updated” date in each section, not today.</li>
</ul>`;
