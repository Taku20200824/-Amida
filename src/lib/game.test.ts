import { describe, expect, it } from 'vitest';
import { computeMapping, isPermutation, isValidLadder } from './amida';
import { computeOutcome, createConfig, createState, gameReducer, isComplete, isStarted, type GameState } from './game';
import { buildResults, resizeResults } from './modes';
import { sanitizeConfig } from './storage';
import { MODES } from './types';

const nameFor = (i: number) => `P${i}`;
const lang = 'ja' as const;

function fresh(n = 5): GameState {
  return createState(createConfig(n, lang, nameFor));
}

describe('mode result builders', () => {
  it('always produce exactly n results for every mode and size', () => {
    for (const mode of MODES) {
      for (let n = 2; n <= 30; n++) {
        const results = buildResults(mode, n, lang, { hitCount: 3, teamCount: 4 });
        expect(results).toHaveLength(n);
      }
    }
  });
  it('win/lose respects hit count and keeps at least one loser', () => {
    const r = buildResults('winlose', 5, lang, { hitCount: 2, teamCount: 2 });
    expect(r.filter((x) => x.kind === 'win')).toHaveLength(2);
    const capped = buildResults('winlose', 3, lang, { hitCount: 9, teamCount: 2 });
    expect(capped.filter((x) => x.kind === 'win')).toHaveLength(2);
  });
  it('team mode splits evenly', () => {
    const r = buildResults('team', 10, lang, { hitCount: 1, teamCount: 3 });
    const sizes = new Map<string, number>();
    r.forEach((x) => sizes.set(x.label, (sizes.get(x.label) ?? 0) + 1));
    expect(sizes.size).toBe(3);
    const v = [...sizes.values()];
    expect(Math.max(...v) - Math.min(...v)).toBeLessThanOrEqual(1);
  });
  it('resize keeps custom edits and matches length', () => {
    const base = buildResults('custom', 4, lang, { hitCount: 1, teamCount: 2 }).map((r, i) => ({ ...r, label: `X${i}` }));
    const bigger = resizeResults('custom', base, 6, lang, { hitCount: 1, teamCount: 2 });
    expect(bigger).toHaveLength(6);
    expect(bigger.slice(0, 4).map((r) => r.label)).toEqual(['X0', 'X1', 'X2', 'X3']);
    const smaller = resizeResults('custom', base, 2, lang, { hitCount: 1, teamCount: 2 });
    expect(smaller).toHaveLength(2);
  });
});

describe('game reducer', () => {
  it('keeps participants and results in sync through every edit', () => {
    let s = fresh(5);
    const check = () => {
      expect(s.config.results).toHaveLength(s.config.participants.length);
      expect(s.order).toHaveLength(s.config.participants.length);
      expect(isPermutation(s.order)).toBe(true);
      expect(isValidLadder(s.config.rungs, s.config.participants.length, s.config.rows)).toBe(true);
    };
    check();
    s = gameReducer(s, { type: 'setCount', n: 12, lang, defaultName: nameFor });
    check();
    s = gameReducer(s, { type: 'addParticipant', lang, name: 'X' });
    check();
    s = gameReducer(s, { type: 'removeParticipant', index: 0, lang });
    check();
    s = gameReducer(s, { type: 'setMode', mode: 'prize', lang });
    check();
    s = gameReducer(s, { type: 'setCount', n: 2, lang, defaultName: nameFor });
    check();
    s = gameReducer(s, { type: 'setParticipants', names: ['a', 'b', '', 'c'], lang });
    check();
    expect(s.config.participants.map((p) => p.name)).toEqual(['a', 'b', 'c']);
    s = gameReducer(s, { type: 'setCount', n: 99, lang, defaultName: nameFor });
    expect(s.config.participants).toHaveLength(30);
    check();
    s = gameReducer(s, { type: 'removeParticipant', index: 0, lang });
    s = gameReducer(s, { type: 'setCount', n: 1, lang, defaultName: nameFor });
    expect(s.config.participants).toHaveLength(2);
    check();
  });

  it('locks setup edits once a draw has started', () => {
    let s = fresh(4);
    s = gameReducer(s, { type: 'start', index: 1 });
    expect(isStarted(s)).toBe(true);
    const before = s;
    expect(gameReducer(s, { type: 'setCount', n: 8, lang, defaultName: nameFor })).toBe(before);
    expect(gameReducer(s, { type: 'shuffle' })).toBe(before);
    expect(gameReducer(s, { type: 'setMode', mode: 'team', lang })).toBe(before);
    expect(gameReducer(s, { type: 'renameParticipant', index: 0, name: 'z' })).toBe(before);
  });

  it('runs a full draw: start, startAll, finish → complete, and every result is distinct', () => {
    let s = fresh(8);
    s = gameReducer(s, { type: 'start', index: 3 });
    s = gameReducer(s, { type: 'start', index: 3 }); // duplicate start ignored
    expect(s.tracing).toEqual([3]);
    s = gameReducer(s, { type: 'startAll' });
    expect(s.tracing).toHaveLength(8);
    for (let i = 0; i < 8; i++) s = gameReducer(s, { type: 'finish', index: i });
    expect(isComplete(s)).toBe(true);
    const { resultOf, mapping } = computeOutcome(s);
    expect(mapping).toEqual(computeMapping(s.config.rungs, 8, s.config.rows));
    expect(isPermutation(resultOf)).toBe(true);
  });

  it('reset clears reveals and reshuffles fairly', () => {
    let s = fresh(6);
    s = gameReducer(s, { type: 'startAll' });
    for (let i = 0; i < 6; i++) s = gameReducer(s, { type: 'finish', index: i });
    const rungs = s.config.rungs;
    s = gameReducer(s, { type: 'reset' });
    expect(s.revealed).toEqual([]);
    expect(s.tracing).toEqual([]);
    expect(s.config.rungs).toBe(rungs);
    s = gameReducer(s, { type: 'newLadder' });
    expect(isValidLadder(s.config.rungs, 6, s.config.rows)).toBe(true);
  });

  it('distributes each participant uniformly over results (fairness)', () => {
    // A fixed ladder; only the Fisher–Yates order varies, as in the app.
    const base = fresh(4);
    const N = 24000;
    const counts = Array.from({ length: 4 }, () => new Array(4).fill(0));
    for (let k = 0; k < N; k++) {
      const s = gameReducer(base, { type: 'shuffle' });
      const { resultOf } = computeOutcome(s);
      resultOf.forEach((r, p) => counts[p][r]++);
    }
    const exp = N / 4;
    for (const row of counts) {
      const chi = row.reduce((acc, c) => acc + (c - exp) ** 2 / exp, 0);
      expect(chi).toBeLessThan(16.3); // df=3, p=0.001
    }
  });
});

describe('sanitizeConfig', () => {
  it('round-trips a valid config', () => {
    const cfg = createConfig(7, lang, nameFor, 'team');
    const out = sanitizeConfig(JSON.parse(JSON.stringify(cfg)));
    expect(out).not.toBeNull();
    expect(out!.participants.map((p) => p.name)).toEqual(cfg.participants.map((p) => p.name));
    expect(out!.rungs).toEqual(cfg.rungs);
  });
  it('rejects inconsistent or malicious input', () => {
    expect(sanitizeConfig(null)).toBeNull();
    expect(sanitizeConfig({ mode: 'nope', participants: [], results: [] })).toBeNull();
    expect(sanitizeConfig({ mode: 'custom', participants: [{ name: 'a' }, { name: 'b' }], results: [{ label: 'x' }] })).toBeNull();
    const fixed = sanitizeConfig({
      mode: 'custom',
      participants: [{ name: 'a' }, { name: 'b' }, { name: 'c' }],
      results: [{ label: 'x', kind: 'evil' }, { label: 1 }, { label: 'z', kind: 'win' }],
      rungs: [{ row: 0, col: 0 }, { row: 0, col: 1 }, { row: 'x', col: 0 }],
    });
    expect(fixed).not.toBeNull();
    expect(fixed!.results[0].kind).toBe('neutral');
    expect(fixed!.rungs).toEqual([{ row: 0, col: 0 }]);
  });
});
