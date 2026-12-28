# Pre-brief: Edit that ends by itself

**Written:** 2026-12-26. **Branch:** `claude/edit-mode`, from `0f836dc` (code: `b0b1271`). Page only: no server or protocol change.

**The rule:** if Edit came on by itself, it goes off by itself. If he pressed the button, it stays until Done.

## What the operator decided, 2026-12-26
- **A tap on another object** selects it only when Edit was asked for with the button. When Edit came on by itself, the tap only ends Edit, and the next tap
  opens the door (or whatever it does). Two taps, not one: "Ok sounds fine for now".
- **Undo and Redo** stay on the screen "the whole time": "this kind of prefigures the well maybe the navigation buttons, trail and so on". An idea of his for later.
  Built as: from the first change until you leave the world, wherever you may edit. Not before there is anything to undo: Claude's reading, to be said to him.

## What it does (`app.js` unless named)
- **EM1.** `editAuto` marks Edit that nobody asked for: a hold (`haloSelect`), Add or Lights (`addRun`), Paste. `tickAutoEdit`, once a frame, ends it when nothing is selected, open
  or awaited. One place, so Delete, a refused add, a cancelled card and Escape all end it. A message just shown outlives it (`keepMessage`).
- **EM2.** A tap off the selected object lets go of it and does nothing else. The same for a press outside an open ring (`onTapAway`). A tap on the same object, or a part of it, is as
  before. A hold on another object carries on with that one.
- **EM3.** While Edit is on by itself, and a card is open or a Save is out, a tap in the view is ignored, so nothing typed is lost. With Edit from the button a tap still
  picks another object and closes the card, as before.
- **EM4.** The Edit button while Edit is on by itself makes it stay (`keepEdit`). The item isn't shown pressed until then. Done ends either kind.
- **EM5.** Undo, Redo and their keys need the right to edit, not Edit mode. Delete and Ctrl+D stay Edit's. The bubbles make way for them. The classic page is unchanged.
- **EM6.** A sky never turns Edit on. What the picker says (a failure) is shown once a sky has been chosen here. Skies are still not covered by Undo.
- **EM7.** The clipboard's chip pastes without Edit, which comes on by itself for it: otherwise Copy, a tap away and Paste would have stopped working.
- **Walking** doesn't end Edit, so pads stay off while something is selected. A pad you stand on when Edit ends waits until you step off (`setActive`, already so).

## Tests
Client: 2,391 pass, 1 skipped (8 new: `panel-wiring`, `halo-model`, `edit-keys`). In a browser: `harness/checks/edit-mode/em1.py` (`phone`, `desktop`), the same server as
`halo-small/hs1.py`, which is changed for EM6; `halos-1/h1.py` is changed for EM5 and EM7. All pass on `phone`, as does
`object-sections/os1.py phone`. **Not tried:** a real phone; the other `object-sections` scripts.

**State, 2026-12-26:** `70615be` is on DEV; the operator tried it: "Looks right". Next: Claude Duet's fresh check (`OUTSIDE-REVIEW-PROMPT-edit-auto-off.md`), its fixes, then MAIN and
PROD. MAIN and PROD still run `b0b1271`.

## The fresh check (Claude Duet, `70615be`), and what was done
Report: https://claude.ai/artifact/MDZqYFAiMEnF6UtbSZvsvM. No must-fix. S-1, S-2, N-2 and N-4 were seen to fail in a browser on `70615be` and pass after; N-1, N-5 and N-7 were checked by reading.
- **S-1, fixed.** A staged import is no longer cut short by Escape: `importPanel.state.saving` holds Edit.
- **S-2, fixed.** The second click of a double-click whose first ended Edit runs nothing (`spentTap`: 600 ms for a double-click, 300 ms otherwise, within 30 px). Edit on by itself has its own hint.
- **N-1, fixed.** `skyAsked` is the texture chosen here; someone else's sky clears it. **N-2, fixed** for the halo's "Try this sky again".
- **N-3, left.** The keys work exactly while the Undo buttons show, which the operator asked for. Text fields keep theirs.
- **N-4, fixed.** The item is "Keep editing" while Edit is on by itself. **N-5, fixed.** An ignored tap says it is waiting, when no card is open.
- **N-6, the words were wrong**, not the code: EM3 is for Edit on by itself. **N-7, fixed.** A part whose name is shared says so, and the object stays held. A tap on any other
  object with a shared name does the same, so it doesn't end Edit.
- **Found while trying it, by Claude, and fixed:** Undo of a rename outside Edit left both buttons on "Waiting for the rename…". `renameAnswered` now refreshes them.

**Tests:** 2,394 pass, 1 skipped. In a browser: `edit-mode/em1.py` and the new `em2.py` (phone, desktop); `hs1.py`, `h1.py` and `os7.py` (phone; `os7` now leaves Edit with Done).
**Not tried:** a real phone, a real model upload.

## EM8, 2026-12-27: no Done while Edit is on by itself (`a9a8943`)
The operator: "when edit mode comes on by itself, it seems there's no need for a Done button". The chip shows only for Edit from the button, or after "Keep editing"
(`chipsFor`). This replaces EM4's "Done ends either kind". Undo and Redo are unchanged, and so is Inspect's Done.
**Ways out without it:** a tap away, Escape, or the work ending. With an object that fills the view, a tap beside its open ring ends Edit even when it lands on the object. Once the
ring is closed (after Move, say) a tap on the object keeps it held: look away and tap, or hold it again and tap beside the ring.
**Tests:** 2,395 pass, 1 skipped. In a browser: `em1.py` (phone, desktop; EM8 added), `em2.py`, `hs1.py`, `h1.py` and `os7.py` (phone). Not tried: a real phone.
**On DEV, 2026-12-27:** "it looks right", except that the planet said Edit, not "Keep editing". Tried with real taps: while an object's ring is open, a tap on the planet is a tap
away, so Edit has already ended and "Edit" is true. "Keep editing" is reached only with the ring closed (after Move, say). Claude's steps to try were wrong; the code is unchanged.
`em1.py`'s `arc()` closes the ring from code first, so it doesn't show this.
