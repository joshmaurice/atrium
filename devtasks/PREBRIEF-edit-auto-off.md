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
- **EM3.** While a card is open or a Save is out, a tap in the view is ignored, so nothing typed is lost.
- **EM4.** The Edit button while Edit is on by itself makes it stay (`keepEdit`). The item isn't shown pressed until then. Done ends either kind.
- **EM5.** Undo, Redo and their keys need the right to edit, not Edit mode. Delete and Ctrl+D stay Edit's. The bubbles make way for them. The classic page is unchanged.
- **EM6.** A sky never turns Edit on. What the picker says (a failure) is shown once a sky has been chosen here. Skies are still not covered by Undo.
- **EM7.** The clipboard's chip pastes without Edit, which comes on by itself for it: otherwise Copy, a tap away and Paste would have stopped working.
- **Walking** doesn't end Edit, so pads stay off while something is selected. A pad you stand on when Edit ends waits until you step off (`setActive`, already so).

## Tests
Client: 2,391 pass, 1 skipped (8 new: `panel-wiring`, `halo-model`, `edit-keys`). In a browser: `harness/checks/edit-mode/em1.py` (`phone`, `desktop`), the same server as
`halo-small/hs1.py`, which is changed for EM6; `halos-1/h1.py` is changed for EM5 and EM7. All pass on `phone`, as does
`object-sections/os1.py phone`. **Not tried:** a real phone; `os2.py` to `os9.py`.

**State, 2026-12-26:** `70615be` is on DEV; the operator tried it: "Looks right". Next: Claude Duet's fresh check (`OUTSIDE-REVIEW-PROMPT-edit-auto-off.md`), its fixes, then MAIN and
PROD. MAIN and PROD still run `b0b1271`.
