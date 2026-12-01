import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronDown,
  Gift,
  ListOrdered,
  ListPlus,
  Lock,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  Zap,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { MAX_PARTICIPANTS, MIN_PARTICIPANTS } from '../lib/amida';
import { KIND_STYLE } from '../lib/colors';
import type { GameAction, GameState } from '../lib/game';
import { KIND_LABELS, MODE_LABELS, type Translate } from '../lib/i18n';
import { MODES, RESULT_KINDS, type Lang, type Mode } from '../lib/types';
import { Modal, Stepper } from './ui';

const MODE_ICONS: Record<Mode, ReactNode> = {
  winlose: <Trophy className="size-4" />,
  order: <ListOrdered className="size-4" />,
  team: <Users className="size-4" />,
  prize: <Gift className="size-4" />,
  penalty: <Zap className="size-4" />,
  custom: <SlidersHorizontal className="size-4" />,
};

export function SetupPanel({
  state,
  dispatch,
  locked,
  lang,
  t,
}: {
  state: GameState;
  dispatch: (a: GameAction) => void;
  locked: boolean;
  lang: Lang;
  t: Translate;
}) {
  const { config } = state;
  const n = config.participants.length;
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [open, setOpen] = useState(() => typeof window === 'undefined' || window.innerWidth >= 1024);
  const defaultName = (i: number) => t('defaultName', { n: i });

  return (
    <section className="glass rounded-3xl" aria-labelledby="setup-title">
      <button
        type="button"
        className="flex w-full items-center justify-between px-5 py-4 lg:cursor-default"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        <h2 id="setup-title" className="text-base font-bold">
          {t('setup')}
        </h2>
        <span className="flex items-center gap-2">
          {locked && <Lock className="size-4 text-amber-500" aria-label={t('lockedHint')} />}
          <ChevronDown className={`size-5 transition lg:hidden ${open ? 'rotate-180' : ''}`} />
        </span>
      </button>

      <div className={`${open ? 'block' : 'hidden'} lg:block`}>
        {locked && (
          <p className="mx-5 mb-3 flex items-start gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-700 dark:text-amber-300">
            <Lock className="mt-0.5 size-3.5 shrink-0" />
            {t('lockedHint')}
          </p>
        )}
        <fieldset disabled={locked} className="space-y-5 px-5 pb-5 disabled:opacity-70">
          {/* Mode */}
          <div>
            <p className="field-label mb-2">{t('mode')}</p>
            <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label={t('mode')}>
              {MODES.map((m) => {
                const active = config.mode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => dispatch({ type: 'setMode', mode: m, lang })}
                    className={`relative flex flex-col items-center gap-1 rounded-xl px-1 py-2.5 text-[11px] font-semibold transition focus-visible:outline-2 focus-visible:outline-brand-500 sm:text-xs ${
                      active
                        ? 'text-white'
                        : 'bg-slate-900/[0.03] text-slate-600 hover:bg-slate-900/[0.07] dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="mode-pill"
                        className="absolute inset-0 rounded-xl bg-gradient-to-br from-brand-600 to-accent-500 shadow-md shadow-brand-600/30"
                        transition={{ type: 'spring', damping: 30, stiffness: 400 }}
                      />
                    )}
                    <span className="relative">{MODE_ICONS[m]}</span>
                    <span className="relative leading-tight">{MODE_LABELS[lang][m]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Counts */}
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <p className="field-label mb-2">{t('participantCount')}</p>
              <Stepper
                value={n}
                min={MIN_PARTICIPANTS}
                max={MAX_PARTICIPANTS}
                label={t('participantCount')}
                disabled={locked}
                onChange={(v) => dispatch({ type: 'setCount', n: v, lang, defaultName })}
              />
            </div>
            {(config.mode === 'winlose' || config.mode === 'penalty') && (
              <div>
                <p className="field-label mb-2">{config.mode === 'winlose' ? t('hitCount') : t('penaltyCount')}</p>
                <Stepper
                  value={config.options.hitCount}
                  min={1}
                  max={Math.max(1, n - 1)}
                  label={config.mode === 'winlose' ? t('hitCount') : t('penaltyCount')}
                  disabled={locked}
                  onChange={(v) => dispatch({ type: 'setOptions', options: { hitCount: v }, lang })}
                />
              </div>
            )}
            {config.mode === 'team' && (
              <div>
                <p className="field-label mb-2">{t('teamCount')}</p>
                <Stepper
                  value={config.options.teamCount}
                  min={2}
                  max={Math.max(2, n)}
                  label={t('teamCount')}
                  disabled={locked}
                  onChange={(v) => dispatch({ type: 'setOptions', options: { teamCount: v }, lang })}
                />
              </div>
            )}
          </div>

          {/* Participants */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="field-label">
                {t('participants')} <span className="tabular-nums">({n})</span>
              </p>
              <button
                type="button"
                className="btn-ghost px-2 py-1 text-xs"
                onClick={() => {
                  setBulkText(config.participants.map((p) => p.name).join('\n'));
                  setBulkOpen(true);
                }}
              >
                <ListPlus className="size-3.5" />
                {t('bulkInput')}
              </button>
            </div>
            <ol className="scrollbar-thin max-h-72 space-y-1.5 overflow-y-auto pr-1">
              <AnimatePresence initial={false}>
                {config.participants.map((p, i) => (
                  <motion.li
                    key={p.id}
                    layout
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="flex items-center gap-2"
                  >
                    <span className="w-5 shrink-0 text-right text-xs font-semibold text-slate-400 tabular-nums">{i + 1}</span>
                    <input
                      className="input py-1.5"
                      value={p.name}
                      maxLength={40}
                      placeholder={t('defaultName', { n: i + 1 })}
                      aria-label={`${t('participantPlaceholder')} ${i + 1}`}
                      onChange={(e) => dispatch({ type: 'renameParticipant', index: i, name: e.target.value })}
                    />
                    <button
                      type="button"
                      className="icon-btn size-8 shrink-0"
                      aria-label={`${t('remove')}: ${p.name || i + 1}`}
                      disabled={n <= MIN_PARTICIPANTS}
                      onClick={() => dispatch({ type: 'removeParticipant', index: i, lang })}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ol>
            <button
              type="button"
              className="btn-soft mt-2 w-full"
              disabled={n >= MAX_PARTICIPANTS}
              onClick={() => dispatch({ type: 'addParticipant', lang, name: defaultName(n + 1) })}
            >
              <UserPlus className="size-4" />
              {t('addParticipant')}
            </button>
          </div>

          {/* Results */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="field-label">
                {t('results')} <span className="tabular-nums">({config.results.length})</span>
              </p>
              <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => dispatch({ type: 'resetResults', lang })}>
                <RotateCcw className="size-3.5" />
                {t('regenerateResults')}
              </button>
            </div>
            <ul className="scrollbar-thin max-h-72 space-y-1.5 overflow-y-auto pr-1">
              {config.results.map((r, i) => (
                <li key={r.id} className="flex items-center gap-2">
                  <span className="w-5 shrink-0 text-right text-xs font-semibold text-slate-400 tabular-nums">{i + 1}</span>
                  <input
                    className="input py-1.5"
                    value={r.label}
                    maxLength={40}
                    placeholder={t('resultPlaceholder')}
                    aria-label={`${t('resultPlaceholder')} ${i + 1}`}
                    onChange={(e) => dispatch({ type: 'updateResult', index: i, patch: { label: e.target.value } })}
                  />
                  <label className="sr-only" htmlFor={`kind-${r.id}`}>
                    {t('kind')}
                  </label>
                  <select
                    id={`kind-${r.id}`}
                    value={r.kind}
                    onChange={(e) =>
                      dispatch({ type: 'updateResult', index: i, patch: { kind: e.target.value as (typeof RESULT_KINDS)[number] } })
                    }
                    className={`h-8 shrink-0 cursor-pointer rounded-lg border-0 px-2 text-xs font-bold outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${KIND_STYLE[r.kind].chip}`}
                  >
                    {RESULT_KINDS.map((k) => (
                      <option key={k} value={k} className="bg-white text-slate-900">
                        {KIND_LABELS[lang][k]}
                      </option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
          </div>
        </fieldset>
      </div>

      <Modal open={bulkOpen} onClose={() => setBulkOpen(false)} title={t('bulkInput')} closeLabel={t('close')}>
        <label htmlFor="bulk" className="mb-2 block text-sm text-slate-500 dark:text-slate-400">
          {t('bulkHint')} ({MIN_PARTICIPANTS}–{MAX_PARTICIPANTS})
        </label>
        <textarea
          id="bulk"
          className="input min-h-56 font-medium"
          value={bulkText}
          onChange={(e) => setBulkText(e.target.value)}
        />
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={() => setBulkOpen(false)}>
            {t('cancel')}
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={bulkText.split('\n').filter((s) => s.trim()).length < MIN_PARTICIPANTS}
            onClick={() => {
              dispatch({ type: 'setParticipants', names: bulkText.split(/\r?\n/), lang });
              setBulkOpen(false);
            }}
          >
            {t('apply')}
          </button>
        </div>
      </Modal>
    </section>
  );
}
