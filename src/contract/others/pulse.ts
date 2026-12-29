// Written by `pnpm platform contract` from src/contract/others/pulse.json.
// `pnpm platform contract take pulse` brings what pulse has now, so change neither.

export interface Pulse {
  "GET /api/facts": {
    "200": {
      /**
       * Of the last 180 days, the newest first. Of what comes every minute only the changes are kept. Empty for a signal that pulse does not know.
       */
      facts: {
        id: string;
        /**
         * When it happened by the clock of the sender, and never later than when pulse heard it.
         */
        time: string;
        receivedAt: string;
        outcome: "ok" | "failed" | "skipped";
        text: string | null;
        /**
         * Everything else that the sender said, as it said it.
         */
        data: {
          [k: string]: unknown;
        };
      }[];
    };
    querystring: {
      source: string;
      type: string;
      subject: string;
      /**
       * How many at most, up to 100.
       */
      most?: number;
    };
  };
  "GET /api/numbers/container": {
    "200": {
      /**
       * Point i is from this moment + i × stepSeconds on, for stepSeconds long. The last one is the last that is complete, and every list is equally long.
       */
      from: string;
      stepSeconds: number;
      /**
       * null when it has none.
       */
      memoryLimitBytes: number | null;
      /**
       * The last 24 hours. null when nothing was measured.
       */
      memoryUsedBytes: (number | null)[];
      /**
       * The highest minute.
       */
      memoryUsedBytesHighest: (number | null)[];
    };
    "503": {
      statusCode: 503;
      error: string;
      message: string;
    };
    querystring: {
      server: string;
      /**
       * As the report of that server names it, such as "hello/app".
       */
      name: string;
    };
  };
  "GET /api/numbers/now": {
    "200": {
      servers: {
        name: string;
        /**
         * When it was measured.
         */
        at: string | null;
        /**
         * From 0 to 1, over the last 5 minutes.
         */
        processor: number | null;
        /**
         * Over the last 5 minutes.
         */
        receivedBytesPerSecond: number | null;
        /**
         * Over the last 5 minutes.
         */
        sentBytesPerSecond: number | null;
      }[];
      projects: {
        name: string;
        server: string;
        /**
         * When it was measured.
         */
        at: string | null;
        /**
         * The share of all cores of its server, over the last 5 minutes.
         */
        processor: number | null;
      }[];
      sites: {
        address: string;
        /**
         * When it was measured.
         */
        at: string | null;
        /**
         * Its last check. null while it is down.
         */
        answerMs: number | null;
      }[];
    };
    "503": {
      statusCode: 503;
      error: string;
      message: string;
    };
  };
  "GET /api/numbers/projects": {
    "200": {
      /**
       * Point i is from this moment + i × stepSeconds on, for stepSeconds long. The last one is the last that is complete, and every list is equally long.
       */
      from: string;
      stepSeconds: number;
      /**
       * Every project on a list, and each other one with a number in the period.
       */
      projects: {
        name: string;
        server: string;
        /**
         * false for what runs beside the projects of the list, and for one that is gone.
         */
        onList: boolean;
        /**
         * The first moment with a number in the last 30 days, the same for each period. A null before it is no gap. null when there is none.
         */
        since: string | null;
        /**
         * Of its containers and its database together.
         */
        memoryUsedBytes: (number | null)[];
        /**
         * The highest minute.
         */
        memoryUsedBytesHighest: (number | null)[];
        /**
         * The share of all cores of its server, from 0 to 1.
         */
        processor: (number | null)[];
        /**
         * The highest 5 minutes.
         */
        processorHighest: (number | null)[];
      }[];
    };
    "503": {
      statusCode: 503;
      error: string;
      message: string;
    };
    querystring: {
      /**
       * 144 points of 10 minutes, 168 of an hour, or 360 of 2 hours. A month is 30 days.
       */
      period: "day" | "week" | "month";
    };
  };
  "GET /api/numbers/servers": {
    "200": {
      /**
       * Point i is from this moment + i × stepSeconds on, for stepSeconds long. The last one is the last that is complete, and every list is equally long.
       */
      from: string;
      stepSeconds: number;
      servers: {
        name: string;
        /**
         * The first moment with a number in the last 30 days, the same for each period. A null before it is no gap. null when there is none.
         */
        since: string | null;
        /**
         * The newest in the period.
         */
        cores: number | null;
        /**
         * The newest in the period.
         */
        memoryBytes: number | null;
        /**
         * The newest in the period.
         */
        diskBytes: number | null;
        /**
         * The share of all cores that worked, from 0 to 1. null when nothing was measured.
         */
        processor: (number | null)[];
        /**
         * The highest minute.
         */
        processorHighest: (number | null)[];
        /**
         * All memory without what programs can still get.
         */
        memoryUsedBytes: (number | null)[];
        /**
         * The highest minute.
         */
        memoryUsedBytesHighest: (number | null)[];
        /**
         * The size without the free room.
         */
        diskUsedBytes: (number | null)[];
        /**
         * Over the network card of the server.
         */
        receivedBytesPerSecond: (number | null)[];
        /**
         * The highest minute.
         */
        receivedBytesPerSecondHighest: (number | null)[];
        /**
         * Over the network card of the server.
         */
        sentBytesPerSecond: (number | null)[];
        /**
         * The highest minute.
         */
        sentBytesPerSecondHighest: (number | null)[];
      }[];
    };
    "503": {
      statusCode: 503;
      error: string;
      message: string;
    };
    querystring: {
      /**
       * 144 points of 10 minutes, 168 of an hour, or 360 of 2 hours. A month is 30 days.
       */
      period: "day" | "week" | "month";
    };
  };
  "GET /api/numbers/sites": {
    "200": {
      /**
       * Point i is from this moment + i × stepSeconds on, for stepSeconds long. The last one is the last that is complete, and every list is equally long.
       */
      from: string;
      stepSeconds: number;
      /**
       * Every address of GET /api/sites.
       */
      sites: {
        address: string;
        /**
         * The first moment with a number in the last 30 days, the same for each period. A null before it is no gap. null when there is none.
         */
        since: string | null;
        /**
         * How long its answers took, over a new connection. null while it is down, and that is no gap.
         */
        answerMs: (number | null)[];
      }[];
    };
    "503": {
      statusCode: 503;
      error: string;
      message: string;
    };
    querystring: {
      /**
       * 144 points of 10 minutes, 168 of an hour, or 360 of 2 hours. A month is 30 days.
       */
      period: "day" | "week" | "month";
    };
  };
  "GET /api/runs": {
    "200": {
      /**
       * The deploys and the jobs of the last 30 days, the newest first. A job is all that is not about how a server, a container, a site, a certificate, a disk or a collector is.
       */
      runs: {
        source: string;
        type: string;
        subject: string;
        /**
         * Where its sender runs. null when that is on no server of ours.
         */
        server: string | null;
        /**
         * By the clock of the sender, and never later than when pulse heard it.
         */
        time: string;
        outcome: "ok" | "failed" | "skipped";
        text: string | null;
        /**
         * Only of a deploy.
         */
        deployNumber: number | null;
        /**
         * Only of a night of backups, as GET /api/facts has it.
         */
        databases:
          | {
              [k: string]: unknown;
            }[]
          | null;
      }[];
    };
  };
  "GET /api/sites": {
    "200": {
      /**
       * The clock of pulse when it sent this. The rest can come from its memory.
       */
      now: string;
      /**
       * When pulse last checked the sites. An old time means that nobody knows.
       */
      checkedAt: string;
      /**
       * In the order of the page.
       */
      groups: {
        id: string;
        name: string;
      }[];
      sites: {
        /**
         * What the page calls it: mostly its address.
         */
        name: string;
        /**
         * Without https. null for sites that are one line together.
         */
        address: string | null;
        /**
         * The id of a group.
         */
        group: string;
        /**
         * "down" after three failed checks in a row.
         */
        state: "up" | "down" | "unknown";
        /**
         * For "down" the first check that failed, for "unknown" when that began, and for "up" the first good check after the last outage, or `watchedFrom` when there was none.
         */
        since: string;
        /**
         * The first check, or 90 days ago when that is later.
         */
        watchedFrom: string;
        /**
         * Of the last 90 days, the oldest first, without overlap. At most 300: with more, the oldest are left out and `watchedFrom` is later.
         */
        outages: {
          /**
           * When it began.
           */
          from: string;
          /**
           * null while it lasts.
           */
          until: string | null;
        }[];
      }[];
      /**
       * When nobody knows how the sites were, the oldest first, without overlap. An outage ends where one begins.
       */
      gaps: {
        /**
         * When it began.
         */
        from: string;
        /**
         * null while it lasts.
         */
        until: string | null;
      }[];
    };
    "503": {
      statusCode: 503;
      error: string;
      message: string;
    };
  };
  "GET /api/state": {
    "200": {
      /**
       * When pulse last worked this out. When that is long ago, everything is unknown.
       */
      lastRoundAt: string | null;
      /**
       * What is open now, the oldest first.
       */
      problems: {
        id: string;
        /**
         * What is wrong. More can come, so show one that you do not know by its subject and its parts.
         */
        kind: string;
        /**
         * The project, server, group, address or database.
         */
        subject: string | null;
        /**
         * null for what runs on no server of ours.
         */
        server: string | null;
        /**
         * When it began, as far as pulse can tell.
         */
        since: string;
        /**
         * When pulse was sure.
         */
        openedAt: string;
        /**
         * Every signal that this one problem explains. With "failed" and "late", the first is what it is about.
         */
        parts: {
          source: string;
          type: string;
          /**
           * null when nothing was heard yet.
           */
          subject: string | null;
        }[];
        /**
         * "sent" when the owner was told, "waiting" when a message has yet to leave, and "none" when there is no message for this kind. More can come.
         */
        message: string;
      }[];
      /**
       * Of the last 7 days, what was over before its message could leave, the newest first. The owner was not told.
       */
      missed: {
        id: string;
        /**
         * What is wrong. More can come, so show one that you do not know by its subject and its parts.
         */
        kind: string;
        /**
         * The project, server, group, address or database.
         */
        subject: string | null;
        /**
         * null for what runs on no server of ours.
         */
        server: string | null;
        /**
         * When it began, as far as pulse can tell.
         */
        since: string;
        /**
         * When pulse was sure.
         */
        openedAt: string;
        /**
         * Every signal that this one problem explains. With "failed" and "late", the first is what it is about.
         */
        parts: {
          source: string;
          type: string;
          /**
           * null when nothing was heard yet.
           */
          subject: string | null;
        }[];
        closedAt: string;
      }[];
      signals: {
        source: string;
        type: string;
        /**
         * null when nothing was heard yet.
         */
        subject: string | null;
        /**
         * null for what runs on no server of ours.
         */
        server: string | null;
        /**
         * null for what belongs to no project.
         */
        project: string | null;
        /**
         * As the last round left it, so the fact can be a few seconds newer.
         */
        state: "fine" | "failed" | "late" | "unknown";
        /**
         * What the state alone does not say. More can come.
         */
        why: string | null;
        /**
         * When this state began. null until the first round after it was heard.
         */
        since: string | null;
        /**
         * The last time that it was good.
         */
        lastOkAt: string | null;
        /**
         * The newest one. null when nothing was heard yet.
         */
        fact:
          | {
              id: string;
              time: string;
              /**
               * When pulse heard it last. Its sender can send it again.
               */
              receivedAt: string;
              outcome: "ok" | "failed" | "skipped";
              nextBefore: string | null;
              text: string | null;
              /**
               * Everything else that the sender said, as it said it.
               */
              data: {
                [k: string]: unknown;
              };
            }
          | null;
      }[];
    };
  };
}
