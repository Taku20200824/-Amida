import { boardHeight, colX, rowY, tracePoints, type Geometry } from './amida';
import { KIND_STYLE, routeColor } from './colors';
import type { GameState } from './game';
import type { GameConfig, HistoryEntry } from './types';

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const stamp = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
};

/** RFC 4180 field escaping, plus a guard against spreadsheet formula injection. */
export function csvField(v: string): string {
  let s = v;
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: string[][]): string {
  return rows.map((r) => r.map(csvField).join(',')).join('\r\n');
}

export function downloadCsv(rows: string[][], name = 'amidakuji') {
  // BOM so Excel opens UTF-8 (Japanese / Mongolian) correctly.
  downloadBlob(new Blob(['﻿', toCsv(rows)], { type: 'text/csv;charset=utf-8' }), `${name}-${stamp()}.csv`);
}

export function historyToRows(entries: HistoryEntry[], headers: [string, string, string, string]): string[][] {
  const rows: string[][] = [headers];
  for (const e of entries) {
    const at = new Date(e.at).toLocaleString();
    for (const p of e.pairs) rows.push([at, e.mode, p.participant, p.result]);
  }
  return rows;
}

export function downloadConfig(config: GameConfig) {
  const data = {
    app: 'amidakuji',
    version: 1,
    mode: config.mode,
    options: config.options,
    participants: config.participants.map((p) => ({ name: p.name })),
    results: config.results.map((r) => ({ label: r.label, kind: r.kind })),
    rungs: config.rungs,
  };
  downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `amidakuji-settings-${stamp()}.json`);
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const truncate = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

export interface ImageTheme {
  bg: string;
  fg: string;
  muted: string;
  line: string;
  card: string;
}

/** Renders the current board as a standalone SVG string (for PNG export). */
export function buildBoardSvg(
  state: GameState,
  resultOf: readonly number[],
  hideResults: boolean,
  title: string,
  theme: ImageTheme,
): { svg: string; width: number; height: number } {
  const { config, order, revealed } = state;
  const n = config.participants.length;
  const colW = 96;
  const g: Geometry = { colWidth: colW, rowHeight: 30, padTop: 14, padBottom: 14 };
  const ladderH = boardHeight(g, config.rows);
  const top = 112;
  const bottom = 88;
  const width = n * colW + 48;
  const height = top + ladderH + bottom;
  const ox = 24;
  const font = `'Inter','Noto Sans JP','Hiragino Sans','Yu Gothic',system-ui,sans-serif`;
  const out: string[] = [];
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="${esc(font)}">`,
    `<rect width="100%" height="100%" fill="${theme.bg}"/>`,
    `<text x="${width / 2}" y="40" text-anchor="middle" font-size="24" font-weight="800" fill="${theme.fg}">${esc(title)}</text>`,
    `<text x="${width / 2}" y="62" text-anchor="middle" font-size="12" fill="${theme.muted}">${esc(new Date().toLocaleString())}</text>`,
  );
  // participants
  config.participants.forEach((p, i) => {
    const x = ox + colX(g, i);
    const color = routeColor(i);
    out.push(
      `<rect x="${x - colW / 2 + 6}" y="76" width="${colW - 12}" height="28" rx="14" fill="${revealed.includes(i) ? color : theme.card}"/>`,
      `<text x="${x}" y="95" text-anchor="middle" font-size="13" font-weight="700" fill="${revealed.includes(i) ? '#fff' : theme.fg}">${esc(truncate(p.name, 9))}</text>`,
    );
  });
  out.push(`<g transform="translate(${ox},${top})">`);
  for (let c = 0; c < n; c++) {
    out.push(`<line x1="${colX(g, c)}" y1="0" x2="${colX(g, c)}" y2="${ladderH}" stroke="${theme.line}" stroke-width="3" stroke-linecap="round"/>`);
  }
  for (const r of config.rungs) {
    const y = rowY(g, r.row);
    out.push(`<line x1="${colX(g, r.col)}" y1="${y}" x2="${colX(g, r.col + 1)}" y2="${y}" stroke="${theme.line}" stroke-width="3" stroke-linecap="round"/>`);
  }
  for (const i of revealed) {
    const { points } = tracePoints(config.rungs, n, config.rows, i, g);
    out.push(
      `<polyline points="${points.map((p) => `${p.x},${p.y}`).join(' ')}" fill="none" stroke="${routeColor(i)}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>`,
    );
  }
  out.push('</g>');
  // results
  const reachedBy = new Map<number, number>();
  revealed.forEach((i) => reachedBy.set(order.indexOf(resultOf[i]), i));
  for (let col = 0; col < n; col++) {
    const r = config.results[order[col]];
    const x = ox + colX(g, col);
    const y = top + ladderH + 12;
    const who = reachedBy.get(col);
    const hidden = hideResults && who === undefined;
    const fill = hidden ? theme.card : KIND_STYLE[r.kind].hex;
    out.push(
      `<rect x="${x - colW / 2 + 6}" y="${y}" width="${colW - 12}" height="34" rx="10" fill="${fill}"/>`,
      `<text x="${x}" y="${y + 22}" text-anchor="middle" font-size="13" font-weight="700" fill="${hidden ? theme.muted : '#fff'}">${esc(hidden ? '?' : truncate(r.label, 9))}</text>`,
    );
    if (who !== undefined) {
      out.push(
        `<text x="${x}" y="${y + 54}" text-anchor="middle" font-size="11" fill="${routeColor(who)}" font-weight="700">${esc(truncate(config.participants[who].name, 10))}</text>`,
      );
    }
  }
  out.push('</svg>');
  return { svg: out.join(''), width, height };
}

export async function svgToPngBlob(svg: string, width: number, height: number, scale = 2): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('image load failed'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    // Keep the canvas within browser limits for very wide boards.
    const s = Math.min(scale, 16000 / width, 16000 / height);
    canvas.width = Math.round(width * s);
    canvas.height = Math.round(height * s);
    const c = canvas.getContext('2d');
    if (!c) throw new Error('no 2d context');
    c.scale(s, s);
    c.drawImage(img, 0, 0, width, height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png'),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function downloadBoardImage(...args: Parameters<typeof buildBoardSvg>) {
  const { svg, width, height } = buildBoardSvg(...args);
  const blob = await svgToPngBlob(svg, width, height);
  downloadBlob(blob, `amidakuji-${stamp()}.png`);
}
