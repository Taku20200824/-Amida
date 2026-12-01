import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Download, History, Sparkles, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { KIND_STYLE, routeColor } from '../lib/colors';
import type { GameState } from '../lib/game';
import { MODE_LABELS, type Translate } from '../lib/i18n';
import type { HistoryEntry, Lang, ResultItem } from '../lib/types';

/* ------------------------------ Results summary ----------------------------- */

export function ResultsSummary({
  state,
  resultOf,
  t,
}: {
  state: GameState;
  resultOf: number[];
  t: Translate;
}) {
  const { config, revealed } = state;
  const complete = revealed.length === config.participants.length;
  const rows = config.participants.map((p, i) => ({
    i,
    name: p.name.trim() || t('defaultName', { n: i + 1 }),
    result: revealed.includes(i) ? config.results[resultOf[i]] : null,
    resultIndex: resultOf[i],
  }));
  // Once complete, sort by canonical result order (順番決め → 1番…, チーム分け → grouped).
  if (complete) rows.sort((a, b) => a.resultIndex - b.resultIndex);

  return (
    <section className="glass rounded-3xl p-5" aria-labelledby="summary-title">
      <div className="mb-3 flex items-center justify-between">
        <h2 id="summary-title" className="text-base font-bold">
          {t('summary')}
        </h2>
        <span className="text-xs font-semibold text-slate-500 tabular-nums dark:text-slate-400">
          {revealed.length} / {config.participants.length}
        </span>
      </div>
      <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-slate-900/5 dark:bg-white/10">
        <motion.div
          className="h-full rounded-full bg-gradient-to-r from-brand-600 to-accent-500"
          animate={{ width: `${(revealed.length / config.participants.length) * 100}%` }}
        />
      </div>
      <ul className="grid gap-1.5 sm:grid-cols-2">
        {rows.map((r) => (
          <motion.li
            layout
            key={config.participants[r.i].id}
            className="flex items-center gap-2 rounded-xl bg-slate-900/[0.03] px-3 py-2 dark:bg-white/[0.04]"
          >
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: routeColor(r.i) }} aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{r.name}</span>
            {r.result ? <ResultChip item={r.result} /> : <span className="text-xs text-slate-400">{t('pending')}</span>}
          </motion.li>
        ))}
      </ul>
      <p className="mt-4 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">{t('fairnessNote')}</p>
    </section>
  );
}

export function ResultChip({ item, big }: { item: ResultItem; big?: boolean }) {
  return (
    <span
      className={`inline-flex max-w-[60%] shrink-0 items-center truncate rounded-lg font-bold ${KIND_STYLE[item.kind].chip} ${
        big ? 'px-4 py-2 text-2xl' : 'px-2 py-0.5 text-xs'
      }`}
    >
      {item.label}
    </span>
  );
}

/* ------------------------------ History drawer ------------------------------ */

export function HistoryDrawer({
  open,
  onClose,
  history,
  onRemove,
  onClear,
  onExport,
  lang,
  t,
}: {
  open: boolean;
  onClose: () => void;
  history: HistoryEntry[];
  onRemove: (id: string) => void;
  onClear: () => void;
  onExport: () => void;
  lang: Lang;
  t: Translate;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    requestAnimationFrame(() => panelRef.current?.focus());
    return () => {
      window.removeEventListener('keydown', onKey, true);
      prev?.focus?.();
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[60]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-slate-950/30 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
          <motion.aside
            ref={panelRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="history-title"
            className="glass absolute top-0 right-0 flex h-full w-full max-w-md flex-col bg-white/95 outline-none dark:bg-[#121225]/95"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 32, stiffness: 320 }}
          >
            <header className="flex items-center gap-2 border-b border-slate-900/5 px-5 py-4 dark:border-white/10">
              <History className="size-5 text-brand-500" />
              <h2 id="history-title" className="flex-1 text-base font-bold">
                {t('history')}
              </h2>
              <button type="button" className="icon-btn" onClick={onExport} disabled={history.length === 0} aria-label={t('exportCsv')} title={t('exportCsv')}>
                <Download className="size-5" />
              </button>
              <button
                type="button"
                className="icon-btn"
                disabled={history.length === 0}
                aria-label={t('clearHistory')}
                title={t('clearHistory')}
                onClick={() => {
                  if (window.confirm(t('clearHistoryConfirm'))) onClear();
                }}
              >
                <Trash2 className="size-5" />
              </button>
              <button type="button" className="icon-btn" onClick={onClose} aria-label={t('close')}>
                <X className="size-5" />
              </button>
            </header>
            <div className="scrollbar-thin flex-1 overflow-y-auto p-4">
              {history.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center gap-3 text-slate-400">
                  <Sparkles className="size-8" />
                  <p className="text-sm">{t('historyEmpty')}</p>
                </div>
              ) : (
                <ul className="space-y-2">
                  {history.map((e) => {
                    const isOpen = expanded === e.id;
                    const wins = e.pairs.filter((p) => p.kind === 'win' || p.kind === 'penalty');
                    return (
                      <li key={e.id} className="rounded-2xl border border-slate-900/5 bg-white/60 dark:border-white/10 dark:bg-white/[0.03]">
                        <div className="flex items-center gap-2 p-3">
                          <button
                            type="button"
                            className="flex min-w-0 flex-1 items-center gap-3 text-left"
                            aria-expanded={isOpen}
                            onClick={() => setExpanded(isOpen ? null : e.id)}
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-bold">
                                {MODE_LABELS[lang][e.mode]}
                                <span className="ml-2 text-xs font-medium text-slate-500">{t('people', { n: e.pairs.length })}</span>
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">{new Date(e.at).toLocaleString(lang)}</p>
                              {wins.length > 0 && !isOpen && (
                                <p className="mt-1 truncate text-xs font-semibold text-amber-600 dark:text-amber-400">
                                  {wins.map((w) => `${w.participant}: ${w.result}`).join(' · ')}
                                </p>
                              )}
                            </div>
                            <ChevronDown className={`size-4 shrink-0 transition ${isOpen ? 'rotate-180' : ''}`} />
                          </button>
                          <button type="button" className="icon-btn size-8" aria-label={t('deleteEntry')} onClick={() => onRemove(e.id)}>
                            <Trash2 className="size-4" />
                          </button>
                        </div>
                        {isOpen && (
                          <ul className="space-y-1 border-t border-slate-900/5 p-3 dark:border-white/10">
                            {e.pairs.map((p, k) => (
                              <li key={k} className="flex items-center justify-between gap-2 text-sm">
                                <span className="truncate font-medium">{p.participant}</span>
                                <ResultChip item={{ id: String(k), label: p.result, kind: p.kind }} />
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ------------------------------ Announcement ------------------------------ */

export interface AnnouncementData {
  key: string;
  name: string;
  color: string;
  item: ResultItem;
}

export function Announcement({
  data,
  onDismiss,
  title,
  large,
}: {
  data: AnnouncementData | null;
  onDismiss: () => void;
  title: string;
  large: boolean;
}) {
  useEffect(() => {
    if (!data) return;
    const id = setTimeout(onDismiss, large ? 3200 : 2400);
    return () => clearTimeout(id);
  }, [data, onDismiss, large]);

  const bg =
    data?.item.kind === 'win'
      ? 'from-amber-300 via-orange-400 to-pink-500'
      : data?.item.kind === 'penalty'
        ? 'from-rose-600 via-red-600 to-slate-900'
        : data?.item.kind === 'lose'
          ? 'from-slate-400 to-slate-600'
          : 'from-sky-400 via-indigo-500 to-brand-600';

  return (
    <AnimatePresence>
      {data && (
        <motion.div
          key={data.key}
          className="pointer-events-none fixed inset-0 z-[75] flex items-center justify-center p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.button
            type="button"
            onClick={onDismiss}
            className={`pointer-events-auto relative overflow-hidden rounded-[2rem] bg-gradient-to-br ${bg} px-10 py-8 text-center text-white shadow-2xl ${
              large ? 'min-w-[22rem] sm:px-16 sm:py-12' : 'min-w-[16rem]'
            }`}
            initial={{ scale: 0.6, rotate: -4, y: 30 }}
            animate={{ scale: 1, rotate: 0, y: 0, x: data.item.kind === 'penalty' ? [0, -10, 10, -6, 6, 0] : 0 }}
            exit={{ scale: 0.85, opacity: 0, y: -20 }}
            transition={{ type: 'spring', damping: 14, stiffness: 220 }}
          >
            <span className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.35),transparent_55%)]" />
            <p className={`relative font-semibold opacity-90 ${large ? 'text-lg' : 'text-sm'}`}>{title}</p>
            <p className={`relative mt-1 font-extrabold drop-shadow ${large ? 'text-3xl sm:text-4xl' : 'text-xl'}`}>{data.name}</p>
            <motion.p
              className={`relative mt-3 font-black tracking-tight drop-shadow-lg ${large ? 'text-6xl sm:text-7xl' : 'text-4xl'}`}
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.12, type: 'spring', damping: 10, stiffness: 200 }}
            >
              {data.item.label}
            </motion.p>
          </motion.button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
