import { Bar } from '@vyoh/ui/bars';
import { Disclosure } from '@vyoh/ui/disclosure';
import { bytes, duration, moment } from './format.ts';
import type { Amount, ServerView } from './model.ts';
import { Containers, Figure, Shape, Word } from './parts.tsx';

export function Server({
  server,
  now,
  isLost,
}: {
  server: ServerView;
  now: Date;
  isLost: boolean;
}) {
  const { name, status, heardAt, disk, memory, others } = server;
  const isOld = isLost || status.mark === 'late' || status.mark === 'unknown';
  const memoryOfOthers = others.reduce((sum, one) => sum + (one.memory ?? 0), 0);
  return (
    <article
      aria-label={name}
      className="flex flex-col overflow-hidden rounded-lg border border-border bg-card"
    >
      <div className="flex flex-1 flex-col gap-3 px-3.5 py-3 sm:px-4">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
          <Shape mark={status.mark} />
          <h3 className="font-medium">{name}</h3>
          <Word status={status} />
          <span className="ml-auto text-muted-foreground">
            {heardAt ? (
              <>
                heard <Figure>{duration(now.getTime() - Date.parse(heardAt))}</Figure> ago
              </>
            ) : (
              'never heard'
            )}
          </span>
        </div>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5">
          <Room label="Disk" amount={disk} isOld={isOld} />
          <Room label="Memory" amount={memory} isOld={isOld} />
        </dl>
        {isOld && heardAt && (
          <p className="text-[0.8125rem] text-muted-foreground">
            {isLost ? 'Not known now.' : `Nothing since ${moment(heardAt, now)}.`} These are the
            last numbers.
          </p>
        )}
      </div>
      {others.length > 0 && (
        <Disclosure
          className="border-t border-border [&>summary]:px-3.5 sm:[&>summary]:px-4 [&>div]:px-3.5 sm:[&>div]:px-4"
          summary={
            <span className="text-muted-foreground">
              {others.length} other {others.length === 1 ? 'container' : 'containers'}
              {memoryOfOthers > 0 && (
                <>
                  , <Figure>{bytes(memoryOfOthers).join(' ')}</Figure>
                </>
              )}
            </span>
          }
        >
          <Containers containers={others} isOld={isOld} />
        </Disclosure>
      )}
    </article>
  );
}

function Room({ label, amount, isOld }: { label: string; amount: Amount | null; isOld: boolean }) {
  if (!amount) {
    return (
      <>
        <dt className="text-muted-foreground">{label}</dt>
        <dd className="col-span-2 text-muted-foreground">not reported</dd>
      </>
    );
  }
  const [free, unit] = bytes(amount.total - amount.used);
  const [total, unitOfTotal] = bytes(amount.total);
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="contents">
        <Bar value={amount.used} max={amount.total} className={isOld ? 'opacity-50' : ''} />
        <span className="text-right text-muted-foreground">
          <Figure className={isOld ? '' : 'text-foreground'}>{free}</Figure>
          {unit === unitOfTotal ? '' : ` ${unit}`} free of <Figure>{total}</Figure> {unitOfTotal}
        </span>
      </dd>
    </>
  );
}
