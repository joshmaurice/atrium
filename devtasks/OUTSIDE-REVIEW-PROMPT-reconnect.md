# Fresh check: the reconnect round

You are checking one change in Atrium, a multiplayer glTF browser (plain ES
modules, no build step; a Node server and a three.js page). **Review only;
change nothing on any branch or deployed site.**

**Repository:** `joshmaurice/atrium`, branch `claude/reconnect`, pinned to
`24891594c35f2b327a9767d84c31c8b6c829fb50`. The change is everything after
`2fbe1f9` (main): `git diff 2fbe1f9 2489159`. A later tip adds only this
prompt.

**Read first:** `AGENTS.md`; `devtasks/PREBRIEF-reconnect.md` (the problem,
the decisions RC-L1 to RC-L8 as decided, the rules RC1–RC6, and §5 as built).

**The change, in short.** After a drop you didn't ask for (a phone pausing
the page, a laptop sleeping, the network, a deploy restarting the server),
the page now reconnects to the same world, puts you back where you stood
facing the same way, and keeps your avatar's colour. A tab remembers its
world (sessionStorage) so a reload, or a phone that threw the page away,
goes back there instead of home or the commons. Files:
`apps/client/src/reconnect.js` (new, the rules), `AtriumClient.probe()` in
`packages/client/src/AtriumClient.js`, the wiring in `apps/client/src/app.js`
(search `reconnect`), `#reconnect-bar` in `apps/client/index.html`, and their
tests. Nothing on the server changed.

**Questions:**
1. **Never reconnecting when it shouldn't.** Can it ever reconnect after a
   drop you DID ask for, or one the server meant: Disconnect, going home,
   deleting the world you're in, signing out (here or in another tab), being
   signed out or evicted elsewhere (1008), WORLD_FULL, a stale page told to
   reload, a world made private or deleted, a sign-in change mid-try? Does
   any of these leave it stuck "Reconnecting…"? Follow `classifyDrop`,
   `isRefusal` and the `connecting` rule against every place `app.js`
   disconnects or connects.
2. **Never fighting another connect.** A teleport, the world list, Go back,
   the Connect button, the sign-in handling's own autoconnect, the `som:desync`
   resync, a file dropped while connected: can a reconnect try, a stale
   timer, or a late answer of an old try supersede one of them, or land you
   in the wrong world?
3. **Loops and storms.** Can it try faster than the waits say, keep trying
   while hidden or offline, never give up, or start many tries at once (a
   probe and a drop together, visibility and online together, a wake during
   a try)? After a deploy, every page reconnects within about a second: is
   that a problem for the server, and should the first wait have some
   randomness?
4. **The probe.** Is "any message proves alive" sound? Can a probe answer
   for the wrong connection, leak its timer, or treat a slow but live
   connection as dead (5 s) and so replace it needlessly? Is replacing a
   dead-looking connection by a new connect (not `disconnect()`) safe for the
   server's stale-session handling and for the page's teardown?
5. **The remembered world and pose.** Is resuming on load safe: a world
   remembered from another account in the same tab (signed out, then in as
   someone else), a world that now refuses you, a cross-origin world, a
   `sessionStorage` that throws? Can a stale pose put you somewhere bad
   (inside a wall, far from the world after its spawn moved, on a pad)? Is
   the pose saved often enough for a phone that throws the page away?
6. **The page around it.** Each failed try tears the world down and reloads
   its plain view (as a failed Connect always has): any harm beyond the
   flicker? Edit mode, open forms, the halos, the Behaviour host role, the
   teleport failure panel, the auth notice: does any of them misbehave across
   a reconnect?
7. **Tests.** Do they prove the rules (the waits, the give-up, hidden,
   offline, refusals, the connecting rule, the pose)? What's missing?
8. **Anything else** in the change that looks wrong.

**Report:** start with a verdict; then findings, most severe first, each with
an ID (M-n must-fix, S-n should-fix, N-n nit), file:line, the failure
scenario, how you confirmed it, and a suggested fix; say which you verified
by running code.

**To run the tests** (results at the pin, from the build session: the app
suite 2,031 with 1 skipped, `@atrium/client` 775; all pass):
`pnpm install --frozen-lockfile` at the repo root, then see `AGENTS.md`'s
gotcha about building `better-sqlite3`. Then
`(cd apps/client && node --test tests/*.test.js)` and
`(cd packages/client && node --test tests/*.test.js)`. The rules' own tests
are `apps/client/tests/reconnect.test.js`; the probe's,
`packages/client/tests/probe.test.js`. The browser check is
`devtasks/harness/checks/reconnect/rc.py` (see `devtasks/harness/README.md`),
if you can run a browser.
