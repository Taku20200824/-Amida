import { clampRungs, computeMapping, generateRungs, MAX_PARTICIPANTS, MIN_PARTICIPANTS, rowCountFor, type Rung } from './amida';
import { buildResults, clampOptions, resizeResults } from './modes';
import { fisherYates, uid } from './random';
import type { GameConfig, Lang, Mode, ModeOptions, Participant, ResultItem } from './types';

export interface GameState {
  config: GameConfig;
  /** Bottom position j displays results[order[j]]. A uniformly random permutation (Fisher–Yates). */
  order: number[];
  /** Participant indices whose route has fully finished. */
  revealed: number[];
  /** Participant indices whose route is currently animating. */
  tracing: number[];
  gameId: string;
  historySaved: boolean;
}

export type GameAction =
  | { type: 'setCount'; n: number; lang: Lang; defaultName: (i: number) => string }
  | { type: 'addParticipant'; lang: Lang; name: string }
  | { type: 'removeParticipant'; index: number; lang: Lang }
  | { type: 'renameParticipant'; index: number; name: string }
  | { type: 'setParticipants'; names: string[]; lang: Lang }
  | { type: 'updateResult'; index: number; patch: Partial<Omit<ResultItem, 'id'>> }
  | { type: 'setMode'; mode: Mode; lang: Lang }
  | { type: 'setOptions'; options: Partial<ModeOptions>; lang: Lang }
  | { type: 'resetResults'; lang: Lang }
  | { type: 'setRungs'; rungs: Rung[] }
  | { type: 'newLadder' }
  | { type: 'shuffle' }
  | { type: 'reset' }
  | { type: 'start'; index: number }
  | { type: 'startAll' }
  | { type: 'finish'; index: number }
  | { type: 'markSaved' }
  | { type: 'load'; config: GameConfig };

const identity = (n: number) => Array.from({ length: n }, (_, i) => i);
export const randomOrder = (n: number): number[] => fisherYates(identity(n));

export const isStarted = (s: GameState): boolean => s.revealed.length > 0 || s.tracing.length > 0;
export const isComplete = (s: GameState): boolean =>
  s.config.participants.length > 0 && s.revealed.length === s.config.participants.length;

/** Fresh round: new random bottom order, nothing revealed. */
function freshRound(config: GameConfig): GameState {
  return {
    config,
    order: randomOrder(config.participants.length),
    revealed: [],
    tracing: [],
    gameId: uid(),
    historySaved: false,
  };
}

function withCount(config: GameConfig, participants: Participant[], lang: Lang): GameConfig {
  const n = participants.length;
  const options = clampOptions(config.options, n);
  const rows = rowCountFor(n);
  const sameSize = n === config.participants.length;
  return {
    ...config,
    participants,
    options,
    results: resizeResults(config.mode, config.results, n, lang, options),
    rows,
    rungs: sameSize ? config.rungs : generateRungs(n, rows),
  };
}

export function createConfig(n: number, lang: Lang, nameFor: (i: number) => string, mode: Mode = 'winlose'): GameConfig {
  const count = clampCount(n);
  const options = clampOptions({ hitCount: 1, teamCount: 2 }, count);
  const rows = rowCountFor(count);
  return {
    mode,
    participants: Array.from({ length: count }, (_, i) => ({ id: uid(), name: nameFor(i + 1) })),
    results: buildResults(mode, count, lang, options),
    options,
    rows,
    rungs: generateRungs(count, rows),
  };
}

export const createState = (config: GameConfig): GameState => freshRound(config);

export const clampCount = (n: number): number =>
  Math.max(MIN_PARTICIPANTS, Math.min(MAX_PARTICIPANTS, Math.round(n) || MIN_PARTICIPANTS));

export function gameReducer(state: GameState, action: GameAction): GameState {
  const { config } = state;
  const locked = isStarted(state);
  switch (action.type) {
    case 'setCount': {
      if (locked) return state;
      const n = clampCount(action.n);
      if (n === config.participants.length) return state;
      const participants = config.participants.slice(0, n);
      while (participants.length < n) participants.push({ id: uid(), name: action.defaultName(participants.length + 1) });
      return freshRound(withCount(config, participants, action.lang));
    }
    case 'addParticipant': {
      if (locked || config.participants.length >= MAX_PARTICIPANTS) return state;
      return freshRound(withCount(config, [...config.participants, { id: uid(), name: action.name }], action.lang));
    }
    case 'removeParticipant': {
      if (locked || config.participants.length <= MIN_PARTICIPANTS) return state;
      const participants = config.participants.filter((_, i) => i !== action.index);
      return freshRound(withCount(config, participants, action.lang));
    }
    case 'renameParticipant': {
      if (locked) return state;
      const participants = config.participants.map((p, i) => (i === action.index ? { ...p, name: action.name } : p));
      return { ...state, config: { ...config, participants } };
    }
    case 'setParticipants': {
      if (locked) return state;
      const names = action.names.map((s) => s.trim()).filter(Boolean).slice(0, MAX_PARTICIPANTS);
      if (names.length < MIN_PARTICIPANTS) return state;
      const participants = names.map((name, i) => ({ id: config.participants[i]?.id ?? uid(), name }));
      return freshRound(withCount(config, participants, action.lang));
    }
    case 'updateResult': {
      if (locked) return state;
      const results = config.results.map((r, i) => (i === action.index ? { ...r, ...action.patch } : r));
      return { ...state, config: { ...config, results } };
    }
    case 'setMode': {
      if (locked || action.mode === config.mode) return state;
      const n = config.participants.length;
      return freshRound({ ...config, mode: action.mode, results: buildResults(action.mode, n, action.lang, config.options) });
    }
    case 'setOptions': {
      if (locked) return state;
      const n = config.participants.length;
      const options = clampOptions({ ...config.options, ...action.options }, n);
      return freshRound({ ...config, options, results: buildResults(config.mode, n, action.lang, options) });
    }
    case 'resetResults': {
      if (locked) return state;
      const n = config.participants.length;
      return freshRound({ ...config, results: buildResults(config.mode, n, action.lang, config.options) });
    }
    case 'setRungs': {
      if (locked) return state;
      return { ...state, config: { ...config, rungs: clampRungs(action.rungs, config.participants.length, config.rows) } };
    }
    case 'newLadder':
      return freshRound({ ...config, rungs: generateRungs(config.participants.length, config.rows) });
    case 'shuffle':
      if (locked) return state;
      return freshRound(config);
    case 'reset':
      // Re-shuffle on reset: once routes were shown, the old mapping is public knowledge.
      return freshRound(config);
    case 'start': {
      const { index } = action;
      if (index < 0 || index >= config.participants.length) return state;
      if (state.revealed.includes(index) || state.tracing.includes(index)) return state;
      return { ...state, tracing: [...state.tracing, index] };
    }
    case 'startAll': {
      const pending = identity(config.participants.length).filter(
        (i) => !state.revealed.includes(i) && !state.tracing.includes(i),
      );
      if (pending.length === 0) return state;
      return { ...state, tracing: [...state.tracing, ...pending] };
    }
    case 'finish': {
      if (!state.tracing.includes(action.index)) return state;
      return {
        ...state,
        tracing: state.tracing.filter((i) => i !== action.index),
        revealed: [...state.revealed, action.index],
      };
    }
    case 'markSaved':
      return { ...state, historySaved: true };
    case 'load':
      return freshRound(action.config);
  }
}

/** Result reached by participant i — derived from the same ladder the animation uses. */
export function resultIndexFor(state: GameState, mapping: readonly number[], participant: number): number {
  return state.order[mapping[participant]];
}

export function computeOutcome(state: GameState): { mapping: number[]; resultOf: number[] } {
  const { config } = state;
  const n = config.participants.length;
  const mapping = computeMapping(config.rungs, n, config.rows);
  return { mapping, resultOf: mapping.map((col) => state.order[col]) };
}
