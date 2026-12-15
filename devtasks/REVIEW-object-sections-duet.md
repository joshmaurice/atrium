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
