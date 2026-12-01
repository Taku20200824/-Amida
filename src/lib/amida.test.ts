import { describe, expect, it } from 'vitest';
import {
  boardHeight,
  clampRungs,
  colX,
  computeMapping,
  generateRungs,
  isPermutation,
  isValidLadder,
  pointAt,
  polylineLength,
  rowCountFor,
  toggleRung,
  traceColumn,
  tracePoints,
  validateRung,
  type Geometry,
  type Rung,
} from './amida';
import { fisherYates, secureRandomInt } from './random';

const G: Geometry = { colWidth: 60, rowHeight: 30, padTop: 20, padBottom: 20 };

describe('secureRandomInt', () => {
  it('stays in range', () => {
    for (let i = 0; i < 5000; i++) {
      const v = secureRandomInt(7);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(7);
      expect(Number.isInteger(v)).toBe(true);
    }
  });
  it('rejects invalid bounds', () => {
    expect(() => secureRandomInt(0)).toThrow(RangeError);
    expect(() => secureRandomInt(1.5)).toThrow(RangeError);
  });
  it('is roughly uniform (chi-square)', () => {
    const k = 6;
    const N = 60000;
    const counts = new Array(k).fill(0);
    for (let i = 0; i < N; i++) counts[secureRandomInt(k)]++;
    const exp = N / k;
    const chi = counts.reduce((s, c) => s + (c - exp) ** 2 / exp, 0);
    // df = 5, p=0.001 critical value ≈ 20.5
    expect(chi).toBeLessThan(20.5);
  });
});

describe('fisherYates', () => {
  it('returns a permutation and does not mutate input', () => {
    const input = Array.from({ length: 30 }, (_, i) => i);
    const copy = input.slice();
    const out = fisherYates(input);
    expect(input).toEqual(copy);
    expect(out.slice().sort((a, b) => a - b)).toEqual(copy);
  });
  it('produces all 6 permutations of 3 items uniformly', () => {
    const N = 60000;
    const counts = new Map<string, number>();
    for (let i = 0; i < N; i++) {
      const key = fisherYates(['a', 'b', 'c']).join('');
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    expect(counts.size).toBe(6);
    const exp = N / 6;
    const chi = [...counts.values()].reduce((s, c) => s + (c - exp) ** 2 / exp, 0);
    expect(chi).toBeLessThan(20.5);
  });
  it('uses the injected RNG deterministically', () => {
    // rand always returns 0 → each element i swaps with index 0.
    expect(fisherYates([1, 2, 3, 4], () => 0)).toEqual([2, 3, 4, 1]);
  });
});

describe('validateRung', () => {
  const rungs: Rung[] = [{ row: 2, col: 1 }];
  it('rejects duplicates', () => {
    expect(validateRung(rungs, { row: 2, col: 1 }, 5, 10)).toEqual({ ok: false, reason: 'duplicate' });
  });
  it('rejects rungs sharing an endpoint on the same row', () => {
    expect(validateRung(rungs, { row: 2, col: 0 }, 5, 10)).toEqual({ ok: false, reason: 'adjacent' });
    expect(validateRung(rungs, { row: 2, col: 2 }, 5, 10)).toEqual({ ok: false, reason: 'adjacent' });
  });
  it('allows non-touching rungs on the same row and any rung on other rows', () => {
    expect(validateRung(rungs, { row: 2, col: 3 }, 5, 10).ok).toBe(true);
    expect(validateRung(rungs, { row: 3, col: 1 }, 5, 10).ok).toBe(true);
  });
  it('rejects out of range', () => {
    expect(validateRung([], { row: 0, col: 4 }, 5, 10).ok).toBe(false);
    expect(validateRung([], { row: 10, col: 0 }, 5, 10).ok).toBe(false);
    expect(validateRung([], { row: -1, col: 0 }, 5, 10).ok).toBe(false);
  });
});

describe('generateRungs', () => {
  it('always yields a valid ladder for 2..30 participants', () => {
    for (let n = 2; n <= 30; n++) {
      for (let k = 0; k < 20; k++) {
        const rows = rowCountFor(n);
        const rungs = generateRungs(n, rows);
        expect(isValidLadder(rungs, n, rows)).toBe(true);
        // No duplicates
        expect(new Set(rungs.map((r) => `${r.row}:${r.col}`)).size).toBe(rungs.length);
        // Every neighbouring pair is connected at least once
        for (let c = 0; c < n - 1; c++) expect(rungs.some((r) => r.col === c)).toBe(true);
      }
    }
  });
});

describe('mapping', () => {
  it('is the identity with no rungs', () => {
    expect(computeMapping([], 4, 10)).toEqual([0, 1, 2, 3]);
  });
  it('swaps across a single rung', () => {
    expect(computeMapping([{ row: 0, col: 1 }], 4, 10)).toEqual([0, 2, 1, 3]);
  });
  it('follows rungs in row order', () => {
    const rungs: Rung[] = [
      { row: 0, col: 0 },
      { row: 1, col: 1 },
    ];
    // 0 -> 1 -> 2 ; 1 -> 0 ; 2 -> 1
    expect(computeMapping(rungs, 3, 5)).toEqual([2, 0, 1]);
    expect(traceColumn(rungs, 3, 5, 0)).toBe(2);
  });
  it('is always a bijection: every participant reaches a different result', () => {
    for (let n = 2; n <= 30; n++) {
      for (let k = 0; k < 30; k++) {
        const rows = rowCountFor(n);
        const m = computeMapping(generateRungs(n, rows), n, rows);
        expect(isPermutation(m)).toBe(true);
      }
    }
  });
});

describe('tracePoints (animation geometry)', () => {
  it('ends exactly at the column computed by the result logic', () => {
    for (let n = 2; n <= 30; n += 4) {
      const rows = rowCountFor(n);
      const rungs = generateRungs(n, rows);
      const mapping = computeMapping(rungs, n, rows);
      for (let i = 0; i < n; i++) {
        const { points, end } = tracePoints(rungs, n, rows, i, G);
        expect(end).toBe(mapping[i]);
        expect(points[0]).toEqual({ x: colX(G, i), y: 0 });
        expect(points[points.length - 1]).toEqual({ x: colX(G, mapping[i]), y: boardHeight(G, rows) });
        // Segments are strictly axis-aligned and never move upward.
        for (let p = 1; p < points.length; p++) {
          const a = points[p - 1];
          const b = points[p];
          expect(a.x === b.x || a.y === b.y).toBe(true);
          expect(b.y).toBeGreaterThanOrEqual(a.y);
        }
      }
    }
  });
  it('pointAt interpolates along the polyline', () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 0, y: 10 },
      { x: 10, y: 10 },
    ];
    expect(polylineLength(pts)).toBe(20);
    expect(pointAt(pts, 0)).toEqual({ x: 0, y: 0 });
    expect(pointAt(pts, 0.25)).toEqual({ x: 0, y: 5 });
    expect(pointAt(pts, 0.75)).toEqual({ x: 5, y: 10 });
    expect(pointAt(pts, 1)).toEqual({ x: 10, y: 10 });
  });
});

describe('toggleRung / clampRungs', () => {
  it('adds, removes and rejects', () => {
    let res = toggleRung([], { row: 1, col: 0 }, 3, 5);
    expect(res.action).toBe('added');
    res = toggleRung(res.rungs, { row: 1, col: 1 }, 3, 5);
    expect(res.action).toBe('rejected');
    expect(res.rungs).toHaveLength(1);
    res = toggleRung(res.rungs, { row: 1, col: 0 }, 3, 5);
    expect(res.action).toBe('removed');
    expect(res.rungs).toHaveLength(0);
  });
  it('drops rungs that no longer fit', () => {
    const out = clampRungs(
      [
        { row: 0, col: 0 },
        { row: 0, col: 1 },
        { row: 0, col: 5 },
        { row: 20, col: 0 },
      ],
      4,
      10,
    );
    expect(out).toEqual([{ row: 0, col: 0 }]);
  });
});
