# Handoff: halos-2, the object halo (`claude/halos-2`)

**Written:** 2026-12-12, evening PT. **Read with:** `PREBRIEF-halos-2.md`
(draft 0.3: the rules R13–R28, §11 the sketch, §11a the operator's DEV notes,
§12 as built).

## 1. Where things stand
- **PROD and MAIN:** `967da46f` (the halos-1 release), healthy.
- **DEV:** `8443b75b` (the build with the fresh check's fixes), deployed by
  the operator at ~19:40 PT, healthy; state `WAITING_FOR_HUMAN_DEV_ACCEPTANCE`.
- **The branch:** the brief (0.1 → 0.3), the sketch (removed again), the
  build, the browser checks, R24 as its own pair of commits (HL-L20).

## 2. What H2 delivers
The object halo (right-click, long press), held handles and the bolder
outline, the spotlight, big and far objects (the maximum ring, Go near),
every halo item and label haloable (a small card; Escape steps back), the
figure icon, the "…" mark, reach by apparent size (R24), and the three small
fixes. Details in the brief's §1 and §12.

## 3. Decisions the operator made this session (all in the brief)
HL-L9 (b) right-click and long press only; HL-L13 nothing moves by itself, Go
near; HL-L3 the figure in a ring; HL-L19 reach and Go near by apparent size
from the avatar, with a hard cap; the sketch first; the guiding principle
(§1a: things spawning around a thing); Edit mode left as it is for now, as a
note (§11a.1); the ground opens its own halo; the ring over the chips is
fine; nesting with a default halo per item (§11a.5); a stronger dimming with
the object left bright; and §7's recommendations accepted (~18:39 PT).

**Tests on the code at DEV (`8443b75`), run ~20:05 PT:** `@atrium/som` 300
pass; `@atrium/behaviors` 269 pass; **every server test file, run one at a
time, 1,072 pass, 0 fail**; the app suite 1,988 pass, 1 skipped (at
`07853ab`, the same code).

## 4. Next
1. **The fresh-agent check: done.** 2 must-fix, 7 should-fix, 3 nits, all
   fixed at `07853ab` (`devtasks/REVIEW-halos-2-fresh.md`, with what was done).
2. **The operator's look at DEV**, at the tip after those fixes.
3. **The outside review** (HL-L0), pinned to the code after the fresh check's
   fixes; R24 reviewed apart (HL-L20): the prompt is
   `devtasks/OUTSIDE-REVIEW-PROMPT-halos-2-reach.md` (for Claude Duet, the
   operator's choice, ~19:40 PT). The page side is judged by the operator on DEV.
4. **Then MAIN and PROD.**

## 5. Open, for later rounds
- §11a.2: the object's own sections as ring items (Behaviour, Animation,
  Destination…), and how to keep rings uncrowded (an "Arrange" group, say).
- §11a.1: an Edit mode switch in a halo, and where such a preference is kept.
- §11a.5: representative images in a halo; full rings for items (the
  structure is there).
- The sky's halo; halos on avatars; the trail (H3).
