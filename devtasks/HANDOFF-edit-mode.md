# Handoff: the small halo round is released; next is Edit mode

**Written:** 2026-12-26, about 11:00 PT. **Branch:** `claude/halo-small`.
**Read with:** `HANDOFF-object-sections.md` §3 to §5 (how the operator works, his commands, setting up: still true) and `PREBRIEF-halo-small.md`
(what was just built, and Duet's findings). For the rules on opening a halo: R16 and HL-L14 in `PREBRIEF-halos-2.md`.

## 1. Where things stand (check it live: `release_status`)
| Where | Commit | State |
| --- | --- | --- |
| DEV, MAIN, PROD | `b0b1271` | COMPLETE, all healthy |
| `claude/halo-small` | after `b0b1271` | notes only; nothing to deploy |

Nothing is under way. **Start on a new branch from this branch's tip** (say `claude/edit-mode`), not from `main`, or these notes are left behind.

## 2. The next round: Edit that ends by itself
**Where it came from.** He asked whether a persistent Edit mode is there mostly to make the same sort of adjustment (move, rotate, scale) to several objects in a row.
Mostly, yes. Then on DEV he set only a sky and the bubbles in his empty home stayed away until he pressed Done: "just another example of the slight clunkiness
associated with edit mode". He said "Ok" to making it the next round.

**Proposed to him, in outline only: if Edit came on by itself, it goes off by itself.**
- **A sky:** Edit doesn't stay on.
- **Adding or holding an object:** Edit lasts while the object is selected, and ends on a tap away.
- **The Edit button:** stays on until Done, for arranging several things in a row.

**What Edit gives today, so nothing is lost by accident**
- One kind of handle on one object after another.
- A tap selects, and doesn't set off a behaviour; a teleporter pad doesn't take you away.
- Undo, Redo, Paste and the keyboard shortcuts work only then. Hidden objects can be picked only then.

**To work out in a short pre-brief** (say what it will do; ask him only what is a real choice)
1. **Undo.** He was told it would "need to stay for a while after a change, whether Edit is on or not". For how long, and shown where? **Likely the one thing to ask him.** Redo and
   the shortcuts should follow the same rule.
2. **The tap that ends Edit** must not set off a behaviour or a teleporter. Nor may a pad you are already standing on take you away when Edit goes off.
3. **What counts as done:** a tap on nothing; a tap on another object (select it, or end?); Escape; the ring closing; walking off. An open card (Model, Library, Teleporter, Rename,
   Behaviour) or an answer still awaited must hold Edit on, as Edit off discards their drafts and stops a Save.
4. **Pressing Edit while it is on by itself** should make it stay. Done should end either kind.
5. **Two or more objects one after another without the button:** does each hold carry on, or does he lose the handles between them?
6. **Sky:** either Edit goes on and off around the choice, or the picker no longer needs it. A refusal ("Try again" is in the list) must still be said: `renderSkyStatus` shows it only in Edit.
7. **A new name** for the button, such as "Arrange": Claude's idea, not discussed. Leave it unless he raises it.

**Where it is, in `apps/client/src/app.js`**
- `setEditMode`: on and off, and all that off closes. `modes` holds the state; about 70 places ask `modes.edit`.
- `addRun` (Add, Sky, Lights) and `haloSelect` (a hold) are the two that turn it on unasked. `handlesHeld` is **not** a mark of that: `haloSelect` sets it in either case.
- Something new has to remember whether Edit was asked for. One flag beside `modes`, set in those two places and cleared by the button, is likely enough.
- `chipsFor` in `halo-model.js`: Undo, Redo and Done. `hintsFor` hides the bubbles while `editOn`.

## 3. Open, not part of it
- **A web link that opens a world** (Duet's N-1): a copied `wss://` address can't be tapped, only pasted into Go to. Suggested to him, for sharing and for his video; he hasn't answered.
- **Backups:** he believes the hosting company backs up the whole server about once a day. Not confirmed. Atrium's own copies are on the same disk as the originals.
- **Not tried:** the copy button in Safari or Firefox, or with a screen reader. He said DEV "looks fine", without saying which browser.
- The lists of bigger rounds are in `HANDOFF-object-sections.md` §2.

## 4. What this session learned
- **Browser check for this area:** `HOOKS=1 HARNESS_ROOT=/tmp/ah node devtasks/harness/checks/signin-sync/authserver.mjs`, then `checks/halo-small/hs1.py` with `phone`, `small`, `landscape`
  or `desktop` (under two minutes each). `halos-1/h1.py phone` uses the same server. `object-sections/os8.py phone` uses the ordinary one, on the same port, and takes over six minutes.
- Those checks run the copy of the page in `/tmp/ah/wt`: copy `apps/client/src` and `index.html` there first.
- **Try a review's finding before fixing it.** One of Duet's was mostly not so, and the first fix for it said the same thing twice on the screen.
- **Client tests at `b0b1271`:** 2,383 pass, 1 skipped.
