/**
 * Lightweight canvas particle engine shared by the whole app (bursts + confetti).
 * A single fixed canvas is created lazily and removed again when idle.
 */

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  rot: number;
  vr: number;
  shape: 'circle' | 'rect' | 'star';
  gravity: number;
  drag: number;
}

let canvas: HTMLCanvasElement | null = null;
let g: CanvasRenderingContext2D | null = null;
let particles: Particle[] = [];
let raf = 0;
let last = 0;
const MAX = 900;

const reducedMotion = () =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function ensureCanvas() {
  if (canvas) return;
  canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    width: '100vw',
    height: '100vh',
    pointerEvents: 'none',
    zIndex: '80',
  } satisfies Partial<CSSStyleDeclaration>);
  document.body.appendChild(canvas);
  g = canvas.getContext('2d');
  resize();
  window.addEventListener('resize', resize);
}

function resize() {
  if (!canvas || !g) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function teardown() {
  cancelAnimationFrame(raf);
  raf = 0;
  window.removeEventListener('resize', resize);
  canvas?.remove();
  canvas = null;
  g = null;
}

function drawStar(c: CanvasRenderingContext2D, r: number) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.45;
    c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  c.closePath();
  c.fill();
}

function frame(t: number) {
  if (!g || !canvas) return;
  const dt = Math.min(0.05, (t - last) / 1000 || 0.016);
  last = t;
  g.clearRect(0, 0, window.innerWidth, window.innerHeight);
  particles = particles.filter((p) => p.life < p.maxLife);
  for (const p of particles) {
    p.life += dt;
    p.vx *= 1 - p.drag * dt;
    p.vy = p.vy * (1 - p.drag * dt) + p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vr * dt;
    const alpha = Math.max(0, 1 - p.life / p.maxLife);
    g.save();
    g.globalAlpha = alpha;
    g.translate(p.x, p.y);
    g.rotate(p.rot);
    g.fillStyle = p.color;
    if (p.shape === 'circle') {
      g.beginPath();
      g.arc(0, 0, p.size / 2, 0, Math.PI * 2);
      g.fill();
    } else if (p.shape === 'star') {
      drawStar(g, p.size);
    } else {
      g.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    }
    g.restore();
  }
  if (particles.length > 0) raf = requestAnimationFrame(frame);
  else teardown();
}

function run() {
  if (!raf) {
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
}

function add(p: Particle) {
  if (particles.length < MAX) particles.push(p);
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Small radial burst at a screen position (used on every arrival). */
export function burst(x: number, y: number, colors: string[], count = 28) {
  if (typeof document === 'undefined') return;
  ensureCanvas();
  const n = reducedMotion() ? Math.ceil(count / 4) : count;
  for (let i = 0; i < n; i++) {
    const a = rnd(0, Math.PI * 2);
    const sp = rnd(80, 320);
    add({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 60,
      life: 0,
      maxLife: rnd(0.6, 1.2),
      size: rnd(3, 7),
      color: colors[i % colors.length],
      rot: rnd(0, 6),
      vr: rnd(-8, 8),
      shape: i % 5 === 0 ? 'star' : 'circle',
      gravity: 380,
      drag: 1.6,
    });
  }
  run();
}

const CONFETTI = ['#f43f5e', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#ec4899', '#facc15', '#14b8a6'];

/** Full-screen confetti shower for wins. */
export function confetti(intensity = 1) {
  if (typeof document === 'undefined') return;
  ensureCanvas();
  const w = window.innerWidth;
  const h = window.innerHeight;
  const n = Math.round((reducedMotion() ? 30 : 160) * intensity);
  for (let i = 0; i < n; i++) {
    const fromLeft = i % 2 === 0;
    add({
      x: fromLeft ? rnd(-20, w * 0.15) : rnd(w * 0.85, w + 20),
      y: rnd(h * 0.55, h * 0.95),
      vx: fromLeft ? rnd(120, 520) : rnd(-520, -120),
      vy: rnd(-900, -450),
      life: 0,
      maxLife: rnd(2.2, 3.4),
      size: rnd(7, 13),
      color: CONFETTI[i % CONFETTI.length],
      rot: rnd(0, 6),
      vr: rnd(-12, 12),
      shape: i % 7 === 0 ? 'star' : 'rect',
      gravity: 620,
      drag: 1.1,
    });
  }
  run();
}

/** Dark, heavy burst for penalty results. */
export function thud(x: number, y: number) {
  burst(x, y, ['#ef4444', '#7f1d1d', '#f97316', '#1f2937'], 36);
}
