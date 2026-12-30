# console

Shows the owner what needs them, and what runs where.

For own use, without support. It has no licence.

## Working on it

You need pnpm and Docker. pnpm fetches the right Node itself: the version is in
`package.json`, and the Node on your machine is not used or changed.

```sh
pnpm dev                # the page on http://localhost:5173, the API behind it
pnpm verify             # the checks a change has to pass
pnpm format             # fixes formatting and what the linter can fix
pnpm platform contract  # writes contract.json, after a change to a route that others use
pnpm pictures           # takes the pictures in portfolio/ again, with made-up data
```

`pnpm dev` gives the server a free port, so two projects can run at once. The page
of the second one is then on the next port, which Vite prints.

`pnpm verify` stops at the first check that fails. A name runs one check alone,
such as `pnpm verify api`. The checks are:

1. `setup`: the project fits the installed version of `@vyoh/platform`, and its
   tests measure its look. When it does not fit, `pnpm platform update` writes what
   is missing.
2. `format`: formatting and lint
3. `types`: types
4. `contract`: `contract.json` fits the routes and breaks nothing for its users
5. `api`: API tests
6. `build`: build of the page and the image, with the page's size
7. `page`: page tests against that image, at phone size in WebKit and at desktop
   size in Chromium

The last one fetches both browsers the first time, about 170 MB. `pnpm pictures` needs
Chromium too, and makes `dist/web` again.

Between `contract` and `api` comes `copies`: pulse still does what the copy of its
contract in `src/contract/others` says. When it does not, run
`pnpm platform contract take pulse`.

## What it shows

The page asks its own server every 15 seconds, and that server asks
[pulse](https://github.com/sergeantjonas/pulse) with a key. So the key never reaches the
browser. The server also asks once a minute without a visitor, and keeps the last answer in
its memory. There is no database.

There are two views. **Overview** says how everything is now: what needs the owner, the moment
that all graphs share, the servers, the projects with their memory, the sites with the backups,
and the jobs. **Timeline** says what happened when: the same on one line of time below the
slider, with each run of a job as a dot, but for the collecting of Prism. Above the clock are the
disks and the backups, with days of their own, and at the bottom a map of what still fits. The
plan is in [`docs/pulse.md`](https://github.com/sergeantjonas/platform/blob/main/docs/pulse.md)
of the platform repo.

- **Everything is unknown,** with the age of the last answer, when pulse does not answer,
  refuses the key, breaks its contract, or did no round for 2 minutes. The same goes for
  a page that gets nothing from the console itself. After a restart of the console there
  is no last answer until pulse gives one.
- **The top is only green** when nothing is open and pulse calls nothing late, failed or
  unknown. Pulse can wait a few minutes before it makes a problem of what is late.
- **The graphs** come from `GET /api/numbers?period=`, which puts four answers of pulse on the
  same steps, `GET /api/numbers/now` and `GET /api/runs`. The server keeps the last of each,
  and asks for those of a day every 10 minutes without a visitor. The page asks every minute, a week
  or month every 10 minutes, and only while it is in view.
- **When the numbers over time do not answer,** one line below the slider says so. Memory and disk
  of now come from the state, and deploys, outages and nights from pulse itself, so they stay.
- **The view and the period** are in the address, as in `?view=timeline&period=week`. Without a
  period it is a day. Without a view it is the one of last time in that browser
  (`src/web/view.ts`), and Overview the first time.
- **A row of Timeline** has the columns of `src/web/lane.tsx`, as the slider has, so that the same
  moment stands below itself. A project, a job and a site open to the same in both views.
- **The map** divides the memory of a server by the limits of what runs there, because these say
  what still fits (`src/web/map.ts`). What has no limit has no size, and is named below it.
- **The words at the graph of a disk** follow from what pulse found: rough without a problem, and
  exact with one (`sayRoom` in `src/web/numbers.ts`).
- **The memory of one container** is asked only while a problem with it is open. The server
  refuses every other one.
- **The sites** are all that pulse checks, each by its own address, with how fast it answers. The
  row opens to its outages of 90 days.
  Low is fine, high is down, and a dot is a time that nobody saw. They are unknown when the
  last check is more than 3 minutes old. The first day of a site counts from its first check
  on, where the public status page wants half a day.
- **The jobs** are everything else that reports: backups, copies, scripts, the update bot and
  Prism. A type that the page does not know is there by its subject. Prism collects the apps
  every hour, and pulse leaves that out of its runs, so it has no row in Timeline.
- **A row that opens** asks for its history at that moment, through `GET /api/history`, which
  passes on `GET /api/facts` of pulse. It gives only what is in the last state.
- **A backup is good** when it was made, tested, and stored in every place. A night is a day in
  Brussels, and its last round counts. "none came" is only for a night that pulse could have
  heard of: not before its first one, and not when pulse was away for more than an hour
  (`src/web/nights.ts`).
- **Every age goes on by itself,** by the clock of the server (`src/web/times.tsx`).
- **A kind of problem that the page does not know** is shown by its own name and its
  subject. The ones that it knows have their words in `src/web/words.ts`.
- **What is wanted, a hold and the state of a container** come from the reports of the
  deployers. Pulse passes them on, but its contract does not name them. The page leaves
  out what is missing (`src/web/model.ts`).

`pnpm dev` has no real key, so the page then says that. To see the real state, set
the key in the terminal, where it does not show:

```sh
read -rs PULSE_KEY
export PULSE_KEY EXAMPLE_SECRETS=false
pnpm dev
```

The days of the tests, good and bad, are in `tests/samples.ts`. Their names and numbers are
examples.

## The pipeline

GitHub runs `pnpm verify` on every pull request. After a merge it runs it again
on `main`, uploads the tested image to `ghcr.io` under the hash of its commit,
and brings it live at `console.vyoh.gg`. That last job is skipped until the
repo has a variable `DEPLOYS` with the value `on`.

`pnpm platform launch` sets all of this up. It takes two runs, and says after the
first one what to do in between.

```sh
pnpm run deploy <commit>   # goes back to a commit, and holds the next merges
pnpm run deploy --release  # ends the hold with the newest commit of main
```

Going back holds the deploys, because the next merge would bring the fault back.
A merge during a hold still uploads its image, and its run then fails and says
how to release the hold.

## Where things are

| Path             | What                                                         |
| ---------------- | ------------------------------------------------------------ |
| `platform.jsonc` | name, address and audience of the project                    |
| `contract.json`  | what other projects may use, written by a command            |
| `src/contract/`  | the shape of what the API answers, shared by server and page |
| `src/server/`    | the API                                                      |
| `src/web/`       | the page, with its look in `look.css`                        |
| `docs/look.md`   | what the look is for, to fill in before the first screen     |
| `portfolio/`     | what the site with all my apps shows of this one             |
| `scripts/`       | takes the pictures for it, from the built page               |
| `tests/`         | API tests (`*.test.ts`), page and image tests (`*.spec.ts`)  |
| `.github/`       | the pipeline, the same in every project                      |

The server is `@vyoh/server`: it answers `/health` with the commit and the
deploy number, and serves the built page. The checks, the image and the deploy
are `@vyoh/platform`. The button, and what else projects share of how they look, is
`@vyoh/ui`.
