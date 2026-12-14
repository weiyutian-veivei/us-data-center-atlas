/* Section 4, parts 7 and 9: the prompts that were actually given and the problems that remain.
   Written by hand as a record of the work. Counts appear as {tokens} that howto.js fills from stats.json. */
window.HOW_PROMPTS = `
<p>The site was built by prompting Claude. Weiyu first pasted the assignment and asked Claude to read it before building anything. One main prompt then set the rules for the whole build: start from scratch and follow the instructor’s workflow, do not copy his code, produce every number from the source data with scripts, validate the data, report problems instead of hiding them, and do not write the AI statement. The remaining messages were short: confirming that the two source files had been downloaded, asking for section 3 to be added, and passing a prompt to ChatGPT, which built the Flourish treemap from the data file this build produced.</p>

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
