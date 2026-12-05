(() => {
  const resources = window.directoryResources || [];
  const zipCountyLookup = window.zipCountyLookup || {};
  const t = (key, values) => window.siteI18n ? window.siteI18n.t(key, values) : key;
  const form = document.querySelector('#search-form');
  const locationInput = document.querySelector('#location');
  const suggestions = document.querySelector('#location-suggestions');
  const countySelect = document.querySelector('#county-select');
  const grid = document.querySelector('#resource-grid');
  const count = document.querySelector('#result-count');
  const note = document.querySelector('#results-note');
  const empty = document.querySelector('#empty-state');
  const includeOwned = document.querySelector('#include-owned');
  const aliases = {
    'san francisco': ['san francisco', 'sf'],
    'contra costa': ['contra costa', 'richmond', 'san pablo', 'el cerrito', 'pinole', 'walnut creek', 'concord', 'pleasant hill', 'martinez', 'danville', 'san ramon', 'antioch', 'pittsburg', 'brentwood', 'oakley'],
    'san mateo': ['san mateo', 'peninsula', 'daly city', 'south san francisco', 'san bruno', 'burlingame', 'foster city', 'redwood city', 'east palo alto', 'half moon bay', 'coastside'],
    'santa clara': ['santa clara', 'silicon valley', 'san jose', 'san josé', 'cupertino', 'milpitas', 'saratoga', 'campbell', 'los gatos', 'monte sereno', 'mountain view', 'sunnyvale', 'palo alto', 'los altos', 'los altos hills', 'morgan hill', 'gilroy', 'san martin', 'stanford', 'unincorporated santa clara'],
    'alameda': ['alameda', 'oakland', 'berkeley', 'hayward', 'fremont', 'newark', 'union city', 'san leandro', 'livermore', 'dublin', 'pleasanton', 'tri-city', 'tri cities'],
    'marin': ['marin', 'san rafael', 'novato', 'mill valley', 'sausalito', 'san anselmo', 'larkspur', 'corte madera'],
    'napa': ['napa', 'american canyon', 'st helena', 'calistoga'],
    'solano': ['solano', 'vallejo', 'benicia', 'fairfield', 'vacaville', 'suisun city', 'dixon'],
    'sonoma': ['sonoma', 'santa rosa', 'rohnert park', 'windsor', 'petaluma', 'healdsburg', 'sonoma valley']
  };
  const clean = value => (value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ county/g, '').replace(/[^a-z0-9 ]/g, ' ').trim();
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
  const searchText = value => String(value ?? '').trim().normalize('NFKC');
  const chineseKey = value => searchText(value).replace(/\s+/g, '');
  const chinesePlaces = new Map(Object.entries(chinesePlaceNames).flatMap(([english, names]) =>
    names.map(name => [name, {english, label: name + ' (' + english + ')', value: name}])));
  const normalizedLocation = value => clean(chinesePlaces.get(chineseKey(value))?.english ?? searchText(value));
  const areaNames = [...new Set(resources.flatMap(item => item.counties || (item.county ? [item.county] : [])))].sort((a,b) => a.localeCompare(b));
  const cityCountyCollisions = new Set(['alameda', 'napa', 'san mateo', 'santa clara', 'sonoma']);
  const explicitCounty = value => /\bcounty$/i.test(searchText(value)) || /[县縣]$/.test(chineseKey(value));
  function buildPlaceOptions() {
    const places = new Map();
    areaNames.forEach(county => places.set('county:' + clean(county), {
      label: county + ' ' + t('county'), value: county + ' County', kind: t('county')
    }));
    resources.flatMap(item => item.cities || []).forEach(city => {
      if (!places.has('city:' + clean(city))) places.set('city:' + clean(city), {label: city, value: city, kind: t('city')});
    });
    Object.entries(aliases).forEach(([county, names]) => names.forEach(name => {
      const key = 'city:' + clean(name);
      if (name === county || places.has(key)) return;
      const display = name.replace(/\b\w/g, letter => letter.toUpperCase());
      places.set(key, {label: display, value: name, kind: t('city')});
    }));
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

  function isCountySearch(query) {
    const q = normalizedLocation(query);
    return Object.hasOwn(aliases, q) && (explicitCounty(query) || !cityCountyCollisions.has(q));
  }
  function locationMatch(item, query, countyOnly = false) {
    if (!query) return true;
    const q = normalizedLocation(query);
    if (!q) return false;
    const countyValues = [item.county, ...(item.counties || [])].filter(Boolean).map(clean);
    const cityValues = (item.cities || []).map(clean);
    const zip = searchText(query);
    if (/^\d{5}$/.test(zip)) {
      const zipCounties = zipCountyLookup[zip];
      return Boolean(zipCounties && zipCounties.some(county => countyValues.includes(clean(county))));
    }
    if (countyOnly || isCountySearch(query)) {
      return countyValues.includes(q);
    }
    if (cityValues.includes(q)) return true;
    if (cityCountyCollisions.has(q)) return Boolean(item.countywide && countyValues.includes(q));
    for (const [county, words] of Object.entries(aliases)) {
      if (q === county || words.includes(q)) {
        return cityValues.includes(q) || (item.countywide && (countyValues.includes(county) || countyValues.some(v => v.includes(county))));
      }
    }
    return [...countyValues, ...cityValues].some(value => value.includes(q) || q.includes(value));
  }
  function matches(item) {
    const query = locationInput.value;
    const selected = countySelect.value;
    if (selected && !locationMatch(item, selected, true)) return false;
    if (!locationMatch(item, query)) return false;
    if (!includeOwned.checked && item.type.startsWith('Owned-cat')) return false;
    if (mode === 'help' && !(item.services || []).some(service => ['tnr-help','trap-loans','vouchers'].includes(service))) return false;
    if (mode === 'clinic' && !(item.services || []).includes('surgery')) return false;
    return true;
  }
  function card(item) {
    const isTnr = ['TNR','Voucher'].includes(item.type);
    const badge = isTnr ? t('communityCatBadge') : t('ownedCatBadge');
    const status = item.status ? `<span class="status-pill ${item.status === 'paused' ? 'paused' : ''}">${esc(item.status === 'paused' ? t('paused') : item.status === 'limited' ? t('limited') : item.status)}</span>` : '';
    const cityTags = (item.cities || []).slice(0, 3).map(x => `<span>${esc(x)}</span>`).join('');
    const countyTags = (item.counties || []).map(x => `<span>${esc(x)} ${esc(t('county'))}</span>`).join('');
    const bookUrl = item.bookingUrl || item.website || item.sourceUrl;
    const isClinic = (item.services || []).includes('surgery');
    const buttonText = item.status === 'paused' ? t('checkStatus') : isClinic ? t('bookingDetails') : t('requestHelp');
    const serviceTags = (item.services || []).map(service => `<span>${esc(t({'surgery':'surgeryClinics','tnr-help':'localSupport','trap-loans':'trapLoans','vouchers':'funding'}[service]))}</span>`).join('');
    return `<article class="resource-card ${item.featured ? 'featured-card' : ''}">
      <div class="card-top"><span class="kind-pill ${isTnr ? 'kind-tnr' : 'kind-owned'}"><i></i>${badge}</span>${status}</div>
      <h3><a class="card-title-link" href="${esc(item.permalink)}">${esc(item.name)}</a></h3><p class="card-location">${esc(item.location || [...(item.cities || []), ...(item.counties || []).map(x => x + ' County')].join(' · '))}</p>
      <div class="card-cost"><span class="cost-label">${esc(t('costLabel'))}</span><strong>${esc(item.cost)}</strong></div>
      <p class="card-detail">${esc(item.details)}</p>
      <div class="service-tags">${serviceTags}</div>
      <details class="card-more"><summary>${esc(t(isClinic ? 'bookingEligibility' : 'helpEligibility'))}</summary><div class="card-info"><div><span class="info-icon">↗</span><p><b>${esc(t(isClinic ? 'howToBook' : 'requestHelp'))}</b>${esc(item.booking)}</p></div><div><span class="info-icon">◎</span><p><b>${esc(t('whoCanUse'))}</b>${esc(item.eligibility)}</p></div></div>
      </details><div class="card-tags">${countyTags}${cityTags}</div>
      <div class="card-actions"><a class="primary-link" href="${esc(bookUrl)}" target="_blank" rel="noopener">${esc(buttonText)} <span>↗</span></a><a class="source-link" href="${esc(item.sourceUrl || item.website)}" target="_blank" rel="noopener">${esc(t('source'))} <span>↗</span></a></div>
      <p class="verified">${esc(t('checked'))} ${esc(item.updated || 'recently')} · ${esc(t('verifyAvailability'))}</p>
    </article>`;
  }
  function render() {
    const localScore = item => {
      const q = normalizedLocation(locationInput.value);
      const selected = clean(countySelect.value);
      const cities = (item.cities || []).map(clean);
      const counties = (item.counties || []).map(clean);
      const zip = searchText(locationInput.value);
      if (/^\d{5}$/.test(zip) && (zipCountyLookup[zip] || []).some(county => counties.includes(clean(county)))) return 2;
      if (q && cities.includes(q)) return 2;
      if (selected && counties.includes(selected)) return 1;
      return 0;
    };
    const results = resources.filter(matches).sort((a,b) => Number(a.status === 'paused') - Number(b.status === 'paused') || localScore(b) - localScore(a) || Number(Boolean(b.featured)) - Number(Boolean(a.featured)) || a.name.localeCompare(b.name));
    grid.innerHTML = results.map(card).join('');
    count.textContent = t(results.length === 1 ? 'programOne' : 'programMany', {count: results.length});
    empty.hidden = results.length > 0;
    grid.hidden = results.length === 0;
    const zip = searchText(locationInput.value);
    const zipCounties = /^\d{5}$/.test(zip) ? zipCountyLookup[zip] : null;
    const selected = countySelect.value || locationInput.value;
    if (zipCounties) note.textContent = t('zipShowing', {counties: zipCounties.map(county => `${county} ${t('county')}`).join(' / '), zip});
    else if (/^\d{5}$/.test(zip)) note.textContent = t('zipMissing', {zip});
    else if (countySelect.value || isCountySearch(locationInput.value)) note.textContent = t('countyShowing', {area: selected});
    else note.textContent = selected ? t('showingFor', {area: selected}) : t('browseAll');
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
      ...place, kind: explicitCounty(place.value) || (Object.hasOwn(aliases, clean(place.english)) && !cityCountyCollisions.has(clean(place.english))) ? t('county') : t('city')
    })) : placeOptions;
    const key = hasHan ? chineseKey : value => searchText(value).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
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
