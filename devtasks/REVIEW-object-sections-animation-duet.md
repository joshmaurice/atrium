# Claude Duet's fresh check: object sections step 3, Animation

Pinned to `9deafe8` (`a52c6ab..9deafe8`), by `OUTSIDE-REVIEW-PROMPT-object-sections-animation.md`.
Received 2026-12-15. A shortened record; the whole review, with its answers to the 13
questions, is at https://claude.ai/artifact/WGdLz1XiUdTdcCHtZDNbfF (the operator's).
What was done about each is in `PREBRIEF-object-sections.md` §17.

**Verdict:** no must-fix, three should-fix, eight nits. Rings without Animation behave as at
`a52c6ab`, and the clip rule after a Stop holds in every case tried, but for S-2.

## Should-fix
- **S-1. Animation's items move when a clip ends, so a tap lands on the wrong item.** Three items
  became four, and each moved about 31 px: a tap meant for Loop hit Stop, one for Clip… hit Loop,
  one for Stop hit Play. A mouse click or a Space press was lost if the rebuild came in the
  middle of it. Confirmed with `groupRingLayout`. Suggested: four fixed places, the one that
  doesn't apply dimmed; hold a rebuild while a mouse button is down.
- **S-2. A clip picked while stopped outlives another owner's Play.** The ring named one clip while
  another played, and Loop switched to it. Confirmed with a fake second owner. As old as
  scripting-4b-2. Suggested: end a pick with no write out when another playing value comes.
- **S-3. The refresh that every ring runs has no unit test.**

## Nits
- **N-1.** A group stays open on an object that is no longer selected (Edit lost).
- **N-2.** `heldBox` holds against real movement too; acceptable, and always let go.
- **N-3.** A tap acts on the state now, not on what the button showed.
- **N-4.** `openChoices` focuses without `preventScroll`: it could pan a zoomed phone's page.
- **N-5.** When the ring opens again the focus jumps to its first item.
- **N-6.** `aria-current` on a button is read out unevenly: say "(now)".
- **N-7.** `build()` reads `stateFor` twice.
- **N-8.** The changed test never echoes the accepted Play's value.

**Not run by Duet:** the browser checks. The client suite passed as the builder had it (2,145).
