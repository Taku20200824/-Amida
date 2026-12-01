import type { ResultKind } from './types';

/** Distinct, vivid route colour per participant (golden-angle hue spacing). */
export function routeColor(i: number): string {
  const hue = Math.round((i * 137.508 + 280) % 360);
  return `hsl(${hue} 88% 58%)`;
}

export const KIND_STYLE: Record<ResultKind, { chip: string; ring: string; hex: string }> = {
  win: {
    chip: 'bg-gradient-to-br from-amber-300 to-orange-500 text-amber-950',
    ring: 'ring-amber-400/70',
    hex: '#f59e0b',
  },
  neutral: {
    chip: 'bg-gradient-to-br from-sky-400 to-indigo-500 text-white',
    ring: 'ring-indigo-400/60',
    hex: '#6366f1',
  },
  lose: {
    chip: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-100',
    ring: 'ring-slate-400/60',
    hex: '#94a3b8',
  },
  penalty: {
    chip: 'bg-gradient-to-br from-rose-500 to-red-700 text-white',
    ring: 'ring-rose-500/70',
    hex: '#e11d48',
  },
};
