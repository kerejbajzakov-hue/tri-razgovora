// Вся логика продукта. Здесь нет ни экрана, ни текста, поэтому её легко проверять тестами.

// Сферы работы. Тексты к ним лежат в texts.js.
export const FIELDS = [
  'health', 'education', 'industry', 'build', 'transport',
  'trade', 'office', 'it', 'public', 'creative', 'agro',
];

// Что важно узнать о каждой работе. Порядок = порядок вопросов.
export const FACTS = ['day', 'entry', 'pay', 'home', 'growth', 'minus'];

// Без этих трёх фактов путь не считается понятным.
export const KEY_FACTS = ['entry', 'pay', 'growth'];

export const GOAL = 3;

// Диапазоны в тысячах тенге: [от, до]. null = верхней границы нет.
export const PAY = { p1: [0, 150], p2: [150, 250], p3: [250, 400], p4: [400, 700], p5: [700, null] };
export const HOME = { h0: [0, 0], h1: [0, 100], h2: [100, 200], h3: [200, 300], h4: [300, null] };
export const ENTRY = ['none', 'courses', 'college', 'uni', 'other'];

const MAX_SHARED = 30; // чтобы память телефона не заполнялась чужими карточками

export function emptyState() {
  return {
    known: [],      // сферы, где работают знакомые семье взрослые
    interests: [],  // сферы, которые интересны
    before: null,   // сколько путей мог назвать до продукта (0–3)
    after: null,    // сколько может назвать сейчас (0–3)
    skipped: [],    // сферы, где разговор не получился
    cards: [],      // записанные разговоры и пути от других
  };
}

// Каких фактов не хватает в карточке.
export function missingFacts(card) {
  return FACTS.filter((fact) => !String(card[fact] ?? '').trim());
}

// Путь понятен, если известны вход, зарплата и рост.
export function isComplete(card) {
  const missing = missingFacts(card);
  return KEY_FACTS.every((fact) => !missing.includes(fact));
}

// Свои разговоры о работе в Актобе. Только они идут в цель «три пути».
export function localTalks(cards) {
  return cards.filter((card) => !card.shared && card.place !== 'away');
}

export function countComplete(cards) {
  return localTalks(cards).filter(isComplete).length;
}

/*
  С кем поговорить дальше. Для каждой сферы, где есть знакомые, считаем баллы:
    +3  сфера интересна
    +2  о ней ещё не было разговора
    +1  разговор был, но путь остался неполным (предлагаем вернуться один раз)
  Не предлагаем сферу, где разговор не получился или уже всё понятно.
  Если сфер не осталось, предлагаем школу: учитель может познакомить со взрослым.
*/
export function nextTalk(state) {
  const talks = localTalks(state.cards);
  const options = state.known
    .filter((field) => !state.skipped.includes(field))
    .map((field) => {
      const cards = talks.filter((card) => card.field === field);
      const interesting = state.interests.includes(field);
      const isNew = cards.length === 0;
      const hasGap = cards.length === 1 && !isComplete(cards[0]);
      const score = (interesting ? 3 : 0) + (isNew ? 2 : 0) + (hasGap ? 1 : 0);
      return { field, score, interesting, isNew, hasGap };
    })
    .filter((option) => option.isNew || option.hasGap)
    .sort((a, b) => b.score - a.score); // при равных баллах остаётся порядок из списка

  // Интересная сфера, где нет знакомых и ещё не было разговора.
  const bridge = state.interests.find(
    (field) => !state.known.includes(field) && !talks.some((card) => card.field === field),
  ) ?? null;

  if (options.length === 0) {
    return { field: null, viaSchool: true, bridge, reasons: ['school'] };
  }

  const best = options[0];
  const reasons = ['interesting', 'isNew', 'hasGap'].filter((reason) => best[reason]);
  return { field: best.field, viaSchool: false, bridge, reasons };
}

/*
  Какие вопросы задать. Первыми идут факты, которых чаще всего не хватает
  в прошлых разговорах. Если есть интересная сфера без знакомых, в конце
  добавляем просьбу познакомить (bridge).
*/
export function pickQuestions(state, talk) {
  const talks = localTalks(state.cards);
  const gaps = (fact) => talks.filter((card) => missingFacts(card).includes(fact)).length;
  const questions = [...FACTS].sort((a, b) => gaps(b) - gaps(a));
  if (talk.bridge) questions.push('bridge');
  return questions;
}

/*
  Сколько остаётся новичку после жилья, в тысячах тенге.
  Известны только диапазоны, поэтому считаем худший и лучший случай:
    худший = нижняя зарплата − дорогое жильё
    лучший = верхняя зарплата − дешёвое жильё
  null = не хватает данных.
*/
export function leftAfterHome(card) {
  const pay = PAY[card.pay];
  const home = HOME[card.home];
  if (!pay || !home) return null;
  const min = home[1] === null ? 0 : Math.max(0, pay[0] - home[1]);
  const max = pay[1] === null ? null : Math.max(0, pay[1] - home[0]);
  return { min, max };
}

// Чего не хватает хотя бы в одной из двух карточек, чтобы сравнить их честно.
export function comparisonGaps(a, b) {
  const missing = [...missingFacts(a), ...missingFacts(b)];
  return [...KEY_FACTS, 'home'].filter((fact) => missing.includes(fact));
}

// Ищем телефон, почту, ник и ссылку: их нельзя сохранять.
// Имена так найти нельзя, поэтому о них предупреждаем текстом на экране.
export function hasContactData(text) {
  const value = String(text ?? '');
  // Казахстанский номер: 10 цифр, начиная с 7, перед ними может быть +7 или 8.
  const phone = /(?:^|\D)(?:\+?[78][\s().-]*)?7(?:[\s().-]*\d){9}(?!\d)/;
  const emailOrNick = /@[a-zA-Z0-9_.]/;
  const link = /(https?:\/\/|www\.|t\.me\/|wa\.me\/)/i;
  return phone.test(value) || emailOrNick.test(value) || link.test(value);
}

// Проверка карточки перед сохранением. Возвращает список ошибок.
export function cardErrors(card) {
  const errors = [];
  if (!String(card.job ?? '').trim()) errors.push('job');
  if (!FIELDS.includes(card.field)) errors.push('field');
  if (['job', 'day', 'growth', 'minus'].some((key) => hasContactData(card[key]))) errors.push('contact');
  return errors;
}

// Оставляем в карточке только известные поля. Неправильная карточка = null.
// Нужно для ссылок от других людей и для старых записей в телефоне.
export function cleanCard(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const text = (key, max) => (typeof raw[key] === 'string' ? raw[key].trim().slice(0, max) : '');
  const oneOf = (key, allowed) => (allowed.includes(raw[key]) ? raw[key] : '');
  const card = {
    job: text('job', 60),
    field: oneOf('field', FIELDS),
    place: raw.place === 'away' ? 'away' : 'local',
    day: text('day', 140),
    entry: oneOf('entry', ENTRY),
    pay: oneOf('pay', Object.keys(PAY)),
    home: oneOf('home', Object.keys(HOME)),
    growth: text('growth', 140),
    minus: text('minus', 140),
  };
  if (raw.shared === true) card.shared = true;
  return cardErrors(card).length ? null : card;
}

/*
  Обмен путями без сервера: вся карточка лежит внутри самой ссылки.
  Часть ссылки после # браузер не отправляет на сайт.
*/
export function encodeCard(card) {
  const { shared, ...data } = cleanCard(card);
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeCard(code) {
  try {
    const binary = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return cleanCard({ ...JSON.parse(new TextDecoder().decode(bytes)), shared: true });
  } catch {
    return null; // ссылка обрезана или испорчена
  }
}

// Добавляет чужой путь. Повтор не сохраняем.
export function addShared(cards, card) {
  const same = (other) => other.shared && encodeCard(other) === encodeCard(card);
  if (cards.some(same) || cards.filter((c) => c.shared).length >= MAX_SHARED) return cards;
  return [...cards, card];
}

// Строка для журнала команды: только числа, никаких ответов и сфер.
export function measurement(state) {
  return {
    before: state.before,
    after: state.after,
    talks: state.cards.filter((card) => !card.shared).length,
    complete: countComplete(state.cards),
    skipped: state.skipped.length,
  };
}

// Данные из памяти телефона могли испортиться: берём только то, что понимаем.
export function restoreState(raw) {
  const clean = emptyState();
  let saved;
  try { saved = JSON.parse(raw); } catch { return clean; }
  if (!saved || typeof saved !== 'object') return clean;
  for (const key of ['known', 'interests', 'skipped']) {
    if (Array.isArray(saved[key])) clean[key] = saved[key].filter((f) => FIELDS.includes(f));
  }
  for (const key of ['before', 'after']) {
    if ([0, 1, 2, 3].includes(saved[key])) clean[key] = saved[key];
  }
  if (Array.isArray(saved.cards)) clean.cards = saved.cards.map(cleanCard).filter(Boolean);
  return clean;
}
