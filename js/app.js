// Экраны и нажатия. Решения «с кем», «о чём» и «сколько остаётся» принимает logic.js.
import {
  FIELDS, FACTS, GOAL, emptyState, nextTalk, pickQuestions, missingFacts, isComplete, localTalks,
  countComplete, cardErrors, cleanCard, measurement, restoreState, leftAfterHome, comparisonGaps,
  encodeCard, decodeCard, addShared,
} from './logic.js';
import { texts } from './texts.js';
import { icon, hillScene, hillEdge } from './pictures.js';

const KEY = 'three-talks';
const DEMO_KEY = 'three-talks-demo';
const LANG_KEY = 'three-talks-lang';
const PATH_LINK = 'path='; // ссылка с чужим путём: сайт/#path=...

const screen = document.getElementById('screen');
const toast = document.getElementById('toast');

// --- Память телефона. Если она закрыта, продукт работает до перезагрузки. ---
function read(store, key) { try { return store.getItem(key); } catch { return null; } }
function write(store, key, value) { try { store.setItem(key, value); } catch { /* память недоступна */ } }
function remove(store, key) { try { store.removeItem(key); } catch { /* память недоступна */ } }

let lang = read(localStorage, LANG_KEY) || (navigator.language?.startsWith('kk') ? 'kk' : 'ru');
if (!texts[lang]) lang = 'ru';
let demo = read(sessionStorage, DEMO_KEY) !== null;
let state = restoreState(demo ? read(sessionStorage, DEMO_KEY) : read(localStorage, KEY));

// То, что не нужно хранить после закрытия страницы.
let agreed = false;       // отметка о безопасности для текущего разговора
let afterFailed = false;  // прошлый разговор не получился
let draft = null;         // незаконченная запись, чтобы не пропала при смене языка
let editing = null;       // номер карточки, которую дополняем
let errors = [];
let scene = 0;            // номер ситуации в репетиции
let picked = null;        // выбранный ответ в репетиции
let talkFrom = 'talk';    // с какого экрана открыли репетицию: talk или away
let pair = null;          // номера двух карточек для сравнения

const t = () => texts[lang];
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => values[key]);
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function save() {
  if (demo) write(sessionStorage, DEMO_KEY, JSON.stringify(state));
  else write(localStorage, KEY, JSON.stringify(state));
}

function go(name) {
  if (location.hash === `#${name}`) openScreen();
  else location.hash = name; // кнопка «Назад» на телефоне тоже работает
}

function say(text) {
  toast.textContent = text;
  clearTimeout(say.timer);
  say.timer = setTimeout(() => { toast.textContent = ''; }, 2500);
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    document.body.append(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }
  say(t().talk.copied);
}

async function share(text) {
  if (!navigator.share) {
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
    return;
  }
  try { await navigator.share({ text }); } catch { /* человек закрыл окно отправки */ }
}

// --- Части экранов ---
// Каждый экран: небо с заголовком, край холма и белая страница под ним.
function page({ back, step, head, scenery }, body) {
  return `<div class="sky"><div class="inner">
      ${back ? `<a class="back" href="#${back}">← ${t().back}</a>` : ''}
      ${step ? `<p class="step">${step}</p>` : ''}
      <h1>${head}</h1>
    </div>${scenery ?? hillEdge()}</div>
    <div class="ground inner">${body}</div>`;
}

function progressScene() {
  const done = countComplete(state.cards);
  return hillScene(done, localTalks(state.cards).length - done);
}

function tiles(name, selected) {
  return `<div class="tiles">${FIELDS.map((field) => `
    <label class="tile"><input type="checkbox" name="${name}" value="${field}" ${selected.includes(field) ? 'checked' : ''}>
    <span>${icon(field)}${t().fields[field]}</span></label>`).join('')}</div>`;
}

function numbers(name, value) {
  return `<div class="numbers">${[0, 1, 2, 3].map((n) => `
    <label class="tile"><input type="radio" name="${name}" value="${n}" ${value === n ? 'checked' : ''}>
    <span>${n === 3 ? t().three : n}</span></label>`).join('')}</div>`;
}

const tag = (card) => `<span class="tag ${card.place}">${t().place[card.place]}</span>`;

function leftText(card) {
  const left = leftAfterHome(card);
  if (!left) return '';
  const s = t().left;
  if (left.max === 0) return s.none;
  if (left.min === 0 && left.max === null) return s.unclear;
  if (left.max === null) return fill(s.from, left);
  if (left.min === 0) return fill(s.to, left);
  return fill(s.range, left);
}

function factValue(card, fact) {
  if (['entry', 'pay', 'home'].includes(fact)) return t()[fact][card[fact]] ?? '';
  return card[fact];
}

const cardTop = (card) => `<p class="card-top">${icon(card.field)}<span>${t().fields[card.field]}</span>${tag(card)}</p>
  <h2>${esc(card.job)}</h2>`;

function cardFacts(card) {
  const left = leftText(card);
  return `<dl>${FACTS.filter((fact) => !missingFacts(card).includes(fact))
    .map((fact) => `<dt>${t().facts[fact]}</dt><dd>${esc(factValue(card, fact))}</dd>`).join('')}
    ${left ? `<dt>${t().left.label}</dt><dd><b>${left}</b></dd>` : ''}</dl>`;
}

const factNames = (facts) => facts.map((fact) => t().facts[fact].toLowerCase()).join('; ');

function cardHtml(card, i) {
  const s = t().map;
  const missing = missingFacts(card);
  return `<article class="card ${isComplete(card) ? 'full' : 'part'}">
    ${cardTop(card)}${cardFacts(card)}
    ${missing.length && !card.shared ? `<p class="gap"><b>${s.missing}:</b> ${factNames(missing)}</p>` : ''}
    <div class="card-actions">
      ${card.shared ? '' : `<button type="button" class="link" data-do="edit" data-card="${i}">${s.edit}</button>
      <button type="button" class="link" data-do="share-card" data-card="${i}">${s.share}</button>`}
      <button type="button" class="link danger" data-do="drop" data-card="${i}">${s.drop}</button>
    </div>
  </article>`;
}

// Экран разговора: общий для Актобе (local) и другого города (away).
function talkScreen(place) {
  const s = t().talk;
  const away = place === 'away';
  const talk = away ? { field: null, viaSchool: false, bridge: null, reasons: [] } : nextTalk(state);
  const names = t().fields;
  const why = away ? [s.awayWhy] : talk.reasons.map((reason) => s[reason]);
  if (talk.bridge && !talk.viaSchool) why.push(fill(s.bridge, { field: names[talk.bridge] }));
  const questions = away ? FACTS : pickQuestions(state, talk).filter((q) => !(talk.viaSchool && q === 'bridge'));
  const invite = away ? t().inviteAway : talk.viaSchool ? t().inviteSchool : t().invite;
  const head = away ? s.awayHead : talk.viaSchool ? s.schoolHead : fill(s.head, { field: names[talk.field] });
  const values = { where: t().where[place], field: names[talk.bridge] };
  return page({ back: away ? 'compare' : 'map', step: s.label, head }, `
    ${afterFailed && !away ? `<p class="note">${s.failedNote}</p>` : ''}
    <h2>${s.why}</h2>
    <p>${why.join(' ')}</p>
    <section class="safe">
      <h2>${s.safeHead}</h2>
      <ul><li>${s.safe1}</li><li>${s.safe2}</li><li>${s.safe3}</li></ul>
      <label class="agree"><input type="checkbox" id="agree" ${agreed ? 'checked' : ''}><span>${s.agree}</span></label>
    </section>
    ${agreed ? `
      <section class="calm"><h2>${s.calm}</h2><p>${s.calmText}</p>
        <button type="button" class="button second" data-do="rehearse" data-place="${place}">${s.calmGo}</button></section>
      <h2>${s.invite}</h2>
      <p class="say mine" id="invite">${invite}</p>
      <div class="row">
        <button type="button" class="button second" data-do="copy-invite">${s.copy}</button>
        <button type="button" class="button second" data-do="share-invite">${s.share}</button>
      </div>
      <h2>${s.questions}</h2>
      <ol class="questions">${questions.map((q) => `<li>${fill(t().questions[q], values)}</li>`).join('')}</ol>
      <p class="small">${s.questionsHint}</p>
      <button type="button" class="button" data-do="record" data-place="${place}">${s.done}</button>
      ${talk.viaSchool || away ? '' : `<button type="button" class="link" data-do="failed">${s.failed}</button>`}`
    : `<p class="small">${s.locked}</p>`}`);
}

// --- Экраны ---
const screens = {
  start() {
    const s = t().start;
    const started = state.before !== null;
    return page({ step: t().city, head: s.head, scenery: progressScene() }, `
      <p class="lead">${s.lead}</p>
      <a class="button" href="#${started ? 'map' : 'known'}">${started ? s.resume : s.go}</a>
      ${demo ? '' : `<button type="button" class="button second" data-do="demo">${s.demo}</button>`}
      <p>${s.free}</p>
      <p class="small">${s.privacy}</p>`);
  },

  known() {
    const s = t().known;
    return page({ back: state.before === null ? 'start' : 'map', step: fill(t().step, { n: 1 }), head: s.head }, `
      <p>${s.hint}</p>
      ${tiles('known', state.known)}
      <p class="small">${s.none}</p>
      <div class="dock"><a class="button" href="#interests">${t().next}</a></div>`);
  },

  interests() {
    const s = t().interests;
    return page({ back: 'known', step: fill(t().step, { n: 2 }), head: s.head }, `
      <p>${s.hint}</p>
      ${tiles('interests', state.interests)}
      <div class="dock"><a class="button" href="#${state.before === null ? 'before' : 'talk'}">${t().next}</a></div>`);
  },

  before() {
    const s = t().before;
    return page({ back: 'interests', step: fill(t().step, { n: 3 }), head: s.head }, `
      <p>${s.hint}</p>
      ${numbers('before', state.before)}
      <button type="button" class="button" data-do="before" ${state.before === null ? 'disabled' : ''}>${t().next}</button>`);
  },

  talk: () => talkScreen('local'),
  away: () => talkScreen('away'),

  rehearse() {
    const s = t().rehearse;
    const now = s.scenes[scene];
    const option = now.options[picked];
    const last = scene === s.scenes.length - 1;
    const next = last ? ['rehearse-end', s.finish] : ['rehearse-next', s.next];
    const [action, label] = option?.good ? next : ['rehearse-again', s.again];
    return page({ back: talkFrom, step: fill(s.step, { n: scene + 1, all: s.scenes.length }), head: s.head }, `
      <p>${s.lead}</p>
      <p class="say theirs">${now.say}</p>
      ${option ? `<p class="say mine">${option.text}</p>
        <p class="note ${option.good ? 'good' : 'bad'}" id="note" tabindex="-1">${option.note}</p>
        <button type="button" class="button" data-do="${action}">${label}</button>`
    : `<div class="options">${now.options.map((o, i) => `<button type="button" class="option" data-do="rehearse-pick" data-option="${i}">${o.text}</button>`).join('')}</div>`}`);
  },

  record() {
    const s = t().record;
    const f = t().facts;
    const d = draft;
    const select = (key, options, empty) => `<select id="${key}" name="${key}">
      ${empty ? `<option value="">${empty}</option>` : ''}
      ${Object.entries(options).map(([value, text]) => `<option value="${value}" ${d[key] === value ? 'selected' : ''}>${text}</option>`).join('')}
    </select>`;
    const input = (key, max) => `<input id="${key}" name="${key}" maxlength="${max}" autocomplete="off" value="${esc(d[key])}">`;
    const back = editing !== null ? 'map' : d.place === 'away' ? 'away' : 'talk';
    return page({ back, head: editing === null ? s.head : s.edit }, `
      <p>${s.hint}</p>
      <form id="card" novalidate>
        ${errors.length ? `<div class="error" role="alert" tabindex="-1">${errors.includes('job') ? `<p>${s.errJob}</p>` : ''}${errors.includes('contact') ? `<p>${s.errContact}</p>` : ''}</div>` : ''}
        <label for="job">${s.job}</label>${input('job', 60)}
        <label for="place">${s.place}</label>${select('place', t().place)}
        <label for="field">${s.field}</label>${select('field', t().fields)}
        <label for="day">${f.day}</label>${input('day', 140)}
        <label for="entry">${f.entry}</label>${select('entry', t().entry, s.choose)}
        <label for="pay">${f.pay}</label>${select('pay', t().pay, s.choose)}
        <label for="home">${f.home}</label>${select('home', t().home, s.choose)}
        <label for="growth">${f.growth}</label>${input('growth', 140)}
        <label for="minus">${f.minus}</label>${input('minus', 140)}
        <button class="button">${s.save}</button>
      </form>`);
  },

  after() {
    const s = t().after;
    return page({ head: s.head }, `
      <p>${s.hint}</p>
      ${numbers('after', state.after)}
      <button type="button" class="button" data-do="after" ${state.after === null ? 'disabled' : ''}>${t().next}</button>`);
  },

  map() {
    const s = t().map;
    const done = countComplete(state.cards);
    const list = (shared) => state.cards.map((card, i) => (Boolean(card.shared) === shared ? cardHtml(card, i) : '')).join('');
    const own = list(false);
    const others = list(true);
    return page({ step: fill(s.progress, { n: Math.min(done, GOAL) }), head: s.head, scenery: progressScene() }, `
      <p class="small">${s.rule}</p>
      ${done >= GOAL ? `<section class="finish"><h2>${s.finishHead}</h2><p>${s.finish}</p></section>` : ''}
      <button type="button" class="button ${done >= GOAL ? 'second' : ''}" data-do="next-talk">${s.next}</button>
      ${state.cards.length ? `<a class="button ${done >= GOAL ? '' : 'second'}" href="#compare">${s.compare}</a>` : ''}
      ${own ? `${own}<p class="small">${s.one}</p>` : `<p>${s.empty}</p>`}
      ${others ? `<h2 class="section">${s.others}</h2><p class="small">${s.othersHint}</p>${others}` : ''}
      ${state.after !== null && !demo ? `<section class="measure"><h2>${s.measureHead}</h2><p class="small">${s.measure}</p>
        <p class="numbers-line">${fill(t().measureLine, measurement(state))}</p>
        <button type="button" class="button second" data-do="measure">${s.measureCopy}</button></section>` : ''}
      <div class="settings"><a class="link" href="#known">${s.settings}</a>
      ${demo ? '' : `<button type="button" class="link danger" data-do="erase">${s.erase}</button>`}</div>`);
  },

  compare() {
    const s = t().compare;
    const { cards } = state;
    if (cards.length < 2) {
      return page({ back: 'map', head: s.head }, `<p class="lead">${s.alone}</p>
        <button type="button" class="button" data-do="away">${s.away}</button>`);
    }
    if (!pair) {
      // Сначала предлагаем сравнить Актобе с другим городом.
      const first = Math.max(0, cards.findIndex((card) => card.place === 'local'));
      const other = cards.findIndex((card, i) => i !== first && card.place === 'away');
      pair = [first, other >= 0 ? other : cards.findIndex((_, i) => i !== first)];
    }
    const [a, b] = pair.map((i) => cards[i]);
    const choose = (n, label) => `<label for="pair${n}">${label}</label><select id="pair${n}" data-pair="${n}">
      ${cards.map((card, i) => `<option value="${i}" ${pair[n] === i ? 'selected' : ''}>${esc(card.job)} · ${t().place[card.place]}</option>`).join('')}</select>`;
    const cell = (text) => (text ? `<td>${esc(text)}</td>` : `<td class="unknown">${s.unknown}</td>`);
    const row = (label, x, y, kind = '') => `<tr class="label"><th colspan="2">${label}</th></tr><tr class="${kind}">${cell(x)}${cell(y)}</tr>`;
    const gaps = comparisonGaps(a, b);
    return page({ back: 'map', head: s.head }, `
      <p>${s.lead}</p>
      ${choose(0, s.first)}${choose(1, s.second)}
      <table>
        <thead><tr>${[a, b].map((card) => `<th scope="col" class="${card.place}">${tag(card)}<span class="job">${esc(card.job)}</span></th>`).join('')}</tr></thead>
        <tbody>
          ${row(t().left.label, leftText(a), leftText(b), 'big')}
          ${['pay', 'home', 'entry', 'growth', 'minus'].map((fact) => row(t().facts[fact], factValue(a, fact), factValue(b, fact))).join('')}
        </tbody>
      </table>
      <p class="small">${t().left.hint}</p>
      <p class="note">${gaps.length ? `<b>${s.gaps}:</b> ${factNames(gaps)}` : s.noGaps}</p>
      <button type="button" class="button second" data-do="away">${s.away}</button>`);
  },

  // Открывается по ссылке от другого человека.
  shared() {
    const s = t().shared;
    const card = cardFromLink();
    if (!card) return page({ head: s.bad }, `<p class="lead">${s.badText}</p><a class="button" href="#start">${t().title}</a>`);
    return page({ step: s.tag, head: s.head }, `<p class="note">${s.lead}</p>
      <article class="card full">${cardTop(card)}${cardFacts(card)}</article>
      <button type="button" class="button" data-do="keep-shared">${s.save}</button>
      <a class="button second" href="#start">${s.no}</a>`);
  },
};

const cardFromLink = () => decodeCard(location.hash.slice(1 + PATH_LINK.length));

function screenName() {
  let name = location.hash.slice(1) || 'start';
  if (name.startsWith(PATH_LINK)) return 'shared';
  if (name === 'shared' || !Object.hasOwn(screens, name)) name = 'start';
  // Нельзя перескочить начало: без исходного замера не будет метрики.
  if (state.before === null && !['start', 'known', 'interests', 'before'].includes(name)) name = 'start';
  if (name === 'record' && !draft) name = 'map';
  if (name === 'after' && localTalks(state.cards).length === 0) name = 'map';
  return name;
}

function render() {
  document.documentElement.lang = lang;
  document.title = `${t().title} · ${t().city}`;
  document.querySelector('.brand span').textContent = t().title;
  for (const button of document.querySelectorAll('[data-lang]')) {
    button.setAttribute('aria-pressed', String(button.dataset.lang === lang));
  }
  const banner = document.getElementById('demo-banner');
  banner.hidden = !demo;
  banner.innerHTML = demo ? `<span>${t().demo.banner}</span> <button type="button" class="link" data-do="demo-exit">${t().demo.exit}</button>` : '';
  screen.innerHTML = screens[screenName()]();
}

function openScreen() {
  render();
  window.scrollTo(0, 0);
  const head = screen.querySelector('h1');
  head.tabIndex = -1;
  head.focus({ preventScroll: true }); // чтобы программа чтения с экрана озвучила новый экран
}

function reset(newState) {
  state = newState;
  agreed = false;
  afterFailed = false;
  draft = null;
  editing = null;
  pair = null;
}

// --- Нажатия: имя действия записано в кнопке, data-do="..." ---
const actions = {
  before: () => { save(); go('talk'); },
  after: () => { save(); go('map'); },
  'next-talk': () => { agreed = false; afterFailed = false; go('talk'); },
  away: () => { agreed = false; go('away'); },
  'copy-invite': () => copy(document.getElementById('invite').textContent),
  'share-invite': () => share(document.getElementById('invite').textContent),
  record: (button) => {
    const { place } = button.dataset;
    const field = (place === 'local' && nextTalk(state).field) || state.interests[0] || FIELDS[0];
    editing = null;
    errors = [];
    draft = { field, place };
    go('record');
  },
  failed: () => {
    state.skipped.push(nextTalk(state).field);
    save();
    agreed = false;
    afterFailed = true;
    openScreen();
  },
  rehearse: (button) => {
    scene = 0;
    picked = null;
    talkFrom = button.dataset.place === 'away' ? 'away' : 'talk';
    go('rehearse');
  },
  'rehearse-pick': (button) => {
    picked = Number(button.dataset.option);
    render();
    document.getElementById('note').focus();
  },
  'rehearse-again': () => { picked = null; openScreen(); },
  'rehearse-next': () => { scene += 1; picked = null; openScreen(); },
  'rehearse-end': () => go(talkFrom),
  edit: (button) => {
    editing = Number(button.dataset.card);
    errors = [];
    draft = { ...state.cards[editing] };
    go('record');
  },
  'share-card': (button) => {
    if (!window.confirm(t().shared.ask)) return;
    const card = state.cards[Number(button.dataset.card)];
    const link = `${location.origin}${location.pathname}#${PATH_LINK}${encodeCard(card)}`;
    share(`${fill(t().shared.message, { job: card.job })} ${link}`);
  },
  'keep-shared': () => {
    state.cards = addShared(state.cards, cardFromLink());
    save();
    say(t().shared.saved);
    go(state.before === null ? 'start' : 'map');
  },
  drop: (button) => {
    if (!window.confirm(t().map.dropAsk)) return;
    state.cards.splice(Number(button.dataset.card), 1);
    pair = null;
    save();
    openScreen();
  },
  measure: () => copy(fill(t().measureLine, measurement(state))),
  erase: () => {
    if (!window.confirm(t().map.eraseAsk)) return;
    remove(localStorage, KEY);
    reset(emptyState());
    go('start');
  },
  demo: () => {
    const d = t().demoCards;
    demo = true;
    reset({
      ...emptyState(),
      known: ['trade', 'health', 'transport'], interests: ['health', 'it'], before: 0, after: 1,
      cards: [
        { job: d.job1, field: 'health', place: 'local', day: d.day1, entry: 'college', pay: 'p2', home: 'h1', growth: d.growth1, minus: d.minus1 },
        { job: d.job2, field: 'trade', place: 'local', day: d.day2, entry: 'none', pay: '', home: '', growth: '', minus: d.minus2 },
        { job: d.job3, field: 'health', place: 'away', day: d.day3, entry: 'college', pay: 'p3', home: 'h2', growth: d.growth3, minus: d.minus3 },
      ],
    });
    save();
    go('map');
  },
  'demo-exit': () => {
    remove(sessionStorage, DEMO_KEY);
    demo = false;
    reset(restoreState(read(localStorage, KEY)));
    go('start');
  },
};

document.addEventListener('click', (event) => {
  const langButton = event.target.closest('[data-lang]');
  if (langButton) {
    lang = langButton.dataset.lang;
    write(localStorage, LANG_KEY, lang);
    render();
    return;
  }
  const button = event.target.closest('[data-do]');
  if (button) actions[button.dataset.do](button);
});

screen.addEventListener('change', (event) => {
  const { name, id, checked, value, dataset } = event.target;
  if (name === 'known' || name === 'interests') {
    state[name] = FIELDS.filter((f) => (f === value ? checked : state[name].includes(f)));
    if (name === 'known') state.skipped = state.skipped.filter((f) => state.known.includes(f));
    save();
  }
  if (name === 'before' || name === 'after') {
    state[name] = Number(value);
    screen.querySelector('button.button').disabled = false;
  }
  if (id === 'agree') {
    agreed = checked;
    render();
    document.getElementById('agree').focus({ preventScroll: true });
  }
  if (dataset.pair) {
    pair[Number(dataset.pair)] = Number(value);
    render();
    document.getElementById(id).focus({ preventScroll: true });
  }
});

screen.addEventListener('input', (event) => {
  if (draft && event.target.closest('#card')) draft[event.target.name] = event.target.value;
});

screen.addEventListener('submit', (event) => {
  event.preventDefault();
  errors = cardErrors(draft);
  if (errors.length) {
    render();
    screen.querySelector('.error').focus();
    return;
  }
  const card = cleanCard(draft);
  const isNew = editing === null;
  if (isNew) state.cards.push(card);
  else state.cards[editing] = card;
  const askAgain = isNew && card.place === 'local'; // метрика только про Актобе
  if (askAgain) state.after = null;
  reset(state);
  save();
  go(askAgain ? 'after' : isNew ? 'compare' : 'map');
});

window.addEventListener('hashchange', openScreen);
render();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { /* без офлайна тоже работает */ });
