# Handoff: the object-sections round is released; the next round isn't chosen

**Written:** 2026-12-17, about 13:50 PT, at the end of a long session. **Branch:** `claude/object-sections`.
**Read with:** `PREBRIEF-object-sections.md` (the whole round, §1 to §36; §30 to §36 for its last step) and
`NOTES-2026-12-13-halo-groups-and-agenda.md` (the aim, and the list to choose from).

## 1. Where things stand (check it live: `release_status`)
| Where | Commit | State |
| --- | --- | --- |
| DEV, MAIN, PROD | `bfce00b` | COMPLETE, all healthy (13:50 PT) |
| `claude/object-sections` | after `bfce00b` | notes only; nothing to deploy |

Nothing is under way and nothing waits for the operator. **Start the next round on a new branch from this branch's tip**, not
from `main`, or these notes are left behind.

## 2. The next round: the operator chooses
He was given a list on 2026-12-17 and hasn't chosen. **Ask him; don't start one.**
- **The trail (H3):** Back, and a way to retrace where you've been.
- **The sky's halo; halos on avatars.**
- **Halos a user can set up:** what they hold, and how they are laid out, kept apart (his rule), and where a preference such as the
  Edit switch is kept.
- **Pictures in a halo; full rings for items,** not only the small cards.
- **Small leftovers** (§36 of the brief): the grey hint line that can hardly be read on a phone; the Library's card on a phone on its
  side; a long press on the ground that offers Add. Older ones are in the agenda's §5.
- **The world in the page's address: not a plan.** It was Claude's idea, and on 2026-12-13 the operator wasn't sure it is wanted at
  all (`HANDOFF-halo-groups.md` §3). On 2026-12-17 Claude recommended it first, having missed that, and said it would make a
  reload return to the same world. **That already works:** the tab remembers its world (RC-L8 in `PREBRIEF-reconnect.md`).
  What it would add is bookmarks and links to a world. Only if he asks for it.
- A **Patreon update** on this round was offered, not asked for.

## 3. How he works
- **Cost matters:** he is on the $20 plan. A new session for each round; no subagents unless he asks; weigh what a check costs.
- **Short, plain replies:** he reads on a phone, and sometimes speaks. Say what changed for someone using it, what to try, and
  what he has to decide.
- **A deploy command goes in a code block of its own, with the command to watch it.** Only he deploys. Fill in the full SHA.
- **The order of a round:** a pre-brief with the decisions he has to make; the build, in parts; he tries each on DEV; Claude Duet's
  fresh check (a prompt in `devtasks/`, pinned to a SHA); fixes; DEV again; MAIN and PROD.
- **His "ok" may mean "deployed" or "accepted".** Look at `release_status` and say which you took it as.
- **Look in the notes before recommending a feature:** see the world in the address, above.

## 4. Commands (the operator's, as root on the host)
DEV, then watch it:
```
setsid nohup atrium-deploy-gate "dev <SHA>" > /root/atrium-dev-deploy.log 2>&1 < /dev/null &
tail -f /root/atrium-dev-deploy.log
```
MAIN, after he accepts DEV (each approval lasts 15 minutes):
```
atrium-main-approve <SHA> && atrium-deploy-gate "main <SHA>"
```
PROD, then watch it:
```
atrium-prod-approve <SHA> && (setsid nohup atrium-deploy-gate "prod <SHA>" > /root/atrium-prod-deploy.log 2>&1 < /dev/null &)
tail -f /root/atrium-prod-deploy.log
```
The SHA must be the one DEV runs: the notes committed after a build aren't deployed.

## 5. Setting up, and what this session learned
- **Set up:** clone, `pnpm install --frozen-lockfile`, then `HARNESS_ROOT=/tmp/ah devtasks/harness/setup.sh <published SHA>`, and start the
  server with `HARNESS_ROOT=/tmp/ah node /tmp/ah/harness/server.mjs` in the background. `ln -s /tmp/ah /tmp/atrium-harness` for the older
  scripts with that path in them.
- **To check code that isn't committed:** copy `apps/client/src` and `index.html` over `/tmp/ah/wt/apps/client/`. `rsync` isn't there.
  Without the copy the harness serves the old code and everything seems to pass.
- **Client tests:** `(cd apps/client && node --test tests/*.test.js)`: 2,313 pass, 1 skipped, at `bfce00b`.
- **Browser checks for this round:** `checks/object-sections/os1.py` to `os9.py`, with `phone`, `landscape` or `desktop`. A full round takes
  about 25 to 40 minutes, two at a time. `os8.py` needs a time limit over 400 s. With two running, a timing check in `os4.py`,
  `os7.py` or `os8.py` can fail: run that script alone before calling it noise.
- **Known, not a regression:** scripting-4b-2's `f1b.py` and `f2.py` stop at a 500 from the test server for the lights world (§18).
- **Break the code on purpose** to see that a new test notices. `panel-wiring.test.js` shows how to test `app.js`'s own functions;
  Duet's S-2 was that nothing did.
- **No real phone can be used from a session:** the keyboard and the file picker are simulated, so ask him to try those.
- **Not heard back on:** Import… with the picker cancelled, Paste's note, and the keyboard over the Rename card. He released after
  being asked to try the first; nothing is known to be wrong.
