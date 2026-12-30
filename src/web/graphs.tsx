import { useQuery } from '@tanstack/react-query';
import { from } from '@vyoh/server/query';
import { Lines } from '@vyoh/ui/lines';
import { useMoment } from '@vyoh/ui/moment';
import { memo, type ReactNode, useMemo } from 'react';
import { containerSchema, type Disks } from '../contract/numbers.ts';
import { bytes, dayName } from './format.ts';
import type { RoomView, ServerView } from './model.ts';
import {
  aheadOf,
  firstOf,
  highestOf,
  lastOf,
  NOTHING,
  sayRoom,
  type Timeline,
  ticksOf,
  timelineOfDisks,
  type Values,
} from './numbers.ts';
import { containerOf } from './words.ts';

const DAY = 86_400_000;
const size = (value: number) => bytes(value).join(' ');

/** A figure at the moment that all graphs show. Only this is drawn again when that moves. */
export function At({
  values,
  now,
  say,
}: {
  values: Values;
  now: number | null;
  say: (value: number) => ReactNode;
}) {
  const step = useMoment();
  const value = step === null ? now : (values[step] ?? null);
  return value === null ? '–' : say(value);
}

/** The times below a graph. The slider says them to who does not see it. */
export const Axis = memo(function Axis({
  time,
  className = '',
}: {
  time: Timeline;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={`relative h-[1.1rem] text-xs text-muted-foreground ${className}`}
    >
      {ticksOf(time).map(({ part, text }) => (
        <span
          key={part}
          className="absolute -translate-x-1/2 whitespace-nowrap"
          style={{ left: `${part * 100}%` }}
        >
          {text}
        </span>
      ))}
    </div>
  );
});

export const LARGE = 'graph-large h-[5.5rem] min-[60rem]:h-36';

/** The disk of a server: 30 days, and the 30 to come. It has days of its own. */
export function DiskGraph({
  server: { name, room, disk },
  disks,
  now,
  isOld,
  isLarge = false,
}: {
  server: ServerView;
  disks: Disks | null;
  now: Date;
  isOld: boolean;
  isLarge?: boolean;
}) {
  const its = disks?.servers.find((one) => one.name === name);
  const time = useMemo(() => disks && timelineOfDisks(disks), [disks]);
  const drawn = useMemo(() => {
    if (!its || !time) return null;
    return {
      lines: [{ values: its.diskUsedBytes }] as const,
      first: firstOf(time, its.since),
      last: lastOf(its.diskUsedBytes),
    };
  }, [its, time]);
  const last = drawn?.last ?? null;
  // Pulse says it again with every state, so only what changed may draw the graph again.
  const judged = room && JSON.stringify(room);
  const { ahead, limit } = useMemo(() => {
    if (!judged) return {};
    const room: RoomView = JSON.parse(judged);
    const text = room.limit < room.size ? 'copies refused' : 'full';
    return {
      ahead: time && last !== null ? aheadOf(room, last, time) : undefined,
      limit: { value: room.limit, text: `${size(room.limit)}: ${text}` },
    };
  }, [judged, last, time]);
  const most = room?.size ?? disk?.total ?? null;
  const middle = time ? time.from + time.count * time.step : 0;
  const reach = time ? time.count * time.step : 0;
  return (
    <>
      <Lines
        apart
        label={`Disk of ${name}, the last 30 days and the 30 to come: ${
          last !== null ? `${size(last)}${most ? ` of ${size(most)}` : ''}` : 'no numbers'
        }`}
        lines={drawn?.lines ?? NO_LINES}
        max={most ?? 1}
        limit={limit}
        first={drawn?.first ?? NOTHING.month.length}
        after={NOTHING.month.length}
        ahead={ahead}
        className={`${isLarge ? LARGE : ''} ${isOld ? 'opacity-50' : ''}`}
      />
      <div
        aria-hidden="true"
        className="mt-0.5 flex h-[1.1rem] justify-between text-xs text-muted-foreground"
      >
        {time && (
          <>
            <span>{dayName(new Date(time.from))}</span>
            {/* Old ones do not end today. */}
            <span>{now.getTime() - middle < DAY ? 'today' : dayName(new Date(middle))}</span>
            <span>{dayName(new Date(middle + reach))}</span>
          </>
        )}
      </div>
    </>
  );
}
const NO_LINES = [{ values: NOTHING.month }] as const;

export function Room({
  room,
  now,
  isLost,
}: {
  room: ServerView['room'];
  now: Date;
  isLost: boolean;
}) {
  if (isLost) return 'Not known now';
  const { text, isBad } = sayRoom(room, now);
  return isBad ? <strong className="font-medium text-warning">{text}</strong> : text;
}

/** The memory of a container with a problem. Asked only while that is open. */
export function ContainerGraph({
  server,
  name,
  isOld,
}: {
  server: string;
  name: string;
  isOld: boolean;
}) {
  const { data, isError } = useQuery({
    ...from('/api/numbers/container', containerSchema, { server, name }),
    refetchInterval: 60_000,
    networkMode: 'always',
  });
  const drawn = useMemo(() => {
    if (!data) return null;
    const { memoryLimitBytes: limit, memoryUsedBytes: values } = data;
    const highest = highestOf(values, data.memoryUsedBytesHighest);
    return {
      lines: [{ values, highest: data.memoryUsedBytesHighest }] as const,
      // A little more, so that the line of the limit stands free.
      max: (limit ?? highest ?? 1) * 1.15,
      limit: limit === null ? undefined : { value: limit, text: size(limit) },
      // It can be younger than a day, and nobody says since when it is there.
      first: values.every((one) => one === null)
        ? values.length
        : values.findIndex((one) => one !== null),
      label: `Memory of ${containerOf(name)}, the last 24 hours: ${
        highest === null
          ? 'no numbers'
          : `${size(lastOf(values) ?? 0)}${limit ? ` of ${size(limit)}` : ''}, highest ${size(highest)}`
      }`,
    };
  }, [data, name]);
  if (!drawn) {
    return isError && <p className="text-muted-foreground">Its memory did not come.</p>;
  }
  return (
    <figure>
      <figcaption className="mb-1.5 text-[0.8125rem] text-muted-foreground">
        Its own memory, the last 24 hours
      </figcaption>
      <Lines apart className={`h-14 ${isOld ? 'opacity-50' : ''}`} {...drawn} />
    </figure>
  );
}
