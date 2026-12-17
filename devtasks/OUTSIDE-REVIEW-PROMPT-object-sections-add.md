# Fresh check: object sections, step 5, part 1 (Add in the planet's halo)

You are checking one change in Atrium, a multiplayer glTF browser (plain ES
modules, no build step; a Node server and a three.js page). **Review only;
change nothing on any branch or deployed site.**

**Repository:** `joshmaurice/atrium`, branch `claude/object-sections`, pinned to
`f3dde111be67d8c9d21061d461370ccacfe162ed`. The change is everything after
`224ae71` (what MAIN and PROD run, and what your last findings went into):
`git diff 224ae71 f3dde11`. One commit in between, and a later tip, add only notes and
this prompt.

**Read first:** `AGENTS.md`; `devtasks/PREBRIEF-object-sections.md` (§22, §26, and §27 as
built). For what it builds on: your own
`devtasks/REVIEW-object-sections-destination-duet.md`.

**Not in this change:** a panel of its own for Behaviour, and taking Details off the ring
(parts 2 and 3). The Edit panel keeps its Add buttons until part 3. Please don't report
these as missing.

**The change, in short**
1. **Two items in the planet's halo, in Edit only** (`addItems`, `worldItems` in
   `halo-model.js`): Add, a group (Shape…, Teleporter…, Model…, Library…, Group…), and Sky…,
   a list. They are the first group and list in a corner halo. `object-halo.js` opens them over
   the arc, with no object of its own (`node` is null): `openOver`, `cornerDrawn`,
   `cornerClosed`, `refreshCorner`.
2. **A new object's ring opens on it** once there is something to put it round, for up to 5 s
   (`ringWhenThere`, `tickAdd` in `app.js`).
3. **Teleporter…** opens the destination card for one that isn't there yet (`openAddTeleporter`),
   with its own `words`, `done` and `note`.
4. **Model… and Library…** are the page's own forms, moved once out of the Edit panel into a card
   (`add-card.js`, new). The card shows whichever form says it is open (`sync`, once a frame).
5. **Group…** lists the empty groups and can make one (`addEmptyGroup`). Making one is new.
   Nothing is drawn for it, so its ring uses a made-up box (`bareBox`).
6. **Placing:** `placeViewCard` was taken out of the destination card, for both cards.
7. **A fix to older behaviour:** a tap that steps back from something open over a corner halo no
   longer closes the halo beneath (`steppedBack` in `object-halo.js`).

Nothing on the server or in the protocol changed.

**Questions**
1. **Code written for an object, now run with none.** Can anything in `object-halo.js` reached
   with `node` null throw, act on the last object, or leave the arc dimmed, dead or without a
   way out? Try every way to close at each depth, and an arc drawn again while a ring or a
   list is open over it.
2. **The ring that opens by itself.** Can it open on the wrong object, after you have moved on,
   over something else that is open, or under a press? Try a slow model, two adds close
   together, an Undo before it opens, a rename or delete by another owner, and Edit off and on.
3. **The answers.** For each of the five: accepted, refused, "already in use" (one retry with
   another name), and never answered; with the card open, closed, or closed and opened again.
   Is the user always told, told once, and is only the right object selected?
4. **Undo and Redo** of each kind of add, the empty group above all: make one, put an object in
   it, Undo both, Redo both; make one, have another owner fill or delete it, Undo.
5. **Empty groups.** What counts as one (`isBareNode`, `bareNodes`)? Can the list offer something
   that isn't a group, or that shouldn't be deleted? Does everything on its ring do what it
   says for something with no size: Move, Rotate, Scale, Duplicate, Copy, Hide, Grouping, Go near?
6. **`bareBox` and everything else.** Does the ring still close, as before, for an object that has
   nothing drawn but isn't an empty group (a model still loading, or one that failed)?
7. **The forms in their new home.** The Model form and Library grid were written for the panel.
   Does anything still take them to be inside it: showing or hiding the panel, Escape, focus,
   the gate that keeps one open, drag and drop of a model, a reconnect, a world change?
8. **Keys and focus.** Can a key pressed in a card reach the page, or the reverse? Where is the
   focus after each way out? Can all of Add be used with a keyboard alone?
9. **Where the new teleporter goes.** It is worked out when Add is pressed, and the "Visitors
   arrive here" note once a frame. Can the two disagree?
10. **Sky….** Can the list, its mark and the world disagree? Is a sky that fails always said, and
    never to a visitor, or over and over?
11. **The destination card for a teleporter that exists.** Did `words`, `done`, `note` or
    `placeViewCard` change anything for it?
12. **The corner halos otherwise.** Are the person's halo, the planet's other items and a visitor's
    planet as they were? Does the arc of five fit on a small phone, either way up?
13. **The `steppedBack` fix.** It ignores a click on the scrim for 700 ms after a tap steps back.
    Can it swallow a tap that was meant?
14. **Text from other people** (group names and paths, the library's and skies' names): is any of
    it treated as markup, or able to mislead in the lists?
15. **Cost.** `tickAdd` and the note run every frame, and the halo's state is read at each refresh.
    Is any of it heavy in a large world, with Add closed?
16. **Rights.** Can a visitor, or anyone outside Edit, reach any of it or send an add from it?
17. **Tests.** Do they prove the rules? What's missing?
18. **Anything else** in the change that looks wrong, or that will get in the way of part 3.

**Where the builder is least sure**
- Questions 2 and 3 with two things going wrong at once. Each was tried alone in a browser.
- Question 5: the empty group's ring was opened, and Delete, Arrange and Go near were seen on it,
  but only Go near and Add to were used. The rest were not tried on something with no size.
- Question 15 was not measured.
- The phone's keyboard was simulated, and the library and skies were the harness's stand-ins.

**The operator's decisions, not findings:** Add is in the planet's halo; Undo and Redo stay corner
buttons; Paste stays on the clipboard button; no long press on the ground. He tried this build on
DEV and said it looks fine on the phone. "Group…" (a longer name is cut off), the Library closing
after one item, and Sky… beside Add are as built. Say so if one of them causes a fault, but not as
a matter of taste.

**Report:** start with a verdict; then findings, most severe first, each with
an ID (M-n must-fix, S-n should-fix, N-n nit), file:line, the failure
scenario, how you confirmed it, and a suggested fix; say which you verified
by running code.

**One more thing, at the end of the report:** the operator is thinking of having you build some of
the later steps. Say in a line each whether, in your own copy, you could (a) install the packages,
(b) run the client tests, and (c) run the browser check below, and what stopped you if not. Don't
push anything to find out.

**To run the tests:** `pnpm install --frozen-lockfile` at the repo root, then
`(cd apps/client && node --test tests/*.test.js)`. At the pin, in the build session, 2,259 passed and
1 was skipped. The new tests are in `add-card.test.js`, `destination-card.test.js`,
`halo-model.test.js` and `app-wiring.test.js`. The server's tests don't apply. The browser check is
`os8.py` in `devtasks/harness/checks/object-sections/` (see `devtasks/harness/README.md`); it passes at
three sizes at the pin. The rest of what was run is at the end of §27.
