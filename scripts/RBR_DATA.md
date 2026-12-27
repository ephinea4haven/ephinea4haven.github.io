# RBR Data Sources and Automation Limits

## Summary

Most objective RBR data can be automated, but tier ratings cannot be generated
automatically as they are.

- The candidate quest pool, mechanics, the Wiki's current rotation, quest EXP and
  enemy counts can already be fetched automatically.
- Drop rates can be joined with the repository's existing Ephinea drop tables.
- Prices can be joined with the existing Price Guide scrape.
- Tiers still need human review, because they reflect routes, clear times, party
  requirements, execution difficulty, market liquidity and the author's
  preferences.

The home page RBR cards and the detail page's tier chart share the ratings and
`recommendedSectionIds` in `data/rbr/tiers.json`, and their colors come from the
site's BB drop table palette. The home page shows the recommended color through a
colored top border, a Section ID icon and the ID name, along with the tier and rating
date, and makes clear the rating is an unofficial farming value assessment. The
rotation is still read from `data/rbr/source.json`, so the current quests, colors
and ratings are never hard-coded in the page. After the sync script writes a new
rotation, `npm run build` updates both the home page cards and the detail page
data. The sync script itself does not commit or deploy; changes reach production
only after they are committed, pushed and published through Pages.

Each home card links to `/guide/rbr.html#rbr-quest-<abbreviation>` in the current
language. All 58 candidates have a recommendation-row anchor, including quests
that share a row. The page positions the requested row after the asynchronous
Tracker and current-week highlights finish, including when the Tracker fails.

## Data chain

```text
Ragol Boost Road Wiki ──> candidate pool (EP1 23 / EP2 21 / EP4 14) and boost rules
In-game `/rbr` ────────> this week's three quests (the only authoritative source)
RagolBoostRoad template ─> Ephinea Wiki mirror and candidate diff baseline
58 quest Wiki pages ───> episode, category, Ultimate EXP, enemy count
Ephinea drop tables ───> enemy × Section ID × item × base drop rate
Price Guide ───────────> item price ranges
Player measurements ───> route, party size, clear time, failure rate
                           │
                           └──> expected drops per run / value per hour / suggested ID
                                      │
note tiers + human judgment ─────────> final tier
```

## Implemented generator

Run:

```bash
python3 scripts/build_rbr_data.py
python3 -m unittest scripts/test_build_rbr_data.py
```

Output: `data/rbr/source.json`

## Weekly update entry point

RBR no longer polls the Ephinea Wiki on a GitHub Actions schedule. The old
`sync-rbr.yml` was retired, because the Wiki is only a mirror that can lag behind
and cannot stand in for the game server's actual rotation.

Each week the maintainer provides the raw output of the in-game `/rbr` command and
confirms the three quest abbreviations for Episodes 1, 2 and 4. The current
planner accepts only those three separated abbreviations and cannot yet parse the
raw `/rbr` text directly. It validates the input, the Tracker state, the site
projection and the Ephinea Wiki candidate diff. Site data updates are not run by a
scheduled job. The two Ephinea Wiki templates can be updated explicitly by the
locally authenticated publisher.

During the Sunday RBR update, also inspect every open PR in this repository.
Review dependency release notes, changed files and CI results; prepare applicable
updates or fixes on local `master` alongside the site snapshot. Record included
and deferred PR numbers with reasons in that week's update record. Run
`npm run release:prepare` on the combined final changes before asking the
maintainer to accept the site release. PR review does not authorize a push,
merge or deployment; the Git workflow in `AGENTS.md` still applies.

## Automation status

Read-only research and plan validation are complete:

- the in-game `/rbr` command is established as the only authoritative source for
  the current rotation;
- the three quest abbreviations, episode assignment, week and Tracker state are all
  validated;
- candidate Wikitext, revisions and diffs are generated for both Ephinea Wiki
  templates;
- the site's current and Tracker projection is generated and passes the same
  structural checks as the candidate Wiki templates;
- candidate Wikitext is previewed only through `action=parse`, with no external
  writes.

A cross-target publishing flow of "enter `/rbr` once and update both the site and
the Ephinea Wiki automatically" is not implemented:

- there is no parser for raw `/rbr` text;
- the planner and Wiki publisher do not write or commit the site's
  `data/rbr/source.json`; the site snapshot is updated by the generator with human
  review, a commit and a Pages release;
- the local publisher handles only the two Ephinea Wiki templates and does not
  commit to the site;
- there is still no ordered publishing, partial failure recovery or idempotent
  retry across the two targets.

The `localProjection` and Wiki diff from the read-only planner are therefore
candidate results, not publication records. Only the per-template revisions and
post-write verification returned by `publish_rbr_update.py` count as Wiki
publication records.

## Known update paths for both targets

The site is not MediaWiki; it is a static GitHub Pages site published from a Git
repository. Its update path is already defined: update `data/rbr/source.json`
with the three quests from the in-game `/rbr`, run the RBR tests and the production
build, commit to `master`, and publish through the Pages workflow. What is missing
is an implementation that builds a complete snapshot directly from `/rbr` input and
runs that publishing chain; the existing `localProjection` cannot replace it.

The Ephinea Wiki uses the standard MediaWiki Action API. The local publisher opens
an in-memory cookie session, logs in through `clientlogin`, fetches a CSRF token,
reads the latest revision and timestamp of both templates, and submits
`action=edit` with `baserevid`, `basetimestamp` and `starttimestamp`, re-reading to
verify after each write. If one template succeeds and the run is then interrupted,
a rerun recognizes the intermediate state and completes only the remaining template.
Any unknown inconsistent state stops the run.

The site and the Wiki share no transaction, so they cannot be claimed to update
"atomically together". The two templates within the Wiki are not a single
transaction either, but the publisher records each template's revision and allows
safe retries from the same input.

## Syncing the site after someone else updates the Wiki

When the maintainer asks to adopt an already-updated Wiki, the site can be synced
through the generator. This does not mean the in-game `/rbr` was checked
independently. First check the current quests, episode assignment, Tracker and UTC
Sunday date, then review the snapshot diff:

```bash
python3 scripts/build_rbr_data.py --require-current
git diff -- data/rbr/source.json
npm run test:rbr
npm run build
```

The production build and browser tests read the item-name authority. When the
sibling checkout is not `../dropcharts`, set `DROPCHARTS_I18N_AUTHORITY` to its
`i18n_names.json`, as described in `docs/DEPLOYMENT.md`.

When the mirror date is stale or the Tracker is inconsistent, `--require-current`
prints `RBR rotation pending` and exits with status 0 without writing files, so the
exit code alone does not prove a sync happened. When the local snapshot already
belongs to the current week, the option skips fetching entirely. To re-check the
remote content, use a separate temporary output path.

If the Wiki date is wrong, first generate a temporary diagnostic snapshot and check
the cause; never change an arbitrary old date to the current week automatically.
When the maintainer confirms that only the site's date should be corrected, fix
`current.week` in the site snapshot, keep `expectedWeek` and `isFresh` consistent,
and remove the resolved date warning. Keep any other warnings and the source
revisions actually read. The update record keeps the Wiki's original date and the
reason for the site correction, so a manual correction is never mistaken for source
data.

After review, commit and push to `master`, and confirm that both the `build` and
`deploy` jobs of the matching Pages run succeed. Site releases and Ephinea Wiki
edits are recorded separately, and a site date correction never modifies the
remote templates.

### 2026-09-06 update record

- The maintainer asked to sync a Wiki that someone else had updated; the in-game
  `/rbr` was not read this time.
- The current template was read at revision `43522` and the Tracker at revision
  `43520`, and both list the same quests: EP1 `SU2`, EP2 `LSR`, EP4 `WoL2`. The
  candidate pool is still 58 quests.
- The Wiki template was labeled `05 September 2026` when read, while the current
  UTC Sunday was `06 September 2026`. With the maintainer's confirmation, the site
  date was corrected to September 6. The Ephinea Wiki was not edited.
- Data sync commit `fde585f`; date correction and release dependency fix commit
  `e2c7678`. The latter updated `fast-uri` to `3.1.7` and `qs` to `6.16.0`,
  clearing the dependency audit blocker.
- 54 local RBR tests and the production build passed. The first full local browser
  run passed 116 tests with 1 anchor positioning failure, which passed when rerun on
  its own. CI passed all 117 browser tests, and the dependency audit, business
  tests, reproducible build and Pages deployment all succeeded. The release run was
  `34004094751`; it was cleaned up on 2026-09-14 at the maintainer's request, and
  its logs are no longer available.

### 2026-09-13 update record

- The maintainer provided an in-game `/rbr` screenshot confirming EP1
  `Scarlet Realm #1` (`SR1`), EP2 `Lost DEMON'S RAILGUN` (`LDR`) and EP4
  `War of Limits 5` (`WoL5`).
- The Wiki's current template was still revision `43522`, with the original date
  text `5 September 2026`. Following the confirmed September 6 record above, only
  the old week date in this run's planning input was corrected before running the
  existing quest pool, episode, Tracker advancement and MediaWiki render preview
  checks. The remote templates were updated directly to the current week,
  `13 September 2026`, without adding general date tolerance or changing the
  publisher's validation rules.
- At the maintainer's request, both templates were submitted with their original
  revisions and timestamps and read back one by one:
  [current quests revision 43587](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoad&oldid=43587)
  and
  [Tracker revision 43588](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoadTracker&oldid=43588).
- The site then generated a complete snapshot from these two published revisions
  through `build_rbr_data.py --require-current`. The objective data for all 58
  quests was unchanged, and the enemy count notes for the 5 random-spawn quests
  were kept.
- 54 local RBR tests, the production build, and browser tests covering the RBR
  Tracker and the tier chart's current quest markers passed. The site's current
  quests and Tracker were also checked one by one against the reviewed publishing
  plan and match exactly.

### 2026-09-20 update record

- The maintainer provided an in-game `/rbr` screenshot confirming EP1
  `Sweep-up Operation #1` (`SU1`), EP2 `Penumbral Surge #1` (`PS1`) and EP4
  `Sweep-up Operation #13` (`SU13`).
- The read-only planner found the Wiki current template still at revision
  `43587` (September 13), while Tracker revision `43611` already matches the
  screenshot. Candidate validation and both MediaWiki render previews passed.
- The Wiki current template was subsequently published and read back at
  [revision 43613](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoad&oldid=43613).
  The already-correct Tracker required no edit.
- The site snapshot was regenerated from published revisions `43613` and
  `43611`. Its current quests and Tracker match the reviewed plan exactly;
  all 58 quest records, ratings and enemy-count warnings were retained.
- EP2 has no remaining possible quests this cycle; its reset belongs to the
  next weekly transition. The maintainer approved publishing both targets;
  this snapshot is included in the site release.
- 55 RBR tests, the production build and both home RBR browser tests passed
  for the updated rotation.

### 2026-09-27 update record

- The maintainer provided an in-game `/rbr` screenshot confirming EP1
  `Sweep-up Operation #3` (`SU3`), EP2 `The East Tower` (`TET`) and EP4
  `Sweep-up Operation #12` (`SU12`).
- The read-only planner found the current template still at revision `43613`
  (September 20), while Tracker revision `43637` already matches the screenshot,
  including the new EP2 cycle. Candidate validation and both MediaWiki render
  previews passed.
- The publisher updated the current template and read it back at
  [revision 43639](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoad&oldid=43639).
  The already-correct
  [Tracker revision 43637](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoadTracker&oldid=43637)
  required no edit.
- The site snapshot was regenerated with `build_rbr_data.py --require-current`
  from those verified revisions. Its September 27 rotation and Tracker match
  the reviewed plan; all 58 quest records and the 5 existing random-spawn
  warnings are unchanged.
- 55 RBR tests, the production build and 4 relevant browser tests passed,
  covering home cards, the UTC Sunday freshness boundary, versioned images,
  and Tracker/current tier markers in Chinese, English and Japanese.
- The maintainer accepted the local result and approved committing and pushing
  this snapshot to `master` for publication. Wiki verification and local site
  validation are complete; production publication is verified separately through
  the matching `Verify and deploy Pages` run's build, browser tests and deploy jobs.

### 2026-10-04 update record

- The maintainer provided an in-game `/rbr` screenshot confirming EP1
  `Mop-up Operation #1` (`MU1`), EP2 `Lost CHARGE VULCAN` (`LCV`) and EP4
  `New Mop-Up Operation #4` (`NMU4`).
- The read-only planner found the current template still at revision `43639`
  (September 27), while Tracker revision `43657` already matches the screenshot.
  Candidate validation and both MediaWiki render previews passed.
- The publisher updated the current template and read it back at
  [revision 43659](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoad&oldid=43659).
  The already-correct
  [Tracker revision 43657](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoadTracker&oldid=43657)
  required no edit.
- The site snapshot was regenerated with `build_rbr_data.py --require-current`
  from those verified revisions. Its October 4 rotation and Tracker match the
  reviewed plan exactly; all 58 quest records, boost rules and the 5 existing
  random-spawn warnings are unchanged.
- 55 RBR tests, the production build and 5 browser tests passed, covering home
  cards, the UTC Sunday freshness boundary, versioned images, Tracker/current
  tier markers in Chinese, English and Japanese, and lookup/Section ID interactions.
- After the maintainer reported that the public `Ragol Boost Road` article still
  showed the old rotation, browser inspection confirmed cached orange highlights
  on `SU3`, `TET` and `SU12`, despite Tracker revision `43657` containing the
  correct state. The article transcludes `RagolBoostRoadTracker`; checking template
  source alone had missed the stale rendered page.
- MediaWiki `action=purge` refreshed the article, `Main Page` and both templates.
  A fresh browser load of the article then matched all 58 planned Tracker states,
  including current `MU1`, `LCV`, `NMU4` and the three previous quests becoming
  unavailable. The Wiki home page and both rendered templates were also verified.
  No additional content edit or revision was needed.
- The maintainer accepted the result and approved committing and pushing this
  snapshot to `master` for publication. Wiki source and rendered-page verification
  and local site validation are complete. Production publication is verified
  separately through the matching `Verify and deploy Pages` run's build, browser
  tests and deploy jobs, followed by a check of the live site's rotation.
- [The first completed release run](https://github.com/ephinea4haven/ephinea4haven.github.io/actions/runs/37169356363)
  passed the build and two browser shards, but deployment was skipped because an
  item-list test treated the 24 prerendered rows as a single filtered result before
  the asynchronous item index finished loading. Delaying the index response
  reproduced the failure. The affected single-result tests now wait for the
  expected result count before checking names and images, retaining every original
  content assertion.
- Before pushing that test correction, the complete local business suite passed,
  the dependency audit reported zero vulnerabilities, and two production builds
  produced identical manifests. All 4,139 local browser tests passed with four
  workers and no retries in 5.4 minutes. The three affected tests also passed nine
  runs with a delayed index response. `AGENTS.md` now requires full local release
  validation before an approved push, so CI is not the first complete test pass.

### 2026-10-11 update record

- The maintainer provided an in-game `/rbr` screenshot confirming EP1
  `Lost ICE SPINNER` (`LIS`), EP2 `Anomalous Ordeal #3` (`AO3`) and EP4
  `War of Limits 1` (`WoL1`).
- The read-only planner found the current template still at revision `43659`
  (October 4), while Tracker revision `43679` already matches the screenshot.
  Candidate validation and both MediaWiki render previews passed.
- The publisher updated the current template and read it back at
  [revision 43680](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoad&oldid=43680).
  The already-correct
  [Tracker revision 43679](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoadTracker&oldid=43679)
  required no edit.
- The rendered `Main Page` still showed the October 4 rotation after
  publication; the article and both templates already rendered correctly. The
  browser API purge returned `purged: true` for all four titles. A fresh load
  then showed the October 11 date and three quests on the home page and current
  template, and all 58 Tracker states on the article and Tracker template matched
  the plan.
- The site snapshot was regenerated with `build_rbr_data.py --require-current`
  from those verified revisions. Its October 11 rotation and Tracker match the
  reviewed plan. The Wiki had also edited `Endless Nightmare 3` (revision
  `42632` to `43672`), so EN3's objective enemy counts changed from 311 to 292;
  the other 57 quest records, ratings and the 5 random-spawn warnings are
  unchanged.
- 56 RBR tests and the production build passed. The local item-name authority
  is the `../dropcharts` checkout at the CI-pinned `ea3e83e`, supplied through
  `DROPCHARTS_I18N_AUTHORITY`. The home RBR, RBR Section ID and site smoke
  browser suites passed all 6,023 tests.

### 2026-10-18 update record

- The maintainer provided an in-game `/rbr` screenshot confirming EP1
  `Sweep-up Operation #4` (`SU4`), EP2 `Sweep-up Operation #8` (`SU8`) and EP4
  `Sweep-up Operation #10` (`SU10`). The planner validated the October 18
  rotation, Tracker state and both MediaWiki render previews.
- The publisher updated the current template from revision `43680` and verified
  [revision 43706](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoad&oldid=43706).
  The already-correct
  [Tracker revision 43698](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoadTracker&oldid=43698)
  required no edit.
- The public Wiki home page still displayed the October 11 rotation. The browser
  API purge returned `purged: true` for the home page, RBR article and both
  templates. Fresh loads then confirmed the October 18 date and three quests on
  the home page and current template; all 58 rendered Tracker states on both the
  article and Tracker template matched the validated plan.
- The site snapshot was regenerated with `build_rbr_data.py --require-current`
  from the verified revisions. The rotation and Tracker are consistent; all 58
  quest records, boost rules and 5 existing random-spawn warnings are unchanged.
- 56 RBR tests, the production build and 14 relevant browser tests passed,
  covering home cards, the UTC Sunday boundary, recommendation anchors and
  Tracker failure handling, Section ID icons and RBR routes in all three
  languages, versioned images and current Tracker/tier markers. The build used
  `../dropcharts/i18n_names.json` through `DROPCHARTS_I18N_AUTHORITY`.
- The maintainer accepted the local result and explicitly approved aligning the
  documentation, committing, pushing and deploying this update. Wiki verification
  and local snapshot validation are complete. Publication follows the full local
  `npm run release:prepare` gate; the matching Pages workflow and live rotation
  are verified separately after the release push.
- The full local release gate passed: locked dependency installation, zero
  dependency vulnerabilities, all business tests, two identical production build
  manifests, CI smoke selection and all 6,325 browser tests with zero retries
  (9.6 minutes for the full browser suite).

### 2026-10-25 update record

- The maintainer provided an in-game `/rbr` screenshot confirming EP1
  `Anomalous Ordeal #1` (`AO1`), EP2 `Phantasmal World #3` (`PW3`) and EP4
  `New Mop-Up Operation #2` (`NMU2`). The planner validated the October 25
  rotation, Tracker state and both MediaWiki render previews.
- The publisher updated the current template from revision `43706` and verified
  [revision 43745](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoad&oldid=43745).
  The already-correct
  [Tracker revision 43744](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoadTracker&oldid=43744)
  required no edit.
- After publication, the public Wiki home page still displayed October 18.
  The normal browser purge confirmation forms were submitted for the home page,
  RBR article and both templates. The refreshed home page and current template
  show October 25 and the confirmed quests; all 58 rendered Tracker states on
  both the article and Tracker template match the plan.
- The site snapshot was regenerated with `build_rbr_data.py --require-current`
  from the verified revisions. Its rotation and complete Tracker match the plan;
  all 58 quest records, boost rules and 5 random-spawn warnings are unchanged.
- The maintainer accepted the local result and explicitly approved aligning the
  documentation, committing and pushing this update. Wiki verification and the
  local snapshot update are complete. Publication follows the full local
  `npm run release:prepare` gate; the matching Pages workflow and live rotation
  are verified separately after the release push.
- 56 RBR tests, the production build and 14 relevant browser tests passed,
  covering home cards, the UTC Sunday boundary, recommendation anchors and
  Tracker failure handling, Section ID icons and RBR routes in all three
  languages, versioned images and current Tracker/tier markers. The build used
  `../dropcharts/i18n_names.json` through `DROPCHARTS_I18N_AUTHORITY`.

- The full local release gate passed: locked dependency installation, zero
  dependency vulnerabilities, all business tests, two identical production build
  manifests, 22 CI smoke tests and all 6,337 browser tests with zero retries
  (8.4 minutes for the full browser suite).

### 2026-11-01 update record

- The maintainer provided an in-game `/rbr` screenshot confirming EP1
  `Lost HELL PALLASCH` (`LHP`), EP2 `The West Tower` (`TWT`) and EP4
  `War of Limits 3` (`WoL3`). The planner validated the November 1 rotation,
  Tracker state and both MediaWiki render previews.
- The publisher updated the current template from revision `43745` and verified
  [revision 43979](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoad&oldid=43979).
  The already-correct
  [Tracker revision 43977](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoadTracker&oldid=43977)
  required no edit.
- After publication, the public Wiki home page still displayed the October 25
  quests; the article and both templates already rendered correctly. The browser
  API purge returned `purged: true` for all four titles. Fresh loads then
  confirmed the November 1 date and three quests on the home page and current
  template; all 58 rendered Tracker states on both the article and Tracker
  template match the plan.
- EP1 has no remaining possible quests this cycle; its reset belongs to the next
  weekly transition. EP4 has only `SU14` remaining.
- The site snapshot was regenerated with `build_rbr_data.py --require-current`
  from the verified revisions. Its rotation and complete Tracker match the plan;
  all 58 quest records, boost rules and 5 random-spawn warnings are unchanged.
- 56 RBR tests, the production build and 20 relevant browser tests passed,
  covering home cards, RBR Section ID icons, RBR routes in all three languages,
  and RBR data and lookup interactions. The build used
  `../dropcharts/i18n_names.json` through `DROPCHARTS_I18N_AUTHORITY`.
- The first release gate failed `test_local_authority_is_the_pinned_revision`:
  the sibling checkout was one commit ahead of the CI pin. This release also
  moves the pin to `f8b2d5b`; see `docs/DEPLOYMENT.md`.
- The maintainer accepted the local result and explicitly approved deploying this
  update. Wiki verification and the local snapshot update are complete.
  Publication follows the full local `npm run release:prepare` gate; the matching
  Pages workflow and live rotation are verified separately after the release push.
- The full local release gate passed with the updated pin: locked dependency
  installation, zero dependency vulnerabilities, all business tests, two identical
  production build manifests, 24 CI smoke tests and all 6,339 browser tests with
  zero retries (9.9 minutes for the full browser suite).

### 2026-11-08 update record

- The maintainer supplied this week's quest list: EP1 `Scarlet Realm #4`
  (`SR4`), EP2 `Phantasmal World #1` (`PW1`) and EP4
  `Sweep-up Operation #14` (`SU14`). The planner validated the November 8
  rotation, Tracker transition and both MediaWiki render previews.
- The publisher updated and read back both templates:
  [current rotation revision 44090](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoad&oldid=44090)
  and [Tracker revision 44091](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoadTracker&oldid=44091).
  EP1 starts a new cycle with 22 possible quests remaining; EP4 has no remaining
  possible quests, so its reset belongs to the next weekly transition.
- The public home page and RBR article still displayed the previous rotation
  after publication. The browser API purge returned `purged: true` for the home
  page, article and both templates. Fresh requests confirmed November 8 and the
  three quests on the home page and current template; all 58 rendered Tracker
  states on both the article and Tracker template match the validated plan.
- The site snapshot was regenerated with `build_rbr_data.py --require-current`
  from the verified revisions. All 58 quests' objective data, boost rules and
  5 random-spawn warnings are unchanged; LHP's source revision advanced from
  `42643` to `43980` without changing its extracted data.
- 56 RBR tests, the production build and 14 relevant browser tests passed,
  covering home cards, the UTC Sunday boundary, recommendation anchors and
  Tracker failure handling, Section ID icons, RBR routes in all three languages,
  versioned images and Tracker/current tier markers. The build used
  `../dropcharts/i18n_names.json` through `DROPCHARTS_I18N_AUTHORITY`.
- The maintainer accepted the local result and explicitly approved deployment.
  Wiki publication and rendered-page verification are complete. Site publication
  follows the full local `npm run release:prepare` gate; the matching Pages
  workflow and live rotation are verified separately after the release push.
- The full local release gate passed: locked dependency installation, zero
  dependency vulnerabilities, all business tests, two identical production build
  manifests, 24 CI smoke tests and all 6,339 browser tests with zero retries
  (8.2 minutes for the full browser suite).

### 2026-11-15 update record

- The maintainer supplied this week's quest list: `Mop-up Operation #1`,
  `Anomalous Ordeal #4` and `Sweep-up Operation #11`. The candidate pool maps
  them to EP1 `MU1`, EP2 `AO4` and EP4 `SU11`; the planner validated the
  November 15 rotation, Tracker transition and both MediaWiki render previews.
- The publisher updated and read back both templates:
  [current rotation revision 44126](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoad&oldid=44126)
  and [Tracker revision 44127](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoadTracker&oldid=44127).
  EP4 reset as planned: its previous cycle was exhausted, so SU11 is current and
  the other 13 EP4 quests are possible again. EP1 and EP2 continue their cycles.
- Before the purge, the public home page still displayed the November 8 rotation
  alongside the new date. The browser API purge returned `purged: true` for the
  home page, article and both templates. Fresh requests then confirmed November
  15 and the three quests on the home page and current template; all 58 rendered
  Tracker states on both the article and Tracker template match the validated plan.
- The site snapshot was regenerated with `build_rbr_data.py --require-current`
  from the verified revisions (current rotation 44126, Tracker 44127). Quest
  data is unchanged except The West Tower, whose Wiki revision advanced from
  `42664` to `44094` and whose extracted Enemy Counts changed (Sinow Zoa 7 to 6,
  total 319 to 318).
- 56 RBR tests, the production build and 58 relevant browser tests passed
  (home RBR cards and failure handling, Section ID icons, RBR routes in all three
  languages, and home language and navigation). The build used
  `../dropcharts/i18n_names.json` through `DROPCHARTS_I18N_AUTHORITY`.
- Milestones: Wiki published and verified; site locally updated; site not yet
  deployed, pending the maintainer's acceptance review.
- The maintainer accepted the result and approved deployment.
- The full local release gate passed: locked dependency installation, zero
  dependency vulnerabilities, all business tests, two identical production build
  manifests, 24 CI smoke tests and all 6,339 browser tests with zero retries
  (14.8 minutes for the full browser suite, 20.9 minutes for the whole gate).

### 2026-11-22 update record

- The maintainer supplied this week's quest list: `Lost HELL PALLASCH`,
  `Sweep-up Operation #6` and `War of Limits 4`. The candidate pool maps them to
  EP1 `LHP`, EP2 `SU6` and EP4 `WoL4`; the planner validated the November 22
  rotation, the Tracker state (`resume-current`) and both MediaWiki render previews.
- The publisher updated and read back the current template:
  [current rotation revision 44328](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoad&oldid=44328).
  The already-correct
  [Tracker revision 44326](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoadTracker&oldid=44326)
  required no edit. The first publisher attempt failed with `assertuserfailed`
  (login not accepted) and succeeded unchanged on retry.
- Before the purge, the public home page still displayed the November 15 rotation
  alongside the new date. The browser API purge returned `purged: true` for the
  home page, article and both templates. Fresh requests then confirmed November 22
  and the three quests on the home page and current template; the article and
  Tracker template show LHP, SU6 and WoL4 as current and 44 possible quests,
  matching the plan (EP1 20, EP2 12, EP4 12).
- The site snapshot was regenerated with `build_rbr_data.py --require-current`
  from the verified revisions (current rotation 44328, Tracker 44326). Only the
  rotation, Tracker and source revisions changed.
- 56 RBR tests, the production build and 54 relevant browser tests passed
  (home RBR cards and failure handling, Section ID icons, home language and
  navigation). The build used `../dropcharts/i18n_names.json` through
  `DROPCHARTS_I18N_AUTHORITY`.
- Milestones: Wiki published and verified; site locally updated; site not yet
  deployed, pending the maintainer's acceptance review.

### 2026-11-29 update record

- The maintainer provided an in-game `/rbr` screenshot confirming EP1
  `Mop-up Operation #2` (`MU2`), EP2 `Penumbral Surge #1` (`PS1`) and EP4
  `War of Limits 2` (`WoL2`). The planner validated the November 29 rotation,
  Tracker transition and both MediaWiki render previews.
- The publisher updated and read back both templates:
  [current rotation revision 44419](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoad&oldid=44419)
  (from `44328`) and
  [Tracker revision 44420](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoadTracker&oldid=44420)
  (from `44326`).
- Before the purge, the public `Main Page` still displayed the previous rotation
  and the `Ragol Boost Road` article still showed the previous Tracker state
  (`LHP` and `SU6` current, `MU2` and `PS1` possible), while both templates
  already rendered the updated state. MediaWiki `action=purge` returned
  `purged: true` for all four titles (`Main Page`, `Ragol Boost Road`,
  `Template:RagolBoostRoad`, `Template:RagolBoostRoadTracker`). Fresh requests
  then confirmed `29 November 2026` and the three quests on `Main Page` and
  `Template:RagolBoostRoad`, and all 58 rendered Tracker states on both
  `Ragol Boost Road` and `Template:RagolBoostRoadTracker` matched the plan
  (`MU2`, `PS1`, `WoL2` current; 41 possible quests: EP1 19, EP2 11, EP4 11;
  14 unavailable).
- The site snapshot was regenerated with `build_rbr_data.py --require-current`
  from the verified revisions (current rotation `44419`, Tracker `44420`). All
  58 quests' extracted data, boost rules and 5 random-spawn warnings are
  unchanged; `War of Limits 4`'s Wiki revision advanced from `42668` to `44414`
  without changing its extracted data.
- 56 RBR tests, the production build and 54 relevant browser tests passed
  (home RBR cards and failure handling, Section ID icons, home language and
  navigation). The build read the sibling `../dropcharts/i18n_names.json`
  authority.
- Milestones: Wiki published and verified; site locally updated; site not yet
  deployed, pending the maintainer's acceptance review.
- The maintainer accepted the result and approved deployment.
- The full local release gate passed: locked dependency installation, zero
  dependency vulnerabilities, all business tests, two identical production build
  manifests, 24 CI smoke tests and all 6,339 browser tests with zero retries
  (11.4 minutes for the full browser suite).

### 2026-12-06 update record

- The maintainer provided an in-game `/rbr` screenshot confirming EP1
  `Endless Nightmare #1` (`EN1`), EP2 `Penumbral Surge #4` (`PS4`) and EP4
  `New Mop-Up Operation #1` (`NMU1`). The Wiki had already advanced both the
  quests and Tracker, but its current template incorrectly said `5 December 2026`.
- A read-only plan using the corrected UTC Sunday date verified all three quests,
  all 58 Tracker states and both MediaWiki render previews as `already-current`.
  The current template's date alone was corrected from revision `44547` to
  [revision 44548](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoad&oldid=44548)
  with conflict protection and post-edit readback. The already-correct
  [Tracker revision 44546](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoadTracker&oldid=44546)
  was left unchanged. The normal planner and publisher then both returned
  `already-current` for `06 December 2026`.
- Before cache refresh, the public `Main Page` still rendered the incorrect
  December 5 RBR date. MediaWiki `action=purge` confirmed `purged: true` for
  `Main Page`, `Ragol Boost Road` and both templates. Fresh public requests
  confirmed the December 6 date and all three quests on the home page and
  current template. Both the article and Tracker template rendered all 58 states
  exactly as revision `44546`: `EN1`, `PS4` and `NMU1` current; 38 possible;
  17 unavailable.
- The site snapshot was regenerated with `build_rbr_data.py --require-current`
  from current revision `44548` and Tracker revision `44546`. The 58 quest
  records, boost rules and 5 existing random-spawn warnings are unchanged.
  All 56 RBR tests, the production build and 54 relevant browser tests passed.
- Milestones: Wiki published and publicly verified; site locally updated and
  validated. The maintainer approved site deployment; Pages verification is
  pending.
- The first release gate found a moderate Terser advisory in the locked
  `5.51.2` dependency. The direct dependency and lockfile were updated to
  `5.51.4`. The full local release gate then passed: locked installation,
  zero dependency vulnerabilities, all business tests, two identical
  production build manifests, CI smoke tests and all 6,339 browser tests.

### 2026-12-13 update record

- The maintainer provided an in-game `/rbr` screenshot confirming EP1
  `Endless Nightmare #4` (`EN4`), EP2 `Penumbral Surge #2` (`PS2`) and EP4
  `New Mop-Up Operation #4` (`NMU4`). The planner validated the December 13
  rotation, all 58 Tracker states and both MediaWiki render previews.
- The authenticated publisher returned `already-current`. The
  [current rotation revision 44586](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoad&oldid=44586)
  and [Tracker revision 44584](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoadTracker&oldid=44584)
  required no edits.
- The public home page and current template showed December 13 and the three
  confirmed quests. The article and Tracker template both matched all 58
  planned states, with 3 current, 35 possible and 20 unavailable. No cache
  purge was needed.
- The site snapshot was regenerated with `build_rbr_data.py --require-current`.
  Its rotation, Tracker and source revisions match the reviewed plan. All 58
  quest records, boost rules and five random-spawn warnings are unchanged.
- The Sunday PR review found no open pull requests. The Wiki is publicly
  verified and the site snapshot is updated locally. Site deployment is
  pending the maintainer's acceptance.
- The first local release check stopped at the dependency audit. The lockfile
  was updated from `css-what` `8.0.0` to `8.1.0`, the patched version
  allowed by both existing dependency ranges.

### 2026-12-20 update record

- The maintainer supplied an in-game `/rbr` screenshot confirming EP1
  `Silent Afterimage #1` (`SA1`), EP2 `Penumbral Surge #6` (`PS6`) and EP4
  `Sweep-up Operation #10` (`SU10`). The planner and both render previews passed.
- The authenticated publisher returned `already-current`. The
  [current rotation revision 44647](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoad&oldid=44647)
  and [Tracker revision 44648](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoadTracker&oldid=44648)
  required no edits.
- The public home page and current template rendered the December 20 rotation.
  Both the RBR article and Tracker template matched all 58 planned states:
  3 current, 32 possible (EP1 16, EP2 8, EP4 8), and 23 unavailable. No purge
  was needed.
- The site snapshot was regenerated with `build_rbr_data.py --require-current`
  and matches the plan. All quest records, boost rules and five random-spawn
  warnings are unchanged.
- Reviewed all three open PRs. Included #59 (Angular framework 22.3.3 and CLI
  toolchain 22.3.1), #60 (axe-core/playwright 4.14.1) and #61 (marked 18.4.1),
  which contain patch fixes and passed their PR build checks. No PRs deferred.
- The first release check found a stale item dictionary. Regenerated it with
  `npm run sync:i18n` from the authoritative dropcharts file, adding the
  `State/Maintenance` entry. The complete local release gate then passed:
  locked dependency installation, zero vulnerabilities, all business tests
  (including 56 RBR tests), two identical production build manifests, 24 CI
  smoke tests and all 6,340 browser tests with zero retries (11.2 minutes).
- Wiki verification is complete. The site is updated locally, with deployment
  pending maintainer acceptance.
- After maintainer approval, release run `50564162251` stopped in the item-name
  test: the local authority had uncommitted changes despite its HEAD matching
  the CI pin `e34d127`. The dictionary was regenerated from a clean checkout of
  that commit, and the authority regression test now also checks the committed
  file bytes. The maintainer then requested publication of dropcharts first.
  Dropcharts commit `4f648c6d8c17fc805ba458ccfd84b7efb09e487f` includes the
  `State/Maintenance` entry, and both Haven workflows pin that commit. The
  dictionary was regenerated from this published revision.
- Dropcharts Pages run `50565871799` passed and the live DC/NGC build was
  verified. With the new authority pin, Haven's locked install, audit, business
  tests, reproducible builds and 24 smoke tests passed. The final full browser
  run passed 6,339 tests and timed out on the three-language price guide check.
  That check and the intermittent Combo state check from the previous run each
  passed three isolated runs with zero retries. The first full release gate
  had already passed all 6,340 tests with identical production inputs.

### 2026-12-27 update record

- The maintainer supplied an in-game `/rbr` screenshot confirming EP1
  `Anomalous Ordeal #2` (`AO2`), EP2 `Lost DEMON'S RAILGUN` (`LDR`) and EP4
  `War of Limits 1` (`WoL1`). The planner validated the December 27 rotation,
  all 58 Tracker states and both MediaWiki render previews.
- The publisher updated the current template from revision `44647` to
  [revision 44665](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoad&oldid=44665)
  and verified the readback. The already-correct
  [Tracker revision 44664](https://wiki.pioneer2.net/index.php?title=Template:RagolBoostRoadTracker&oldid=44664)
  required no edit.
- The public Wiki home page initially still showed the December 20 rotation.
  Cache purge returned `purged: true` for `Main Page`, `Ragol Boost Road` and
  both templates. Fresh public requests confirmed the December 27 date and
  all three quests on the home page and current template. The article and
  Tracker template each matched all 58 planned states: 3 current, 29 possible
  and 26 unavailable.
- The site snapshot was regenerated with `build_rbr_data.py --require-current`
  from the verified revisions. Its rotation and Tracker match the plan; all 58
  quest records, boost rules and five existing random-spawn warnings are unchanged.
- Reviewed all six open PRs and prepared their updates locally: #62 (Angular
  build, CLI and SSR 22.3.2), #63 (Pages artifact action 5.0.1), #64 (cborg
  7.0.1), #65 (Playwright 1.66.0), #66 (marked 18.4.2) and #67 (domutils
  4.1.2 and dom-serializer 3.2.0). Each PR's CI passed; none was deferred.
- The complete local release gate passed against the combined code and data
  changes: locked dependency installation, zero audit vulnerabilities, all
  business tests (including 56 RBR tests), two identical production builds,
  24 CI smoke tests and all 6,340 browser tests with zero retries (9.0 minutes).
- Wiki publication and public rendering are verified. The site is updated
  locally. The maintainer approved publication, and commit `bbdb372` was
  pushed to `master`. [Pages run 52053406167](https://github.com/ephinea4haven/ephinea4haven.github.io/actions/runs/52053406167)
  passed both `build` and `deploy`, including all 24 CI smoke tests. A fresh
  visit to the live home page confirmed `27 December 2026` and `AO2`, `LDR`,
  `WoL1` in the RBR panel. Both Wiki and site are deployed and verified.

### 2026-09-14 home page release record

- `548e78e` committed and released the home page tier, recommended ID and color
  display. The home page and the detail page's tier chart share rating and
  recommendation data; the current rotation and ratings were not changed.
- [Pages run 34821846682](https://github.com/ephinea4haven/ephinea4haven.github.io/actions/runs/34821846682)
  passed business tests, the production build, the repeated build comparison,
  1,386 browser tests and deployment.
- A live refresh of `https://www.psohaven.com/` confirmed that SR1, LDR and WoL5
  are all Tier D with recommended IDs Pinkal, Bluefull and Pinkal, and that the
  colored top border, color dot and the rating note `2025-11，非官方`
  (2025-11, unofficial) display correctly.

## Validating a Wiki update plan

The in-game `/rbr` command is the only authoritative source for the server's actual
rotation, and the server has no public RBR API. The first stage only validates the
update plan; it neither edits the Ephinea Wiki nor overwrites the site's
`data/rbr/source.json`:

```bash
python3 scripts/plan_rbr_update.py \
  --episode-1 EN3 \
  --episode-2 PS2 \
  --episode-4 NMU5
```

The planner reads the candidate pool, the current template and the Tracker,
confirms the Wiki is at most one week behind or already current, validates each
abbreviation's episode and the current round state, generates two candidate
Wikitexts, and runs a read-only render preview through MediaWiki `action=parse`.
The JSON output includes the source revisions, template diffs, preview HTML size
and the current and Tracker projection the site will use.

`.github/workflows/validate-rbr-update.yml` provides the same manual input entry
point. The workflow has only `contents: read` permission; it reads no Wiki
credentials, never calls `action=edit` and commits no files. It only validates the
plan and is not a publishing flow for the site or the Ephinea Wiki.

## Publishing the two Wiki templates locally

Credentials live in the Git-ignored `.secrets/ephinea-wiki.json`:

```json
{
  "username": "account name",
  "password": "account password"
}
```

The file must be readable and writable only by the current user:

```bash
chmod 600 .secrets/ephinea-wiki.json
```

Publish command:

```bash
python3 scripts/publish_rbr_update.py \
  --episode-1 EN3 \
  --episode-2 PS2 \
  --episode-4 NMU5
```

The publisher still runs the full plan and MediaWiki render preview first. If both
templates are already in the target state, it completes login and read
verification and returns `already-current`, without fetching a CSRF token or
making an empty edit. Credentials are never written to output, Git, command-line
arguments or cookie files.

### Public Wiki cache refresh SOP

Run this check after every weekly publication, including `already-current` and
runs where one template required no edit. The publisher verifies template source,
but does not check public-page rendering or purge caches. A correct source revision
can therefore coexist with an old rendered rotation, as observed on October 4.

1. Confirm that both template sources match the validated weekly plan. If the
   source is wrong, complete the normal publishing flow first; purging does not
   change Wikitext or repair an incorrect rotation.
2. Open the four ordinary public pages below and check their rendered content.
   On each Tracker, compare all 58 quest states with the plan, including the new
   current quests, previous quests and any Episode cycle reset. Orange (`#741`)
   means current, dark blue (`#123`) means possible, and no highlight means
   already selected this cycle. Account for the separate color-key cells.

   | Page | Required result |
   | --- | --- |
   | [Main Page](https://wiki.pioneer2.net/w/Main_Page) | RBR panel has the confirmed UTC Sunday date and three quests |
   | [Ragol Boost Road](https://wiki.pioneer2.net/w/Ragol_Boost_Road) | Embedded Tracker matches all planned states |
   | [RagolBoostRoad](https://wiki.pioneer2.net/w/Template:RagolBoostRoad) | Confirmed week and three quests |
   | [RagolBoostRoadTracker](https://wiki.pioneer2.net/w/Template:RagolBoostRoadTracker) | Tracker matches all planned states |

3. If source and display differ, purge all four pages. In a browser, append
   `?action=purge` to each ordinary URL, then submit its confirmation form; for
   example, [purge the RBR article](https://wiki.pioneer2.net/w/Ragol_Boost_Road?action=purge).
   See the [MediaWiki purge manual](https://www.mediawiki.org/wiki/Manual:Purge).
   To refresh all four together, open an ordinary `wiki.pioneer2.net` page first,
   then run this verified request in that page's browser console or browser
   automation context:

   ```javascript
   const titles = [
     'Main Page', 'Ragol Boost Road',
     'Template:RagolBoostRoad', 'Template:RagolBoostRoadTracker',
   ];
   const response = await fetch('/api.php', {
     method: 'POST',
     body: new URLSearchParams({
       action: 'purge', titles: titles.join('|'), format: 'json', formatversion: '2',
     }),
   });
   const result = await response.json();
   if (!response.ok || result.error || !titles.every(title =>
     result.purge?.some(page => page.title === title && page.purged === true))) {
     throw new Error(JSON.stringify(result));
   }
   console.log(result);
   ```

   Check that the response lists all four titles with `purged: true` and no API
   error; HTTP 200 alone is not confirmation. No Wiki password is needed for this
   cache refresh. This browser path was verified on October 4; direct `curl`
   requests received Cloudflare HTTP 403 in the same environment.
4. Reload the ordinary public URLs and repeat step 2. A successful purge response
   alone is not the acceptance check. Browser refresh alone may retain an old
   server-rendered page. Do not make an empty template edit to refresh a cache.
5. Record the source revisions, any stale display observed, purge outcome and
   rendered-page verification in the weekly update record. Keep Wiki verification,
   local site validation and the subsequent site deployment as separate milestones.

## Tier data and chart maintenance

The two manually curated tier tables are stored in `data/rbr/tiers.json`. An
integrity test confirms that each of the 58 RBR candidate quests appears exactly
once, with no omissions or duplicates:

```bash
python3 -m unittest scripts/test_rbr_tiers.py
```

`scripts/build_rbr_tier_charts.py` renders both tier charts from these tables in
Chinese, English and Japanese, into `assets/img/guide/rbr/{zh,en,ja}/`.
Charts show colored quest cells and Section ID names without a top legend or
Section ID icons. Unused grid positions remain plain background, without cell borders.
Both charts share the same seven-column grid, cell dimensions, type sizes and
full-width page layout. The Angular content generator pairs Section ID names in
all three editions' prose with the existing `assets/img/section/icon/` PNGs.
The guide's written tier notes live in `guide/rbr.html` (Chinese) and
`content/i18n/pages/{en,ja}/guide/rbr.html`. All three name items with
`<span data-item-en="…"></span>` placeholders, so each language shows the
authority name; write the exact English name from `../dropcharts/i18n_names.json`
and confirm it in the drop tables when the source uses a nickname. When a tier or
its notes change, regenerate the charts and update all three texts together:

```bash
python3 scripts/build_rbr_tier_charts.py
python3 -m unittest scripts.test_rbr_tier_charts
```

The generator:

1. Reads the `Ragol Boost Road` page through the MediaWiki API.
2. Audits that the candidate counts are still EP1 23, EP2 21 and EP4 14, for 58 in
   total.
3. Reads `Template:RagolBoostRoad` to get the week and three quests published on
   the Wiki.
4. Reads the 58 quest pages concurrently.
5. Extracts the Wiki revision, quest category, Ultimate EXP, enemy count and
   conditional count notes.
6. Writes the JSON atomically, so network or critical structure errors never
   corrupt the existing file.

The five current Wiki pages for `Anomalous Ordeal` have no fixed spawn table,
because those quests feature random spawns. The generator marks them
`enemyCountStatus: "unavailable"` instead of inventing counts.

## "Current RBR" is not a fully reliable public API

The in-game `/rbr` command and the lobby counter are the authoritative sources for
the server's actual state. The Wiki's `Template:RagolBoostRoad` is a public,
scrapeable mirror, but it is maintained by Wiki editors and can lag behind the
server rotation at 00:00 UTC every Sunday.

The generator computes the most recent Sunday and writes:

- `current.expectedWeek`
- `current.isFresh`

When running the generator by hand, `--require-current` rejects a Wiki mirror that
does not yet match the current UTC week. It is only a local diagnostic gate and is
no longer called by a scheduled Action. Without the flag, the generator can still
produce a diagnostic snapshot with warnings.

## Calculating drop value automatically

Given the enemy count `n` and the final drop probability `p` for a single enemy,
the probability of at least one drop is:

```text
P(at least one per run) = 1 - (1 - p)^n
```

The next stage can join `source.json` with `data/dropcharts/bb/data/en.js` to
generate, for each quest and Section ID:

- the drop probability of each rare item per run;
- the recommended Section ID;
- probabilities with RBR 1–4 player boosts applied;
- the PD value per run, estimated from Price Guide median prices;
- value per hour once measured clear times are added.

This first requires confirming Ephinea's exact formula for combining DAR and RDR
boosts; boosts must not be multiplied onto the final drop rate twice.

## Why tiers cannot be fully automated

The tiers in the two note articles are not simply sorted by enemy count. They
clearly also use:

- partial routes, such as farming only Area 1 or leaving mid-quest;
- time savings from 2:2 or four-way party splits;
- equipment and difficulty conditions such as Hell, Divine Punishment and
  Anguish 1;
- extra rewards such as bosses, boxes, Lucky Coins, quest tickets and Meseta;
- market prices and item liquidity at the time;
- map travel distance, getting lost, puzzles, failure risk and party experience.

The safest approach is therefore "automatically generated objective tables plus
manually maintained route times and tiers". When the note text, a Wiki revision or
the drop tables change, automated checks flag the need for re-evaluation instead of
changing tiers on their own.
