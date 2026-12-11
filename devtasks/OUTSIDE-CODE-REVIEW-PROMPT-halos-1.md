You are an outside reviewer for Atrium, an open-source multiplayer glTF browser
(Node.js + Three.js, ES modules, no build step, pnpm workspaces). Review the
IMPLEMENTATION of one round, `halos-1`, before it is released.

**What it changes** (client only; no protocol, server or stored-data change):
the two rows of buttons at the top of the page are replaced by two icons in
the bottom-right corner. A gear opens "your halo" (sign in, your saved worlds,
go to an address, Walk or Orbit, Home); a blue-and-green ringed planet opens
"the world's halo" (this world's name and address, Edit or Inspect, Public and
Delete). Each icon opens an arc of round items; an item opens a sheet that
holds the page's EXISTING controls, moved there with their ids and handlers,
never rebuilt. A few things stay on screen without opening anything: the
sign-in notice, Undo, Redo and a Done button while Edit is on, Done while
Inspect is on, and a chip naming what is on the clipboard (a tap pastes).
The planet's dot shows the connection. `?bars=classic` in the address must give
exactly the old page; the test harness uses it for every older check.

**Your job** is to find what is wrong, missing or risky in the code, before
release. It is read-only: don't push, don't open PRs, and don't touch any
deployed site.

Repository: https://github.com/joshmaurice/atrium (public)
Branch: claude/halos-1
Review commit: cb3e00b089ade8535d4d62dab5d18eaeb6e817b4
Base: 6656e2968d60cecb44e90c2e9c7b380313089dec (main; PROD runs e129086f,
which differs from it only in devtasks/ notes and the README).
Contract: devtasks/PREBRIEF-halos.md (Rev 1.0): §3.3 the rules already in
force that must be kept, §4 where every control goes, §5 rules R1–R12, §7
decisions, §11 what a sketch showed, §12 as built.
devtasks/HANDOFF-halos-1.md is the implementer's record. Read it, but test its
claims rather than trusting them.
A fresh-agent check already ran on the previous commit (03d6aa8e); its report
is devtasks/REVIEW-halos-1-fresh.md and HANDOFF-halos-1.md §2a says how each
finding was fixed in this commit. Check those fixes too, and look for what it
missed.

**Please put the reviewed 40-character SHA in the FIRST LINE of your review,
and say which model you are.**

STEP 1 — GET THE CODE
  git clone https://github.com/joshmaurice/atrium && cd atrium
  git fetch origin claude/halos-1 && git checkout cb3e00b089ade8535d4d62dab5d18eaeb6e817b4
  git diff 6656e2968d60cecb44e90c2e9c7b380313089dec HEAD -- . ':!devtasks'
Say whether the clone worked. If it didn't, quote the error and read the
change and the files at the pinned commit instead:
  https://github.com/joshmaurice/atrium/compare/6656e29...cb3e00b
  https://raw.githubusercontent.com/joshmaurice/atrium/cb3e00b089ade8535d4d62dab5d18eaeb6e817b4/<path>
A source-only review is still valuable; label it as one.

STEP 2 — IF YOU HAVE A CLONE, RUN IT (Node 22, pnpm 10)
  pnpm install --frozen-lockfile
  (cd apps/client && node --test tests/halo-model.test.js)
  (cd apps/client && node --test tests/*.test.js)     # the whole client suite, about 1,935 tests
The browser harness (devtasks/harness/, see its README) runs the real page
against the REAL server with real sign-in for Playwright:
  HARNESS_ROOT=/tmp/atrium-harness devtasks/harness/setup.sh $(git rev-parse HEAD)
  HARNESS_ROOT=/tmp/atrium-harness node devtasks/harness/checks/signin-sync/authserver.mjs &
  HARNESS_ROOT=/tmp/atrium-harness python3 devtasks/harness/checks/halos-1/h1.py phone
Start servers as long-lived background processes.

THE FILES THAT MATTER
  apps/client/src/halo-model.js    (new, pure) youItems, worldItems, chipsFor,
                                   connectionOf, planetTitle, homeReason, arcLayout
  apps/client/src/halo-view.js     (new) createHaloView: the icons, the arc,
                                   the sheets, the chips, refresh(), close()
  apps/client/src/app.js           HALOS_ON and refreshHalos (near the imports);
                                   renderAuthState; renderWorldList (the switch
                                   and Delete moved to #wb-world-actions);
                                   setConnectionState; showWorldName;
                                   updateInspectControls; setInspectMode;
                                   copyNode; refreshEditActions;
                                   haloState, goHome and the view's creation
                                   (the end of the file)
  apps/client/index.html           the head script setting html.halos; the
                                   CSS block under "halos-1"
  devtasks/harness/h.py and 12 check scripts: they now open ?bars=classic

WHERE TO SPEND THE TIME, in order
1. **"Moved, not rebuilt" (R6).** The app goes on writing to the moved
   controls (style.display, disabled, textContent, classList). Find any
   control that stops working, shows when it shouldn't, or can't be reached
   once it lives in a sheet, and any `document.getElementById` in app.js that
   can now return null. The saved-worlds row is rebuilt on every refresh and
   its switch and Delete are then moved to the world halo: can they end up in
   the wrong place, twice, or nowhere (a refresh while a sheet is open, a
   sign-out, a list drawn before the view exists)?
2. **The rules already in force (§3.3).** signin-sync I4: the sign-in notice
   must be readable without opening anything (it hides while a halo is open
   and returns on close; is that enough?). copy-objects K9: the visibility
   note beside the Public switch. small-fixes R12–R14: choosing a saved world
   opens it; Public and Delete act on the world you are in; deleting the world
   you are in takes you home.
3. **Timing and refresh.** `refreshHalos()` runs on every edit tick (a
   behaviour can tick 35 times a second). Can it rebuild DOM under a press,
   steal focus, or cost too much? Is anything stale because no refresh runs
   when it changes (the paste rule, the world's name, a sign-in in another
   tab)?
4. **Input.** The capture-phase Escape listener vs the app's own Escape uses
   (the selection's "go up", the teleport failure panel); the scrim (a tap on
   the view while a halo is open must do nothing but close it); pointer lock;
   touch on a phone (the arc and sheets vs the touch stick and First person
   at the bottom left); keyboard focus and screen-reader labels.
5. **Home and the chips.** `goHome()` while connected, not connected,
   connecting, cross-origin; `atHome`; the clipboard chip's paste path and
   its message when paste can't run; Done in Edit and in Inspect.
6. **`?bars=classic`.** Is it truly the old page, DOM, CSS and behaviour, with
   nothing from the halos leaking into it? Any harness check whose page path
   was missed?

WHAT TO REPORT
The SHA and your model on the first line, then whether you could clone and
run. A verdict: APPROVE, APPROVE WITH NITS, or CHANGES REQUESTED. Then
findings as MUST-FIX, SHOULD-FIX and NIT, each with the file and line, what
is wrong, how you know (a run and its output, or the exact code you read), and
a suggested fix. Then what you checked and found fine. Plain and specific.
