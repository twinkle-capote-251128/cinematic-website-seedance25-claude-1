import gsap from 'gsap';
import { CustomEase } from 'gsap/CustomEase';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { Film } from './film.js';
import { Spring } from './spring.js';

gsap.registerPlugin(ScrollTrigger, CustomEase);
const IN = CustomEase.create('in', '0.16, 1, 0.3, 1');
const OUT = CustomEase.create('out', '0.7, 0, 0.84, 0');

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = gsap.utils.clamp;
const media = (q) => matchMedia(q).matches;

const REDUCED = media('(prefers-reduced-motion: reduce)');
const MOBILE = media('(max-width: 820px), (hover: none) and (pointer: coarse)');
const SCRUB = !REDUCED && !MOBILE;
const root = document.documentElement;

history.scrollRestoration = 'manual';
const poster = $('.hero__poster');
poster.src = '/poster.webp';

let lenis;
if (REDUCED) $('[data-hint]').textContent = 'Out of the dark';
else {
  if (MOBILE) $('[data-hint]').textContent = 'Held in the dark';
  scrollTo(0, 0);
  lenis = new Lenis({ duration: 1.2, easing: IN });
  lenis.stop();
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  hideLines();
  pointer();
  numbers();
  const film = SCRUB ? new Film($('.hero__film')) : null;
  if (film) root.classList.add('scrub');
  const hero = film ? pinHero(film) : null;
  loader(film, hero);
}

$$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
  if (!lenis) return;
  e.preventDefault();
  const id = a.getAttribute('href');
  lenis.scrollTo(id === '#film' ? 0 : id, { duration: 1.8 });
}));

/* ---------- Loader ---------- */

async function loader(film, hero) {
  const el = $('.loader'), clip = $('.loader__clip'), fill = $('.loader__line b'), count = $('.loader__count');
  const fonts = Promise.race([
    Promise.all([document.fonts.load('900 1em Archivo'), document.fonts.load('400 1em "Martian Mono"')]),
    new Promise((r) => setTimeout(r, 1500)),
  ]).catch(() => {});

  // The macro clip is the only thing that gates the start.
  await new Promise((resolve) => {
    if (clip.readyState >= 3 || clip.error) return resolve();
    clip.addEventListener('canplay', resolve, { once: true });
    clip.addEventListener('error', resolve, { once: true });
    setTimeout(resolve, 4000);
  });
  clip.play().catch(() => {});

  // Its runtime pays for the frame sequence. The line shows whichever is behind: time or frames.
  const started = performance.now(), HOLD = 1200;
  let loaded = film ? 0 : 1;
  const line = new Spring(0, { k: 90, c: 19 }, (v) => {
    v = clamp(0, 1, v);
    fill.style.transform = `scaleX(${v * 0.24})`;
    count.textContent = String(Math.round(v * 100)).padStart(3, '0');
  });
  const pace = () => line.to(Math.min(loaded, IN(Math.min(1, (performance.now() - started) / HOLD))));
  gsap.ticker.add(pace);

  await Promise.all([
    film?.load((p) => { loaded = p; }).then(() => film.prime(hero.start())),
    film ? null : poster.decode().catch(() => {}),
    fonts,
    new Promise((r) => setTimeout(r, HOLD)),
  ]);
  gsap.ticker.remove(pace);
  line.to(1);

  // Freeze the clip into both halves, then part them along the line.
  $$('canvas', el).forEach((c) => {
    const w = innerWidth, h = innerHeight, vw = clip.videoWidth, vh = clip.videoHeight;
    c.width = w; c.height = h;
    if (!vw) return;
    const s = Math.max(w / vw, h / vh);
    c.getContext('2d').drawImage(clip, (w - vw * s) / 2, (h - vh * s) / 2, vw * s, vh * s);
  });
  el.classList.add('is-split');
  clip.pause();
  hero?.idle();

  const from = { s: 0.24 * clamp(0, 1, line.value) };
  gsap.timeline()
    .to(from, { s: 1, duration: 0.5, ease: IN, onStart: () => { line.onChange = (v) => { count.textContent = String(Math.round(clamp(0, 1, v) * 100)).padStart(3, '0'); }; }, onUpdate: () => { fill.style.transform = `scaleX(${from.s})`; } })
    .to('.loader__half--top', { yPercent: -101, duration: 0.65, ease: OUT }, 0.2)
    .to('.loader__half--bottom', { yPercent: 101, duration: 0.65, ease: OUT }, 0.2)
    .to('.loader__line', { scaleY: 0, duration: 0.3, ease: OUT }, 0.55)
    .fromTo('.hero__push', { scale: 1.22 }, { scale: 1, duration: 1.5, ease: IN }, 0.4)
    .add(() => el.classList.add('is-done'), 0.86)
    .add(heroIn, 0.62)
    .add(() => { lenis.start(); ScrollTrigger.refresh(); }, 0.8);
}

/* ---------- Type ---------- */

function hideLines() {
  gsap.set('.ln__in', { yPercent: 112 });
  gsap.set('.hero__cta', { clipPath: 'inset(100% 0% 0% 0%)' });
  gsap.set('.hero__title', { '--wdth': 62 });
}

function heroIn() {
  gsap.to('.hero__title .ln__in, .hero__note .ln__in', { yPercent: 0, duration: 1.2, ease: IN, stagger: 0.09 });
  gsap.to('.hero__title', { '--wdth': 125, duration: 1.5, ease: IN });
  gsap.to('.hero__cta', { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.1, ease: IN, delay: 0.3, clearProps: 'clipPath' });
  $$('[data-scramble]').forEach(scramble);
}

function scramble(el, n) {
  const text = el.textContent, GLYPHS = 'VESK09XANHTMZ';
  const s = new Spring(0, { k: 42 - n * 10, c: 12.5 }, (v) => {
    const settled = v > 0.985 ? text.length : Math.floor(v * text.length);
    el.textContent = [...text].map((ch, i) => (i < settled || ch === ' ' ? ch : GLYPHS[(Math.random() * GLYPHS.length) | 0])).join('');
  });
  s.to(1);
}

function numbers() {
  $$('.num').forEach((num) => {
    const fig = $('[data-count]', num), end = +fig.dataset.count, dp = end % 1 ? 1 : 0;
    const show = (v) => { fig.textContent = v.toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp }); };
    const state = { v: 0 };
    show(0);
    ScrollTrigger.create({
      trigger: num, start: 'top 82%', once: true,
      onEnter: () => {
        gsap.to($$('.ln__in', num), { yPercent: 0, duration: 1.3, ease: IN, stagger: 0.1 });
        gsap.fromTo($('.num__fig', num), { '--wdth': 62 }, { '--wdth': 125, duration: 1.8, ease: IN });
        gsap.to(state, { v: end, duration: 2.2, ease: IN, onUpdate: () => show(state.v) });
      },
    });
  });
}

/* ---------- Hero: idle, handover, scrub ---------- */

function pinHero(film) {
  const SPAN = film.last * 0.4; // idle never uses up more than this much of the turn
  const W = 0.1, PHASE = 0.55;  // slow sweep, already moving on the first visible frame
  const idleAt = (t) => (SPAN * (1 - Math.cos(PHASE + W * t))) / 2;
  let mode = 'wait', clock = 0, origin = 0, frame = idleAt(0), vel = 0, progress = 0;
  let titleOut = false, beatIn = false;

  const st = ScrollTrigger.create({
    trigger: '.hero', start: 'top top', end: '+=520%', pin: true, anticipatePin: 1,
    onUpdate: (self) => { progress = self.progress; if (progress > 0) handover(); beats(progress); },
  });

  // Scroll takes over from wherever idle left the car. The remaining rotation is spread over
  // the whole pin and the spring inherits idle's speed, so there is nothing to jump.
  function handover() {
    if (mode !== 'idle') return;
    origin = frame;
    mode = 'scroll';
  }

  const skew = new Spring(0, { k: 120, c: 17 }, (v) => { $('.hero__skew').style.transform = `skewY(${v.toFixed(3)}deg)`; });

  gsap.ticker.add((_, ms) => {
    const dt = Math.min(ms, 50) / 1000;
    if (mode === 'wait' || !st.isActive && progress === 1 && Math.abs(vel) < 0.01) return;
    if (mode === 'idle') {
      const next = idleAt((clock += dt));
      vel = dt ? (next - frame) / dt : vel;
      frame = next;
    } else {
      const target = origin + (film.last - origin) * progress;
      for (let i = 0, h = dt / 4; i < 4; i++) {
        vel += (90 * (target - frame) - 19 * vel) * h;
        frame += vel * h;
      }
    }
    film.draw(frame, vel < 0 ? -1 : 1);
    skew.to(st.isActive ? clamp(-1.8, 1.8, lenis.velocity * 0.028) : 0);
  });

  function beats(p) {
    if (p > 0.06 !== titleOut) {
      titleOut = !titleOut;
      gsap.to('.hero__title .ln__in, .hero__note .ln__in', { yPercent: titleOut ? -112 : 0, duration: titleOut ? 0.55 : 1.1, ease: titleOut ? OUT : IN, stagger: 0.05, overwrite: 'auto' });
      gsap.to('.hero__title', { '--wdth': titleOut ? 62 : 125, duration: titleOut ? 0.6 : 1.3, ease: titleOut ? OUT : IN, overwrite: 'auto' });
    }
    const on = p > 0.42 && p < 0.8;
    if (on !== beatIn) {
      beatIn = on;
      const line = $('.hero__beat .ln__in');
      gsap.set('.hero__beat', { visibility: 'visible' });
      if (on) gsap.set(line, { yPercent: 112 });
      gsap.to(line, { yPercent: on ? 0 : -112, duration: on ? 1.2 : 0.55, ease: on ? IN : OUT, overwrite: 'auto' });
      gsap.fromTo('.hero__beat', { '--wdth': on ? 62 : 125 }, { '--wdth': on ? 125 : 62, duration: on ? 1.5 : 0.6, ease: on ? IN : OUT, overwrite: 'auto' });
    }
  }

  // Read-only view of the playhead, used by the checks.
  window.__film = () => ({ mode, frame, vel, progress, cached: film.bitmaps.size });
  return { start: () => idleAt(0), idle: () => { mode = 'idle'; } };
}

/* ---------- Pointer ---------- */

function pointer() {
  root.classList.add('springs');
  $$('.nav a, .end a').forEach((a) => {
    const wipe = new Spring(0, { k: 210, c: 25 }, (v) => a.style.setProperty('--wipe', clamp(0, 1.02, v)));
    const over = (on) => { a.style.setProperty('--wipe-from', on ? 'left' : 'right'); wipe.to(on ? 1 : 0); };
    ['pointerenter', 'focus'].forEach((e) => a.addEventListener(e, () => over(true)));
    ['pointerleave', 'blur'].forEach((e) => a.addEventListener(e, () => over(false)));
  });
  if (!media('(hover: hover) and (pointer: fine)')) return;

  const cursor = $('.cursor'), pos = { x: 0, y: 0, s: 0 };
  const paint = () => { cursor.style.transform = `translate(${pos.x}px, ${pos.y}px) scale(${Math.max(0, pos.s)})`; };
  const cx = new Spring(0, { k: 620, c: 42 }, (v) => { pos.x = v; paint(); });
  const cy = new Spring(0, { k: 620, c: 42 }, (v) => { pos.y = v; paint(); });
  const cs = new Spring(0, { k: 260, c: 21 }, (v) => { pos.s = v; paint(); });
  const DOT = 0.13;
  let seen = false;

  const btn = $('.btn'), label = $('span', btn), wrap = $('.hero__cta');
  const pull = { x: 0, y: 0 };
  const move = () => {
    btn.style.transform = `translate(${pull.x}px, ${pull.y}px)`;
    label.style.transform = `translate(${pull.x * 0.35}px, ${pull.y * 0.35}px)`;
  };
  const bx = new Spring(0, { k: 150, c: 12 }, (v) => { pull.x = v; move(); });
  const by = new Spring(0, { k: 150, c: 12 }, (v) => { pull.y = v; move(); });

  addEventListener('pointermove', (e) => {
    if (!seen) {
      seen = true;
      root.classList.add('has-cursor');
      cx.value = e.clientX; cy.value = e.clientY;
      cs.to(DOT);
    }
    cx.to(e.clientX); cy.to(e.clientY);
    // The wrapper does not move, so the pull cannot feed back into its own measurement.
    const r = wrap.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const near = Math.abs(dx) < r.width / 2 + 70 && Math.abs(dy) < r.height / 2 + 70;
    bx.to(near ? dx * 0.32 : 0); by.to(near ? dy * 0.42 : 0);
  }, { passive: true });
  document.addEventListener('pointerover', (e) => {
    const on = !!e.target.closest?.('a');
    cursor.classList.toggle('is-over', on);
    if (seen) cs.to(on ? 1 : DOT);
  });
  root.addEventListener('pointerleave', () => { cs.to(0); bx.to(0); by.to(0); });
}
