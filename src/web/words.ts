import type { Problem, Signal } from '../contract/state.ts';
import type { Mark, Status } from './model.ts';

export const REPORT = 'gg.vyoh.server';
export const DEPLOY = 'gg.vyoh.deploy';
export const CONTAINER = 'gg.vyoh.container';
const SITE = 'gg.vyoh.site';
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
export function wordsOf(problem: Problem, signal: Signal | undefined): Words {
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
      return say('late', first?.type === DEPLOY ? `The deploy of ${name}` : name, 'is late');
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
      return say('broken', `Every site of the group ${name}`, 'is down');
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
