import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as resume from './resume';

const { RESUME, WORK } = resume;

describe('the facts', () => {
  it('has both sizes of every product picture, and the PDF', () => {
    const files = WORK.flatMap((w) => [`/images/work/${w.slug}-desktop.webp`, `/images/work/${w.slug}-desktop-1200.webp`]);
    expect([...files, RESUME].filter((f) => !existsSync(`public${f}`))).toEqual([]);
  });

  it('uses plain dashes only', () => {
    expect(JSON.stringify(resume)).not.toMatch(/[\u2013\u2014]/);
  });
});
