# Handoff: halos-2, the object halo (`claude/halos-2`)

**Written:** 2026-12-12, evening PT; **updated ~21:15 PT** (§13). **Read
with:** `PREBRIEF-halos-2.md` (draft 0.3: the rules R13–R28, §11 the sketch,
§11a the operator's DEV notes, §12 as built, **§13 the second DEV look and
Duet's review, built**).

## 1. Where things stand
- **PROD and MAIN:** `967da46f` (the halos-1 release), healthy.
- **DEV:** `8443b75b` (the build with the fresh check's fixes), deployed by
  the operator at ~19:40 PT, healthy. **Superseded:** the branch tip (§13)
  is the build to deploy next: `atrium-deploy-gate "dev <tip sha>"`.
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
2. **The operator's look at DEV**, at the tip after those fixes: done, two
   notes, built as §13 (above). **Next: DEV at the new tip, and the
   operator's look again.**
3. **The outside review** (HL-L0), pinned to the code after the fresh check's
   fixes; R24 reviewed apart (HL-L20): the prompt is
   `devtasks/OUTSIDE-REVIEW-PROMPT-halos-2-reach.md` (for Claude Duet, the
   operator's choice, ~19:40 PT). The page side is judged by the operator on DEV.
4. **Then MAIN and PROD.**

## 4a. §13, built (~20:25–21:15 PT)
The operator's second look at DEV and Duet's review (`REVIEW-halos-2-reach-duet.md`:
no must-fix), all in H2 (the operator: one round, one build).
- **The pink box stays** after a right-click on every object, unless its box
  covers the whole view (§13.1). The cause was R26's "big on screen" rule.
- **The object's own shape is the spotlight** (§13.2): the whole shape, even
  through something in front of it (the operator's choice); the outline drawn
  over the dimming; the circle only as a fallback. A stencil pass after each
  frame (`halo-spotlight.js`; `Stage`'s new `stencil` option).
- **Duet's S-1 to S-4, N-2, N-5 done**; N-1, N-3, N-4 accepted as notes (§13.3).
- **For the operator to judge on DEV:** with the whole shape, things standing
  on the ground are lit where they overlap it when the ground's halo is open
  (the screenshot `desktop-s13-03-ground.png` in the harness shows it).
- **Checks:** `@atrium/som` 306; `@atrium/behaviors` 269; the app suite 1,993
  (1 skipped); `renderer-three` 320; every server file one at a time 1,073;
  all pass. Browser: `h2.py` (brought up to §13) and the new `s13.py` pass at
  desktop, phone and landscape; `fixes.py`, `touch-nav/tn.py` (59) and
  halos-1's `h1.py` at desktop (74) pass.
- **The fresh check of §13:** Claude Duet (the operator's choice, ~21:04 PT),
  at `2f8c621`: no must-fix, 4 should-fix, 6 nits
  (`REVIEW-halos-2-s13-duet.md`). All fixed but N-3 (accepted) and part of
  N-6 (later), at `2fbe1f9` (brief §13.4). After the fixes: `@atrium/som` 307,
  the app suite 1,998 (1 skipped), `@atrium/behaviors` 269, `renderer-three`
  320, every server file one at a time 1,073; `s13.py` (now with the
  wall beside you) and `h2.py` pass at all three sizes.
- **To deploy to DEV:** `atrium-deploy-gate "dev 2fbe1f9ce8a61b9100149728377ac27bdedb3878"`.
- **DEV accepted** (the operator, 2026-12-13 ~07:56 PT): `2fbe1f9` on DEV,
  healthy; "it looks good"; the ground's halo looked all right. MAIN and then
  PROD get `2fbe1f9`; the notes after it stay on the branch for the next round.

## 5. Open, for later rounds

**Released** (2026-12-13 ~08:10 PT): `2fbe1f9` on DEV, MAIN and PROD; state
COMPLETE.

**The operator's notes after the release (2026-12-13 ~08:12 PT):**
- **No reconnect after a drop (a bug, near term).** On a phone, leaving the
  browser and coming back finds you disconnected from the world you were in.
  By reading: the page connects by itself only when it loads
  (`autoConnectToHomeWorld`, `autoConnectToCommons`); after a `disconnected`
  it falls back to the static view and nothing reconnects. A backgrounded
  phone stops answering the server's keepalive (30 s), so the server closes
  the socket. A fix: when the page comes back into view (or the network comes
  back), reconnect to the same world if the drop wasn't a deliberate
  Disconnect.
- **Labels that keep their size at any distance (soon).** The names over
  teleporters and other avatars stay the same size however far away they are,
  so they crowd the screen from far off. Scale them with distance (and
  perhaps fade or hide them past some distance).
- §11a.2: the object's own sections as ring items (Behaviour, Animation,
  Destination…), and how to keep rings uncrowded (an "Arrange" group, say).
- §11a.1: an Edit mode switch in a halo, and where such a preference is kept.
- §11a.5: representative images in a halo; full rings for items (the
  structure is there).
- The sky's halo; halos on avatars; the trail (H3).
