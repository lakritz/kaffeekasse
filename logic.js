// Reine Rechenlogik ohne Oberfläche. Alle Beträge sind ganze Cent.

export const SCHEMA = 1;
export const CATEGORIES = ['Bohnen', 'Filter', 'Reparatur', 'Sonstiges'];
export const BACKUP_INTERVAL_DAYS = 30;
const MAX_CENTS = 10_000_000;
const MAX_CUPS = 1000;

export function emptyState() {
  return {
    schema: SCHEMA,
    prices: { single: 20, double: 40 },
    people: [],
    entries: [],
    includeOwnCoffee: true,
    lastBackup: null,
  };
}

export function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

// ---------- Datum ----------

const pad = (n) => String(n).padStart(2, '0');

export function isoDate(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function isValidDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return y >= 2000 && date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

export function daysBetween(from, to) {
  const utc = (s) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}

const addMonths = (month, n) => {
  const [y, m] = month.split('-').map(Number);
  const i = y * 12 + (m - 1) + n;
  return `${Math.floor(i / 12)}-${pad((i % 12) + 1)}`;
};

// ---------- Geld ----------

export function formatEuro(cents, { sign = false } = {}) {
  const abs = Math.abs(cents);
  const euros = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+$)/g, '.');
  const prefix = cents < 0 ? '−' : sign && cents > 0 ? '+' : '';
  return `${prefix}${euros},${pad(abs % 100)} €`;
}

export const centsToInput = (cents) => `${Math.floor(cents / 100)},${pad(cents % 100)}`;

// Versteht "35,80", "35.80", "35", "1.234,50" und "35,80 €". Sonst null.
export function parseAmount(text) {
  const s = String(text).replace(/[\s€]/g, '');
  let m = s.match(/^(\d{1,3}(?:\.\d{3})+)(?:,(\d{1,2}))?$/);
  if (!m) m = s.match(/^(\d+)(?:[.,](\d{1,2}))?$/);
  if (!m) return null;
  const cents = Number(m[1].replace(/\./g, '')) * 100 + Number((m[2] || '').padEnd(2, '0'));
  return cents <= MAX_CENTS ? cents : null;
}

// ---------- Einträge ----------

export function entryAmount(e) {
  return e.type === 'coffee' ? e.single * e.priceSingle + e.double * e.priceDouble : e.cents;
}

// Kaffees desselben Tages zum selben Preis landen in einem Eintrag.
export function addCoffee(state, { single = 0, double = 0, date = isoDate() }) {
  const { single: priceSingle, double: priceDouble } = state.prices;
  const same = state.entries.find(
    (e) => e.type === 'coffee' && e.date === date && e.priceSingle === priceSingle &&
      e.priceDouble === priceDouble && e.single + single <= MAX_CUPS && e.double + double <= MAX_CUPS,
  );
  const entries = same
    ? state.entries.map((e) => (e === same ? { ...e, single: e.single + single, double: e.double + double } : e))
    : [...state.entries, { id: newId(), type: 'coffee', date, single, double, priceSingle, priceDouble }];
  return { ...state, entries };
}

export function saveEntry(state, entry) {
  const exists = state.entries.some((e) => e.id === entry.id);
  const entries = exists
    ? state.entries.map((e) => (e.id === entry.id ? entry : e))
    : [...state.entries, entry];
  return { ...state, entries };
}

export function deleteEntry(state, id) {
  return { ...state, entries: state.entries.filter((e) => e.id !== id) };
}

// ---------- Personen ----------

const normName = (s) => s.trim().replace(/\s+/g, ' ');

export function addPerson(state, rawName) {
  const name = normName(rawName).slice(0, 40);
  if (!name) return { state, person: null };
  const found = state.people.find((p) => p.name.toLowerCase() === name.toLowerCase());
  if (found) {
    const person = { ...found, hidden: false };
    return { state: { ...state, people: state.people.map((p) => (p === found ? person : p)) }, person };
  }
  const person = { id: newId(), name, hidden: false };
  return { state: { ...state, people: [...state.people, person] }, person };
}

// Wer schon Zahlungen hat, wird nur ausgeblendet, damit die Auswertung stimmt.
export function removePerson(state, id) {
  const used = state.entries.some((e) => e.type === 'income' && e.personId === id);
  const people = used
    ? state.people.map((p) => (p.id === id ? { ...p, hidden: true } : p))
    : state.people.filter((p) => p.id !== id);
  return { ...state, people };
}

export function renamePerson(state, id, rawName) {
  const name = normName(rawName).slice(0, 40);
  const taken = state.people.some((p) => p.id !== id && p.name.toLowerCase() === name.toLowerCase());
  if (!name || taken) return null;
  return { ...state, people: state.people.map((p) => (p.id === id ? { ...p, name } : p)) };
}

// ---------- Auswertung ----------

export function totals(entries) {
  const t = { income: 0, expense: 0, coffee: 0, single: 0, double: 0 };
  for (const e of entries) {
    t[e.type] += entryAmount(e);
    if (e.type === 'coffee') {
      t.single += e.single;
      t.double += e.double;
    }
  }
  t.cash = t.income - t.expense;
  t.result = t.cash + t.coffee;
  return t;
}

// range: '6', '12' (Monate bis heute) oder 'all'
export function entriesInRange(entries, range, today = isoDate()) {
  if (range === 'all') return entries;
  const first = addMonths(today.slice(0, 7), 1 - Number(range));
  return entries.filter((e) => e.date.slice(0, 7) >= first && e.date.slice(0, 7) <= today.slice(0, 7));
}

// Lückenlose Zeitabschnitte für das Diagramm; über 12 Monate hinweg nach Jahren.
export function periods(entries, range, today = isoDate()) {
  const thisMonth = today.slice(0, 7);
  let keys = [];
  if (range === 'all') {
    if (!entries.length) return [];
    const months = entries.map((e) => e.date.slice(0, 7)).sort();
    const first = months[0];
    const last = months[months.length - 1];
    for (let m = first; m <= last && keys.length <= 12; m = addMonths(m, 1)) keys.push(m);
    if (keys.length > 12) {
      keys = [];
      for (let y = Number(first.slice(0, 4)); y <= Number(last.slice(0, 4)); y++) keys.push(String(y));
    }
  } else {
    for (let i = Number(range) - 1; i >= 0; i--) keys.push(addMonths(thisMonth, -i));
  }
  return keys.map((key) => ({ key, ...totals(entries.filter((e) => e.date.startsWith(key))) }));
}

const sumBy = (entries, keyOf) => {
  const sums = new Map();
  for (const e of entries) sums.set(keyOf(e), (sums.get(keyOf(e)) || 0) + e.cents);
  return [...sums].map(([key, cents]) => ({ key, cents })).sort((a, b) => b.cents - a.cents);
};

export const expensesByCategory = (entries) =>
  sumBy(entries.filter((e) => e.type === 'expense'), (e) => e.category);

export const incomeByPerson = (entries) =>
  sumBy(entries.filter((e) => e.type === 'income'), (e) => e.personId);

// Runde Obergrenze für die Diagrammachse, in Cent.
export function niceMax(cents) {
  if (cents <= 0) return 1000;
  const base = 10 ** Math.floor(Math.log10(cents));
  for (const f of [1, 2, 4, 6, 8, 10]) if (f * base >= cents) return Math.max(f * base, 200);
  return 10 * base;
}

// ---------- Datensicherung ----------

export function backupDue(state, today = isoDate()) {
  if (!state.entries.length) return false;
  const since = state.lastBackup || state.entries.reduce((min, e) => (e.date < min ? e.date : min), today);
  return daysBetween(since, today) >= BACKUP_INTERVAL_DAYS;
}

const isInt = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
const isText = (s, max) => typeof s === 'string' && s.length <= max;

// Prüft fremde Daten streng und übernimmt nur bekannte Felder. Wirft bei Fehlern.
export function validateState(raw) {
  const fail = () => {
    throw new Error('Diese Datei ist keine gültige Kaffeekasse-Sicherung.');
  };
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.people) || !Array.isArray(raw.entries)) fail();
  if (raw.schema !== SCHEMA) fail();
  if (!isInt(raw.prices?.single, 0, MAX_CENTS) || !isInt(raw.prices?.double, 0, MAX_CENTS)) fail();

  const personIds = new Set();
  const people = raw.people.map((p) => {
    if (!p || !isText(p.id, 60) || !p.id || !isText(p.name, 40) || !p.name.trim() || personIds.has(p.id)) fail();
    personIds.add(p.id);
    return { id: p.id, name: p.name, hidden: p.hidden === true };
  });

  const entryIds = new Set();
  const entries = raw.entries.map((e) => {
    if (!e || !isText(e.id, 60) || !e.id || entryIds.has(e.id) || !isValidDate(e.date)) fail();
    entryIds.add(e.id);
    const base = { id: e.id, type: e.type, date: e.date };
    if (e.type === 'coffee') {
      if (!isInt(e.single, 0, MAX_CUPS) || !isInt(e.double, 0, MAX_CUPS)) fail();
      if (!isInt(e.priceSingle, 0, MAX_CENTS) || !isInt(e.priceDouble, 0, MAX_CENTS)) fail();
      return { ...base, single: e.single, double: e.double, priceSingle: e.priceSingle, priceDouble: e.priceDouble };
    }
    if (!isInt(e.cents, 1, MAX_CENTS) || !isText(e.note ?? '', 200)) fail();
    const note = e.note ?? '';
    if (e.type === 'income') {
      if (!personIds.has(e.personId)) fail();
      return { ...base, cents: e.cents, personId: e.personId, note };
    }
    if (e.type === 'expense') {
      if (!CATEGORIES.includes(e.category)) fail();
      return { ...base, cents: e.cents, category: e.category, note };
    }
    return fail();
  });

  return {
    schema: SCHEMA,
    prices: { single: raw.prices.single, double: raw.prices.double },
    people,
    entries,
    includeOwnCoffee: raw.includeOwnCoffee !== false,
    lastBackup: isValidDate(raw.lastBackup) ? raw.lastBackup : null,
  };
}
