import { animate, AnimatePresence, motion, useMotionValue, useTransform } from 'framer-motion';
import { HelpCircle } from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import {
  boardHeight,
  colX,
  pointAt,
  polylineLength,
  rowY,
  tracePoints,
  validateRung,
  type Geometry,
  type Point,
  type Rung,
} from '../lib/amida';
import { KIND_STYLE, routeColor } from '../lib/colors';
import type { GameState } from '../lib/game';
import type { Translate } from '../lib/i18n';
import type { Speed } from '../lib/types';
import { useElementWidth, usePrefersReducedMotion } from '../hooks/useDom';

const PX_PER_SEC: Record<Speed, number> = { slow: 240, normal: 460, fast: 900, turbo: 2400 };
/** Upper bound per route so very wide boards (30 people) still feel snappy. */
const MAX_SEC: Record<Speed, number> = { slow: 9, normal: 5, fast: 3, turbo: 1.2 };

export interface BoardProps {
  state: GameState;
  mapping: number[];
  speed: Speed;
  hideResults: boolean;
  editMode: boolean;
  selected: number;
  large?: boolean;
  t: Translate;
  onStart: (i: number) => void;
  onSelect: (i: number) => void;
  onFinish: (i: number) => void;
  onToggleRung: (r: Rung) => void;
  resultRefs: React.MutableRefObject<(HTMLDivElement | null)[]>;
}

export function Board(props: BoardProps) {
  const { state, mapping, speed, hideResults, editMode, selected, large, t } = props;
  const { config, revealed, tracing, order, gameId } = state;
  const n = config.participants.length;
  const scrollRef = useRef<HTMLDivElement>(null);
  const width = useElementWidth(scrollRef);
  const reducedMotion = usePrefersReducedMotion();

  const minCol = large ? 84 : width < 400 ? 48 : width < 640 ? 54 : 66;
  const colWidth = Math.max(minCol, Math.floor(((width ? width - 8 : 0) || n * minCol) / n));
  const narrow = colWidth < 72;
  const g: Geometry = useMemo(
    () => ({
      colWidth,
      // In party mode, fit the ladder to the viewport height.
      rowHeight: large
        ? Math.max(16, Math.min(40, Math.floor((window.innerHeight - 300) / config.rows)))
        : 26,
      padTop: 10,
      padBottom: 10,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [colWidth, large, config.rows, width],
  );
  const h = boardHeight(g, config.rows);
  const totalW = colWidth * n;

  const routes = useMemo(
    () => config.participants.map((_, i) => tracePoints(config.rungs, n, config.rows, i, g).points),
    [config.participants, config.rungs, config.rows, n, g],
  );

  // Columns reached so far (for revealing hidden results).
  const reachedBy = useMemo(() => {
    const m = new Map<number, number>();
    for (const i of revealed) m.set(mapping[i], i);
    return m;
  }, [revealed, mapping]);

  const lastTracing = tracing[tracing.length - 1];
  const follow = (x: number) => {
    const el = scrollRef.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    const left = el.scrollLeft;
    if (x < left + 40 || x > left + el.clientWidth - 40) el.scrollTo({ left: x - el.clientWidth / 2 });
  };

  // When many routes start at once, stagger them so the eye can follow.
  const startDelay = useRef(new Map<number, number>());
  useEffect(() => {
    startDelay.current.clear();
  }, [gameId]);
  tracing.forEach((i, k) => {
    if (!startDelay.current.has(i)) {
      const batch = tracing.filter((j) => !startDelay.current.has(j)).length;
      startDelay.current.set(i, batch > 1 ? k * 0.12 : 0);
    }
  });

  return (
    <div className="relative">
      <div ref={scrollRef} className="scrollbar-thin overflow-x-auto overflow-y-hidden px-1 pt-1 pb-2" tabIndex={-1}>
        <div style={{ width: totalW }} className="mx-auto">
          {/* Participants */}
          <div className="flex" role="group" aria-label={t('participants')}>
            {config.participants.map((p, i) => {
              const isRevealed = revealed.includes(i);
              const isTracing = tracing.includes(i);
              const color = routeColor(i);
              const name = p.name.trim() || t('defaultName', { n: i + 1 });
              return (
                <div key={p.id} style={{ width: colWidth }} className="flex justify-center px-0.5 pb-1.5">
                  <motion.button
                    type="button"
                    data-participant={i}
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => {
                      props.onSelect(i);
                      props.onStart(i);
                    }}
                    onFocus={() => props.onSelect(i)}
                    disabled={editMode}
                    aria-pressed={isRevealed}
                    aria-label={`${t('start')}: ${name}`}
                    title={name}
                    className={`relative w-full min-w-0 truncate rounded-xl border font-bold ${narrow ? 'px-0.5' : 'px-1.5'} shadow-sm transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:cursor-default ${
                      large ? 'py-2.5 text-base' : narrow ? 'py-2 text-[11px] tracking-tight' : 'py-2 text-xs sm:text-[13px]'
                    } ${
                      isRevealed || isTracing
                        ? 'border-transparent text-white'
                        : 'border-slate-200 bg-white/90 text-slate-800 hover:border-slate-300 dark:border-white/10 dark:bg-white/10 dark:text-slate-100'
                    } ${selected === i && !isRevealed ? 'ring-2 ring-brand-500/70' : ''}`}
                    style={isRevealed || isTracing ? { background: color, boxShadow: `0 6px 18px -6px ${color}` } : undefined}
                  >
                    {!isRevealed && !isTracing && !narrow && (
                      <span className="mr-1 inline-block size-2 rounded-full align-middle" style={{ background: color }} aria-hidden="true" />
                    )}
                    <span className="align-middle">{name}</span>
                  </motion.button>
                </div>
              );
            })}
          </div>

          {/* Ladder */}
          <LadderSvg
            g={g}
            n={n}
            rows={config.rows}
            rungs={config.rungs}
            width={totalW}
            height={h}
            editMode={editMode}
            onToggleRung={props.onToggleRung}
            label={`${t('board')} — ${t('rungAddedCount', { n: config.rungs.length })}`}
          >
            {revealed.map((i) => (
              <StaticRoute key={`${gameId}-done-${i}`} points={routes[i]} color={routeColor(i)} />
            ))}
            {tracing.map((i) => (
              <AnimatedRoute
                key={`${gameId}-run-${i}`}
                points={routes[i]}
                color={routeColor(i)}
                pxPerSec={reducedMotion ? PX_PER_SEC.turbo : PX_PER_SEC[speed]}
                maxSec={reducedMotion ? MAX_SEC.turbo : MAX_SEC[speed]}
                delay={startDelay.current.get(i) ?? 0}
                onDone={() => props.onFinish(i)}
                onMove={i === lastTracing ? follow : undefined}
              />
            ))}
          </LadderSvg>

          {/* Results */}
          <div className="flex">
            {Array.from({ length: n }, (_, col) => {
              const r = config.results[order[col]];
              const who = reachedBy.get(col);
              const hidden = hideResults && who === undefined;
              const style = KIND_STYLE[r.kind];
              return (
                <div
                  key={col}
                  style={{ width: colWidth }}
                  className="px-0.5 pt-1.5"
                  ref={(el) => {
                    props.resultRefs.current[col] = el;
                  }}
                >
                  <div className="[perspective:600px]">
                    <AnimatePresence mode="popLayout" initial={false}>
                      {hidden ? (
                        <motion.div
                          key="hidden"
                          initial={{ rotateY: -90 }}
                          animate={{ rotateY: 0 }}
                          exit={{ rotateY: 90, opacity: 0 }}
                          transition={{ duration: 0.22 }}
                          className={`flex items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-100/80 text-slate-400 dark:border-white/15 dark:bg-white/5 dark:text-slate-500 ${
                            large ? 'h-14' : 'h-11'
                          }`}
                          aria-label="?"
                        >
                          <HelpCircle className="size-5" />
                        </motion.div>
                      ) : (
                        <motion.div
                          key="shown"
                          initial={{ rotateY: 90, scale: 0.9 }}
                          animate={{ rotateY: 0, scale: who !== undefined ? [1, 1.12, 1] : 1 }}
                          transition={{ duration: 0.45 }}
                          className={`flex items-center justify-center rounded-xl px-1 text-center font-bold shadow-sm ${style.chip} ${
                            who !== undefined ? `ring-2 ${style.ring}` : ''
                          } ${large ? 'h-14 text-base' : 'h-11 text-xs sm:text-[13px]'}`}
                          title={r.label}
                        >
                          <span className="line-clamp-2 break-all leading-tight">{r.label}</span>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                  <div className={`mt-1 h-4 truncate text-center font-semibold ${large ? 'text-sm' : 'text-[11px]'}`}>
                    {who !== undefined && (
                      <motion.span initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} style={{ color: routeColor(who) }}>
                        {config.participants[who].name || t('defaultName', { n: who + 1 })}
                      </motion.span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/* --------------------------------- Ladder --------------------------------- */

const LadderSvg = memo(function LadderSvg({
  g,
  n,
  rows,
  rungs,
  width,
  height,
  editMode,
  onToggleRung,
  label,
  children,
}: {
  g: Geometry;
  n: number;
  rows: number;
  rungs: Rung[];
  width: number;
  height: number;
  editMode: boolean;
  onToggleRung: (r: Rung) => void;
  label: string;
  children: React.ReactNode;
}) {
  const [hover, setHover] = useState<{ rung: Rung; valid: boolean; exists: boolean } | null>(null);

  const slotAt = (e: ReactMouseEvent<SVGSVGElement>): Rung | null => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * width;
    const y = ((e.clientY - rect.top) / rect.height) * height;
    const col = Math.floor(x / g.colWidth - 0.5);
    const row = Math.round((y - g.padTop) / g.rowHeight - 0.5);
    if (col < 0 || col >= n - 1 || row < 0 || row >= rows) return null;
    return { row, col };
  };

  const onMove = (e: ReactMouseEvent<SVGSVGElement>) => {
    if (!editMode) return;
    const r = slotAt(e);
    if (!r) return setHover(null);
    const exists = rungs.some((x) => x.row === r.row && x.col === r.col);
    setHover({ rung: r, exists, valid: exists || validateRung(rungs, r, n, rows).ok });
  };

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={label}
      className={`block rounded-2xl ${editMode ? 'cursor-crosshair bg-brand-500/5 ring-1 ring-brand-500/30' : ''}`}
      onPointerMove={onMove}
      onPointerLeave={() => setHover(null)}
      onClick={(e) => {
        if (!editMode) return;
        const r = slotAt(e);
        if (r) onToggleRung(r);
      }}
    >
      {Array.from({ length: n }, (_, c) => (
        <line
          key={`v${c}`}
          x1={colX(g, c)}
          x2={colX(g, c)}
          y1={0}
          y2={height}
          stroke="var(--board-line)"
          strokeWidth={3}
          strokeLinecap="round"
        />
      ))}
      {editMode &&
        Array.from({ length: rows }, (_, row) =>
          Array.from({ length: n - 1 }, (_, col) => (
            <circle
              key={`s${row}-${col}`}
              cx={(colX(g, col) + colX(g, col + 1)) / 2}
              cy={rowY(g, row)}
              r={1.8}
              fill="var(--board-rung)"
              opacity={0.6}
            />
          )),
        )}
      {rungs.map((r) => (
        <line
          key={`r${r.row}-${r.col}`}
          x1={colX(g, r.col)}
          x2={colX(g, r.col + 1)}
          y1={rowY(g, r.row)}
          y2={rowY(g, r.row)}
          stroke="var(--board-rung)"
          strokeWidth={3}
          strokeLinecap="round"
        />
      ))}
      {editMode && hover && (
        <line
          x1={colX(g, hover.rung.col)}
          x2={colX(g, hover.rung.col + 1)}
          y1={rowY(g, hover.rung.row)}
          y2={rowY(g, hover.rung.row)}
          stroke={hover.exists ? '#f43f5e' : hover.valid ? '#8b5cf6' : '#f59e0b'}
          strokeWidth={5}
          strokeLinecap="round"
          strokeDasharray={hover.exists ? '4 4' : undefined}
          opacity={0.8}
          pointerEvents="none"
        />
      )}
      {children}
    </svg>
  );
});

/* --------------------------------- Routes --------------------------------- */

const toAttr = (pts: readonly Point[]) => pts.map((p) => `${p.x},${p.y}`).join(' ');

function StaticRoute({ points, color }: { points: Point[]; color: string }) {
  const end = points[points.length - 1];
  return (
    <g pointerEvents="none">
      <polyline points={toAttr(points)} fill="none" stroke={color} strokeOpacity={0.25} strokeWidth={10} strokeLinejoin="round" strokeLinecap="round" />
      <polyline points={toAttr(points)} fill="none" stroke={color} strokeWidth={4.5} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={end.x} cy={end.y - 4} r={5} fill={color} />
    </g>
  );
}

function AnimatedRoute({
  points,
  color,
  pxPerSec,
  maxSec,
  delay,
  onDone,
  onMove,
}: {
  points: Point[];
  color: string;
  pxPerSec: number;
  maxSec: number;
  delay: number;
  onDone: () => void;
  onMove?: (x: number) => void;
}) {
  const total = useMemo(() => polylineLength(points), [points]);
  const progress = useMotionValue(0);
  const cx = useTransform(progress, (p) => pointAt(points, p, total).x);
  const cy = useTransform(progress, (p) => pointAt(points, p, total).y);
  const doneRef = useRef(onDone);
  const moveRef = useRef(onMove);
  doneRef.current = onDone;
  moveRef.current = onMove;

  useEffect(() => {
    const duration = Math.min(maxSec, Math.max(0.35, total / pxPerSec));
    const controls = animate(progress, 1, {
      duration,
      delay,
      ease: [0.45, 0.05, 0.35, 1],
      onUpdate: (p) => moveRef.current?.(pointAt(points, p, total).x),
      onComplete: () => doneRef.current(),
    });
    return () => controls.stop();
    // Animation is keyed by game + participant; restarting on prop identity changes is not wanted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <g pointerEvents="none">
      <motion.polyline
        points={toAttr(points)}
        fill="none"
        stroke={color}
        strokeOpacity={0.3}
        strokeWidth={12}
        strokeLinejoin="round"
        strokeLinecap="round"
        style={{ pathLength: progress }}
      />
      <motion.polyline
        points={toAttr(points)}
        fill="none"
        stroke={color}
        strokeWidth={5}
        strokeLinejoin="round"
        strokeLinecap="round"
        style={{ pathLength: progress }}
      />
      <motion.circle cx={cx} cy={cy} r={11} fill={color} opacity={0.25} />
      <motion.circle cx={cx} cy={cy} r={6.5} fill="#fff" stroke={color} strokeWidth={3.5} />
    </g>
  );
}
