'use client';
/* eslint-disable @next/next/no-img-element -- fixed-size dossier slots use plain <picture>/<img> with object-fit, like the 2D TOPY.OS page */

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { Chakra_Petch, JetBrains_Mono } from 'next/font/google';
import { EMAIL, GATES, GITHUB, JOBS, LINKEDIN, RESUME, STACK, STATS, WORK, whole } from '@/components/cyber/resume';
import { CPS, INITIAL_STATE, INTRO_LOG, SH, type CityState } from './data';
import type { CityHandle } from './engine';
import { pickView, probeWebGL } from './support';
import { yearsInWords } from '@/lib/experience';
import { useYearsOfExperience } from '@/hooks/useYearsOfExperience';
import './city.css';

// Same fallback chain as the design ('Chakra Petch', sans-serif / 'JetBrains Mono', monospace): symbols the
// webfonts lack (∞ ▸ ↗ ◆ …) must come from the plain system fonts, not next/font's metric-adjusted Arial.
const chakra = Chakra_Petch({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-city', display: 'swap', adjustFontFallback: false, fallback: ['sans-serif'] });
const mono = JetBrains_Mono({ subsets: ['latin'], weight: ['400', '500', '700'], variable: '--font-city-mono', display: 'swap', adjustFontFallback: false, fallback: ['monospace'] });
/** Canvas signage is drawn with the same (hashed) next/font families. */
const FONTS = { display: chakra.style.fontFamily, mono: mono.style.fontFamily };

// The 2D TOPY.OS page, loaded only when the city cannot run (no WebGL2, software GPU, reduced motion, errors).
const CyberHome = dynamic(() => import('@/components/cyber/CyberHome').then((m) => m.CyberHome), { ssr: false });

const OS = '/os/';

const READY_KEYS: [string, string][] = [['W/↑', 'THROTTLE'], ['A D', 'STEER'], ['SHIFT', 'BOOST'], ['SCROLL', 'CRUISE'], ['V', 'FLY MODE'], ['G', 'RACE'], ['M', 'LOFI']];

const OFF = '#9a9ab4';

/**
 * The loader (and its SKIP button) is server-rendered, so it can be tapped before React hydrates.
 * This inline listener, placed ahead of the loader in the HTML, remembers such a tap.
 */
const EARLY_SKIP =
  "(function(){function h(e){var t=e.target;if(t&&t.closest&&t.closest('.city-skip'))window.__cityEarlySkip=1}" +
  "document.addEventListener('click',h,true);" +
  "window.__cityEarlySkipOff=function(){document.removeEventListener('click',h,true);delete window.__cityEarlySkip;delete window.__cityEarlySkipOff}})()";

type EarlySkip = { __cityEarlySkip?: number; __cityEarlySkipOff?: () => void };

/** Resolves after the next paint once the main thread is idle (or after 300 ms at the latest). */
function afterPaintIdle() {
  return new Promise<void>((resolve) =>
    requestAnimationFrame(() =>
      setTimeout(() => {
        if ('requestIdleCallback' in window) window.requestIdleCallback(() => resolve(), { timeout: 300 });
        else resolve();
      }, 0),
    ),
  );
}

/**
 * `/`: TOPY.OS - Neon City 3D. Ride a hover-bike down a neon Sài Gòn avenue; each gate opens a file
 * (about, work, ledger, stack, contact). The three.js engine is loaded on demand; when the city
 * cannot run, the 2D TOPY.OS page renders here instead. Panel content is always in the DOM.
 */
export function CityHome() {
  const [view, setView] = useState<'city' | '2d'>('city');
  const [s, setS] = useState<CityState>(INITIAL_STATE);
  const [copied, setCopied] = useState(false);
  const years = useYearsOfExperience();
  const rootRef = useRef<HTMLElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const eng = useRef<CityHandle | null>(null);
  /** SKIP pressed before the engine exists: applied as soon as it starts. */
  const skipQueued = useRef(false);

  useEffect(() => {
    // Hydrated: take over a pre-hydration SKIP tap, then drop the early listener and its flag so a
    // later client-side visit to / does not skip by itself.
    const early = window as EarlySkip;
    if (early.__cityEarlySkip) skipQueued.current = true;
    early.__cityEarlySkipOff?.();
    if (pickView(window.location.search, window.matchMedia('(prefers-reduced-motion: reduce)').matches, probeWebGL) === '2d') {
      setView('2d');
      return;
    }
    let dead = false;
    const fallback = (err: unknown) => {
      console.warn('[city] falling back to 2D:', err);
      eng.current?.dispose();
      eng.current = null;
      if (!dead) setView('2d');
    };
    // Download the engine now, but start building the city only after the loader has painted and
    // the page is idle, so first paint / LCP never wait on it.
    const engine = import('./engine');
    Promise.all([engine, afterPaintIdle()])
      .then(([{ createCity }]) => {
        if (dead || !hostRef.current || !rootRef.current) return;
        eng.current = createCity(hostRef.current, rootRef.current, FONTS, { onState: setS, onFallback: fallback });
        if (skipQueued.current) eng.current.skip();
      })
      .catch(fallback);
    return () => {
      dead = true;
      eng.current?.dispose();
      eng.current = null;
    };
  }, []);

  const sec = s.section && s.section !== s.dismissed ? s.section : null;
  useEffect(() => {
    if (panelRef.current) panelRef.current.scrollTop = 0;
  }, [sec]);

  if (view === '2d') return <CyberHome />;

  const act = (fn: (h: CityHandle) => void) => () => {
    if (eng.current) fn(eng.current);
  };
  /** Pointer handlers that hold a race control down, whichever way the finger leaves it. */
  const hold = (k: 'a' | 'd' | 'boost') => ({ onPointerDown: act((h) => h.press(k, true)), onPointerUp: act((h) => h.press(k, false)), onPointerLeave: act((h) => h.press(k, false)), onPointerCancel: act((h) => h.press(k, false)) });
  const skip = () => {
    if (eng.current) eng.current.skip();
    else skipQueued.current = true;
  };
  const copyEmail = () => {
    const done = () => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    };
    try {
      navigator.clipboard.writeText(EMAIL).then(done, () => (location.href = 'mailto:' + EMAIL));
    } catch {
      location.href = 'mailto:' + EMAIL;
    }
  };

  const { phase: ph, mobile } = s;
  const cp = CPS.find((c) => c.id === s.section);
  const sectorLabel = cp ? `SECTOR ${cp.n} // ${cp.t} · ${cp.loc}` : 'OPEN ROAD // DOWNTOWN';
  const showReopen = !!s.section && s.dismissed === s.section;
  const shardsText = `◆ DATA SHARDS ${s.shards}/${SH.length}${s.shards === SH.length ? ' · SECRET UNLOCKED' : ''}`;
  const autoOn = s.auto && !s.cruise;
  const cols = {
    sfx: s.sfx ? '#FF2D95' : OFF,
    eng: s.eng ? '#00E5FF' : OFF,
    rain: s.rain ? '#7fb8ff' : OFF,
    cruise: s.cruise ? '#ffc53d' : OFF,
    auto: autoOn ? '#27e08a' : OFF,
  };
  const rail = CPS.map((c) => ({ ...c, col: s.section === c.id ? c.c : OFF }));
  const rootCls = ['city', chakra.variable, mono.variable, mobile && 'city--m', s.hold && 'city--hold'].filter(Boolean).join(' ');

  return (
    <main id="main" ref={rootRef} className={rootCls}>
      <script dangerouslySetInnerHTML={{ __html: EARLY_SKIP }} />
      <h1 className="city-sr">Tran Ngoc Hai (Topy) - Senior Fullstack Developer</h1>
      <div ref={hostRef} className="city-host" aria-hidden="true" />

      <div data-c="fx-speed" className="city-fx city-fx-speed" aria-hidden="true" />
      <div data-c="fx-fire" className="city-fx city-fx-fire" aria-hidden="true" />
      <div data-c="fx-hit" className="city-fx city-fx-hit" aria-hidden="true" />
      <div className="city-fx city-vignette" aria-hidden="true" />
      <div data-c="fx-flash" className="city-fx city-fx-flash" aria-hidden="true">
        <span data-c="fx-msg" />
      </div>
      <div data-c="shard-toast" className="city-toast" role="status">
        <span className="city-toast-head">SHARD</span>
        <span className="city-toast-body" />
      </div>

      {ph === 'boot' && <div className="city-boot" />}

      {/* Server-rendered with the boot screen so it paints first (it is the LCP element). */}
      {(ph === 'boot' || ph === 'loading') && (
        <div className="city-load">
          <div className="city-load-top">
            <span className="city-brand">
              <span className="city-t">T//</span>
              <span className="city-muted">
                TOPY.OS<span className="city-load-place"> - NEON CITY</span>
              </span>
            </span>
            <div className="city-load-ways">
              <a href={OS} className="city-load-classic">
                CLASSIC SITE
              </a>
              <button type="button" className="city-skip" onClick={skip}>
                SKIP ▸▸
              </button>
            </div>
          </div>
          <div className="city-load-foot">
            <div className="city-load-left">
              {/* Screen readers have it from the h1. */}
              <div aria-hidden="true">
                <div className="city-load-name">TRAN NGOC HAI</div>
                <div className="city-load-role">
                  SENIOR FULLSTACK DEVELOPER <span className="city-muted">{'// aka'}</span> <span className="city-pink">TOPY</span>
                </div>
              </div>
              <div className="city-load-log" aria-live="polite">
                {INTRO_LOG.slice(0, s.logN).map(([, line, st]) => (
                  <div key={line}>
                    <span className="city-green">&gt;</span> {line} <span className="city-faint">....</span>{' '}
                    <span className={st === 'OK' ? 'city-green' : 'city-cyan'}>{st}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="city-load-right">
              <div className="city-load-pctrow">
                <span data-c="ld-pct" className="city-load-pct">
                  00
                </span>
                <span className="city-load-pctsign">%</span>
              </div>
              <div className="city-load-track">
                <div data-c="ld-bar" className="city-load-bar" />
              </div>
              <div data-c="ld-status" className="city-load-status">
                INITIALIZING RENDER CORE
              </div>
            </div>
          </div>
        </div>
      )}

      {ph === 'ready' && (
        <div className="city-ready">
          <div className="city-ready-card">
            <div className="city-ready-who">
              TRAN NGOC HAI <span className="city-cyan">SENIOR FULLSTACK DEVELOPER</span>
            </div>
            <h2 className="city-ready-title">
              RIDE THROUGH
              <br />
              {yearsInWords(years).toUpperCase()} YEARS OF SHIPPING
            </h2>
            <p className="city-ready-lead">
              Every neon gate opens a file: about, work, ledger, stack, contact. Eight data shards hide in the city.
            </p>
            <div className="city-ready-actions">
              {!mobile ? (
                <>
                  <button type="button" className="city-ignite" onClick={act((h) => h.ignite(false))}>
                    IGNITE &amp; RIDE ▸ <span className="city-o6">[ENTER]</span>
                  </button>
                  <button type="button" className="city-race-btn" onClick={act((h) => h.startRace())}>
                    RACE THE DRAGON <span className="city-o6">[G]</span>
                  </button>
                  <button type="button" className="city-tour" onClick={act((h) => h.ignite(true))}>
                    AUTOPILOT TOUR
                  </button>
                </>
              ) : (
                <button type="button" className="city-tour-m" onClick={act((h) => h.ignite(true))}>
                  START AUTOPILOT TOUR ▸
                </button>
              )}
              {mobile && (
                <button type="button" className="city-race-btn" onClick={act((h) => h.startRace())}>
                  RACE THE DRAGON
                </button>
              )}
              <a href={OS} className="city-classic">
                CLASSIC SITE
              </a>
            </div>
            {!mobile && (
              <div className="city-ready-keys">
                {READY_KEYS.map(([k, l]) => (
                  <span key={k}>
                    <span className="city-white">{k}</span> {l}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {ph === 'ride' && (
        <div className="city-ride">
          <div className="city-top">
            <div className="city-top-left">
              {!mobile && (
                <>
                  <span className="city-brand city-brand--ride">
                    <span className="city-t">T//</span>
                    <span className="city-muted">TOPY.OS</span>
                  </span>
                  <span className="city-sep">|</span>
                  <span className="city-sector">{s.race ? 'RACE THE DRAGON // FIRST TO CHỢ BẾN THÀNH' : sectorLabel}</span>
                </>
              )}
              {showReopen && (
                <button type="button" className="city-reopen" onClick={act((h) => h.reopen())}>
                  OPEN FILE
                </button>
              )}
            </div>
            {s.race && !s.res && (
              <div className="city-toggles">
                <button type="button" className="city-tg city-tg--sfx" style={{ color: cols.sfx }} aria-pressed={s.sfx} onClick={act((h) => h.toggleSfx())}>
                  ♪ {s.sfx ? 'SOUND ON' : 'SOUND OFF'} {!mobile && <span className="city-key">[M]</span>}
                </button>
                <button type="button" className="city-tg city-tg--quit" onClick={act((h) => h.quitRace())}>
                  QUIT RACE {!mobile && <span className="city-key">[ESC]</span>}
                </button>
              </div>
            )}
            {!mobile && !s.race && (
              <div className="city-toggles city-toggles--all">
                <button type="button" className="city-tg city-tg--sfx" style={{ color: cols.sfx }} aria-pressed={s.sfx} onClick={act((h) => h.toggleSfx())}>
                  ♪ {s.sfx ? 'LOFI ON' : 'LOFI OFF'} <span className="city-key">[M]</span>
                </button>
                <button type="button" className="city-tg city-tg--eng" style={{ color: cols.eng }} aria-pressed={s.eng} title="Engine / rotor sound" onClick={act((h) => h.toggleEng())}>
                  ⚙ {s.eng ? 'ENGINE ON' : 'ENGINE OFF'} <span className="city-key">[N]</span>
                </button>
                <button type="button" className="city-tg city-tg--rain" style={{ color: cols.rain }} aria-pressed={s.rain} title="Toggle rain [R]" onClick={act((h) => h.toggleRain())}>
                  {s.rain ? 'RAIN ON' : 'RAIN OFF'} <span className="city-key">[R]</span>
                </button>
                <button type="button" className="city-tg city-tg--cruise" style={{ color: cols.cruise }} aria-pressed={s.cruise} title="Autopilot that never stops - loops the city forever [L]" onClick={act((h) => h.toggleCruise())}>
                  {s.cruise ? 'CRUISE ∞ ON' : 'CRUISE ∞'} <span className="city-key">[L]</span>
                </button>
                <button type="button" className="city-tg city-tg--auto" style={{ color: cols.auto }} aria-pressed={autoOn} onClick={act((h) => h.toggleAuto())}>
                  {autoOn ? 'AUTOPILOT ON' : 'AUTOPILOT'} <span className="city-key">[C]</span>
                </button>
                <button type="button" className="city-tg city-tg--mode" onClick={act((h) => h.toggleMode())}>
                  MODE: {s.mode === 'fly' ? 'FLY' : 'BIKE'} <span className="city-key">[V]</span>
                </button>
                <a href={OS} className="city-classic-hud">
                  CLASSIC
                </a>
              </div>
            )}
            {mobile && !s.race && (
              <div className="city-mhud">
                <div className="city-mtoggles">
                  <button type="button" style={{ color: cols.sfx }} aria-pressed={s.sfx} onClick={act((h) => h.toggleSfx())}>
                    ♪ LOFI
                  </button>
                  <button type="button" style={{ color: cols.eng }} aria-pressed={s.eng} onClick={act((h) => h.toggleEng())}>
                    ⚙ ENGINE
                  </button>
                  <button type="button" style={{ color: cols.rain }} aria-pressed={s.rain} onClick={act((h) => h.toggleRain())}>
                    RAIN
                  </button>
                  <button type="button" style={{ color: cols.cruise }} aria-pressed={s.cruise} onClick={act((h) => h.toggleCruise())}>
                    CRUISE ∞
                  </button>
                  <button type="button" className="city-mtoggles-mode" onClick={act((h) => h.toggleMode())}>
                    {s.mode === 'fly' ? '▼ BIKE' : '✈ FLY'}
                  </button>
                </div>
                <div className="city-mrail">
                  {rail.map((r) => (
                    <button type="button" key={r.id} style={{ borderTopColor: r.col, color: r.col }} aria-label={`Warp to sector ${r.n} ${r.t}`} onClick={act((h) => h.warp(r.id))}>
                      <span className="city-mrail-n">{r.n}</span>
                      <span>{r.t}</span>
                    </button>
                  ))}
                </div>
                {/* An open file takes the place of this row. */}
                {!sec && (
                  <div className="city-mshards">
                    <span>{shardsText}</span>
                    <button type="button" className="city-mrace" onClick={act((h) => h.startRace())}>
                      RACE THE DRAGON ▸
                    </button>
                    <a href={OS} className="city-m2d">
                      CLASSIC
                    </a>
                  </div>
                )}
              </div>
            )}
            {s.hints && !sec && !mobile && (
              <div className="city-hints">
                <span>
                  <span className="city-white">W/↑</span> THROTTLE
                </span>
                <span>
                  <span className="city-white">S/↓</span> BRAKE
                </span>
                <span>
                  <span className="city-white">A D</span> STEER
                </span>
                <span>
                  <span className="city-white">SHIFT</span> BOOST
                </span>
                <span>
                  <span className="city-white">SCROLL</span> CRUISE
                </span>
                <span>
                  <span className="city-white">V</span> FLY · <span className="city-white">Q/E</span> ALT
                </span>
                <span>
                  <span className="city-white">C</span> AUTOPILOT
                </span>
                <span>
                  <span className="city-white">G</span> RACE
                </span>
                <span>
                  <span className="city-white">M</span> LOFI · <span className="city-white">N</span> ENGINE
                </span>
              </div>
            )}
          </div>

          {!mobile && !s.res && (
            <nav className="city-rail-wrap" aria-label="Sectors">
              <div className="city-rail">
                {s.race && <div data-c="rail-dragon" className="city-rail-dot city-rail-dot--dragon" />}
                <div data-c="rail-dot" className="city-rail-dot" />
                {rail.map((r) => (
                  <button type="button" key={r.id} title="Warp to sector" className="city-rail-item" disabled={!!s.race} style={{ color: r.col }} onClick={act((h) => h.warp(r.id))}>
                    <span>{r.t}</span>
                    <span className="city-rail-n">{r.n}</span>
                    <span className="city-rail-bar" style={{ background: r.col }} />
                  </button>
                ))}
              </div>
            </nav>
          )}

          {s.race && !s.res && (
            <div className="city-race">
              <div className="city-race-top">
                <div data-c="race-clock" className="city-race-clock">
                  0:00.00
                </div>
                <div data-c="race-gap" className="city-race-gap" />
                <div data-c="race-split" className="city-race-split" />
              </div>
              <div data-c="race-count" className="city-race-count" />
              <div data-c="race-pop" className="city-race-pop" />
              {s.race === 'count' && (
                <p className="city-race-how">
                  {mobile ? 'STEER ◀ ▶' : 'A D STEER · SHIFT BOOST'} · GREEN&nbsp;GATES REFILL YOUR BOOST
                </p>
              )}
              {mobile && (
                <div className="city-touch">
                  <button type="button" aria-label="Steer left" {...hold('a')}>
                    ◀
                  </button>
                  <button type="button" aria-label="Steer right" {...hold('d')}>
                    ▶
                  </button>
                  <button type="button" className="city-touch-boost" {...hold('boost')}>
                    BOOST
                  </button>
                </div>
              )}
              <div className="city-energy">
                <span>BOOST</span>
                <div className="city-energy-track">
                  <div data-c="race-energy" className="city-energy-bar" />
                </div>
                {!mobile && <span className="city-muted">SHIFT</span>}
              </div>
            </div>
          )}

          {s.res && (
            <section className="city-result" aria-label="Race result">
              <div className="city-ready-card">
                <div className={`city-result-tag ${s.res.won ? 'city-gold' : 'city-pink'}`}>{s.res.won ? 'YOU WIN // THE PEARL IS YOURS' : 'THE DRAGON WINS // IT KEEPS THE PEARL'}</div>
                <div className="city-result-time">{s.res.time}</div>
                <p className="city-ready-lead">
                  {s.res.won
                    ? `You beat the dragon to the market by ${s.res.gap} seconds.`
                    : `The dragon beat you by ${s.res.gap} seconds. Green gates, close passes and dodged fire all refill your boost.`}
                </p>
                <dl className="city-result-stats">
                  <div>
                    <dt>{s.res.record ? 'NEW BEST' : 'BEST'}</dt>
                    <dd className={s.res.record ? 'city-green' : undefined}>
                      {s.res.best}
                      {s.res.delta && <small>{s.res.delta}</small>}
                    </dd>
                  </div>
                  <div>
                    <dt>NEAR MISSES</dt>
                    <dd>{s.res.near}</dd>
                  </div>
                  <div>
                    <dt>HITS</dt>
                    <dd>{s.res.hits}</dd>
                  </div>
                </dl>
                <div className="city-ready-actions">
                  <button type="button" className="city-race-btn" onClick={act((h) => h.startRace())}>
                    RACE AGAIN ▸ {!mobile && <span className="city-o6">[G]</span>}
                  </button>
                  <button type="button" className="city-tour" onClick={act((h) => h.quitRace())}>
                    FREE RIDE {!mobile && <span className="city-o6">[ESC]</span>}
                  </button>
                </div>
              </div>
            </section>
          )}

          {!mobile && !s.res && (
            <div className="city-speedo">
              <div className="city-speedo-label">VELOCITY</div>
              <div className="city-speedo-row">
                <span data-c="hud-spd" className="city-speedo-num">
                  000
                </span>
                <span className="city-speedo-unit">KM/H</span>
              </div>
              <div className="city-speedo-track">
                <div data-c="hud-bar" className="city-speedo-bar" />
              </div>
              <div data-c="hud-alt" className="city-speedo-alt">
                ALT 001 M · Z 0150
              </div>
              {!s.race && (
                <>
                  <div className="city-speedo-shards">{shardsText}</div>
                  <button type="button" className="city-tg city-tg--race" onClick={act((h) => h.startRace())}>
                    RACE THE DRAGON <span className="city-key">[G]</span>
                  </button>
                </>
              )}
            </div>
          )}

          {s.mode === 'fly' && (
            <div className="city-reticle" aria-hidden="true">
              <div className="city-reticle-dot" />
              <div className="city-reticle-l" />
              <div className="city-reticle-r" />
            </div>
          )}

          {s.auto && s.hold && (
            <div className="city-hold">
              <button type="button" onClick={act((h) => h.resume())}>
                CONTINUE RIDE ▸
              </button>
            </div>
          )}
        </div>
      )}

      <section ref={panelRef} data-panel className="city-panel" hidden={!(ph === 'ride' && sec)} aria-label={cp ? `${cp.t} file` : 'Sector file'}>
        <div className="city-panel-head">
          <span className="city-pink">FILE://{cp ? cp.id.toUpperCase() + '.dossier' : ''}</span>
          <button type="button" className="city-close" onClick={act((h) => h.close())}>
            CLOSE ✕
          </button>
        </div>
        <div className="city-panel-body">
          <div className="city-sec city-sec--14" hidden={sec !== 'about'}>
            <h2 className="city-sec-label">[ 01 // ABOUT ]</h2>
            <div className="city-about-id">
              <div className="city-about-portrait">
                <picture>
                  <source srcSet="/images/portrait/portrait-2026-720.webp" type="image/webp" />
                  <img src="/images/portrait/portrait-2026-720.jpg" alt="Portrait of Tran Ngoc Hai (Topy)" width={720} height={1290} loading="lazy" decoding="async" />
                </picture>
              </div>
              <div className="city-about-name">
                <h3>TRAN NGOC HAI</h3>
                <div className="city-about-role">
                  SENIOR FULLSTACK DEV <span className="city-faint">{'// aka'}</span> <span className="city-pink">TOPY</span>
                </div>
                <div className="city-about-loc">◇ HO CHI MINH CITY · GMT+7</div>
              </div>
            </div>
            <p className="city-copy">
              I build production web and mobile apps across <span className="city-cyan">FinTech</span>, <span className="city-cyan">HealthTech</span>,{' '}
              <span className="city-cyan">SaaS</span>, <span className="city-cyan">eCommerce</span> and <span className="city-cyan">sports-tech</span>. React / Next.js and Flutter up
              front, Node / NestJS and Rails on the back, with deep Stripe payment work.
            </p>
            <p className="city-copy">
              I own delivery end to end on teams of <span className="city-pink">5-25</span>, ship on aggressive timelines, and work directly with C-suite.
            </p>
            <div className="city-stats">
              {[{ n: years, plus: 'pink' as const, label: 'YEARS SHIPPING' }, ...STATS].map((st) => (
                <div key={st.label}>
                  <div className="city-stat-n">
                    {st.n}
                    {st.plus && <span className={`city-${st.plus}`}>+</span>}
                  </div>
                  <div className="city-stat-l">{st.label.split(' ')[0]}</div>
                </div>
              ))}
            </div>
            <div className="city-avail">
              <span className="city-dot" />
              AVAILABLE FOR CONTRACT &amp; FULL-TIME
            </div>
          </div>

          <div className="city-sec city-sec--16" hidden={sec !== 'work'}>
            <h2 className="city-sec-label">[ 02 // SELECTED WORK ]</h2>
            {WORK.map((w, i) => (
              <article key={w.slug} className="city-work">
                <img src={`/images/work/${w.slug}-desktop.webp`} alt={`${w.title} screenshot`} width={700} height={525} loading="lazy" decoding="async" />
                <div className="city-work-body">
                  <div className="city-work-meta">
                    <span className={`city-${w.accent}`}>
                      {String(i + 1).padStart(2, '0')} · {w.field}
                    </span>
                    <span className="city-green">● {w.status}</span>
                  </div>
                  <h3>{w.title}</h3>
                  <div className="city-work-role">
                    {w.role} · {w.org}
                    <br />
                    {w.where}
                  </div>
                  <ul className="city-work-bullets">
                    {w.bullets.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                  <div className="city-work-tags">{w.tags.map(whole).join('\u00a0· ')}</div>
                </div>
              </article>
            ))}
          </div>

          <div className="city-sec city-sec--14" hidden={sec !== 'ledger'}>
            <h2 className="city-sec-label">[ 03 // LEDGER ]</h2>
            <div className="city-ledger">
              {JOBS.map((j) => (
                <div key={j.org} className="city-ledger-item">
                  <span className={`city-ledger-dot${j.accent === 'pink' ? '' : ' city-ledger-dot--c'}`} />
                  <div className="city-ledger-when">{j.period}</div>
                  <div className="city-ledger-role">{j.role}</div>
                  <div className="city-ledger-org">
                    {j.org} · {j.place}
                  </div>
                  <p className="city-ledger-did">{j.did}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="city-sec city-sec--16" hidden={sec !== 'stack'}>
            <h2 className="city-sec-label">[ 04 // STACK ]</h2>
            {STACK.map((g) => (
              <div key={g.label}>
                <div className={`city-stack-h city-${g.accent}`}>▌{g.label}</div>
                <div className="city-chips">
                  {g.items.map((it) => (
                    <span key={it}>{it}</span>
                  ))}
                </div>
              </div>
            ))}
            <div>
              <div className="city-stack-h city-pink">▌AI WORKFLOW</div>
              <p className="city-copy city-stack-how">
                I code with AI agents every day, and I treat every output as a pull request from a junior. Each change passes these checks before it ships:
              </p>
              <div className="city-chips">
                {GATES.map((g, i) => (
                  <span key={g.name}>
                    {i + 1} {g.name}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="city-sec city-sec--14" hidden={sec !== 'contact'}>
            <h2 className="city-sec-label">[ 05 // CONTACT ]</h2>
            <div className="city-badges">
              <span className="city-badge-on">
                <span className="city-dot" />
                AVAILABLE NOW
              </span>
              <span className="city-badge">REPLIES ~24H</span>
            </div>
            <h3 className="city-contact-title">
              END OF THE ROAD.
              <br />
              LET&apos;S BUILD.
            </h3>
            <p className="city-copy">Shipping something in FinTech, HealthTech or SaaS and need someone who owns delivery? Drop a line - I read every message.</p>
            <button type="button" className="city-copy-email" onClick={copyEmail}>
              <div className="city-copy-email-l">EMAIL - CLICK TO COPY</div>
              <div className="city-copy-email-v">{copied ? 'COPIED ✓' : EMAIL}</div>
            </button>
            <div className="city-links">
              <a href={LINKEDIN} target="_blank" rel="noopener noreferrer">
                LINKEDIN ↗
              </a>
              <a href={GITHUB} target="_blank" rel="noopener noreferrer">
                GITHUB ↗
              </a>
              <a href={RESUME} target="_blank" rel="noopener" className="city-links-resume">
                RESUME ↓
              </a>
            </div>
            <a href={`mailto:${EMAIL}?subject=Project%20inquiry%20via%20topy.os`} className="city-transmit">
              TRANSMIT MESSAGE ↗
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
