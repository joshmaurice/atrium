# Pre-brief: a small halo round

**Written:** 2026-12-26. **Branch:** `claude/halo-small`, from `87ffb21`. Page only: no server or protocol change.
The operator said "Go" to all of this on 2026-12-26.

**A. Add, Sky and Lights are in the planet's halo wherever you can edit,** Edit on or not. Using one turns Edit on, as holding an
object does (halos-2 R16); opening a list and leaving it does not. This took the place of his first idea (the halo coming back after
Edit is turned on): nothing about adding needs a mode, so the step went. R2 is unchanged: Edit still closes the halo.
- What Edit mode is still for, worked out with him: one kind of handle on one object after another; a tap that selects and does
  not set off a behaviour; pads that don't take you away; Undo, Redo, Paste and the shortcuts; hidden objects.
- **For a later round, not decided:** Edit that ends by itself on a tap away, or a new name for it ("Arrange").

**B. Copy a world's address:** a button by the address in the top left and on This world (`copy-address.js`). It copies the whole address,
not the readable text. The top left's text can't be selected because `#hud` has `pointer-events: none`; that stays, and only the button
takes a press. The card's text can now be selected, which is the answer for a browser that refuses.

**C. Commons,** a verb in the main halo after Home, for a visitor without an account too. Dimmed, with the reason, when there or connecting.

**D. Two bubbles in your own empty home world,** each with an arrow to its icon: "Add something from here" (the planet), "Visit the
commons from here" (the figure; his words: not "the gear"). A tap on one opens that halo. Empty means only the ground it was made
with and whoever is here. They go once something is in it, while editing, while a halo is open, and beside the clipboard's chip or a notice.
A sky alone doesn't count as something.

**Tests:** `halo-model.test.js`, `panel-wiring.test.js`, `copy-address.test.js`; in a browser, `harness/checks/halo-small/hs1.py`
(`phone`, `small`, `landscape`, `desktop`).

**State, 2026-12-26:** built, for the operator to try on DEV. Client tests 2,379 pass, 1 skipped. `hs1.py` passes at all four sizes; `h1.py phone`
passes; `os8.py phone` had one failure, its line saying Add waits for Edit, which A changes on purpose (the line is updated, not run again).
Both older checks were brought up to date. Next: his DEV try, Duet's fresh check, MAIN and PROD.
