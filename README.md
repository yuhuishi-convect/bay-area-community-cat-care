# Bay Area TNR Resource

A Hugo static site that helps people find TNR (trap-neuter-return) and low-cost spay/neuter programs by Bay Area city or county.

## Add or update a resource

Each listing is a Markdown file under `content/resources/`. Copy an existing file and edit its YAML front matter. The visitor-facing [guide at `/about/`](content/about.md) explains every field, adding a clinic, adding a city or county, and linking a voucher with its clinic. In short: `counties` and `cities` power search, `services` powers help/clinic filters and `type` identifies community- versus owned-cat options, and `booking_url` / `source_url` provide the booking and verification links. The county menu is generated from the content. City-to-county lookup comes from `data/bay-area-places.json`, not from provider records. Set `countywide: true` only for programs serving the listed counties broadly; list verified geographic exceptions in `excluded_cities`. Otherwise list only the localities served in `cities`. The finder normalizes each record into one `coverage` object. New listings can set that object directly; see the [maintainer guide](content/about.md) for its fields and the difference between confirmed cross-area access and a referral that requires a call. Optional `related: [resource-slug]` links connected records, such as a voucher and participating clinic.

The site is static: content changes are reviewed as ordinary source changes and published with the next GitHub Pages build. No visitor submissions or server database are involved.

## Languages

The interface supports English, Spanish, and Simplified Chinese with a browser-persisted language selector; no visitor language choice is sent to a server. Add or revise UI strings in `assets/js/i18n.js` and mark template strings with `data-i18n` (or `data-i18n-placeholder`). Verified provider listing text remains in its source language unless a translation is separately reviewed; booking instructions, prices, and eligibility should never be machine-translated without review.

Search accepts Chinese names for selected South Bay and East Bay locations; see `chinesePlaceNames` in `assets/js/site.js`. Use the county selector or an explicit name such as “Alameda County” when you want county-wide results rather than the city.

The city list covers all 101 incorporated municipalities in the nine Bay Area counties ([MTC/ABAG Bay Area Census](https://census.bayareametro.gov/cities-counties)). The same data file includes selected verified unincorporated communities ([Alameda County](https://acgov.org/uninc/), [Contra Costa County](https://www.contracosta.ca.gov/1243/View-Cities-Communities-of-Contra-Costa), [San Mateo County](https://www.smcgov.org/ceo/writers-style-guide), [Santa Clara County](https://animals.santaclaracounty.gov/services-and-resources/free-roaming-cats), and [MTC](https://511.org/sites/default/files/pdfs/CBP%20Jurisdiction%20List_01.26.2026.pdf) for the selected Sonoma communities). Always verify **jurisdiction**, not just the mailing city. For an unlisted community, use “Unincorporated [name] County” if applicable, or browse its county. Partial terms suggest complete names but never infer eligibility by substring.

The search also accepts five-digit ZIP codes. Its bundled `data/zip-counties.json` is generated from the U.S. Census Bureau's ZCTA-to-county relationship data with `python3 scripts/build_zip_counties.py`. ZIP/ZCTA geography is approximate; confirm a provider's service area directly. See `/about/` for adding a county to the ZIP lookup.

## Local preview

Install Hugo, then run `hugo server`. Production output is generated with `hugo` into `public/`. Run `npm run test:location` after a build to check the finder’s geographic rules. For responsive card-layout regressions, run `npm ci`, `npx playwright-core install chromium`, then `npm run test:layout` (Node.js 20+). The browser test covers English, Spanish, and Simplified Chinese, desktop/tablet/mobile widths, optional booking notices, expanded details, and filtered results. Pass a build directory after `--` if not using `public/`; set `TEST_BASE_URL` to match a non-production build.

## GitHub Pages

The public source repository is [yuhuishi-convect/bay-area-community-cat-care](https://github.com/yuhuishi-convect/bay-area-community-cat-care). The site is published at [yuhuishi-convect.github.io/bay-area-community-cat-care/](https://yuhuishi-convect.github.io/bay-area-community-cat-care/).

In repository Settings → Pages → Build and deployment, select **GitHub Actions** as the source. The workflow at `.github/workflows/deploy-pages.yml` builds with Hugo and publishes `public/` on every push to `master`. You can also run it manually from the Actions tab using **Run workflow**. It uses GitHub's built-in token; no Cloudflare account or deployment secrets are required.

The production `baseURL` in `hugo.toml` includes the repository path. Internal navigation and static assets use Hugo-generated URLs so they work under that path as well as in the local preview. The workflow takes the deployment URL from GitHub Pages settings, so a future custom domain will also use the correct base URL.

## tnr.yuhui.sh deployment

The [OVH deployment workflow](.github/workflows/deploy-ovh.yml) builds the site on pushes to `master`. You can also run it manually from the Actions tab with `master` selected. It builds with `https://tnr.yuhui.sh/` as the base URL and uploads only the generated files. The GitHub Pages workflow runs independently.

The `tnr-production` GitHub environment supplies a dedicated SSH key and the VPS's pinned SSH host key. On the VPS, `tnrdeploy` can only run the [deployment receiver](.github/ovh-deploy/main.go). The receiver publishes into `/var/www/tnr/releases/<commit>` on the host and atomically updates the `current` symlink. Bastille mounts that site directory read-only at `/usr/local/www/tnr` inside the Caddy jail. It retains five automated releases. Caddy serves that path without a reload, so publishing TNR requires no access to Caddy settings or other sites.

## Research and accuracy

The directory-wide coverage-review date is recorded in `hugo.toml` (`params.last_resource_research`) and shown on the site footer; update it whenever the research pass is refreshed. The initial listings were reviewed September 25–26, 2026. An October 11, 2026 coverage pass added 23 listings and rechecked selected fees and availability. The directory now has 56 listings across nine counties. Each record retains its own source-check date. Each listing links to its primary source. Prices, capacity, eligibility, and booking windows can change; the source link is authoritative and visitors should confirm current details before trapping or traveling. `content/resources/` is the maintainable directory source. See [RESEARCH.md](RESEARCH.md) for the source ledger and coverage notes.

## Visitor paths

The site centers on Learn TNR (`/learn-tnr/`), Get local help, and Find surgery clinics. Location and `services` determine the finder results; owned-cat records are optional. Supported service values are `surgery`, `tnr-help`, `trap-loans`, and `vouchers`. The county directory (`/resources/`) renders real HTML links to every listing, independent of JavaScript. Google verification is in the shared head template, with canonical URLs and descriptive titles on detail pages. Both deployments use `params.seo_base_url` for canonical tags, language alternates, and sitemap entries. Keep this set to the public production domain; deployment-specific `baseURL` remains responsible for navigation and assets so the GitHub Pages mirror stays functional. Run `npm run test:location` after building both origins to validate canonical URLs and route coverage.

Shared finder links accept `lang=en`, `lang=es`, and `lang=zh-CN`. An explicit language overrides a saved preference for that navigation without changing the saved preference. The selector updates the current URL and saves the language when changed by the visitor.

### Search-friendly city guides

Build authored city guides in `content/cities/` using `layout: city-guide`. The guide must answer real local questions (which providers accept cats from the city, costs, traps/help, municipal exceptions and confirmed appointment requirements), not simply repeat the finder with a different city name. Include a fixed-language English and/or Simplified Chinese page with accurate summaries, unique title and description, real provider/source links, and the local review date. Use provider slugs under `providers` to pull published costs, contact details and provider URLs from the source records; avoid duplicating changing prices. Mark SMS-only contacts with `contact: text`. If there is an equivalent translation, set reciprocal `alternate` page references for hreflang. Add only guides with verified substantive local content; do not auto-generate thin search-result pages for every city. City guides are static and reachable from the homepage, resource index, and Chinese guide without JavaScript; the existing interactive finder is unchanged.
