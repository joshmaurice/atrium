# Claude's browser-check harness

This is test tooling, not product code. Claude uses it to run a round's
"§5.1 browser checks" against a **published** commit, before the operator's
DEV acceptance.
- **Why it exists:** the session's proxy refuses `dev.ewwb.dev`, so Claude
  can't test DEV directly. The harness runs the real code locally instead.
- **It was built** for library-sky (2026-10-22) and extended for
  edit-polish-3 (2026-10-23).
- **It was committed so a new session doesn't have to rebuild it.**

## What it is
- **`server.mjs`:** one Node process serving the checkout over HTTPS on two
  origins, `https://127.0.0.1:8443` and `:8444`. It also serves:
  - the real world server (`attachSessionHandlers` + `createWorld`), with
    WebSocket worlds at `wss://127.0.0.1:8443/w/<key>`;
  - local copies of the import map's esm.sh modules (`/vendor/…`);
  - generated libraries at `/assets/library/…`.
- **`h.py`:** Playwright (Python, sync API) helpers. `Page(browser, origin,
  ws_routes=…)` waits for the client to boot; it also has `connect`,
  `edit_on`, `ev`, `wait`, and `http`/`ctl`/`counts` for the server's
  controls.
- **`gen.mjs`:** generates two libraries in the production format, using
  `scripts/library-build` and its fake Poly Haven:
  - `small`: 8 models in 5 categories and 3 skies;
  - `heavy`: 30 models with 2048 textures, to reach the 512 MiB budget.
- **`group.gltf`:** a world with a rotated group whose child teleporter
  lands on spawn, for the `grp*` worlds.
- **`setup.sh <sha>`:** builds everything for one commit (below).
- **`checks/`:** the scripts each round ran. Each prints what it saw; the
  round's passdown says what was expected.
  - `checks/library-sky/c*.py`: the 14 library-sky checks, plus a few
    variants;
  - `checks/edit-polish-3/{a..f}.py`: edit-polish-3's checks 1–10 and its
    round-2 V1/V2;
  - `checks/scripting-4a/`: step 4a's §5.1 checks, with shared helpers in
    `anim.py`. `c1.py` is checks 1, 2, 2b and 3; `c4.py` is 4 and 5;
    `c6.py` is 6; `c7.py` is 7 and 8; `c8b.py` is the row right after
    placing a model; `c9.py` is 9; `clockprobe.py` prints each session's
    clock window and frame time; `r2.py` is round 2's four checks (Played, selected while loading, missing clip, discontinuity) and the two-owner-tab select; `sel.py` is the round-3 check: after a reload, Duplicate and Undo of rigged models keep a true outline and stay clickable, and every clip control fits the panel (round 2's code; it shows the bug); `sel3.py` is round 3's check of the fix: the same after a reload, stopped and playing, plus a static model, and the panel fit with a 250-character clip id (`FoxLong.glb`, made by `setup.sh`).
  - `checks/scripting-4b-1/`: step 4b-1's §5.1 checks. `c1.py` is checks 1, 2,
    3 and 7 (ids on the four add paths, Duplicate/Undo/Redo before and after a
    reload, the set-once leaf, a restart); `c4.py` is 4, 5 and 6 (the host
    line in two owner tabs, supersession, a visitor); `c8.py` is 8 (load
    healing, for a saved and a file world; it reads `$HARNESS_ROOT/server.log`,
    so start the server with its output there).
  - `checks/scripting-4b-2/`: see its README (it also lists the 28-script
    regression set).
  - `checks/halos-1/h1.py`: halos-1's browser checks (`PREBRIEF-halos.md`
    §9), on `checks/signin-sync/authserver.mjs`: run it with `phone`,
    `landscape` or `desktop`. **Since halos-1 the page opens with the gear and
    the planet; every other check opens `?bars=classic`** (the old bars), as
    `h.py`'s `Page` does by default. A harness root set up before halos-1 has
    the old `h.py`: copy the new one into `$HARNESS_ROOT/harness/`.
  - `checks/model-upload/mu1.py`, `mu2.py`: a model file from the device; zips,
    smaller models and Your files. On
    `checks/signin-sync/authserver.mjs` with `HOOKS=1` (`PREBRIEF-model-upload.md`).
  - `checks/pictures-notes/pn1.py`, `nt1.py`, `nt2.py`: pictures, notes, and what Claude Duet found (`PREBRIEF-pictures-notes.md`), on the same server as `mu1.py`.
  - `checks/undo-hold/h1.py`: the stuck drag-rule hold after an Undo
    (`PREBRIEF-undo-hold.md` §2.3). It runs on `signin-sync/authserver.mjs`
    with `HOOKS=1`, like `checks/scripting-4d/`.
    `h2.py` is the same with the move made by a handle drag (the gizmo's own
    events): on `8ff7000` the dragged move records a plain Move and undoes.
    `h3.py` is round 1's browser check (Undo, Redo, another object's move,
    a rotation refused, the drag rule, a scale Undo). `h4.py` makes 12
    mouse-like move drags on a spinning cube, each followed by Undo
    (`REVISION-undo-hold-round-2.md` §1).
    `h5.py` counts rebuilds of the Library tiles and the sky list in 2 s with
    a spinner running, and tries a real click on a tile
    (`REVISION-undo-hold-round-3.md` §1.1). `h3.py`'s check 4 is round 3's R5.
    `h6.py` checks that the Library still shows its tiles and that a sky
    picked in one tab shows in another (round 3's R4 must not freeze them).
  - `checks/signin-sync/`: **real sign-in**, unlike everything above.
    - `authserver.mjs` runs the real server (`packages/server/src/index.js`,
      with its own DB at `$HARNESS_ROOT/auth.db`, reset at each start) behind
      the same two HTTPS origins. It forwards `/api/*` and WebSocket upgrades
      with the browser's Host, Origin and Cookie. Start it instead of
      `server.mjs`, not as well: both use 8443/8444.
    - `c.py`: the round's §6.7 checks 1–6 and 8 (two tabs in one context);
      `c4b.py`: a connected tab's disconnect on an expired sign-in.
    - `repro.mjs <worktree> [--expect-fixed]`: the server-only reproduction.
    - `reg_run.sh <harness root> <label>` runs the 28-script regression set
      into `/tmp/reg/<label>/` (it starts `server.mjs` itself), and
      `regdiff.py` compares `/tmp/reg/base` with `/tmp/reg/r2` with numbers,
      ids and avatar names masked. With no saved baseline, run it on the base
      commit too, in a second harness root that symlinks the first one's
      `vendor`, `vsrc`, `khronos` and `lib-*`.

## Setup (about 2 minutes)
```bash
cd /home/claude/atrium            # the clone; the commit must be fetched into it
# (a clone elsewhere: set ATRIUM_REPO=<its path> for setup.sh and server.mjs)
git fetch origin refs/heads/workflow/<slug>:refs/remotes/origin/workflow/<slug>
devtasks/harness/setup.sh <published SHA>   # HARNESS_ROOT defaults to /tmp/atrium-harness
```
**Then start the server with the Bash tool's `run_in_background`** (a
`nohup … &` server dies when the reply ends):
```bash
HARNESS_ROOT=/tmp/atrium-harness node /tmp/atrium-harness/harness/server.mjs
```
**Run a check:**
```bash
HARNESS_ROOT=/tmp/atrium-harness python3 devtasks/harness/checks/edit-polish-3/a.py
```
**For a new commit,** run `setup.sh <new sha>` again (it moves the worktree)
and restart the server. Worlds live only in the server process, so a restart
gives fresh worlds.

## Worlds, controls and hooks
- **Worlds, by the key's prefix:**
  - `atr…`: `tests/fixtures/atrium.gltf` (it has a sky);
  - `ext…`: `space-ext.gltf` (external references);
  - `rel…`: `atrium.gltf` with a document-relative sky, which is refused by
    rule;
  - `grp…`: `group.gltf`;
  - anything else: `space.gltf`.
- **Visitors:** every socket is the owner unless the URL has `?visitor`.
- **`/__ctl?…` sets:**
  - `catalog=small|heavy|committed`;
  - `flaky=0|1` (`/skies/flaky.png` is 404 until set);
  - `missing=<path>` (that path returns 404);
  - `worldsDelay=<ms>` (`/api/worlds` answers after a delay).
- **`/__doc?key=<world key>`** returns the server's world, serialized as
  autosave does, without keeping it (a read-only look at the server's copy).
- **`POST /__put?key=<world key>[&kind=file]`** loads the posted glTF as that
  world, closing its sockets: as a saved document (`createWorldFromDocument`),
  or with `kind=file` as a file world (`createWorld`). Scripting-4b-1 check 8.
- **`/__save?key=<world key>`** serializes that world as autosave does
  (avatars excluded) and keeps the document. **`/__restart?key=…`** does the
  same, then closes every socket of that world. The next connect builds the
  world from the saved document, as a server restart does (scripting-4a
  check 6).
- **`/khronos/<file>`** serves `$HARNESS_ROOT/khronos/` (`Fox.glb`,
  `CesiumMan.glb`; `setup.sh` fetches them).
- **Counters:** `/__counts` gives request counts per path, and `/__reset`
  clears them.
- **The `app.js` it serves is patched** to expose:
  - `window.__mb` (the model bridge);
  - `window.__sky` (the sky loader);
  - `__lib()` (grid, picker, catalog, undo);
  - `__ep()` (forms, gate, `selected`, `selectedObj`, `gizmo`,
    `selectForEdit`, `modes`);
  - `__anim()` (`modelAnimations`, `animationControls`, `selected`), from
    scripting-4a on.

  **If a later `app.js` renames those lines, the patch silently misses** and
  `Page()` times out waiting for `window.__lib`. Update the `replace`
  strings in `server.mjs`.
- **Images:** `/skies/ok.png` is 2048 × 1024, and `/skies/big.png` is
  8192 × 4096, which is too large.

## Lessons (edit-polish-3 passdown §4.5, and scripting-4a)
- **Keep the viewport small for timing checks** (`anim.py`'s `SPage` uses
  480 × 360). SwiftShader takes about 150 ms a frame for two skinned models
  at 1280 × 800. A pong waits behind the frame, so the clock estimate is
  off by half that wait. That's a harness artifact; real hardware is
  around 60 fps.
- **Ground truth for clip time** is `performance.timeOrigin +
  performance.now()` in the page. A page's `Date.now` override doesn't
  touch it, and the harness server runs on the same machine.
- **Use a fresh world key per run** (`anim.fresh()`): worlds live as long as
  the server process, so a reused key keeps the last run's models.
- **Any check that stubs or holds WebSocket messages
  (`page.route_web_socket`) must wait with `page.wait_for_timeout(ms)`, not
  `time.sleep`.** The sync API forwards routed messages only during its own
  calls.
- **A structural request in flight blocks other adds** (1b-2), so add the
  other objects first.
- **WebGL runs on SwiftShader:** launch Chromium with `--use-gl=swiftshader
  --enable-unsafe-swiftshader --ignore-gpu-blocklist`. The scripts already
  do.
- **The real Poly Haven assets can't be fetched from the session;** the
  operator checks them on DEV. For animated models (step 4), Khronos's
  sample models can be fetched with a sparse `git clone` of
  `KhronosGroup/glTF-Sample-Assets` (`Models/Fox`, `Models/CesiumMan`) and
  served from the checkout.
