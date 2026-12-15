# Fresh check: object sections, steps 1 and 2 and Add to

You are checking one change in Atrium, a multiplayer glTF browser (plain ES
modules, no build step; a Node server and a three.js page). **Review only;
change nothing on any branch or deployed site.**

**Repository:** `joshmaurice/atrium`, branch `claude/object-sections`, pinned to
`499d1c9e9013a73fe2b096437ab74ee4837aa869`. The change is everything after `1591fbf`
(main at `09ad42b` plus one notes-only commit): `git diff 1591fbf 499d1c9`. A later
tip adds only this prompt and a note about it.

**Read first:** `AGENTS.md`; `devtasks/PREBRIEF-object-sections.md` (the operator's
decisions OS-D1 to OS-D6, the accepted recommendations OS-L1, OS-L2, OS-L7 and
OS-L8, the rules OS1 to OS3 and OS6, and §9 to §11 as built). For what it builds on:
`devtasks/PREBRIEF-halo-groups.md` (HG1 to HG6) with your own
`devtasks/REVIEW-halo-groups-duet.md`; `devtasks/PREBRIEF-halos-2.md` R13–R28; and,
for Add to, `devtasks/PREBRIEF-grouping.md` GR8.

**Not in this change** (§8 steps 3 to 5): Animation, Behaviour, Destination, and
taking Details off the ring. Please don't report them as missing.

**The change, in short**
1. **Grouping** (`826d7d6`). Group, Ungroup, Go in and Go out become one group on an
   object's ring; when only one applies it sits on the ring itself. Go out is new on
   the ring and follows Escape's rule. An icon can be one of our own drawings.
2. **The number box** (`29e7990`, `number-box.js`). Move, Rotate or Scale from a ring
   opens a box with that one's three numbers, a Snap switch, World / Local, and, for
   Scale, Keep proportions. It writes through the panel's `commitVectorField`.
3. **The Scale handle's centre cube** (`29e7990`, `whole-scale.js`). Bigger, picked
   first where it is drawn, and its drag is worked out by us instead of by three.
4. **Add to** (`6479dc4`). An item in Grouping that opens a list of groups over the
   ring. It drives the panel's own Move to select.
5. **Layout** (`499d1c9`, `groupRingLayout`). An all-around ring that would cross the
   view's edge becomes a fan turned inward.

Nothing on the server or in the protocol changed.

**Questions**
1. **Writing to the right object.** The box commits a half-typed number when the
   selection changes (`leaveNumberBox`, called in `selectForEdit` before `selected`
   changes; also the `blur()` in the box's `hide()`). Can a typed number ever land on
   another object, be sent twice, or be lost without a sign? Try: the halo moving to
   another object, the object deleted, renamed or reparented by someone else, another
   tab changing the same value while it is typed, Edit turned off, a world change, a
   reconnect, Undo while a field has the focus.
2. **Keep proportions.** `proportionalScale` and `wholeScale`: the smallest size
   (`MIN_SCALE`), zero, negative and very uneven scales, and rounding between the
   number shown and the number stored. Is each change one Undo step, and does Undo
   restore the exact old scale?
3. **The centre cube.** `createWholeScaleHandle` replaces three r163's result in an
   `objectChange` listener that must run before the app's, wraps
   `control.pointerHover`, and changes geometry under the private `_gizmo`. Check the
   start scale and press point against: the touch slop and the put-back before a drag
   counts, a cancelled drag, a second finger, lost pointer capture, page zoom, an
   object inside a turned or scaled group, and another person's change during a drag.
   Can another mode or axis be affected? Can the cube hide a handle someone needs?
4. **When the box shows, and where.** `syncNumberBox` ties it to the handles
   (`handlesHeld`), to the hidden Edit panel (`haloHiddenPanels`) and to
   `numberBoxWanted`. Is there a way to be left with handles and no box, a box and no
   handles, or a box beside the panel? `numberBoxSpot`: clear of the object, the stick
   and the corner on a small phone, on its side, with the keyboard open, at a page
   zoom. It isn't placed again when only the camera moves: is that acceptable?
5. **Add to.** It sets the hidden select's value and dispatches `change`. Is every
   check of the panel's handler still reached, the "can't be undone" question
   included? Can a stale list choose the wrong group? `haloCanAddTo` runs from
   `stateFor`, every tenth frame while a ring is open, and rebuilds the list when its
   key changes: what does that cost in a world with many objects and busy visitors?
6. **The ring and the stack.** The list is one more level (`openChoices`,
   `pushLevel`). Check every way in and out of it, as in your last review: a tap
   outside, Escape, a choice, the object or the group going, a phone turning, the
   long-press guard (R28), and focus afterwards. After each Grouping verb, is the ring
   on the right object?
7. **Visitors.** Can anyone without edit rights reach Group, Ungroup, Add to or the
   box? Do Go in and Go out in Inspect only select?
8. **Layout.** `groupRingLayout` for five items and more: in the open it must still go
   all around (the operator's choice), and near an edge nothing may overlap or leave
   the view. Can the group's label cover something that has to be tapped?
9. **Names from a world** appear in the list, its tooltips and the ring. Is any of it
   ever treated as markup, or able to mislead (control characters, very long names)?
10. **Accessibility.** Names, roles and focus order in the box and the list; reaching
    both with a keyboard alone; targets big enough for a finger.
11. **Tests.** Do they prove the rules? What's missing?
12. **Anything else** in the change that looks wrong.

**Where the builder is least sure**
- A refusal after a choice in Add to (or after Group and Ungroup on the ring) is
  written to the Edit panel's error line, which is out of sight while a ring is in
  use. The number box shows errors only while it is open.
- The box's Move and Rotate numbers are the object's own values, relative to its
  group, whatever World / Local says: that switch only turns the handles.
- Keep proportions covers typed numbers and the cube, not the X, Y and Z handles.
- The cube's new drag (right or up grows, left or down shrinks, 120 px doubles) went
  beyond the brief. The operator judges the feel; please judge whether it is correct.

**Report:** start with a verdict; then findings, most severe first, each with
an ID (M-n must-fix, S-n should-fix, N-n nit), file:line, the failure
scenario, how you confirmed it, and a suggested fix; say which you verified
by running code.

**To run the tests:** `pnpm install --frozen-lockfile` at the repo root, then
`(cd apps/client && node --test tests/*.test.js)`. At the pin, in the build session,
2,107 passed and 1 was skipped, so running them all again adds little; the install is
for probes of your own. The new tests are in `halo-model.test.js` and
`number-box.test.js`. The server's tests don't apply. The browser checks are `os1.py`,
`os2.py` and `os3.py` in `devtasks/harness/checks/object-sections/` (see
`devtasks/harness/README.md`), if you can run a browser; all pass at three sizes,
except that `os2.py` skips its half-typed-number case in phone portrait.
