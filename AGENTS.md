# Engineering Principles

- Do not preserve backward compatibility. Remove obsolete paths instead of adding compatibility layers, fallbacks, or migrations.
- Choose the simplest implementation that fully meets the current requirements. Avoid speculative abstractions, configuration, and indirection.
- Grow the system in working end-to-end layers. Add each new capability on top of a product that already works; never trade a working product for unfinished complexity.
- Keep components modular, with concerns and ownership clearly separated.
- Prefer established, well-maintained libraries when they reduce overall complexity or improve reliability. Check the dependencies already in the project, along with their documentation and types, before implementing common functionality or adding packages.
- Keep scope small without knowingly choosing disposable architecture. Make architectural decisions for the long term; do not accept stopgaps that are already expected to be replaced.
- For significant product or architectural decisions, study how established products solve the problem and adopt proven patterns and conventions instead of inventing a custom approach without a clear reason.

# Project Identity

- Haven PSOBB Wiki is maintained by the Haven guild for PSOBB players worldwide, with a focus on Ephinea. It is open to everyone, regardless of country, language or guild membership.
- Describe the project as a multilingual wiki supporting English, Japanese and Chinese. Keep this positioning consistent across site copy, metadata and documentation.
- Describe translation coverage accurately for each page or feature; do not imply that every page is fully translated into all three languages.

# Chinese Localization

- Treat PSOBB as the mandatory context for every translation. Translate the in-game concept, mechanic, item, or player action—not isolated English words.
- Do not accept literal wording that is unnatural or changes the PSOBB meaning. Inspect the source page, the feature's actual behavior, and the maintained Chinese client terminology before choosing a translation.
- Follow [`docs/PSOBB_CHINESE_LOCALIZATION.md`](docs/PSOBB_CHINESE_LOCALIZATION.md) as the repository localization standard. Apply its evidence order, terminology rules, and consistency checks to all new or revised Chinese content.
- Before writing or changing any item name, look up its exact English identity in the drop-table authority at `../dropcharts/i18n_names.json`. Site item names must match that authority and be regenerated with `npm run sync:i18n`; do not create page-local alternative translations.
- When a term is ambiguous, keep the verified English identifier temporarily and investigate; never invent a Chinese translation from the dictionary meaning alone.

# Weekly RBR updates

- When the maintainer supplies this week's in-game `/rbr` screenshot or quest list, treat it as a request to update both Ephinea Wiki and this site. Do not stop after editing the local snapshot.
- Follow `scripts/RBR_DATA.md`: validate the three quests with `plan_rbr_update.py`, publish the current rotation and Tracker through `publish_rbr_update.py`, verify the remote result, then regenerate the site snapshot with `build_rbr_data.py --require-current` and check that it matches the confirmed rotation. Leave an already-correct Wiki template unchanged.
- Follow the public Wiki cache refresh SOP in `scripts/RBR_DATA.md`: verify the rendered Wiki home page, RBR article and both templates even when no template edit is needed. If source and display differ, purge the four pages and verify their rendered contents again; source revisions alone do not prove that the public pages are current.
- Run the RBR tests, production build and relevant browser tests. Record the verified Wiki revisions and update outcome in `scripts/RBR_DATA.md`.
- During each Sunday RBR update, review all open PRs for this repository. Prepare applicable updates and fixes locally on `master`, run `npm run release:prepare` against the combined final changes, and record which PRs are included or deferred with reasons. Leave the site release for the maintainer's acceptance under the Git workflow below.
- Keep the publication states explicit: Wiki verified, site locally updated, and site deployed are separate milestones. Follow the acceptance and publication rules below before pushing or deploying; do not report both sites as updated while the site release is still pending.

# Git Workflow

- This is a single-maintainer repository.
- Work directly on `master` by default. Complete local changes and validation, then leave them for the user's acceptance review.
- Before an approved release push, run `npm run release:prepare` to complete the locked dependency install, dependency audit, full business tests, production builds, reproducible-build comparison, CI smoke selection and full browser suite. Local verification must cover every CI quality check; CI may repeat checks but must not be the first place they run. GitHub permissions, artifact upload and deployment are remote-only operations. Run the checks against the final changes; targeted tests alone are not release validation, and CI must not be the first full validation pass. Fix and verify local failures before pushing, and group the validated release changes into one push.
- Do not push to `origin/master` or deploy until the user explicitly approves after reviewing the result. Do not treat completion of tests as approval to publish.
- Do not create feature branches or pull requests unless the user explicitly requests them.
- Do not add AI attribution to commits or pull requests. Omit `Co-Authored-By` trailers, "Generated with" footers and any other assistant or tool signature.
