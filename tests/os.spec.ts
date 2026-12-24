import { test, expect, type Page } from '@playwright/test';

/** /os, the 2D résumé page, once its boot screen has gone. */
async function openOs(page: Page) {
  await page.goto('/os/');
  await expect(page.locator('.os-boot')).toHaveCount(0, { timeout: 30_000 });
}

test.describe('TOPY.OS page', () => {
  test('the page source carries the real numbers, for search engines and link previews', async ({ request }) => {
    const html = await (await request.get('/os/')).text();
    const shown = Array.from(html.matchAll(/data-countup="(\d+)".*?data-countup-num="true">(\d+)</g));
    expect(shown.length).toBeGreaterThan(2);
    for (const [, real, printed] of shown) expect(printed).toBe(real);
  });

  test('sections appear and decode when the visitor reaches them', async ({ page }) => {
    await openOs(page);
    // Reading the first screen takes a while: nothing further down may have played by then.
    await page.waitForTimeout(3000);
    const heading = page.locator('#stack h2');
    await expect(heading).toHaveCSS('opacity', '0');
    await heading.scrollIntoViewIfNeeded();
    await expect(heading).toHaveCSS('opacity', '1');
    await expect(heading).toHaveText('STACK');
  });

  test('Enter skips the boot screen, as its button says', async ({ page }) => {
    await page.goto('/os/', { waitUntil: 'commit' });
    await expect(page.locator('.os-boot-log')).toContainText('OK', { timeout: 30_000 });
    await page.keyboard.press('Enter');
    await expect(page.locator('.os-boot')).toHaveCount(0, { timeout: 1000 });
  });

  test('text on the pink buttons is dark enough to read', async ({ page }) => {
    await openOs(page);
    await expect(page.locator('.os-btn-pink')).toHaveCSS('color', 'rgb(5, 5, 12)');
  });

  test('the footer follows the calendar', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2027-03-01T00:00:00Z'));
    await openOs(page);
    await expect(page.locator('.os-footer')).toContainText('© 2027');
  });

  test('the game keeps its nine code slots on one row', async ({ page }) => {
    await openOs(page);
    const tops = await page.locator('.os-breach-buffer > span').evaluateAll((slots) => slots.map((s) => Math.round(s.getBoundingClientRect().top)));
    expect(tops).toHaveLength(9);
    expect(new Set(tops).size).toBe(1);
  });
});
