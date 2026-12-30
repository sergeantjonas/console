import { Disclosure } from '@vyoh/ui/disclosure';
import { type CSSProperties, useMemo, useState } from 'react';
import { bytes } from './format.ts';
import { Room } from './graphs.tsx';
import { boxesOf, type Floor, floorOf, insetsOf, type Tenant } from './map.ts';
import type { ProjectView, ServerView } from './model.ts';
import { Figure, Shape } from './parts.tsx';

const size = (value: number) => bytes(value).join(' ');
/** About how the field looks on a laptop and on a phone, so that a room is nearly square. */
const WIDE = [1200, 208] as const;
const TALL = [330, 416] as const;

type Of = { servers: ServerView[]; projects: ProjectView[]; now: Date; isLost: boolean };

/** Closed, because what still fits is a question of a few times a year. */
export function WhatFits({ servers, projects, ...rest }: Of) {
  const [isOpen, setOpen] = useState(false);
  return (
    <Disclosure
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="overflow-hidden rounded-lg border border-border bg-card [&>div]:px-3.5 [&>summary]:px-3.5 sm:[&>div]:px-4 sm:[&>summary]:px-4"
      summary={
        <h2 className="font-medium text-muted-foreground">What runs where, and what still fits</h2>
      }
    >
      {isOpen && (
        <div className="flex flex-col gap-5">
          {servers.map((server) => (
            <House key={server.name} server={server} projects={projects} {...rest} />
          ))}
        </div>
      )}
    </Disclosure>
  );
}

function House({ server, projects, now, isLost }: Omit<Of, 'servers'> & { server: ServerView }) {
  const { name, status, memory, disk, room } = server;
  const isOld = isLost || status.mark === 'late' || status.mark === 'unknown';
  const floor = useMemo(() => floorOf(server, projects), [server, projects]);
  return (
    <section aria-label={`What fits on ${name}`}>
      <div className="mb-2 flex flex-wrap items-center gap-x-2.5">
        <Shape mark={status.mark} />
        <h3 className="font-medium">{name}</h3>
        <span className="ml-auto text-muted-foreground">
          {memory ? `${size(memory.total)} memory` : 'memory not reported'}
          {disk && `, ${size(disk.total)} disk`}
        </span>
      </div>
      <div className="flex gap-2 max-md:flex-col">
        {floor ? (
          <Field floor={floor} isOld={isOld} />
        ) : (
          <p className="flex-1 text-muted-foreground">Its memory is not known.</p>
        )}
        {disk && (
          <div className="relative min-h-28 overflow-hidden rounded-sm border border-border bg-background px-2 py-1.5 md:w-32">
            <p>Disk</p>
            <p>
              <Figure>{size(disk.used)}</Figure>
            </p>
            <p className="text-xs text-muted-foreground">
              <Room room={room} now={now} isLost={isOld} />
            </p>
            <Well
              part={disk.used / disk.total}
              limit={room && room.limit < room.size ? room.limit / room.size : null}
              className={`inset-x-0 top-20 bottom-0 ${isOld ? 'opacity-50' : ''}`}
            />
          </div>
        )}
      </div>
      {floor && <Beside floor={floor} />}
    </section>
  );
}

const LEFT = 'Not given out';

/** The largest first, and `null` for what is left. */
function roomsOf({ tenants, free }: Pick<Floor, 'tenants' | 'free'>): (Tenant | null)[] {
  if (free <= 0) return tenants;
  const at = tenants.findIndex(({ limit }) => limit < free);
  return at < 0 ? [...tenants, null] : [...tenants.slice(0, at), null, ...tenants.slice(at)];
}

/**
 * Those that have no room for their words, as `styles.css` has it, or nearly. `narrowest` is how
 * wide the field really is at least, because the page only stretches what is drawn.
 */
function smallestOf(
  floor: Floor,
  [width, height]: readonly [number, number],
  narrowest: number,
): string {
  const rooms = roomsOf(floor);
  const boxes = boxesOf(
    rooms.map((one) => one?.limit ?? floor.free),
    width,
    height,
  );
  return rooms
    .filter((_, at) => {
      const box = boxes[at];
      return !box || (box.width * narrowest) / width < 80 || box.height < 60;
    })
    .map((one) =>
      one
        ? `${one.name} ${one.used === null ? 'without a number' : size(one.used)} of ${size(one.limit)}`
        : `${LEFT.toLowerCase()} ${size(floor.free)}`,
    )
    .join(', ');
}

/** Its rooms are as large as the memory that something may use, and as full as it is. */
function Field({ floor: { tenants, free }, isOld }: { floor: Floor; isOld: boolean }) {
  const rooms = roomsOf({ tenants, free });
  const sizes = rooms.map((one) => one?.limit ?? free);
  const [wide, tall] = [insetsOf(sizes, ...WIDE), insetsOf(sizes, ...TALL)];
  return (
    <ul className="relative h-[26rem] md:h-52 md:flex-1">
      {rooms.map((one, at) => {
        const style = { '--wide': wide[at], '--tall': tall[at] } as CSSProperties;
        return one ? (
          <Taken
            key={`${one.status === null} ${one.name}`}
            tenant={one}
            style={style}
            isOld={isOld}
          />
        ) : (
          <li key="free" className="room" style={style} title={`${LEFT}: ${size(free)}`}>
            <div className="absolute inset-px overflow-hidden rounded-sm border border-dashed border-input">
              <div className="room-words px-2 py-1.5 whitespace-nowrap">
                <p className="font-medium">{LEFT}</p>
                <Figure>{size(free)}</Figure>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Taken({
  tenant: { name, status, used, limit },
  style,
  isOld,
}: {
  tenant: Tenant;
  style: CSSProperties;
  isOld: boolean;
}) {
  const mark = status?.mark ?? 'fine';
  const said = used === null ? 'no number' : size(used);
  return (
    <li className="room" style={style} title={`${name}: ${said} of ${size(limit)}`}>
      <div
        className={`absolute inset-px overflow-hidden rounded-sm border bg-background ${
          mark === 'broken'
            ? 'border-destructive'
            : mark === 'late'
              ? 'border-warning'
              : 'border-transparent'
        }`}
      >
        {used !== null && (
          <Well
            part={used / limit}
            isOther={status === null}
            className={`room-well ${isOld ? 'opacity-50' : ''}`}
          />
        )}
        <div className="room-words relative px-2 py-1.5 whitespace-nowrap">
          <p className="truncate">
            {mark !== 'fine' && <Shape mark={mark} className="mr-1.5 inline size-2.5" />}
            {name}
            {mark !== 'fine' && <span className="sr-only"> {status?.word}</span>}
          </p>
          <Figure>
            {said}
            <span className="room-most text-muted-foreground"> of {size(limit)}</span>
          </Figure>
        </div>
      </div>
    </li>
  );
}

function Well({
  part,
  limit = null,
  isOther = false,
  className,
}: {
  part: number;
  limit?: number | null;
  /** What is no project has no colour. */
  isOther?: boolean;
  className: string;
}) {
  return (
    <i aria-hidden="true" className={`absolute ${className}`}>
      <i
        className={`absolute inset-x-0 bottom-0 border-t-2 ${
          isOther
            ? 'border-muted-foreground bg-muted-foreground/20'
            : 'border-chart-1 bg-chart-1/25'
        }`}
        style={{ height: `${Math.min(1, part) * 100}%` }}
      />
      {limit !== null && (
        <i
          className="absolute inset-x-0 border-t border-dashed border-muted-foreground"
          style={{ bottom: `${limit * 100}%` }}
        />
      )}
    </i>
  );
}

/** What has no place on the map, or too little for its name. */
function Beside({ floor }: { floor: Floor }) {
  const { free, unlimited } = floor;
  const smallest = [
    { words: smallestOf(floor, TALL, 260), className: 'md:hidden' },
    { words: smallestOf(floor, WIDE, 530), className: 'max-md:hidden lg:hidden' },
    { words: smallestOf(floor, WIDE, 790), className: 'max-lg:hidden xl:hidden' },
    { words: smallestOf(floor, WIDE, 1040), className: 'max-xl:hidden' },
  ].filter(({ words }) => words !== '');
  if (free >= 0 && unlimited.length === 0 && smallest.length === 0) return null;
  return (
    <p className="mt-2 text-muted-foreground">
      {/* A screen reader has these on the map itself. */}
      {smallest.map(({ words, className }) => (
        <span key={className} aria-hidden="true" className={className}>
          The smallest: {words}.{' '}
        </span>
      ))}
      {free < 0 && `The limits together are ${size(-free)} more than there is. `}
      {unlimited.length > 0 &&
        `Without a limit, so they can use what is not given out: ${unlimited
          .map(({ name, used }) => (used === null ? name : `${name} (${size(used)})`))
          .join(', ')}.`}
    </p>
  );
}
