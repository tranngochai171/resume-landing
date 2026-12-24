import { test, expect } from '@playwright/test';

test.describe('TOPY.OS page', () => {
  test('the page source carries the real numbers, for search engines and link previews', async ({ request }) => {
    const html = await (await request.get('/os/')).text();
    const shown = Array.from(html.matchAll(/data-countup="(\d+)".*?data-countup-num="true">(\d+)</g));
    expect(shown.length).toBeGreaterThan(2);
    for (const [, real, printed] of shown) expect(printed).toBe(real);
  });
});
