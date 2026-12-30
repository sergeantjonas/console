import type { ReactNode } from 'react';

/**
 * One row of Timeline: a shape, a name, what happened over time, and a figure. Every row has
 * these columns, also the one of the slider, so that the same moment stands below itself. On a
 * phone the time has a line of its own.
 */
export const LANE =
  'grid min-w-0 flex-1 grid-cols-[0.75rem_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-1 md:grid-cols-[0.75rem_9rem_minmax(0,1fr)_6.5rem] md:gap-x-4 lg:grid-cols-[0.75rem_15rem_minmax(0,1fr)_7rem]';
/** The part of a row that has the time. */
export const LANE_TIME = 'max-md:col-span-full max-md:row-start-2';
export const LANE_SIDE = 'text-right max-md:col-start-3 max-md:row-start-1 max-md:self-start';

/** A row that opens. In it there is place for another lane, and `LANE_BODY` for what is none. */
export const LANE_OPENS = '[&>summary]:px-2 [&>div]:pr-[1.9375rem] [&>div]:pl-2';
/** It begins below the name. */
export const LANE_BODY = 'md:pl-[1.75rem]';
/** A row that does not open leaves the room of the arrow. */
const LANE_ALONE = 'pr-[1.9375rem] pl-2';

export const Lanes = ({ children }: { children: ReactNode }) => (
  <ul className="-mx-2 flex flex-col">{children}</ul>
);

/** One that does not open. */
export const Lane = ({
  mark,
  name,
  side,
  children,
}: {
  mark: ReactNode;
  name: ReactNode;
  side: ReactNode;
  children: ReactNode;
}) => (
  <li className={`flex py-1.5 ${LANE_ALONE}`}>
    <div className={LANE}>
      {mark}
      <span className="min-w-0">{name}</span>
      <div className={`min-w-0 ${LANE_TIME}`}>{children}</div>
      <span className={LANE_SIDE}>{side}</span>
    </div>
  </li>
);

/** The slider and the times, right above the time of every row. */
export const Ruler = ({ children }: { children: ReactNode }) => (
  <div className={`-mx-2 flex ${LANE_ALONE}`}>
    <div className={LANE}>
      <div className="col-span-full min-w-0 md:col-span-1 md:col-start-3">{children}</div>
    </div>
  </div>
);
