(() => {
  const resources = window.directoryResources || [];
  const zipCountyLookup = window.zipCountyLookup || {};
  const t = (key, values) => window.siteI18n ? window.siteI18n.t(key, values) : key;
  const form = document.querySelector('#search-form');
  const locationInput = document.querySelector('#location');
  const suggestions = document.querySelector('#location-suggestions');
  const countySelect = document.querySelector('#county-select');
  const grid = document.querySelector('#resource-grid');
  const crossAreaSection = document.querySelector('#cross-area-results');
  const crossAreaGrid = document.querySelector('#cross-area-grid');
  const count = document.querySelector('#result-count');
  const note = document.querySelector('#results-note');
  const empty = document.querySelector('#empty-state');
  const includeOwned = document.querySelector('#include-owned');
  const {municipalities, unincorporated} = window.bayAreaPlaces;
  const searchText = value => String(value ?? '').trim().normalize('NFKC');
  const clean = value => searchText(value).toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const countyKey = value => clean(value).replace(/ county$/, '');
  const unincorporatedKey = county => 'unincorporated ' + county;
  const localityKey = value => {
    const q = clean(value);
    if (q === 'saint helena') return 'st helena';
    return q.startsWith('unincorporated ') ? countyKey(q) : q;
  };
  const areaNames = Object.keys(municipalities).sort((a,b) => a.localeCompare(b));
  const countyKeys = new Set(areaNames.map(countyKey));
  const localities = new Map();
  for (const county of areaNames) {
    municipalities[county].forEach(name => localities.set(clean(name), {name, county: countyKey(county)}));
  }
  for (const county of areaNames) {
    const key = countyKey(county);
    (unincorporated[county] || []).forEach(name => {
      // Never treat an unincorporated name shared with a city as that county's jurisdiction.
      const nameKey = clean(name);
      if (!localities.has(nameKey)) localities.set(nameKey, {name, county: key, unincorporated: true});
    });
    if (key !== 'san francisco') {
      localities.set(unincorporatedKey(key), {name: 'Unincorporated ' + county + ' County', county: key, unincorporated: true});
    }
  }
  const placeAliases = new Map([['sf', 'san francisco']]);
  // Region nicknames browse a county; they do not imply eligibility for a city.
  const browseAliases = new Map([
    ['peninsula', 'san mateo'], ['coastside', 'san mateo'], ['silicon valley', 'santa clara']
  ]);
  const chinesePlaceNames = {
    'San Jose': ['圣何塞', '圣荷西', '聖荷西', '聖何塞'],
    'Cupertino': ['库比蒂诺', '库珀蒂诺', '庫比蒂諾'],
    'Sunnyvale': ['桑尼维尔', '森尼韦尔', '桑尼維爾'],
    'Milpitas': ['米尔皮塔斯', '米尔比达', '密尔必达', '密爾必達'],
    'Santa Clara': ['圣克拉拉', '圣克拉拉县', '圣塔克拉拉', '聖克拉拉縣'],
    'Mountain View': ['山景城', '芒廷维尤'],
    'Fremont': ['弗里蒙特', '费利蒙', '菲利蒙', '佛利蒙', '費利蒙'],
    'Newark': ['纽瓦克', '紐瓦克'],
    'Union City': ['联合市', '联合城', '聯合市'],
    'Oakland': ['奥克兰', '屋仑', '奧克蘭', '屋崙'],
    'Berkeley': ['伯克利', '柏克莱', '柏克萊'],
    'Hayward': ['海沃德', '海华', '海華'],
    'San Leandro': ['圣利安卓', '圣莱安德罗', '聖利安德羅'],
    'Dublin': ['都柏林'],
    'Pleasanton': ['普莱森顿', '普萊森頓'],
    'Livermore': ['利弗莫尔', '利佛摩'],
    'Alameda': ['阿拉米达', '阿拉米达县', '阿拉米達縣'],
    'Contra Costa': ['康特拉科斯塔', '康特拉科斯塔县', '康特拉科斯塔縣']
  };
  const chineseKey = value => searchText(value).replace(/\s+/g, '');
  const chinesePlaces = new Map(Object.entries(chinesePlaceNames).flatMap(([english, names]) =>
    names.map(name => [name, {english, label: name + ' (' + english + ')', value: name}])));
  function resolveLocation(value) {
    const input = searchText(value).replace(/,\s*(CA|California)$/i, '');
    if (!input) return {kind: 'all'};
    if (/^\d{5}$/.test(input)) {
      return {kind: 'zip', zip: input, counties: (zipCountyLookup[input] || []).map(countyKey)};
    }
    const translated = chinesePlaces.get(chineseKey(input));
    const english = clean(translated?.english ?? input);
    const explicitCounty = english.endsWith(' county') || Boolean(translated && /[县縣]$/.test(chineseKey(input)));
    const key = localityKey(english);
    const canonical = placeAliases.get(key) || key;
    const locality = localities.get(canonical);
    if (locality?.unincorporated && key.startsWith('unincorporated ')) {
      return {kind: 'locality', key: canonical, ...locality};
    }
    const county = countyKey(english);
    if (countyKeys.has(county) && (explicitCounty || !locality)) return {kind: 'county', county};
    if (!explicitCounty && browseAliases.has(key)) return {kind: 'county', county: browseAliases.get(key)};
    if (explicitCounty || (!translated && /[\p{Script=Han}]/u.test(input)) || !key) return {kind: 'unknown'};
    return {kind: 'locality', key: canonical, ...locality};
  }
  function buildPlaceOptions() {
    const places = new Map();
    areaNames.forEach(county => places.set('county:' + countyKey(county), {
      label: county + ' ' + t('county'), value: county + ' County', kind: t('county')
    }));
    localities.forEach(locality => places.set('locality:' + localityKey(locality.name), {
      label: locality.name, value: locality.name, kind: t(locality.unincorporated ? 'community' : 'city')
    }));
    resources.flatMap(item => item.coverage.localities).forEach(city => {
      const query = resolveLocation(city);
      const key = 'locality:' + query.key;
      if (query.kind === 'locality' && !places.has(key)) places.set(key, {label: city, value: city, kind: t('city')});
    });
    Object.keys(zipCountyLookup).forEach(zip => places.set(zip, {
      label: zip + ' · ' + zipCountyLookup[zip].join(' / ') + ' ' + t('county'), value: zip, kind: t('zipCode')
    }));
    return [...places.values()];
  }
  let placeOptions = buildPlaceOptions();
  let activeSuggestion = -1;
  areaNames.forEach(area => {
    const option = document.createElement('option');
    option.value = area;
    option.textContent = `${area} County`;
    countySelect.append(option);
  });
  let mode = 'all';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  const serviceAreas = new Map(resources.map(item => [item, {
    counties: new Set(item.coverage.counties.map(countyKey)),
    localities: new Set(item.coverage.localities.map(localityKey)),
    excluded: new Set(item.coverage.excluded_localities.map(localityKey)),
    countywide: item.coverage.countywide === true,
    crossArea: item.coverage.cross_area
  }]));
  function locationMatch(area, query) {
    if (query.kind === 'all') return true;
    if (query.kind === 'zip') return query.counties.some(county => area.counties.has(county));
    if (query.kind === 'county') return area.counties.has(query.county);
    if (query.kind !== 'locality' || area.excluded.has(query.key)) return false;
    const unincorporated = query.unincorporated && unincorporatedKey(query.county);
    if (unincorporated && area.excluded.has(unincorporated)) return false;
    if (area.localities.has(query.key) || (unincorporated && area.localities.has(unincorporated))) return true;
    return area.countywide && area.counties.has(query.county);
  }
  function resultGroup(item, query, selected) {
    const area = serviceAreas.get(item);
    const local = (!selected || area.counties.has(selected)) && locationMatch(area, query);
    const known = query.kind === 'county' || (query.kind === 'locality' && query.county) ||
      (query.kind === 'zip' && query.counties.length > 0) || (query.kind === 'all' && selected);
    const fallback = mode !== 'help' && known && item.type === 'TNR' &&
      (item.services || []).includes('surgery') && !item.services.includes('vouchers');
    const excluded = query.kind === 'locality' && (area.excluded.has(query.key) ||
      (query.unincorporated && area.excluded.has(unincorporatedKey(query.county))));
    if (fallback && !excluded && (area.crossArea === 'confirm' || (!local && area.crossArea === 'confirmed'))) return 'crossArea';
    return local ? 'local' : null;
  }
  function matchesService(item) {
    if (!includeOwned.checked && item.type.startsWith('Owned-cat')) return false;
    if (mode === 'help' && !(item.services || []).some(service => ['tnr-help','trap-loans','vouchers'].includes(service))) return false;
    if (mode === 'clinic' && !(item.services || []).includes('surgery')) return false;
    return true;
  }
  const availabilityLink = availability => typeof availability?.url === 'string' &&
    /^https:\/\//i.test(availability.url) ? availability.url : null;
  function bookingRelease(availability) {
    if (!availabilityLink(availability)) return '';
    const {release_at: releaseAt, appointment_month: month, checked_on: checkedOn} = availability;
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})$/.test(releaseAt) ||
        !/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month) || !/^\d{4}-\d{2}-\d{2}$/.test(checkedOn)) return '';
    const release = Date.parse(releaseAt), checked = Date.parse(checkedOn);
    if (!Number.isFinite(release) || !Number.isFinite(checked) || Date.now() >= release ||
        checked > Date.now() || checked >= release) return '';
    const language = window.siteI18n?.language || 'en';
    const format = (date, options) => new Intl.DateTimeFormat(language, options).format(date);
    return `<p class="booking-release" data-booking-expiry="${release}">
      <strong>${esc(t('publishedRelease', {
        month: format(Date.parse(month + '-01'), {month: 'long', year: 'numeric', timeZone: 'UTC'}),
        release: format(release, {dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Los_Angeles'})
      }))}</strong>
      <span>${esc(t('releaseChecked', {date: format(checked, {dateStyle: 'medium', timeZone: 'UTC'})}))}</span>
    </p>`;
  }
  let releaseTimer;
  function expireBookingNotices() {
    window.clearTimeout?.(releaseTimer);
    const now = Date.now();
    let next = Infinity;
    document.querySelectorAll('[data-booking-expiry]').forEach(element => {
      const expiry = Number(element.dataset.bookingExpiry);
      if (expiry <= now) element.remove();
      else next = Math.min(next, expiry);
    });
    if (Number.isFinite(next)) releaseTimer = window.setTimeout(expireBookingNotices, Math.min(next - now, 86400000));
  }
  window.addEventListener?.('pageshow', expireBookingNotices);
  document.addEventListener('visibilitychange', expireBookingNotices);
  function card(item) {
    const isTnr = ['TNR','Voucher'].includes(item.type);
    const badge = isTnr ? t('communityCatBadge') : t('ownedCatBadge');
    const status = item.status ? `<span class="status-pill ${item.status === 'paused' ? 'paused' : ''}">${esc(item.status === 'paused' ? t('paused') : item.status === 'limited' ? t('limited') : item.status === 'unconfirmed' ? t('availabilityUnconfirmed') : item.status)}</span>` : '';
    const cityTags = (item.cities || []).slice(0, 3).map(x => `<span>${esc(x)}</span>`).join('');
    const countyTags = (item.counties || []).map(x => `<span>${esc(x)} ${esc(t('county'))}</span>`).join('');
    const availabilityUrl = availabilityLink(item.availability);
    const bookUrl = availabilityUrl || item.bookingUrl || item.website || item.sourceUrl;
    const detailUrl = window.siteI18n?.withLanguage?.(item.permalink) || item.permalink;
    const isClinic = (item.services || []).includes('surgery');
    const directions = isClinic ? item.directions : null;
    const addressLine = directions?.url && directions.address
      ? `<a class="directions-link" href="${esc(directions.url)}" target="_blank" rel="noopener noreferrer">${esc(directions.address)} <span aria-hidden="true">↗</span><span class="sr-only"> (${esc(t('mapsDirections'))})</span></a>`
      : esc(item.location || [...(item.cities || []), ...(item.counties || []).map(x => x + ' County')].join(' · '));
    const buttonText = ['paused', 'unconfirmed'].includes(item.status) ? t('checkStatus') : availabilityUrl ? t('checkAvailability') : isClinic ? t('bookingDetails') : t('requestHelp');
    const crossArea = serviceAreas.get(item).crossArea;
    const coverageNote = crossArea === 'confirmed' ? t('crossAreaConfirmed') :
      crossArea === 'confirm' ? t('crossAreaCheck') : '';
    const serviceTags = (item.services || []).map(service => `<span>${esc(t({'surgery':'surgeryClinics','tnr-help':'localSupport','trap-loans':'trapLoans','vouchers':'funding'}[service]))}</span>`).join('');
    return `<article class="resource-card ${item.featured ? 'featured-card' : ''}">
      <div class="card-top"><span class="kind-pill ${isTnr ? 'kind-tnr' : 'kind-owned'}"><i></i>${badge}</span>${status}</div>
      <h3><a class="card-title-link" href="${esc(detailUrl)}">${esc(item.name)}</a></h3><p class="card-location">${addressLine}</p>
      <div class="card-cost"><span class="cost-label">${esc(t('costLabel'))}</span><strong>${esc(item.cost)}</strong></div>
      <p class="card-detail">${esc(item.details)}</p>
      ${coverageNote ? `<p class="coverage-note ${crossArea === 'confirm' ? 'coverage-check' : ''}">${esc(coverageNote)}</p>` : ''}
      ${bookingRelease(item.availability)}
      <div class="service-tags">${serviceTags}</div>
      <details class="card-more"><summary>${esc(t(isClinic ? 'bookingEligibility' : 'helpEligibility'))}</summary><div class="card-info"><div><span class="info-icon">↗</span><p><b>${esc(t(isClinic ? 'howToBook' : 'requestHelp'))}</b>${esc(item.booking)}</p></div><div><span class="info-icon">◎</span><p><b>${esc(t('whoCanUse'))}</b>${esc(item.eligibility)}</p></div></div>
      </details><div class="card-tags">${countyTags}${cityTags}</div>
      <div class="card-actions"><a class="primary-link" href="${esc(bookUrl)}" target="_blank" rel="noopener">${esc(buttonText)} <span>↗</span></a><a class="source-link" href="${esc(item.sourceUrl || item.website)}" target="_blank" rel="noopener">${esc(t('source'))} <span>↗</span></a></div>
      <p class="verified">${esc(t('checked'))} ${esc(item.updated || 'recently')} · ${esc(t('verifyAvailability'))}</p>
    </article>`;
  }
  function render() {
    const query = resolveLocation(locationInput.value);
    const selected = countyKey(countySelect.value);
    const localScore = item => {
      const {counties, localities} = serviceAreas.get(item);
      if (query.kind === 'zip' && query.counties.some(county => counties.has(county))) return 2;
      if (query.kind === 'locality' && localities.has(query.key)) return 2;
      return selected && counties.has(selected) ? 1 : 0;
    };
    const local = [];
    const additional = [];
    for (const item of resources.filter(matchesService)) {
      const group = resultGroup(item, query, selected);
      if (group === 'local') local.push(item);
      if (group === 'crossArea') additional.push(item);
    }
    const order = (a,b) => Number(['paused', 'unconfirmed'].includes(a.status)) - Number(['paused', 'unconfirmed'].includes(b.status)) ||
      localScore(b) - localScore(a) || Number(Boolean(b.featured)) - Number(Boolean(a.featured)) || a.name.localeCompare(b.name);
    local.sort(order);
    additional.sort((a,b) => Number(serviceAreas.get(a).crossArea === 'confirm') -
      Number(serviceAreas.get(b).crossArea === 'confirm') || order(a,b));
    grid.innerHTML = local.map(card).join('');
    crossAreaGrid.innerHTML = additional.map(card).join('');
    expireBookingNotices();
    const total = local.length + additional.length;
    count.textContent = t(total === 1 ? 'programOne' : 'programMany', {count: total});
    empty.hidden = total > 0;
    grid.hidden = local.length === 0;
    crossAreaSection.hidden = additional.length === 0;
    const area = countySelect.value || locationInput.value;
    if (query.kind === 'zip' && query.counties.length) note.textContent = t('zipShowing', {
      counties: zipCountyLookup[query.zip].map(county => `${county} ${t('county')}`).join(' / '), zip: query.zip
    });
    else if (query.kind === 'zip') note.textContent = t('zipMissing', {zip: query.zip});
    else if (selected || query.kind === 'county') note.textContent = t('countyShowing', {area});
    else note.textContent = area ? t('showingFor', {area}) : t('browseAll');
  }
  function hideSuggestions() {
    suggestions.hidden = true;
    suggestions.innerHTML = '';
    locationInput.setAttribute('aria-expanded', 'false');
    locationInput.removeAttribute('aria-activedescendant');
    activeSuggestion = -1;
  }
  function showSuggestions() {
    const raw = chineseKey(locationInput.value);
    const hasHan = /[\p{Script=Han}]/u.test(raw);
    const query = hasHan ? raw : clean(searchText(locationInput.value));
    if (!query) return hideSuggestions();
    const candidates = hasHan ? [...chinesePlaces.values()].map(place => ({
      ...place, kind: resolveLocation(place.value).kind === 'county' ? t('county') : t('city')
    })) : placeOptions;
    const key = hasHan ? chineseKey : clean;
    const found = candidates.filter(place => key(place.value).includes(query) || key(place.label).includes(query))
      .sort((a, b) => Number(key(b.value).startsWith(query)) - Number(key(a.value).startsWith(query)) ||
        (hasHan ? Number(b.value === query) - Number(a.value === query) : 0) || a.label.localeCompare(b.label))
      .slice(0, 7);
    if (!found.length) return hideSuggestions();
    activeSuggestion = -1;
    locationInput.removeAttribute('aria-activedescendant');
    suggestions.innerHTML = found.map((place, index) => `<li id="location-option-${index}" role="option" aria-selected="false" data-value="${esc(place.value)}"><span>${esc(place.label)}</span><small>${esc(place.kind)}</small></li>`).join('');
    suggestions.hidden = false;
    locationInput.setAttribute('aria-expanded', 'true');
    suggestions.querySelectorAll('[role="option"]').forEach(option => option.addEventListener('mousedown', event => event.preventDefault()));
    suggestions.querySelectorAll('[role="option"]').forEach(option => option.addEventListener('click', () => {
      locationInput.value = option.dataset.value;
      hideSuggestions();
      render();
      document.querySelector('#finder').scrollIntoView({behavior:'smooth', block:'start'});
    }));
  }
  function setActiveSuggestion(index) {
    const options = [...suggestions.querySelectorAll('[role="option"]')];
    if (!options.length) return;
    activeSuggestion = (index + options.length) % options.length;
    options.forEach((option, i) => option.setAttribute('aria-selected', String(i === activeSuggestion)));
    locationInput.setAttribute('aria-activedescendant', options[activeSuggestion].id);
  }
  form.addEventListener('submit', event => { event.preventDefault(); hideSuggestions(); render(); document.querySelector('#finder').scrollIntoView({behavior:'smooth', block:'start'}); });
  locationInput.addEventListener('input', () => { countySelect.value = ''; render(); showSuggestions(); });
  locationInput.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown' && !suggestions.hidden) { event.preventDefault(); setActiveSuggestion(activeSuggestion + 1); }
    else if (event.key === 'ArrowUp' && !suggestions.hidden) { event.preventDefault(); setActiveSuggestion(activeSuggestion < 0 ? suggestions.children.length - 1 : activeSuggestion - 1); }
    else if (event.key === 'Enter' && !suggestions.hidden && activeSuggestion >= 0) { event.preventDefault(); suggestions.children[activeSuggestion].click(); }
    else if (event.key === 'Escape') hideSuggestions();
  });
  locationInput.addEventListener('blur', () => setTimeout(hideSuggestions, 120));
  countySelect.addEventListener('change', () => { locationInput.value = ''; hideSuggestions(); render(); });
  includeOwned.addEventListener('change', render);
  document.addEventListener('site-language-change', () => {
    placeOptions = buildPlaceOptions();
    hideSuggestions();
    if (countySelect.options.length > 1) [...countySelect.options].slice(1).forEach(option => { option.textContent = `${option.value} ${t('county')}`; });
    render();
  });
  function setMode(nextMode) {
    mode = ['all','help','clinic'].includes(nextMode) ? nextMode : 'all';
    document.querySelectorAll('.filter-chip').forEach(chip => {
      const selected = chip.dataset.filter === mode;
      chip.classList.toggle('active', selected);
      chip.setAttribute('aria-pressed', String(selected));
    });
    render();
  }
  document.querySelectorAll('.filter-chip').forEach(button => button.addEventListener('click', () => setMode(button.dataset.filter)));
  document.querySelectorAll('[data-journey]').forEach(link => link.addEventListener('click', () => setMode(link.dataset.journey)));
  document.querySelector('#clear-search').addEventListener('click', () => {
    locationInput.value = ''; countySelect.value = ''; includeOwned.checked = false; hideSuggestions(); setMode('all');
  });
  const params = new URLSearchParams(location.search);
  if (params.has('q')) locationInput.value = params.get('q');
  if (params.has('county') && areaNames.includes(params.get('county'))) countySelect.value = params.get('county');
  if (params.get('owned') === 'true') includeOwned.checked = true;
  setMode(params.get('service'));
})();
