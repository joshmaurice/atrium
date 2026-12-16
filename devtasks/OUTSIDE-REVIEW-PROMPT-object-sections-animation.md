# Fresh check: object sections, step 3's first half (Animation)

You are checking one change in Atrium, a multiplayer glTF browser (plain ES
modules, no build step; a Node server and a three.js page). **Review only;
change nothing on any branch or deployed site.**

**Repository:** `joshmaurice/atrium`, branch `claude/object-sections`, pinned to
`9deafe89bc2420ff8f4cee8d646ce31af3c6f8a6`. The change is everything after
`a52c6ab` (what MAIN and PROD run, and what you checked last):
`git diff a52c6ab 9deafe8`. A later tip adds only this prompt and notes about it.

**Read first:** `AGENTS.md`; `devtasks/PREBRIEF-object-sections.md` (OS-L2, OS-L4,
the rules OS1 to OS6, and §15 and §16 as built). For what it builds on: your own
`devtasks/REVIEW-object-sections-duet.md`, and `devtasks/PREBRIEF-halo-groups.md`
(HG1 to HG6).

**Not in this change:** Behaviour, Destination, and taking Details off the ring
(§8, the rest of step 3 and steps 4 and 5). Please don't report them as missing.

**The change, in short**
1. **Animation on the ring** (`e8bd88d`; `animationItems` in `halo-model.js`). On a
   model with clips, in Edit: Play or Stop, Loop, and Clip…, which opens a list. Every
   item goes through the Details panel's own controls (`haloRun`, `haloChoices` in
   `app.js`), which the ring reads with the new `offered()` in
   `model-animation-panel.js`.
2. **How every ring and group refreshes** (`e8bd88d`; `refreshOpen`, `onItemClick`,
   `showState`, `follow` in `object-halo.js`). It used to open the ring again when the
   items' ids changed, and only with nothing open over it. Now it updates the buttons in
   place when only their state changed, and a group marked `live` (Animation) is
   refreshed while it is open. This touches every object's ring, not only models'.
3. **The halo holds still** while Animation is open (`heldBox` in `place()`), because a
   model whose parts move has an on-screen box that moves.
4. **The clip after a Stop** (`9deafe8`; `syncChoice` in `model-animation-panel.js`). The
   operator found that Play after Stop played the model's first clip. With nothing saved,
   the clip last shown now stays. One older test expected the faulty result and was
   changed ("V2 + F-L12 item 1").

Nothing on the server or in the protocol changed.

**Questions**
1. **The refresh, for every object.** Does any ring or group that isn't Animation behave
   differently from `a52c6ab`? Try: Hide and Show, Group and Ungroup, Duplicate, Go near
   coming and going, a request that is refused, the selection changed from elsewhere, the
   object deleted or renamed by another owner. `itemsKey` also compares titles, `enabled`
   and `pressed`: can the ring be rebuilt in a loop, too often, or not when it should be?
2. **In place.** `Object.assign(it, now[i])` and `showState` update what a button holds.
   Can a button show one thing and do another? Can something old be left on it (`pressed`,
   the lit state, `aria-expanded`, an item list)?
3. **A tap during a refresh.** `refreshOpen` waits while a touch is armed. Can a tap still
   be lost, or land on a different item than the one pressed: with a mouse, with the
   keyboard, or when Play turns into Play and Stop just as a clip ends?
4. **The stack.** Check the ways in and out, with Animation and its list open: Escape, a tap
   outside, a second tap on the group, the model deleted or replaced, its clips changing,
   Edit turned off, a world change, a reconnect, a phone turning. Is the focus always
   somewhere sensible?
5. **The clip rule.** Can the clip that is shown differ from the one that Play sends? Try a
   refused Play or Stop, a write still out, another owner's change at each point, a saved
   value with `playing: false`, a saved clip the model lacks, a model whose file changes,
   and a clip that ends by itself. Is the changed test still testing what it was for?
6. **One set of controls, two readers.** `offered()` runs `syncChoice`, which changes
   state, and it runs from the ring's tenth-frame refresh. Can that disturb the panel, or
   a pick made in it? What does the refresh cost while a ring is open?
7. **`waiting`.** Items are dimmed while a write is out. Is there any way for them to stay
   dimmed for good (a lost answer, a reconnect, a change of object or world)?
8. **`heldBox`.** While Animation is open the halo keeps its place even if the object
   really moves (another owner drags it, a behaviour turns it) or the camera does. Is
   that acceptable, and is it always let go afterwards?
9. **Rights.** Can a visitor, or anyone in Inspect, reach Play, Stop, Loop or Clip…?
10. **Clip names** come from a model's file and appear in the list, titles and notes. Is any
    of it treated as markup? Very long, empty, duplicate or odd names?
11. **Accessibility.** `aria-pressed` on Loop, `aria-disabled` while waiting,
    `aria-current` in the list, and reaching all of it with a keyboard alone.
12. **Tests.** Do they prove the rules? What's missing?
13. **Anything else** in the change that looks wrong.

**Where the builder is least sure**
- Item 2 above is the widest change: a small feature changed the code that every ring
  runs. The regression checks pass, but the builder's own checks also passed before the
  operator found the clip bug.
- Only touches hold a refresh back. With a mouse, a refresh between the press and the
  release replaces the button when the ids change, so that click would be lost.
- `openChoices` now focuses without `preventScroll`, so that the current clip is scrolled
  into view in a long list. That applies to Add to's list as well.
- With only the ring open, not Animation, it still follows a playing model's moving box, as it
  did before.

**The operator's decisions, not findings:** he tried this build on DEV and accepts it. In the
brief's §15: Play and Stop both show when a clip has ended; the item is named "Clip…";
choosing a clip while stopped doesn't start it; the choice is forgotten when another
object is selected. Say so if one of them causes a fault, but not as a matter of taste.

**Report:** start with a verdict; then findings, most severe first, each with
an ID (M-n must-fix, S-n should-fix, N-n nit), file:line, the failure
scenario, how you confirmed it, and a suggested fix; say which you verified
by running code.

**To run the tests:** `pnpm install --frozen-lockfile` at the repo root, then
`(cd apps/client && node --test tests/*.test.js)`. At the pin, in the build session,
2,145 passed and 1 was skipped, so running them all again adds little; the install is
for probes of your own. The new tests are in `halo-model.test.js` and
`model-animation-panel.test.js`. The server's tests don't apply. The browser check is
`os5.py` in `devtasks/harness/checks/object-sections/` (see `devtasks/harness/README.md`),
if you can run a browser; it passes at three sizes at the pin. `os1.py` to `os4.py`,
`hg.py`, `h2.py`, `s13.py` and `fixes.py` were last run on `e8bd88d`, before item 4.
