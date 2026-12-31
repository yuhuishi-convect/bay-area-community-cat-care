/* Build with Hugo, then run: npm run test:layout -- [output-directory].
 * Install Chromium with npx playwright-core install chromium, or point
 * CHROMIUM_EXECUTABLE_PATH at an existing Chromium executable. */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');

const publicDir = path.resolve(process.argv[2] || 'public');
const base = new URL(process.env.TEST_BASE_URL || 'https://tnr.yuhui.sh/');
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript' };
const widths = [1697, 1024, 768, 651, 650, 390, 320];
const fields = ['.card-top', 'h3', '.card-location', '.card-cost', '.card-detail',
  '.coverage-note', '.booking-release', '.service-tags', '.card-more', '.card-tags',
  '.card-actions', '.verified'];

async function check(page, label, alignRows) {
  const issues = await page.evaluate(({ fields, alignRows }) => {
    const issues = [];
    const tolerance = 2;
    const rect = el => el.getBoundingClientRect();
    const visible = el => rect(el).width > 0 && rect(el).height > 0;
    for (const grid of document.querySelectorAll('.resource-grid')) {
      const rows = new Map();
      for (const card of [...grid.children].filter(visible)) {
        const title = card.querySelector('h3').textContent;
        const outer = rect(card);
        let previous;
        const boxes = {};
        for (const field of fields) {
          const el = card.querySelector(`:scope > ${field}`);
          if (!el || !visible(el)) continue;
          const box = rect(el);
          boxes[field] = box;
          if (previous && previous.box.bottom > box.top + tolerance)
            issues.push(`${title}: ${previous.field} overlaps ${field}`);
          if (box.left < outer.left - tolerance || box.right > outer.right + tolerance || box.bottom > outer.bottom + tolerance)
            issues.push(`${title}: ${field} outside card`);
          previous = { field, box };
        }
        const actions = card.querySelector('.card-actions');
        for (const link of actions.querySelectorAll('a')) {
          const box = rect(link);
          if (box.left < boxes['.card-actions'].left - tolerance || box.right > boxes['.card-actions'].right + tolerance || box.bottom > boxes['.card-actions'].bottom + tolerance)
            issues.push(`${title}: action outside action row`);
          if (box.height < 44 - tolerance) issues.push(`${title}: action too short`);
        }
        const [primary, source] = [...actions.querySelectorAll('a')].map(rect);
        if (primary.right > source.left + tolerance && primary.bottom > source.top + tolerance)
          issues.push(`${title}: action links overlap`);
        const row = Math.round(outer.top);
        if (alignRows && rows.has(row)) {
          const first = rows.get(row);
          for (const field of fields.filter(f => f !== '.coverage-note' && f !== '.booking-release')) {
            if (boxes[field] && first.boxes[field] && Math.abs(boxes[field].top - first.boxes[field].top) > tolerance)
              issues.push(`${title}: ${field} misaligned with ${first.title}`);
          }
          if (Math.abs(primary.top - first.primary.top) > tolerance || Math.abs(primary.bottom - first.primary.bottom) > tolerance)
            issues.push(`${title}: CTA misaligned with ${first.title}`);
        } else rows.set(row, { title, boxes, primary });
      }
    }
    return issues;
  }, { fields, alignRows });
  assert.equal(issues.length, 0, `${label}: ${issues.slice(0, 20).join('\n')}`);
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined, args: ['--no-sandbox'] });
  try {
    for (const width of widths) {
      for (const lang of ['en', 'zh-CN', 'es']) {
        const context = await browser.newContext({ viewport: { width, height: 1166 } });
        const page = await context.newPage();
        await page.route('**/*', async route => {
          const url = new URL(route.request().url());
          if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) return route.abort();
          const relative = url.pathname.slice(base.pathname.length) || 'index.html';
          const file = path.join(publicDir, relative.endsWith('/') ? relative + 'index.html' : relative);
          try { await route.fulfill({ body: readFileSync(file), contentType: mime[path.extname(file)] || 'application/octet-stream' }); }
          catch { await route.fulfill({ status: 404, body: 'Not found' }); }
        });
        const date = new Date('2026-12-31T17:00:00Z');
        await page.clock.setFixedTime(date);
        const url = new URL(base);
        url.searchParams.set('lang', lang);
        await page.goto(url.href);
        await page.locator('#resource-grid .resource-card').first().waitFor();
        assert.equal(await page.locator('#ui-language').inputValue(), lang);
        assert(await page.locator('#resource-grid .resource-card').count() > 25);
        await check(page, `${width}px ${lang} all cards`, width > 650);
        // Opening details must enlarge the shared track rather than displace later rows.
        await page.locator('#resource-grid .card-more summary').first().click();
        await check(page, `${width}px ${lang} expanded`, width > 650);
        // Filtering reflows cards into new rows, including a separate cross-area grid.
        url.searchParams.set('q', 'Antioch');
        await page.goto(url.href);
        await page.locator('#resource-grid .resource-card').first().waitFor();
        assert(await page.locator('#cross-area-grid .resource-card').count() > 0);
        await check(page, `${width}px ${lang} Antioch`, width > 650);
        // Expiration removes optional release notices without shifting subsequent fields.
        url.searchParams.delete('q');
        await page.goto(url.href);
        await page.locator('#resource-grid .resource-card').first().waitFor();
        // Inject a deterministic future notice on a card with coverage and a
        // card without it; provider release dates change as the directory evolves.
        const fixtureCount = await page.evaluate(() => {
          const cards = [...document.querySelectorAll('#resource-grid .resource-card')];
          const eligible = cards.filter(card => !card.querySelector('.booking-release'));
          const targets = [eligible.find(card => card.querySelector('.coverage-note')),
            eligible.find(card => !card.querySelector('.coverage-note'))].filter(Boolean);
          for (const card of targets) {
            const notice = document.createElement('p');
            notice.className = 'booking-release';
            notice.dataset.bookingExpiry = String(Date.parse('2027-01-01T17:00:00Z'));
            notice.dataset.layoutFixture = 'true';
            notice.textContent = 'Test appointment release with a second line of information about booking.';
            card.querySelector('.service-tags').before(notice);
          }
          return targets.length;
        });
        assert.equal(fixtureCount, 2);
        await check(page, `${width}px ${lang} optional notices`, width > 650);
        await page.clock.setFixedTime(new Date('2027-01-02T17:00:00Z'));
        await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
        assert.equal(await page.locator('[data-layout-fixture]').count(), 0);
        await check(page, `${width}px ${lang} after release expiry`, width > 650);
        await context.close();
      }
    }
    console.log('Card layout passed across three languages, seven viewport widths, expanded details, city results, and release expiry.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
