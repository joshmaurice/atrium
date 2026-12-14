# Fresh check: the halo groups round

You are checking one change in Atrium, a multiplayer glTF browser (plain ES
modules, no build step; a Node server and a three.js page). **Review only;
change nothing on any branch or deployed site.**

**Repository:** `joshmaurice/atrium`, branch `claude/halo-groups`, pinned to
`faf0de14b8a7baaefa2764f1199e3c23852284ca`. The change is everything after `258b34e` (main):
`git diff 258b34e faf0de1`. A later tip adds only this prompt.

**Read first:** `AGENTS.md`; `devtasks/NOTES-2026-12-13-halo-groups-and-agenda.md`
(why: the halo rules are meant as basic rules of a new interface to the
internet, alike on a laptop, a phone and later a headset);
`devtasks/PREBRIEF-halo-groups.md` (the decisions HG-L1 to HG-L9, the
operator's picks in §7, the rules HG1–HG7, §8 as built); and, for the halo it
builds on, `devtasks/PREBRIEF-halos-2.md` R13–R28 (R27: item halos and their
stack).

**The change, in short.** In Edit mode the object's ring now has **Arrange**,
a pure group holding Move, Rotate and Scale, in their place. A tap, a
right-click or a long press on it opens its halo: a small ring of its items
around it, the object's ring dimmed behind, one more level of the halo stack.
Pure groups carry a mark (a ring of small circles). Items inside a group work
as on the ring: a tap uses one, a right-click or long press opens its card.
Separately (its own commit), name labels over avatars and pads shrink with
distance and fade out far away. Files: `apps/client/src/halo-model.js`,
`apps/client/src/object-halo.js`, `apps/client/index.html` (styles),
`apps/client/src/label-distance.js` (new), `apps/client/src/LabelOverlay.js`,
and their tests. Nothing on the server changed.

**Questions:**
1. **The rule (HG1).** Can a tap on a group ever run an action, or a tap on an
   item inside a group do anything other than what the same item did on the
   ring before (Move, Rotate, Scale: the handles, the halo closed, the next
   halo starting on the object's ring)? Does anything else in the page (the
   classic page, Inspect's ring, the corner halos, the keyboard path R21,
   `REDRAWS` verbs, the touch timer R15, R28's click guard) still assume Move,
   Rotate and Scale sit on the ring, or that every item has an action?
2. **The stack.** A group's ring is a level of the same stack as the cards
   (`pushLevel`, `popCard`, `closeCards`). Check every way in and out: a tap
   outside, Escape, a tap on the lit group item, a card from inside, a verb
   from inside, the ring closing or moving to another object (R22) while the
   group is open, the object moving or being deleted by someone else, the
   selection changing, a resize or rotation of a phone, the page hidden. Can a
   level be left behind, the ring stay dimmed, focus be lost, or
   `window.__itemHalo` mislead?
3. **Placement (HG2).** `groupRingLayout` and `openGroup` place the small ring
   once, at opening, from the group item's position and the ring's centre. Is
   that right when the ring was placed in the big-object layout (R25), near a
   view edge, at a page zoom (`pageScale`), or when the group's items would go
   off screen? Does the "all around" case (more than four items) work when it's
   used?
4. **Touch and accessibility.** Long press on an item inside the group, the
   catcher under it, a finger that moves, Chrome on Android's own contextmenu
   (S-7 in halos-2), `aria-*` names and focus order, reduced motion.
5. **Contents and layout apart (HG5).** Is the tree really independent of how
   it's drawn, so a later layout or a user setting could replace the small ring
   without touching `objectItems`? Anything that would make a second group, or
   a group inside a group, awkward?
6. **The labels (HG7).** Is the camera's world position the right thing to
   measure from (third person, first person, the SOM camera)? Any cost per
   frame worth worrying about with many labels? Does anything else style those
   label elements' `transform` or `opacity`?
7. **Tests.** Do they prove the rules? What's missing?
8. **Anything else** in the change that looks wrong.

**Report:** start with a verdict; then findings, most severe first, each with
an ID (M-n must-fix, S-n should-fix, N-n nit), file:line, the failure
scenario, how you confirmed it, and a suggested fix; say which you verified
by running code.

**To run the tests** (results at the pin, from the build session: the app
suite 2,057 with 1 skipped; all pass): `pnpm install --frozen-lockfile` at the
repo root (see `AGENTS.md`'s gotcha about `better-sqlite3` only if you run the
server's tests, which this change doesn't touch), then
`(cd apps/client && node --test tests/*.test.js)`. The model's tests are in
`apps/client/tests/halo-model.test.js`; the labels', in
`label-distance.test.js`. The browser check is
`devtasks/harness/checks/halo-groups/hg.py` (see `devtasks/harness/README.md`),
if you can run a browser.
