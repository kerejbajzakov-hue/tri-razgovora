import test from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyState, nextTalk, pickQuestions, missingFacts, isComplete, countComplete,
  hasContactData, cardErrors, measurement, restoreState, FIELDS, FACTS, PAY, HOME, ENTRY,
  leftAfterHome, comparisonGaps, encodeCard, decodeCard, addShared,
} from '../js/logic.js';
import { readFileSync, readdirSync } from 'node:fs';
import { texts } from '../js/texts.js';

const full = { job: 'Тест', field: 'health', day: 'а', entry: 'college', pay: 'p2', home: 'h1', growth: 'б', minus: 'в' };
const away = { ...full, place: 'away' };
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

test('другой город и чужие пути не идут в цель и не меняют совет', () => {
  const cards = [away, { ...full, shared: true }];
  assert.equal(countComplete(cards), 0);
  assert.equal(nextTalk(state({ known: ['health'], cards })).field, 'health');
  assert.equal(measurement(state({ cards })).talks, 1);
});

test('остаток после жилья считается по худшему и лучшему случаю', () => {
  assert.deepEqual(leftAfterHome({ pay: 'p3', home: 'h2' }), { min: 50, max: 300 });
  assert.deepEqual(leftAfterHome({ pay: 'p2', home: 'h0' }), { min: 150, max: 250 });
  assert.deepEqual(leftAfterHome({ pay: 'p5', home: 'h3' }), { min: 400, max: null });
  assert.deepEqual(leftAfterHome({ pay: 'p1', home: 'h4' }), { min: 0, max: 0 });
  assert.equal(leftAfterHome({ pay: 'p3', home: '' }), null);
});

test('сравнение говорит, чего не хватает', () => {
  assert.deepEqual(comparisonGaps(full, { ...away, home: '', day: '' }), ['home']);
  assert.deepEqual(comparisonGaps(full, away), []);
});

test('путь передаётся по ссылке без потерь и помечается чужим', () => {
  const card = { ...away, job: 'Дәрігер «ә ғ қ ң ө ұ ү һ і»' };
  const code = encodeCard(card);
  assert.match(code, /^[\w-]+$/);
  assert.deepEqual(decodeCard(code), { ...card, shared: true });
});

test('плохая ссылка не открывается', () => {
  const code = (data) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(data))));
  assert.equal(decodeCard('%%%'), null);
  assert.equal(decodeCard(encodeCard(full).slice(0, 20)), null);
  assert.equal(decodeCard(code({ job: 'звони 87010000000', field: 'it' })), null);
  const strange = decodeCard(code({ job: 'x'.repeat(500), field: 'it', pay: '<b>', extra: 1 }));
  assert.equal(strange.job.length, 60);
  assert.equal(strange.pay, '');
  assert.equal('extra' in strange, false);
});

test('один и тот же чужой путь не добавляется дважды', () => {
  const card = decodeCard(encodeCard(full));
  assert.equal(addShared(addShared([], card), card).length, 1);
});

test('старые записи без города считаются местными', () => {
  const { home, ...old } = full;
  const s = restoreState(JSON.stringify({ cards: [old] }));
  assert.equal(s.cards[0].place, 'local');
  assert.equal(countComplete(s.cards), 1);
});

test('в репетиции на обоих языках один верный ответ и он на том же месте', () => {
  const marks = (lang) => texts[lang].rehearse.scenes.map((scene) => scene.options.map((option) => option.good));
  assert.deepEqual(marks('kk'), marks('ru'));
  for (const options of marks('ru')) assert.equal(options.filter(Boolean).length, 1);
});

test('все файлы продукта сохраняются для работы без интернета', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  for (const file of readdirSync(new URL('../js', import.meta.url))) assert.ok(sw.includes(`'js/${file}'`), file);
});

test('в русском и казахском одинаковый набор текстов, пустых нет', () => {
  const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? flat(v, `${p}${k}.`) : [[p + k, v]]));
  const ru = flat(texts.ru);
  const kk = flat(texts.kk);
  assert.deepEqual(kk.map(([k]) => k).sort(), ru.map(([k]) => k).sort());
  for (const [key, value] of [...ru, ...kk]) assert.ok(String(value).trim(), key);
  for (const lang of ['ru', 'kk']) {
    for (const field of FIELDS) assert.ok(texts[lang].fields[field]);
    for (const fact of FACTS) assert.ok(texts[lang].questions[fact] && texts[lang].facts[fact]);
    for (const [name, keys] of [['pay', Object.keys(PAY)], ['home', Object.keys(HOME)], ['entry', ENTRY]]) {
      assert.deepEqual(Object.keys(texts[lang][name]), keys);
    }
  }
});
