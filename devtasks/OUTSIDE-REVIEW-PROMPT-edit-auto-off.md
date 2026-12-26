# Fresh check: Edit that ends by itself

You are checking one change in Atrium, a multiplayer glTF browser (plain ES modules, no build step; a Node server and a
three.js page). **Review only; change nothing on any branch or deployed site.**

**Repository:** `joshmaurice/atrium`, branch `claude/edit-mode`, pinned to `70615be7446c12b4af6504b7b6d6b27f95b66f9f`. The change is
everything after `b0b1271`, which is what MAIN and PROD run: `git diff b0b1271 70615be`. A later tip adds only notes and this prompt.

**Read first:** `AGENTS.md`; `devtasks/PREBRIEF-edit-auto-off.md`, all of it (**not** `PREBRIEF-edit-mode.md`, an older round's).

It is a small change to the page alone: about 100 lines of code, and nothing on the server or in the protocol. Keep the check in proportion.

**The change, in short** (`apps/client/src/app.js` unless named)
1. **Edit that came on by itself** (`editAuto`: a hold, Add, Lights, Paste) ends when nothing is selected, open or awaited (`tickAutoEdit`, once a frame).
2. **A tap off the selected object** then only lets go of it (`tapAway`; `onTapAway` in `object-halo.js` for a press outside an open ring). With a card open or a Save out it is ignored.
3. **The Edit button** while Edit is on by itself makes it stay (`keepEdit`).
4. **Undo, Redo and their keys** work wherever you may edit, Edit on or not (`changeAllowed`, `undoShown`; `edit-keys.js`; `chipsFor` and `hintsFor` in `halo-model.js`).
5. **A sky** is set without Edit mode (`addRun`, `skyAsked`, the sky picker's `canEdit`).
6. **Paste** from the clipboard's chip works without Edit, which comes on by itself for it.

**Questions**
1. **Ending too soon.** Can `tickAutoEdit` end Edit while something still needs it, and lose or cancel it: a shape, model or Library item on its way, a model upload, a teleporter being
   saved, a rename, a behaviour or an imported graph being saved in stages, a paste, Group or Ungroup, a handle drag, a number being typed? Edit off closes forms and cancels a Save.
2. **Never ending.** Can Edit stay on by itself with nothing selected: a wait that is never answered, a card that is closed another way, an object removed by someone else?
3. **The tap that ends it.** Can that same tap, or the browser's own click after a touch, set off a behaviour or a teleporter? What of a double tap, or a tap on a handle or a crumb?
4. **Cards.** Is there any way a tap in the view still closes a card or loses what was typed? Is anyone stuck, with taps ignored and nothing on the screen to say why?
5. **Undo outside Edit.** `edit-undo.js` was written for Edit mode. Is each kind of step safe outside it: a move, a delete, a group, a rename, a behaviour, a destination? What while a
   behaviour is running on the object, or while you stand on a pad that Undo moves or brings back? What if the right to edit goes: a sign-out, a reconnect, a world change?
6. **The keys.** Do Ctrl+Z and Ctrl+Y now take a key press from anything they shouldn't: a text field, a card, a halo?
7. **The sky.** Are a refusal, a failed picture and "Try this sky again" all still said with Edit off? Can `skyAsked` show a message about a sky that someone else chose?
8. **Messages.** `keepMessage` keeps what was just said when Edit ends. Can an old error stay on the screen, or a new one still be wiped?
9. **The button.** Is it clear in the halo, and to a screen reader, whether Edit will stay? Can `keepEdit` leave the handles or the open ring in a wrong state?
10. **The classic page** (`?bars=classic`) and **Inspect:** is anything different that shouldn't be?
11. **Tests.** Do they prove the rules? What's missing?
12. **Anything else** in the change that looks wrong.

**Where the builder is least sure**
- Question 1 for a model upload, an imported graph and a behaviour's staged Save: reasoned about, not tried in a browser.
- Question 5: only undoing and redoing an added shape was tried outside Edit.
- Question 7: a refused or failed sky wasn't tried with Edit off.
- The browser checks ran in Chromium only, at one phone size and a desktop. `object-sections/os2.py` to `os9.py` weren't run.

**The operator's decisions, not findings:** with Edit on by itself, a tap on another object only ends Edit, so a door takes two taps; Undo and Redo stay on the screen; the Edit button keeps
Edit on until Done. **Known:** skies aren't covered by Undo; pads stay off while an object is selected. Say so if one of these causes a fault, but not as a matter of taste.

**Report:** start with a verdict; then findings, most severe first, each with an ID (M-n must-fix, S-n should-fix, N-n nit), file:line, the failure scenario, how you confirmed it,
and a suggested fix; say which you verified by running code.

**To run the tests:** `pnpm install --frozen-lockfile` at the repo root, then `(cd apps/client && node --test tests/*.test.js)`: 2,391 passed and 1 was skipped at the pin. The
browser check is `devtasks/harness/checks/edit-mode/em1.py` (see `devtasks/harness/README.md`); you needn't try to run it.
