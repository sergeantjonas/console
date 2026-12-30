import type { ReactNode } from 'react';
import type { Disks, Graphs, Latest, Run } from '../contract/numbers.ts';
import { Backups } from './backups.tsx';
import { Job } from './jobs.tsx';
import type { View } from './model.ts';
import type { Timeline } from './numbers.ts';
import { DeployKey, OutageKey, Section } from './parts.tsx';
import { Project } from './projects.tsx';
import { Server } from './servers.tsx';
import { Sites } from './sites.tsx';

/** What both views get. */
export type OfView = {
  /** Which time the graphs show. Each view has its own place for it. */
  clock: ReactNode;
  view: View;
  graphs: Graphs | null;
  latest: Latest | null;
  disks: Disks | null;
  time: Timeline;
  now: Date;
  isLost: boolean;
  runs: Run[] | null;
  /** When pulse gave the runs. */
  runsAt: string | null;
  areRunsAway: boolean;
};

/** How is everything now? */
export function Overview({
  clock,
  view,
  graphs,
  latest,
  disks,
  time,
  now,
  isLost,
  runs,
  runsAt,
  areRunsAway,
}: OfView) {
  const jobs = [view.jobs.slice(0, Math.ceil(view.jobs.length / 2))];
  if (view.jobs.length > 1) jobs.push(view.jobs.slice(Math.ceil(view.jobs.length / 2)));
  return (
    <>
      {clock}
      {view.servers.length > 0 && (
        <Section title="Servers">
          <div className="grid gap-3 md:grid-cols-2">
            {view.servers.map((server) => (
              <Server
                key={server.name}
                server={server}
                numbers={graphs?.servers.find(({ name }) => name === server.name)}
                latest={latest?.servers.find(({ name }) => name === server.name)}
                disks={disks}
                time={time}
                now={now}
                isLost={isLost}
              />
            ))}
          </div>
        </Section>
      )}
      {view.projects.length > 0 && (
        <Section title="Projects, their memory" side={<DeployKey />}>
          <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
            {view.projects.map((project) => {
              const isIt = (one: { name: string; server: string }) =>
                one.name === project.name && one.server === project.server;
              return (
                <Project
                  key={`${project.server}/${project.name}`}
                  project={project}
                  numbers={graphs?.projects.find(isIt)}
                  latest={latest?.projects.find(isIt)}
                  runs={runs}
                  areRunsAway={areRunsAway}
                  time={time}
                  gaps={view.gaps}
                  now={now}
                />
              );
            })}
          </ul>
        </Section>
      )}
      <Section title="Sites and backups" side={<OutageKey />}>
        <Sites
          groups={view.groups}
          graphs={graphs}
          latest={latest}
          time={time}
          now={now}
          backups={
            <Backups
              jobs={view.jobs}
              runs={runs}
              answeredAt={runsAt}
              isAway={areRunsAway}
              gaps={view.gaps}
              now={now}
            />
          }
        />
      </Section>
      {view.jobs.length > 0 && (
        <Section title="Jobs">
          <div className="grid items-start gap-3 min-[60rem]:grid-cols-2">
            {jobs.map((some) => (
              <ul
                key={some[0]?.key}
                className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card"
              >
                {some.map((job) => (
                  <Job key={job.key} job={job} gaps={view.gaps} now={now} />
                ))}
              </ul>
            ))}
          </div>
        </Section>
      )}
    </>
  );
}
