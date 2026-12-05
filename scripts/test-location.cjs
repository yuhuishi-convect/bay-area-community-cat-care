/* Run after a Hugo build: node scripts/test-location.cjs [output-directory]. */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const publicDir = process.argv[2] || 'public';
const html = readFileSync(path.join(publicDir, 'index.html'), 'utf8');
const inline = html.match(/<script>\s*(window\.directoryResources\s*=[\s\S]+?)<\/script>/)[1];
const siteRef = html.match(/<script\s+src=["']?([^"'\s>]*\/js\/site\.[^"'\s>]+)["']?/)[1];
const site = readFileSync(path.join(publicDir, 'js', path.basename(siteRef)), 'utf8');

const dom = new Map();
function element(selector) {
  if (!dom.has(selector)) {
    dom.set(selector, {
      value: '', innerHTML: '', textContent: '',
      addEventListener() {}, append() {}, setAttribute() {}, removeAttribute() {}
    });
  }
  return dom.get(selector);
}
const document = { querySelector: element, querySelectorAll: () => [], createElement: () => ({}), addEventListener() {} };
const window = { siteI18n: { t: key => key } };
vm.runInNewContext(inline, { window });

function search(query, extra = {}) {
  dom.clear();
  vm.runInNewContext(site, { document, window, URLSearchParams, location: { search: new URLSearchParams({q: query, ...extra}).toString() } });
  const links = [...element('#resource-grid').innerHTML.matchAll(/class="card-title-link" href="([^"]+)"/g)];
  return new Set(links.map(([, href]) => href.split('/').filter(Boolean).at(-1)));
}

function check(query, includes, excludes = [], extra) {
  const actual = search(query, extra);
  for (const slug of includes) assert(actual.has(slug), `${query}: missing ${slug}`);
  for (const slug of excludes) assert(!actual.has(slug), `${query}: incorrectly includes ${slug}`);
  return actual;
}

const aCountyProgram = {
  Alameda: 'feral-cat-foundation',
  'Contra Costa': 'cat-support-network',
  Marin: 'marin-humane',
  Napa: 'napa-humane',
  'San Francisco': 'sf-spca',
  'San Mateo': 'san-mateo-vouchers',
  'Santa Clara': 'bay-area-cats-surgery',
  Solano: 'solano-county-tnr',
  Sonoma: 'forgotten-felines-sonoma'
};

const groups = window.bayAreaPlaces.municipalities;
assert.deepEqual(Object.keys(groups).sort(), Object.keys(aCountyProgram).sort());
assert.equal(Object.values(groups).flat().length, 101);
for (const [county, cities] of Object.entries(groups)) {
  for (const city of cities) {
    const other = Object.values(aCountyProgram).filter(slug => slug !== aCountyProgram[county] && !['sf-spca', 'feral-cat-foundation'].includes(slug));
    check(city, [aCountyProgram[county]], other);
  }
  if (county !== 'San Francisco') check(`Unincorporated ${county} County`, [aCountyProgram[county]]);
  check(`${county} County`, [aCountyProgram[county]]);
  assert.equal(element('#results-note').textContent, 'countyShowing');
}

check('Cupertino', ['bay-area-cats-surgery', 'san-jose-tnr', 'nine-lives-tnr'], ['santa-clara-county-tnr', 'nine-lives-voucher'], {service: 'clinic'});
check('库比蒂诺', ['bay-area-cats-surgery', 'san-jose-tnr'], ['santa-clara-county-tnr'], {service: 'clinic'});
check('Cupertino, CA', ['bay-area-cats-surgery']);
check('Unincorporated Santa Clara County', ['santa-clara-county-tnr'], ['san-jose-tnr']);
check('Stanford', ['santa-clara-county-tnr']);
check('Sunnyvale', ['santa-clara-county-tnr'], ['san-jose-tnr']);
check('Santa Clara', ['bay-area-cats-surgery'], ['san-jose-tnr', 'santa-clara-county-tnr']);
check('Santa Clara County', ['bay-area-cats-surgery', 'san-jose-tnr', 'santa-clara-county-tnr']);
check('圣克拉拉县', ['bay-area-cats-surgery', 'san-jose-tnr', 'santa-clara-county-tnr']);
check('Antioch', ['cat-support-network', 'community-concern-for-cats', 'feral-cat-foundation'], ['contra-costa-animal-services'], {service: 'help'});
check('Antioch', ['furry-friends-antioch-tnr', 'animal-fix-clinic', 'sf-spca'],
  ['contra-costa-animal-services', 'community-concern-for-cats', 'east-bay-spca-tnr'], {service: 'clinic'});
check('Clayton', ['contra-costa-animal-services']);
check('Contra Costa County', ['contra-costa-animal-services']);
check('Castro Valley', ['feral-cat-foundation'], ['hayward-animal-services']);
check('North Fair Oaks', ['san-mateo-vouchers'], ['nine-lives-tnr']);
check('San Mateo', ['san-mateo-vouchers'], ['bay-area-cats-surgery']);
check('East Palo Alto', ['san-mateo-vouchers'], ['bay-area-cats-surgery']);
check('Palo Alto', ['bay-area-cats-surgery'], ['san-mateo-vouchers']);
check('９５０１４', ['bay-area-cats-surgery', 'santa-clara-county-tnr']);
assert.equal(element('#results-note').textContent, 'zipShowing');
for (const query of ['San', 'Santa', 'Somewhere San Jose', 'Berkeley County', '未知城市']) {
  assert.equal(search(query).size, 0, query);
}
console.log('Finder tests passed for 101 municipalities, 9 counties, and eligibility edge cases.');
