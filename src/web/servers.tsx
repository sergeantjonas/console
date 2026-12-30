import { Disclosure } from '@vyoh/ui/disclosure';
import { Icon } from '@vyoh/ui/icon';
import {
  arrowDownUpIcon,
  cpuIcon,
  hardDriveIcon,
  type IconPath,
  memoryStickIcon,
} from '@vyoh/ui/icons';
import { Lines } from '@vyoh/ui/lines';
import { Table } from '@vyoh/ui/table';
import { type ReactNode, useMemo, useState } from 'react';
import type { Disks, Graphs, Latest } from '../contract/numbers.ts';
import { bytes, moment, percent, rate } from './format.ts';
import { At, Axis, DiskGraph, LARGE, Room } from './graphs.tsx';
import { Lane, Lanes } from './lane.tsx';
import type { ServerView } from './model.ts';
import {
  averageOf,
  firstOf,
  highestOf,
  lastOf,
  NOTHING,
  PERIODS,
  type Timeline,
  type Values,
} from './numbers.ts';
import { Containers, Figure, OutLink, Shape, Word } from './parts.tsx';
import { Lasting } from './times.tsx';

const PADDED = '[&>div]:px-3.5 [&>summary]:px-3.5 sm:[&>div]:px-4 sm:[&>summary]:px-4';
const size = (value: number) => bytes(value).join(' ');

export function Server({
  server,
  numbers,
  latest,
  disks,
  time,
  now,
  isLost,
}: {
  server: ServerView;
  numbers: Graphs['servers'][number] | undefined;
  latest: Latest['servers'][number] | undefined;
  disks: Disks | null;
  time: Timeline;
  now: Date;
  isLost: boolean;
}) {
  const { name, disk, memory, room, others } = server;
  const isOld = isOldOf(server, isLost);
  const memoryOfOthers = others.reduce((sum, one) => sum + (one.memory ?? 0), 0);
  const drawn = useDrawn(name, numbers, memory?.total ?? null, time);
  const { processor, network } = drawn;
  const figure = isOld ? 'text-muted-foreground' : '';
  const graph = `${LARGE} ${isOld ? 'opacity-50' : ''}`;
  return (
    <article aria-label={name} className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex flex-col gap-3 px-3.5 pt-3 pb-4 sm:px-4">
        <Head server={server} now={now} isLost={isLost} />
        <div className="grid grid-cols-2 gap-x-4 gap-y-4 min-[60rem]:gap-x-7 min-[60rem]:gap-y-6">
          <Tile
            icon={cpuIcon}
            title="Processor"
            className={figure}
            figure={
              <At
                values={numbers?.processor ?? NOTHING[time.period]}
                now={latest?.processor ?? null}
                say={percent}
              />
            }
            foot={processor.highest !== null && `highest ${percent(processor.highest)}`}
            time={time}
          >
            <Lines {...processor.graph} className={graph} />
          </Tile>
          <Tile
            icon={memoryStickIcon}
            title="Memory"
            className={figure}
            figure={
              <At
                values={numbers?.memoryUsedBytes ?? NOTHING[time.period]}
                now={memory?.used ?? null}
                say={size}
              />
            }
            foot={memory ? `of ${size(memory.total)}` : 'not reported'}
            time={time}
          >
            <Lines {...drawn.memory.graph} className={graph} />
          </Tile>
          <Tile
            icon={arrowDownUpIcon}
            title="Network"
            className={figure}
            figure={<Traffic numbers={numbers} latest={latest} time={time} />}
            foot={
              <>
                <span>
                  {network.highest !== null && `highest ${rate(network.highest).join(' ')}`}
                </span>
                <span className="flex gap-3">
                  <Key className="bg-chart-1">in</Key>
                  <Key className="bg-chart-2">out</Key>
                </span>
              </>
            }
            time={time}
          >
            <Lines {...network.graph} className={graph} />
          </Tile>
          <Tile
            icon={hardDriveIcon}
            title="Disk"
            className={figure}
            figure={disk ? size(disk.used) : '–'}
            foot={
              <>
                <span>
                  <Room room={room} now={now} isLost={isOld} />
                </span>
                <span>{disk ? `of ${size(disk.total)}` : 'not reported'}</span>
              </>
            }
          >
            <DiskGraph server={server} disks={disks} now={now} isOld={isOld} isLarge />
          </Tile>
        </div>
      </div>
      {others.length > 0 && (
        <Disclosure
          className={`border-t border-border ${PADDED}`}
          summary={
            <span className="text-muted-foreground">
              {others.length} other {others.length === 1 ? 'container' : 'containers'}
              {memoryOfOthers > 0 && (
                <>
                  , <Figure>{size(memoryOfOthers)}</Figure>
                </>
              )}
            </span>
          }
        >
          <Containers containers={others} isOld={isOld} />
        </Disclosure>
      )}
      <AsTable server={server} numbers={numbers} latest={latest} time={time} />
      <p className="border-t border-border px-3.5 py-2 sm:px-4 pointer-coarse:py-0">
        <InGrafana name={name} />
      </p>
    </article>
  );
}

const isOldOf = ({ status }: ServerView, isLost: boolean) =>
  isLost || status.mark === 'late' || status.mark === 'unknown';

const InGrafana = ({ name }: { name: string }) => (
  <OutLink href={`https://logs.vyoh.gg/d/servers?var-server=${encodeURIComponent(name)}`}>
    {`${name} in Grafana`}
  </OutLink>
);

/** How it is, and when it was last heard. */
function Head({
  server,
  now,
  isLost,
  children,
}: {
  server: ServerView;
  now: Date;
  isLost: boolean;
  children?: ReactNode;
}) {
  const { name, status, heardAt } = server;
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
        <Shape mark={status.mark} />
        <h3 className="font-medium">{name}</h3>
        <Word status={status} />
        {children}
        <span className="ml-auto text-muted-foreground">
          {heardAt ? (
            <>
              heard <Lasting since={heardAt} /> ago
            </>
          ) : (
            'never heard'
          )}
        </span>
      </div>
      {isOldOf(server, isLost) && heardAt && (
        <p className="text-[0.8125rem] text-muted-foreground">
          {isLost ? 'Not known now.' : `Nothing since ${moment(heardAt, now)}.`} These are the last
          numbers.
        </p>
      )}
    </>
  );
}

/** In Timeline: its three graphs on the shared time. Its disk has days of its own. */
export function ServerLanes({
  server,
  numbers,
  latest,
  time,
  now,
  isLost,
}: Omit<OfNetwork, 'isStacked'> & { server: ServerView; now: Date; isLost: boolean }) {
  const { name, memory } = server;
  const isOld = isOldOf(server, isLost);
  const drawn = useDrawn(name, numbers, memory?.total ?? null, time);
  const nothing = NOTHING[time.period];
  const graph = `h-14 bg-card min-[60rem]:h-16 ${isOld ? 'opacity-50' : ''}`;
  const side = (figure: ReactNode, note: ReactNode) => (
    <>
      <Figure className={isOld ? 'text-muted-foreground' : ''}>{figure}</Figure>
      <span className="block text-xs text-muted-foreground">{note}</span>
    </>
  );
  const highest = (value: number | null, say: (value: number) => string) =>
    value !== null && `highest ${say(value)}`;
  const icon = (of: IconPath) => <Icon of={of} className="text-muted-foreground" />;
  return (
    <article aria-label={name} className="flex flex-col gap-1">
      <Head server={server} now={now} isLost={isLost}>
        <InGrafana name={name} />
      </Head>
      <Lanes>
        <Lane
          mark={icon(cpuIcon)}
          name="Processor"
          side={side(
            <At
              values={numbers?.processor ?? nothing}
              now={latest?.processor ?? null}
              say={percent}
            />,
            highest(drawn.processor.highest, percent),
          )}
        >
          <Lines {...drawn.processor.graph} className={graph} />
        </Lane>
        <Lane
          mark={icon(memoryStickIcon)}
          name="Memory"
          side={side(
            <At
              values={numbers?.memoryUsedBytes ?? nothing}
              now={memory?.used ?? null}
              say={size}
            />,
            memory ? `of ${size(memory.total)}` : 'not reported',
          )}
        >
          <Lines {...drawn.memory.graph} className={graph} />
        </Lane>
        <Lane
          mark={icon(arrowDownUpIcon)}
          name={
            <span className="flex flex-wrap gap-x-3">
              Network
              <span className="flex gap-3 text-xs text-muted-foreground">
                <Key className="bg-chart-1">in</Key>
                <Key className="bg-chart-2">out</Key>
              </span>
            </span>
          }
          side={side(
            <Traffic numbers={numbers} latest={latest} time={time} isStacked />,
            highest(drawn.network.highest, (value) => rate(value).join(' ')),
          )}
        >
          <Lines {...drawn.network.graph} className={graph} />
        </Lane>
      </Lanes>
    </article>
  );
}

/** In Timeline: its disk, which has 30 days and the 30 to come whatever the clock shows. */
export function DiskOf({
  server,
  disks,
  now,
  isLost,
}: {
  server: ServerView;
  disks: Disks | null;
  now: Date;
  isLost: boolean;
}) {
  const { name, disk, room } = server;
  const isOld = isOldOf(server, isLost);
  return (
    <Tile
      icon={hardDriveIcon}
      title={`Disk of ${name}`}
      className={isOld ? 'text-muted-foreground' : ''}
      figure={disk ? size(disk.used) : '–'}
      foot={
        <>
          <span>
            <Room room={room} now={now} isLost={isOld} />
          </span>
          <span>{disk ? `of ${size(disk.total)}` : 'not reported'}</span>
        </>
      }
    >
      <DiskGraph server={server} disks={disks} now={now} isOld={isOld} />
    </Tile>
  );
}

/** What each graph gets, made again only for other numbers. */
function useDrawn(
  name: string,
  numbers: Graphs['servers'][number] | undefined,
  total: number | null,
  time: Timeline,
) {
  return useMemo(() => {
    const nothing = NOTHING[time.period];
    const shared = { first: firstOf(time, numbers?.since), after: 1 };
    const say = (what: string, text: string | null) =>
      `${what} of ${name}, ${PERIODS[time.period].words}: ${text ?? 'no numbers'}`;
    const one = (
      what: string,
      values: Values,
      highest: Values,
      max: number | null,
      words: (value: number) => string,
    ) => {
      const last = lastOf(values);
      const top = highestOf(values, highest);
      const text = last === null || top === null ? null : `${words(last)}, highest ${words(top)}`;
      return {
        highest: top,
        graph: {
          ...shared,
          label: say(what, text),
          lines: [{ values, highest }] as const,
          max: max ?? top ?? 1,
        },
      };
    };
    const received = numbers?.receivedBytesPerSecond ?? nothing;
    const sent = numbers?.sentBytesPerSecond ?? nothing;
    const receivedHighest = numbers?.receivedBytesPerSecondHighest ?? nothing;
    const sentHighest = numbers?.sentBytesPerSecondHighest ?? nothing;
    const top = highestOf(received, sent, receivedHighest, sentHighest);
    const speed = (value: number | null) => (value === null ? 'unknown' : rate(value).join(' '));
    return {
      processor: one(
        'Processor',
        numbers?.processor ?? nothing,
        numbers?.processorHighest ?? nothing,
        1,
        percent,
      ),
      memory: one(
        'Memory',
        numbers?.memoryUsedBytes ?? nothing,
        numbers?.memoryUsedBytesHighest ?? nothing,
        total ?? numbers?.memoryBytes ?? null,
        (value) => (total ? `${size(value)} of ${size(total)}` : size(value)),
      ),
      network: {
        highest: top,
        graph: {
          ...shared,
          label: say(
            'Network',
            top === null
              ? null
              : `in ${speed(lastOf(received))}, out ${speed(lastOf(sent))}, highest ${speed(top)}`,
          ),
          lines: [
            { name: 'in', values: received, highest: receivedHighest },
            { name: 'out', values: sent, highest: sentHighest },
          ] as const,
          max: top || 1,
        },
      },
    };
  }, [name, numbers, total, time]);
}

function Tile({
  icon,
  title,
  figure,
  foot,
  time,
  className,
  children,
}: {
  icon: IconPath;
  title: string;
  figure: ReactNode;
  foot: ReactNode;
  /** Left out when the graph has days of its own. */
  time?: Timeline;
  className: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <p className="mb-1 flex flex-wrap items-baseline justify-between gap-x-2 max-md:flex-col">
        <span>
          <Icon of={icon} className="mr-1.5 text-muted-foreground" />
          {title}
        </span>
        <Figure className={`whitespace-nowrap min-[60rem]:text-base ${className}`}>{figure}</Figure>
      </p>
      {children}
      {time && <Axis time={time} className="mt-0.5 max-md:hidden" />}
      <p className="mt-0.5 flex min-h-[1.1rem] flex-wrap justify-between gap-x-2 text-xs text-muted-foreground">
        {foot}
      </p>
    </div>
  );
}

const Key = ({ className, children }: { className: string; children: ReactNode }) => (
  <span className="flex items-center gap-1.5">
    <i aria-hidden="true" className={`h-0.5 w-3 ${className}`} />
    {children}
  </span>
);

type OfNetwork = {
  numbers: Graphs['servers'][number] | undefined;
  latest: Latest['servers'][number] | undefined;
  time: Timeline;
  /** Below each other, where there is little room beside the graph. */
  isStacked?: boolean;
};
/** In and out, each with its unit, because one is often a thousand times the other. */
function Traffic({ numbers, latest, time, isStacked = false }: OfNetwork) {
  const nothing = NOTHING[time.period];
  const say = (value: number) => rate(value).join(' ');
  return (
    <>
      <span className="sr-only">in </span>
      <At
        values={numbers?.receivedBytesPerSecond ?? nothing}
        now={latest?.receivedBytesPerSecond ?? null}
        say={say}
      />
      <span className={`text-muted-foreground ${isStacked ? 'md:hidden' : ''}`}> / </span>
      {isStacked && <br className="max-md:hidden" />}
      <span className="sr-only">out </span>
      <At
        values={numbers?.sentBytesPerSecond ?? nothing}
        now={latest?.sentBytesPerSecond ?? null}
        say={say}
      />
    </>
  );
}

function AsTable({ server, numbers, latest, time }: OfNetwork & { server: ServerView }) {
  const [isOpen, setOpen] = useState(false);
  const speed = (value: number) => rate(value).join(' ');
  const { words } = PERIODS[time.period];
  const rows = (): [string, number | null, Values, Values, (value: number) => string][] => {
    const all = (name: 'processor' | 'memoryUsedBytes' | 'diskUsedBytes') => numbers?.[name] ?? [];
    return [
      [
        'Processor',
        latest?.processor ?? null,
        all('processor'),
        numbers?.processorHighest ?? [],
        percent,
      ],
      [
        'Memory',
        server.memory?.used ?? null,
        all('memoryUsedBytes'),
        numbers?.memoryUsedBytesHighest ?? [],
        size,
      ],
      [
        'Network in',
        latest?.receivedBytesPerSecond ?? null,
        numbers?.receivedBytesPerSecond ?? [],
        numbers?.receivedBytesPerSecondHighest ?? [],
        speed,
      ],
      [
        'Network out',
        latest?.sentBytesPerSecond ?? null,
        numbers?.sentBytesPerSecond ?? [],
        numbers?.sentBytesPerSecondHighest ?? [],
        speed,
      ],
      ['Disk', server.disk?.used ?? null, all('diskUsedBytes'), [], size],
    ];
  };
  const say = (value: number | null, words: (value: number) => string) =>
    value === null ? '–' : words(value);
  return (
    <Disclosure
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className={`border-t border-border ${PADDED}`}
      summary={<span className="text-muted-foreground">As a table</span>}
    >
      {isOpen && (
        <Table label={`${server.name}, ${words}`}>
          <thead>
            <tr>
              <th scope="col">Number</th>
              <th scope="col" className="ui-number">
                Now
              </th>
              <th scope="col" className="ui-number">
                Average
              </th>
              <th scope="col" className="ui-number">
                Highest
              </th>
            </tr>
          </thead>
          <tbody>
            {rows().map(([name, now, values, highest, words]) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                {[now, averageOf(values), highestOf(values, highest)].map((value, at) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: three columns, always.
                  <td key={at} className="ui-number whitespace-nowrap">
                    {say(value, words)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Disclosure>
  );
}
