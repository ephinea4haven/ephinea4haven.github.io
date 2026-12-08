# scripts/

This directory contains deterministic build checks, upstream synchronizers and
data generators. Browser UI belongs to Angular; generated JavaScript datasets
are build inputs and are not copied into the published artifact.

| Script | Responsibility |
|---|---|
| `build_site.mjs` | Generate, prerender, validate and atomically publish `_site`. |
| `angular_chunk_budgets.mjs` | Identify the Angular main script from prerendered HTML and check its gzip budget separately from other chunks. |
| `public_routes.mjs` | Resolve authored source references through `content/page-routes.json` and map public routes to directory-index documents. External origins are maintained separately in `content/external-systems.json`. |
| `build_search.mjs` | Index rendered pages, maintained item aliases and archived event years for language-scoped Pagefind search. |
| `dev_site.mjs` | Run Angular development serving, source watching, content regeneration and background search indexing. |
| `dev_inputs.mjs`, `dev_search.mjs` | Define watched dependencies and coordinate index rebuilds after successful generation and compilation. |
| `generated_files.mjs` | Publish complete generated files atomically, preserve unchanged timestamps and remove obsolete outputs after replacements exist. |
| `generate_home_backgrounds.mjs` | Encode the uncropped homepage background into mobile and desktop WebP assets. Requires `cwebp` for regeneration only. |
| `generate_angular_content.mjs` | Convert content sources and datasets into lazy Angular routes, and stamp bare `?v` asset URLs with a content hash. |
| `import_item_catalog.mjs` | Import a MediaWiki page and image export into the item catalog snapshot; `--merge` refreshes only the exported pages and images. |
| `generate_item_catalog.mjs` | Build the item search index, per-item detail JSON with its dataset version, and the cosmetic items overview. |
| `sync_item_i18n.py` | Generate the site's item dictionary and refresh Mag evolution names from the sole authority, sibling `dropcharts/i18n_names.json`, preserving gameplay data. |
| `generate_angular_combo.mjs` | Normalize the pinned PSOStats calculation/data boundary. |
| `import_challenge_source_maps.py` | Import the original Episode I map images embedded in the archived PSO World PDFs. |
| `build_challenge_map_atlas.py` | Build the localized Episode I challenge-map atlas. |
| `build_ep2_challenge_map_atlas.py` | Build the localized Episode II atlas from pinned Ephinea Wiki source maps. |
| `verify_angular_architecture.mjs` | Reject retired runtimes, scripts and inline handlers in page sources. |
| `test_launcher_guide.mjs` | Check launcher setting semantics, native screenshot dimensions, local links and evidence tracking; run with `npm run test:launcher-guide`. |
| `challenge_maps.py` | Shared geometry, routes, symbols, notes and validation for EP1 Areas 1–2 and all EP2 maps. |
| `test_challenge_maps.py` | Check EP1 JSON structure, coordinates, warp pairs and localized badge/notes counts without rendering dependencies. |
| `render_challenge_maps.mjs` | Render selected SVGs to PNG using Playwright Chromium for visual review. |
| `verify_challenge_maps.mjs` | Verify source pins, map inventories, dimensions, page references and main routes on JSON-backed EP1 maps. |
| `verify_status_domain.mjs` | Verify all character/equipment mappings and status calculation fixtures. |
| `sync_combo_calculator.mjs` | Synchronize verified PSOStats rules, data, license and provenance. |
| `sync_anniversary_milestones.mjs` | Synchronize the official 2026 milestone snapshot, shared UTC+8 timestamp and eight boost dimensions, and report when the final threshold and all rewards are complete. |
| `scrape_gizonde.py` | Generate Vol Opt data from the Ephinea Wiki. |
| `scrape_price_guide.py` | Extract price-guide tables with distinct column keys, including empty and repeated headers; exclude Wiki navigation boxes. |
| `test_scrape_price_guide.py`, `test_price_guide_i18n.mjs` | Check extraction, whole-identity translation and full snapshot coverage; `npm run test:price-guide` runs before Angular generation in CI. |
| `build_mag_data.py` | Generate Mag evolution and feeding data. |
| `download_wiki_mag_assets.py` | Download and validate the Mag color-reference images. |
| `build_rbr_data.py` | Build an RBR diagnostic snapshot from Wiki data; `--require-current` rejects a stale or inconsistent Wiki mirror. |
| `plan_rbr_update.py` | Validate three abbreviations extracted from `/rbr`, render both candidate Wiki templates and a local projection, and preview them without publishing either target. |
| `publish_rbr_update.py` | Authenticate from the ignored local credentials file and publish both RBR Wiki templates with conflict guards and post-edit verification. |
| `build_rbr_tier_charts.py` | Build RBR tier SVGs. |
| `make_class_banners.py` | Crop the supplied HD class banners to their panel and write framed and borderless WebP variants to `assets/img/class-banner/`. |

Common verification:

```bash
npm test
npm run build
npm run test:e2e
npm run release:prepare
```

`release:prepare` runs the complete pre-push gate through `prepare_release.mjs`: a
locked install, audit, browser installation, business tests, two matching builds,
the CI smoke selection and all browser tests. Stop the preview on port 4173 first.
Any failed stage stops the command; browser tests use CI isolation and zero retries.

`npm run test:performance` runs the browser resource checks against the production
artifact. It checks Chinese, English and Japanese homepages at mobile/desktop
sizes, DPR 1/2 and the 860px background breakpoint. `performance-budgets.json`
limits actual loaded JavaScript (including module preloads and lazy route
chunks), uncompressed response bodies, request counts and background size.
Pagefind runtime and index assets must not load before a query. The search browser suite also limits
the first item query to 260 KB of search resources in each language and checks
that repeating it reuses the loaded index. The tests attach resource inventories
and encoded byte counts; they deliberately avoid machine-dependent speed scores.
These checks also run as part of the normal Playwright suite in CI.

To regenerate the homepage backgrounds, install the WebP tools and run
`npm run generate:home-backgrounds`. The original, uncropped 2880×1614 image is
kept at `content/site-images/lobby-overlook.webp`, outside the deployed assets.
The generator uses `cwebp -q 55 -m 6` to produce 1440px and 2160px wide WebP files.
The existing background position, overlays and opacity remain unchanged. Only
the generated images are deployed; normal builds require no image encoder.

For Combo ownership and synchronization rules, see
[`SOP_COMBO_CALCULATOR_SYNC.md`](../docs/SOP_COMBO_CALCULATOR_SYNC.md).
For RBR source ownership and the manual weekly validation flow, see
[`RBR_DATA.md`](RBR_DATA.md).
For price snapshot ownership, column semantics and translation boundaries, see
[`Price guide data and localization`](../docs/PRICE_GUIDE.md).

The Mag builder can operate on offline wiki fixtures:

```bash
python3 scripts/build_mag_data.py --offline mags.wiki \
  --offline-feed magfeedtable.wiki --offline-feed-page feedtables.wiki
```

Python data builders use the standard library unless their own help text states
otherwise. `download_wiki_mag_assets.py` uses Pillow for image validation.
`make_class_banners.py` uses Pillow and NumPy; its WebP output is committed, so
builds do not need the source archive.
`import_challenge_source_maps.py` requires Poppler's `pdfimages` command and
extracts the embedded Episode I map images without rendering or resampling.
The imported PNG files are committed, so production builds do not require the
source PDFs or Poppler. Episode II retains the archived JPEGs for provenance,
but the published atlas is generated from the pinned high-resolution Ephinea
Wiki PNGs under `assets/img/challenge/ep2/original/wiki/`.

Both challenge-map generators require the pinned Python packages in
`requirements-maps.txt`; EP1 also requires `potrace` on `PATH`. Their SVG
outputs are committed, so normal site builds do not run these generators.
See [Challenge Map Redraw](../docs/CHALLENGE_MAP_REDRAW.md) for regeneration,
PNG preview commands and the current migration scope.


Destiny research scripts live separately in [`artifacts/destiny/`](../artifacts/destiny/README.md), outside the public-site build. `npm run test:destiny` is included in `npm test` and uses only committed preview inputs. `npm run test:destiny:upstream` additionally checks the copied viewer against the sibling dropcharts BB/DC/NGC fixtures. `node artifacts/destiny/verify-effect-sources.mjs` checks original local effect-resource hashes and requires the retained client resources.
