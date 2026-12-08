# Architecture

> Last updated: 2026-10-02

## Audience and languages

Haven PSOBB Wiki is a multilingual reference for PSOBB players worldwide, focused
on Ephinea and maintained by the Haven guild. Access is open to everyone,
regardless of country, language or guild membership.

The site supports English, Japanese and Chinese: every public page has all three
versions. Names come only from the name authorities, so a name they do not yet
translate (for example an item without a Japanese name) is shown in English;
product copy must not claim more than that.

### Languages and URLs

Each published language version has its own Angular route and prerendered entry:

- Chinese uses unprefixed semantic routes (`/challenge/episode-1/`); English and Japanese
  live under `/en/` and `/ja/` (`/en/challenge/episode-1/`). A page has a language URL
  only when it is actually written in that language.
- The URL is the only source of a page's language. Every page links its language
  versions with `<link rel="alternate" hreflang>` and a canonical URL on
  `https://www.psohaven.com`, and sets `<html lang>` accordingly. `SiteLanguage`
  takes the URL at `ResolveEnd`, before the new page's components are created, so
  components and prerendering read the right language from the start.
- The language switch navigates to the same page's other language URL and
  remembers the choice (`haven.language`). Opening an unprefixed page with a
  stored non-Chinese choice moves to that language's URL. Links inside a language
  version point to the same language's pages. GitHub Pages serves one `404.html`
  for every missing URL, so the 404 page takes its text from the URL's language.
  The switch buttons show `中` / `EN` / `日`; their accessible names start with
  that visible label (`中文`, `EN (English)`, `日本語`) to satisfy WCAG 2.5.3.

### Translation sources

Interface text and long-form text are kept apart, as is standard:

- Interface text (labels, buttons, navigation, notices, titles) lives in keyed
  message files, `content/i18n/messages/{zh,en,ja}.json`. Pages reference keys
  (`data-i18n="challenge.legend.mainRoute"`); feature code keeps its existing
  keyed dictionaries (catalog, monster and homepage messages).
- Long-form text is one document per language. A page's shared template marks
  translatable regions with `data-part`; `content/i18n/pages/{en,ja}/<page>.html`
  supplies each region for that language, so a translator works on the whole
  document while the layout stays single-sourced.
- Item and monster names always come from the name authorities, never from
  page-local translations. Pages and translated documents name items with an
  empty `<span data-item-en="…"></span>` placeholder, which the build fills with
  the authority name in the page's language.
  Lists that must keep the in-game English name (the banner trigger lists) are
  paired per language after the regions are in place: `中文(English)`,
  `日本語(English)`, or the English name alone.
- Any attribute can come from a message key as `data-i18n-<attribute>="key"`
  (for example `<page-chrome data-i18n-title="…">`); the shared page chrome gets
  its back-link text from `common.backHome` and links to the reader's language.
- Localized images (`<img data-i18n-src>`) keep the Chinese file under a `/zh/`
  directory with `/en/` and `/ja/` siblings; their `alt` comes from a message key
  (`data-i18n-alt`, with `data-i18n-args`).
- Catalog data text (item mechanics, acquisition and summaries; monster behaviour)
  is resolved when the catalog data is generated: authored notes are stored as
  `{ zh, en, ja }`, generated sentences use keyed `items.*` message templates, and
  the detail JSON carries every language for the page to pick from.
- `content/i18n/pages.json` lists each page's languages and translated titles.

`scripts/generate_angular_content.mjs` compiles every page once per available
language: keys, document regions, localized images and item names are resolved
at build time, then links are made root-relative and pointed at the same
language's version of each page that has one, so a published page contains only its own language and needs no
runtime switching. The catalogs, homepage, status simulator and RBR tracker use
the same URL language through `SiteLanguage`; text their scripts write at runtime
comes from per-language tables in that feature's code.

A content page's `<body>` is replaced by its Angular page component, so classes a
source page puts on `<body>` (the event archive themes) are applied to that
component's host element; page styles select them as `.theme-easter`, not
`body.theme-easter`. On phones, content tables scroll within their own width
instead of widening the page.

## System shape

Ephinea4Haven is a statically deployed Angular application. Angular 22 owns every
public page, route and interaction. GitHub Pages serves the immutable `_site`
artifact; it does not need server-side rewrites or a JavaScript backend.

The current build inventory contains 5,905 prerendered Angular application
hosts: 1,969 Chinese pages and 1,968 each for English and Japanese (every page
except the shared `404.html`). Each language includes 1,045 item detail pages and
160 monster detail pages, and 700 Episode III card detail pages. The event
archive has 45 year-specific source fragments, published in three languages as
135 fragment resources. `_site/build-manifest.json`
is the source of truth for this inventory and for the JavaScript budgets applied
to each route.

Public URLs describe content and features (`/items/`, `/enemies/`, `/character-stats/`).
`content/page-routes.json` explicitly assigns routes to authored content identities;
source filenames remain build inputs. Feature components use Angular lazy routes.
The content generator compiles internal page links to `RouterLink`, preserving
query parameters and fragments. Source references are resolved during compilation;
there is no runtime translation of old source URLs or legacy page route registry.
Search, language coverage and publication consume the public route contract.

`content/external-systems.json` owns the origins of Drop Charts, the quest editor,
and Mag Feeder. Authored anchors identify their system with `data-external-system`
and keep its path/query in `href`; compilation resolves the final absolute URL
and applies the page language to Drop Charts. Angular catalog templates consume
the same registry. These remain native cross-site links, including their existing
new-tab behavior; they are not local redirect routes. Retired system URLs return
404 instead of using the error page as a redirect dispatcher.

`scripts/build_site.mjs` installs prerendered routes as `<route>/index.html`,
independently of source location. Old standalone source HTML is not copied to the
artifact. Year-specific event HTML remains fetched content, not a page route.

GitHub Pages behavior was checked with GET requests on 2026-10-23: an existing
directory without a trailing slash returns 301 to the slash URL and preserves
queries; both the directory URL and explicit `index.html` return 200. Missing
paths return the custom `404.html` body with HTTP 404, not an SPA 200 fallback.
Every valid public page therefore has a prerendered entry. `PublicUrlSerializer`
keeps Angular-generated URLs consistent with the host's slash convention; explicit
index-document visits normalize through Angular. The preview server reproduces
directory redirects and missing-path status codes. The root deployment uses
`<base href="/">`; changing the deployment base is outside this contract.

There is one browser runtime:

- standalone Angular components and directives;
- Angular Router with lazy route entries;
- zoneless change detection;
- signals for local feature state;
- SSR/SSG for meaningful initial HTML;
- typed or explicitly bounded domain/data modules.

jQuery, Bootstrap, Vue, vue-multiselect and the old `page-chrome` custom element
runtime are retired. They must not appear in package dependencies or the
published artifact. Repository-owned HTML sources contain content and styling,
but no scripts or inline event handlers; Angular owns behavior.

## Ownership

- `src/app/`: bootstrap, routing and application features.
- `src/app/content/`: shared behaviors for content-oriented routes.
- `src/app/shared/`: the Angular page shell and common presentation.
- `src/app/search/`: the lazy site-search dialog and Pagefind engine adapter.
- `src/app/combo/`, `status/`, `chartable/`, `price-guide/`: dedicated tools.
  The [price-guide data contract](PRICE_GUIDE.md) covers distinct source columns,
  shared three-language rendering and full-identity item lookup.
- `src/app/events/`, `data/`, `mag/`, `rbr/`: specialized interactive content.
- `src/app/item-catalog/`: item search, filters, detail loading, scoped zh/en/ja
  UI state and presentation; source-language mechanics remain explicitly labeled.
- `content/item-catalog/`: committed Wiki facts, image provenance, corrections
  and reviewed mechanics notes.
- `src/app/monster-catalog/`, `content/monster-catalog/`: the trilingual bestiary,
  contextual Wiki stats/mechanics and generated ten-section drops from the sibling
  drop-table authority; see [the data contract](MONSTER_CATALOG.md).
- `src/app/generated/`: ignored build output derived from committed source data.
- `assets/`: images, CSS, fonts, JSON and immutable build inputs.

The Mag evolution chart uses 46 original-texture renders in
`assets/img/mag/default/` for its initial display and colour reset; the item
catalog reuses the same files, plus 33 further renders of the remaining Mags, as
the HD image of Mag detail pages. Each render
has its own reference-matched camera and shared camera-relative lighting that
keeps brightness close to the original textures; provenance, camera and lighting
parameters and known outline differences are recorded in that directory. Colour
selections tint only the model nodes the game client colours: per-Mag masks in
`assets/img/mag/color-mask/`, rendered with the same cameras, select the pixels
that are multiplied by the chosen colour. The node evidence lives in bb-psov4
(`docs/psobb-mag-color-rendering.md`). The Mag page's sticky nav shows one
`[data-mag-section]` at a time; any URL fragment selects the section containing
its target, so section, class-tab and feeding-table deep links keep working.
- `scripts/`: data generation, upstream synchronization, architecture checks and
  deterministic release construction.
- `third_party/`: licenses and provenance for synchronized upstream material.
- `redirects/`: static redirect documents for externally delivered URLs; each
  is published at its URL path through `publishedFiles` in `scripts/build_site.mjs`.

`data/dropcharts/` is a tooling-only snapshot and is excluded from publication.
The current drop-table product is hosted independently at
`dropcharts.psohaven.com`. The single bookmarked URL
`/droptable/cn/CUltimate.html` must stay unchanged because it is the only
externally delivered drop-table URL; other versions' addresses follow the
current paths. Its source is `redirects/dropcharts-cn-ultimate.html`, published at
that URL as a static HTML refresh redirect to
`https://dropcharts.psohaven.com/blue-burst/?lang=zh&diff=Ultimate`; it works
without JavaScript. Other retired drop-table paths remain unpublished.

Site search uses [Pagefind](https://pagefind.app/docs/) to index the rendered
language editions during the production build. `scripts/build_search.mjs` owns
index extraction; its indexing copy excludes navigation and other repeated
chrome without modifying published HTML or hydration data. Item aliases come
from the generated authority names and maintained acronym guide. Historical
activity content is indexed at its real host URL with `?year=YYYY`, rather than
linking to a raw HTML fragment. The Angular dialog and Pagefind assets load on
demand; an empty search dialog does not download the index. Results stay in the
current page language, while item queries can use names from any supported
language. No search server or external search service is required.

Terser minifies the emitted Pagefind runtime and worker. It removes informational
and advisory console messages while retaining `console.error`, worker execution
and the application's error/retry behavior. Both scripts together have a 19.5 KB
gzip regression limit. Production builds require Node.js 24 to match CI's
compression measurements; use `.nvmrc` instead of the system Node installation.

The build normalizes Pagefind 1.5.2's [unordered filter encoding](https://github.com/Pagefind/pagefind/blob/v1.5.2/pagefind/src/index/mod.rs#L405)
using the standard CBOR codec in `build_search.mjs`, preserving filter membership
and updating content-addressed references. Version and tuple-schema checks fail
the build if an upgrade changes this boundary. Keeping this step in the watched
indexing module also lets development rebuilds load its current implementation.

#### Pagefind version pin

Pagefind is pinned at 1.5.2. Dependabot PR #49 (1.6.0) was closed on 2026-11-22;
as of that date npm `latest` is 1.6.0 and there is no upstream fix.

Symptom with 1.6.0: in the `/ja` edition, searching katakana such as ヒルデベアケイン,
ヒルデ or ヒルデベアケイン+ returns no results. The Playwright test "global search
includes EP3 aliases" (`tests/e2e/ep3-card-catalog.spec.mjs`) fails for `/ja` and
passes for `/zh` and `/en`.

Root cause:

- 1.6.0 replaced charabia with ICU4X for CJK segmentation
  ([release notes](https://github.com/Pagefind/pagefind/releases/tag/v1.6.0), PR #1383).
- ICU4X does not split katakana, so Pagefind indexes every katakana suffix
  (`katakana_suffixes()` in `pagefind/src/fossick/splitting.rs`). ヒルデベアケイン is
  indexed as ヒルデベアケイン, ルデベアケイン, デベアケイン, ベアケイン, ケイン and so on.
- The browser splits the query with `Intl.Segmenter('ja')` into ヒル / デ / ベア / ケイ / ン
  and ANDs the fragments.
- For a prefix fragment such as デ, `request_indexes` in `pagefind_web/src/lib.rs` loads
  only the chunk whose range strictly contains the term. デベアケイン sits in the next
  chunk, which is never loaded, so the AND fails.
- This chunk-selection logic is unchanged since 1.5.2; the suffix explosion in 1.6.0
  exposes it. Preloading the neighbouring chunk makes the query succeed, and so does a
  single-chunk index. Related upstream issues: #1351 (open: prefix fallback only
  consults loaded chunks) and #1237 (closed: index/query segmentation mismatch).

The proper upstream fix is for prefix queries to load every chunk whose range
intersects [term, term + U+FFFF).

Rejected project-side workarounds: inserting spaces or zero-width characters
pollutes titles and excerpts; `PAGEFIND_UNSTABLE_INDEX_CHUNK_SIZE` is unstable and
does not fix the cause; client-side chunk preloading is fragile.

Upgrade checklist once upstream fixes it:

- Bump `package.json` and the version guard in `scripts/build_search.mjs`.
- Remove `canonicalPagefindFiles`. 1.6.0 sorts filter names, values and chunk terms
  itself, and its meta tuple layout changed, so the existing schema assertion on
  `meta[1]` fails.
- The 19.5 KB search runtime cap in `scripts/test_build_search.mjs` was exceeded by
  41 bytes with 1.6.0. Re-measure it and adjust with justification.
- Confirm the `/ja` katakana Playwright test passes.
- Confirm build reproducibility through `npm run release:prepare`.

The sibling `dropcharts/i18n_names.json` file is the sole Chinese item-name authority.
The catalog uses its Japanese names first and supplements missing Japanese names
with the committed Wiki `jp` fields; unverified names remain visibly English.
CI checks out a pinned `warmonipa/dropcharts` commit and fails if the checked-in
site dictionary differs from that immutable authority revision.
`scripts/sync_item_i18n.py` deterministically generates
`assets/js/i18n/items_i18n.js`; the generated JavaScript is a checked-in build
input and must not be edited by hand. The authority retains names outside
Unitxt and replaces matching Chinese names from `psobb-localization`'s unified
mixed-width `zh/unitxt_j.prs`. Angular consumers render those values verbatim
with one-way binding. Search uses NFKC normalization, but display never performs
a global halfwidth/fullwidth conversion and exposes no width selector.
The same synchronization command refreshes monster names and named Mag evolution nodes while
preserving their rules and source metadata. Authored item labels use
`data-item-en` and resolve at build time; structured Black Paper and Coren reward
IDs must resolve to the current authority or generation fails.

Seasonal localization covers both initial content and fetched historical
fragments, including Christmas overview and archive bodies. Exact English casing
selects item identity before any unambiguous case-insensitive lookup; Hammer and
HAMMER cannot share a translation. Anniversary currency abbreviations use their
event context, and interactive quest replies repeat the same localization after
replacing the response text.


## Content and application routes

`/help/launcher/` documents Ephinea Launcher 3.5.2 in Chinese with English
control labels. It is a passive content route with scoped styles in
`assets/css/launcher-guide.css` and seven native Windows screenshots in
`assets/img/launcher/`. The home directory and graphics API guide link to it.
Capture provenance, setting interpretation and review results live in
[the launcher evidence record](EPHINEA_LAUNCHER_EVIDENCE.md); the focused
`npm run test:launcher-guide` checks are included in `npm test`.

PB mechanics have one authored home: `tools/mechanics.html#photon-blast`.
Keep all six skills' effects, stat scaling, usage analysis, limits and chain roles,
along with damage, healing, support levels, parameter definitions, chain/donation
rules, worked examples and PB illustrations there. The Mag guide and acronym
reference link to that section; they do not maintain separate PB formulas.
Reuse the six existing icons in `assets/img/mag/pb/`. Project documents record
ownership, sources and completion status, rather than duplicating the guide.

Content routes preserve the existing authored HTML as build-time content input.
The generator extracts body markup, metadata and route-specific styles, removes
no behavior at runtime, and emits lazy standalone Angular components. Interactive
routes either attach a scoped Angular directive or use a dedicated component.
Because the application-wide base URL is `/`, the generator resolves fragment,
query-only and path-relative `href`, `src`, `action` and `poster` values against
their source document and emits root-relative URLs. Generated content is rejected
if an unresolved relative link remains, so a local section jump cannot be
reinterpreted as a navigation to the home route.

Internal page links compile to `RouterLink`; fragments and query parameters stay
separate from the route path. Content behaviors that reveal tabs or hidden sections
subscribe to `ActivatedRoute.fragment`, since Router navigation does not emit a
native `hashchange`. Subscriptions and Mag observers are disposed with the page.
Event years subscribe to query parameters, cancel superseded fetches, and reset
year-specific content and layout before rendering the next selection.

`PublicUrlSerializer` normalizes incoming directory slashes and emits canonical
trailing-slash URLs. `NavigationScroll` consumes Router scroll events after render:
native anchor scrolling honors CSS offsets, browser history restores positions,
and query-only changes preserve scroll. The item list owns its remembered position.
Initial hydration restores the requested anchor after the application stabilizes.

Dedicated components are preferred when state changes the rendered model, such
as Combo, status, character tables and prices. Scoped directives are used for
stable document-like content whose interaction is naturally DOM-local, such as
tabs, filters and event previews.

`/techniques/equipment-boosts/` is the canonical equipment-based
Technique boost reference. Its weapon, frame and barrier rows follow the Ephinea
Wiki source, while every displayed equipment name resolves through
`items_i18n.js`.

`/items/` is the full item catalog; `/items/{slug}/` is the
individual detail route. `scripts/generate_item_catalog.mjs` derives a compact
search index, server-only details and ignored `assets/data/items/*.json` from
committed facts. The build generates detail hosts directly from that inventory,
without maintaining an authored HTML file for every item. The browser loads
details per item, while prerendering transfers only the current item's data.
Each page has a 64,000-byte hydration-state limit; the full detail dataset is
not bundled into browser JavaScript. Filters and pagination use URL parameters.
Detail JSON requests append `?v=` with a hash of the whole generated detail set
(`src/app/generated/item-catalog/version.json`, bundled with the app), so a data
change is never served from a stale browser cache; the monster catalog does the
same with its own version file.

`/cosmetics/` presents weapon hearts, ring paints and ring platings from
one generated dataset. The generator validates every heart's compatibility against
the Weapon hearts list page, resolves all targets, results and trade items to
catalog entries, and fails the build on unknown items, colors or events. Page-only
explanatory copy lives in `cosmetics-messages.ts` and shared section styles in
`catalog-sections.css`, so the list and detail bundles do not carry them.

All current catalog images come from Ephinea Wiki and are stored locally with
source URLs and SHA-1 checksums. The 57 ordinary shop weapon models have images
and variable-special descriptions. Mag feeding and evolution reuse the maintained
Mag datasets; item names use the canonical translation authority. Missing images,
unresolved names and unknown item codes are explicit coverage states. See
[the item catalog contract](ITEM_CATALOG.md) for counts, import steps and regression evidence.

All six event overviews and all 45 yearly fragments have English and Japanese
editions, written as documents under `content/i18n/pages/{en,ja}/event/`. The
content generator compiles every fragment once per language into
`src/app/generated/event-fragments/`; the site build publishes them at
`/event/<event>/<year>.html` and under `/en/` and `/ja/`. Each overview edition
embeds its newest compiled fragment in a hidden, inert regular DOM wrapper and
builds its year navigation from the committed year files. After hydration, the
Angular year navigation and content react to query changes and browser history.
Superseded fetches are aborted and cannot replace a later selection. Default or invalid years activate the
embedded edition without a fetch; historical years remove it before fetching
their fragment. The default edition stays hidden even before JavaScript starts,
and a failed historical request shows only the selected year's error. Regular
DOM children preserve Angular's hydration tree; native `template` contents do
not. Embedded and fetched content come from the same compiled documents.
Fragment section links name the archive host, `?year=` and anchor, never the
fragment resource.

`EventYearNavComponent` owns year links. Fetched fragment links are handled only
inside marked fragment containers by `FragmentNavigationDirective`, preserving
native modified clicks, targets and downloads. Router title resolvers own the
selected-year title. Window listeners and observers created by the Mag page are
released when its Angular directive is destroyed.

`SeasonalEventBehavior` and `EventArchiveBehavior` read the page language and
fetch that language's fragments. Chinese fragments keep the English item names of
their sources and pair them with the authority name at runtime (`中文 (English)`);
translated fragments name items with authority placeholders.

The anniversary archive defaults to 2026
and presents the complete 2016–2026 manifest in a default-collapsed overlay
drawer. Opening the drawer never changes the content column geometry; it closes
through its toggle, backdrop, or Escape key. On narrow screens the collapsed
year control moves to the lower safe area while the drawer remains a vertical,
scrollable timeline. All years share the compact archive toolbar, year-themed
hero treatment, alternating chapter accents, and localized milestone tables
under stable year-specific anchors. The 2025–2026 fragments additionally use a
sticky, horizontally scrollable section navigation and numbered change cards.
Section navigation uses the full archive URL, selected year query and fragment
together so Angular routing cannot reinterpret a bare fragment as a jump to the
home route. The 2026 guide exposes only its six primary guide sections while
documenting the continuing MAE and Anniversary Badge format. Its committed
milestone table is a dated snapshot synchronized from the official Ephinea live
milestone page; that external page remains the authority for later point and
reward updates. The same synchronization pass recalculates eight visible boost
dimensions: DAR, RDR, Anniversary Badge rate, Photon Drop rate, experience,
Meseta, rare-monster rate and Hit-weapon rate. Anniversary Weekly Boost values
are fixed baselines; only unlocked milestone rewards change the calculated
totals. The current-year milestone chapter renders its synchronized UTC+8
snapshot timestamp through Angular's `PageUpdateStampComponent`. The stamp is
deliberately colocated only with the archived Buff, milestone and server-point
snapshot; static event rules and historical years do not present an update
timestamp. Historical external
milestone archive links are not part of the UI; the localized yearly fragments
are the maintained record.
The landing page exposes active seasonal events through reusable
`current-activity` regions. `scripts/home_activity.mjs` owns the build-time
renderer, event registry and replacement contract; event-specific synchronizers
supply the title, period, internal guide links, official Ephinea Wiki detail
link, milestone progress, unlocked milestones and active boost list. Registered
events are prerendered for deterministic builds, but inactive regions use the
native `hidden` state and occupy no layout space. Each activity carries an
inclusive America/Los_Angeles visibility window; the landing-page Angular
directive reevaluates every registered region when the route is activated and
on each clock tick. Holiday navigation links carry the same year-specific
activity IDs and derive their LIVE state from those active regions. Archived
or unannounced events cannot become active based on the month alone.
`tests/e2e/home-activities.spec.mjs` covers the retired anniversary link,
year-specific activation, cross-year Christmas dates and Pacific start/end
boundaries while the browser uses an Asia/Shanghai timezone. The boundary test
keeps the page open to verify that panels and navigation update together.

The landing page (`index.html` with `assets/css/index.css`) is a standalone
design: a sticky top bar with in-page anchors, a hero that pairs the site
positioning and primary calls to action with the live server panel (.beat
clock, Galatine ATP window, weekly RBS boost), the build-time weekly RBR
cards, the seasonal activity spotlight, a three-step onboarding strip and an
eight-card content directory grouped by topic. The onboarding strip is the
entry point for installation, registration and launcher setup. Chinese and Japanese
launcher instructions mention enabling IME; English does not assume a CJK input
requirement. The Chinese translation patch is shown only on the Chinese homepage, both below
the onboarding steps and in the Installation & Troubleshooting directory.
English hero text uses normal letter spacing instead of the Chinese title spacing.
IME is covered by the launcher guide, without a duplicate onboarding link.
The directory's 安装与故障排除 (Installation & Troubleshooting) card covers
post-install problems; the obsolete homepage timezone link is removed. Cards, buttons, spacing and
type share one token set in `index.css`; the activity spotlight uses the same
card surface with a static gradient top rule and a faint cyan grid, and
`prefers-reduced-motion` disables the remaining motion through the site-wide
reduced-motion contract. The content pipeline keeps only the page body and
local stylesheet links, so the landing page cannot rely on `<head>` font
links; the Orbitron display face is self-hosted from `assets/fonts/` via
`@font-face`, and body text uses the system Chinese font stack. Because the
Angular route host lays its children out as a centered flex column, the
full-bleed bands (top bar, hero, footer) declare `width: 100%` explicitly.

The completed 2026 anniversary spotlight is retired from the landing page; the
stable 周年活动 (Anniversary Event) navigation link remains the entry to its yearly archive. The
anniversary synchronizer owns only the 2026 archive fragment, so a manual
snapshot refresh cannot recreate the retired landing spotlight. Future active
seasonal events reuse the registry and renderer
instead of adding event-specific landing-page markup or behavior.
The registry follows Ephinea's five documented server-wide event families:
Valentine's, Easter, Anniversary, Halloween and Christmas. Ephinea explicitly
does not prescribe exact annual start dates, so registry windows must come from
an announced yearly event page; historical timing is never projected onto an
unannounced future event.
PSOStats quest telemetry belongs to the matching yearly fragment and is only
published for upstream archives that actually exist: 2021, 2022, 2023 and
2025. Each supported year also preserves its complete published Overall Lap TA
ranking and available MAE splits. Known upstream gaps are preserved and
explained instead of inferred.

The challenge guides publish 42 Episode I and 25 Episode II localized SVG maps
in Chinese, English and Japanese. All Episode I areas use authored routes,
mechanisms and instructions in `content/challenge-maps/ep1.json`, with measured
floor contours in `ep1-c1-geometry.json` through `ep1-c9-geometry.json`.
`build_challenge_map_atlas.py` renders those contours through the shared
`scripts/challenge_maps.py`; obsolete table renderers and the custom Area 05
path have been removed. Floor, interior walls, dark rooms, routes and captions
are separate layers. C1–C8 add 179 local instructions; the accepted C9 retains
its 31. Each stores source evidence, three translations, an anchor and a caption
box. Numeric puzzle insets, equipment quantities, distinct trap types and
wrong-choice markers preserve operating details. See the
[EP1 alignment ledger](CHALLENGE_EP1_ALIGNMENT.md) and
[C9 annotation audit](CHALLENGE_C9_ANNOTATION_AUDIT.md) for source disagreements
and scope limits.

All 25 Episode II maps use `content/challenge-maps/ep2.json` and five measured
geometry files (`ep2-c1-geometry.json` through `ep2-c5-geometry.json`). The same
renderer produces vector floors, source mechanism artwork, routes, 110 anchored
instructions and 44 localized item labels without embedded raster layers. Multiple
starts, letter-paired warps and tower completion are explicit. The page prose
links each stage to Ephinea and available Sakura references; see the
[EP2 alignment ledger](CHALLENGE_EP2_ALIGNMENT.md) for disagreements and limits.

`test_challenge_maps.py` checks both episode inventories, contour intersections,
complete route segments, source instruction inventory, mechanism requirements
and identical geometry across languages without the rendering toolchain.
EP1 generation samples each route segment at 1 px intervals with a 2 px floor
tolerance and requires at least 95% source-dash coverage. Reviewed teleport
connector ink exclusions are separate from walking routes. The shared
validators check symbols, warp endpoints and badge alignment.
`check_challenge_map_layout.mjs` checks every EP1 and EP2 caption in all three languages
for clipping, overlap and floor occlusion. Browser tests load every stage in
all guidance languages on mobile. `verify_challenge_maps.mjs` checks inventories,
source pins, dimensions and page references. Generation remains separate from
the production site build. See [Challenge Map Redraw](CHALLENGE_MAP_REDRAW.md)
for commands and the historical design investigation.

Both challenge guides share the `challenge-guide` page layout: episode links,
sticky stage anchors, per-stage area links, collapsible strategy and map legends,
and labeled figures. `ChallengeGuideBehavior` owns scroll position highlighting
and the native-dialog map viewer, with zoom around the visible center,
fit-to-width, mouse/pen drag panning, keyboard dismissal and focus return.
Touch retains native scrolling. The existing language behavior updates each map's source,
alt text and reserved image height together to prevent lazy-loading layout shifts.
The viewer opens the currently selected language. These behaviors are attached
through the content generator; page HTML contains no inline scripts. Map assets
and authored strategy content remain independent of the reading interface.
`challenge-viewer.spec.mjs` guards full-width captions, right-aligned buttons,
zoom-center preservation and drag/release behavior at mobile and desktop widths.
See the [final acceptance record](CHALLENGE_MAP_REDRAW.md#acceptance-and-review-2026-09-16) for review results and remaining limits.

The Seabed guide is a dedicated Chinese content route covering all eight Upper
and Lower map variants. It keeps route media, gameplay advice and server-specific
provenance together so readers can distinguish general PSOBB mechanics from
Ultima-specific equipment and timing recommendations. Angular explicitly owns
the eight-route accordion after hydration, publishes a readiness contract, and
keeps exactly one variant open for both pointer and keyboard activation.
Its eight route maps are drawn the challenge-map way: `scripts/build_seabed_maps.py`
measures each Ultima forum source (`assets/img/guide/seabed/S{U,L}-*.png`, kept as
inputs) from its flat colours, traces the floor into polygon contours, and renders
it with the shared `challenge_maps.render_area` into `assets/img/guide/seabed/maps/{zh,en,ja}/`.
Routes, Start/exit terminals and paired warps are authored in
`content/challenge-maps/seabed.json`; the generator validates them against the
measured floor. The cards open in the challenge viewer (`ChallengeGuideBehavior`),
and `SeabedMapTest` plus a viewer browser test cover data, language copies and
geometry.

The mechanics guide keeps its C/E explanatory figures in `tools/mechanics.html`
with page-scoped styles in `assets/css/mechanics.css`. Semantic HTML, decorative
inline SVG and native links/details provide the flow, outcome comparisons and
knockdown threshold without an additional JavaScript runtime. The D-section
class table scrolls within its own keyboard-focusable region on narrow screens.
`tests/e2e/mechanics.spec.mjs` checks exact authored item-authority keys before
display normalization, six viewport widths, keyboard interaction and scoped
accessibility. [The mechanics illustration record](MECHANICS_VISUAL_EVIDENCE.md)
lists the sources, verification results and review history for these figures,
including where the page's threshold wording differs from the Wiki summary.

Weapon-special code/name lookup lives in the three authored `data/bb_items.html`
editions. Each ordinary or ES row has a code, a shared Chinese/English/Japanese
name and an edition-specific effect description. Ordinary rows hold one identity
per row so the existing two-column search projection cannot lose a second pair.
Heading IDs and self-links provide shareable section targets. Canonical item-only
cells put `data-item-en` on the `td`; the existing generator and localizer resolve
the same authority without an extra placeholder span. Browser tests compare all
945 such cells per edition against the authority, including the CI environment
path, and exercise item and multilingual special search.

`tools/mechanics.html#weapon-specials` owns the explanatory companion: effects,
activation versus accuracy, reduction, Ultimate android and unit modifiers,
S-Rank exceptions and correction notes. Its three editions link to the code
lookup; tests cover numerical rules, Zalure's accuracy exception, difficulty caps,
localized links, anchors and mobile overflow. Source evidence and review findings
are recorded in [the mechanics evidence record](MECHANICS_VISUAL_EVIDENCE.md#october-6-2026-weapon-special-alignment-review).

Build-input JavaScript datasets are never copied to `_site`. Generators evaluate
or normalize them into Angular modules. The PSOStats Combo snapshot remains an
audited upstream boundary. Its Angular generator normalizes source line endings
in memory and requires each parameter transformation to match exactly once.
`scripts/test_generate_angular_combo.mjs`, included in `npm test`, verifies
equivalent LF/CRLF output and rejection of changed source signatures.
The character simulator is Haven-owned TypeScript:
`status-domain.ts` is a pure calculation module and `item-data.js` is an immutable
catalog behind an explicit TypeScript declaration. Neither depends on the DOM or
an obsolete browser runtime.

The Status component owns presentation separately from that calculation domain.
It retains the established character/material/equipment editing layout, provides
a mobile-scrolling result table with a sticky stat column, displays canonical
resistance codes with Chinese, English and Japanese labels, and exposes the
current configuration through a serialized share link. Browser tests cover these
language and interaction contracts in addition to the exhaustive domain checks.
Every label, accessibility name, effect line and the page description follow
the page language. Equipment options, result names, named item effects and the
material inputs' labels come from the canonical item dictionary at build time in
Chinese and Japanese; a name the authority lacks in Japanese stays English.
Catalog unit modifiers remain attached to their translated base names; catalog
codes and presets stay unchanged. The share link keeps the page's language
prefix, so a shared English or Japanese build opens in that language.
All 47 material-plan links are parsed as calculator inputs and checked for known
fields, numeric form, Mag and material limits, and class-compatible equipment.

Combo and Status share `ToolUrlState` for URL persistence. Each component validates
and restores its query parameters after hydration; edits replace the current
history entry without overwriting an in-progress field edit. Language changes,
reloads and back/forward navigation restore the configuration. Combo mode links
retain the configuration while using the destination mode's enemy data. Query
values use validated equipment keys and finite numbers, never executable markup.

## Build and release

`npm run build` performs the following transaction:

1. regenerate Angular modules from committed datasets;
2. build and prerender the Angular application;
3. copy the maintained static-resource trees into a temporary directory while
   excluding build-only inputs, retired trees and operating-system metadata;
4. install every prerendered route at its historical path;
5. generate the language-specific Pagefind indexes, including archived event years;
6. reject any unexpected non-Angular HTML host, missing resource, retired runtime
   asset, operating-system metadata, or route/chunk budget violation;
7. write a deterministic manifest and atomically publish `_site`.

Generated HTML contains Angular hydration state, event replay scripts and the
critical-CSS optimizer's deferred stylesheet activator. Angular 22.2.0 uses
Beasties' `media-script` strategy: stylesheet links start with `media="print"`
and `data-beasties-media`, and a generated inline script restores their intended
media. `scripts/angular_inline_scripts.mjs` is shared by artifact validation and
inline-script accounting. It recognizes this invariant activator body exactly;
unknown or modified inline scripts and external lookalikes remain rejected.
The regression runs the installed Angular optimizer, while browser checks verify
stylesheet activation on the Chinese, English and Japanese homepages.

Content sources never carry hand-maintained cache numbers. A root-relative asset
URL written with a bare `?v` (for example `/assets/img/guide/rbr/chart.svg?v`) is
stamped with the first 12 hex digits of the file's SHA-256 when content routes are
generated; a missing file or a manual `?v=N` fails generation. Stylesheets linked
from content sources are compiled into hashed Angular bundles and need no marker.

`npm run release:prepare` is the complete local release gate: it first clears
ignored generated outputs so tests start from the same state as a clean CI
checkout, then runs locked install,
dependency audit, Chromium installation, business tests, two identical build
manifests, the same smoke command as release CI, and the full browser suite.
Browser checks use CI isolation and zero retries; stop any preview on port 4173
before running. CI runs the same install, audit and business checks, one build
and the tagged smoke suite before deploying that exact artifact. A separate
manual full-verification workflow repeats reproducibility and the full browser
suite for independent diagnosis. Local verification must cover every CI quality
check on the final changes; GitHub permissions, artifact upload and deployment
remain CI-only operations. See [Deployment](DEPLOYMENT.md).

The release gates cover:

- no jQuery, Bootstrap, Vue or vue-multiselect package/runtime/assets;
- no scripts or inline event handlers in repository-owned page sources;
- valid authored HTML, with the intentional event-fragment doctype omission as
  the only fragment-specific exception;
- no unresolved relative content links or operating-system metadata in `_site`;
- Angular ownership of every public application host;
- browser console, page and local-resource errors on every route;
- representative behavior and WCAG A/AA checks;
- cold-browser homepage resource budgets in three languages, including responsive
  background selection, loaded JavaScript, request counts and deferred search assets;
- per-chunk, per-route and aggregate gzip budgets, where a route counts every
  script its page references (including the page chunks it preloads) and
  everything those scripts import statically. The Angular main script identified
  from the prerendered HTML has a 100,000-byte gzip limit; every other chunk has
  an 85,000-byte limit. The aggregate budget covers the
  Chinese site and code shared by every edition; each translated edition (the
  chunks only its /en/ or /ja/ routes load) has its own budget, sized to the
  Chinese pages' own code plus headroom, so translating more pages does not
  count against the Chinese site. The per-route budget is 170 KB; the largest
  route is the BB item code table (about 167 KB), whose static rows compile into
  its page chunk;
- Angular's initial-bundle budget (320 KB raw error, 315 KB warning), which
  covers the framework, router, feature route table and the site-wide language
  state that every page needs. The raw per-script error limit is 310 KB for
  Angular 22.3's combined main script. Content pages (every language version) load their
  route table lazily, so translating more pages doesn't grow the initial bundle;
- Status calculation fixtures, exhaustive character/equipment compatibility and
  all material-plan presets;
- Combo provenance, license and calculation-data integrity;
- deterministic output.

## Development commands

```bash
npm ci
npm test
npm run build
npm run test:e2e
npm run test:dev:integration
npm run dev
npm run preview
```

Development search reloads its indexing module after generation and compilation;
that module reads `content/page-routes.json` directly so Node's dependency cache
cannot retain obsolete categories after a route edit. The development integration
test verifies live route changes with the tools filter, source restoration and
server shutdown. Run it separately from builds: it temporarily edits authored
inputs, snapshots them before starting, and restores them even on failure.

Use current stable, non-prerelease dependencies and commit exact direct versions.
Dependency updates are accepted only after the complete release gate passes.

### Homepage internationalization (2026-09-20)

The homepage positions Haven as a multilingual Ephinea PSOBB wiki for players
worldwide, maintained by the Haven guild and open to everyone. Chinese, English
and Japanese controls translate navigation, onboarding, directory links, seasonal
panels, RBR explanations, live status labels, accessibility labels, title and
meta description. A visible note states that every page has all three versions
and that items without a Japanese authority name appear in English.

`content/home-i18n.json` owns static homepage translations. During content
creation, `scripts/home_i18n.mjs` annotates individual text nodes, preserving
icons and nested links. It rejects untranslated Chinese copy or accessibility
labels, including hidden event panels. Future event synchronization must supply
matching English/Japanese homepage text before the build can pass. Galatine
uses the existing generated item dictionary, not a page-local item-name alias.

`LandingPageBehavior` reads the site-wide language through
`LanguagePreferenceService`. Switching preserves query parameters and fragments.
Links to the external drop charts carry the selected language, which that site
reads itself; site links need no parameter because the language is shared.
Disabled storage does not prevent URL-based selection. RBR freshness, .beat labels and weekly boosts update in the selected
language on every clock tick. Weekly boosts use Sunday 00:00 UTC, independent
of the browser timezone, following the [Ephinea weekly boost rules](https://wiki.pioneer2.net/w/Weekly_boosts).
Seasonal visibility continues to use its registered Pacific date boundaries.

The homepage follows the site's language URLs ("Languages and URLs"): `/`,
`/en/` and `/ja/` are separately prerendered in their own language, and a saved
choice only redirects an unprefixed entry. The first step of this work (Chinese
prerender, language applied at browser activation) has been replaced by that
model. `npm run test:home` checks the
translation annotation contract; homepage browser tests cover direct URLs,
preferences, fragments, catalogs, unavailable storage, seasonal content, three
timezones, and mobile/desktop accessibility in all three languages.


## Unpublished research previews

`artifacts/destiny/` is a versioned research archive, not an application source
tree. Its standalone dropcharts viewer has no Angular route, menu entry or
sitemap entry. `build_site.mjs` copies only its explicit production roots, so
this archive and its rendering scripts never enter `_site`. The existing
no-page-script rule continues to apply to all public content sources.

The committed snapshot supports local viewing and portable preview tests.
Original client binaries, raw web captures, decoded resources and experimental
render outputs remain ignored; their recorded hashes document the source of
reviewed images. Regenerating every image requires those local inputs.


## Episode III card catalog

`src/app/ep3-card-catalog/` owns `/cards/` and
`/cards/{id}/`, each with English and Japanese route variants.
The 700-card snapshot in `content/ep3-card-catalog/cards.json` is extracted locally
from pinned GPSE8P game inputs. Build and CI need only that snapshot and committed
WebPs. `generate_ep3_card_catalog.mjs` uses the atomic `generatedFiles()` writer
for its lightweight index, server-only details, version hash and individual
`assets/data/ep3-cards/{id}.json` files. Obsolete detail assets are removed only
after replacements are ready. SSR supplies a server loader and TransferState;
browser navigation fetches one versioned card at a time. The browser never
imports the entire bilingual text snapshot.

Card names and explanations are English/Japanese; Chinese UI uses only the
maintainer-confirmed terms in `EP3_CARD_CATALOG.md` and explicitly notes the
untranslated card content. This feature does not assign Chinese PSOBB item names.
Search aliases include both game languages and the original English table name.
Card 404 is a valid catalog entry, independent of the site's root error page.
