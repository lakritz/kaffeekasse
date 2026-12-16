// Speichert alles lokal auf dem Gerät. "?demo" nutzt einen getrennten Speicher.
import { emptyState, validateState } from './logic.js';
import { demoState } from './demo.js';

export const isDemo = new URLSearchParams(location.search).has('demo');
const KEY = isDemo ? 'kaffeekasse-demo' : 'kaffeekasse';

// Liefert { state, damaged }. Unlesbare Daten werden beiseitegelegt, nie überschrieben.
export function load() {
  const raw = localStorage.getItem(KEY);
  if (raw === null) return { state: isDemo ? demoState() : emptyState(), damaged: false };
  try {
    return { state: validateState(JSON.parse(raw)), damaged: false };
  } catch {
    localStorage.setItem(`${KEY}-beschaedigt-${Date.now()}`, raw);
    return { state: emptyState(), damaged: true };
  }
}

export function save(state) {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function onOtherTabChange(callback) {
  addEventListener('storage', (e) => {
    if (e.key === KEY || e.key === null) callback();
  });
}
