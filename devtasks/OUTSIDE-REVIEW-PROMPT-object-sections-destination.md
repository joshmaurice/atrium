# Fresh check: object sections, step 4 (Destination)

You are checking one change in Atrium, a multiplayer glTF browser (plain ES
modules, no build step; a Node server and a three.js page). **Review only;
change nothing on any branch or deployed site.**

**Repository:** `joshmaurice/atrium`, branch `claude/object-sections`, pinned to
`19d069a09339a9e8d60e220ded8b78554bc0cbb7`. The change is everything after
`efccd8d` (what MAIN and PROD run, and what your last findings went into):
`git diff efccd8d 19d069a`. Two commits in between, and a later tip, add only notes
and this prompt.

**Read first:** `AGENTS.md`; `devtasks/PREBRIEF-object-sections.md` (OS-L5, the rules
OS1 to OS6, §21, §22, and §23 as built). For what it builds on: your own
`devtasks/REVIEW-object-sections-behaviour-duet.md`.

**Not in this change:** taking Details off the ring, and Add in the planet's halo (§8
step 5, §22). Please don't report them as missing.

**The change, in short**
1. **Goes to… on the ring** (`destinationItems` in `halo-model.js`), in Edit, on a teleporter
   only. A plain item, dimmed while that teleporter's destination can't be changed.
   `haloDestination` in `app.js` says when.
2. **The card** (`destination-card.js`, new): where it goes now, a list with the commons and
   your worlds, an address box, Save and Cancel. The box is the one value; the list only
   writes to it and follows it. Step 5's Teleporter… in Add is meant to open the same card.
3. **The write:** one `client.sendField` of `extras.atrium.teleporter.destination`. Nothing
   changes in the tab until the server has answered. The card remembers every write still
   out, with its node, so a refusal that comes after it has closed is said over the view.
4. **Undo and Redo of it** (`edit-undo.js`: `registerDestination`, `destinationSet`,
   `destinationAccepted`, `destinationPending`, and a `destination` case in the check and the
   start of an Undo). This is a new kind of step in the engine that every edit uses.
5. **Placing it:** `placeNumberBox` was split, so that the card and the number box are placed
   by the same `boxSurroundings()`.

Nothing on the server or in the protocol changed: the server already took this field.

**Questions**
1. **What Undo puts back.** The old value is read at the send, and again when another
   session's change arrives first (`destinationSet`). Is that always what the server
   replaced? Try two owners in every order, the same value from both, and an Undo or a Redo
   that is itself out when another change lands.
2. **The engine, for every other edit.** Can a destination step, or one still out, block, lose
   or reorder another kind of step? Can Undo stay blocked for good (a lost answer, a
   reconnect, Edit turned off, a world change)?
3. **A destination step with others around it.** Add, change, Undo twice, Redo twice; change,
   delete, Undo the delete, Undo the change; change, rename, Undo; a teleporter in a group,
   grouped or ungrouped since; a duplicate or a copy of one that was changed.
4. **Other edits while a Save is out.** Delete, Duplicate, Copy, rename, Move or Group of the
   same teleporter before the answer comes. Is the right value captured, and the right
   object written?
5. **The card and its object.** Can a Save reach another teleporter than the one the card was
   opened on? Try: the selection changed, the object deleted, replaced or renamed by
   someone else, two objects with one name, the world changed. The card is closed by a
   check once a frame (`tickDestinationCard`), not by the selection itself.
6. **What the card says.** Can "Now:", the box, the list and the world disagree? Try a world list
   that comes late or fails, the same world written two ways, a destination that isn't one
   of your worlds, a world on another server, and someone else's change with the box
   untouched, edited, or while a Save is out.
7. **Addresses and text.** What can be saved that shouldn't be: odd schemes, spaces, very long
   ones, control characters, a path the server reads differently from the page? Names and
   destinations come from worlds and other people: is any of it treated as markup, or able
   to mislead in the card, the ring's tooltip or the Undo text?
8. **Dimmed or stuck.** Can Goes to… or Save stay dimmed for good, or be usable while a write
   is out?
9. **Keys and focus.** The card stops every key pressed inside it from reaching the page. Does
   that break anything that should work there? Check Escape with the focus in the card,
   outside it, and with a ring or another panel open; where the focus is after it closes;
   and reaching all of it with a keyboard alone.
10. **Where it sits.** Clear of the object and the controls on a small phone, either way up, with
    the keyboard open and at a page zoom. Did splitting `placeNumberBox` change anything for
    the number box? Can both be open, or the card and the Edit panel?
11. **The ring with one more item.** Does a teleporter's ring still fit, near an edge too?
12. **Rights.** Can a visitor, or anyone in Inspect, reach the card or send the write from it?
13. **Ready for step 5?** Is there anything in the card's interface (`open({ title, node, value,
    send })`, with `node` null for a teleporter that isn't there yet) that will not hold for that?
14. **Tests.** Do they prove the rules? What's missing?
15. **Anything else** in the change that looks wrong.

**Where the builder is least sure**
- Questions 3 and 4. The unit tests cover a destination step alone, with another owner, and
  after the teleporter has gone. The mixed sequences in those two questions were reasoned
  through from the order of messages on one socket, not run.
- The card follows its object in the render loop. In a tab whose frames are paused it can
  stay open until the next frame; Save checks the selection again itself.
- `haloDestination` leaves the item out, without saying why, when the teleporter's name now
  belongs to another object.
- A phone's keyboard was simulated in the browser check.

**The operator's decisions, not findings:** he tried this build on DEV and reported no problem.
The names ("Goes to…" on the ring, because "Destination…" is cut off there; "Destination" on
the card), the pin, and the list having the focus first are as built. Say so if one of them
causes a fault, but not as a matter of taste.

**Already known:** edit-polish-3's `c.py` shows no "Visitors arrive here" note when a teleporter is
dragged onto the arrival point. It is the same on the code before this step, and nobody has
looked into why.

**Report:** start with a verdict; then findings, most severe first, each with
an ID (M-n must-fix, S-n should-fix, N-n nit), file:line, the failure
scenario, how you confirmed it, and a suggested fix; say which you verified
by running code.

**To run the tests:** `pnpm install --frozen-lockfile` at the repo root, then
`(cd apps/client && node --test tests/*.test.js)`. At the pin, in the build session,
2,216 passed and 1 was skipped, so running them all again adds little; the install is
for probes of your own. The new tests are in `destination-card.test.js`,
`destination-undo.test.js` and `halo-model.test.js`. The server's tests don't apply. The
browser check is `os7.py` in `devtasks/harness/checks/object-sections/` (see
`devtasks/harness/README.md`), if you can run a browser; it passes at three sizes at the pin.
The rest of what was run is in §23.
