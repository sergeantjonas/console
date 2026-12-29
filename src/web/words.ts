import type { Sites } from '../contract/sites.ts';
import type { Problem, Signal } from '../contract/state.ts';
import type { Mark, Status } from './model.ts';

export const REPORT = 'gg.vyoh.server';
export const DEPLOY = 'gg.vyoh.deploy';
export const CONTAINER = 'gg.vyoh.container';
export const SITE = 'gg.vyoh.site';
export const CERTIFICATE = 'gg.vyoh.certificate';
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
      return say('late', first ? nameOf(first) : name, 'is late');
    }
    case 'server-down':
      return say('broken', `Server ${name}`, 'is down', 'None of its sites answers either.');
    case 'deployer-silent':
      return say('late', `The deployer of ${name}`, 'is silent', 'The server itself still runs.');
    case 'server-silent':
      return say('late', `Server ${name}`, 'is silent', 'It can be down, or only its deployer.');
    case 'sites-down':
      return say('broken', `Every site on ${name}`, 'is down', 'The server itself still reports.');
    case 'group-down':
      return say(
        'broken',
        `Every site of ${groups.find(({ id }) => id === name)?.name ?? `the group ${name}`}`,
        'is down',
      );
    case 'nothing-arrives':
      return say('broken', 'Pulse', 'hears no server', 'It does reach other sites.');
    case 'cut-off':
      return say('broken', 'Pulse', 'is cut off', 'It reaches nothing outside its server.');
    case 'checks-late':
      return say('late', 'Pulse', 'does not check the sites');
    case 'database-without-backup':
      return say('broken', `The database ${name}`, 'has no backup');
    case 'pulse-was-away':
      return say('late', 'Pulse', 'was away', missing);
    case 'pulse-was-cut-off':
      return say('late', 'Pulse', 'was cut off', missing);
    case 'pulse-was-restored':
      return say('late', 'The database of pulse', 'was restored', missing);
    case 'nothing-arrived':
      return say('late', 'Something', 'still did not report');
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
    case CONTAINER:
      return say('broken', name, 'does not stay up');
    case SITE:
      return say('broken', name, 'is down');
    case 'gg.vyoh.backups':
      return say('broken', `The backups of ${name}`, 'failed');
    case 'gg.vyoh.copies':
      return say('broken', `The copies on ${name}`, 'are not all there');
    case 'gg.vyoh.drill':
      return say('broken', `The copies at ${name}`, 'cannot all be used');
    case 'gg.vyoh.system-updates':
      return say('broken', `Server ${name}`, 'does not get its system updates');
    case 'gg.vyoh.restart':
      return say('late', `Server ${name}`, 'has to be restarted');
    case 'gg.vyoh.update-bot':
      return say('broken', 'The update bot', 'failed');
    case WAY_OUT:
      return say('broken', first.source, `cannot reach ${name}`);
    case REPORT:
      return isClockWrong
        ? say('broken', `Server ${name}`, 'has a wrong clock')
        : say('broken', `Server ${name}`, 'has a problem');
    default:
      return say('broken', name, 'failed');
  }
}

type Part = Problem['parts'][number];

const NAMES: Record<string, (subject: string, source: string) => string> = {
  [REPORT]: (server) => `Server ${server}`,
  [DEPLOY]: (project) => `The deploy of ${project}`,
  'gg.vyoh.restore': (project) => `The restore of ${project}`,
  'gg.vyoh.backups': (server) => `The backups of ${server}`,
  'gg.vyoh.copies': (server) => `The copies on ${server}`,
  'gg.vyoh.drill': (place) => `The test of the copies at ${place}`,
  'gg.vyoh.system-updates': (server) => `The system updates of ${server}`,
  'gg.vyoh.restart': (server) => `The look for a restart of ${server}`,
  'gg.vyoh.update-bot': () => 'The update bot',
  [WAY_OUT]: (way, source) => `The way of ${source} to ${way}`,
};
/** One source and server can have more than one signal, so the subject alone says too little. */
const nameOf = ({ source, type, subject }: Part): string =>
  subject === null ? source : (NAMES[type]?.(subject, source) ?? subject);

const list = (parts: Part[]) =>
  [...new Set(parts.map(nameOf))]
    .map((name, at) => (at === 0 ? name : name.replace(/^The /, 'the ')))
    .join(', ');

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
    some.length > 0 ? [`${words}: ${list(some)}`] : [];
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
