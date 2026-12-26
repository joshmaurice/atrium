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

**State, 2026-12-26:** the operator tried `e6a59f8` on DEV. Claude Duet's fresh check of it is done (below) and its fixes are in. Client tests 2,383 pass, 1 skipped;
`hs1.py` passes at all four sizes and `h1.py phone` and `os8.py phone` pass. **Released at `b0b1271`.** Next: `HANDOFF-edit-mode.md`.

## Claude Duet's fresh check of `e6a59f8`

No must-fix. The report: `claude.ai/artifact/V5Wz8QTE7tWPJQmM4xkJtf` (a web page).
- **S-1** a visitor arriving hid the bubbles, as `som:add` comes before `peer:join`. Fixed: the halos are refreshed again when a person is known, and when one goes.
- **S-2** Sky in the halo went by another rule than the select with Edit off. Fixed: the picker's own `waiting`, in both; the halo follows it with Edit off.
- **N-1** a name and password typed into an address are left out of the copy (`addressToShare`). The other half stands: what is copied is pasted into Go to, not tapped.
  A page address that opens a world would answer it; an idea for later, not decided.
- **N-2** one refresh for a whole added tree. **N-4** Ground counts only while it is bare. **N-5** the "Copied" line stays in the page, unseen, so a screen reader hears it.
- **N-3** mostly not so: a guest does see "Load failed…", above the icons (seen in a browser). The planet's red dot was missing; fixed.
- **N-6** tests added for S-1, S-2, N-1 and N-4. The ones for `addRun` were already there (`panel-wiring.test.js`).

## The next round: Edit mode

From his DEV try: he set only a sky, and the bubbles stayed away until he pressed Done, "another example of the slight clunkiness" of Edit mode.
He said OK to making it the next round. Proposed to him, details still to settle in a pre-brief: **if Edit came on by itself, it goes off by itself.**
- **Sky:** Edit doesn't stay on.
- **Adding or holding an object:** Edit lasts while the object is selected, and ends on a tap away.
- **The Edit button:** stays on until Done, for arranging several things in a row.
- **To work out:** Undo and Redo work only in Edit now, so they must stay for a while after a change; the tap that ends Edit must not set off a
  behaviour or a teleporter, nor may a pad you are already standing on.
