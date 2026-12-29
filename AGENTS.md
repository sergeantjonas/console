# console

What is unusual here. The README has the commands and the layout.

- **`portfolio/` is what Prism shows of this app,** and all of it is public after the merge. Before
  a merge that changes it, `pnpm --dir ../prism check-entry "$PWD"` passes, and Jonas looks at the
  pictures and says yes, every time.
- **The pictures in `portfolio/` come from `pnpm pictures`,** and never from the real app. What they
  show is in `scripts/made-up.ts`, and not in the samples of the tests, which have real names. A
  request without an answer there stops it, so add one that is made up too.
- **Node comes from pnpm.** `package.json` pins it and pnpm downloads it. Run
  everything through `pnpm`: a bare `node` is the machine's own, which may be
  older.
- **The server's TypeScript is not built.** Node runs `src/server` and
  `src/contract` as they are. So imports name the file with its `.ts`, type
  imports say `import type`, and enums and parameter properties do not work.
- **The server's code is `src/server` and `src/contract`.** Only these two reach
  the image. Code elsewhere works on a laptop, and a route that loads it with
  `import()` fails only when it is live.
- **The server has another port at every `pnpm dev`.** Ask the API through the
  address of the page, as in `http://localhost:5173/api/state`. Vite prints that
  address, and takes the next port when another project runs.
- **The API lives under `/api`,** in every project. What is missing there gets a
  404 as JSON. Any other address gets the page, unless it looks like a file.
- **Every route has a schema for its answer,** in `src/contract`. A field that
  the schema does not have is left out of the answer without a word. Put routes
  in a plugin, as in `src/server/state.ts`: the server refuses one that is added
  to the app directly.
- **`contract.json` is written by `pnpm platform contract`,** and holds only the
  routes that say who uses them. Commit it with the change. A change that breaks
  a user fails `pnpm verify`. The README of `@vyoh/platform` says how to rename
  or remove something.
- **`src/contract/others` is written by a command too,** from the contract of
  another project: `pnpm platform contract take <account>/<repo>`. Take it over
  again when `pnpm verify` says that the other project changed.
- **`src/contract` uses `zod/mini`,** because the page loads it too.
- **The page asks the server with `ask()`** from `@vyoh/server/page`, and never with
  `fetch`. It checks the answer against the contract, and its errors say whether
  asking again can help.
- **Refuse a request with `Refusal`** from `@vyoh/server`. Its text and its list are for
  the visitor. `ask()` gives both to the page, so a form can show each message beside
  its field.
- **Errors in the page end in the log of the server,** as `an error in the page`. An
  error that your own code catches is only there when it calls `report()`.
- **The look is `src/web/look.css`, for the reasons in `docs/look.md`.** When the
  answers there are still empty, ask the owner for them before the first screen.
  Colours, fonts and corners come from the look, with classes such as `bg-card` and
  `text-muted-foreground`: write none of your own in a component. Each colour has
  both of its values in `light-dark()`.
- **Buttons, rows that open and the switch for light and dark come from `@vyoh/ui`,**
  and so do the classes for a field. Its README has the list. For another look, set a
  token in `look.css` first, and otherwise write a rule on the class of the part in
  `styles.css`. Make a part of your own only when neither is enough. A component that
  is copied from shadcn takes on the look by itself.
- **`checkLook` in `tests/page.spec.ts` measures whether the look can be read.**
  `pnpm verify` refuses a project whose tests do not call it.
- **Only `dependencies` reach the image.** What the server imports goes there.
  What the page imports goes in `devDependencies`, because Vite bundles it.
- **`.github/workflows/pipeline.yml` is the same in every project.** The
  Dockerfile, the checks and the shared settings come from `@vyoh/platform`. A
  change to any of these is a change for all projects, in
  `github.com/sergeantjonas/platform`.
- **After a new version of `@vyoh/platform`, run `pnpm platform update`** and
  commit what it writes. Until then `pnpm verify` can fail at its first check.
  `@vyoh/server` and `@vyoh/ui` always get the same version.
- **Install scripts of dependencies do not run,** and a version must be a day
  old before pnpm installs it. Both are settings in `pnpm-workspace.yaml`. A new
  dependency that needs its script stops the install until it is listed there.
- **A new pnpm version changes two things** in `packageManager`: the number and
  the hash behind it.
- **Run `pnpm verify` before a commit.** Its last two checks need Docker.
