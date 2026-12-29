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
