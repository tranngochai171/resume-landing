'use client';

import { useEffect, useRef } from 'react';
import { RESUME } from './resume';
import { esc, terminalData, terminalExec, type ExecResult } from './terminal';

/** Commands a visitor can tap: nobody types in a terminal on a phone. */
const TRY = ['help', 'cat nestwell.dossier', 'workflow', 'resume', 'hire'];

export function CyberTerminal({ sfx, onBreach }: { sfx: (t: string) => void; onBreach?: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const outputRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const runRef = useRef<(cmd: string) => void>(() => {});
  const onBreachRef = useRef(onBreach);
  onBreachRef.current = onBreach; // keep latest without re-running the terminal effect

  useEffect(() => {
    const input = inputRef.current, output = outputRef.current, body = bodyRef.current;
    if (!input || !output || !body) return;
    output.innerHTML = ''; // idempotent: clear stale output so a re-run (StrictMode double-mount in dev) doesn't duplicate the opening commands
    const data = terminalData();

    const print = (html: string) => {
      const d = document.createElement('div');
      d.className = 'os-term-line';
      d.innerHTML = html;
      output.appendChild(d);
      body.scrollTop = body.scrollHeight;
    };
    const printPrompt = (cmd: string) => print('<span class="g">topy@os</span><span class="pc">:</span><span class="cy">~</span><span class="pc">$</span> ' + esc(cmd));

    const history: string[] = [];
    let hi = -1;
    const run = (raw: string) => {
      const cmd = (raw || '').trim();
      printPrompt(cmd);
      if (cmd) history.push(cmd);
      hi = history.length;
      const parts = cmd.split(/\s+/);
      const name = (parts.shift() || '').toLowerCase();
      let res: ExecResult = {};
      try { res = terminalExec(name, parts, data) || {}; } catch { res = { out: '<span style="color:#ff6b6b">error</span>' }; }
      if (res.clear) { output.innerHTML = ''; return; }
      if (res.out != null && res.out !== '') print(res.out);
      if (res.resume) { try { window.open(RESUME, '_blank'); } catch {} }
      if (res.breach) { try { onBreachRef.current?.(); } catch {} }
      if (res.openId) {
        const sec = document.getElementById(res.openId);
        if (sec) {
          const y = sec.getBoundingClientRect().top + window.scrollY - 60;
          try { window.scrollTo({ top: y, behavior: 'smooth' }); } catch { window.scrollTo(0, y); }
        }
      }
    };

    // Open on an answer, not on an empty box.
    run('whoami');
    run('ls');
    // Screen readers read out the answers a visitor asks for, not the opening lines.
    const ask = (raw: string) => { output.setAttribute('aria-live', 'polite'); run(raw); };
    runRef.current = ask;

    const onKey = (e: KeyboardEvent) => {
      sfx('key');
      if (e.key === 'Enter') { ask(input.value); input.value = ''; }
      else if (e.key === 'ArrowUp') { if (history.length) { hi = Math.max(0, hi - 1); input.value = history[hi] || ''; e.preventDefault(); } }
      else if (e.key === 'ArrowDown') { if (history.length) { hi = Math.min(history.length, hi + 1); input.value = history[hi] || ''; e.preventDefault(); } }
    };
    const focus = (e: MouseEvent) => { if ((e.target as HTMLElement)?.tagName === 'A') return; try { input.focus(); } catch {} };
    input.addEventListener('keydown', onKey);
    body.addEventListener('click', focus);
    return () => { input.removeEventListener('keydown', onKey); body.removeEventListener('click', focus); };
  }, [sfx]);

  return (
    <div className="os-term" data-reveal>
      <div className="os-term-head">
        <span className="os-traffic" style={{ background: 'var(--pink)' }} />
        <span className="os-traffic" style={{ background: 'var(--amber)' }} />
        <span className="os-traffic" style={{ background: 'var(--green)' }} />
        <span className="label">topy@os: /bin/sh</span>
      </div>
      <div className="os-term-body" ref={bodyRef}>
        <div ref={outputRef} role="log" aria-live="off" aria-label="Terminal output" />
        <div className="os-term-promptline">
          <span><span className="g">topy@os</span><span className="pc">:</span><span className="cy">~</span><span className="pc">$</span></span>
          <input ref={inputRef} className="os-term-input" autoComplete="off" autoCapitalize="off" spellCheck={false} aria-label="terminal input" />
        </div>
      </div>
      <div className="os-term-try">
        <span>Try</span>
        {TRY.map((cmd) => <button type="button" key={cmd} onClick={() => runRef.current(cmd)}>{cmd}</button>)}
      </div>
    </div>
  );
}
