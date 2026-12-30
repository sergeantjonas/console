import type { SignalName } from '../contract/history.ts';
import type { SiteAnswer, Sites } from '../contract/sites.ts';
import type { Answer, Problem, Signal, Trouble } from '../contract/state.ts';
import { edgesOf, type Strip, stripOf } from './strip.ts';
import {
  ABOUT_MANY,
  alsoOf,
  BACKUPS,
  CERTIFICATE,
  COLLECTING,
  COLLECTOR,
  CONTAINER,
  DEPLOY,
  DISK,
  type JobKind,
  jobOf,
  listOf,
  containerOf as nameOfContainer,
  REPORT,
  RESTART,
  RESTORE,
  SITE,
  wordsOf,
} from './words.ts';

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
/** How pulse judges the disk of a server. */
export type RoomView = {
  isFilling: boolean;
  size: number;
  used: number;
  /** What may be used at most. Less than its size when room has to stay free. */
  limit: number;
  /** null while too few days are known. */
  perDay: number | null;
  /** null when it does not grow, or that is years away. */
  fullOn: string | null;
};
export type ServerView = {
  name: string;
  status: Status;
  heardAt: string | null;
  disk: Amount | null;
  memory: Amount | null;
  room: RoomView | null;
  others: ContainerView[];
};
export type SiteView = {
  address: string;
  group: string;
  status: Status;
  /** Since when it is so. For what is not known, since when nobody looks. */
  since: string;
  /** The last check, when that says nothing about now. */
  lastCheck: string | null;
  watchedFrom: string;
  /** Why it is down. */
  reason: string | null;
  certificateUntil: string | null;
  /** The oldest first, and the same list for as long as nothing changed. */
  outages: SiteAnswer['outages'];
  /** Of 90 days. */
  strip: Strip;
};
export type JobView = {
  key: string;
  /** Null when pulse has not heard it yet, so there is no history. */
  name: SignalName | null;
  kind: JobKind;
  title: string;
  status: Status;
  isLate: boolean;
  /** Pulse leaves the collecting of Prism, which is every hour, out of its runs. */
  hasRuns: boolean;
  /** What came out of it the last time. */
  result: string | null;
  at: string | null;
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
  /** null when pulse does not check it, and "unknown" when it told of no site at all. */
  site: SiteView | 'unknown' | null;
  deploys: SignalName | null;
  /** The nightly rounds of its server, when it has a database there. */
  nights: { name: SignalName; isLate: boolean } | null;
};
export type SiteGroup = { id: string; name: string; sites: SiteView[] };
export type ProblemView = {
  id: string;
  status: Status;
  title: string;
  text: string | null;
  /** The server, when the sentence does not name it. */
  where: string | null;
  /** What else it explains. */
  also: string[];
  since: string;
  until: string | null;
  told: string | null;
  /** Which graph belongs to it: the memory of a container, or the disk of a server. */
  graph: { of: 'container'; server: string; name: string } | { of: 'disk'; server: string } | null;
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
  /** Of the sites. null when pulse has not told about them. */
  groups: SiteGroup[] | null;
  /** When pulse saw nothing. */
  gaps: Sites['gaps'];
  jobs: JobView[];
  /** What is late or failed, while pulse waits before it calls that a problem. */
  unsettled: string[];
  /** What pulse itself calls unknown. */
  unknown: number;
};

const WORST: Mark[] = ['broken', 'late', 'unknown', 'fine'];
/** The one that needs the owner most. */
export const worst = (all: Status[]): Status | undefined =>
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
      groups: null,
      gaps: [],
      jobs: [],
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
  const names = answer.sites?.groups ?? [];
  const sites = sitesOf(answer, signals, doubt !== null);
  return {
    doubt,
    asOf: lastRoundAt,
    problems: state.problems.map((one) =>
      problemOf(one, signals, names, doubt !== null, one.message),
    ),
    missed: state.missed.map((one) =>
      problemOf(one, signals, names, doubt !== null, null, one.closedAt),
    ),
    servers: reports.map((report) => serverOf(report, signals, doubt !== null)),
    projects: reports
      .flatMap((report) => projectsOf(report, signals, answer.sites ? sites : null, doubt !== null))
      .sort((one, other) => one.name.localeCompare(other.name)),
    gaps: answer.sites?.gaps ?? [],
    jobs: jobsOf(signals, doubt !== null),
    groups: groupsOf(answer.sites?.groups, sites),
    unsettled: listOf(signals.filter((one) => one.state === 'late' || one.state === 'failed')),
    unknown: signals.filter((one) => one.state === 'unknown').length,
  };
}

/** Pulse checks them every minute, so after this it has stopped. */
const LONGEST_WITHOUT_CHECK = 3 * 60 * 1000;
const SITE_STATUS: Record<SiteAnswer['state'], Status> = {
  up: { mark: 'fine', word: 'fine' },
  down: { mark: 'broken', word: 'down' },
  unknown: { mark: 'unknown', word: 'unknown' },
};

/** One that names no group of the list still has to be seen. */
function groupsOf(groups: Sites['groups'] | undefined, sites: SiteView[]): SiteGroup[] | null {
  if (!groups) return null;
  const known = groups.map((one) => ({
    ...one,
    sites: sites.filter(({ group }) => group === one.id),
  }));
  const others = sites.filter(({ group }) => !groups.some(({ id }) => id === group));
  return [...known, { id: 'others', name: 'Others', sites: others }].filter(
    (group) => group.sites.length > 0,
  );
}

function sitesOf({ sites: all, now }: Answer, signals: Signal[], isDoubtful: boolean): SiteView[] {
  if (!all) return [];
  const { checkedAt, gaps, sites } = all;
  const isLost = isDoubtful || Date.parse(checkedAt) + LONGEST_WITHOUT_CHECK < Date.parse(now);
  const edges = edgesOf(Date.parse(now));
  const end = Date.parse(checkedAt);
  return sites.map((site) => {
    const address = site.address ?? site.name;
    const its = (type: string) =>
      signals.find((one) => one.type === type && one.subject === address)?.fact;
    return {
      address,
      group: site.group,
      status: SITE_STATUS[isLost ? 'unknown' : site.state],
      since: site.since,
      lastCheck: isLost ? checkedAt : null,
      watchedFrom: site.watchedFrom,
      reason: site.state === 'down' && !isLost ? (its(SITE)?.text ?? null) : null,
      certificateUntil: time(its(CERTIFICATE)?.data.expires),
      outages: site.outages,
      strip: stripOf(site, gaps, edges, end),
    };
  });
}

/** What the page shows elsewhere. All others are jobs, also of a type that it does not know. */
const NO_JOBS = new Set([REPORT, DEPLOY, CONTAINER, SITE, CERTIFICATE, DISK, COLLECTOR]);

function jobsOf(signals: Signal[], isDoubtful: boolean): JobView[] {
  return signals
    .filter(({ type }) => !NO_JOBS.has(type))
    .map((signal) => {
      const { source, type, subject, fact, state } = signal;
      const { order, kind, title, result } = jobOf(signal);
      const job: JobView = {
        key: `${source} ${type} ${subject}`,
        name: nameOf(signal),
        kind,
        title,
        status: isDoubtful ? UNKNOWN : statusOfJob(signal),
        isLate: state === 'late',
        hasRuns: type !== COLLECTING,
        result: fact?.outcome === 'skipped' ? `Skipped: ${fact.text}` : result,
        at: fact?.time ?? null,
      };
      return { job, order };
    })
    .sort((one, other) => one.order - other.order || one.job.title.localeCompare(other.job.title))
    .map(({ job }) => job);
}

/** Under this name pulse gives its history. */
const nameOf = ({ source, type, subject }: Signal): SignalName | null =>
  subject === null ? null : { source, type, subject };

function statusOfJob({ type, state, why }: Signal): Status {
  if (state === 'fine') return { mark: 'fine', word: 'Fine' };
  if (state === 'late') return { mark: 'late', word: 'Late' };
  if (state === 'unknown') {
    return { mark: 'unknown', word: why === 'never-heard' ? 'Not heard yet' : 'Unknown' };
  }
  return type === RESTART
    ? { mark: 'late', word: 'Waits for too long' }
    : { mark: 'broken', word: 'Failed' };
}

const UNKNOWN: Status = { mark: 'unknown', word: 'Unknown' };

function serverOf(report: Signal, signals: Signal[], isDoubtful: boolean): ServerView {
  const { fact, subject, source } = report;
  const data = fact?.data ?? {};
  const disk = isRec(data.disk) ? data.disk : {};
  const memory = isRec(data.memory) ? data.memory : {};
  const projects = recs(data.projects).map(({ name }) => name);
  const isLost = isDoubtful || report.state === 'late' || report.state === 'unknown';
  const name = subject ?? report.server ?? source;
  return {
    name,
    status: isDoubtful ? UNKNOWN : statusOfReport(report),
    heardAt: fact?.receivedAt ?? null,
    disk: amountOf(num(disk.free), num(disk.total)),
    memory: amountOf(num(memory.available), num(memory.total)),
    room: roomOf(signals.find((one) => one.type === DISK && one.subject === name)),
    others: recs(data.containers)
      .filter(({ name }) => !projects.includes(str(name)?.split('/')[0]))
      .map((one) =>
        containerOf(one, report, signals, isLost, nameOfContainer(str(one.name) ?? '?')),
      ),
  };
}

function roomOf(signal: Signal | undefined): RoomView | null {
  const data = signal?.fact?.data ?? {};
  const [size, used, limit] = [num(data.size), num(data.used), num(data.limit)];
  if (size === null || used === null || limit === null) return null;
  return {
    isFilling: signal?.state === 'failed',
    size,
    used,
    limit,
    perDay: num(data.perDay),
    fullOn: time(data.fullOn),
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

function projectsOf(
  report: Signal,
  signals: Signal[],
  sites: SiteView[] | null,
  isDoubtful: boolean,
): ProjectView[] {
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
    const rounds = signals.find((one) => one.type === BACKUPS && one.server === server);
    const nights = rounds && nameOf(rounds);
    const hasDatabase = Array.isArray(data.databases) && data.databases.includes(name);
    return {
      deploys: deploy ? nameOf(deploy) : null,
      nights: hasDatabase && nights ? { name: nights, isLate: rounds.state === 'late' } : null,
      site: sites ? (sites.find((site) => site.address === project.address) ?? null) : 'unknown',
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
    if (one.type === CONTAINER) return { mark: 'broken', word: 'Container stopped' };
    if (one.type === SITE) return { mark: 'broken', word: 'Site is down' };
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
  // One that runs and is still failed mostly restarts time and again.
  const failed: Status = { mark: 'broken', word: isRunning ? 'keeps restarting' : (status ?? '') };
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
  groups: Sites['groups'],
  isDoubtful: boolean,
  message: string | null,
  until: string | null = null,
): ProblemView {
  const { id, kind, since, parts } = problem;
  const [first] = parts;
  const signal =
    first &&
    signals.find(
      ({ source, type, subject }) =>
        source === first.source && type === first.type && subject === first.subject,
    );
  const { status, title, text } = wordsOf(problem, signal, groups);
  return {
    id,
    status,
    title,
    // Of one that is over, the newest fact is about something else. And when a problem is
    // about many, the reason of the first says too little.
    text: text ?? (until || !isAboutOne(kind) ? null : (signal?.fact?.text ?? null)),
    // What is over says nothing about how the others are.
    also: until ? [] : alsoOf(problem, isDoubtful ? [] : signals),
    where: whereOf(problem),
    since,
    until,
    told: message === null ? null : (TOLD[message] ?? message),
    graph: until ? null : graphOf(problem),
  };
}

const OF_PROJECT = new Set([DEPLOY, RESTORE, CONTAINER]);

/** A project can be on either server. The other sentences name theirs, or need none. */
function whereOf({ kind, server, parts: [first] }: Problem): string | null {
  const isOfOne = kind === 'failed' || kind === 'late';
  if (!isOfOne || !server || !first?.subject || !OF_PROJECT.has(first.type)) return null;
  return `on ${server}`;
}

function graphOf({ server, parts: [first] }: Problem): ProblemView['graph'] {
  if (!server || !first?.subject) return null;
  if (first.type === CONTAINER) return { of: 'container', server, name: first.subject };
  return first.type === DISK ? { of: 'disk', server } : null;
}

/** Also a kind that the page does not know. Of those that it does, these are about many. */
const isAboutOne = (kind: string) => !ABOUT_MANY.has(kind);

const TOLD: Record<string, string> = {
  sent: 'Told on Discord',
  waiting: 'Waits for Discord',
  none: 'No message for this',
};
