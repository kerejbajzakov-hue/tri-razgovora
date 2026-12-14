import test from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyState, nextTalk, pickQuestions, missingFacts, isComplete, countComplete,
  hasContactData, cardErrors, measurement, restoreState, FIELDS, FACTS,
} from '../js/logic.js';
import { texts } from '../js/texts.js';

const full = { job: 'Тест', field: 'health', day: 'а', entry: 'college', pay: 'p2', growth: 'б', minus: 'в' };
const state = (changes) => ({ ...emptyState(), ...changes });

test('интересная и доступная сфера идёт первой', () => {
  const talk = nextTalk(state({ known: ['trade', 'health'], interests: ['health'] }));
  assert.equal(talk.field, 'health');
  assert.deepEqual(talk.reasons, ['interesting', 'isNew']);
});

test('после полного разговора предлагается новая сфера', () => {
  const talk = nextTalk(state({ known: ['health', 'trade'], interests: ['health'], cards: [full] }));
  assert.equal(talk.field, 'trade');
});

test('неполный разговор в интересной сфере можно продолжить', () => {
  const talk = nextTalk(state({ known: ['health', 'trade'], interests: ['health'], cards: [{ ...full, pay: '' }] }));
  assert.equal(talk.field, 'health');
  assert.ok(talk.reasons.includes('hasGap'));
});

test('к неполному пути возвращаем только один раз', () => {
  const noPay = { ...full, pay: '' };
  const talk = nextTalk(state({ known: ['health', 'trade'], interests: ['health'], cards: [noPay, noPay] }));
  assert.equal(talk.field, 'trade');
});

test('сфера с неудачным разговором больше не предлагается', () => {
  const talk = nextTalk(state({ known: ['health', 'trade'], interests: ['health'], skipped: ['health'] }));
  assert.equal(talk.field, 'trade');
});

test('если знакомых нет или все пройдены, путь идёт через школу', () => {
  assert.equal(nextTalk(emptyState()).viaSchool, true);
  assert.equal(nextTalk(state({ known: ['health'], skipped: ['health'] })).viaSchool, true);
  assert.equal(nextTalk(state({ known: ['health'], cards: [full] })).viaSchool, true);
});

test('интерес без знакомых превращается в просьбу познакомить', () => {
  const s = state({ known: ['trade'], interests: ['it'] });
  const talk = nextTalk(s);
  assert.equal(talk.field, 'trade');
  assert.equal(talk.bridge, 'it');
  assert.equal(pickQuestions(s, talk).at(-1), 'bridge');
});

test('первым идёт вопрос о том, чего не хватило раньше', () => {
  const s = state({ known: ['trade'], cards: [{ ...full, growth: '' }] });
  assert.equal(pickQuestions(s, nextTalk(s))[0], 'growth');
});

test('путь полный только со входом, зарплатой и ростом', () => {
  assert.equal(isComplete(full), true);
  assert.equal(isComplete({ ...full, minus: '' }), true);
  assert.equal(isComplete({ ...full, pay: '  ' }), false);
  assert.deepEqual(missingFacts({ ...full, pay: '' }), ['pay']);
  assert.equal(countComplete([full, { ...full, entry: '' }]), 1);
});

test('контакты находятся, обычные числа разрешены', () => {
  for (const bad of ['+7 701 000 00 00', '8(701)000-00-00', '7010000000', 'a@b.kz', 'пиши @nick', 't.me/abc']) assert.equal(hasContactData(bad), true, bad);
  for (const ok of ['250 000 тенге', '250 000 - 300 000', '700 000 - 750 000', 'смена 08:00-20:00', 'с 2015 по 2020 год', '']) assert.equal(hasContactData(ok), false, ok);
});

test('карточка с телефоном или без названия не сохраняется', () => {
  assert.deepEqual(cardErrors(full), []);
  assert.deepEqual(cardErrors({ ...full, job: ' ' }), ['job']);
  assert.deepEqual(cardErrors({ ...full, day: '87010000000' }), ['contact']);
});

test('в замере нет ответов и сфер, только числа', () => {
  const result = measurement(state({ before: 0, after: 1, cards: [full] }));
  assert.deepEqual(result, { before: 0, after: 1, talks: 1, complete: 1, skipped: 0 });
});

test('испорченная память телефона не ломает продукт', () => {
  assert.deepEqual(restoreState('{сломано'), emptyState());
  assert.deepEqual(restoreState(null), emptyState());
  const s = restoreState(JSON.stringify({ known: ['health', 'x'], before: 9, cards: [full, { job: 1 }] }));
  assert.deepEqual(s.known, ['health']);
  assert.equal(s.before, null);
  assert.equal(s.cards.length, 1);
});

test('в русском и казахском одинаковый набор текстов, пустых нет', () => {
  const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? flat(v, `${p}${k}.`) : [[p + k, v]]));
  const ru = flat(texts.ru);
  const kk = flat(texts.kk);
  assert.deepEqual(kk.map(([k]) => k).sort(), ru.map(([k]) => k).sort());
  for (const [key, value] of [...ru, ...kk]) assert.ok(String(value).trim(), key);
  for (const lang of ['ru', 'kk']) {
    for (const field of FIELDS) assert.ok(texts[lang].fields[field]);
    for (const fact of FACTS) assert.ok(texts[lang].questions[fact]);
  }
});
