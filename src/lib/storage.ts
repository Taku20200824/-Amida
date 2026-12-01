import { clampRungs, MAX_PARTICIPANTS, MIN_PARTICIPANTS, rowCountFor, type Rung } from './amida';
import { clampOptions } from './modes';
import { uid } from './random';
import {
  MODES,
  RESULT_KINDS,
  SPEEDS,
  type GameConfig,
  type HistoryEntry,
  type Lang,
  type ResultKind,
  type Settings,
  type Theme,
} from './types';

export const KEYS = {
  settings: 'amida:settings',
  config: 'amida:config',
  history: 'amida:history',
} as const;

export const HISTORY_LIMIT = 100;
const MAX_LABEL = 40;

export function readJSON<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeJSON(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or unavailable (private mode) — the app keeps working in memory.
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, fallback: string): string =>
  typeof v === 'string' ? v.slice(0, MAX_LABEL) : fallback;

export function detectLang(): Lang {
  const nav = typeof navigator !== 'undefined' ? navigator.language.toLowerCase() : 'ja';
  if (nav.startsWith('mn')) return 'mn';
  if (nav.startsWith('en')) return 'en';
  return 'ja';
}

export function defaultSettings(): Settings {
  return { lang: detectLang(), theme: 'system', sound: true, speed: 'normal', hideResults: true };
}

export function sanitizeSettings(raw: unknown): Settings {
  const d = defaultSettings();
  if (!isObj(raw)) return d;
  const langs: Lang[] = ['ja', 'en', 'mn'];
  const themes: Theme[] = ['light', 'dark', 'system'];
  return {
    lang: langs.includes(raw.lang as Lang) ? (raw.lang as Lang) : d.lang,
    theme: themes.includes(raw.theme as Theme) ? (raw.theme as Theme) : d.theme,
    sound: typeof raw.sound === 'boolean' ? raw.sound : d.sound,
    speed: SPEEDS.includes(raw.speed as Settings['speed']) ? (raw.speed as Settings['speed']) : d.speed,
    hideResults: typeof raw.hideResults === 'boolean' ? raw.hideResults : d.hideResults,
  };
}

/**
 * Validates an untrusted config (localStorage or an imported file).
 * Returns null when it cannot be repaired into a consistent game.
 */
export function sanitizeConfig(raw: unknown): GameConfig | null {
  if (!isObj(raw)) return null;
  const mode = MODES.includes(raw.mode as GameConfig['mode']) ? (raw.mode as GameConfig['mode']) : null;
  if (!mode || !Array.isArray(raw.participants) || !Array.isArray(raw.results)) return null;
  const participants = raw.participants
    .slice(0, MAX_PARTICIPANTS)
    .map((p, i) => ({ id: uid(), name: str(isObj(p) ? p.name : p, `#${i + 1}`) }));
  const n = participants.length;
  if (n < MIN_PARTICIPANTS || raw.results.length !== n) return null;
  const results = raw.results.map((r, i) => {
    const o = isObj(r) ? r : {};
    const kind: ResultKind = RESULT_KINDS.includes(o.kind as ResultKind) ? (o.kind as ResultKind) : 'neutral';
    return { id: uid(), label: str(o.label, `#${i + 1}`), kind };
  });
  const opts = isObj(raw.options) ? raw.options : {};
  const options = clampOptions(
    { hitCount: Number(opts.hitCount) || 1, teamCount: Number(opts.teamCount) || 2 },
    n,
  );
  const rows = rowCountFor(n);
  const rawRungs: Rung[] = Array.isArray(raw.rungs)
    ? raw.rungs.filter(isObj).map((r) => ({ row: Number(r.row), col: Number(r.col) }))
    : [];
  return { mode, participants, results, options, rows, rungs: clampRungs(rawRungs, n, rows) };
}

export function sanitizeHistory(raw: unknown): HistoryEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: HistoryEntry[] = [];
  for (const e of raw) {
    if (!isObj(e) || !Array.isArray(e.pairs)) continue;
    const mode = MODES.includes(e.mode as HistoryEntry['mode']) ? (e.mode as HistoryEntry['mode']) : 'custom';
    out.push({
      id: typeof e.id === 'string' ? e.id : uid(),
      at: typeof e.at === 'number' ? e.at : Date.now(),
      mode,
      pairs: e.pairs.filter(isObj).map((p) => ({
        participant: str(p.participant, ''),
        result: str(p.result, ''),
        kind: RESULT_KINDS.includes(p.kind as ResultKind) ? (p.kind as ResultKind) : 'neutral',
      })),
    });
    if (out.length >= HISTORY_LIMIT) break;
  }
  return out;
}
