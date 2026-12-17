# Claude Duet's fresh check: object sections step 5, part 1, Add

Pinned to `f3dde11` (`224ae71..f3dde11`), by `OUTSIDE-REVIEW-PROMPT-object-sections-add.md`.
Received 2026-12-16. A shortened record; the whole review, with its answers to the 18
questions, is at https://claude.ai/artifact/LqCbE9fyWxjMHfyK4yJgBe (the operator's).
What was done about each is in `PREBRIEF-object-sections.md` §29.

**Verdict:** sound and close to ready; no must-fix, two should-fix, seven nits, mostly rules with no
tests yet.

## Should-fix
- **S-1. On a touch screen, the tap that steps back can also press the dimmed item beneath it.** The catcher
  goes at the press, and the touch's click comes later. An object's ring has had the same since the halo
  groups. Found by reading and a layout run, not tried in a browser.
- **S-2. "Empty groups" lists lights and cameras,** and their ring now opens, with Delete on it. Shown by
  running `bareNodes` on `space-lights.gltf`. The panel's list does it too.

## Nits
- **N-1.** The arc is dimmed under a level but not inert: Tab reaches its items, and Enter presses them.
- **N-2.** The 700 ms guard can swallow a tap that was meant.
- **N-3.** The ring that opens by itself isn't held back by typing, a finger already down, or another dialog.
- **N-4.** The "Visitors arrive here" note keeps following you while the add is out, though the place is fixed.
- **N-5.** "Try again" after no answer: the add may have gone through, so that can make a second one.
- **N-6.** Add's ring keeps old dimming under a list; a corner list passes on an old `openPoint`; the Model form's
  button rules weren't carried to the card.
- **N-7.** No tests of `object-halo.js` with no object, the ring that opens by itself, the step back, `addRun`, or
  `bareNodes` with lights.

**For part 3:** the ids of Add's lists are written out in both `haloChoices` and `haloRun`.

**Could Duet build later steps?** It can install the packages and run the client tests. It can't run the browser
checks: Playwright isn't installed there and its network refuses the browser's download. It didn't try to push.
