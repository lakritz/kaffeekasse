import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../app/logic.js';

const exp = (date, cents, category = 'Bohnen') => ({ id: L.newId(), type: 'expense', date, cents, category, note: '' });
const inc = (date, cents, personId = 'a') => ({ id: L.newId(), type: 'income', date, cents, personId, note: '' });
const person = { id: 'a', name: 'Anna', hidden: false };

test('Beträge lesen', () => {
  for (const [s, c] of [['35,80', 3580], ['35.80', 3580], ['35', 3500], ['0,2', 20], ['1.234,50', 123450], ['1.234', 123400], [' 5 € ', 500]]) {
    assert.equal(L.parseAmount(s), c, s);
  }
  for (const s of ['', 'abc', '-5', '1,234', '1,2,3', '1.23.4', '999999999']) assert.equal(L.parseAmount(s), null, s);
});

test('Beträge anzeigen', () => {
  assert.equal(L.formatEuro(-620), '−6,20 €');
  assert.equal(L.formatEuro(123456), '1.234,56 €');
  assert.equal(L.formatEuro(5, { sign: true }), '+0,05 €');
  assert.equal(L.formatEuro(0, { sign: true }), '0,00 €');
});

test('Beispiel aus dem Entwurf ergibt −6,20 €', () => {
  let s = { ...L.emptyState(), people: [person], entries: [exp('2026-12-01', 18640), inc('2026-12-02', 14200)] };
  s = L.addCoffee(s, { single: 45, double: 73, date: '2026-12-03' });
  const t = L.totals(s.entries);
  assert.deepEqual([t.cash, t.coffee, t.result], [-4440, 3820, -620]);
});

test('Kaffee wird je Tag zusammengefasst, alter Preis bleibt', () => {
  let s = L.addCoffee(L.emptyState(), { single: 1, date: '2026-12-16' });
  s = L.addCoffee(s, { double: 1, date: '2026-12-16' });
  assert.equal(s.entries.length, 1);
  s = { ...s, prices: { single: 30, double: 60 } };
  s = L.addCoffee(s, { single: 1, date: '2026-12-16' });
  assert.equal(s.entries.length, 2);
  assert.equal(L.totals(s.entries).coffee, 90);
});

test('Zeiträume über den Jahreswechsel', () => {
  const entries = [exp('2025-07-31', 100), exp('2025-08-01', 200), exp('2026-01-31', 300), exp('2026-02-01', 400)];
  const r = L.entriesInRange(entries, '6', '2026-01-31');
  assert.equal(L.totals(r).expense, 500);
  assert.deepEqual(L.periods(entries, '6', '2026-01-31').map((p) => p.key),
    ['2025-08', '2025-09', '2025-10', '2025-11', '2025-12', '2026-01']);
});

test('Gesamt wechselt nach 12 Monaten auf Jahre', () => {
  const twelve = [exp('2025-02-01', 1), exp('2026-01-01', 1)];
  assert.equal(L.periods(twelve, 'all').length, 12);
  const more = [exp('2024-12-01', 1), exp('2026-01-01', 1)];
  assert.deepEqual(L.periods(more, 'all').map((p) => p.key), ['2024', '2025', '2026']);
  assert.deepEqual(L.periods([], 'all'), []);
});

test('Personen: doppelt, ausblenden, umbenennen', () => {
  let { state: s, person: p } = L.addPerson(L.emptyState(), '  Anna ');
  assert.equal(L.addPerson(s, 'anna').state.people.length, 1);
  assert.equal(L.addPerson(s, '  ').person, null);
  s = L.saveEntry(s, inc('2026-12-01', 100, p.id));
  assert.equal(L.removePerson(s, p.id).people[0].hidden, true);
  assert.equal(L.removePerson({ ...s, entries: [] }, p.id).people.length, 0);
  s = L.addPerson(s, 'Jonas').state;
  assert.equal(L.renamePerson(s, p.id, 'JONAS'), null);
  assert.equal(L.renamePerson(s, p.id, 'Anna B.').people[0].name, 'Anna B.');
});

test('Sicherung: Rundreise und Ablehnung', () => {
  let s = { ...L.emptyState(), people: [person], entries: [exp('2026-12-01', 100), inc('2026-12-02', 50)] };
  s = L.addCoffee(s, { single: 1, date: '2026-12-03' });
  assert.deepEqual(L.validateState(JSON.parse(JSON.stringify(s))), s);
  const bad = (change) => {
    const c = structuredClone(s);
    change(c);
    assert.throws(() => L.validateState(c));
  };
  bad((c) => { c.schema = 99; });
  bad((c) => { c.entries[0].date = '2026-02-30'; });
  bad((c) => { c.entries[0].cents = 1.5; });
  bad((c) => { c.entries[1].personId = 'x'; });
  bad((c) => { c.entries[1].id = c.entries[0].id; });
  bad((c) => { c.entries[0].type = 'result'; });
  assert.throws(() => L.validateState(null));
});

test('Erinnerung an die Sicherung nach 30 Tagen', () => {
  const s = { ...L.emptyState(), entries: [exp('2026-11-16', 100)] };
  assert.equal(L.backupDue(s, '2026-12-15'), false);
  assert.equal(L.backupDue(s, '2026-12-16'), true);
  assert.equal(L.backupDue({ ...s, lastBackup: '2026-12-01' }, '2026-12-16'), false);
  assert.equal(L.backupDue(L.emptyState(), '2026-12-16'), false);
});

test('Achse', () => {
  assert.equal(L.niceMax(7100), 8000);
  assert.equal(L.niceMax(0), 1000);
  assert.equal(L.niceMax(10000), 10000);
  assert.equal(L.niceMax(10001), 20000);
});
