import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as resume from './resume';
import { esc, terminalData, terminalExec } from './terminal';

const { JOBS, RESUME, WORK } = resume;
const data = terminalData(6);
const run = (line: string) => {
  const [name, ...args] = line.split(' ');
  return terminalExec(name, args, data);
};

describe('the facts', () => {
  it('has both sizes of every product picture, and the PDF', () => {
    const files = WORK.flatMap((w) => [`/images/work/${w.slug}-desktop.webp`, `/images/work/${w.slug}-desktop-1200.webp`]);
    expect([...files, RESUME].filter((f) => !existsSync(`public${f}`))).toEqual([]);
  });

  it('uses plain dashes only', () => {
    expect(JSON.stringify(resume)).not.toMatch(/[\u2013\u2014]/);
  });
});

describe('the terminal', () => {
  it('knows every command that help lists', () => {
    const listed = Array.from(data.help.matchAll(/^ {2}<span[^>]*>([a-z]+)/gm), (m) => m[1]);
    expect(listed.length).toBeGreaterThan(10);
    expect(listed.filter((name) => run(name).out?.includes('command not found'))).toEqual([]);
  });

  it('opens every file that ls lists, by full or short name', () => {
    for (const f of data.files) {
      expect(run('ls').out).toContain(f.name);
      expect(run(`cat ${f.name}`).out).toBe(f.body);
      expect(run(`cat ${f.name.split('.')[0].toUpperCase()}`).out).toBe(f.body);
    }
  });

  it('tells the same story as the page', () => {
    for (const w of WORK) expect(run(`cat ${w.slug}`).out).toContain(esc(w.impact));
    for (const j of JOBS) expect(run('experience').out).toContain(esc(j.org));
  });

  it('jumps to the section behind each name and to nothing else', () => {
    expect(run('open experience').openId).toBe('ledger');
    expect(run('open /workflow').openId).toBe('workflow');
    expect(run('open constructor').openId).toBeUndefined();
  });

  it('prints what a visitor types as text, never as HTML', () => {
    for (const line of ['echo <img src=x>', 'cat <img>', '<img>']) {
      expect(run(line).out).toContain('&lt;img');
      expect(run(line).out).not.toContain('<img');
    }
  });
});
