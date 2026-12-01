import { fisherYates, secureRandomInt, type RandomInt } from './random';

/**
 * A horizontal rung ("横線") connecting vertical line `col` and `col + 1` at row slot `row`.
 * Rows are discrete slots, so two rungs can never overlap at an arbitrary height.
 */
export interface Rung {
  row: number;
  col: number;
}

export interface Point {
  x: number;
  y: number;
}

export const MIN_PARTICIPANTS = 2;
export const MAX_PARTICIPANTS = 30;

/** Number of row slots for a given column count. */
export function rowCountFor(n: number): number {
  return Math.max(10, Math.min(22, 8 + Math.ceil(n * 0.5)));
}

export const rungKey = (r: Rung): string => `${r.row}:${r.col}`;

export type RungRejectReason = 'out-of-range' | 'duplicate' | 'adjacent';
export type RungValidation = { ok: true } | { ok: false; reason: RungRejectReason };

/**
 * A rung is valid if it is inside the grid, does not duplicate an existing rung, and does not
 * share an endpoint with another rung on the same row (which would make the route ambiguous).
 */
export function validateRung(rungs: readonly Rung[], candidate: Rung, n: number, rows: number): RungValidation {
  if (
    !Number.isInteger(candidate.row) ||
    !Number.isInteger(candidate.col) ||
    candidate.col < 0 ||
    candidate.col >= n - 1 ||
    candidate.row < 0 ||
    candidate.row >= rows
  ) {
    return { ok: false, reason: 'out-of-range' };
  }
  for (const r of rungs) {
    if (r.row !== candidate.row) continue;
    if (r.col === candidate.col) return { ok: false, reason: 'duplicate' };
    if (Math.abs(r.col - candidate.col) === 1) return { ok: false, reason: 'adjacent' };
  }
  return { ok: true };
}

/** True if the whole rung set is structurally valid. */
export function isValidLadder(rungs: readonly Rung[], n: number, rows: number): boolean {
  const seen: Rung[] = [];
  for (const r of rungs) {
    if (!validateRung(seen, r, n, rows).ok) return false;
    seen.push(r);
  }
  return true;
}

export const sortRungs = (rungs: readonly Rung[]): Rung[] =>
  rungs.slice().sort((a, b) => a.row - b.row || a.col - b.col);

/**
 * Generates a random ladder. Every neighbouring column pair receives at least two rungs (space
 * permitting) so routes mix well, and no two rungs on the same row touch.
 */
export function generateRungs(n: number, rows: number = rowCountFor(n), rand: RandomInt = secureRandomInt): Rung[] {
  if (n < 2) return [];
  const used = new Set<string>();
  const rungs: Rung[] = [];
  const canPlace = (row: number, col: number) =>
    !used.has(`${row}:${col}`) && !used.has(`${row}:${col - 1}`) && !used.has(`${row}:${col + 1}`);
  const place = (row: number, col: number) => {
    used.add(`${row}:${col}`);
    rungs.push({ row, col });
  };

  // Visit all slots in random order, placing with ~38% probability.
  const slots: Rung[] = [];
  for (let row = 0; row < rows; row++) for (let col = 0; col < n - 1; col++) slots.push({ row, col });
  for (const s of fisherYates(slots, rand)) {
    if (rand(100) < 38 && canPlace(s.row, s.col)) place(s.row, s.col);
  }

  // Guarantee a minimum of two rungs between each neighbouring pair.
  for (let col = 0; col < n - 1; col++) {
    let count = rungs.filter((r) => r.col === col).length;
    const rowOrder = fisherYates(
      Array.from({ length: rows }, (_, i) => i),
      rand,
    );
    for (const row of rowOrder) {
      if (count >= 2) break;
      if (canPlace(row, col)) {
        place(row, col);
        count++;
      }
    }
  }
  return sortRungs(rungs);
}

const buildRungIndex = (rungs: readonly Rung[]): Set<string> => new Set(rungs.map(rungKey));

/** The single traversal rule shared by result computation and animation. */
function step(idx: Set<string>, n: number, row: number, col: number): number {
  if (col < n - 1 && idx.has(`${row}:${col}`)) return col + 1;
  if (col > 0 && idx.has(`${row}:${col - 1}`)) return col - 1;
  return col;
}

/** Follows the ladder from top column `start`, returning the bottom column. */
export function traceColumn(rungs: readonly Rung[], n: number, rows: number, start: number): number {
  const idx = buildRungIndex(rungs);
  let col = start;
  for (let row = 0; row < rows; row++) col = step(idx, n, row, col);
  return col;
}

/** mapping[i] = bottom column reached from top column i. Always a permutation for a valid ladder. */
export function computeMapping(rungs: readonly Rung[], n: number, rows: number): number[] {
  return Array.from({ length: n }, (_, i) => traceColumn(rungs, n, rows, i));
}

export interface Geometry {
  colWidth: number;
  rowHeight: number;
  padTop: number;
  padBottom: number;
}

export const colX = (g: Geometry, col: number): number => g.colWidth * col + g.colWidth / 2;
export const rowY = (g: Geometry, row: number): number => g.padTop + g.rowHeight * (row + 0.5);
export const boardHeight = (g: Geometry, rows: number): number => g.padTop + g.rowHeight * rows + g.padBottom;

/**
 * Polyline points of the route from top column `start` to the bottom.
 * Uses the exact same `step` rule as `traceColumn`, so the animation always matches the result.
 */
export function tracePoints(
  rungs: readonly Rung[],
  n: number,
  rows: number,
  start: number,
  g: Geometry,
): { points: Point[]; end: number } {
  const idx = buildRungIndex(rungs);
  let col = start;
  const points: Point[] = [{ x: colX(g, col), y: 0 }];
  for (let row = 0; row < rows; row++) {
    const next = step(idx, n, row, col);
    if (next !== col) {
      const y = rowY(g, row);
      points.push({ x: colX(g, col), y });
      points.push({ x: colX(g, next), y });
      col = next;
    }
  }
  points.push({ x: colX(g, col), y: boardHeight(g, rows) });
  return { points, end: col };
}

export function polylineLength(points: readonly Point[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    len += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return len;
}

/** Point at fraction t (0..1) of the polyline's length. */
export function pointAt(points: readonly Point[], t: number, total = polylineLength(points)): Point {
  if (points.length === 0) return { x: 0, y: 0 };
  if (t <= 0 || total === 0) return points[0];
  if (t >= 1) return points[points.length - 1];
  let target = t * total;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    if (target <= seg) {
      const k = seg === 0 ? 0 : target / seg;
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
    }
    target -= seg;
  }
  return points[points.length - 1];
}

export type ToggleResult =
  | { rungs: Rung[]; action: 'added' | 'removed' }
  | { rungs: Rung[]; action: 'rejected'; reason: RungRejectReason };

/** Toggle a rung: removes it if present, otherwise adds it if valid. */
export function toggleRung(rungs: readonly Rung[], candidate: Rung, n: number, rows: number): ToggleResult {
  const exists = rungs.some((r) => r.row === candidate.row && r.col === candidate.col);
  if (exists) {
    return { rungs: rungs.filter((r) => !(r.row === candidate.row && r.col === candidate.col)), action: 'removed' };
  }
  const v = validateRung(rungs, candidate, n, rows);
  if (!v.ok) return { rungs: rungs.slice(), action: 'rejected', reason: v.reason };
  return { rungs: sortRungs([...rungs, candidate]), action: 'added' };
}

/** Drops rungs that no longer fit after the column/row count changed. */
export function clampRungs(rungs: readonly Rung[], n: number, rows: number): Rung[] {
  const out: Rung[] = [];
  for (const r of sortRungs(rungs)) if (validateRung(out, r, n, rows).ok) out.push(r);
  return out;
}

export function isPermutation(arr: readonly number[]): boolean {
  return new Set(arr).size === arr.length && arr.every((v) => Number.isInteger(v) && v >= 0 && v < arr.length);
}
