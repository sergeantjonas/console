import { NightsOfEach, nightlyOf } from './backups.tsx';
import { moment } from './format.ts';
import { JobLane } from './jobs.tsx';
import { Lanes } from './lane.tsx';
import type { OfView } from './overview.tsx';
import { DeployKey, OutageKey, Section } from './parts.tsx';
import { Project } from './projects.tsx';
import { WhatFits } from './rooms.tsx';
import { DiskOf, ServerLanes } from './servers.tsx';
import { SiteLanes } from './sites.tsx';

/**
 * What happened when, and what else happened then? All of it stands on one line of time, but
 * for what moves slowly: that is above the clock, with days of its own.
 */
export function Timeline({
  clock,
  view: { servers, projects, groups, jobs, gaps },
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
  const asOf = areRunsAway && (
    <span className="text-xs text-muted-foreground">
      {runsAt ? `as of ${moment(runsAt, now)}` : 'the earlier runs did not come'}
    </span>
  );
  const withRuns = jobs.filter(({ hasRuns }) => hasRuns);
  return (
    <>
      {servers.length > 0 && (
        <Section title="Room and backups" side={asOf}>
          <div
            className={`grid gap-x-5 gap-y-4 rounded-lg border border-border bg-card px-3.5 py-3 sm:grid-cols-2 sm:px-4 ${nightlyOf(jobs).length > 0 ? 'lg:grid-cols-4' : ''}`}
          >
            {servers.map((server) => (
              <DiskOf key={server.name} server={server} disks={disks} now={now} isLost={isLost} />
            ))}
            <NightsOfEach
              jobs={jobs}
              runs={runs}
              answeredAt={runsAt}
              gaps={gaps}
              now={now}
              isAlone
            />
          </div>
        </Section>
      )}
      {clock}
      {servers.length > 0 && (
        <Section title="Servers">
          <div className="flex flex-col gap-5">
            {servers.map((server) => (
              <ServerLanes
                key={server.name}
                server={server}
                numbers={graphs?.servers.find(({ name }) => name === server.name)}
                latest={latest?.servers.find(({ name }) => name === server.name)}
                time={time}
                now={now}
                isLost={isLost}
              />
            ))}
          </div>
        </Section>
      )}
      {projects.length > 0 && (
        <Section title="Projects, their memory" side={<DeployKey />}>
          <Lanes>
            {projects.map((project) => {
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
                  gaps={gaps}
                  now={now}
                  isLane
                />
              );
            })}
          </Lanes>
        </Section>
      )}
      {withRuns.length > 0 && (
        <Section title="Jobs" side={asOf}>
          <Lanes>
            {withRuns.map((job) => (
              <JobLane
                key={job.key}
                job={job}
                runs={runs}
                runsAt={runsAt}
                areRunsAway={areRunsAway}
                time={time}
                gaps={gaps}
                now={now}
              />
            ))}
          </Lanes>
        </Section>
      )}
      <Section title="Sites, how fast they answer" side={<OutageKey />}>
        <SiteLanes groups={groups} graphs={graphs} latest={latest} time={time} now={now} />
      </Section>
      {servers.length > 0 && (
        <WhatFits servers={servers} projects={projects} now={now} isLost={isLost} />
      )}
    </>
  );
}
