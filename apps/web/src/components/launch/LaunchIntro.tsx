import { useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  LAUNCH_INKS,
  LAUNCH_WORDMARK,
  WIZARD_INTRO,
  launchWordmarkSize,
  wizardIntroFrame,
  wizardIntroLockupTop,
  wizardIntroStageGuess,
  type WizardIntroStage,
} from '@podpal/core';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../theme';
import { useReducedMotion } from '../../ui';
import { WIZARD_ART } from './wizardArt';

/**
 * The launch intro (the wizard, Milo's design; wizardIntroFrame in @podpal/core). It plays once,
 * on a cold load of the page: it takes over from the launch screen index.html paints first, on
 * the same frame, and hands off to whatever the app has drawn under it once the beat is over and
 * the session is known. Drawn outside #root, which it moves as the app comes in.
 */

/** When this page load's intro began and when the app was ready, in performance.now() time: one intro a page load */
let startedAt: number | null = null;
let readyAt: number | null = null;
let over = false;

/**
 * The app under the intro waits to draw its page until the intro is still (the wordmark held, or the
 * reduced-motion frame), so its first render, the heaviest work of a launch, never lands on a frame
 * that is moving. Open from the start when no intro plays.
 */
let appOpen = false;
const appListeners = new Set<() => void>();
function openApp() {
  if (appOpen) return;
  appOpen = true;
  appListeners.forEach((listener) => listener());
}
const subscribeApp = (listener: () => void) => {
  appListeners.add(listener);
  return () => appListeners.delete(listener);
};

/** The page under the launch intro: drawn once the intro has come to rest */
export function AfterLaunchIntro({ children }: { children: ReactNode }) {
  const open = useSyncExternalStore(subscribeApp, () => appOpen || over);
  return open ? children : null;
}

const FIVE = [0, 1, 2, 3, 4];
const DROPS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

export function LaunchIntro() {
  const { loading } = useAuth();
  const { resolved } = useTheme();
  const still = useReducedMotion();
  const [done, setDone] = useState(over);
  const [fonts, setFonts] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const em = launchWordmarkSize(window.innerWidth);
  const pal = LAUNCH_WORDMARK.wizard;

  // Ready: the session is known and the wordmark's face is in
  useLayoutEffect(() => {
    if (over) return;
    let live = true;
    void document.fonts.load(`800 ${em}px Eczar`).then(() => live && setFonts(true), () => live && setFonts(true));
    return () => {
      live = false;
    };
  }, [em]);
  useLayoutEffect(() => {
    if (!loading && fonts && readyAt === null) readyAt = performance.now();
  }, [loading, fonts]);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || over) return;
    const q = <T extends Element = HTMLElement>(s: string) => el.querySelector(s) as T;
    const knot = q('.play-loading__knot');
    const petals = [...el.querySelectorAll<HTMLElement>('.play-loading__petal')];
    const firstPaint = [q('.play-loading__glow'), q('.play-loading__word'), q('.play-loading__bar')];
    const lockup = q('.play-intro__lockup');
    const [P, slot, rest] = [q('.play-intro__p'), q('.play-intro__slot'), q('.play-intro__rest')];
    const bar = q('.play-intro__bar');
    const fill = q('.play-intro__bar i');
    const ring = q('.play-intro__ring');
    const him = q('.play-intro__pal');
    const sparkles = q('.play-intro__sparkles');
    const cards = [...el.querySelectorAll<HTMLElement>('.play-intro__card')];
    const star = q<SVGSVGElement>('.play-intro__star');
    const app = document.getElementById('root');

    // Where the knot is (the launch screen's), and where he sits as the "o": measured, and again once the face is in
    let stage: WizardIntroStage | null = null;
    const measure = () => {
      const k = knot.getBoundingClientRect();
      const centre = { x: k.left + k.width / 2, y: k.top + k.height / 2 };
      lockup.style.top = `${wizardIntroLockupTop(centre.y, em)}px`;
      const s = slot.getBoundingClientRect();
      stage = s.width
        ? { knot: centre, pal: { width: s.width, height: s.height, foot: { x: s.left + s.width / 2, y: s.bottom } } }
        : wizardIntroStageGuess(centre, em);
      lockup.style.transformOrigin = `${stage.pal.foot.x}px 50%`;
    };
    measure();
    void document.fonts.ready.then(() => {
      // The knot has moved by then; measure it where it started
      knot.style.transform = '';
      measure();
    });
    window.addEventListener('resize', measure);

    let request = 0;
    let live = true;
    const draw = (now: number) => {
      if (!stage) return;
      startedAt ??= now;
      const ready = readyAt === null ? null : readyAt - (startedAt ?? now);
      const f = wizardIntroFrame(now - (startedAt ?? now), ready, stage, still);

      knot.style.opacity = String(f.knot.opacity);
      knot.style.transform = `rotate(${f.knot.rotate}deg) scale(${f.knot.scale})`;
      petals.forEach((petal, i) => (petal.style.transform = `translate(${DROPS[i][0] * f.knot.part}px, ${DROPS[i][1] * f.knot.part}px)`));
      for (const part of firstPaint) if (part) part.style.opacity = String(f.splash.opacity * (part.classList.contains('play-loading__glow') ? 0.4 : 1));

      lockup.style.opacity = String(f.lockup.opacity);
      lockup.style.transform = `scale(${f.lockup.scale})`;
      P.style.opacity = String(f.letters.p.opacity);
      P.style.transform = `translateX(${f.letters.p.x}px)`;
      rest.style.opacity = String(f.letters.rest.opacity);
      rest.style.transform = `translateX(${f.letters.rest.x}px)`;
      bar.style.top = `${f.bar.y}px`;
      bar.style.left = `${stage.knot.x}px`;
      bar.style.opacity = String(f.bar.opacity * f.lockup.opacity);
      fill.style.left = `${f.bar.from * 100}%`;
      fill.style.width = `${(f.bar.to - f.bar.from) * 100}%`;

      if (f.ring) {
        ring.style.display = 'block';
        ring.style.left = `${f.ring.x - f.ring.radius}px`;
        ring.style.top = `${f.ring.y - f.ring.radius}px`;
        ring.style.width = ring.style.height = `${f.ring.radius * 2}px`;
        ring.style.borderWidth = `${f.ring.width}px`;
        ring.style.opacity = String(f.ring.opacity);
      } else ring.style.display = 'none';

      him.style.display = f.pal.visible ? 'block' : 'none';
      him.style.width = `${stage.pal.width}px`;
      him.style.height = `${stage.pal.height}px`;
      him.style.opacity = String(f.pal.opacity);
      him.style.transform = `translate(${f.pal.x - stage.pal.width / 2}px, ${f.pal.y - stage.pal.height}px) rotate(${f.pal.rotate}deg) scale(${f.pal.scale * f.pal.scaleX}, ${f.pal.scale * f.pal.scaleY})`;
      sparkles.style.transform = `rotate(${f.sparkles.rotate}deg) scale(${f.sparkles.scale})`;

      cards.forEach((card, i) => {
        const c = f.cards[i];
        if (!c) {
          card.style.display = 'none';
          return;
        }
        card.style.display = 'block';
        card.style.width = `${c.width}px`;
        card.style.height = `${c.height}px`;
        card.style.transform = `translate(${c.x - c.width / 2}px, ${c.y - c.height / 2}px) rotate(${c.rotate}deg)`;
        card.style.background = `var(--color-mana-${c.colour})`;
        card.style.opacity = String(c.opacity);
      });

      if (f.star) {
        star.style.display = 'block';
        star.style.width = star.style.height = `${f.star.size}px`;
        star.style.transform = `translate(${f.star.x - f.star.size / 2}px, ${f.star.y - f.star.size / 2}px) rotate(${f.star.rotate}deg) scale(${f.star.scale})`;
      } else star.style.display = 'none';

      // Still from here on (the wordmark held, or the reduced-motion frame): the page can draw under it
      if (now - startedAt >= (still ? WIZARD_INTRO.stillIn : WIZARD_INTRO.beat)) openApp();

      el.style.opacity = String(f.intro.opacity);
      if (app) {
        app.style.opacity = String(f.home.opacity);
        app.style.transform = f.home.translateY ? `translateY(${f.home.translateY}px)` : '';
      }

      if (f.done) {
        over = true;
        openApp();
        setDone(true);
        return;
      }
      request = requestAnimationFrame(draw);
    };
    // His pictures decoded and the wordmark's face in before the clock starts, so neither stalls a frame
    // that moves; until then it holds the launch screen's own frame
    const pictures = [...el.querySelectorAll('img')].map((img) => img.decode().catch(() => undefined));
    void Promise.all([...pictures, document.fonts.load(`800 ${em}px Eczar`).catch(() => undefined)]).then(() => {
      if (!live) return;
      if (startedAt === null) {
        knot.style.transform = '';
        measure();
      }
      request = requestAnimationFrame(draw);
    });

    return () => {
      live = false;
      cancelAnimationFrame(request);
      window.removeEventListener('resize', measure);
      if (app) {
        app.style.opacity = '';
        app.style.transform = '';
      }
    };
  }, [em, still]);

  if (done) return null;
  const ink = resolved === 'night' ? LAUNCH_INKS.cream : undefined;
  return createPortal(
    <div
      ref={root}
      className="play-loading play-intro"
      aria-hidden="true"
      style={{ ['--pal-ink' as string]: LAUNCH_INKS.palInk, ['--pal-cream' as string]: LAUNCH_INKS.palCream }}
    >
      {/* The launch screen's frame, as index.html paints it: the intro begins exactly there */}
      <div className="play-loading__stack">
        <div className="play-loading__knot">
          <span className="play-loading__glow" />
          <span className="play-loading__petal" />
          <span className="play-loading__petal" />
          <span className="play-loading__petal" />
          <span className="play-loading__petal" />
        </div>
        <div className="play-loading__word">PodPal</div>
        <div className="play-loading__bar">
          <i />
        </div>
      </div>

      <div
        className="play-intro__lockup"
        style={{ fontSize: em, lineHeight: LAUNCH_WORDMARK.lineHeight, letterSpacing: `${LAUNCH_WORDMARK.letterSpacing}em`, color: ink }}
      >
        <span className="play-intro__p">P</span>
        <span
          className="play-intro__slot"
          style={{
            width: em * pal.width,
            height: em * pal.height,
            marginLeft: em * pal.before,
            marginRight: em * pal.after,
            // As on the sign-in screen: his foot sits `drop` below the baseline; the words' line reaches `descent` below it
            marginBottom: em * (LAUNCH_WORDMARK.descent - pal.drop),
          }}
        />
        <span className="play-intro__rest">dPal</span>
      </div>
      <div className="play-intro__bar">
        <i />
      </div>
      <div className="play-intro__ring" />
      {FIVE.map((i) => (
        <div key={i} className="play-intro__card" />
      ))}
      <div className="play-intro__pal">
        <img src={WIZARD_ART.base} alt="" />
        <img src={WIZARD_ART.sparkles} alt="" className="play-intro__sparkles" />
      </div>
      <svg className="play-intro__star" viewBox="-12 -12 24 24">
        <path d={STAR} className="play-intro__star-rim" />
        <path d={STAR} className="play-intro__star-face" />
      </svg>
    </div>,
    document.body,
  );
}

/** The star off his hat: four points, bowed in */
const STAR = 'M0-10Q1.6-1.6 10 0Q1.6 1.6 0 10Q-1.6 1.6-10 0Q-1.6-1.6 0-10Z';
