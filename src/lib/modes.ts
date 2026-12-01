import { RESULT_WORDS } from './i18n';
import { uid } from './random';
import type { Lang, Mode, ModeOptions, ResultItem, ResultKind } from './types';

const item = (label: string, kind: ResultKind): ResultItem => ({ id: uid(), label, kind });

export const teamLetter = (i: number): string => String.fromCharCode(65 + (i % 26));

export function clampOptions(options: ModeOptions, n: number): ModeOptions {
  return {
    hitCount: Math.max(1, Math.min(Math.max(1, n - 1), Math.round(options.hitCount) || 1)),
    teamCount: Math.max(2, Math.min(Math.max(2, n), Math.round(options.teamCount) || 2)),
  };
}

/** Builds the default (canonical, unshuffled) result list for a mode. Length is always n. */
export function buildResults(mode: Mode, n: number, lang: Lang, rawOptions: ModeOptions): ResultItem[] {
  const w = RESULT_WORDS[lang];
  const o = clampOptions(rawOptions, n);
  switch (mode) {
    case 'winlose':
      return Array.from({ length: n }, (_, i) => (i < o.hitCount ? item(w.win, 'win') : item(w.lose, 'lose')));
    case 'order':
      return Array.from({ length: n }, (_, i) => item(w.order(i + 1), i === 0 ? 'win' : 'neutral'));
    case 'team': {
      const out: ResultItem[] = [];
      for (let i = 0; i < n; i++) out.push(item(w.team(teamLetter(i % o.teamCount)), 'neutral'));
      return out.sort((a, b) => a.label.localeCompare(b.label));
    }
    case 'prize': {
      const prizes = Math.min(3, Math.max(1, n - 1));
      return Array.from({ length: n }, (_, i) => (i < prizes ? item(w.prize(i + 1), 'win') : item(w.lose, 'lose')));
    }
    case 'penalty':
      return Array.from({ length: n }, (_, i) => (i < o.hitCount ? item(w.penalty, 'penalty') : item(w.safe, 'neutral')));
    case 'custom':
      return Array.from({ length: n }, (_, i) => item(`${w.order(i + 1)}`, 'neutral'));
  }
}

/** Modes whose results are fully derived from options (rebuilt whenever the count changes). */
export const isDerivedMode = (mode: Mode): boolean => mode !== 'prize' && mode !== 'custom';

/**
 * Adjusts a result list to length n while keeping user edits where possible.
 * Guarantees results.length === n.
 */
export function resizeResults(
  mode: Mode,
  results: readonly ResultItem[],
  n: number,
  lang: Lang,
  options: ModeOptions,
): ResultItem[] {
  if (isDerivedMode(mode)) return buildResults(mode, n, lang, options);
  const w = RESULT_WORDS[lang];
  const out = results.slice();
  while (out.length < n) {
    out.push(mode === 'prize' ? item(w.lose, 'lose') : item(w.order(out.length + 1), 'neutral'));
  }
  while (out.length > n) {
    // Prefer removing a "lose" item from the end so prizes survive.
    let idx = -1;
    for (let i = out.length - 1; i >= 0; i--) {
      if (out[i].kind === 'lose') {
        idx = i;
        break;
      }
    }
    out.splice(idx === -1 ? out.length - 1 : idx, 1);
  }
  return out;
}
