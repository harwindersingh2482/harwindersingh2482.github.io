import './styles/main.css';
import { LIVE_QUERY, savesData } from './policy.ts';
import { afterFailure, clamp, progressAt, reading } from './scene/timeline.ts';
import type { Engine } from './scene/engine.ts';

const root = document.documentElement;
const story = document.querySelector<HTMLElement>('.story')!;
const stage = document.querySelector<HTMLElement>('.stage')!;
const poster = document.querySelector<HTMLElement>('.poster')!;
const chapters = [...document.querySelectorAll<HTMLElement>('.chapter')];
const texts = chapters.map((c) => c.querySelector<HTMLElement>('.chapter__text')!);

// ---------------------------------------------------------------- which version of the page

const query = matchMedia(LIVE_QUERY);
let gaveUp = false;
let attempts = 0;
let engine: Engine | null = null;
let loading: AbortController | null = null;
let centres: number[] = [];
let p = 0;

const wantsLive = (): boolean => query.matches && !savesData() && !gaveUp;

function measure(): void {
  const top = scrollY;
  centres = chapters.map((c) => {
    const r = c.getBoundingClientRect();
    return r.top + top + r.height / 2;
  });
}

let queued = false;
function onScroll(): void {
  if (queued || !root.classList.contains('live')) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    follow();
  });
}

function follow(): void {
  p = progressAt(scrollY + innerHeight / 2, centres);
  texts.forEach((t, i) => {
    const o = i === 0 && p < 0.22 ? 1 : reading(p, i);
    t.style.opacity = o === 1 ? '' : o.toFixed(3);
    // invisible, but still there for screen readers and the Tab key (see 'focusin')
    t.classList.toggle('is-away', o < 0.5);
  });
  // the poster shows the opening only; it must never stand behind another chapter
  poster.style.opacity = engine ? '' : String(1 - clamp((p - 0.2) / 0.2));
  engine?.setProgress(p);
}

/** Changes the layout without losing the reader's place. */
function setMode(live: boolean): void {
  if (root.classList.contains('live') === live) return;
  const keep = scrollY > innerHeight * 0.5 ? nearestBlock() : null;
  root.classList.toggle('live', live);
  for (const t of texts) {
    t.style.opacity = '';
    t.classList.remove('is-away');
  }
  measure();
  keep?.scrollIntoView({ block: 'center', behavior: 'instant' });
}

function nearestBlock(): HTMLElement | null {
  const mid = innerHeight / 2;
  let best: HTMLElement | null = null;
  let distance = Infinity;
  for (const el of [...texts, ...document.querySelectorAll<HTMLElement>('main > section:not(.story) h2')]) {
    const r = el.getBoundingClientRect();
    const d = Math.abs((r.top + r.bottom) / 2 - mid);
    if (d < distance) [best, distance] = [el, d];
  }
  return best;
}

// ---------------------------------------------------------------- the 3D scene

function closeScene(): void {
  loading?.abort();
  loading = null;
  engine?.dispose();
  engine = null;
  stage.classList.remove('is-live');
  stage.dataset.scene = 'off';
}

function useStills(reason: string): void {
  gaveUp = true;
  closeScene();
  stage.dataset.scene = `stills:${reason}`;
  setMode(false);
}

async function openScene(): Promise<void> {
  if (engine || loading || !wantsLive()) return;
  const job = new AbortController();
  loading = job;
  stage.dataset.scene = 'loading';
  // a canvas whose context was lost cannot be used again: always start with a new one
  const old = stage.querySelector('canvas')!;
  const canvas = old.cloneNode(false) as HTMLCanvasElement;
  old.replaceWith(canvas);
  try {
    const { createEngine } = await import('./scene/engine.ts');
    if (job.signal.aborted) return;
    const made = await createEngine(canvas, p, {
      ready() {
        stage.classList.add('is-live');
        stage.dataset.scene = 'ready';
      },
      lost(reason) {
        engine = null;
        loading = null;
        stage.classList.remove('is-live');
        if (afterFailure(attempts++) === 'retry') void openScene();
        else useStills(reason);
      },
    }, job.signal);
    if (job.signal.aborted) return made.dispose();
    engine = made;
    loading = null;
    follow();
  } catch (error) {
    if (job.signal.aborted) return;
    console.info('3D scene not available, showing pictures instead.', error instanceof Error ? error.message : error);
    useStills('load');
  }
}

function applyPolicy(): void {
  const live = wantsLive();
  setMode(live);
  if (live) {
    follow();
    void openScene();
  } else {
    closeScene();
  }
}

// ---------------------------------------------------------------- wiring

measure();
addEventListener('scroll', onScroll, { passive: true });
let size = '';
new ResizeObserver(() => {
  measure();
  const now = `${stage.clientWidth}x${stage.clientHeight}`;
  if (now !== size) {
    size = now;
    engine?.resize();
  }
  if (root.classList.contains('live')) follow();
}).observe(story);
addEventListener('resize', () => {
  measure();
  const now = `${stage.clientWidth}x${stage.clientHeight}`;
  if (now !== size) {
    size = now;
    engine?.resize();
  }
  if (root.classList.contains('live')) follow();
});
addEventListener('pointermove', (e) => {
  if (engine && e.pointerType === 'mouse') engine.setPointer((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1, true);
}, { passive: true });
document.documentElement.addEventListener('pointerleave', () => engine?.setPointer(0, 0, false));
story.addEventListener('pointerdown', (e) => {
  if (e.button === 0 && !(e.target as HTMLElement).closest('a')) engine?.poke();
}, { passive: true });

// keyboard: a link inside a chapter brings its chapter to the middle
story.addEventListener('focusin', (e) => {
  const link = e.target as HTMLElement;
  const i = chapters.findIndex((c) => c.contains(link));
  if (i < 0 || !root.classList.contains('live') || !link.matches(':focus-visible')) return;
  scrollTo({ top: i === 0 ? 0 : centres[i]! - innerHeight / 2, behavior: 'instant' });
});

let onScreen = true;
const showing = (): void => engine?.setVisible(onScreen && !document.hidden);
new IntersectionObserver(([entry]) => {
  onScreen = entry!.isIntersecting;
  showing();
}).observe(stage);
document.addEventListener('visibilitychange', showing);
query.addEventListener('change', applyPolicy);

// the key boards further down: pressed until they come into view, then they jump up one after the other, once
if (matchMedia('(prefers-reduced-motion: no-preference)').matches) {
  const play = new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      target.classList.replace('is-waiting', 'is-played');
      play.unobserve(target);
    }
  }, { rootMargin: '0px 0px -14% 0px' });
  for (const el of document.querySelectorAll<HTMLElement>('.board, .caps')) {
    if (el.getBoundingClientRect().top < innerHeight) continue;
    el.classList.add('is-waiting');
    play.observe(el);
  }
}

// the name moves into the bar once the big one has left the screen
const bar = document.querySelector<HTMLElement>('.bar')!;
new IntersectionObserver(([entry]) => bar.classList.toggle('has-name', !entry!.isIntersecting), { rootMargin: '-72px 0px 0px' })
  .observe(document.querySelector('h1')!);

const year = document.querySelector('[data-year]');
if (year) year.textContent = String(new Date().getFullYear());

setMode(wantsLive());
if (root.classList.contains('live')) follow();
// text and pictures first, the scene right after
const begin = (): void => {
  if ('requestIdleCallback' in window) requestIdleCallback(applyPolicy, { timeout: 1200 });
  else setTimeout(applyPolicy, 200);
};
if (document.readyState === 'complete') begin();
else addEventListener('load', begin, { once: true });
