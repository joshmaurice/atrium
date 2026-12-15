<!-- Claude Duet's fresh check of object-sections steps 1 and 2 and Add to, from https://claude.ai/artifact/3YCWwX3PXBwR9FaFkxZso5 on 2026-12-15, shortened: every finding, its place and its fix are here. What was done with it: PREBRIEF-object-sections.md §12. -->

# Outside review: object-sections steps 1, 2 and Add to

At `499d1c9`; the change is `1591fbf..499d1c9`. Nothing in the repository was changed.

**Verdict: no must-fix, 3 should-fix, 13 notes.** No path was found where a typed
number lands on the wrong object or is sent twice; visitors can't reach the new tools;
world names are shown as plain text; every test passes.

## Should-fix
- **S-1. The 0.01 floor makes the cube and Keep proportions jump on small-scaled models.**
  `whole-scale.js:44, 55, 76`; `edit-gesture.js:83`. An object at 0.001 grows 10 times at
  the first touch, one at 0.0001 100 times; [2, 0.005, 1] becomes [4, 0.01, 2]. Typing
  0.002 on 0.001 stores 0.01. Confirmed by probe. Fix: a floor relative to where the
  gesture starts, or refuse with a message.
- **S-2. Refusals from the ring are invisible, and a stale Add to choice is dropped
  silently.** `app.js:6306, 4160, 4084, 3427`. By reading. Fix: show them somewhere
  visible; say when the group is gone.
- **S-3. The number box is placed in the layout viewport, and isn't moved while typing or
  when the view moves.** `number-box.js:213, 48`; `app.js:3443–3500`. It can sit under a
  phone's keyboard, off screen on a zoomed page, or over the object after the camera
  moves. By reading. Fix: the visual viewport, as `halo-view.js` does; listen to its
  resize; check again when the camera comes to rest.

## Notes
- **N-1** `haloCanAddTo` rebuilds the whole Move to list for a yes or no (2 ms at 250 nodes,
  31 ms at 9,300), also when avatars come and go. Stop at the first target.
- **N-2** A huge typed number with Keep proportions gives Infinity on the other axes.
- **N-3** The cube's `objectChange` listener doesn't check the mode or the axis.
- **N-4** An axis within about 8 to 10° of the camera is drawn inside the larger cube and
  can't be picked.
- **N-5** The cube's first step includes the touch slop: a 6 to 10 % jump.
- **N-6** Undo with a field focused commits the half-typed number first, then undoes that.
  Same as the panel.
- **N-7** Typing is dropped with no message when editing is blocked meanwhile.
- **N-8** Reparented by someone else while typing: the number lands in the new parent's
  frame. Same as the panel.
- **N-9** The small ring's label can cover an item or pass the edge. Visual only.
- **N-10** The list is placed once, so a turned phone leaves it behind; Tab reaches the
  ring beneath.
- **N-11** A group named "No group (top level)" looks like the real choice; very long names
  make very tall buttons.
- **N-12** The box opens without telling a screen reader; inputs are about 32 px tall on
  touch; "Snap to 0.1" may suggest that typed numbers snap.
- **N-13** "1,5" is taken only in Scale.

## The builder's doubts
Refusals on the hidden panel: agreed, S-2. Local numbers whatever World / Local says:
acceptable if the box says so. Keep proportions not on the X, Y and Z handles: fine. The
cube's drag: correct as built; see N-5.

## What was run
The install; the new tests (75 pass); the client suite (2,107 pass, 1 skipped); probes of
the scale functions, the layout (5 view sizes, 12 directions) and the Move to timing. No
browser: everything else is by reading.

**Tests missing:** blur and commit beyond source order, the hover wrapper, scales below
0.01, a stale Add to choice, `haloChoices`, the `syncNumberBox` conditions, the label's
place, `numberBoxSpot` with a keyboard or a page zoom.

---

<!-- Claude Duet's second check, of the S-1 fix only, from https://claude.ai/artifact/K3f27YpvYyih5FKJQCzyfv on 2026-12-15, shortened. What was done with it: PREBRIEF-object-sections.md §13. -->

# Check of the S-1 scale fix, at `5e48130`

**Verdict: S-1 is fixed for what it set out to fix, with 3 should-fix on paths next to it.**
Undo and Redo are exact, bit for bit. No path from a valid world sends a scale the
server refuses. 200,000 random edits: no refusal, no sign change from the cube, no other
axis changed. No browser.

- **A.** The X/Y/Z handles with Snap on still make a small object jump: snapping was three's
  (`Math.round(v / 0.1) * 0.1 || 0.1`), so 0.001 became 0.1. Fix: snap in
  `createWholeScaleHandle` for every Scale handle, by `wholeScale`'s rule.
- **B.** A mirrored axis flips back when its handle is dragged to the centre (with Snap,
  just before it). Fix: keep the sign of the start.
- **C.** Keep proportions with a negative number on a positive axis shrinks the whole object
  to the floor. There before the fix. Fix: one rule for a sign change, either way round.
- **Notes.** (1) An unchanged zero axis, which only a world's file can hold, is now sent as it
  is and refused. (2) The floor steps down with each edit; `PANEL_MIN_SCALE`'s comment is
  out of date. (3) "The smallest … -0.01" reads oddly. (4) The cube on an object exactly one
  step large can't shrink with Snap on: by the rule.
- **Tests to add:** A, B and C; Undo and Redo after a real drag; every value against the
  server's `checkTransformValues`; an unchanged zero axis.
