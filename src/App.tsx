import { AnimatePresence, motion } from 'framer-motion';
import {
  Download,
  Eye,
  EyeOff,
  FileJson,
  FileSpreadsheet,
  FolderOpen,
  Gauge,
  History,
  Image as ImageIcon,
  Keyboard,
  Languages,
  Maximize,
  Minimize,
  Monitor,
  Moon,
  MoreHorizontal,
  PartyPopper,
  Pencil,
  Play,
  RefreshCw,
  RotateCcw,
  Shuffle,
  SkipForward,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Board } from './components/Board';
import { Announcement, HistoryDrawer, ResultsSummary, type AnnouncementData } from './components/Panels';
import { SetupPanel } from './components/SetupPanel';
import { ShortcutsDialog } from './components/ShortcutsDialog';
import { Menu, Switch, Toasts, type Toast } from './components/ui';
import { useFullscreen } from './hooks/useDom';
import { useHistory } from './hooks/useHistory';
import { isDarkNow, useSettings } from './hooks/useSettings';
import { toggleRung, type Rung } from './lib/amida';
import { routeColor } from './lib/colors';
import { burst, confetti, thud } from './lib/effects';
import { downloadBoardImage, downloadConfig, downloadCsv, historyToRows } from './lib/export';
import { computeOutcome, createConfig, createState, gameReducer, isComplete, isStarted, type GameState } from './lib/game';
import { LANG_LABELS, MODE_LABELS, SPEED_LABELS } from './lib/i18n';
import { sounds, type SoundName } from './lib/sound';
import { KEYS, readJSON, sanitizeConfig, writeJSON } from './lib/storage';
import { SPEEDS, type Lang, type Theme } from './lib/types';

function initState(lang: Lang): GameState {
  const saved = sanitizeConfig(readJSON(KEYS.config));
  const t = (i: number) => ({ ja: `参加者${i}`, en: `Player ${i}`, mn: `Оролцогч ${i}` })[lang];
  return createState(saved ?? createConfig(6, lang, t));
}

const isTypingTarget = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

export default function App() {
  const { settings, update, t } = useSettings();
  const { lang } = settings;
  const { history, add: addHistory, remove: removeHistory, clear: clearHistory } = useHistory();
  const [state, dispatch] = useReducer(gameReducer, lang, initState);
  const [selected, setSelected] = useState(0);
  const [editMode, setEditMode] = useState(false);
  const [party, setParty] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [announcement, setAnnouncement] = useState<AnnouncementData | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const fullscreen = useFullscreen();
  const resultRefs = useRef<(HTMLDivElement | null)[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const bulkRef = useRef(false);

  const { config } = state;
  const n = config.participants.length;
  const locked = isStarted(state);
  const complete = isComplete(state);
  const outcome = useMemo(() => computeOutcome(state), [state]);

  // Latest values for callbacks fired from animations.
  const live = useRef({ state, outcome, settings, party });
  live.current = { state, outcome, settings, party };

  useEffect(() => writeJSON(KEYS.config, config), [config]);
  useEffect(() => {
    if (selected >= n) setSelected(Math.max(0, n - 1));
  }, [n, selected]);
  useEffect(() => {
    if (locked) setEditMode(false);
  }, [locked]);
  useEffect(() => {
    document.title = lang === 'en' ? 'Amidakuji' : `${t('appTitle')} — Amidakuji`;
  }, [t, lang]);

  const play = useCallback((name: SoundName) => {
    if (live.current.settings.sound) sounds[name]();
  }, []);

  const toast = useCallback((text: string, tone: Toast['tone'] = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((ts) => [...ts.slice(-2), { id, text, tone }]);
    setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== id)), 2600);
  }, []);

  /* ------------------------------ Draw actions ------------------------------ */

  const start = useCallback(
    (i: number) => {
      const s = live.current.state;
      if (s.revealed.includes(i) || s.tracing.includes(i)) return;
      bulkRef.current = false;
      play('start');
      dispatch({ type: 'start', index: i });
    },
    [play],
  );

  const startAll = useCallback(() => {
    const s = live.current.state;
    if (s.revealed.length + s.tracing.length >= s.config.participants.length) return;
    bulkRef.current = true;
    play('start');
    dispatch({ type: 'startAll' });
  }, [play]);

  const startNext = useCallback(() => {
    const s = live.current.state;
    const next = s.config.participants.findIndex((_, i) => !s.revealed.includes(i) && !s.tracing.includes(i));
    if (next >= 0) {
      setSelected(next);
      start(next);
    }
  }, [start]);

  const finish = useCallback(
    (i: number) => {
      const { state: s, outcome: o, party: inParty } = live.current;
      dispatch({ type: 'finish', index: i });
      const col = o.mapping[i];
      const item = s.config.results[o.resultOf[i]];
      const el = resultRefs.current[col];
      const rect = el?.getBoundingClientRect();
      const x = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
      const y = rect ? rect.top + 24 : window.innerHeight / 2;
      const color = routeColor(i);
      const bulk = bulkRef.current;
      if (item.kind === 'win') {
        burst(x, y, [color, '#facc15', '#fb923c', '#ffffff'], 40);
        confetti(bulk ? 0.35 : 1);
        play('win');
      } else if (item.kind === 'penalty') {
        thud(x, y);
        play('penalty');
      } else {
        burst(x, y, [color, '#ffffff'], 24);
        play(item.kind === 'lose' ? 'lose' : 'arrive');
      }
      if (!bulk || inParty) {
        const name = s.config.participants[i].name.trim() || t('defaultName', { n: i + 1 });
        setAnnouncement({ key: `${s.gameId}-${i}`, name, color, item });
      }
    },
    [play, t],
  );

  // Save to history once every participant has arrived.
  useEffect(() => {
    if (!complete || state.historySaved) return;
    dispatch({ type: 'markSaved' });
    addHistory({
      id: state.gameId,
      at: Date.now(),
      mode: config.mode,
      pairs: config.participants.map((p, i) => {
        const r = config.results[outcome.resultOf[i]];
        return { participant: p.name.trim() || t('defaultName', { n: i + 1 }), result: r.label, kind: r.kind };
      }),
    });
    const id = setTimeout(() => {
      play('complete');
      toast(`${t('allDone')} ${t('savedHistory')}`);
    }, 400);
    return () => clearTimeout(id);
  }, [complete, state.historySaved, state.gameId, config, outcome, addHistory, play, toast, t]);

  const shuffle = useCallback(() => {
    if (isStarted(live.current.state)) return;
    dispatch({ type: 'shuffle' });
    play('click');
    toast(t('shuffled'));
  }, [play, toast, t]);

  const newLadder = useCallback(() => {
    dispatch({ type: 'newLadder' });
    setAnnouncement(null);
    play('click');
    toast(t('regenerated'));
  }, [play, toast, t]);

  const reset = useCallback(() => {
    dispatch({ type: 'reset' });
    setAnnouncement(null);
    play('click');
    toast(t('resetDone'));
  }, [play, toast, t]);

  const onToggleRung = useCallback(
    (r: Rung) => {
      const res = toggleRung(config.rungs, r, n, config.rows);
      if (res.action === 'rejected') {
        toast(t('rungRejected'), 'error');
        return;
      }
      play('click');
      dispatch({ type: 'setRungs', rungs: res.rungs });
    },
    [config.rungs, config.rows, n, play, toast, t],
  );

  /* -------------------------------- Exports -------------------------------- */

  const saveImage = useCallback(async () => {
    const dark = isDarkNow();
    try {
      await downloadBoardImage(state, outcome.resultOf, settings.hideResults, `${t('appTitle')} · ${MODE_LABELS[lang][config.mode]}`, {
        bg: dark ? '#0f0f1d' : '#ffffff',
        fg: dark ? '#f1f5f9' : '#0f172a',
        muted: dark ? '#94a3b8' : '#64748b',
        line: dark ? '#3f3f5a' : '#cbd5e1',
        card: dark ? '#1e1e33' : '#f1f5f9',
      });
      toast(t('imageSaved'));
    } catch {
      toast('Error', 'error');
    }
  }, [state, outcome, settings.hideResults, t, lang, config.mode, toast]);

  const exportCsv = useCallback(() => {
    if (state.revealed.length === 0) return toast(t('nothingToExport'), 'error');
    const rows = [['#', t('participants'), t('results'), 'type']];
    config.participants.forEach((p, i) => {
      if (!state.revealed.includes(i)) return;
      const r = config.results[outcome.resultOf[i]];
      rows.push([String(i + 1), p.name || t('defaultName', { n: i + 1 }), r.label, r.kind]);
    });
    downloadCsv(rows);
    toast(t('csvSaved'));
  }, [state.revealed, config, outcome, toast, t]);

  const exportHistory = useCallback(() => {
    downloadCsv(historyToRows(history, ['datetime', 'mode', t('participants'), t('results')]), 'amidakuji-history');
    toast(t('csvSaved'));
  }, [history, toast, t]);

  const loadConfigFile = useCallback(
    async (file: File) => {
      try {
        if (file.size > 1_000_000) throw new Error('too large');
        const cfg = sanitizeConfig(JSON.parse(await file.text()));
        if (!cfg) throw new Error('invalid');
        dispatch({ type: 'load', config: cfg });
        setAnnouncement(null);
        toast(t('configLoaded'));
      } catch {
        toast(t('configInvalid'), 'error');
      }
    },
    [toast, t],
  );

  /* ------------------------------ Party / screen ----------------------------- */

  const enterParty = useCallback(() => {
    setParty(true);
    setEditMode(false);
    if (!document.fullscreenElement) void fullscreen.toggle();
  }, [fullscreen]);
  const exitParty = useCallback(() => {
    setParty(false);
    void fullscreen.exit();
  }, [fullscreen]);

  /* -------------------------------- Keyboard -------------------------------- */

  const anyDialog = historyOpen || helpOpen;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTypingTarget(e.target)) return;
      if (anyDialog) return;
      const onButton = e.target instanceof HTMLElement && e.target.closest('button,a,[role="menuitem"]');
      const k = e.key;
      if (k === 'ArrowRight' || k === 'ArrowLeft') {
        e.preventDefault();
        setSelected((s) => {
          const next = (s + (k === 'ArrowRight' ? 1 : -1) + n) % n;
          document.querySelector<HTMLButtonElement>(`[data-participant="${next}"]`)?.focus({ preventScroll: false });
          return next;
        });
      } else if ((k === 'Enter' || k === ' ') && !onButton) {
        e.preventDefault();
        start(selected);
      } else if (/^[0-9]$/.test(k)) {
        const i = k === '0' ? 9 : Number(k) - 1;
        if (i < n) {
          setSelected(i);
          start(i);
        }
      } else {
        switch (k.toLowerCase()) {
          case 'a':
            startAll();
            break;
          case 's':
            shuffle();
            break;
          case 'n':
            newLadder();
            break;
          case 'r':
            reset();
            break;
          case 'e':
            if (!isStarted(live.current.state)) setEditMode((m) => !m);
            break;
          case 'm':
            update({ sound: !live.current.settings.sound });
            break;
          case 'f':
            void fullscreen.toggle();
            break;
          case 'p':
            if (live.current.party) exitParty();
            else enterParty();
            break;
          case '?':
          case 'h':
            setHelpOpen(true);
            break;
          case 'escape':
            if (announcement) setAnnouncement(null);
            else if (live.current.party) exitParty();
            else if (editMode) setEditMode(false);
            break;
          default:
            return;
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [anyDialog, n, selected, start, startAll, shuffle, newLadder, reset, update, fullscreen, enterParty, exitParty, announcement, editMode]);

  /* ---------------------------------- View ---------------------------------- */

  const dismissAnnouncement = useCallback(() => setAnnouncement(null), []);
  const closeHistory = useCallback(() => setHistoryOpen(false), []);
  const closeHelp = useCallback(() => setHelpOpen(false), []);

  const themeNext: Record<Theme, Theme> = { system: 'light', light: 'dark', dark: 'system' };
  const ThemeIcon = settings.theme === 'dark' ? Moon : settings.theme === 'light' ? Sun : Monitor;
  const themeLabel = { light: t('themeLight'), dark: t('themeDark'), system: t('themeSystem') }[settings.theme];
  const pendingCount = n - state.revealed.length - state.tracing.length;

  const board = (
    <Board
      state={state}
      mapping={outcome.mapping}
      speed={settings.speed}
      hideResults={settings.hideResults}
      editMode={editMode}
      selected={selected}
      large={party}
      t={t}
      onStart={start}
      onSelect={setSelected}
      onFinish={finish}
      onToggleRung={onToggleRung}
      resultRefs={resultRefs}
    />
  );

  return (
    <div className="min-h-dvh">
      <div className="app-backdrop" />
      <a
        href="#board"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-slate-900"
      >
        Skip to board
      </a>

      {!party && (
        <header className="glass sticky top-0 z-40 rounded-none border-x-0 border-t-0">
          <div className="mx-auto flex max-w-[1500px] items-center gap-2 px-4 py-2.5 sm:px-6">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-accent-500 shadow-lg shadow-brand-600/30">
                <svg viewBox="0 0 24 24" className="size-5 text-white" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden="true">
                  <path d="M6 3v18M12 3v18M18 3v18M6 8h6M12 13h6M6 17h6" />
                </svg>
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-lg leading-tight font-extrabold tracking-tight">{t('appTitle')}</h1>
                <p className="hidden truncate text-xs text-slate-500 sm:block dark:text-slate-400">{t('appSubtitle')}</p>
              </div>
            </div>

            <label className="relative hidden items-center sm:flex">
              <span className="sr-only">{t('language')}</span>
              <Languages className="pointer-events-none absolute left-2.5 size-4 text-slate-500" />
              <select
                value={lang}
                onChange={(e) => update({ lang: e.target.value as Lang })}
                className="h-9 cursor-pointer appearance-none rounded-xl bg-transparent pr-3 pl-8 text-sm font-semibold text-slate-700 hover:bg-slate-900/5 focus-visible:outline-2 focus-visible:outline-brand-500 dark:text-slate-200 dark:hover:bg-white/10"
              >
                {(Object.keys(LANG_LABELS) as Lang[]).map((l) => (
                  <option key={l} value={l} className="text-slate-900">
                    {LANG_LABELS[l]}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="icon-btn"
              onClick={() => update({ theme: themeNext[settings.theme] })}
              aria-label={`${t('theme')}: ${themeLabel}`}
              title={`${t('theme')}: ${themeLabel}`}
            >
              <ThemeIcon className="size-5" />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => update({ sound: !settings.sound })}
              aria-pressed={settings.sound}
              aria-label={settings.sound ? t('soundOn') : t('soundOff')}
              title={settings.sound ? t('soundOn') : t('soundOff')}
            >
              {settings.sound ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}
            </button>
            <button type="button" className="icon-btn relative" onClick={() => setHistoryOpen(true)} aria-label={t('history')} title={t('history')}>
              <History className="size-5" />
              {history.length > 0 && (
                <span className="absolute top-1 right-1 grid min-w-4 place-items-center rounded-full bg-accent-500 px-1 text-[9px] font-bold text-white">
                  {history.length > 99 ? '99+' : history.length}
                </span>
              )}
            </button>
            <Menu
              label={t('more')}
              icon={<MoreHorizontal className="size-5" />}
              items={[
                ...(['ja', 'en', 'mn'] as Lang[])
                  .filter((l) => l !== lang)
                  .map((l) => ({
                    key: `lang-${l}`,
                    label: LANG_LABELS[l],
                    icon: <Languages className="size-4" />,
                    onSelect: () => update({ lang: l }),
                  })),
                { key: 'party', label: t('partyMode'), icon: <PartyPopper className="size-4" />, onSelect: enterParty, hint: 'P' },
                {
                  key: 'fs',
                  label: fullscreen.isFullscreen ? t('exitFullscreen') : t('fullscreen'),
                  icon: fullscreen.isFullscreen ? <Minimize className="size-4" /> : <Maximize className="size-4" />,
                  onSelect: () => void fullscreen.toggle(),
                  disabled: !fullscreen.supported,
                  hint: 'F',
                },
                { key: 'img', label: t('saveImage'), icon: <ImageIcon className="size-4" />, onSelect: () => void saveImage() },
                { key: 'csv', label: t('exportCsv'), icon: <FileSpreadsheet className="size-4" />, onSelect: exportCsv, disabled: state.revealed.length === 0 },
                { key: 'save', label: t('saveConfig'), icon: <FileJson className="size-4" />, onSelect: () => (downloadConfig(config), toast(t('configSaved'))) },
                { key: 'load', label: t('loadConfig'), icon: <FolderOpen className="size-4" />, onSelect: () => fileRef.current?.click() },
                { key: 'help', label: t('shortcuts'), icon: <Keyboard className="size-4" />, onSelect: () => setHelpOpen(true), hint: '?' },
              ]}
            />
          </div>
        </header>
      )}

      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void loadConfigFile(f);
          e.target.value = '';
        }}
      />

      {party ? (
        <main className="flex min-h-dvh flex-col gap-4 p-4 sm:p-6">
          <div className="flex flex-wrap items-center gap-3">
            <PartyPopper className="size-7 text-accent-500" />
            <h1 className="flex-1 text-2xl font-black tracking-tight sm:text-3xl">
              {t('appTitle')} <span className="text-base font-semibold text-slate-500">· {MODE_LABELS[lang][config.mode]}</span>
            </h1>
            <button type="button" className="btn-primary px-6 py-3 text-base" onClick={startNext} disabled={pendingCount <= 0}>
              <SkipForward className="size-5" />
              {t('next')}
            </button>
            <button type="button" className="btn-soft px-4 py-3" onClick={startAll} disabled={pendingCount <= 0}>
              <Sparkles className="size-5" />
              <span className="hidden sm:inline">{t('revealAll')}</span>
            </button>
            <button type="button" className="btn-soft px-4 py-3" onClick={newLadder} aria-label={t('newLadder')} title={t('newLadder')}>
              <RefreshCw className="size-5" />
            </button>
            <button type="button" className="btn-soft px-4 py-3" onClick={exitParty} aria-label={t('exitParty')} title={t('exitParty')}>
              <X className="size-5" />
            </button>
          </div>
          <section id="board" className="glass flex-1 rounded-3xl p-4 sm:p-6">
            {board}
          </section>
        </main>
      ) : (
        <main className="mx-auto grid max-w-[1500px] gap-5 px-4 py-5 sm:px-6 lg:grid-cols-[minmax(320px,380px)_1fr] lg:items-start">
          <div className="lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:rounded-3xl scrollbar-thin">
            <SetupPanel state={state} dispatch={dispatch} locked={locked} lang={lang} t={t} />
          </div>

          <div className="min-w-0 space-y-5">
            <section id="board" className="glass rounded-3xl" aria-label={t('board')}>
              {/* Toolbar */}
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-900/5 px-4 py-3 sm:px-5 dark:border-white/10">
                <button type="button" className="btn-primary" onClick={startAll} disabled={pendingCount <= 0 || editMode}>
                  <Play className="size-4" />
                  {t('revealAll')}
                </button>
                <button type="button" className="btn-soft" onClick={shuffle} disabled={locked} title={`${t('shuffle')} (S)`}>
                  <Shuffle className="size-4" />
                  <span className="hidden sm:inline">{t('shuffle')}</span>
                </button>
                <button type="button" className="btn-soft" onClick={newLadder} title={`${t('newLadder')} (N)`}>
                  <RefreshCw className="size-4" />
                  <span className="hidden sm:inline">{t('newLadder')}</span>
                </button>
                <button type="button" className="btn-soft" onClick={reset} disabled={!locked} title={`${t('reset')} (R)`}>
                  <RotateCcw className="size-4" />
                  <span className="hidden md:inline">{t('reset')}</span>
                </button>
                <button
                  type="button"
                  className={editMode ? 'btn-primary' : 'btn-soft'}
                  onClick={() => setEditMode((m) => !m)}
                  disabled={locked}
                  aria-pressed={editMode}
                  title={`${editMode ? t('editRungsDone') : t('editRungs')} (E)`}
                >
                  <Pencil className="size-4" />
                  <span className="hidden md:inline">{editMode ? t('editRungsDone') : t('editRungs')}</span>
                </button>
                <div className="ml-auto flex flex-wrap items-center gap-1">
                  <Switch
                    checked={settings.hideResults}
                    onChange={(v) => update({ hideResults: v })}
                    label={t('hideResults')}
                    icon={settings.hideResults ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  />
                  <label className="flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-sm font-medium text-slate-700 dark:text-slate-200">
                    <Gauge className="size-4" aria-hidden="true" />
                    <span className="sr-only sm:not-sr-only">{t('speed')}</span>
                    <select
                      value={settings.speed}
                      onChange={(e) => update({ speed: e.target.value as (typeof SPEEDS)[number] })}
                      className="cursor-pointer rounded-lg bg-slate-900/5 px-2 py-1 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:bg-white/10"
                    >
                      {SPEEDS.map((s) => (
                        <option key={s} value={s} className="text-slate-900">
                          {SPEED_LABELS[lang][s]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => void fullscreen.toggle()}
                    disabled={!fullscreen.supported}
                    aria-label={fullscreen.isFullscreen ? t('exitFullscreen') : t('fullscreen')}
                    title={`${fullscreen.isFullscreen ? t('exitFullscreen') : t('fullscreen')} (F)`}
                  >
                    {fullscreen.isFullscreen ? <Minimize className="size-5" /> : <Maximize className="size-5" />}
                  </button>
                  <button type="button" className="icon-btn" onClick={enterParty} aria-label={t('partyMode')} title={`${t('partyMode')} (P)`}>
                    <PartyPopper className="size-5" />
                  </button>
                </div>
              </div>

              <div className="px-3 pt-3 pb-4 sm:px-5">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.p
                    key={editMode ? 'edit' : complete ? 'done' : 'idle'}
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className={`mb-3 flex items-center gap-2 text-sm font-medium ${editMode ? 'text-brand-600 dark:text-brand-300' : 'text-slate-500 dark:text-slate-400'}`}
                  >
                    {editMode ? <Pencil className="size-4" /> : complete ? <Sparkles className="size-4 text-amber-500" /> : <Play className="size-4" />}
                    {editMode ? t('editHint') : complete ? t('allDone') : t('tapToStart')}
                    <span className="ml-auto text-xs tabular-nums">{t('rungAddedCount', { n: config.rungs.length })}</span>
                  </motion.p>
                </AnimatePresence>
                {board}
              </div>
            </section>

            <ResultsSummary state={state} resultOf={outcome.resultOf} t={t} />

            <div className="flex flex-wrap justify-center gap-2 pb-6">
              <button type="button" className="btn-ghost text-xs" onClick={() => void saveImage()}>
                <ImageIcon className="size-4" />
                {t('saveImage')}
              </button>
              <button type="button" className="btn-ghost text-xs" onClick={exportCsv} disabled={state.revealed.length === 0}>
                <Download className="size-4" />
                {t('exportCsv')}
              </button>
              <button type="button" className="btn-ghost text-xs" onClick={() => (downloadConfig(config), toast(t('configSaved')))}>
                <FileJson className="size-4" />
                {t('saveConfig')}
              </button>
              <button type="button" className="btn-ghost text-xs" onClick={() => fileRef.current?.click()}>
                <FolderOpen className="size-4" />
                {t('loadConfig')}
              </button>
              <button type="button" className="btn-ghost text-xs" onClick={() => setHelpOpen(true)}>
                <Keyboard className="size-4" />
                {t('shortcuts')}
              </button>
            </div>
          </div>
        </main>
      )}

      <Announcement
        data={announcement}
        onDismiss={dismissAnnouncement}
        title={announcement ? t('resultFor', { name: announcement.name }) : ''}
        large={party}
      />
      <HistoryDrawer
        open={historyOpen}
        onClose={closeHistory}
        history={history}
        onRemove={removeHistory}
        onClear={clearHistory}
        onExport={exportHistory}
        lang={lang}
        t={t}
      />
      <ShortcutsDialog open={helpOpen} onClose={closeHelp} t={t} />
      <Toasts toasts={toasts} />
    </div>
  );
}
