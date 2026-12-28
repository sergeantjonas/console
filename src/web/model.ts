import type { Answer, Problem, Signal, Trouble } from '../contract/state.ts';
import { CONTAINER, DEPLOY, REPORT, wordsOf } from './words.ts';

/** Each has a shape of its own beside its word. */
export type Mark = 'fine' | 'late' | 'broken' | 'unknown';
export type Status = { mark: Mark; word: string };

/** Pulse works it out every 15 seconds, so after this it has stopped. */
const LONGEST_WITHOUT_ROUND = 2 * 60 * 1000;

type Rec = Record<string, unknown>;
const isRec = (value: unknown): value is Rec => typeof value === 'object' && value !== null;
const recs = (value: unknown): Rec[] => (Array.isArray(value) ? value.filter(isRec) : []);
const num = (value: unknown) => (typeof value === 'number' ? value : null);
const time = (value: unknown) =>
  typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? value : null;
const str = (value: unknown) => (typeof value === 'string' && value !== '' ? value : null);

export type Amount = { used: number; total: number };
export type ContainerView = {
  name: string;
  /** Only when it is not just running. Without a shape when pulse says nothing about it. */
  status: { mark: Mark | null; word: string } | null;
  memory: number | null;
  limit: number | null;
};
export type ServerView = {
  name: string;
  status: Status;
  heardAt: string | null;
  disk: Amount | null;
  memory: Amount | null;
  others: ContainerView[];
};
type Version = { deployNumber: number; commit: string };
export type ProjectView = {
  name: string;
  address: string | null;
  server: string;
  status: Status;
  live: (Version & { since: string | null }) | null;
  /** Only when it is another one than what is live. */
  wanted: Version | null;
  heldSince: string | null;
  containers: ContainerView[];
};
export type ProblemView = {
  id: string;
  status: Status;
  title: string;
  text: string | null;
  server: string | null;
  since: string;
  until: string | null;
  told: string | null;
};
/** Beside what is wrong with pulse: it did no round, or this page heard nothing itself. */
export type Doubt = Trouble | 'stopped' | 'no-console' | 'asking';
export type View = {
  /** Why nothing here can be trusted, or null. */
  doubt: Doubt | null;
  /** When what is on the page was true. */
  asOf: string | null;
  problems: ProblemView[];
  missed: ProblemView[];
  servers: ServerView[];
  projects: ProjectView[];
  /** What is late or failed, while pulse waits before it calls that a problem. */
  unsettled: string[];
  /** What pulse itself calls unknown. */
  unknown: number;
};

const WORST: Mark[] = ['broken', 'late', 'unknown', 'fine'];
const worst = (all: Status[]): Status | undefined =>
  WORST.flatMap((mark) => all.find((one) => one.mark === mark) ?? [])[0];

export function viewOf(answer: Answer | undefined, ofPage: Doubt | null): View {
  const state = answer?.state;
  const own = ofPage ?? answer?.trouble ?? null;
  if (!answer || !state) {
    const nothing = {
      problems: [],
      missed: [],
      servers: [],
      projects: [],
      unsettled: [],
      unknown: 0,
    };
    return { doubt: own ?? 'no-answer', asOf: null, ...nothing };
  }
  const { lastRoundAt, signals } = state;
  // By the clocks of the servers. How long ago the page asked is another matter.
  const looksUntil = lastRoundAt ? Date.parse(lastRoundAt) + LONGEST_WITHOUT_ROUND : 0;
  const isStopped = looksUntil < Date.parse(answer.answeredAt ?? answer.now);
  const doubt = own ?? (isStopped ? 'stopped' : null);
  const reports = signals.filter(({ type }) => type === REPORT);
  return {
    doubt,
    asOf: lastRoundAt,
    problems: state.problems.map((one) => problemOf(one, signals, one.message)),
    missed: state.missed.map((one) => problemOf(one, signals, null, one.closedAt)),
    servers: reports.map((report) => serverOf(report, signals, doubt !== null)),
    projects: reports
      .flatMap((report) => projectsOf(report, signals, doubt !== null))
      .sort((one, other) => one.name.localeCompare(other.name)),
    unsettled: [
      ...new Set(
        signals
          .filter((one) => one.state === 'late' || one.state === 'failed')
          .map(({ subject, source }) => subject ?? source),
      ),
    ],
    unknown: signals.filter((one) => one.state === 'unknown').length,
  };
}

const UNKNOWN: Status = { mark: 'unknown', word: 'Unknown' };

function serverOf(report: Signal, signals: Signal[], isDoubtful: boolean): ServerView {
  const { fact, subject, source } = report;
  const data = fact?.data ?? {};
  const disk = isRec(data.disk) ? data.disk : {};
  const memory = isRec(data.memory) ? data.memory : {};
  const projects = recs(data.projects).map(({ name }) => name);
  const isLost = isDoubtful || report.state === 'late' || report.state === 'unknown';
  return {
    name: subject ?? report.server ?? source,
    status: isDoubtful ? UNKNOWN : statusOfReport(report),
    heardAt: fact?.receivedAt ?? null,
    disk: amountOf(num(disk.free), num(disk.total)),
    memory: amountOf(num(memory.available), num(memory.total)),
    others: recs(data.containers)
      .filter(({ name }) => !projects.includes(str(name)?.split('/')[0]))
      .map((one) => containerOf(one, report, signals, isLost, str(one.name) ?? '?')),
  };
}

function statusOfReport({ state, why }: Signal): Status {
  if (state === 'fine') return { mark: 'fine', word: 'Fine' };
  if (state === 'late') return { mark: 'late', word: 'Silent' };
  if (state === 'failed') {
    return { mark: 'broken', word: why === 'clock' ? 'Wrong clock' : 'Has a problem' };
  }
  return { mark: 'unknown', word: why === 'never-heard' ? 'Not heard yet' : 'Unknown' };
}

const amountOf = (left: number | null, total: number | null): Amount | null =>
  left === null || !total ? null : { used: total - left, total };

function projectsOf(report: Signal, signals: Signal[], isDoubtful: boolean): ProjectView[] {
  const server = report.server ?? report.source;
  const { data = {} } = report.fact ?? {};
  const isLost = isDoubtful || report.state === 'late' || report.state === 'unknown';
  return recs(data.projects).map((project) => {
    const name = str(project.name) ?? '?';
    const own = signals.filter((one) => one.server === server && one.project === name);
    const deploy = own.find(({ type }) => type === DEPLOY);
    const live = versionOf(project.live);
    const wanted = versionOf(project.wanted);
    const told = deploy?.fact?.data;
    return {
      name,
      address: str(project.address),
      server,
      status: isDoubtful
        ? UNKNOWN
        : isLost
          ? report.state === 'late'
            ? { mark: 'unknown', word: `Unknown, ${server} is silent` }
            : UNKNOWN
          : statusOfProject(own, live !== null),
      live: live && {
        ...live,
        since:
          told?.deployNumber === live.deployNumber && told.result === 'live'
            ? (deploy?.fact?.time ?? null)
            : null,
      },
      wanted: wanted?.deployNumber === live?.deployNumber ? null : wanted,
      heldSince: isRec(project.hold) ? time(project.hold.since) : null,
      containers: recs(data.containers)
        .filter((one) => str(one.name)?.startsWith(`${name}/`))
        .map((one) =>
          containerOf(one, report, signals, isLost, (str(one.name) ?? '?').slice(name.length + 1)),
        ),
    };
  });
}

function statusOfProject(own: Signal[], isLive: boolean): Status {
  const all = own.map((one): Status => {
    if (one.state === 'fine') return { mark: 'fine', word: 'Fine' };
    if (one.state === 'unknown') return UNKNOWN;
    if (one.state === 'late') return { mark: 'late', word: 'Late' };
    if (one.type === DEPLOY) return { mark: 'broken', word: 'Deploy failed' };
    if (one.type === CONTAINER) return { mark: 'broken', word: 'Does not stay up' };
    return { mark: 'broken', word: 'Broken' };
  });
  if (!isLive) all.push({ mark: 'unknown', word: 'Not live yet' });
  return worst(all) ?? { mark: 'unknown', word: 'Nothing reported' };
}

function versionOf(value: unknown): Version | null {
  if (!isRec(value)) return null;
  const deployNumber = num(value.deployNumber);
  return deployNumber === null ? null : { deployNumber, commit: str(value.commit) ?? '' };
}

function containerOf(
  container: Rec,
  report: Signal,
  signals: Signal[],
  isLost: boolean,
  name: string,
): ContainerView {
  const its = signals.find(
    ({ type, subject, server }) =>
      type === CONTAINER && subject === container.name && server === report.server,
  );
  const status = str(container.status);
  const isRunning = status === null || status === 'running';
  const failed: Status = { mark: 'broken', word: isRunning ? 'does not stay up' : (status ?? '') };
  return {
    name,
    status: isLost
      ? null
      : its?.state === 'failed'
        ? failed
        : isRunning
          ? null
          : { mark: null, word: status },
    memory: num(container.memory),
    limit: num(container.memoryLimit),
  };
}

function problemOf(
  problem: Problem,
  signals: Signal[],
  message: string | null,
  until: string | null = null,
): ProblemView {
  const { id, server, since, parts } = problem;
  const [first] = parts;
  const signal =
    first &&
    signals.find(
      ({ source, type, subject }) =>
        source === first.source && type === first.type && subject === first.subject,
    );
  const { status, title, text } = wordsOf(problem, signal);
  return {
    id,
    status,
    title,
    // Of one that is over, the newest fact is about something else.
    text: text ?? (until ? null : (signal?.fact?.text ?? null)),
    server,
    since,
    until,
    told: message === null ? null : (TOLD[message] ?? message),
  };
}

const TOLD: Record<string, string> = {
  sent: 'Told on Discord',
  waiting: 'Waits for Discord',
  none: 'No message for this',
};
