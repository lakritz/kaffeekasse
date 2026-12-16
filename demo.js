// Erfundene Beispieldaten, nur über "?demo" erreichbar.
import { emptyState, isoDate } from './logic.js';

export function demoState() {
  const now = new Date();
  // Tag im Monat "vor n Monaten", nie in der Zukunft.
  const day = (monthsAgo, d) => {
    const date = new Date(now.getFullYear(), now.getMonth() - monthsAgo, d);
    return isoDate(date > now ? now : date);
  };
  const people = ['Anna', 'Jonas', 'Petra', 'Murat'].map((name, i) => ({ id: `p${i}`, name, hidden: false }));
  let n = 0;
  const id = () => `demo${n++}`;
  const expense = (date, cents, category, note = '') => ({ id: id(), type: 'expense', date, cents, category, note });
  const income = (date, cents, p, note = '') => ({ id: id(), type: 'income', date, cents, personId: `p${p}`, note });
  const coffee = (date, single, double) => ({ id: id(), type: 'coffee', date, single, double, priceSingle: 20, priceDouble: 40 });
  return {
    ...emptyState(),
    people,
    entries: [
      expense(day(3, 2), 7100, 'Bohnen', '4 kg Espresso'),
      income(day(3, 20), 2000, 0), income(day(3, 22), 1600, 1), coffee(day(3, 28), 12, 20),
      expense(day(2, 9), 1950, 'Reparatur', 'Dichtungen'),
      income(day(2, 18), 1600, 2), income(day(2, 19), 1800, 1), income(day(2, 24), 1200, 3), coffee(day(2, 27), 14, 22),
      expense(day(1, 4), 3520, 'Bohnen', '2 kg Espresso'), expense(day(1, 12), 1200, 'Filter'),
      income(day(1, 17), 1600, 2), income(day(1, 18), 1000, 0), income(day(1, 25), 1600, 1), coffee(day(1, 27), 11, 19),
      expense(day(0, 3), 1290, 'Filter'), expense(day(0, 5), 3580, 'Bohnen', '2 kg Espresso'),
      income(day(0, 7), 1800, 0, 'Strichliste'), coffee(day(0, 8), 8, 12),
    ],
    lastBackup: isoDate(now),
  };
}
