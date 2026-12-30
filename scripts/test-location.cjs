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

for (const item of window.directoryResources) {
  const coverage = item.coverage;
  for (const key of ['counties', 'localities', 'excluded_localities']) {
    assert(Array.isArray(coverage[key]), `${item.name}: coverage.${key} must be a list`);
    assert(coverage[key].every(value => typeof value === 'string'), `${item.name}: coverage.${key} requires names`);
  }
  assert.equal(typeof coverage.countywide, 'boolean', item.name);
  assert(['none', 'confirmed', 'confirm'].includes(coverage.cross_area), item.name);
  if (coverage.cross_area !== 'none') {
    assert(item.type === 'TNR' && item.services.includes('surgery') && !item.services.includes('vouchers'), item.name);
  }
}

let testTime;
class FinderDate extends Date { static now() { return testTime ?? Date.now(); } }
function search(query, extra = {}, group = "local") {
  dom.clear();
  vm.runInNewContext(site, { document, window, URLSearchParams, Date: FinderDate, location: { search: new URLSearchParams({q: query, ...extra}).toString() } });
  const target = group === 'cross' ? '#cross-area-grid' : '#resource-grid';
  const links = [...element(target).innerHTML.matchAll(/class="card-title-link" href="([^"]+)"/g)];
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

check('Cupertino', ['bay-area-cats-surgery', 'san-jose-tnr'], ['santa-clara-county-tnr', 'nine-lives-voucher', 'nine-lives-tnr'], {service: 'clinic'});
check('库比蒂诺', ['bay-area-cats-surgery', 'san-jose-tnr'], ['santa-clara-county-tnr'], {service: 'clinic'});
check('Cupertino, CA', ['bay-area-cats-surgery']);
check('Unincorporated Santa Clara County', ['santa-clara-county-tnr'], ['san-jose-tnr']);
check('Stanford', ['santa-clara-county-tnr']);
check('Sunnyvale', ['santa-clara-county-tnr'], ['san-jose-tnr']);
for (const query of ['Milpitas', '米尔皮塔斯', 'Alviso']) {
  check(query, ['hssv-tnr'], [], {service: 'clinic'});
  assert.match(element('#resource-grid').innerHTML, /https:\/\/survey\.alchemer\.com\/s3\/8323655\/Targeted-TNR-Request-Form/);
  check(query, [], ['hssv-tnr'], {service: 'help'});
}
for (const query of ['San José', '圣何塞', 'Sunnyvale', '桑尼维尔', 'Cupertino']) {
  check(query, [], ['hssv-tnr'], {service: 'clinic'});
}
const hssv = window.directoryResources.find(item => item.permalink.includes('/hssv-tnr/'));
assert.equal(hssv.status, 'limited');
assert.equal(hssv.coverage.countywide, false);
assert.match(hssv.eligibility, /Milpitas or Alviso.*only/);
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
const localAntioch = search('Antioch', {service: 'clinic'});
const travelAntioch = search('Antioch', {service: 'clinic'}, 'cross');
assert(localAntioch.has('furry-friends-antioch-tnr'));
assert(localAntioch.has('animal-fix-clinic'));
assert(!localAntioch.has('nine-lives-tnr'));
assert(travelAntioch.has('nine-lives-tnr'));
assert(!travelAntioch.has('contra-costa-animal-services'));
assert(!travelAntioch.has('nine-lives-voucher'));
assert.match(element('#cross-area-grid').innerHTML, /coverage-check[^>]*>crossAreaCheck</);
assert.equal(element('#cross-area-results').hidden, false);
assert.equal(search('Antioch', {service: 'help'}, 'cross').size, 0);
assert.equal(element('#cross-area-results').hidden, true);
assert.equal(search('Not Antioch', {service: 'clinic'}, 'cross').size, 0);
assert.equal(search('99999', {service: 'clinic'}, 'cross').size, 0);
assert.equal(search('', {service: 'clinic'}, 'cross').size, 0);
for (const area of ['Cupertino', '库比蒂诺', 'Napa County', '94509']) {
  assert(search(area, {service: 'clinic'}, 'cross').has('nine-lives-tnr'), area);
}
assert(search('', {county: 'Contra Costa', service: 'clinic'}, 'cross').has('nine-lives-tnr'));
const napaTravel = search('Yountville', {service: 'clinic'}, 'cross');
assert(napaTravel.has('animal-fix-clinic'));
assert(napaTravel.has('nine-lives-tnr'));
assert.match(element('#cross-area-grid').innerHTML, /coverage-note[^>]*>crossAreaConfirmed</);
assert(!napaTravel.has('nine-lives-voucher'));
assert(!napaTravel.has('contra-costa-animal-services'));
assert(search('San Mateo County').has('nine-lives-voucher'));
assert(!search('Antioch').has('nine-lives-voucher'));

for (const city of ['Pacifica', 'Menlo Park', 'East Palo Alto']) {
  check(city, ['peninsula-humane-society'], [], {service: 'clinic'});
}
check('Palo Alto', [], ['peninsula-humane-society'], {service: 'clinic'});
assert(!search('Palo Alto', {service: 'clinic'}, 'cross').has('peninsula-humane-society'));
check('Fairfield', ['solano-feral-cat-group', 'solano-county-tnr'], [], {service: 'clinic'});
assert.match(element('#resource-grid').innerHTML, /availabilityUnconfirmed/);
check('Fairfield', ['solano-feral-cat-group'], ['solano-county-tnr'], {service: 'help'});
const sf = window.directoryResources.find(item => item.permalink.includes('/sf-spca/'));
assert.match(sf.booking, /Tuesday–Friday/);
assert.match(sf.details, /Tuesday–Saturday.*no deposit/i);

for (const city of ['Fremont', '费利蒙', 'Newark', 'Union City']) {
  check(city, ['ohlone-tnr-help', 'ohlone-humane'], [], {service: 'help'});
  check(city, [], ['ohlone-tnr-help', 'ohlone-humane'], {service: 'clinic'});
}
check('Milpitas', [], ['ohlone-tnr-help', 'ohlone-humane'], {service: 'help'});
const ohlone = window.directoryResources.find(item => item.permalink.includes('/ohlone-tnr-help/'));
assert.match(ohlone.bookingUrl, /^https:\/\/docs\.google\.com\/forms\//);
assert.match(ohlone.eligibility, /waitlist/);

const animalFix = window.directoryResources.find(item => item.permalink.endsWith('/animal-fix-clinic/'));
const notice = animalFix.availability;
const releaseTime = Date.parse(notice.release_at);
testTime = releaseTime - 1;
search('Antioch', {service: 'clinic'});
assert.match(element('#resource-grid').innerHTML, /class="booking-release"/);
for (const now of [releaseTime, releaseTime + 1]) {
  testTime = now;
  search('Antioch', {service: 'clinic'});
  const html = element('#resource-grid').innerHTML;
  assert.doesNotMatch(html, /class="booking-release"/);
  assert.match(html, /https:\/\/clinichq\.com\/online\/1cb2a455-e7d7-42c8-960e-26c381f628e2[^>]*>checkAvailability/);
}
testTime = releaseTime - 1;
for (const bad of [{...notice, release_at: 'not-a-date'}, {...notice, appointment_month: '2027-13'}, null]) {
  animalFix.availability = bad;
  search('Antioch', {service: 'clinic'});
  assert.doesNotMatch(element('#resource-grid').innerHTML, /class="booking-release"/);
}
animalFix.availability = notice;
const solano = window.directoryResources.find(item => item.permalink.endsWith('/solano-county-tnr/'));
assert.equal(solano.status, 'unconfirmed');
const solanoRelease = Date.parse(solano.availability.release_at);
assert(Number.isFinite(solanoRelease));
for (const now of [solanoRelease - 1, solanoRelease, solanoRelease + 1]) {
  testTime = now;
  search('Fairfield', {service: 'clinic'});
  const card = element('#resource-grid').innerHTML.split('<article').find(c => c.includes(solano.permalink));
  assert.match(card, /availabilityUnconfirmed/);
  assert.match(card, /checkStatus/);
  assert.equal(card.includes('class="booking-release"'), now < solanoRelease);
}
testTime = releaseTime - 1;

const languageRef = html.match(/<script\s+src=["']?([^"'\s>]*\/js\/i18n\.[^"'\s>]+)["']?/)[1];
const languageScript = readFileSync(path.join(publicDir, 'js', path.basename(languageRef)), 'utf8');
function openLanguageLink(queryLang, saved, blocked = false) {
  const handlers = {};
  const selector = { addEventListener(name, connect) { handlers[name] = connect; } };
  const page = { documentElement: {}, title: 'Finder', querySelector: () => selector, querySelectorAll: () => [],
    dispatchEvent() {}, addEventListener(name, connect) { handlers[name] = connect; } };
  const location = new URL('https://tnr.yuhui.sh/?q=Fremont&service=help' +
    (queryLang ? '&lang=' + encodeURIComponent(queryLang) : '') + '#finder');
  const localStorage = {
    getItem() { if (blocked) throw Error('blocked'); return saved; },
    setItem(key, value) { if (blocked) throw Error('blocked'); saved = value; }
  };
  const globals = { window: {}, document: page, location, localStorage, URL, URLSearchParams, CustomEvent: class {},
    history: { replaceState(_, _title, address) { location.href = address.toString(); } } };
  vm.runInNewContext(languageScript, globals);
  handlers.DOMContentLoaded();
  return { page, selector, handlers, location, saved: () => saved, i18n: globals.window.siteI18n };
}
const linked = openLanguageLink('zh-CN', 'es');
assert.equal(linked.page.documentElement.lang, 'zh-CN');
assert.equal(linked.saved(), 'es');
assert.equal(linked.i18n.withLanguage('/resources/ohlone-tnr-help/'), '/resources/ohlone-tnr-help/?lang=zh-CN');
assert.equal(linked.i18n.withLanguage('https://animalfixclinic.org/clinic-info'), 'https://animalfixclinic.org/clinic-info');
linked.selector.value = 'en'; linked.handlers.change();
assert.equal(linked.location.searchParams.get('lang'), 'en');
assert.equal(linked.location.searchParams.get('q'), 'Fremont');
assert.equal(linked.location.searchParams.get('service'), 'help');
assert.equal(linked.location.hash, '#finder');
assert.equal(linked.saved(), 'en');
assert.equal(openLanguageLink('bad', 'es').page.documentElement.lang, 'es');
assert.equal(openLanguageLink('constructor', 'es').page.documentElement.lang, 'es');
assert.equal(openLanguageLink(null, null, true).page.documentElement.lang, 'en');
assert.equal(openLanguageLink('zh-CN', null, true).page.documentElement.lang, 'zh-CN');

const directionsData = JSON.parse(readFileSync(path.join(__dirname, '../data/clinic-directions.json'), 'utf8'));
for (const item of window.directoryResources) {
  const slug = item.permalink.split('/').filter(Boolean).at(-1);
  const record = directionsData[slug];
  if (!record) {
    assert(!item.directions.address && !item.directions.url, slug);
    continue;
  }
  assert(item.services.includes('surgery'), slug);
  assert.match(record.source, /^https:\/\//, slug);
  assert.match(record.verified_on, /^\d{4}-\d{2}-\d{2}$/, slug);
  assert.match(record.address, /^\d.*?, .*, CA(?: \d{5})?$/, slug);
  assert.equal(item.directions.address, record.address, slug);
  const map = new URL(item.directions.url);
  assert.equal(map.origin + map.pathname, 'https://www.google.com/maps/dir/', slug);
  assert.equal(map.searchParams.get('api'), '1', slug);
  assert.equal(map.searchParams.get('destination'), record.address, slug);
  assert(!map.searchParams.has('origin'), slug);
}
assert.equal(window.directoryResources.filter(r => r.directions.address).length, Object.keys(directionsData).length);
search('Fremont', {service: 'clinic'});
assert.match(element('#resource-grid').innerHTML, /destination=3832\+Peralta\+Boulevard/);
assert.match(element('#resource-grid').innerHTML, /<p class="card-location"><a class="directions-link"[^>]*>3832 Peralta Boulevard, Fremont, CA 94536/);
assert.doesNotMatch(element('#resource-grid').innerHTML, /class="card-actions"[^<]*(?:(?!<\/div>)[\s\S])*class="directions-link"/);
const detailPath = path.join(publicDir, 'resources', 'for-paws-spay-neuter', 'index.html');
if (require('node:fs').existsSync(detailPath)) {
  assert.match(readFileSync(detailPath, 'utf8'), /<p class=["']?detail-location["']?><a class=["']?directions-link["']?[^>]*>3832 Peralta Boulevard, Fremont, CA 94536/);
}
search('Cupertino', {service: 'clinic'});
assert.doesNotMatch(element('#resource-grid').innerHTML, /destination=12425/);
const routeFor = slug => window.directoryResources.find(item => item.permalink.endsWith('/' + slug + '/')).directions.url;
for (const slug of ['mini-cat-town-shuttle', 'bay-area-cats-surgery', 'solano-feral-cat-group', 'ohlone-humane', 'full-circle-cats', 'hssv-tnr']) assert.equal(routeFor(slug), undefined, slug);
assert.match(routeFor('peninsula-humane-society'), /destination=12\+Airport/);
assert.match(routeFor('east-bay-spca-tnr'), /destination=410\+Hegenberger/);
for (const city of ['San Leandro', 'Livermore']) {
  check(city, ['east-bay-spca-tnr'], [], {service: 'clinic'});
  assert.match(element('#resource-grid').innerHTML, /410 Hegenberger Road, Oakland, CA 94621/);
}
check('Oakland', [], ['east-bay-spca-tnr'], {service: 'clinic'});

console.log('Finder tests passed for 101 municipalities, 9 counties, and eligibility edge cases.');

const fixedGuide = readFileSync(path.join(publicDir, 'zh-cn', 'index.html'), 'utf8');
assert.match(fixedGuide, /<html lang=["']?zh-CN/);
assert.match(fixedGuide, /提交申请不等于预约成功/);
assert.doesNotMatch(fixedGuide, /<script\b/);
assert.match(fixedGuide, /rel=["']?canonical["']? href=["']?https:\/\/[^ >"']+\/zh-cn\//);
assert.match(fixedGuide, /lang=zh-CN&amp;q=%E8%B4%B9%E5%88%A9%E8%92%99&amp;service=help#finder/);
assert.match(html, /href=["']?[^ >"']*\/zh-cn\/["']? lang=["']?zh-CN["']? hreflang=["']?zh-CN["']? data-fixed-language-link/);
const chineseFinder = '/?lang=zh-CN&service=help#finder';
assert.equal(openLanguageLink('en', 'es').i18n.withLanguage(chineseFinder), chineseFinder);

// The same reviewed action descriptor drives the finder and static details.
const actionData = JSON.parse(readFileSync(path.join(__dirname, '../data/booking-actions.json'), 'utf8'));
const actionBySlug = Object.fromEntries(window.directoryResources.map(item => [item.permalink.split('/').filter(Boolean).at(-1), item]));
for (const [slug, item] of Object.entries(actionBySlug)) {
  const action = item.bookingAction;
  const override = actionData.records[slug];
  assert(action.url.startsWith('https://') || action.url.startsWith('http://'), slug);
  if (override) {
    assert.equal(item.bookingUrl, override.url, slug + ': review changed destination');
    assert.equal(action.key, override.key, slug);
    assert.equal(action.label, actionData.labels[override.key], slug);
  }
  if (['paused', 'unconfirmed'].includes(item.status)) assert.equal(action.key, 'checkStatus', slug);
  if (item.availability?.url && !['paused','unconfirmed'].includes(item.status)) assert.equal(action.key,'checkAvailability',slug);
  const detail = readFileSync(path.join(publicDir,'resources',slug,'index.html'),'utf8');
  const mainAction = detail.match(/<a class=["']?primary-link["']? href=["']?([^"' >]+)["']?[^>]*><span data-i18n=["']?([^"' >]+)["']?>([^<]+)<\/span>/);
  assert(mainAction, slug);
  assert.equal(mainAction[1].replace(/&amp;/g,'&'), action.url, slug);
  assert.equal(mainAction[2], action.key, slug);
  assert.equal(mainAction[3], action.label, slug);
  for (const lang of ['en', 'es', 'zh-CN']) {
    const translation = openLanguageLink(lang, 'en').i18n.t(action.key);
    assert.notEqual(translation, action.key, slug + ' ' + lang);
    if (lang === 'en') assert.equal(translation,action.label,slug);
  }
}
function checkAction(query, service, slug) {
  check(query,[slug],[],{service});
  const item=actionBySlug[slug];
  const card=element('#resource-grid').innerHTML.split('<article').find(c=>c.includes(item.permalink));
  assert(card.includes('href="'+item.bookingAction.url+'"'),slug);
  assert(card.includes('>'+item.bookingAction.key+' <span>'),slug);
}
// Issue #24: both county-funded voucher paths must use the relocated official page.
const sanMateoVoucherUrl = 'https://smchealth.org/division/divisions/public-health-policy-and-planning/programs-and-services/animal-control-and-licensing/spay-and-neuter-voucher-program/';
for (const slug of ['nine-lives-voucher', 'san-mateo-vouchers']) {
  const item = actionBySlug[slug];
  assert.equal(item.bookingUrl, sanMateoVoucherUrl);
  assert.equal(item.bookingAction.key, 'voucherInfo');
  assert.equal(item.bookingAction.url, sanMateoVoucherUrl);
  assert.match(item.booking, /650\) 573-3940/);
  const detail = readFileSync(path.join(publicDir,'resources',slug,'index.html'),'utf8');
  assert(detail.includes(sanMateoVoucherUrl), slug);
  assert(detail.includes('650-573-3940'), slug);
  assert.doesNotMatch(detail, /smchealth\.org\/spayneuter-voucher-program/);
  for (const q of ['Redwood City', 'San Mateo County']) checkAction(q, 'help', slug);
  check('Cupertino', [], [slug], {service: 'help'});
}
assert.doesNotMatch(html, /smchealth\.org\/spayneuter-voucher-program/);
checkAction('米尔皮塔斯','clinic','hssv-tnr');
checkAction('费利蒙','help','ohlone-tnr-help');
checkAction('Fremont','help','ohlone-humane');
checkAction('Pleasanton','clinic','valley-humane-tnr');
checkAction('Oakland','help','full-circle-cats');
checkAction('Livermore','clinic','east-bay-spca-tnr');
checkAction('San Jose','help','dancing-cat-trap-loans');
for (const q of ['Cupertino','Sunnyvale']) {
  checkAction(q,'clinic','bay-area-cats-surgery');
  checkAction(q,'help','bay-area-cats-tnr');
}
for (const q of ['San Jose','Milpitas']) {
  checkAction(q,'clinic','bay-area-cats-surgery');
  check(q,[],['bay-area-cats-tnr'],{service:'help'});
}
checkAction('95127','help','bay-area-cats-tnr');
assert.equal(element('#results-note').textContent,'zipShowing');
const bacDetail=readFileSync(path.join(publicDir,'resources','bay-area-cats-tnr','index.html'),'utf8');
assert.match(bacDetail,/95127/);
assert.match(bacDetail,/借笼、申请协助与绝育预约是不同的流程/);
assert.match(bacDetail,/https:\/\/bayareacats\.org\/trapping/);
console.log('Reviewed action labels, static detail parity, translations and scoped Bay Area Cats paths passed.');

// City landing pages should work with JavaScript disabled, remain discoverable,
// and hand off to the same exact-city finder. Do not make filter URLs indexable.
const sitemap = readFileSync(path.join(publicDir, 'sitemap.xml'), 'utf8');
const guideSlugs = ['berkeley', 'berkeley-zh'];
for (const slug of guideSlugs) {
  const guide = readFileSync(path.join(publicDir, 'cities', slug, 'index.html'), 'utf8');
  const lang = slug.endsWith('-zh') ? 'zh-CN' : 'en';
  assert.match(guide, new RegExp('<html lang=["\']?' + lang));
  assert.match(guide, /<title>[^<]*Berkeley[^<]*<\/title>/);
  assert.doesNotMatch(guide, /<script\b/);
  assert.match(guide, /rel=["']?canonical["']? href=["']?https:\/\/[^\s"'>]+\/cities\/berkeley(?:-zh)?\//);
  for (const alternate of guideSlugs) assert.match(guide, new RegExp('rel=["\']?alternate["\']? hreflang=["\']?' + (alternate.endsWith('-zh') ? 'zh-CN' : 'en') + '["\']? href=["\']?https://[^\\s"\'>]+/cities/' + alternate + '/'));
  assert.match(guide, /[?]lang=(?:en|zh-CN)&amp;q=Berkeley#finder/);
  for (const program of ['animal-fix-clinic','sf-spca','feral-cat-foundation']) assert.match(guide, new RegExp('/resources/' + program + '/\\?lang=' + lang));
  assert.match(guide, /sms:415-554-3084/);
  assert.doesNotMatch(guide, /\/resources\/east-bay-spca-tnr\//);
  assert.match(sitemap, new RegExp('<loc>https://[^<]+/cities/' + slug + '/</loc>'));
  for (const file of ['index.html','resources/index.html','zh-cn/index.html']) assert.match(readFileSync(path.join(publicDir, file), 'utf8'), new RegExp('/cities/' + slug + '/'));
}
check('Berkeley', ['animal-fix-clinic','sf-spca','feral-cat-foundation'], ['east-bay-spca-tnr']);
console.log('Crawlable Berkeley guides, language alternates, internal links, mobile-finder query and coverage passed.');

// Each provider page has a descriptive search snippet; avoid a sitewide fallback.
const snippets = new Set();
for (const resource of window.directoryResources) {
  const slug = resource.permalink.split('/').filter(Boolean).at(-1);
  const detail = readFileSync(path.join(publicDir, 'resources', slug, 'index.html'), 'utf8');
  const description = detail.match(/<meta name=["']?description["']? content="([^"]+)"/)?.[1];
  assert(description, slug + ': missing page description');
  assert(!snippets.has(description), slug + ': duplicate description');
  snippets.add(description);
}
assert.match(html, /<title>Bay Area TNR Resources \| Feral &(?:amp;)? Community Cat Spay\/Neuter<\/title>/);
console.log('Unique provider search descriptions and homepage title passed.');

// SEO URLs must point to the public domain even when generated using the
// GitHub Pages base URL. Each language canonicalizes to its own page.
const seoOrigin = 'https://tnr.yuhui.sh/';
const readCanonical = page => [...page.matchAll(/<link rel=["']?canonical["']? href=["']?([^\s"'>]+)["']?\s*\/?\s*>/g)].map(m => m[1]);
const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
assert.equal(new Set(sitemapUrls).size, sitemapUrls.length, 'Duplicate sitemap entries');
const pagePaths = require('node:fs').readdirSync(publicDir, { recursive: true })
  .filter(file => path.basename(file) === 'index.html')
  .map(file => path.dirname(file) === '.' ? '' : path.dirname(file).split(path.sep).join('/') + '/');
assert.deepEqual(new Set(sitemapUrls), new Set(pagePaths.map(route => seoOrigin + route)));
for (const route of pagePaths) {
  const page = readFileSync(path.join(publicDir, route, 'index.html'), 'utf8');
  assert.deepEqual(readCanonical(page), [seoOrigin + route], route + ': exact canonical');
}
for (const slug of guideSlugs) {
  const guide = readFileSync(path.join(publicDir, 'cities', slug, 'index.html'), 'utf8');
  const alternates = [...guide.matchAll(/<link rel=["']?alternate["']? hreflang=["']?([^\s"'>]+)["']? href=["']?([^\s"'>]+)["']?/g)]
    .map(m => [m[1], m[2]]);
  assert.deepEqual(new Map(alternates), new Map([
    ['en', seoOrigin + 'cities/berkeley/'], ['zh-CN', seoOrigin + 'cities/berkeley-zh/']
  ]));
  assert.equal(alternates.length, 2);
}
const robots = readFileSync(path.join(publicDir, 'robots.txt'), 'utf8');
assert.match(robots, /^Sitemap: https:\/\/tnr\.yuhui\.sh\/sitemap\.xml$/m);
assert.doesNotMatch(robots, /^Disallow: \/\s*$/m);
console.log('Exact public canonical URLs, reciprocal hreflang, sitemap and crawlability passed for all pages.');
