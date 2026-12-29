import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { checkLook } from '@vyoh/ui/test';
import type { Answer } from '../src/contract/state.ts';
import { DAYS } from './samples.ts';

const project = (page: Page, name: string) =>
  page
    .getByRole('region', { name: 'Projects' })
    .getByRole('listitem')
    .filter({ has: page.locator('summary').getByText(name, { exact: true }) });
const server = (page: Page, name: string) => page.getByRole('article', { name, exact: true });
const headline = (page: Page) => page.getByRole('heading', { level: 1 });

async function answer(page: Page, day: Answer): Promise<void> {
  await page.unrouteAll();
  await page.route('**/api/state', (route) => route.fulfill({ json: day }));
}

async function open(page: Page, day: Answer): Promise<void> {
  await answer(page, day);
  await page.goto('/');
  await expect(headline(page)).not.toHaveText('Asking pulse…');
}

const openRows = (page: Page) =>
  page.evaluate(() => {
    for (const row of document.querySelectorAll('details')) row.open = true;
  });

/** Counts the requests for a page, so a reload that is still loading counts too. */
function countReloads(page: Page): () => number {
  let count = 0;
  page.on('request', (request) => {
    if (request.isNavigationRequest()) count += 1;
  });
  return () => count;
}

const states = [
  ...Object.entries(DAYS).map(([name, day]) => ({
    name: `on the day "${name}"`,
    open: (page: Page) => open(page, day),
  })),
  {
    name: 'when the console does not answer',
    open: async (page: Page) => {
      await page.route('**/api/state', (route) => route.fulfill({ status: 500 }));
      await page.goto('/');
      await expect(headline(page)).toHaveText('The console does not answer');
    },
  },
  {
    name: 'on an address that leads nowhere',
    open: async (page: Page) => {
      await page.goto('/nothing-here');
      await expect(page.getByRole('heading', { name: 'Nothing here' })).toBeVisible();
    },
  },
];

const site = (page: Page, address: string) =>
  page
    .getByRole('region', { name: 'Sites', exact: true })
    .getByRole('listitem')
    .filter({
      has: page.locator('summary', { hasText: address }),
    });

test('shows every site with its history', async ({ page }) => {
  await open(page, DAYS.bad);

  for (const name of 'plex sonarr radarr bazarr hydra nzb deluge tautulli files'.split(' ')) {
    const media = page.getByRole('region', { name: 'Media' });
    await expect(media.locator('summary', { hasText: `${name}.vyoh.gg` })).toBeVisible();
  }
  const bazarr = site(page, 'bazarr.vyoh.gg');
  await expect(bazarr).toContainText('Fine, down 6 times in 90 days');
  await bazarr.locator('summary').click();
  await expect(bazarr.getByText('25 Dec 19:42')).toBeVisible();
  await expect(bazarr.getByText('and 1 more')).toBeVisible();
  await page.getByRole('radio', { name: '24 hours' }).check();
  await expect(bazarr).toContainText('Fine, never down in 24 hours');
  await expect(site(page, 'sonarr.vyoh.gg')).toContainText('down once in 24 hours');

  const artifacts = site(page, 'artifacts.vyoh.gg');
  await artifacts.locator('summary').click();
  await expect(artifacts.getByText('Down since 19:39: it answered 502')).toBeVisible();
  await expect(page.getByText('Also down: artifacts.vyoh.gg')).toBeVisible();
  await expect(project(page, 'artifacts')).toContainText('site down for 3 min');
});

test('says of a young history since when it is', async ({ page }) => {
  await open(page, DAYS.young);
  await expect(site(page, 'files.vyoh.gg')).toContainText('never down since 27 Dec 07:42');
});

test('never says how a site is when nobody knows', async ({ page }) => {
  await open(page, DAYS.sitesOld);
  const artifacts = site(page, 'artifacts.vyoh.gg');
  await artifacts.locator('summary').click();
  await expect(artifacts.getByText('Not known since 19:37')).toBeVisible();
  await expect(artifacts.getByText('until the last check, 2 min')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Media' })).toContainText('not known');

  await open(page, DAYS.sitesUnknown);
  await artifacts.locator('summary').click();
  await expect(artifacts.getByText('Unknown since 18:42')).toBeVisible();

  await open(page, DAYS.noSites);
  await expect(project(page, 'hello')).toContainText('site unknown');
  await expect(page.getByText('Not known: there is no answer about them.')).toBeVisible();
});

test('adds up the memory of a project, with the right units', async ({ page, isMobile }) => {
  await open(page, DAYS.strange);
  const vyoh = project(page, 'vyoh-gg').locator('summary');
  // One of its containers has no limit, so there is nothing that this is a part of.
  await expect(vyoh).toContainText('5.4 GB');
  await expect(vyoh).not.toContainText(' of ');
  await expect(project(page, 'bare').locator('summary')).toContainText('no number');

  await open(page, DAYS.good);
  const hello = project(page, 'hello').locator('summary');
  await expect(hello.getByText('MB').filter({ visible: true })).toHaveCount(1);
  if (!isMobile) await expect(hello.getByText('of 512 MB')).toBeVisible();
});

test('says on a good day that nothing needs the owner', async ({ page }) => {
  await open(page, DAYS.good);

  await expect(headline(page)).toHaveText('Nothing needs you');
  await expect(page).toHaveTitle('Nothing needs you · console');
  await expect(server(page, 'vyoh')).toContainText('371 free of 503 GB');
  await project(page, 'hello').locator('summary').click();
  await expect(project(page, 'hello').getByText('71 of 256 MB')).toBeVisible();
});

test('shows on a bad day what is wrong, and whether a message was sent', async ({ page }) => {
  await open(page, DAYS.bad);

  await expect(headline(page)).toHaveText('4 things need you');
  const problems = page.getByRole('region', { name: '4 things need you' });
  for (const text of [
    'The deploy of argus-trial failed on vyoh-argus',
    'since 15:36',
    'Told on Discord',
    'Waits for Discord',
    'argus.vyoh.gg certificate runs out',
    'No message for this',
  ]) {
    await expect(problems).toContainText(text);
  }
  await problems.getByText('were over before you were told').click();
  await expect(problems.getByText('26 Dec 14:42')).toBeVisible();
  await expect(server(page, 'vyoh')).toContainText('Silent');
  await expect(project(page, 'hello')).toContainText('Unknown, vyoh is silent');
  await expect(project(page, 'argus-trial')).toContainText('7 is wanted');
  await expect(project(page, 'pulse')).toContainText('since 27 Dec 17:42');
});

test('does not look fine while pulse has not heard everything', async ({ page }) => {
  await open(page, DAYS.notHeard);
  await expect(headline(page)).toHaveText('Nothing needs you, as far as pulse knows');
});

test('does not look fine while something is late that is no problem yet', async ({ page }) => {
  await open(page, DAYS.unsettled);
  await expect(headline(page)).toHaveText('Something may need you soon');
  await expect(page.getByText('Late or failed: backups.vyoh.')).toBeVisible();
});

test('says how old everything is when pulse does not answer', async ({ page }) => {
  await open(page, DAYS.away);

  await expect(headline(page)).toHaveText('Pulse does not answer');
  await expect(page.getByText('14 min ago, at 19:28')).toBeVisible();
  await expect(server(page, 'vyoh-argus')).toContainText('Unknown');
  await expect(project(page, 'argus-trial')).toContainText('Unknown');
});

test('asks again by itself, and trusts nothing once the console is gone', async ({ page }) => {
  await page.clock.install();
  await open(page, DAYS.good);
  await answer(page, DAYS.bad);
  await page.clock.runFor(16_000);
  await expect(headline(page)).toHaveText('4 things need you');

  await page.unrouteAll();
  await page.route('**/api/state', (route) => route.abort());
  await page.clock.runFor(16_000);
  await page.clock.runFor(5000);
  await expect(headline(page)).toHaveText('The console does not answer');
  await expect(server(page, 'vyoh-argus')).toContainText('Unknown');
});

test('trusts nothing any more when an answer stays away', async ({ page }) => {
  await page.clock.install();
  await open(page, DAYS.good);
  await page.unrouteAll();
  await page.route('**/api/state', () => {});
  await page.clock.runFor(30_000);
  await expect(headline(page)).toHaveText('Nothing needs you');
  await page.clock.runFor(20_000);
  await expect(headline(page)).toHaveText('The console does not answer');
});

test('after sleep, trusts nothing until there is an answer', async ({ page }) => {
  await page.clock.install();
  await open(page, DAYS.good);
  await page.unrouteAll();
  await page.route('**/api/state', () => {});
  await page.clock.fastForward('10:00');
  await expect(headline(page)).toHaveText('Asking again…');
  await expect(server(page, 'vyoh')).toContainText('Unknown');
  await expect(page).toHaveTitle('Nothing needs you · console');

  await page.clock.runFor(15_000);
  await expect(headline(page)).toHaveText('The console does not answer');
});

test('does not wait for ever in a hidden tab, where the clock is slow', async ({ page }) => {
  await page.clock.install();
  await open(page, DAYS.good);
  await page.unrouteAll();
  await page.route('**/api/state', () => {});
  await page.clock.fastForward('01:00');
  await expect(headline(page)).toHaveText('Asking again…');
  await page.clock.fastForward('01:00');
  await expect(page).toHaveTitle('The console does not answer · console');
});

test('goes by the clock of the server when that of the visitor is wrong', async ({ page }) => {
  await page.clock.setFixedTime('2027-03-01T00:00:00Z');
  await open(page, DAYS.good);
  await expect(headline(page)).toHaveText('Nothing needs you');
  await expect(page.getByText('Pulse looked 8 s ago.')).toBeVisible();
});

test('tells its server when an answer breaks the contract', async ({ page }) => {
  await page.route('**/api/state', (route) => route.fulfill({ json: { unexpected: true } }));
  const reported = page.waitForRequest('**/api/page-errors');
  await page.goto('/');

  await reported;
  await expect(headline(page)).toHaveText('The console does not answer');
});

test('keeps a choice for light or dark after a reload', async ({ page }) => {
  await open(page, DAYS.good);
  await page.getByRole('radio', { name: 'Dark' }).check();
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
});

test('works by keyboard, and is large enough for a finger', async ({ page, isMobile }) => {
  await open(page, DAYS.bad);
  const row = server(page, 'vyoh').locator('summary');
  await row.focus();
  await row.press('Enter');
  await expect(server(page, 'vyoh').getByText('engram-prod/api')).toBeVisible();

  if (!isMobile) return;
  await openRows(page);
  const targets = page.locator('main a, summary, fieldset label');
  for (const target of await targets.all()) {
    expect((await target.boundingBox())?.height).toBeGreaterThanOrEqual(43.5);
  }
});

test('reloads once when a file from before a deploy is gone', async ({ page }) => {
  await open(page, DAYS.good);
  const missing = () => window.dispatchEvent(new Event('vite:preloadError'));

  await Promise.all([page.waitForEvent('load'), page.evaluate(missing)]);
  await expect(page.getByRole('heading', { name: 'Nothing needs you' })).toBeVisible();

  const reloads = countReloads(page);
  await page.evaluate(missing);
  await page.waitForTimeout(500);
  expect(reloads()).toBe(0);
});

test('has a look that everyone can read', async ({ page }) => {
  await open(page, DAYS.good);
  expect(await checkLook(page)).toEqual([]);
});

for (const state of states) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`has no accessibility errors ${state.name}, ${colorScheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await state.open(page);
      await openRows(page);

      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations).toEqual([]);
    });
  }

  test(`does not scroll sideways ${state.name}`, async ({ page }) => {
    await state.open(page);
    await openRows(page);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}
