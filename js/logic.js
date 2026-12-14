// Вся логика продукта. Здесь нет ни экрана, ни текста, поэтому её легко проверять тестами.

// Сферы работы. Тексты к ним лежат в texts.js.
export const FIELDS = [
  'health', 'education', 'industry', 'build', 'transport',
  'trade', 'office', 'it', 'public', 'creative', 'agro',
];

// Что важно узнать о каждой работе. Порядок = порядок вопросов.
export const FACTS = ['day', 'entry', 'pay', 'growth', 'minus'];

// Без этих трёх фактов путь не считается понятным.
export const KEY_FACTS = ['entry', 'pay', 'growth'];

export const GOAL = 3;

export function emptyState() {
  return {
    known: [],      // сферы, где работают знакомые семье взрослые
    interests: [],  // сферы, которые интересны
    before: null,   // сколько путей мог назвать до продукта (0–3)
    after: null,    // сколько может назвать сейчас (0–3)
    skipped: [],    // сферы, где разговор не получился
    cards: [],      // записанные разговоры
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

export function countComplete(cards) {
  return cards.filter(isComplete).length;
}

/*
  С кем поговорить дальше. Для каждой доступной сферы считаем баллы:
    +3  сфера интересна
    +2  о ней ещё не было разговора
    +1  разговор был, но путь остался неполным (предлагаем вернуться один раз)
    -4  разговор уже не получился
  Если все известное уже пройдено или список пуст, предлагаем школу:
  учитель или профориентатор может познакомить с нужным взрослым.
*/
export function nextTalk(state) {
  const options = state.known
    .map((field) => {
      const cards = state.cards.filter((card) => card.field === field);
      const interesting = state.interests.includes(field);
      const isNew = cards.length === 0;
      const hasGap = cards.length === 1 && !isComplete(cards[0]);
      const skipped = state.skipped.includes(field);
      const score = (interesting ? 3 : 0) + (isNew ? 2 : 0) + (hasGap ? 1 : 0) - (skipped ? 4 : 0);
      return { field, score, interesting, isNew, hasGap, skipped };
    })
    .filter((option) => !option.skipped && (option.isNew || option.hasGap))
    .sort((a, b) => b.score - a.score); // при равных баллах остаётся порядок из списка

  // Интересная сфера, где нет знакомых и ещё не было разговора.
  const bridge = state.interests.find(
    (field) => !state.known.includes(field) && !state.cards.some((card) => card.field === field),
  ) ?? null;

  if (options.length === 0) {
    return { field: null, viaSchool: true, bridge, reasons: ['school'] };
  }

  const best = options[0];
  const reasons = [];
  if (best.interesting) reasons.push('interesting');
  if (best.isNew) reasons.push('isNew');
  if (best.hasGap) reasons.push('hasGap');
  return { field: best.field, viaSchool: false, bridge, reasons };
}

/*
  Какие вопросы задать. Первыми идут факты, которых чаще всего не хватает
  в прошлых карточках. Если есть интересная сфера без знакомых, в конце
  добавляем просьбу познакомить (bridge).
*/
export function pickQuestions(state, talk) {
  const gaps = (fact) => state.cards.filter((card) => missingFacts(card).includes(fact)).length;
  const questions = [...FACTS].sort((a, b) => gaps(b) - gaps(a));
  if (talk.bridge) questions.push('bridge');
  return questions;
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
  if (['job', ...FACTS].some((key) => hasContactData(card[key]))) errors.push('contact');
  return errors;
}

// Строка для журнала команды: только числа, никаких ответов и сфер.
export function measurement(state) {
  return {
    before: state.before,
    after: state.after,
    talks: state.cards.length,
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
  if (Array.isArray(saved.cards)) {
    clean.cards = saved.cards.filter((card) => card && typeof card === 'object' && cardErrors(card).length === 0);
  }
  return clean;
}
