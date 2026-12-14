// Экраны и нажатия. Решения «с кем» и «о чём» принимает logic.js.
import {
  FIELDS, FACTS, GOAL, emptyState, nextTalk, pickQuestions, missingFacts,
  isComplete, countComplete, cardErrors, measurement, restoreState,
} from './logic.js';
import { texts } from './texts.js';

const KEY = 'three-talks';
const DEMO_KEY = 'three-talks-demo';
const LANG_KEY = 'three-talks-lang';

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

let agreed = false;     // отметка о безопасности для текущего разговора
let afterFailed = false;
let draft = null;       // незаконченная запись, чтобы не пропала при смене языка
let editing = null;     // номер карточки, которую дополняем
let errors = [];

const t = () => texts[lang];
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => values[key]);
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function save() {
  if (demo) write(sessionStorage, DEMO_KEY, JSON.stringify(state));
  else write(localStorage, KEY, JSON.stringify(state));
}

function go(name) {
  if (location.hash === `#${name}`) render();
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

// --- Части экранов ---
function chips(name, selected) {
  return `<div class="chips">${FIELDS.map((field) => `
    <label class="chip"><input type="checkbox" name="${name}" value="${field}" ${selected.includes(field) ? 'checked' : ''}>
    <span>${t().fields[field]}</span></label>`).join('')}</div>`;
}

function numbers(name, value) {
  return `<div class="numbers">${[0, 1, 2, 3].map((n) => `
    <label class="chip"><input type="radio" name="${name}" value="${n}" ${value === n ? 'checked' : ''}>
    <span>${n === 3 ? t().three : n}</span></label>`).join('')}</div>`;
}

// Три реплики: пустая, начатая и понятная.
function bubbles() {
  const done = countComplete(state.cards);
  const part = state.cards.length - done;
  return `<div class="bubbles" aria-hidden="true">${Array.from({ length: GOAL }, (_, i) => {
    const kind = i < done ? 'full' : i < done + part ? 'part' : '';
    return `<svg class="${kind}" viewBox="0 0 60 50"><path d="M4 4h52v32H27L15 46V36H4z"/></svg>`;
  }).join('')}</div>`;
}

const back = (to) => `<a class="back" href="#${to}">${t().back}</a>`;

function factValue(card, fact) {
  if (fact === 'entry') return t().entry[card.entry] ?? '';
  if (fact === 'pay') return t().pay[card.pay] ?? '';
  return card[fact];
}

// --- Экраны ---
const screens = {
  start() {
    const s = t().start;
    const started = state.before !== null;
    return `
      <p class="place">${t().city}</p>
      <h1>${s.head}</h1>
      ${bubbles()}
      <p class="lead">${s.lead}</p>
      <p>${s.free}</p>
      <a class="button" href="#${started ? 'map' : 'known'}">${started ? s.resume : s.go}</a>
      <p class="small">${s.privacy}</p>
      ${demo ? '' : `<button type="button" class="link" data-do="demo">${s.demo}</button>`}`;
  },

  known() {
    const s = t().known;
    return `${back(state.before === null ? 'start' : 'map')}
      <p class="step">${fill(t().step, { n: 1 })}</p>
      <h1>${s.head}</h1><p>${s.hint}</p>
      ${chips('known', state.known)}
      <p class="small">${s.none}</p>
      <a class="button" href="#interests">${t().next}</a>`;
  },

  interests() {
    const s = t().interests;
    return `${back('known')}
      <p class="step">${fill(t().step, { n: 2 })}</p>
      <h1>${s.head}</h1><p>${s.hint}</p>
      ${chips('interests', state.interests)}
      <a class="button" href="#${state.before === null ? 'before' : 'talk'}">${t().next}</a>`;
  },

  before() {
    const s = t().before;
    return `${back('interests')}
      <p class="step">${fill(t().step, { n: 3 })}</p>
      <h1>${s.head}</h1><p>${s.hint}</p>
      ${numbers('before', state.before)}
      <button type="button" class="button" data-do="before" ${state.before === null ? 'disabled' : ''}>${t().next}</button>`;
  },

  talk() {
    const s = t().talk;
    const talk = nextTalk(state);
    const names = t().fields;
    const why = talk.reasons.map((reason) => s[reason]);
    if (talk.bridge && !talk.viaSchool) why.push(fill(s.bridge, { field: names[talk.bridge] }));
    const questions = pickQuestions(state, talk).filter((q) => !(talk.viaSchool && q === 'bridge'));
    const invite = talk.viaSchool ? t().inviteSchool : t().invite;
    return `${back('map')}
      ${afterFailed ? `<p class="note">${s.failedNote}</p>` : ''}
      <p class="step">${s.label}</p>
      <h1>${talk.viaSchool ? s.schoolHead : fill(s.head, { field: names[talk.field] })}</h1>
      <h2>${s.why}</h2>
      <p>${why.join(' ')}</p>
      <section class="safe">
        <h2>${s.safeHead}</h2>
        <ul><li>${s.safe1}</li><li>${s.safe2}</li><li>${s.safe3}</li></ul>
        <label class="agree"><input type="checkbox" id="agree" ${agreed ? 'checked' : ''}><span>${s.agree}</span></label>
      </section>
      ${agreed ? `
        <h2>${s.invite}</h2>
        <p class="bubble" id="invite">${invite}</p>
        <div class="row">
          <button type="button" class="button second" data-do="copy-invite">${s.copy}</button>
          <button type="button" class="button second" data-do="share-invite">${s.share}</button>
        </div>
        <h2>${s.questions}</h2>
        <ol class="questions">${questions.map((q) => `<li>${fill(t().questions[q], { field: names[talk.bridge] })}</li>`).join('')}</ol>
        <p class="small">${s.questionsHint}</p>
        <button type="button" class="button" data-do="record">${s.done}</button>
        ${talk.viaSchool ? '' : `<button type="button" class="link" data-do="failed">${s.failed}</button>`}`
    : `<p class="small">${s.locked}</p>`}`;
  },

  record() {
    const s = t().record;
    const f = t().facts;
    const d = draft ?? {};
    const select = (key, options, empty) => `<select id="${key}" name="${key}">
      ${empty ? `<option value="">${empty}</option>` : ''}
      ${Object.entries(options).map(([value, text]) => `<option value="${value}" ${d[key] === value ? 'selected' : ''}>${text}</option>`).join('')}
    </select>`;
    const input = (key, max) => `<input id="${key}" name="${key}" maxlength="${max}" autocomplete="off" value="${esc(d[key])}">`;
    return `${back(editing === null ? 'talk' : 'map')}
      <h1>${editing === null ? s.head : s.edit}</h1><p>${s.hint}</p>
      <form id="card" novalidate>
        ${errors.length ? `<div class="error" role="alert" tabindex="-1">${errors.includes('job') ? `<p>${s.errJob}</p>` : ''}${errors.includes('contact') ? `<p>${s.errContact}</p>` : ''}</div>` : ''}
        <label for="job">${s.job}</label>${input('job', 60)}
        <label for="field">${s.field}</label>${select('field', t().fields)}
        <label for="day">${f.day}</label>${input('day', 140)}
        <label for="entry">${f.entry}</label>${select('entry', t().entry, s.choose)}
        <label for="pay">${f.pay}</label>${select('pay', t().pay, s.choose)}
        <label for="growth">${f.growth}</label>${input('growth', 140)}
        <label for="minus">${f.minus}</label>${input('minus', 140)}
        <button class="button">${s.save}</button>
      </form>`;
  },

  after() {
    const s = t().after;
    return `<h1>${s.head}</h1><p>${s.hint}</p>
      ${numbers('after', state.after)}
      <button type="button" class="button" data-do="after" ${state.after === null ? 'disabled' : ''}>${t().next}</button>`;
  },

  map() {
    const s = t().map;
    const done = countComplete(state.cards);
    const cards = state.cards.map((card, i) => {
      const missing = missingFacts(card);
      return `<article class="card ${isComplete(card) ? 'full' : 'part'}">
        <p class="step">${t().fields[card.field]}</p>
        <h2>${esc(card.job)}</h2>
        <dl>${FACTS.filter((fact) => !missing.includes(fact)).map((fact) => `<dt>${t().facts[fact]}</dt><dd>${esc(factValue(card, fact))}</dd>`).join('')}</dl>
        ${missing.length ? `<p class="gap"><b>${s.missing}:</b> ${missing.map((fact) => t().facts[fact].toLowerCase()).join('; ')}</p>` : ''}
        <button type="button" class="link" data-do="edit" data-card="${i}">${s.edit}<span class="hidden">: ${esc(card.job)}</span></button>
      </article>`;
    }).join('');
    return `
      <h1>${s.head}</h1>
      ${bubbles()}
      <p class="lead">${fill(s.progress, { n: Math.min(done, GOAL) })}</p>
      <p class="small">${s.rule}</p>
      ${done >= GOAL ? `<section class="finish"><h2>${s.finishHead}</h2><p>${s.finish}</p></section>` : ''}
      <button type="button" class="button ${done >= GOAL ? 'second' : ''}" data-do="next-talk">${s.next}</button>
      ${cards ? `${cards}<p class="small">${s.one}</p>` : `<p>${s.empty}</p>`}
      ${state.after !== null && !demo ? `<section class="measure"><h2>${s.measureHead}</h2><p class="small">${s.measure}</p>
        <p class="numbers-line">${fill(t().measureLine, measurement(state))}</p>
        <button type="button" class="button second" data-do="measure">${s.measureCopy}</button></section>` : ''}
      <div class="settings"><a class="link" href="#known">${s.settings}</a>
      ${demo ? '' : `<button type="button" class="link danger" data-do="erase">${s.erase}</button>`}</div>`;
  },
};

function render() {
  let name = location.hash.slice(1) || 'start';
  if (!Object.hasOwn(screens, name)) name = 'start';
  // Нельзя перескочить начало: без исходного замера не будет метрики.
  if (state.before === null && ['talk', 'record', 'after', 'map'].includes(name)) name = 'start';
  if (name === 'record' && !draft) name = 'map';
  if (name === 'after' && state.cards.length === 0) name = 'map';

  document.documentElement.lang = lang;
  document.title = `${t().title} · ${t().city}`;
  document.querySelector('.brand').textContent = t().title;
  for (const button of document.querySelectorAll('[data-lang]')) {
    button.setAttribute('aria-pressed', String(button.dataset.lang === lang));
  }
  const banner = document.getElementById('demo-banner');
  banner.hidden = !demo;
  banner.innerHTML = demo ? `${t().demo.banner} <button type="button" class="link" data-do="demo-exit">${t().demo.exit}</button>` : '';
  screen.innerHTML = screens[name]();
}

function openScreen() {
  render();
  window.scrollTo(0, 0);
  const head = screen.querySelector('h1');
  head.tabIndex = -1;
  head.focus({ preventScroll: true }); // чтобы программа чтения с экрана озвучила новый экран
}

// --- Нажатия ---
const actions = {
  before: () => { save(); go('talk'); },
  after: () => { save(); go('map'); },
  'next-talk': () => { agreed = false; afterFailed = false; go('talk'); },
  'copy-invite': () => copy(document.getElementById('invite').textContent),
  'share-invite': async () => {
    const text = document.getElementById('invite').textContent;
    if (!navigator.share) {
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
      return;
    }
    try { await navigator.share({ text }); } catch { /* человек закрыл окно отправки */ }
  },
  record: () => {
    editing = null;
    errors = [];
    draft = { field: nextTalk(state).field ?? state.interests[0] ?? FIELDS[0] };
    go('record');
  },
  failed: () => {
    state.skipped.push(nextTalk(state).field);
    save();
    agreed = false;
    afterFailed = true;
    openScreen();
  },
  edit: (button) => {
    editing = Number(button.dataset.card);
    errors = [];
    draft = { ...state.cards[editing] };
    go('record');
  },
  measure: () => copy(fill(t().measureLine, measurement(state))),
  erase: () => {
    if (!window.confirm(t().map.eraseAsk)) return;
    remove(localStorage, KEY);
    state = emptyState();
    draft = null;
    agreed = false;
    go('start');
  },
  demo: () => {
    const d = t().demoCards;
    demo = true;
    agreed = false;
    draft = null;
    state = {
      ...emptyState(),
      known: ['trade', 'health', 'transport'], interests: ['health', 'it'], before: 0, after: 1,
      cards: [
        { job: d.job1, field: 'health', day: d.day1, entry: 'college', pay: 'p2', growth: d.growth1, minus: d.minus1 },
        { job: d.job2, field: 'trade', day: d.day2, entry: 'none', pay: '', growth: '', minus: d.minus2 },
      ],
    };
    save();
    go('map');
  },
  'demo-exit': () => {
    remove(sessionStorage, DEMO_KEY);
    demo = false;
    agreed = false;
    draft = null;
    state = restoreState(read(localStorage, KEY));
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
  const { name, id, checked, value } = event.target;
  if (name === 'known' || name === 'interests') {
    state[name] = FIELDS.filter((f) => (f === value ? checked : state[name].includes(f)));
    if (name === 'known') state.skipped = state.skipped.filter((f) => state.known.includes(f));
    save();
  }
  if (name === 'before' || name === 'after') {
    state[name] = Number(value);
    screen.querySelector('.button').disabled = false;
  }
  if (id === 'agree') {
    agreed = checked;
    render();
    document.getElementById('agree').focus({ preventScroll: true });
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
    const box = screen.querySelector('.error');
    box.focus();
    return;
  }
  const isNew = editing === null;
  if (isNew) state.cards.push(draft);
  else state.cards[editing] = draft;
  draft = null;
  editing = null;
  agreed = false;
  afterFailed = false;
  state.after = isNew ? null : state.after; // после нового разговора замер проходим заново
  save();
  go(isNew ? 'after' : 'map');
});

window.addEventListener('hashchange', openScreen);
render();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { /* без офлайна тоже работает */ });
