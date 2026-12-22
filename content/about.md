---
title: "About this guide"
layout: "about"
---

This directory is maintained as a Hugo site. Each clinic, voucher, or assistance program has its own Markdown file in `content/resources/`. Structured front matter makes each record searchable and keeps the cards, detail pages, and source links consistent. You can suggest updates by [opening an issue or pull request in the public GitHub repository](https://github.com/yuhuishi-convect/bay-area-community-cat-care).

The interface is available in English, Spanish, and Simplified Chinese. UI translations live in `assets/js/i18n.js`; add a message key there for each language when introducing new interface text, and add `data-i18n="keyName"` to static template text. Provider names, costs, eligibility, and booking information stay in the verified source language unless a reviewed translation is added, so the directory clearly notes that some provider details remain in English.

## Add a clinic or program

Copy a similar file from `content/resources/`, use a short unique filename such as `city-clinic-tnr.md`, and fill in the YAML fields at the top:

- `title`: public name shown on the listing.
- `county`: primary county, for display and fallback.
- `counties`: counties used for ordinary county browsing; a listing may have narrower city rules. The county selector uses the Bay Area geography table.
- `cities`: cities or named areas served. Exact city searches match these names.
- `countywide`: set to `true` only when the program serves the listed counties broadly. This makes it show up even when an eligible city isn’t named in `cities`.
- `excluded_cities`: optionally list any documented exceptions to a program’s coverage. These locations are omitted from city searches even if they appear in `cities`.
- `coverage`: structured search rules, separate from the clinic address and any voucher’s rules. Set `counties`, `localities`, `countywide`, or `excluded_localities` here to override the corresponding legacy fields above. Omitted keys inherit the existing fields.
  - `coverage.cross_area: confirmed` means the provider expressly accepts community cats outside its listed area. `confirm` means it is a credible option but the provider has not stated its wider catchment; the finder tells people to call. Omit the field (or use `none`) for restricted programs and when evidence is insufficient.
  - Cross-area alternatives appear below local results for a recognized city, county, or ZIP, never as a cross-area voucher or owned-cat match. Keep geographically restricted discounts in their own listings.
- `type`: `TNR`, `Voucher`, `Owned-cat clinic`, or `Owned-cat assistance`. Owned-cat records are hidden in the interactive finder until “Also show owned-cat options” is selected.
- `services`: one or more of `surgery`, `tnr-help`, `trap-loans`, and `vouchers`. “Surgery clinics” requires `surgery`; “Get local help” shows the other three services. Use `surgery` for a clinic or a program that directly arranges surgery appointments with partner clinics. Clearly identify a booking or transport program as such. Do not use it for general referrals alone. A clinic may also offer trap loans or local help.
- `cost`, `booking`, `eligibility`, `details`: concise, verified visitor-facing facts. Use “Contact to confirm” when the provider does not publish a fee or current availability.
- `booking_url`, `website`, `source_url`: direct links to booking instructions, the provider, and the page that supports the listing. These can point to the same page when appropriate.
- Optional action-label overrides live in `data/booking-actions.json`. For a verified destination, record its exact `booking_url`, message key and English label; add the same translated key in `assets/js/i18n.js`. If the URL changes, the label falls back to general instructions until reviewed. These labels describe what the link opens, not service eligibility or live slots. Paused/unconfirmed status and official availability links take precedence.
- `availability` (optional): for an official booking/status page, use its HTTPS `url`. Only add `release_at` (ISO timestamp including offset), `appointment_month` (YYYY-MM), and `checked_on` (YYYY-MM-DD) for a clinic-published release. The finder hides the notice at the release time but retains the provider link. This is not a live calendar or an indication that slots are open.
- Directions use `data/clinic-directions.json`, keyed by resource slug. Add only a provider-verified, public surgery or drop-off address with its authoritative HTTPS `source` and `verified_on` date. Do not use an organization's mailing address, service area, or an unconfirmed location for mobile, partner, or rotating clinics.
- `verified`: date checked, for example `Sep 26, 2026`.
- `featured`: optional `true` to raise a listing when nearby options have equal match strength.
- `status`: optional `paused` when the provider explicitly reports that a service is temporarily unavailable, or `limited` for restricted access (such as rescue partners only). Paused records sort after other matching options.
- `related`: optional list of resource filenames (without `.md`) for associated vouchers, partner clinics, or alternate programs. This adds links on the detail page.

For example, a voucher that can be used at a clinic should have its own resource record. Add the clinic record's filename under `related` on the voucher record, and add the voucher filename under `related` on the clinic record. Their `counties` and `cities` still determine which searches show each listing; related links give people a direct path between the assistance and the place where they book.

## Add a city, area, or county

For an existing region, add the city to `cities` on each resource that serves it. Search ignores capitalization and accents, so `San José` and `San Jose` are equivalent. Include common short forms or alternate names if people may type them differently.

The finder uses `data/bay-area-places.json` for city-to-county geography. Put only verified participating cities or communities in a provider’s `cities` field. Use “Unincorporated [name] County” there only if the provider serves the county’s unincorporated area as a whole. Do not use `countywide: true` for programs that serve only a short list of cities. Searching a whole county or ZIP returns a broader directory, not an eligibility determination.

ZIP-code search uses the generated `data/zip-counties.json` lookup. To include another county in ZIP searches, add its five-digit Census county FIPS code and display name to `COUNTIES` in `scripts/build_zip_counties.py`, then run `python3 scripts/build_zip_counties.py`. The lookup is based on Census ZIP Code Tabulation Areas (ZCTAs), which approximate USPS ZIP-code geography and can overlap or differ from ZIP delivery areas; providers' stated service boundaries always take precedence.

## Connect the record to the directory

No registration step is needed: Hugo includes every Markdown file under `content/resources/` in the home page data. The directory filters use `counties`, `cities`, `countywide`, `type`, and `services`; the booking and source links are rendered from their URL fields. If two services should point to each other, use matching `related` slug values. Rebuild with `hugo` and preview with `hugo server`.

This is a referral guide, not a booking service. The clinic or government program remains the authority for current eligibility, prices, and appointment availability. The research source ledger is maintained in `RESEARCH.md` in the project repository.

The home page introduces three paths: Learn TNR, Get local help, and Find surgery clinics. The educational page is at `/learn-tnr/`; `/resources/` lists every record by county in ordinary HTML, so visitors without JavaScript and search crawlers can follow the detail-page links. Finder links can specify `?county=Marin&service=help#finder` or `?service=clinic#finder`; add `owned=true` only when deliberately linking to companion-cat services.

The footer’s coverage-review date records the latest directory research pass. Each listing keeps its own source-check date; a coverage pass does not imply every existing listing was rechecked.
