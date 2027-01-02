import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';
import {
  arrowDownUpIcon,
  arrowUpRightIcon,
  boxIcon,
  clapperboardIcon,
  cpuIcon,
  databaseBackupIcon,
  databaseIcon,
  globeIcon,
  hardDriveIcon,
  memoryStickIcon,
  plugIcon,
} from '@vyoh/ui/icons';
import { checkLook } from '@vyoh/ui/test';
import type { Period } from '../src/contract/numbers.ts';
import type { Answer } from '../src/contract/state.ts';
import { containerOf, nowOf, numbersOf, runsOf, type Told } from './numbers.ts';
import { DAYS, historyOf, NOW } from './samples.ts';

const project = (page: Page, name: string) =>
  page
    .getByRole('region', { name: 'Projects, their memory' })
    .getByRole('listitem')
    .filter({ has: page.locator('summary').getByText(name, { exact: true }) });
const server = (page: Page, name: string) => page.getByRole('article', { name, exact: true });
const headline = (page: Page) => page.getByRole('heading', { level: 1 });

async function answer(page: Page, day: Answer, given: Told = {}): Promise<void> {
  const told = { trouble: day.trouble, ...given };
  await page.unrouteAll();
  await page.route('**/api/state', (route) => route.fulfill({ json: day }));
  await page.route('**/api/history?*', (route) => {
    const asked = new URL(route.request().url()).searchParams;
    return route.fulfill({
      json: historyOf(asked.get('type') ?? '', asked.get('subject') ?? ''),
    });
  });
  await page.route('**/api/numbers?*', (route) => {
    const period = new URL(route.request().url()).searchParams.get('period') as Period;
    return route.fulfill({ json: numbersOf(period, told) });
  });
  await page.route('**/api/numbers/now', (route) => route.fulfill({ json: nowOf(told) }));
  await page.route('**/api/numbers/container?*', (route) => route.fulfill({ json: containerOf() }));
  // These do not come from the numbers over time.
  await page.route('**/api/runs', (route) => route.fulfill({ json: runsOf() }));
}

async function open(page: Page, day: Answer, told?: Told, search = ''): Promise<void> {
  await answer(page, day, told);
  await page.goto(`/${search}`);
  await expect(headline(page)).not.toHaveText('Asking pulse…');
}

/** Waits until all are open: what is in them is drawn, and a table that scrolls can be reached. */
async function openRows(page: Page): Promise<void> {
  const openClosed = () =>
    page.evaluate(async () => {
      const closed = [...document.querySelectorAll('details')].filter((row) => !row.open);
      const opened = closed.map(
        (row) => new Promise((done) => row.addEventListener('toggle', done, { once: true })),
      );
      for (const row of closed) row.open = true;
      await Promise.all(opened);
      await document.fonts.ready;
      return closed.length;
    });
  // A group of sites has rows in it, which are drawn once it is open.
  await expect.poll(openClosed).toBe(0);
  const unreachable = () =>
    page.evaluate(
      () =>
        [...document.querySelectorAll('.ui-table-frame:not([tabindex])')].filter(
          (frame) => frame.scrollWidth > frame.clientWidth + 1,
        ).length,
    );
  await expect.poll(unreachable).toBe(0);
}

/** Counts the requests for a page, so a reload that is still loading counts too. */
function countReloads(page: Page): () => number {
  let count = 0;
  page.on('request', (request) => {
    if (request.isNavigationRequest()) count += 1;
  });
  return () => count;
}

const states = [
  ...['', '?view=timeline']
    .flatMap((search) => [
      ...Object.entries(DAYS).map(([name, day]) => ({
        name: `on the day "${name}"`,
        told: {},
        day,
        search,
      })),
      ...Object.entries({
        'with a silent server': { silent: { server: 'vyoh', ms: 71 * 60_000 } },
        'on the first day of the numbers': { since: 5 * 3_600_000 },
        'without numbers over time': { trouble: 'no-answer', isEmpty: true },
        'with old numbers over time': { trouble: 'no-answer' },
      } satisfies Record<string, Told>).map(([name, told]) => ({
        name,
        told,
        day: DAYS.jobs,
        search,
      })),
    ])
    .map(({ name, told, day, search }) => ({
      name: search ? `${name}, in Timeline` : name,
      open: (page: Page) => open(page, day, told, search),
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
    .getByRole('region', { name: 'Sites and backups' })
    .getByRole('listitem')
    .filter({
      has: page.locator('summary', { hasText: address }),
    });

test('shows every site with its history', async ({ page }) => {
  await open(page, DAYS.bad);
  // Its last answer is no answer of now. Before a click, because a mouse chooses a moment.
  await expect(site(page, 'artifacts.vyoh.gg').locator('summary')).not.toContainText('ms');

  for (const name of 'plex sonarr radarr bazarr hydra nzb deluge tautulli files'.split(' ')) {
    const media = page.getByRole('region', { name: 'Media' });
    await expect(media.locator('summary', { hasText: `${name}.vyoh.gg` })).toBeVisible();
  }
  const bazarr = site(page, 'bazarr.vyoh.gg');
  await expect(bazarr).toContainText('Fine');
  await bazarr.locator('summary').click();
  await expect(bazarr).toContainText('down 6 times in 90 days');
  await expect(bazarr.getByText('25 Dec 19:42')).toBeVisible();
  await expect(bazarr.getByText('and 1 more')).toBeVisible();
  const graphOf = (address: string) => site(page, address).locator('summary').getByRole('img');
  await expect(graphOf('sonarr.vyoh.gg')).toHaveAccessibleName(
    /^Answer time of sonarr\.vyoh\.gg, the last 24 hours: \d+ ms, highest \d+ ms, down once$/,
  );
  await expect(graphOf('bazarr.vyoh.gg')).toHaveAccessibleName(/never down$/);

  const artifacts = site(page, 'artifacts.vyoh.gg');
  await artifacts.locator('summary').click();
  await expect(artifacts.getByText('Down since 19:39: it answered 502')).toBeVisible();
  await expect(page.getByText('Also down: artifacts.vyoh.gg')).toBeVisible();
  await expect(project(page, 'artifacts')).toContainText('site down for 3 min');
});

test('says of a young history since when it is', async ({ page }) => {
  await open(page, DAYS.young);
  await site(page, 'files.vyoh.gg').locator('summary').click();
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
  await expect(
    page.getByText('The sites are not known: there is no answer about them.'),
  ).toBeVisible();
});

test('adds up the memory of a project, with the right units', async ({ page }) => {
  await open(page, DAYS.strange);
  const vyoh = project(page, 'vyoh-gg').locator('summary');
  // One of its containers has no limit, so there is nothing that this is a part of.
  await expect(vyoh).toContainText('5.4 GB');
  await expect(vyoh).not.toContainText(' of ');
  await expect(project(page, 'bare').locator('summary')).toContainText('no number');

  await open(page, DAYS.good);
  const hello = project(page, 'hello').locator('summary');
  await expect(hello).toContainText('109 MB');
  await expect(hello.getByText('of 512 MB')).toBeVisible();
});

const job = (page: Page, title: string) =>
  page
    .getByRole('region', { name: 'Jobs' })
    .getByRole('listitem')
    .filter({ has: page.locator('summary', { hasText: title }) });

test('shows each job, and its history once someone opens it', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/history')) asked.push(request.url());
  });
  await open(page, DAYS.jobs);
  await expect(
    page.getByText(
      'Late or failed: The nightly backups of vyoh, the nightly backups of vyoh-argus, the look for a restart of vyoh',
      {
        exact: false,
      },
    ),
  ).toBeVisible();
  await expect(job(page, 'Backups of vyoh Failed')).toContainText('2 databases, 1.9 MB');
  await expect(job(page, 'Backups of vyoh-argus')).toContainText('Late');
  await expect(job(page, 'Restart of vyoh')).toContainText('Waits for too long');
  await expect(job(page, 'weekly-recap')).toContainText('Skipped: it does not run on Monday');
  expect(asked).toEqual([]);

  const backups = job(page, 'Backups of vyoh Failed');
  await backups.locator('summary').click();
  await expect(backups.getByText('hello: not sent to Backblaze', { exact: false })).toBeVisible();
  const nights = backups.getByRole('list', { name: 'The last seven nights' });
  await expect(nights.getByRole('listitem')).toHaveText([
    /Tue.*not known/,
    /Wed.*12 kB|Wed.*11\.6 kB/,
    /Thu.*11\.7 kB/,
    /Fri.*none came/,
    /Sat.*1\.8 MB/,
    /Sun.*1\.8 MB/,
    /Mon.*failed/,
  ]);
  await expect(backups.getByRole('row', { name: /hello/ })).toContainText('not everywhere');
  expect(asked).toHaveLength(1);
});

test('shows the deploys and the backups of a project', async ({ page }) => {
  await open(page, DAYS.jobs);
  const hello = project(page, 'hello');
  await hello.locator('summary').click();

  const rows = hello.getByRole('table', { name: 'Last deploys of hello' }).getByRole('row');
  // With the heading, and without the time that its site came back.
  await expect(rows).toHaveCount(11);
  await expect(rows.filter({ hasText: 'failed' })).toContainText('it did not answer /health');
  await expect(hello.getByText('back', { exact: true })).toHaveCount(0);
  // The night was made and tested, and is not in every place.
  await expect(hello.getByRole('list', { name: 'The last seven nights of hello' })).toContainText(
    'failed',
  );
});

test('keeps the history that it has, and gets the next one after a fault', async ({ page }) => {
  await page.clock.install();
  await open(page, DAYS.jobs);
  const bot = job(page, 'Update bot');
  await bot.locator('summary').click();
  await expect(bot.getByRole('link', { name: 'its run' })).toHaveCount(2);

  // The clock is not real and the requests are, so it waits for each of them.
  const goOnUntil = (isSo: () => Promise<boolean>) =>
    expect(async () => {
      await page.clock.runFor(5000);
      expect(await isSo()).toBe(true);
    }).toPass({ intervals: [50], timeout: 10_000 });
  let isAway = true;
  let failed = 0;
  await page.route('**/api/history?*', (route) => {
    if (!isAway) return route.fulfill({ json: { facts: [] } });
    failed += 1;
    return route.fulfill({ status: 503, json: {} });
  });
  await goOnUntil(async () => failed === 2);
  await expect(bot.getByRole('link', { name: 'its run' })).toHaveCount(2);
  isAway = false;
  await goOnUntil(() => bot.getByText('Nothing of it is kept.').isVisible());
});

test('says that a history did not come, and asks again only at a click', async ({ page }) => {
  await page.clock.install();
  await open(page, DAYS.jobs);
  let asked = 0;
  await page.route('**/api/history?*', (route) => {
    asked += 1;
    return route.fulfill({ status: 503, json: {} });
  });
  const bot = job(page, 'Update bot');
  await bot.locator('summary').click();
  // It tries once more by itself.
  await expect(async () => {
    await page.clock.runFor(1000);
    expect(await bot.getByText('Its history did not come.').isVisible()).toBe(true);
  }).toPass({ intervals: [50], timeout: 10_000 });
  expect(asked).toBe(2);
  await page.clock.runFor(120_000);
  expect(asked).toBe(2);

  await page.unroute('**/api/history?*');
  await page.route('**/api/history?*', (route) =>
    route.fulfill({ json: historyOf('gg.vyoh.update-bot', 'vyoh-updates') }),
  );
  await bot.getByRole('button', { name: 'Try again' }).click();
  await expect(bot.getByRole('link', { name: 'its run' }).first()).toBeVisible();
});

test('says on a good day that nothing needs the owner', async ({ page }) => {
  await open(page, DAYS.good);

  await expect(headline(page)).toHaveText('Nothing needs you');
  await expect(page).toHaveTitle('Nothing needs you · console');
  await expect(server(page, 'vyoh')).toContainText('132 GB');
  await expect(server(page, 'vyoh')).toContainText('of 503 GB');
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
    'Container artifacts/app stopped on vyoh-argus',
    'The certificate of argus.vyoh.gg was not renewed',
    'No message for this',
  ]) {
    await expect(problems).toContainText(text);
  }
  await problems.getByText('were over before you were told').click();
  await expect(problems.getByText('26 Dec 14:42')).toBeVisible();
  await expect(problems.getByText('Container pulse/app stopped on vyoh-argus')).toBeVisible();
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

const slider = (page: Page) => page.getByRole('slider', { name: 'Moment on every graph' });

async function goBackThreeSteps(page: Page): Promise<void> {
  // Until the numbers are there it is disabled, and takes no focus and no keys.
  await expect(slider(page)).toBeEnabled();
  await slider(page).focus();
  for (let step = 0; step < 3; step += 1) await page.keyboard.press('ArrowLeft');
}

test('shows one moment on all graphs, and goes back to now', async ({ page, isMobile }) => {
  await open(page, DAYS.good);
  const memory = project(page, 'hello').locator('summary');
  await expect(slider(page)).toHaveAttribute('aria-valuetext', 'Now');
  await expect(memory).toContainText('109 MB');
  const back = page.getByRole('button', { name: 'Back to now' });
  await expect(back).toBeHidden();

  await goBackThreeSteps(page);
  await expect(slider(page)).toHaveAttribute('aria-valuetext', 'Mon 28 Dec 19:10 to 19:20');
  const { graphs } = numbersOf('day');
  const then = graphs?.projects.find(({ name }) => name === 'hello')?.memoryUsedBytes[141] ?? 0;
  await expect(memory).toContainText(`${Math.round(then / 1024 ** 2)} MB`);

  // The button goes, so who came with the keyboard gets another place.
  if (isMobile) return back.tap();
  await back.focus();
  await page.keyboard.press('Enter');
  await expect(slider(page)).toHaveAttribute('aria-valuetext', 'Now');
  await expect(slider(page)).toBeFocused();
  await expect(memory).toContainText('109 MB');
});

test('has the period in its address, and asks only for what it shows', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (request) => {
    const { pathname, search } = new URL(request.url());
    if (pathname === '/api/numbers') asked.push(search);
  });
  await open(page, DAYS.good, {}, '?period=week');
  const graph = server(page, 'vyoh').getByRole('img', { name: /^Processor/ });
  await expect(graph).toHaveAccessibleName(/the last 7 days/);
  await expect(page.getByRole('radio', { name: 'Week' })).toBeChecked();

  await page.getByRole('radio', { name: 'Month' }).check();
  await expect(graph).toHaveAccessibleName(/the last 30 days/);
  await expect(page).toHaveURL('/?period=month');
  expect(asked).toEqual(['?period=week', '?period=month']);

  await page.getByRole('radio', { name: 'Day' }).check();
  await expect(page).toHaveURL('/');
});

test('says once that the numbers do not answer, and keeps the rest', async ({ page }) => {
  await open(page, DAYS.jobs, { trouble: 'no-answer', isEmpty: true });
  await expect(page.getByText('The numbers over time do not answer just now.')).toHaveCount(1);
  await expect(slider(page)).toBeDisabled();
  const vyoh = server(page, 'vyoh');
  await expect(vyoh).toContainText('6.4 GB');
  await expect(vyoh.getByRole('img', { name: /^Processor/ })).toHaveAccessibleName(/no numbers$/);
  // Pulse itself knows of the deploys, the outages and the nights.
  await expect(project(page, 'hello').getByTitle('Deploy 22, 28 Dec 10:42')).toBeAttached();
  await expect(site(page, 'sonarr.vyoh.gg').getByTitle(/^Down for 6 min/)).toBeAttached();
  const backups = page.getByRole('region', { name: 'Backups', exact: true });
  const nights = backups.getByRole('list', { name: 'The last 14 nights' });
  await expect(nights.first().getByRole('listitem')).toHaveCount(14);

  await open(page, DAYS.good, { trouble: 'no-answer' });
  await expect(page.getByText('The graphs are of 19:28.')).toBeVisible();
  await answer(page, DAYS.good);
  await page.route('**/api/numbers?*', (route) =>
    route.fulfill({ json: { ...numbersOf('day'), disks: null } }),
  );
  await page.goto('/');
  await expect(page.getByText('The disks of the last 30 days do not answer')).toBeVisible();
  await open(page, DAYS.good, { since: 5 * 3_600_000 });
  await expect(page.getByText('Measured since 14:42.')).toBeVisible();
});

test('ends the graphs of a silent server, and makes old ones pale', async ({ page }) => {
  await open(page, DAYS.bad, { silent: { server: 'vyoh', ms: 71 * 60_000 } });
  const tile = (name: string) =>
    server(page, name)
      .locator('p', { hasText: /^Processor/ })
      .first();
  const graph = (name: string) => server(page, name).getByRole('img', { name: /^Processor/ });
  await expect(tile('vyoh')).toHaveText('Processor–');
  await expect(graph('vyoh').locator('.ui-lines-gap')).toBeAttached();
  await expect(graph('vyoh')).toHaveCSS('opacity', '0.5');
  await expect(tile('vyoh-argus')).toHaveText('Processor6.2%');
  await expect(graph('vyoh-argus').locator('.ui-lines-gap')).toHaveCount(0);
  await expect(graph('vyoh-argus')).toHaveCSS('opacity', '1');

  await open(page, DAYS.away);
  await expect(graph('vyoh-argus')).toHaveCSS('opacity', '0.5');
});

test('calls no night missing that came after the last answer', async ({ page }) => {
  await answer(page, DAYS.jobs);
  const old = new Date(NOW.getTime() - 48 * 3_600_000).toISOString();
  const runs = runsOf().runs?.filter(({ time }) => time < old) ?? [];
  await page.route('**/api/runs', (route) =>
    route.fulfill({ json: { trouble: 'unexpected', answeredAt: old, runs } }),
  );
  await page.goto('/');
  const backups = page.getByRole('region', { name: 'Backups', exact: true });
  await expect(backups).toContainText('as of 26 Dec 19:42');
  // Newer deploys are not known then, so nothing counts them.
  const hello = project(page, 'hello').locator('summary').getByRole('img');
  await expect(hello).toHaveAccessibleName(/highest \d+ MB of 512 MB$/);
  // The one that really is missing, and no other.
  await expect(backups.getByText('none came')).toHaveCount(1);
});

test('keeps what has the focus out from under the clock', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A phone has no key for it.');
  // With a line below the slider, which makes the clock higher and comes with the numbers.
  await open(page, DAYS.jobs, { since: 5 * 3_600_000 });
  await expect(page.getByText('Measured since')).toBeVisible();
  await page.locator('summary').last().focus();
  const clock = page.locator('.clock');
  for (let press = 0; press < 40; press += 1) {
    await page.keyboard.press('Shift+Tab');
    const top = await page.evaluate(() => document.activeElement?.getBoundingClientRect().top ?? 0);
    const isInClock = await clock.evaluate((bar) => bar.contains(document.activeElement));
    if (isInClock) break;
    const bar = await clock.boundingBox();
    expect(top).toBeGreaterThanOrEqual((bar?.y ?? 0) + (bar?.height ?? 0) - 1);
  }
});

test('brings the graph that belongs to a problem', async ({ page }) => {
  await open(page, DAYS.bad);
  await expect(
    page.getByRole('img', { name: /^Memory of artifacts\/app, .* of 256 MB, highest 256 MB$/ }),
  ).toBeVisible();

  await open(page, DAYS.fillsUp);
  const problem = page.getByRole('region', { name: '1 thing needs you' });
  await expect(problem).toContainText('The disk of vyoh-argus fills up');
  await expect(problem.getByRole('img', { name: /^Disk of vyoh-argus/ })).toBeVisible();
  await expect(server(page, 'vyoh-argus')).toContainText('Copies refused in about 6 days');
  await expect(server(page, 'vyoh')).toContainText('More than a year left');
});

test('gives each kind of site its icon, by the id of its group', async ({ page }) => {
  const { sites } = DAYS.good;
  if (!sites) throw new Error('This day has sites.');
  const renamed = sites.groups.map((group) => ({ ...group, name: `Called ${group.id}` }));
  const [first, ...rest] = sites.sites;
  if (!first) throw new Error('This day has a site.');
  const news = [{ ...first, group: 'new' }, ...rest];
  await open(page, { ...DAYS.good, sites: { ...sites, groups: renamed, sites: news } });

  const icon = (name: string) =>
    page.getByRole('region', { name, exact: true }).locator('h3 .ui-icon path');
  await expect(icon('Called sites')).toHaveAttribute('d', globeIcon);
  await expect(icon('Called services')).toHaveAttribute('d', plugIcon);
  await expect(icon('Called media')).toHaveAttribute('d', clapperboardIcon);
  await expect(page.getByRole('region', { name: 'Others', exact: true })).toBeVisible();
  await expect(icon('Others')).toHaveCount(0);
});

test('gives an icon to the graphs of a server, the containers of a project and the backups', async ({
  page,
}) => {
  await open(page, DAYS.jobs);
  await openRows(page);
  const drawn = (within: Locator) =>
    within.locator('.ui-icon path').evaluateAll((all) => all.map((path) => path.getAttribute('d')));

  // The other containers have none, and the last is the arrow of its link.
  expect(await drawn(server(page, 'vyoh'))).toEqual([
    cpuIcon,
    memoryStickIcon,
    arrowDownUpIcon,
    hardDriveIcon,
    arrowUpRightIcon,
  ]);
  const container = (name: string) =>
    project(page, 'hello')
      .getByRole('listitem')
      .filter({ has: page.getByText(name, { exact: true }) });
  expect(await drawn(container('app'))).toEqual([boxIcon]);
  expect(await drawn(container('database'))).toEqual([databaseIcon]);
  const backups = page.getByRole('region', { name: 'Backups', exact: true });
  expect(await drawn(backups)).toEqual([databaseBackupIcon]);
});

test('keeps the arrow of a link beside its last letters, also when the link breaks', async ({
  page,
}) => {
  await open(page, DAYS.strange);
  await openRows(page);
  const link = page.getByRole('link', { name: /^Open a-project-with-a-very-long-name/ }).first();
  const seen = await link.evaluate((element) => {
    const arrow = element.querySelector('.ui-icon');
    const letters = arrow?.previousSibling;
    if (!arrow || !letters) throw new Error('This link has no arrow after its words.');
    const box = element.parentElement as HTMLElement;
    const words = document.createRange();
    words.selectNode(letters);
    const middle = ({ top, bottom }: DOMRect) => (top + bottom) / 2;
    // One of these widths has room for the words and not for the arrow.
    return Array.from({ length: 400 }, (_, at) => {
      box.style.width = `${at + 60}px`;
      return {
        away: Math.abs(
          middle(arrow.getBoundingClientRect()) - middle(words.getBoundingClientRect()),
        ),
        over: element.getBoundingClientRect().right - box.getBoundingClientRect().right,
      };
    });
  });
  expect(Math.max(...seen.map(({ away }) => away))).toBeLessThan(6);
  expect(Math.max(...seen.map(({ over }) => over))).toBeLessThanOrEqual(1);
});

test('leaves no hole in the card of a server with few containers', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The cards stand below each other there.');
  await open(page, DAYS.good);
  const others = (name: string) =>
    server(page, name).locator('details').filter({ hasText: 'other containers' });
  /** How far its list is below the words of its last graph. */
  const roomAbove = async (name: string) => {
    const words = await server(page, name)
      .getByText(/a year left/)
      .boundingBox();
    const list = await others(name).boundingBox();
    return (list?.y ?? 0) - (words?.y ?? 0) - (words?.height ?? 0);
  };
  for (const opens of [[], ['vyoh'], ['vyoh-argus']]) {
    for (const name of opens) await others(name).locator('summary').click();
    expect(await roomAbove('vyoh')).toBeLessThan(24);
    expect(await roomAbove('vyoh-argus')).toBeLessThan(24);
  }
});

const inTimeline = '?view=timeline';
const lane = (page: Page, region: string, name: string) =>
  page
    .getByRole('region', { name: region })
    .locator('details')
    .filter({ has: page.locator(':scope > summary', { hasText: name }) });

test('keeps the period and the moment when the view changes', async ({ page }) => {
  await open(page, DAYS.jobs, {}, '?period=week');
  await goBackThreeSteps(page);
  const then = 'Mon 28 Dec 16:00 to 17:00';
  await expect(slider(page)).toHaveAttribute('aria-valuetext', then);

  await page.getByRole('radio', { name: 'Timeline' }).check();
  await expect(page).toHaveURL('/?period=week&view=timeline');
  await expect(page.getByRole('region', { name: 'Room and backups' })).toBeVisible();
  await expect(slider(page)).toHaveAttribute('aria-valuetext', then);
  await expect(page.getByRole('radio', { name: 'Week' })).toBeChecked();

  // Another period keeps the view.
  await page.getByRole('radio', { name: 'Month' }).check();
  await expect(page).toHaveURL('/?period=month&view=timeline');
  await page.getByRole('radio', { name: 'Overview' }).check();
  await expect(page).toHaveURL('/?period=month&view=overview');
  await expect(page.getByRole('region', { name: 'Sites and backups' })).toBeVisible();
});

test('opens with the view of last time, and with the one in the address before that', async ({
  page,
}) => {
  const isShown = (name: string) =>
    expect(page.getByRole('radio', { name, exact: true })).toBeChecked();
  await open(page, DAYS.good);
  await isShown('Overview');
  await expect(page).toHaveURL('/');

  await page.getByRole('radio', { name: 'Timeline' }).check();
  await page.goto('/?period=week');
  await isShown('Timeline');
  await expect(page).toHaveURL('/?period=week&view=timeline');

  await page.goto('/?view=overview');
  await isShown('Overview');
  await page.goto('/');
  await isShown('Overview');
});

test('opens with Overview when the browser keeps nothing', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get: () => {
        throw new DOMException('It is not allowed.', 'SecurityError');
      },
    });
  });
  await open(page, DAYS.good);
  await expect(page.getByRole('radio', { name: 'Overview' })).toBeChecked();
  await page.getByRole('radio', { name: 'Timeline' }).check();
  await expect(page.getByRole('region', { name: 'Room and backups' })).toBeVisible();
});

test('does not say of a job that it did not run when nobody knows', async ({ page }) => {
  await answer(page, DAYS.jobs);
  const old = new Date(NOW.getTime() - 48 * 3_600_000).toISOString();
  const runs = runsOf().runs?.filter(({ time }) => time < old) ?? [];
  await page.route('**/api/runs', (route) =>
    route.fulfill({ json: { trouble: 'unexpected', answeredAt: old, runs } }),
  );
  await page.goto(`/${inTimeline}&period=week`);
  const graph = lane(page, 'Jobs', 'Update bot').locator('summary').getByRole('img');
  await expect(graph).toHaveAccessibleName(/ran 5 times, not known since 26 Dec 19:42$/);
  await expect(graph.locator('.ui-lines-gap')).toBeAttached();
});

test('shows what runs every hour in Overview, and not in Timeline', async ({ page }) => {
  const { state } = DAYS.jobs;
  const signals = state?.signals.map((one) =>
    one.source === 'update-bot'
      ? { ...one, source: 'prism', type: 'gg.vyoh.collecting', subject: 'prism' }
      : one,
  );
  await open(page, { ...DAYS.jobs, state: state && { ...state, signals: signals ?? [] } });
  await expect(job(page, 'Collecting of Prism')).toBeVisible();
  await page.getByRole('radio', { name: 'Timeline' }).check();
  await expect(lane(page, 'Jobs', 'System updates of vyoh')).toBeVisible();
  await expect(page.getByText('Collecting of Prism')).toHaveCount(0);
});

test('has every time in Timeline right below the slider', async ({ page }) => {
  await open(page, DAYS.jobs, {}, inTimeline);
  await openRows(page);
  const isIn = (await slider(page).boundingBox()) ?? { x: 0, width: 0 };
  // The slider reaches 5 px beside the graphs, for its thumb.
  const [left, right] = [isIn.x + 5, isIn.x + isIn.width - 5];
  const graphs = page.locator('.ui-lines:not(.ui-lines-apart)');
  // Three for each server, and one or more for each project, job and site.
  expect(await graphs.count()).toBeGreaterThan(40);
  for (const graph of await graphs.all()) {
    const box = await graph.boundingBox();
    expect(Math.abs((box?.x ?? 0) - left)).toBeLessThan(1);
    expect(Math.abs((box?.x ?? 0) + (box?.width ?? 0) - right)).toBeLessThan(1);
  }
});

test('shows in Timeline each run of a job, in the shape of how it went', async ({ page }) => {
  await open(page, DAYS.jobs, {}, `${inTimeline}&period=week`);
  const bot = lane(page, 'Jobs', 'Update bot');
  const graph = bot.locator('summary').getByRole('img');
  await expect(graph).toHaveAccessibleName('Update bot, the last 7 days: ran 7 times, 1 failed');
  await expect(graph.getByTitle('27 Dec 05:42: failed')).toHaveClass(/ui-lines-danger/);
  await expect(
    lane(page, 'Jobs', 'Restart of vyoh').getByTitle('28 Dec 09:42: waits for too long'),
  ).toHaveClass(/ui-lines-warning/);

  await bot.locator('summary').click();
  await expect(bot.getByRole('link', { name: 'its run' })).toHaveCount(2);
});

test('opens a group of sites in Timeline, and a site in it', async ({ page }) => {
  await open(page, DAYS.bad, {}, inTimeline);
  const region = 'Sites, how fast they answer';
  const group = lane(page, region, 'Sites and apps').first();
  await expect(group.locator('summary').getByRole('img')).toHaveAccessibleName(
    /^Average answer time of Sites and apps, the last 24 hours: \d+ ms, highest \d+ ms, down once$/,
  );
  await group.locator('summary').click();
  const down = lane(page, region, 'artifacts.vyoh.gg').last();
  await expect(down.locator('summary')).toContainText('down');
  await down.locator('summary').click();
  await expect(down.getByText('Down since 19:39: it answered 502')).toBeVisible();
});

test('shows on the map what runs where, and what is left', async ({ page }) => {
  await open(page, DAYS.bad, {}, inTimeline);
  const argus = page.getByRole('region', { name: 'What fits on vyoh-argus' });
  await expect(argus).toHaveCount(0);
  await page.locator('summary', { hasText: 'What runs where' }).click();
  await expect(argus.getByRole('listitem').filter({ hasText: 'Not given out' })).toContainText(
    '4.8 GB',
  );
  await expect(argus.getByTitle('pulse: 135 MB of 512 MB')).toBeVisible();
  await expect(argus).toContainText('More than half a year left');
  await expect(page.getByRole('region', { name: 'What fits on vyoh', exact: true })).toContainText(
    /The smallest: .*Without a limit, so they can use what is not given out: .*ddragon\/web \(12 MB\)/,
  );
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

test('lets every age go on between two answers', async ({ page }) => {
  await page.clock.install();
  await open(page, DAYS.good);
  await expect(page.getByText('Pulse looked 8 s ago.')).toBeVisible();
  await page.route('**/api/state', () => {});
  await page.clock.runFor(10_000);
  await expect(page.getByText(/Pulse looked 1[89] s ago\./)).toBeVisible();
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
  const row = server(page, 'vyoh').locator('summary').first();
  await row.focus();
  await row.press('Enter');
  await expect(server(page, 'vyoh').getByText('engram-prod/api')).toBeVisible();

  if (!isMobile) return;
  for (const search of ['', inTimeline]) {
    await open(page, DAYS.bad, {}, search);
    await openRows(page);
    const targets = page.locator('main a, summary, fieldset label');
    for (const target of await targets.all()) {
      expect((await target.boundingBox())?.height).toBeGreaterThanOrEqual(43.5);
    }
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
