# Fresh check: a small halo round

You are checking one change in Atrium, a multiplayer glTF browser (plain ES modules, no build step; a Node server and a
three.js page). **Review only; change nothing on any branch or deployed site.**

**Repository:** `joshmaurice/atrium`, branch `claude/halo-small`, pinned to `e6a59f8125e46f5b601c294b74e47b24b7ee8085`. The change is
everything after `febd43a`, which is what MAIN and PROD run: `git diff febd43a e6a59f8`. A later tip adds only notes and this prompt.

**Read first:** `AGENTS.md`; `devtasks/PREBRIEF-halo-small.md`, all of it.

It is a small change to the page alone: about 200 lines of code, and nothing on the server or in the protocol. Keep the check in proportion.

**The change, in short**
1. **Add, Sky and Lights** are in the planet's halo wherever you can edit, not only once Edit is on (`canAddHere`, `haloAdd`, `haloSky`,
   `haloUnseen`, `addChoices` in `app.js`; `worldItems` in `halo-model.js`). Using one turns Edit on first (`addRun`).
2. **Copy a world's address** (`copy-address.js`, new): a button in the top left and on the This world card.
3. **Commons** in the main halo, signed in or not (`commonsUrl`, `goCommons`, `commonsReason`).
4. **Two bubbles in your own empty home world** (`hintsFor`, `showHints`, `worldEmpty`). A tap on one opens that halo.

**Questions**
1. **Rights.** Can a visitor, or anyone who can't edit this world, see Add, Sky or Lights, or send anything through them? What if the right to edit goes while the
   halo, one of its lists or a card is open: a sign-out, a reconnect, a world change?
2. **Edit turned on by the verb.** `addRun` calls `setEditMode(true)` and goes straight on. Is everything each item needs ready by then: a shape, an empty group, the
   Library, Model, Teleporter, a sky, a light? What if Inspect was on, the mouse was locked, or an edit was still unanswered?
3. **Sky with Edit off.** The panel's own select is disabled then, so `haloSky` works out `enabled` another way. Can the two disagree: a sky being saved, a refused one, "try again"?
4. **Commons.** It uses Home's path (`reconnectSignedIn`) with an empty user for a guest. Is that right for a guest's name, avatar, remembered world and later reconnects? Can it
   go to the wrong place: a page opened with an address or `?connect=manual`, an account on another server, a double tap?
5. **The address copied.** Is it always the world you are in, whole and usable by someone else? Could it ever hold something private, such as a name and password in the address?
6. **The copy button.** Can a press on it reach the 3D view (a look, a selection, the mouse lock, the touch stick)? Its tap area is bigger than what is drawn: does it cover anything?
   Can it say "Copied" when nothing was? Can it be used, and heard, with a keyboard and a screen reader?
7. **The bubbles.** Can they show in a world that isn't empty, or isn't your home? Fail to go when something is added, by you or from another tab? Flicker as people come and go?
   Cover a control at some screen size?
8. **Cost.** `refreshHalos` now also runs on every object added, removed or renamed, and `haloState` does more. Is that heavy while a large world loads or changes?
9. **The classic page** (`?bars=classic`) and **Inspect:** is anything different that shouldn't be?
10. **Tests.** Do they prove the rules? What's missing?
11. **Anything else** in the change that looks wrong.

**Where the builder is least sure**
- Question 1: losing the right to edit with a list open was reasoned about, not tried.
- Question 8 wasn't measured.
- The browser checks ran in Chromium only, at two phone sizes, a sideways phone and a desktop. Copying wasn't tried in Safari or Firefox.

**The operator's decisions, not findings:** Add, Sky and Lights showing with Edit off; Commons for visitors without an account; both bubbles and their words; a sky alone not counting as something
in the world. **Known, and next:** Edit stays on until Done after one of these verbs, or after holding an object, though nobody pressed Edit. The next round deals with that. Say so if one of
these causes a fault, but not as a matter of taste.

**Report:** start with a verdict; then findings, most severe first, each with an ID (M-n must-fix, S-n should-fix, N-n nit), file:line, the failure scenario, how you confirmed it,
and a suggested fix; say which you verified by running code.

**To run the tests:** `pnpm install --frozen-lockfile` at the repo root, then `(cd apps/client && node --test tests/*.test.js)`: 2,379 passed and 1 was skipped at the pin. The
browser check is `devtasks/harness/checks/halo-small/hs1.py` (see `devtasks/harness/README.md`); you needn't try to run it.
