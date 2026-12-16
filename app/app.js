import * as L from './logic.js';
import { load, save, isDemo, onOtherTabChange } from './store.js';

const { formatEuro } = L;

// ---------- Kleine Helfer ----------

// Baut Elemente; Texte landen immer als Text im Dokument, nie als HTML.
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'style') Object.assign(el.style, value);
    else if (key === 'value') el.value = value;
    else if (key === 'checked') el.checked = value;
    else el.setAttribute(key === 'cls' ? 'class' : key, value === true ? '' : value);
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

const ICONS = {
  cup: ['M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z', 'M16 10h1.5a2.5 2.5 0 0 1 0 5H16', 'M9 3v2.5M12 3v2.5'],
  cups: ['M4 9h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z', 'M17 10h1.5a2.5 2.5 0 0 1 0 5H17', 'M7.5 3v2.5M10.5 3v2.5M13.5 3v2.5', 'M4 13h13'],
  list: ['M8 6h12M8 12h12M8 18h12', 'M4 6h.01M4 12h.01M4 18h.01'],
  chart: ['M4 20h16', 'M7 20v-7M12 20V5M17 20v-10'],
  gear: ['M4 7h9M17 7h3M4 17h3M11 17h9', 'M15 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z', 'M9 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4z'],
  plus: ['M12 5v14M5 12h14'],
  minus: ['M5 12h14'],
};

function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of ICONS[name]) {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

const asDate = (iso) => {
  const [y, m = 1, d = 1] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const fmt = (options) => {
  const f = new Intl.DateTimeFormat('de-DE', options);
  return (iso) => f.format(asDate(iso));
};
const dayLabel = fmt({ weekday: 'short', day: 'numeric', month: 'short' });
const fullDate = fmt({ day: 'numeric', month: 'long', year: 'numeric' });
const monthLabel = fmt({ month: 'long', year: 'numeric' });
const monthShort = fmt({ month: 'short' });

const cups = (single, double) =>
  [single && `${single} Single`, double && `${double} Double`].filter(Boolean).join(', ');

// ---------- Zustand ----------

const loaded = load();
let state = loaded.state;
let tab = 'home';
let range = '6';
let selectedPeriod = null;

// Speichert zuerst; nur was gespeichert ist, wird auch angezeigt.
function commit(next) {
  try {
    save(next);
  } catch {
    toast('Speichern hat nicht geklappt. Bitte sichere deine Daten unter „Mehr“.');
    return false;
  }
  state = next;
  render();
  return true;
}

let toastTimer;
function toast(text, undoState) {
  const box = document.getElementById('toast');
  const close = () => {
    clearTimeout(toastTimer);
    box.replaceChildren();
  };
  clearTimeout(toastTimer);
  box.replaceChildren(h('div', {}, h('span', {}, text),
    undoState && h('button', { type: 'button', onclick: () => { close(); commit(undoState); } }, 'Rückgängig')));
  toastTimer = setTimeout(close, 6000);
}

function commitWithUndo(next, text) {
  const before = state;
  if (commit(next)) toast(text, before);
}

// ---------- Übersicht ----------

const moneyRow = (label, cents, cls = '') =>
  h('div', { cls: 'row' }, h('span', {}, label), h('span', { cls: `num ${cls}` }, formatEuro(cents, { sign: true })));

function homeView() {
  const t = L.totals(state.entries);
  const mood = t.result < 0 ? ['bad', 'Im Minus'] : t.result > 0 ? ['good', 'Im Plus'] : ['', 'Ausgeglichen'];
  const drink = (kind, name, iconName) =>
    h('button', {
      type: 'button', cls: 'tile', 'aria-label': `${name} eintragen, ${formatEuro(state.prices[kind])}`,
      onclick: () => commitWithUndo(L.addCoffee(state, { [kind]: 1 }), `${name} eingetragen`),
    }, icon(iconName), h('span', {}, name), h('span', { cls: 'sub' }, formatEuro(state.prices[kind])));

  return [
    h('h1', {}, 'Kaffeekasse'),
    L.backupDue(state) && h('div', { cls: 'notice' },
      h('span', {}, 'Zeit für eine Datensicherung.'),
      h('button', { type: 'button', onclick: exportBackup }, 'Sichern')),
    h('section', { cls: 'card', 'aria-label': 'Stand' },
      h('div', { cls: 'result' },
        h('p', { cls: `strong ${mood[0]}` }, mood[1]),
        h('p', { cls: `big num ${mood[0]}` }, formatEuro(t.result)),
        h('p', { cls: 'sub' }, 'mit deinem eigenen Kaffee')),
      h('div', { cls: 'row' }, h('span', {}, 'Einnahmen'), h('span', { cls: 'num' }, formatEuro(t.income, { sign: true }))),
      moneyRow('Mein Kaffee', t.coffee),
      moneyRow('Ausgaben', -t.expense)),
    h('p', { cls: 'hint' }, t.cash < 0
      ? `Aus deiner Tasche bezahlt: ${formatEuro(-t.cash)}`
      : `Geld übrig in der Kasse: ${formatEuro(t.cash)}`),
    h('h2', {}, 'Ich trinke gerade'),
    h('div', { cls: 'grid2' }, drink('single', 'Single', 'cup'), drink('double', 'Double', 'cups')),
    h('div', { cls: 'stack' },
      h('button', { type: 'button', cls: 'btn', onclick: () => coffeeSheet() }, 'Mehrere nachtragen')),
    h('h2', {}, 'Geld eintragen'),
    h('div', { cls: 'grid2' },
      h('button', { type: 'button', cls: 'btn', onclick: () => moneySheet('expense') }, icon('minus'), 'Ausgabe'),
      h('button', { type: 'button', cls: 'btn', onclick: () => moneySheet('income') }, icon('plus'), 'Einnahme')),
  ];
}

// ---------- Verlauf ----------

const personName = (id) => state.people.find((p) => p.id === id)?.name ?? 'Unbekannt';

function describe(e) {
  if (e.type === 'coffee') return { title: 'Mein Kaffee', info: cups(e.single, e.double), cents: L.entryAmount(e) };
  if (e.type === 'income') return { title: personName(e.personId), info: e.note, cents: e.cents };
  return { title: e.category, info: e.note, cents: -e.cents };
}

const editEntry = (e) => (e.type === 'coffee' ? coffeeSheet(e) : moneySheet(e.type, e));

function historyView() {
  // Neueste zuerst; am selben Tag steht der zuletzt angelegte Eintrag oben.
  const sorted = state.entries.map((e, i) => ({ e, i }))
    .sort((a, b) => (a.e.date < b.e.date ? 1 : a.e.date > b.e.date ? -1 : b.i - a.i)).map(({ e }) => e);
  const months = Map.groupBy ? Map.groupBy(sorted, (e) => e.date.slice(0, 7)) : groupByMonth(sorted);
  return [
    h('h1', {}, 'Verlauf'),
    !sorted.length && h('div', { cls: 'card empty' }, 'Noch keine Einträge. Trage in der Übersicht deinen ersten Kaffee oder eine Ausgabe ein.'),
    ...[...months].flatMap(([month, entries]) => [
      h('h2', {}, monthLabel(month)),
      h('div', { cls: 'card' }, entries.map((e) => {
        const d = describe(e);
        return h('button', { type: 'button', cls: 'row', onclick: () => editEntry(e) },
          h('span', {}, h('span', {}, d.title), h('br'),
            h('span', { cls: 'sub' }, [dayLabel(e.date), d.info].filter(Boolean).join(' · '))),
          h('span', { cls: 'num' }, formatEuro(d.cents, { sign: true })));
      })),
    ]),
    sorted.length > 0 && h('p', { cls: 'hint' }, 'Tippe einen Eintrag an, um ihn zu ändern oder zu löschen.'),
  ];
}

function groupByMonth(entries) {
  const map = new Map();
  for (const e of entries) {
    const key = e.date.slice(0, 7);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(e);
  }
  return map;
}

// ---------- Auswertung ----------

const legendRow = (cls, label, cents) =>
  h('div', { cls: 'row' }, h('span', {}, h('span', { cls: `key c-${cls}` }), label), h('span', { cls: 'num' }, formatEuro(cents)));

function statsView() {
  const own = state.includeOwnCoffee;
  const entries = L.entriesInRange(state.entries, range);
  const t = L.totals(entries);
  const balance = own ? t.result : t.cash;
  const ranges = [['6', '6 Monate'], ['12', '12 Monate'], ['all', 'Gesamt']];

  return [
    h('h1', {}, 'Auswertung'),
    h('div', { cls: 'seg', role: 'group', 'aria-label': 'Zeitraum' }, ranges.map(([value, label]) =>
      h('button', {
        type: 'button', 'aria-pressed': String(range === value),
        onclick: () => { range = value; selectedPeriod = null; render(); },
      }, label))),
    h('div', { cls: 'card' },
      legendRow('income', 'Einnahmen', t.income),
      own && legendRow('own', 'Mein Kaffee', t.coffee),
      legendRow('expense', 'Ausgaben', t.expense),
      h('div', { cls: 'row strong' }, h('span', {}, 'Differenz'),
        h('span', { cls: `num ${balance < 0 ? 'bad' : 'good'}` }, formatEuro(balance, { sign: true })))),
    h('div', { cls: 'card', style: { marginTop: '12px' } },
      h('label', { cls: 'row' }, h('span', {}, 'Meinen Kaffee mitrechnen'),
        h('input', {
          type: 'checkbox', role: 'switch', cls: 'switch', checked: own,
          onchange: (ev) => commit({ ...state, includeOwnCoffee: ev.target.checked }),
        }))),
    h('h2', {}, 'Gegenüberstellung'),
    entries.length ? chartCard(entries, own) : h('div', { cls: 'card empty' }, 'In diesem Zeitraum gibt es keine Einträge.'),
    ...shareCard('Ausgaben nach Zweck', 'expense', L.expensesByCategory(entries), (key) => key),
    ...shareCard('Einnahmen nach Person', 'income', L.incomeByPerson(entries), personName),
  ];
}

function chartCard(entries, own) {
  const list = L.periods(entries, range);
  const max = L.niceMax(Math.max(...list.map((p) => Math.max(p.income + (own ? p.coffee : 0), p.expense))));
  const yearly = list[0].key.length === 4;
  const longName = (key) => (yearly ? key : monthLabel(key));
  const shortName = (key) => (yearly ? key : monthShort(key).replace('.', '').slice(0, list.length > 6 ? 1 : 3));
  const pct = (cents) => `${(cents / max) * 100}%`;
  const axisText = (cents) => `${(cents / 100).toLocaleString('de-DE')} €`;
  if (!list.some((p) => p.key === selectedPeriod)) {
    selectedPeriod = (list.findLast((p) => p.income || p.coffee || p.expense) ?? list.at(-1)).key;
  }

  const detail = h('div', { cls: 'detail', 'aria-live': 'polite' });
  const line = (label, cents, options) => h('div', {}, h('span', {}, label), h('span', { cls: 'num' }, formatEuro(cents, options)));
  const showDetail = () => {
    const p = list.find((x) => x.key === selectedPeriod);
    detail.replaceChildren(h('div', { cls: 'strong' }, longName(p.key)),
      line('Einnahmen', p.income), ...(own ? [line('Mein Kaffee', p.coffee)] : []), line('Ausgaben', p.expense),
      line('Differenz', own ? p.result : p.cash, { sign: true }));
  };
  const bar = (cls, cents) => cents > 0 && h('i', { cls: `c-${cls}`, style: { height: pct(cents), minHeight: '2px' } });
  const columns = list.map((p) => h('button', {
    type: 'button', cls: 'col', 'aria-pressed': String(p.key === selectedPeriod), 'aria-label': longName(p.key),
    onclick: () => {
      selectedPeriod = p.key;
      columns.forEach((c, i) => c.setAttribute('aria-pressed', String(list[i].key === selectedPeriod)));
      showDetail();
    },
  },
  h('span', { cls: 'barstack' }, own && bar('own', p.coffee), bar('income', p.income)),
  h('span', { cls: 'barstack' }, bar('expense', p.expense))));
  showDetail();

  return h('div', { cls: 'card pad' },
    h('div', { cls: 'plot' },
      h('div', { cls: 'axis', 'aria-hidden': 'true' },
        [0, 50, 100].map((top) => h('span', { style: { top: `${top}%` } }, axisText(max * (1 - top / 100))))),
      h('div', { cls: 'bars' },
        h('span', { cls: 'gridline', style: { top: '0' } }), h('span', { cls: 'gridline', style: { top: '50%' } }), columns),
      h('div', { cls: 'xlabels', 'aria-hidden': 'true' }, list.map((p) => h('span', {}, shortName(p.key))))),
    detail);
}

function shareCard(title, cls, rows, nameOf) {
  if (!rows.length) return [];
  return [
    h('h2', {}, title),
    h('div', { cls: 'card', style: { padding: '6px 0' } }, rows.map(({ key, cents }) =>
      h('div', { cls: 'hbar' },
        h('div', {}, h('span', {}, nameOf(key)), h('span', { cls: 'num' }, formatEuro(cents))),
        h('i', { cls: `c-${cls}`, style: { width: `${(cents / rows[0].cents) * 100}%` } })))),
  ];
}

// ---------- Mehr ----------

function settingsView() {
  const visible = state.people.filter((p) => !p.hidden);
  return [
    h('h1', {}, 'Mehr'),
    h('h2', {}, 'Preise'),
    h('div', { cls: 'card' }, [['single', 'Single'], ['double', 'Double']].map(([kind, name]) =>
      h('button', { type: 'button', cls: 'row', onclick: () => priceSheet(kind, name) },
        h('span', {}, name), h('span', { cls: 'num link' }, formatEuro(state.prices[kind]))))),
    h('p', { cls: 'hint' }, 'Neue Preise gelten nur für neue Kaffees.'),
    h('h2', {}, 'Personen'),
    h('div', { cls: 'card' },
      visible.map((p) => h('button', { type: 'button', cls: 'row', onclick: () => personSheet(p) },
        h('span', {}, p.name), h('span', { cls: 'link' }, 'Ändern'))),
      h('button', { type: 'button', cls: 'row link', onclick: () => personSheet() }, 'Person hinzufügen')),
    h('h2', {}, 'Datensicherung'),
    h('div', { cls: 'card' },
      h('button', { type: 'button', cls: 'row link', onclick: exportBackup }, 'Sicherung speichern'),
      h('button', { type: 'button', cls: 'row link', onclick: importBackup }, 'Sicherung einspielen')),
    h('p', { cls: 'hint' }, `Letzte Sicherung: ${state.lastBackup ? fullDate(state.lastBackup) : 'noch keine'}. `
      + 'Deine Einträge liegen nur auf diesem Gerät. Löschst du die App, sind sie ohne Sicherung weg.'),
    h('div', { cls: 'stack', style: { marginTop: '28px' } },
      h('button', { type: 'button', cls: 'btn danger', onclick: deleteAll }, 'Alle Daten löschen')),
  ];
}

async function exportBackup() {
  const stamped = { ...state, lastBackup: L.isoDate() };
  const name = `kaffeekasse-${L.isoDate()}.json`;
  const file = new File([JSON.stringify(stamped, null, 2)], name, { type: 'application/json' });
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
    } catch (error) {
      if (error.name !== 'AbortError') toast('Teilen hat nicht geklappt. Versuche es noch einmal.');
      return;
    }
  } else {
    const url = URL.createObjectURL(file);
    const a = h('a', { href: url, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
  if (commit({ ...state, lastBackup: L.isoDate() })) toast('Sicherung erstellt');
}

function importBackup() {
  const input = h('input', { type: 'file', accept: '.json,application/json', style: { display: 'none' } });
  input.addEventListener('change', async () => {
    const file = input.files[0];
    input.remove();
    if (!file) return;
    let next;
    try {
      next = L.validateState(JSON.parse(await file.text()));
    } catch {
      toast('Diese Datei ist keine gültige Kaffeekasse-Sicherung.');
      return;
    }
    const ok = !state.entries.length || await ask({
      title: 'Daten ersetzen?',
      text: `Deine ${state.entries.length} Einträge werden durch die ${next.entries.length} aus der Sicherung ersetzt.`,
      action: 'Ersetzen',
    });
    if (ok) commitWithUndo(next, 'Sicherung eingespielt');
  });
  document.body.append(input);
  input.click();
}

async function deleteAll() {
  const ok = await ask({
    title: 'Alle Daten löschen?',
    text: 'Einträge, Personen und Preise werden gelöscht. Speichere vorher eine Sicherung, wenn du sie noch brauchst.',
    action: 'Alles löschen',
  });
  if (ok) commitWithUndo(L.emptyState(), 'Alle Daten gelöscht');
}

// ---------- Dialoge ----------

function ask({ title, text, action }) {
  return new Promise((resolve) => {
    const dialog = h('dialog', { cls: 'alert', 'aria-label': title },
      h('h2', {}, title), h('p', { cls: 'sub' }, text),
      h('div', { cls: 'stack' },
        h('button', { type: 'button', cls: 'btn danger', onclick: () => dialog.close('ok') }, action),
        h('button', { type: 'button', cls: 'btn', onclick: () => dialog.close() }, 'Abbrechen')));
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(dialog.returnValue === 'ok');
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}

function closeSheet(dialog) {
  dialog.close();
  dialog.remove();
}

// onSave gibt true zurück, wenn gespeichert wurde und der Dialog zugehen darf.
function sheet({ title, body, onSave, focus }) {
  const trySave = () => {
    if (onSave()) closeSheet(dialog);
  };
  const dialog = h('dialog', { cls: 'sheet', 'aria-label': title },
    h('div', { cls: 'sheethead' },
      h('button', { type: 'button', onclick: () => closeSheet(dialog) }, 'Abbrechen'),
      h('h2', { tabindex: '-1' }, title),
      h('button', { type: 'button', onclick: trySave }, 'Sichern')),
    h('div', { cls: 'sheetbody' }, body));
  dialog.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('input:not([type="date"])')) {
      e.preventDefault();
      trySave();
    }
  });
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  (focus ?? dialog.querySelector('h2')).focus();
  return dialog;
}

let fieldCount = 0;
function field(label, control, { group = false } = {}) {
  const id = `f${fieldCount++}`;
  const error = h('p', { cls: 'err', id: `${id}e`, role: 'alert' });
  if (!group) {
    control.id = id;
    control.setAttribute('aria-describedby', `${id}e`);
  }
  const el = h('div', { cls: 'field', role: group && 'group', 'aria-label': group && label },
    group ? h('span', { cls: 'label' }, label) : h('label', { for: id }, label), control, error);
  el.addEventListener('input', () => { error.textContent = ''; });
  el.addEventListener('click', () => { error.textContent = ''; });
  el.setError = (text) => { error.textContent = text; };
  return el;
}

const dateInput = (value) => h('input', { type: 'date', cls: 'input', value, max: L.isoDate(), required: true });
const amountInput = (cents) => h('input', {
  type: 'text', inputmode: 'decimal', autocomplete: 'off', cls: 'input amount', placeholder: '0,00',
  value: cents === undefined ? '' : L.centsToInput(cents),
});

function checkDate(input, fieldEl) {
  if (!L.isValidDate(input.value)) fieldEl.setError('Wähle ein Datum.');
  else if (input.value > L.isoDate()) fieldEl.setError('Das Datum liegt in der Zukunft.');
  else return true;
  return false;
}

const deleteButton = (entry, getDialog) => h('button', {
  type: 'button', cls: 'btn danger',
  onclick: () => {
    closeSheet(getDialog());
    commitWithUndo(L.deleteEntry(state, entry.id), 'Eintrag gelöscht');
  },
}, 'Eintrag löschen');

function chips(options, selected, onSelect) {
  const buttons = options.map(([value, label]) => h('button', {
    type: 'button', 'aria-pressed': String(value === selected),
    onclick: () => {
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(options[i][0] === value)));
      onSelect(value);
    },
  }, label));
  return h('div', { cls: 'chips' }, buttons);
}

const NEW_PERSON = '+';

function moneySheet(type, entry) {
  const isIncome = type === 'income';
  const amount = amountInput(entry?.cents);
  const date = dateInput(entry?.date ?? L.isoDate());
  const note = h('input', { type: 'text', cls: 'input', maxlength: 200, autocomplete: 'off', value: entry?.note ?? '', placeholder: isIncome ? 'z. B. Strichliste November' : 'z. B. 2 kg Espresso' });
  const newName = h('input', { type: 'text', cls: 'input', maxlength: 40, autocomplete: 'off', placeholder: 'Name', 'aria-label': 'Name der neuen Person' });

  const people = state.people.filter((p) => !p.hidden || p.id === entry?.personId);
  let choice = isIncome ? entry?.personId ?? (people.length ? null : NEW_PERSON) : entry?.category ?? L.CATEGORIES[0];
  newName.hidden = choice !== NEW_PERSON;
  const options = isIncome
    ? [...people.map((p) => [p.id, p.name]), [NEW_PERSON, 'Neue Person']]
    : L.CATEGORIES.map((c) => [c, c]);
  const choiceBox = h('div', {}, chips(options, choice, (value) => {
    choice = value;
    newName.hidden = value !== NEW_PERSON;
    if (value === NEW_PERSON) newName.focus();
  }), isIncome && newName);

  const amountField = field('Betrag in Euro', amount);
  const choiceField = field(isIncome ? 'Von wem?' : 'Wofür?', choiceBox, { group: true });
  const dateField = field('Datum', date);

  const dialog = sheet({
    title: entry ? 'Eintrag ändern' : isIncome ? 'Neue Einnahme' : 'Neue Ausgabe',
    focus: entry ? undefined : amount,
    body: [amountField, choiceField, dateField, field('Notiz (optional)', note),
      entry && deleteButton(entry, () => dialog)],
    onSave: () => {
      const cents = L.parseAmount(amount.value);
      let ok = checkDate(date, dateField);
      if (!cents) {
        amountField.setError('Gib einen Betrag ein, zum Beispiel 35,80.');
        ok = false;
      }
      if (isIncome && (choice === null || (choice === NEW_PERSON && !newName.value.trim()))) {
        choiceField.setError(choice === null ? 'Wähle eine Person.' : 'Gib einen Namen ein.');
        ok = false;
      }
      if (!ok) return false;

      let next = state;
      let personId = choice;
      if (isIncome && choice === NEW_PERSON) {
        const added = L.addPerson(state, newName.value);
        next = added.state;
        personId = added.person.id;
      }
      const base = { id: entry?.id ?? L.newId(), type, date: date.value, cents, note: note.value.trim() };
      const saved = commit(L.saveEntry(next, isIncome ? { ...base, personId } : { ...base, category: choice }));
      if (saved) toast(isIncome ? 'Einnahme gespeichert' : 'Ausgabe gespeichert');
      return saved;
    },
  });
}

function stepper(label, value) {
  const input = h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', value: String(value), 'aria-label': `Anzahl ${label}`, onfocus: (e) => e.target.select() });
  const read = () => (/^\d{1,3}$/.test(input.value.trim()) ? Number(input.value) : input.value.trim() === '' ? 0 : null);
  const step = (by) => () => { input.value = String(Math.min(999, Math.max(0, (read() ?? 0) + by))); };
  const el = h('div', { cls: 'row' }, h('span', {}, label), h('div', { cls: 'stepper' },
    h('button', { type: 'button', 'aria-label': `${label} weniger`, onclick: step(-1) }, '−'), input,
    h('button', { type: 'button', 'aria-label': `${label} mehr`, onclick: step(1) }, '+')));
  return { el, read };
}

function coffeeSheet(entry) {
  const single = stepper('Single', entry?.single ?? 0);
  const double = stepper('Double', entry?.double ?? 0);
  const date = dateInput(entry?.date ?? L.isoDate());
  const dateField = field('Datum', date);
  const cupsField = field('Anzahl', h('div', { cls: 'card' }, single.el, double.el), { group: true });

  const dialog = sheet({
    title: entry ? 'Mein Kaffee' : 'Kaffee nachtragen',
    body: [cupsField, dateField, entry && deleteButton(entry, () => dialog)],
    onSave: () => {
      const s = single.read();
      const d = double.read();
      let ok = checkDate(date, dateField);
      if (s === null || d === null || s + d === 0) {
        cupsField.setError(s === null || d === null ? 'Gib ganze Zahlen ein.' : 'Trage mindestens einen Kaffee ein.');
        ok = false;
      }
      if (!ok) return false;
      const saved = commit(entry
        ? L.saveEntry(state, { ...entry, single: s, double: d, date: date.value })
        : L.addCoffee(state, { single: s, double: d, date: date.value }));
      if (saved) toast(`${cups(s, d)} gespeichert`);
      return saved;
    },
  });
}

function priceSheet(kind, name) {
  const amount = amountInput(state.prices[kind]);
  const amountField = field('Preis in Euro', amount);
  sheet({
    title: `Preis ${name}`,
    focus: amount,
    body: [amountField],
    onSave: () => {
      const cents = L.parseAmount(amount.value);
      if (cents === null) {
        amountField.setError('Gib einen Preis ein, zum Beispiel 0,20.');
        return false;
      }
      return commit({ ...state, prices: { ...state.prices, [kind]: cents } });
    },
  });
}

function personSheet(person) {
  const name = h('input', { type: 'text', cls: 'input', maxlength: 40, autocomplete: 'off', value: person?.name ?? '' });
  const nameField = field('Name', name);
  const dialog = sheet({
    title: person ? 'Person ändern' : 'Neue Person',
    focus: name,
    body: [nameField, person && h('button', {
      type: 'button', cls: 'btn danger',
      onclick: () => {
        closeSheet(dialog);
        commitWithUndo(L.removePerson(state, person.id), `${person.name} entfernt`);
      },
    }, 'Person entfernen'),
    person && h('p', { cls: 'hint' }, 'Bisherige Zahlungen bleiben in der Auswertung erhalten.')],
    onSave: () => {
      if (!name.value.trim()) {
        nameField.setError('Gib einen Namen ein.');
        return false;
      }
      const next = person ? L.renamePerson(state, person.id, name.value) : L.addPerson(state, name.value).state;
      if (!next) {
        nameField.setError('Diesen Namen gibt es schon.');
        return false;
      }
      return commit(next);
    },
  });
}

// ---------- Aufbau ----------

const TABS = {
  home: ['Übersicht', 'cup', homeView],
  history: ['Verlauf', 'list', historyView],
  stats: ['Auswertung', 'chart', statsView],
  settings: ['Mehr', 'gear', settingsView],
};

function render() {
  const view = document.getElementById('view');
  const demoNotice = isDemo && h('div', { cls: 'notice' },
    h('span', {}, 'Beispieldaten zum Ausprobieren'), h('a', { href: './' }, 'Leere App öffnen'));
  view.replaceChildren(...[demoNotice, ...TABS[tab][2]()].filter(Boolean));
  document.getElementById('tabs').replaceChildren(...Object.entries(TABS).map(([key, [label, iconName]]) =>
    h('button', {
      type: 'button', 'aria-current': key === tab && 'page',
      onclick: () => {
        tab = key;
        render();
        scrollTo(0, 0);
        view.focus({ preventScroll: true });
      },
    }, icon(iconName), h('span', {}, label))));
}

render();
if (loaded.damaged) toast('Die gespeicherten Daten waren nicht lesbar. Spiele unter „Mehr“ eine Sicherung ein.');

onOtherTabChange(() => {
  state = load().state;
  render();
});

// Nach Mitternacht oder langer Pause soll "heute" stimmen.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) render();
});

navigator.storage?.persist?.().catch(() => {});

// Am Mac ohne Offline-Speicher, damit Änderungen sofort sichtbar sind ("?sw" schaltet ihn zum Testen ein).
const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
if ('serviceWorker' in navigator && (!isLocal || new URLSearchParams(location.search).has('sw'))) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
