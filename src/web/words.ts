import { en, size } from '@vyoh/server/dates';
import type { Sites } from '../contract/sites.ts';
import type { Problem, Signal } from '../contract/state.ts';
import type { Mark, Status } from './model.ts';
import { bytesOf, copiesIn } from './nights.ts';

export const REPORT = 'gg.vyoh.server';
export const DEPLOY = 'gg.vyoh.deploy';
export const CONTAINER = 'gg.vyoh.container';
export const SITE = 'gg.vyoh.site';
export const CERTIFICATE = 'gg.vyoh.certificate';
export const BACKUPS = 'gg.vyoh.backups';
export const RESTART = 'gg.vyoh.restart';
export const DISK = 'gg.vyoh.disk';
export const COLLECTOR = 'gg.vyoh.collector';
export const RESTORE = 'gg.vyoh.restore';
export const COLLECTING = 'gg.vyoh.collecting';
const COPIES = 'gg.vyoh.copies';
const DRILL = 'gg.vyoh.drill';
const SYSTEM_UPDATES = 'gg.vyoh.system-updates';
const UPDATE_BOT = 'gg.vyoh.update-bot';
const WAY_OUT = 'gg.vyoh.way-out';

type Words = { status: Status; title: string; text?: string };

/** The title and the word of the state read as one sentence. */
const say = (mark: Mark, title: string, word: string, text?: string): Words => ({
  status: { mark, word },
  title,
  ...(text !== undefined && { text }),
});

/**
 * What a problem is called here. A kind that is not in this list is shown by its own
 * name and its subject, because pulse can bring a new one at any time.
 */
export function wordsOf(
  problem: Problem,
  signal: Signal | undefined,
  groups: Sites['groups'] = [],
): Words {
  const { kind, subject, server, parts } = problem;
  const [first] = parts;
  const name = subject ?? first?.subject ?? first?.source ?? server ?? 'Something';
  const missing = 'What was reported in that time can be missing.';
  switch (kind) {
    case 'failed':
      return wordsOfFailed(name, first, signal?.why === 'clock');
    case 'late': {
      // Before it reported for the first time, its source is all that is known.
      if (first && first.subject === null) return say('late', first.source, 'never reported');
      if (!first) return say('late', name, 'is late');
      const [title, word] = LATE[first.type]?.(name, first.source) ?? [titleOf(first), 'is late'];
      return say('late', title, word);
    }
    case 'server-down':
      return say('broken', `Server ${name}`, 'is down', 'None of its sites answers either.');
    case 'deployer-silent':
      return say('late', `The deployer of ${name}`, 'is silent', 'The server itself still runs.');
    case 'server-silent':
      return say('late', `Server ${name}`, 'is silent', 'It can be down, or only its deployer.');
    case 'sites-down':
      return say('broken', `No site on ${name}`, 'answers', 'The server itself still reports.');
    case 'group-down':
      return say(
        'broken',
        `No site of the group ${groups.find(({ id }) => id === name)?.name ?? name}`,
        'answers',
      );
    case 'nothing-arrives':
      return say('broken', 'No server', 'reaches pulse', 'Pulse does reach other sites.');
    case 'cut-off':
      return say('broken', 'Pulse', `reaches nothing outside ${server ?? 'its server'}`);
    case 'checks-late':
      return say('late', 'Pulse', 'does not check the sites any more');
    case 'certificate-runs-out':
      return say('broken', `The certificate of ${name}`, 'was not renewed');
    case 'disk-fills-up':
      return say('late', `The disk of ${name}`, 'fills up');
    case 'database-without-backup':
      return say('broken', `The database ${name}${server ? ` on ${server}` : ''}`, 'has no backup');
    case 'pulse-was-away':
      return say('late', 'Pulse', 'was away', missing);
    case 'pulse-was-cut-off':
      return say('late', 'Pulse', 'was cut off', missing);
    case 'pulse-was-restored':
      return say('late', 'The database of pulse', 'was restored', missing);
    case 'nothing-arrived':
      return say('late', 'Some reports', 'are still missing');
    default:
      return say('broken', name, kind.replaceAll('-', ' '));
  }
}

function wordsOfFailed(
  name: string,
  first: Problem['parts'][number] | undefined,
  isClockWrong: boolean,
): Words {
  switch (first?.type) {
    case DEPLOY:
      return say('broken', `The deploy of ${name}`, 'failed');
    case RESTORE:
      return say('broken', `The restore of the database of ${name}`, 'failed');
    case CONTAINER:
      return say('broken', `Container ${containerOf(name)}`, 'stopped');
    case SITE:
      return say('broken', name, 'is down');
    case BACKUPS:
      return say('broken', `The nightly backups of ${name}`, 'failed');
    case COPIES:
      return say('broken', 'Something', `is wrong with the copies of backups on ${name}`);
    case DRILL:
      return say('broken', `The copies at ${name}`, 'cannot all be used');
    case SYSTEM_UPDATES:
      return say('broken', `Server ${name}`, 'does not get its system updates');
    case RESTART:
      return say('late', `Server ${name}`, 'has to be restarted');
    case UPDATE_BOT:
      return say('broken', 'The update bot', 'failed');
    case COLLECTING:
      return say('broken', 'Prism', 'could not collect every app');
    case WAY_OUT:
      return say('broken', first.source, `cannot use ${name}`);
    case COLLECTOR:
      return say('broken', `The collector of ${name}`, 'sends nothing');
    case REPORT:
      return isClockWrong
        ? say('broken', `The clock of ${name}`, 'is wrong')
        : say('broken', `Server ${name}`, 'has a problem');
    default:
      return say('broken', name, 'failed');
  }
}

/**
 * What a container is called, by the same rule as in the messages of pulse. Those of the
 * platform say the same twice: "platform_keycloak/keycloak" is "keycloak".
 */
export function containerOf(subject: string): string {
  const [project = subject, own] = subject.replace(/^platform_/, '').split('/');
  return own === undefined || own === project ? project : `${project}/${own}`;
}

/** What is said when one of these is late, where that says more than "is late". */
const LATE: Record<string, (subject: string, source: string) => [title: string, word: string]> = {
  [BACKUPS]: (server) => [`The nightly backups of ${server}`, 'are late'],
  [COPIES]: (server) => [`The copies of backups on ${server}`, 'were not checked'],
  [DRILL]: (place) => [`The copies at ${place}`, 'have to be tested again'],
  [SYSTEM_UPDATES]: (server) => [`The system updates of ${server}`, 'were not checked'],
  [UPDATE_BOT]: () => ['The update bot', 'did not run'],
  [COLLECTING]: () => ['Prism', 'did not collect the apps'],
};

type Part = Problem['parts'][number];

const NAMES: Record<string, (subject: string, source: string) => string> = {
  [REPORT]: (server) => `Server ${server}`,
  [DEPLOY]: (project) => `The deploy of ${project}`,
  [RESTORE]: (project) => `The restore of the database of ${project}`,
  [CONTAINER]: (container) => `Container ${containerOf(container)}`,
  [BACKUPS]: (server) => `The nightly backups of ${server}`,
  [COPIES]: (server) => `The copies of backups on ${server}`,
  [DRILL]: (place) => `The test of the copies at ${place}`,
  [SYSTEM_UPDATES]: (server) => `The system updates of ${server}`,
  [DISK]: (server) => `The disk of ${server}`,
  [COLLECTOR]: (server) => `The collector of ${server}`,
  [RESTART]: (server) => `The look for a restart of ${server}`,
  [UPDATE_BOT]: () => 'The update bot',
  [COLLECTING]: () => 'The collecting of Prism',
  [WAY_OUT]: (way, source) => `The look of ${source} at ${way}`,
};
/** One source and server can have more than one signal, so the subject alone says too little. */
const titleOf = ({ source, type, subject }: Part): string =>
  subject === null ? source : (NAMES[type]?.(subject, source) ?? subject);

/** All of them in one line, each once. */
export const listOf = (parts: Part[]) =>
  [...new Set(parts.map(titleOf))].map((name, at) =>
    at === 0 ? name : name.replace(/^(The|Container) /, (word) => word.toLowerCase()),
  );

/** These have no part that they are about: all of their parts count alike. */
export const ABOUT_MANY = new Set([
  'sites-down',
  'group-down',
  'nothing-arrives',
  'checks-late',
  'pulse-was-away',
  'pulse-was-cut-off',
  'pulse-was-restored',
  'nothing-arrived',
]);

/** What else a problem explains, each as a line under it. */
export function alsoOf({ kind, parts }: Problem, signals: Signal[]): string[] {
  const line = (words: string, some: Part[]) =>
    some.length > 0 ? [`${words}: ${listOf(some).join(', ')}`] : [];
  // Pulse does not check the sites then, so they are not down.
  if (kind === 'checks-late') return [];
  if (/^pulse-was-|^nothing-arrived$/.test(kind)) return line('Still to report', parts);
  const isAll = ABOUT_MANY.has(kind);
  const others = isAll ? parts : parts.slice(1);
  if (kind === 'certificate-runs-out') return line('Also for', others);
  const isSite = ({ type }: Part) => type === SITE;
  // One stays a part of its problem while nobody can look at it.
  const isDown = (part: Part) =>
    signals.find((one) => one.type === SITE && one.subject === part.subject)?.state === 'failed';
  const sites = others.filter(isSite);
  const [silent, down, also] = isAll ? ['Silent', 'Down', 'Also'] : ['Also', 'Also down', 'Also'];
  return [
    ...line(
      kind === 'nothing-arrives' ? silent : also,
      others.filter((one) => !isSite(one)),
    ),
    ...line(down, sites.filter(isDown)),
    ...line(
      'Not known now',
      sites.filter((one) => !isDown(one)),
    ),
  ];
}

/** Which kind of history it has: nights with databases, one look at them, or plain results. */
export type JobKind = 'nights' | 'copies' | 'results';
type Job = { order: number; kind: JobKind; title: string; result: string | null };

/** What a job is called in its row, and what came out of it the last time. */
export function jobOf({ source, type, subject, server, fact }: Signal): Job {
  const what = subject ?? server ?? source;
  const data = fact?.data;
  const copies = fact ? copiesIn(fact) : [];
  const count = copies.length === 1 ? '1 database' : `${copies.length} databases`;
  const databases = fact && `${count}, ${size(bytesOf(copies), en)}`;
  switch (type) {
    case BACKUPS:
      return { order: 1, kind: 'nights', title: `Backups of ${what}`, result: databases };
    case COPIES:
      return { order: 2, kind: 'nights', title: `Copies on ${what}`, result: databases };
    case DRILL: {
      const title = `Test of the copies at ${subject ?? 'Backblaze'}`;
      return { order: 3, kind: 'copies', title, result: databases };
    }
    case SYSTEM_UPDATES:
      return { order: 4, kind: 'results', title: `System updates of ${what}`, result: null };
    case RESTART: {
      const result = data && (data.waitsSince ? 'one waits' : 'none waits');
      return { order: 5, kind: 'results', title: `Restart of ${what}`, result: result ?? null };
    }
    case UPDATE_BOT:
      return { order: 6, kind: 'results', title: 'Update bot', result: null };
    case WAY_OUT:
      return { order: 7, kind: 'results', title: `${source} reaches ${what}`, result: null };
    case RESTORE:
      return { order: 8, kind: 'results', title: `Restore of ${what}`, result: null };
    case COLLECTING:
      return { order: 9, kind: 'results', title: 'Collecting of Prism', result: null };
    default:
      return { order: 10, kind: 'results', title: what, result: null };
  }
}
