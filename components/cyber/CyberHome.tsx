'use client';
/* eslint-disable @next/next/no-img-element -- hand-rolled cyber layout relies on plain <img> + CSS object-fit; next/image's wrapper/sizing fights the dossier grid */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Chakra_Petch, JetBrains_Mono } from 'next/font/google';
import { BootLoader, type BootHandle } from './BootLoader';
import { CyberTerminal } from './CyberTerminal';
import { BreachSection, type BreachHandle } from './BreachSection';
import { scramble } from './scramble';
import { AI_TOOLS, EMAIL, FACTS, GATES, GITHUB, JOBS, LINKEDIN, RESUME, STACK, WORK } from './resume';
import { CAREER_START_YEAR } from '@/lib/experience';
import { useYearsOfExperience } from '@/hooks/useYearsOfExperience';
import './os.css';

// Scoped to the cyber routes only (preload:false keeps the elegant pages untouched).
const chakra = Chakra_Petch({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-cyber', display: 'swap', preload: true });
// Fallback is a metric-matched monospace (os.css), not next/font's scaled Arial: identical advance
// widths mean nav, chips and buttons do not reflow when the webfont swaps in (layout shift).
const cyberMono = JetBrains_Mono({ subsets: ['latin'], weight: ['400', '500', '700'], variable: '--font-cyber-mono', display: 'swap', preload: false, adjustFontFallback: false, fallback: ['TOPY Mono Fallback', 'monospace'] });

// Years shipping is prepended in render (it follows the current year).
const STATS = [
  { n: 7, suffix: '', label: 'COMPANIES' },
  { n: 10, suffix: 'p', label: 'PROJECTS SHIPPED' },
  { n: 600, suffix: 'c', label: 'TESTS WRITTEN' },
];

const RAIL = ['top', 'about', 'work', 'ledger', 'stack', 'workflow', 'terminal', 'breach', 'contact']
  .map((id, i) => ({ id, num: String(i).padStart(2, '0') }));

/** The sections people look for first: in the header on wide screens, at the foot of the first screen on narrow ones. */
const NAV_LINKS = [['work', 'Work'], ['about', 'About'], ['ledger', 'Experience'], ['stack', 'Stack']]
  .map(([id, label]) => <a key={id} href={`#${id}`} className="os-nav-link">{label}</a>);

export function CyberHome() {
  const years = useYearsOfExperience();
  const rootRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const clockRef = useRef<HTMLSpanElement>(null);
  const msgRef = useRef<HTMLTextAreaElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const bootRef = useRef<BootHandle>(null);
  const [booted, setBooted] = useState(false);
  const [copied, setCopied] = useState(false);
  const [openPanels, setOpenPanels] = useState<Record<string, boolean>>({});
  const [sfxOn, setSfxOn] = useState(false);
  const [override, setOverride] = useState(false);
  const [formStatus, setFormStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const breachRef = useRef<BreachHandle>(null);

  const sfxOnRef = useRef(false);
  const ctxRef = useRef<AudioContext | null>(null);
  const overrideTimer = useRef<number>();

  // ---- sound FX (Web Audio) ----
  const sfx = useCallback((t: string) => {
    if (!sfxOnRef.current) return;
    let ctx = ctxRef.current;
    if (!ctx) {
      try { ctx = ctxRef.current = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)(); } catch { return; }
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const tone = (freq: number, dur: number, type: OscillatorType, gain: number, slideTo?: number) => {
      try {
        const o = ctx!.createOscillator(), g = ctx!.createGain();
        o.type = type;
        o.frequency.setValueAtTime(freq, ctx!.currentTime);
        if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx!.currentTime + dur);
        g.gain.setValueAtTime(0.0001, ctx!.currentTime);
        g.gain.exponentialRampToValueAtTime(gain, ctx!.currentTime + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx!.currentTime + dur);
        o.connect(g).connect(ctx!.destination);
        o.start(); o.stop(ctx!.currentTime + dur + 0.03);
      } catch {}
    };
    switch (t) {
      case 'hover': tone(880, 0.04, 'square', 0.016); break;
      case 'click': tone(420, 0.07, 'square', 0.04, 640); break;
      case 'key': tone(1300, 0.016, 'square', 0.01); break;
      case 'open': tone(300, 0.16, 'sawtooth', 0.04, 760); break;
      case 'success': tone(523, 0.09, 'square', 0.05); window.setTimeout(() => tone(784, 0.16, 'square', 0.05), 90); break;
      case 'error': tone(160, 0.25, 'sawtooth', 0.06, 90); break;
      case 'override': tone(120, 0.5, 'sawtooth', 0.07, 1400); window.setTimeout(() => tone(1400, 0.4, 'square', 0.05, 120), 200); break;
      default: tone(600, 0.05, 'square', 0.03);
    }
  }, []);

  const toggleSound = () => {
    const next = !sfxOnRef.current;
    sfxOnRef.current = next;
    setSfxOn(next);
    try { localStorage.setItem('topy_sfx', next ? '1' : '0'); } catch {}
    if (next) sfx('success');
  };

  // restore sound pref + global hover blips
  useEffect(() => {
    try { const v = localStorage.getItem('topy_sfx') === '1'; sfxOnRef.current = v; setSfxOn(v); } catch {}
    let last = 0;
    const over = (e: Event) => {
      const el = (e.target as HTMLElement)?.closest?.('a,button');
      if (!el) return;
      const n = Date.now();
      if (n - last < 70) return;
      last = n;
      sfx('hover');
    };
    document.addEventListener('pointerover', over, { passive: true });
    return () => document.removeEventListener('pointerover', over);
  }, [sfx]);

  // ---- konami → system override ----
  const doOverride = useCallback(() => {
    sfx('override');
    document.body.style.animation = 'os-override 1.2s steps(2) 1';
    window.setTimeout(() => { document.body.style.animation = ''; }, 1300);
    setOverride(true);
    clearTimeout(overrideTimer.current);
    overrideTimer.current = window.setTimeout(() => setOverride(false), 2800);
  }, [sfx]);

  useEffect(() => {
    const seq = ['arrowup', 'arrowup', 'arrowdown', 'arrowdown', 'arrowleft', 'arrowright', 'arrowleft', 'arrowright', 'b', 'a'];
    let pos = 0;
    const onKey = (e: KeyboardEvent) => {
      const tgt = e.target as HTMLElement;
      if (tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA')) { pos = 0; return; }
      const k = (e.key || '').toLowerCase();
      if (k === seq[pos]) { pos++; if (pos === seq.length) { pos = 0; doOverride(); } }
      else { pos = k === seq[0] ? 1 : 0; }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [doOverride]);

  // ---- live HCMC clock ----
  useEffect(() => {
    const el = clockRef.current;
    if (!el) return;
    const tick = () => {
      try {
        el.textContent = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
      } catch {
        el.textContent = new Date().toLocaleTimeString();
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  // ---- cursor glow ----
  useEffect(() => {
    const glow = cursorRef.current;
    if (!glow) return;
    let coarse = false;
    try { coarse = window.matchMedia('(pointer: coarse)').matches; } catch {}
    if (coarse) { glow.style.display = 'none'; return; }
    const move = (e: MouseEvent) => { glow.style.transform = `translate(${e.clientX}px,${e.clientY}px) translate(-50%,-50%)`; };
    window.addEventListener('mousemove', move, { passive: true });
    return () => window.removeEventListener('mousemove', move);
  }, []);

  // ---- side rail scroll-spy ----
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const links = Array.from(root.querySelectorAll<HTMLAnchorElement>('.os-rail-link'));
    if (!links.length) return;
    const ids = links.map((a) => a.getAttribute('data-rail') || '');
    const setActive = (id: string) => links.forEach((a) => a.classList.toggle('on', a.getAttribute('data-rail') === id));
    const spy = () => {
      const mid = (window.innerHeight || 800) * 0.4;
      let current = ids[0];
      for (const id of ids) { const sec = document.getElementById(id); if (sec && sec.getBoundingClientRect().top <= mid) current = id; }
      setActive(current);
    };
    spy();
    let ticking = false;
    const onScroll = () => { if (ticking) return; ticking = true; requestAnimationFrame(() => { ticking = false; spy(); }); };
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll, true);
    return () => { window.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', onScroll, true); };
  }, []);

  // ---- stats count-up ----
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !booted) return;
    const stats = Array.from(root.querySelectorAll<HTMLElement>('[data-countup]'));
    if (!stats.length) return;
    let reduce = false;
    try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch {}
    const ease = (t: number) => 1 - Math.pow(1 - t, 3);
    const numOf = (el: HTMLElement) => el.querySelector<HTMLElement>('[data-countup-num]') || el;
    const animate = (el: HTMLElement) => {
      if ((el as { __done?: boolean }).__done) return;
      (el as { __done?: boolean }).__done = true;
      const target = parseFloat(el.getAttribute('data-countup') || '0') || 0;
      const numEl = numOf(el);
      if (reduce) { numEl.textContent = String(target); return; }
      const dur = 1400, start = performance.now();
      const step = () => {
        const p = Math.min(1, (performance.now() - start) / dur);
        numEl.textContent = String(Math.round(ease(p) * target));
        if (p < 1) requestAnimationFrame(step); else numEl.textContent = String(target);
      };
      requestAnimationFrame(step);
    };
    const vh = () => window.innerHeight || 800;
    const inView = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return r.top < vh() * 0.9 && r.bottom > 0; };
    const check = () => stats.forEach((el) => { if (!(el as { __done?: boolean }).__done && inView(el)) animate(el); });
    check();
    let ticking = false;
    const onScroll = () => { if (ticking) return; ticking = true; requestAnimationFrame(() => { ticking = false; check(); }); };
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll, true);
    return () => { window.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', onScroll, true); };
  }, [booted]);

  // ---- scroll reveals + scramble (from the end of the boot: behind it they would play unseen) ----
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !booted) return;
    const items = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal]'));
    const scrambles = Array.from(root.querySelectorAll<HTMLElement>('[data-scramble]'));
    scrambles.forEach((el) => { if (!el.getAttribute('data-text')) el.setAttribute('data-text', el.textContent || ''); });

    let reduce = false;
    try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch {}

    const all = items.slice();
    scrambles.forEach((el) => { if (!all.includes(el)) all.push(el); });
    const cancels: Array<() => void> = [];

    const revealNow = (el: HTMLElement) => {
      if ((el as { __revealed?: boolean }).__revealed) return;
      (el as { __revealed?: boolean }).__revealed = true;
      el.style.opacity = '1';
      el.style.transform = 'none';
      if (el.hasAttribute('data-scramble')) {
        if (reduce) el.textContent = el.getAttribute('data-text') || '';
        else cancels.push(scramble(el));
      }
    };

    if (reduce) { all.forEach(revealNow); return; }

    const vh = () => window.innerHeight || document.documentElement.clientHeight || 800;
    const inView = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return r.top < vh() * 0.92 && r.bottom > 0; };

    items.forEach((el) => { el.style.transition = 'opacity .8s cubic-bezier(.2,.7,.2,1), transform .8s cubic-bezier(.2,.7,.2,1)'; });
    all.forEach((el) => {
      if ((el as { __revealed?: boolean }).__revealed) return;
      if (inView(el)) { revealNow(el); return; }
      if (el.hasAttribute('data-reveal')) { el.style.opacity = '0'; el.style.transform = 'translateY(22px)'; }
    });

    let io: IntersectionObserver | null = null;
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver((entries) => {
        entries.forEach((e) => { if (e.isIntersecting) { revealNow(e.target as HTMLElement); io!.unobserve(e.target); } });
      }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
      all.forEach((el) => { if (!(el as { __revealed?: boolean }).__revealed) io!.observe(el); });
    }

    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => { ticking = false; all.forEach((el) => { if (!(el as { __revealed?: boolean }).__revealed && inView(el)) revealNow(el); }); });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    return () => {
      io?.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      cancels.forEach((c) => c());
    };
  }, [booted]);

  const copyEmail = () => {
    try {
      navigator.clipboard.writeText(EMAIL).then(() => {
        setCopied(true);
        sfx('success');
        window.setTimeout(() => setCopied(false), 1500);
      }).catch(() => { window.location.href = `mailto:${EMAIL}`; });
    } catch {
      window.location.href = `mailto:${EMAIL}`;
    }
  };

  const transmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const from = (emailRef.current?.value || '').trim();
    const msg = (msgRef.current?.value || '').trim();
    const flag = (el: HTMLInputElement | HTMLTextAreaElement | null | undefined) => { if (el) { el.style.borderColor = '#ff2d95'; el.setAttribute('aria-invalid', 'true'); el.focus(); } };
    if (!from || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(from)) { flag(emailRef.current); sfx('error'); return; }
    if (!msg) { flag(msgRef.current); sfx('error'); return; }

    const key = process.env.NEXT_PUBLIC_WEB3FORMS_KEY;
    // No key configured → fall back to the user's mail client (best we can do with no backend).
    if (!key) {
      sfx('click');
      const body = encodeURIComponent(`${msg}\n\n— ${from}`);
      window.location.href = `mailto:${EMAIL}?subject=${encodeURIComponent('Project inquiry via topy.os')}&body=${body}`;
      return;
    }

    setFormStatus('sending');
    sfx('click');
    try {
      const res = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          access_key: key,
          subject: 'New transmission via topy.os',
          from_name: 'TOPY.OS contact form',
          email: from,
          replyto: from,
          message: msg,
        }),
      });
      if (!(await res.json().catch(() => ({})))?.success) throw new Error('send failed');
      setFormStatus('sent');
      sfx('success');
      if (emailRef.current) emailRef.current.value = '';
      if (msgRef.current) msgRef.current.value = '';
    } catch {
      setFormStatus('error');
      sfx('error');
    }
  };

  const clearFieldError = (e: React.FormEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    e.currentTarget.style.borderColor = '';
    e.currentTarget.removeAttribute('aria-invalid');
    if (formStatus === 'error') setFormStatus('idle');
  };

  const reboot = () => { sfx('click'); bootRef.current?.replay(); };
  // terminal `breach` scrolls to the section (openId), then we initiate once it's in view
  const triggerBreach = useCallback(() => { window.setTimeout(() => breachRef.current?.start(), 750); }, []);
  const togglePanel = (slug: string) => { sfx(openPanels[slug] ? 'click' : 'open'); setOpenPanels((p) => ({ ...p, [slug]: !p[slug] })); };

  return (
    <div className={`os ${chakra.variable} ${cyberMono.variable}`} ref={rootRef}>
      <BootLoader ref={bootRef} onDone={() => setBooted(true)} />

      {/* fixed FX layers */}
      <div className="os-cursor" ref={cursorRef} aria-hidden="true" />
      <div className="os-grain" aria-hidden="true" />
      <div className="os-scanlines" aria-hidden="true" />
      <div className="os-sweep" aria-hidden="true" />
      <div className="os-vignette" aria-hidden="true" />

      {/* side progress rail */}
      <div className="os-rail" aria-hidden="true">
        {RAIL.map((r) => (
          <a key={r.id} className="os-rail-link" tabIndex={-1} data-rail={r.id} href={`#${r.id}`} title={`${r.num} // ${r.id.toUpperCase()}`} onClick={() => sfx('click')}>
            <span className="os-rail-num">{r.num}</span>
            <span className="os-rail-tick" />
          </a>
        ))}
      </div>

      <nav className="os-nav">
        <a href="#top" className="os-nav-brand"><span className="t">T//</span><span className="nm">TOPY.OS</span></a>
        <div className="os-nav-right">
          <span className="os-nav-links">{NAV_LINKS}</span>
          <button type="button" className={`os-sound${sfxOn ? ' on' : ''}`} title="Toggle sound FX" aria-pressed={sfxOn} onClick={toggleSound}>
            <span className="ic">{sfxOn ? '♫' : '♪'}</span> <span className="lbl">{sfxOn ? 'SFX On' : 'SFX Off'}</span>
          </button>
          <a href={RESUME} target="_blank" rel="noopener noreferrer" className="os-nav-resume">Résumé ↗</a>
          <a href="#contact" className="os-cta">Get in Touch</a>
        </div>
      </nav>

      <main id="main">
        {/* ---------- hero ---------- */}
        <section className="os-hero" id="top">
          <div className="os-hero-floor"><div className="os-hero-grid" /></div>
          <div className="os-hero-glow-pink" aria-hidden="true" />
          <div className="os-hero-glow-cyan" aria-hidden="true" />

          <div className="os-hero-inner">
            <div className="os-hud">
              <span className="os-hud-online"><i />SYSTEM ONLINE</span>
              <span className="os-sep">|</span>
              <span>HO CHI MINH CITY <span className="os-clock" ref={clockRef}>--:--:--</span> GMT+7</span>
            </div>

            <div className="os-prompt">&gt; whoami --verbose</div>

            <div className="os-hero-stage">
              <h1 className="os-title">
                {/* The pink / cyan glitch copies are drawn from data-text by CSS, so the name is in the DOM once. */}
                <span className="glitch" aria-hidden="true" data-text={'TRAN NGOC\nHAI'} />
                <span className="base">TRAN NGOC<br />HAI</span>
              </h1>

              <div className="os-role">SENIOR_FULLSTACK_DEVELOPER <span className="nick">{'// call me '}<span className="topy">TOPY</span></span></div>

              <p className="os-pitch">{years}+ years building web and mobile products end to end, from SEC-regulated investing portals to a live golf app.</p>

              <div className="os-actions">
                <a href="#work" className="os-btn os-btn-cyan">See the Work ↓</a>
                <a href={RESUME} target="_blank" rel="noopener noreferrer" className="os-btn os-btn-cyan">Résumé ↗</a>
                <a href="#contact" className="os-btn os-btn-pink">Get in Touch</a>
              </div>

              {/* The products themselves, standing along the neon road like billboards (wide screens only). */}
              <div className={`os-screens${booted ? ' on' : ''}`}>
                {WORK.map((w, i) => (
                  <a key={w.slug} href={`#work-${w.slug}`} className="os-screen" aria-label={`${w.title}: see the case`} style={{ '--i': i, '--ac': `var(--${w.accent})` } as React.CSSProperties}>
                    <span className="os-screen-bar">{w.slug.toUpperCase()}.dossier</span>
                    <img src={`/images/work/${w.slug}-desktop.webp`} alt="" width={700} height={525} loading="lazy" decoding="async" />
                  </a>
                ))}
              </div>
            </div>
          </div>

          <div className="os-ticker-wrap">
            <div className="os-ticker">
              {[0, 1].map((dup) => (
                <span key={dup} style={{ display: 'contents' }}>
                  <span>DALMORE</span><span className="p">/</span><span>PINNED GOLF</span><span className="c">/</span><span>NESTWELL</span><span className="p">/</span>
                  <span>ZELIGATE</span><span className="c">/</span><span>TRAILER2YOU</span><span className="p">/</span>
                </span>
              ))}
            </div>
          </div>

          <div className="os-scrollcue">SCROLL TO DECRYPT<br /><span className="c">↓</span></div>
          <nav className="os-jump" aria-label="Sections">{NAV_LINKS}</nav>
        </section>

        {/* ---------- about ---------- */}
        <section className="os-section os-section--pad" id="about">
          <div className="os-wrap">
            <div className="os-eyebrow" data-reveal>[ 01 // ABOUT ]</div>
            <div className="os-about-grid">
              <div className="os-portrait-frame" data-reveal>
                <span className="os-corner tl" /><span className="os-corner tr" /><span className="os-corner bl" /><span className="os-corner br" />
                <picture>
                  <source srcSet="/images/portrait/portrait-2026-720.webp" type="image/webp" />
                  <img className="os-portrait" src="/images/portrait/portrait-2026-720.jpg" alt="Topy Tran" width={720} height={900} loading="lazy" decoding="async" />
                </picture>
                <div className="os-portrait-meta"><span>SUBJECT: T. HAI</span><span className="ok">● VERIFIED</span></div>
              </div>
              <div>
                <h2 className="os-h2" data-reveal data-scramble data-text="ABOUT" style={{ marginBottom: 26, fontSize: 'clamp(38px,6vw,76px)', lineHeight: 0.95 }}>ABOUT</h2>
                <div className="os-mono-pink" data-reveal>&gt; cat profile.md</div>
                <p className="os-p" data-reveal>I build production web and mobile apps across <span className="c">FinTech</span>, <span className="c">HealthTech</span>, <span className="c">SaaS</span>, <span className="c">eCommerce</span> and <span className="c">sports-tech</span>. React / Next.js and Flutter up front, Node / NestJS and Rails on the back, with deep Stripe payment work.</p>
                <p className="os-p" data-reveal style={{ marginBottom: 30 }}>I own delivery end to end on teams of <span className="p">5-25</span>, ship on aggressive timelines, and work directly with <span className="p">C-suite</span>.</p>
                <dl className="os-facts" data-reveal>
                  {FACTS.map((f) => <div key={f.k}><dt>{f.k}</dt><dd>{f.v}</dd></div>)}
                </dl>
              </div>
            </div>
          </div>
        </section>

        {/* ---------- stats ---------- */}
        <section className="os-stats-wrap" id="stats">
          <div className="os-stats">
            {[{ n: years, suffix: 'p', label: 'YEARS SHIPPING' }, ...STATS].map((s) => (
              <div className="os-stat" data-reveal data-countup={s.n} key={s.label}>
                <div className="os-stat-num">
                  <span data-countup-num>{s.n}</span>
                  {s.suffix === 'p' && <span className="p">+</span>}
                  {s.suffix === 'c' && <span className="c">+</span>}
                </div>
                <div className="os-stat-label">{s.label}</div>
              </div>
            ))}
          </div>
        </section>

        {/* ---------- selected work ---------- */}
        <section className="os-section" id="work">
          <div className="os-wrap">
            <div className="os-eyebrow" data-reveal>[ 02 // SELECTED WORK ]</div>
            <h2 className="os-h2" data-reveal data-scramble data-text="SELECTED WORK">SELECTED WORK</h2>
            <div className="os-dossiers">
              {WORK.map((w, i) => {
                const open = !!openPanels[w.slug];
                return (
                  <article className="os-dossier" id={`work-${w.slug}`} data-reveal key={w.slug} style={{ '--ac': `var(--${w.accent})` } as React.CSSProperties}>
                    <div className="os-dossier-head">
                      <span className="os-dossier-file">FILE://{w.slug.toUpperCase()}.dossier</span><span className="os-dossier-field">{w.field}</span><span className="os-dossier-status">● {w.status}</span>
                    </div>
                    <div className="os-dossier-body">
                      <img
                        className="os-dossier-img" src={`/images/work/${w.slug}-desktop.webp`} srcSet={`/images/work/${w.slug}-desktop.webp 700w, /images/work/${w.slug}-desktop-1200.webp 1200w`}
                        sizes="(max-width: 899px) 100vw, 590px" alt={`${w.title} screenshot`} width={700} height={525} loading="lazy" decoding="async"
                      />
                      <div className="os-dossier-main">
                        <div className="os-dossier-top"><span className="os-dossier-num">{String(i + 1).padStart(2, '0')}</span><h3 className="os-dossier-title">{w.title}</h3></div>
                        <div className="os-dossier-sub">{w.role} · {w.org}<span className="dim">{w.where}</span></div>
                        <div className="os-bullets">
                          {w.bullets.map((b) => <div className="os-bullet" key={b}><i>▸</i>{b}</div>)}
                        </div>
                        <div className="os-dossier-impact"><div className="os-panel-label">IMPACT</div>{w.impact}</div>
                        <div className="os-dossier-actions">
                          <button type="button" className="os-dossier-toggle" onClick={() => togglePanel(w.slug)} aria-expanded={open} aria-controls={`os-dossier-panel-${w.slug}`}>
                            <span>{open ? '▾' : '▸'}</span> <span>{open ? 'Collapse file' : 'Decrypt full file'}</span>
                          </button>
                          {w.links.map((l) => <a className="os-dossier-link" key={l.href} href={l.href} target="_blank" rel="noopener noreferrer">{l.label} ↗</a>)}
                        </div>
                      </div>
                      {open && (
                        <div className="os-dossier-panel" id={`os-dossier-panel-${w.slug}`}>
                          <div><div className="os-panel-label">▌ BRIEF</div><div className="os-panel-body">{w.brief}</div></div>
                          <div><div className="os-panel-label">▌ WHAT I BUILT</div><div className="os-panel-body">{w.built}</div></div>
                        </div>
                      )}
                      <div className="os-tags">{w.tags.map((t) => <span className="os-tag" key={t}>{t}</span>)}</div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* ---------- experience (the ledger) ---------- */}
        <section className="os-section" id="ledger">
          <div className="os-wrap">
            <div className="os-eyebrow" data-reveal>[ 03 // LEDGER ]</div>
            <h2 className="os-h2" data-reveal data-scramble data-text="EXPERIENCE">EXPERIENCE</h2>
            <div className="os-ledger">
              {JOBS.map((j) => (
                <div className="os-ledger-row" data-reveal key={j.org} style={{ '--ac': `var(--${j.accent})` } as React.CSSProperties}>
                  <span className="os-ledger-dot" />
                  <div className="os-ledger-when">{j.period}<span className="dim">{j.place}</span></div>
                  <div><h3 className="os-ledger-org">{j.org}</h3><div className="os-ledger-role">{j.role}</div></div>
                  <p className="os-ledger-did">{j.did}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- stack ---------- */}
        <section className="os-section" id="stack">
          <div className="os-wrap">
            <div className="os-eyebrow" data-reveal>[ 04 // STACK ]</div>
            <h2 className="os-h2" data-reveal data-scramble data-text="STACK">STACK</h2>
            <div className="os-stack-grid">
              {STACK.map((g) => (
                <div className="os-stack-card" data-reveal key={g.label} style={{ '--ac': `var(--${g.accent})` } as React.CSSProperties}>
                  <div className="os-stack-label">▌{g.label}</div>
                  <div className="os-stack-tags">{g.items.map((t) => <span className="os-stack-tag" key={t}>{t}</span>)}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- AI workflow ---------- */}
        <section className="os-section" id="workflow">
          <div className="os-wrap">
            <div className="os-eyebrow" data-reveal>[ 05 // WORKFLOW ]</div>
            <h2 className="os-h2" data-reveal data-scramble data-text="AI WORKFLOW" style={{ marginBottom: 16 }}>AI WORKFLOW</h2>
            <p className="os-p os-gates-intro" data-reveal>I code with AI agents every day, and I treat every output as a pull request from a junior. Each change passes <span className="c">six gates</span> before it ships.</p>
            <ol className="os-gates" data-reveal>
              {GATES.map((g) => <li key={g.name}><h3>{g.name}</h3><p>{g.how}</p></li>)}
            </ol>
            <div className="os-gates-tools" data-reveal>
              {AI_TOOLS.map((t) => (
                <div key={t.label} style={{ '--ac': `var(--${t.accent})` } as React.CSSProperties}><div className="os-panel-label">▌ {t.label}</div><div className="os-panel-body">{t.text}</div></div>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- terminal ---------- */}
        <section className="os-section" id="terminal">
          <div className="os-wrap">
            <div className="os-eyebrow" data-reveal>[ 06 // TERMINAL ]</div>
            <h2 className="os-h2" data-reveal data-scramble data-text="TERMINAL" style={{ marginBottom: 16 }}>TERMINAL</h2>
            <p className="os-term-intro" data-reveal>Prefer a command line? This one&apos;s real. Type <span className="p">help</span> and look around: <span className="c">ls</span>, <span className="c">cat</span>, <span className="c">hire</span>. Or run <span className="p">breach</span> to play.</p>
            <CyberTerminal sfx={sfx} onBreach={triggerBreach} />
          </div>
        </section>

        {/* ---------- breach protocol minigame ---------- */}
        <BreachSection ref={breachRef} sfx={sfx} />

        {/* ---------- contact ---------- */}
        <section className="os-section os-section--pad" id="contact">
          <div className="os-console" data-reveal>
            <span className="os-corner tl" /><span className="os-corner tr" /><span className="os-corner bl" /><span className="os-corner br" />
            <div className="os-console-head">
              <span className="os-traffic" style={{ background: 'var(--pink)' }} />
              <span className="os-traffic" style={{ background: 'var(--amber)' }} />
              <span className="os-traffic" style={{ background: 'var(--green)' }} />
              <span className="label">transmission@topy.os</span>
            </div>
            <div className="os-console-body">
              <div className="os-terminal">
                <div><span className="g">&gt;</span> establishing secure channel<span className="d"> .......... </span><span className="g">OK</span></div>
                <div><span className="g">&gt;</span> operator: <span className="c">TOPY</span> {'// status:'} <span className="g">AVAILABLE FOR CONTRACT &amp; FULL-TIME</span></div>
              </div>
              <h2 className="os-h2" data-scramble data-text="GET IN TOUCH">GET IN TOUCH</h2>
              <p className="os-p">Building something in FinTech, HealthTech or SaaS and need someone who ships? Drop a line. I read every message.</p>

              <form className="os-form" onSubmit={transmit}>
                <input ref={emailRef} type="email" className="os-field" placeholder="> your email" aria-label="Your email" aria-required="true" autoComplete="email" onInput={clearFieldError} />
                <textarea ref={msgRef} className="os-textarea" rows={3} placeholder="> type your message..." aria-label="Your message" aria-required="true" onInput={clearFieldError} />
                <button type="submit" className="os-transmit" disabled={formStatus === 'sending'}>
                  {formStatus === 'sending' ? 'Transmitting…' : <>Transmit Message <span style={{ fontSize: 14 }}>↗</span></>}
                </button>
                {formStatus === 'sent' && <div className="os-form-status ok" role="status">✓ Transmission received. I’ll reply within ~24h.</div>}
                {formStatus === 'error' && <div className="os-form-status err" role="alert">✗ Channel error. Email me directly below ↓</div>}
              </form>

              <div className="os-links">
                <button type="button" className="os-link cyan" onClick={copyEmail}>
                  <div className="k">EMAIL // CLICK TO COPY</div>
                  <div className={`v ${copied ? 'g' : 'c'}`}>{copied ? 'COPIED ✓' : EMAIL}</div>
                </button>
                <a className="os-link" href={LINKEDIN} target="_blank" rel="noopener noreferrer">
                  <div className="k">NETWORK</div><div className="v">LinkedIn ↗</div>
                </a>
                <a className="os-link" href={GITHUB} target="_blank" rel="noopener noreferrer">
                  <div className="k">SOURCE</div><div className="v">GitHub ↗</div>
                </a>
                <a className="os-link pink" href={RESUME} target="_blank" rel="noopener noreferrer">
                  <div className="k">DOSSIER</div><div className="v p">Résumé ↗</div>
                </a>
              </div>
            </div>
          </div>

          <footer className="os-footer">
            <span>© {CAREER_START_YEAR + years} TRAN NGOC HAI · HCMC · TOPY.OS v2.6</span>
            <span className="os-footer-right">
              <button type="button" className="os-footer-reboot" title="Replay boot sequence" onClick={reboot}>⟳ REBOOT SYSTEM</button>
              <a href="#top">↑ RETURN TO TOP</a>
            </span>
          </footer>
        </section>
      </main>

      {/* konami → system override */}
      <div className={`os-override-msg${override ? ' on' : ''}`} aria-hidden="true">
        <div className="os-override-card">
          <div className="k">ROOT ACCESS GRANTED</div>
          <div className="h">SYSTEM OVERRIDE</div>
          <div className="s">You found the override. Now type <span className="p">hire</span> in the terminal.</div>
        </div>
      </div>
    </div>
  );
}
