# Handoff: the halo groups round (and the day's other two releases)

**Written:** 2026-12-13 ~22:40 PT, at the end of a long session. **Branch:**
`claude/halo-groups` (from `main` at `258b34e`). **Read with:**
`PREBRIEF-halo-groups.md` (the whole round, §1–§10) and
`NOTES-2026-12-13-halo-groups-and-agenda.md` (the aim, and the list to choose
from).

## 1. Where things stand (verify live: `release_status`, `deploy_status`)
| Where | Commit | State |
| --- | --- | --- |
| PROD, MAIN | `258b34e` | the reconnect round, released today (COMPLETE) |
| DEV | `b00080d` | halo groups after Duet's fresh check; healthy; WAITING_FOR_HUMAN_DEV_ACCEPTANCE |
| Branch tip, code | `dfaf5e0` | + pad labels at half the scene's rate (`2b32df7`), + both buttons alike on an open group (`dfaf5e0`) |

**Next step:** the operator deploys the tip to DEV and tries it:
`atrium-deploy-gate "dev dfaf5e0ab4b88f33f9ee6da21a1fbbdc4f3058c8"` (or the
tip after this handoff: notes only). Then, on acceptance, MAIN and PROD with
`atrium-main-approve <sha> && atrium-deploy-gate "main <sha>"`, then
`atrium-prod-approve <sha> && atrium-deploy-gate "prod <sha>"`. Each approval
lasts 15 minutes, so the operator runs each line in one go. Check that MAIN
moves forward cleanly first (`git_merge_base`), and record the acceptance in
the brief as a §11.

**What to try on DEV:** Arrange on the Edit ring (tap, right-click, long press;
both buttons close it); an object high in the view (the small ring turns
inward); Rotate and Scale from inside Arrange; a phone turned with Arrange
open; names shrinking (to ¾) and fading at 40–60 m; teleporter labels
shrinking at half the scene's rate, hidden beyond about 128 m.

## 2. Today's three rounds
1. **halos-2** (the object halo, reach by apparent size, §13: the outline
   kept, the object's own shape as the spotlight, Duet's reach fixes and
   fresh check): **released**, `2fbe1f9`.
2. **reconnect** (back into the same world after a drop, where you stood, in
   your colour; a reloaded tab resumes its world; Stop and Reconnect in a bar;
   Duet's fresh check, 2 must-fix fixed): **released**, `258b34e`. The brief is
   `PREBRIEF-reconnect.md`, carried onto this branch.
3. **halo-groups** (this round): Arrange, a pure group with Move, Rotate and
   Scale; its halo is a small ring around it; the mark is a ring of small
   circles; contents (a tree in `halo-model.js`) apart from layout
   (`groupRingLayout`, `openGroup`/`layoutGroup` in `object-halo.js`); labels
   by distance (`label-distance.js`). Duet's fresh check: 1 must-fix (the
   small ring off the top of the screen), fixed with the rest (§9).

## 3. The operator's decisions to carry forward
- **The aim (17:34 PT):** Atrium re-engineers the internet's human interface
  (Tony Parisi's *Seven Rules of the Metaverse*). Halo rules are basic rules
  of that interface, alike on a laptop, a phone and later a headset.
- **Halo contents and layout are separate**, both to become configurable by
  the user; ship sensible defaults now.
- **One halo per item.** A tap uses an item with an action; a right-click or
  long press opens its halo; a pure group's tap opens its halo too. The
  peek/open idea was set aside (using an item is the main thing people do).
  Hover is a possible light preview later, not a core rule.
- **Group mark:** a bold fixed shape (not a count), on pure groups only, kept
  while the group is open. Chosen: the ring of small circles.
- **A group's halo:** a small ring around its item; a few items fan away from
  the object, more go all around; overlap with the dimmed ring is fine.
- **Labels:** names shrink to ¾ and fade at 40–60 m; teleporter labels shrink
  at half the scene's rate with no minimum, and may become unreadable far
  off.
- **The world in the page's address** was Claude's idea; the operator isn't
  sure it's wanted at all. It stays a note, not a plan.

## 4. What to choose from next (`NOTES-…-agenda.md` §5)
- **Smaller:** leftover review notes (halos-2 N-1, N-3, N-4, the outline's
  one-frame lag; reconnect N-5, a per-session limit on far taps). The world in
  the address only if the operator wants it.
- **Larger:**
  - the object's own sections as ring items (Behaviour, Animation,
    Destination, Visibility…), grouped like Arrange. The operator agreed that
    Details' parts become halo items gradually, with exact numbers and scripts
    staying in a panel opened from them;
  - an Edit mode switch in a halo;
  - pictures in a halo; full rings for items;
  - the sky's halo; halos on avatars;
  - the trail (H3).
- Claude's suggestion was the object's sections next, since groups now exist
  for them. The operator wants to choose from the whole list, not only the
  last thing discussed.

## 5. How the work runs (unchanged)
- **Rounds:** a prebrief (`devtasks/PREBRIEF-*.md`) with decisions for the
  operator, then a sketch when the look matters. This round's sketch was a
  standalone page, published privately, so the operator could try it on a
  phone with no deploy. Then the build, Claude's own browser checks, a fresh
  check by **Claude Duet** (a prompt `OUTSIDE-REVIEW-PROMPT-*.md` pinned to a
  commit; the review saved as `REVIEW-*-duet.md`), then DEV, MAIN and PROD by
  the operator.
- **The harness:** `HARNESS_ROOT=/tmp/ah devtasks/harness/setup.sh <sha>`,
  then `node /tmp/ah/harness/server.mjs` (https://127.0.0.1:8443). Checks:
  - `halo-groups/hg.py`, `halos-2/h2.py` and `s13.py`,
    `reconnect/rc.py` (each takes desktop, phone or landscape);
  - `halos-2/fixes.py` and `touch-nav/tn.py`;
  - halos-1's `h1.py` and `signin-sync/c.py`, which need
    `signin-sync/authserver.mjs` in place of `server.mjs`.
- **Tests:** `(cd apps/client && node --test tests/*.test.js)` (2,070, 1
  skipped, at `dfaf5e0`); server files one at a time; `pnpm install
  --frozen-lockfile`, plus building `better-sqlite3` (`AGENTS.md`).
- **The operator** speaks by voice; transcription is loose, and some lines are
  meant for people around them. They ask "why" before accepting, and usually
  accept a recommendation once explained. They keep credit costs low, so start
  new sessions before chats grow long.
