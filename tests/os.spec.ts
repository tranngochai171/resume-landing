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

  test('the résumé is one click from the top, in a header of one row', async ({ page, request, isMobile }) => {
    await openOs(page);
    const link = page.locator('.os-nav').getByRole('link', { name: 'Résumé' });
    expect((await request.get((await link.getAttribute('href'))!)).headers()['content-type']).toContain('pdf');
    for (const width of [320, 360, 390, 560, ...(isMobile ? [] : [640, 820, 900, 1024, 1440])]) {
      await page.setViewportSize({ width, height: 800 });
      const header = await page.locator('.os-nav').evaluate((nav) => {
        const { clientWidth, scrollWidth } = document.documentElement; // what is left beside a scrollbar
        const buttons = Array.from(nav.querySelectorAll('.os-nav-resume, .os-cta'), (el) => el.getBoundingClientRect());
        return {
          oneRow: nav.getBoundingClientRect().height < 80,
          inFull: buttons.filter((r) => r.width > 0 && r.left >= 0 && r.right <= clientWidth).length,
          sidewaysScroll: scrollWidth > clientWidth,
        };
      });
      expect(header, `at ${width}px`).toEqual({ oneRow: true, inFull: 2, sidewaysScroll: false });
    }
  });

  test('the first screen reads clear of the product screens beside it', async ({ page, isMobile }) => {
    test.skip(isMobile, 'narrow screens have no product screens');
    await openOs(page);
    await page.waitForTimeout(1300); // the screens have slid in
    for (const width of [1080, 1200, 1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(page.locator('.os-screen').filter({ visible: true })).toHaveCount(5);
      const covered = await page.evaluate(() => {
        const range = document.createRange();
        const lines = Array.from(document.querySelectorAll('.os-role, .os-pitch, .os-actions')).flatMap((el) => { range.selectNodeContents(el); return Array.from(range.getClientRects()); });
        const points = lines.flatMap((r) => Array.from({ length: Math.ceil(r.width / 8) }, (_, i) => [r.left + i * 8, (r.top + r.bottom) / 2]));
        return { points: points.length, hits: points.filter(([x, y]) => document.elementsFromPoint(x, y).some((el) => el.closest('.os-screen'))).length };
      });
      expect(covered.points).toBeGreaterThan(100);
      expect(covered.hits, `text points over a screen at ${width}px`).toBe(0);
    }
  });

  test('a product screen leads to its case, clear of the header', async ({ page, isMobile }) => {
    test.skip(isMobile, 'narrow screens have no product screens');
    await openOs(page);
    await page.locator('.os-screen[href="#work-nestwell"]').click({ position: { x: 25, y: 60 } }); // the strip that shows beside the screens in front
    const card = page.locator('#work-nestwell');
    await expect(card).toBeInViewport();
    await expect(card).toHaveCSS('transform', 'none'); // it has finished sliding in
    const header = (await page.locator('.os-nav').boundingBox())!.height;
    await expect.poll(async () => (await card.boundingBox())!.y - header).toBeGreaterThan(0);
  });

  test('narrow screens jump to a section from the first screen', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'wide screens have these links in the header');
    await openOs(page);
    await page.locator('.os-jump').getByRole('link', { name: 'Experience' }).tap();
    await expect(page.locator('#ledger h2')).toBeInViewport();
    await expect(page.locator('#ledger h2')).toHaveText('EXPERIENCE');
  });

  test('a case opens to its full story and leads to the product', async ({ page }) => {
    await openOs(page);
    const nestwell = page.locator('#work-nestwell');
    await nestwell.scrollIntoViewIfNeeded();
    await expect(nestwell).toContainText('IMPACT');
    await nestwell.getByRole('button', { name: 'Decrypt full file' }).click();
    await expect(nestwell.locator('.os-dossier-panel')).toContainText('WHAT I BUILT');
    const site = nestwell.getByRole('link', { name: 'gonestwell.com' });
    await expect(site).toHaveAttribute('href', 'https://www.gonestwell.com/');
    await expect(site).toHaveAttribute('rel', /noopener/);
  });

  test('reduced motion gets the whole page at once', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    await openOs(page);
    await expect.poll(() => page.locator('[data-reveal]').evaluateAll((all) => all.filter((el) => getComputedStyle(el).opacity !== '1').length)).toBe(0);
    expect(await page.locator('.os-gates, .os-screen, .os-ticker').evaluateAll((all) => all.flatMap((el) => el.getAnimations({ subtree: true })).filter((a) => a.effect?.getTiming().iterations === Infinity).length)).toBe(0);
    await context.close();
  });

  test('the terminal opens on an answer and takes taps', async ({ page }) => {
    await openOs(page);
    const term = page.locator('.os-term');
    await term.scrollIntoViewIfNeeded();
    await expect(term).toContainText('senior fullstack developer');
    await expect(term.getByRole('log')).toHaveAttribute('aria-live', 'off'); // the opening lines are not read out loud
    await term.getByRole('button', { name: 'cat nestwell.dossier' }).click();
    await expect(term).toContainText('NESTWELL');
    await expect(term.getByRole('log')).toHaveAttribute('aria-live', 'polite');
    await expect(term).toContainText('impact:');
  });

  test('a shared link shows the name, the role and a real picture', async ({ page, request }) => {
    await page.goto('/os/', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveTitle(/^Tran Ngoc Hai.*Senior Fullstack Developer/);
    const picture = new URL((await page.locator('meta[property="og:image"]').getAttribute('content'))!).pathname;
    expect(picture).toBe('/og-os.jpg');
    expect((await request.get(picture)).status()).toBe(200);
  });

  test('an empty message says what is missing instead of only turning pink', async ({ page }) => {
    await openOs(page);
    const email = page.locator('.os-field');
    await email.evaluate((el: HTMLInputElement) => el.addEventListener('invalid', () => { el.dataset.said = el.validationMessage; }));
    await page.locator('.os-transmit').click();
    await expect(email).toHaveAttribute('data-said', /\w/);
  });

  test('no long dash is left in anything a visitor sees', async ({ page }) => {
    await openOs(page);
    const text = await page.evaluate(() => [
      document.title, document.querySelector('.os')!.textContent,
      ...Array.from(document.querySelectorAll('.os *')).flatMap((el) => ['placeholder', 'title', 'aria-label', 'alt'].map((a) => el.getAttribute(a) ?? '')),
    ].join(' '));
    expect(text.match(/.{0,30}[\u2013\u2014].{0,30}/g)).toBeNull();
  });

  test('the boot log prints each of its lines once, in order', async ({ page }) => {
    await page.goto('/os/', { waitUntil: 'commit' });
    const lines = await page.waitForFunction(() => {
      const all = Array.from(document.querySelectorAll('.os-boot-log > *'), (el) => el.textContent ?? '');
      return all.length > 7 && all.slice(0, 7);
    }, null, { timeout: 30_000 });
    const names = (await lines.jsonValue() as string[]).map((line) => line.match(/[a-z]+( [a-z]+)*/)?.[0]);
    expect(names).toEqual(['mounting kernel modules', 'loading portfolio', 'decrypting work', 'verifying stripe', 'uplink', 'compositing neon shaders', 'render pipeline']);
  });

  test('the section index on the right stays off the text', async ({ page, isMobile }) => {
    test.skip(isMobile, 'narrow screens have no section index');
    await openOs(page);
    for (const width of [1080, 1280, 1366, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      const gap = await page.evaluate(() => {
        const index = document.querySelector('.os-rail')!.getBoundingClientRect();
        const text = document.querySelector('#ledger .os-wrap')!.getBoundingClientRect();
        return index.width ? index.left - text.right : Infinity; // no width: it is hidden here
      });
      expect(gap, `room beside the text at ${width}px`).toBeGreaterThan(0);
    }
    await expect(page.locator('.os-rail')).toBeVisible();
  });
});
