# Fresh check: object sections, step 5, parts 2 and 3 (the Edit panel goes)

You are checking one change in Atrium, a multiplayer glTF browser (plain ES
modules, no build step; a Node server and a three.js page). **Review only;
change nothing on any branch or deployed site.**

**Repository:** `joshmaurice/atrium`, branch `claude/object-sections`, pinned to
`7f27a6f3189a86efedfbb37d217d040ef2103e71`. The change is everything after
`9304990` (what MAIN and PROD run, and what your last findings went into):
`git diff 9304990 7f27a6f`. Part 2 is `0d8b8e7`, part 3 is `7f27a6f`. A later tip adds only
notes and this prompt.

**Read first:** `AGENTS.md`; `devtasks/PREBRIEF-object-sections.md` (OS-L6 in §4, §30 to §34). For
what it builds on: your own `devtasks/REVIEW-object-sections-add-duet.md`.

**The change, in short**
1. **With the halos, the Edit panel is never in sight.** It stays in the document, `visibility: hidden`, because
   its controls are what the halos press (`haloHiddenPanels`, `haloShowPanels`, `haloUsable` in `app.js`).
   Details is off the ring. The classic page (`?bars=classic`) keeps the panel as it was.
2. **Behaviour has a card** (`behavior-card.js`, new): the page's own form and importer, moved out of the panel
   once. It shows one of the two at a time. Import… opens the file chooser in the tap itself.
3. **Rename… has a card** (`rename-card.js`, new). `sendRename` is the one way to send a name, for the card and the
   classic box.
4. **A tap on a ring's name opens its card** (a right-click or long press did before), with the credit, the model, the
   group and why it can't be renamed (`aboutObject`, `about` in `itemHalo`).
5. **Lights…** in the planet's halo, in Edit (`unseenNodes`, `haloUnseen`): what nothing is drawn for, empty groups aside.
6. **Messages over the view** for Paste's notes, a model that fails, and how to begin when Edit is first turned on.
7. `placeViewCard` takes `above`: Behaviour's card stops above the corner's buttons on a phone on its side.

Nothing on the server or in the protocol changed.

**Questions**
1. **Anything left behind in the panel.** Is there a message, a state or a control in `#edit-panel` that a user with the halos
   can no longer see or reach, and needs? Go through its markup in `index.html` and every writer of it in `app.js`.
2. **Code that thinks the panel can be seen.** Does anything focus, scroll to, measure or wait for something in it? Can the Tab
   key reach it? Does anything show it again: Edit off and on, Inspect, a reconnect, a world change, a sign-in?
3. **Rename.** Accepted, refused, never answered; with the card open, closed, or opened again on another object; another owner
   renaming or deleting it meanwhile; an Undo or a second rename under way. Is it always said, said once, and never sent for the
   wrong object?
4. **Behaviour's card.** The same for Save, Enabled and the importer's Save, which is two writes. What if the card closes between them?
   Can Settings… show anything but what is saved? Is a half-mapped graph ever kept for the wrong object?
5. **The file chooser.** Can it open when it shouldn't, or not open when it should? What if it is cancelled, or the same file is
   picked twice? The box is now emptied on every click.
6. **One thing over the view at a time:** the four cards, the number box, a ring, the corner halos. Can two be open, or one be left
   with nothing to close it?
7. **The tap on the name.** Can it fire from the press that opened the ring, from a step back, or under a long press?
8. **`unseenItem` is remembered** until the structure changes. Can it be wrong: a light moved into a group, hidden, given a mesh, or
   removed by another owner; a new world; a model that arrives later?
9. **Lights and cameras on a ring.** Does every item offered on one do what it says: Move, Rotate, Scale, Hide, Grouping, Behaviour,
   Delete, Undo? Can something be picked from the list that shouldn't be (an avatar's camera, a part of an external model)?
10. **`runnerStatus` now says `none`** for an object with no behaviour. Does anything rely on what it said before, the classic page too?
11. **Text from other people** (names, credits, model addresses, file and node names): is any of it treated as markup, or able to
    mislead in the name's card, the lists or the messages?
12. **Messages.** Can one wipe out another that matters, such as the Edit message over a refusal, or a refusal over Paste's note?
13. **Keys and focus.** Can a key pressed in a card reach the page, or the reverse? Where is the focus after each way out? Can all of it
    be used with a keyboard alone?
14. **The classic page** and **Inspect:** is anything different for them that shouldn't be?
15. **Cost.** Three more things run each frame, and `haloState` is read on every change of the selection. Is any of it heavy in a large world?
16. **Rights.** Can a visitor, or anyone outside Edit, reach any of it or send anything from it?
17. **Tests.** Do they prove the rules? What's missing?
18. **Anything else** in the change that looks wrong.

**Where the builder is least sure**
- Question 1. The list of what lived only in the panel was made by reading.
- Questions 3 and 4 with two things going wrong at once. Each was tried alone in a browser.
- Question 9. One light was selected, its ring seen and Delete used. The other items weren't tried on it.
- Question 15 was not measured.
- The phone's keyboard was simulated. The operator hasn't a world with a light, so nobody has tried Lights… by hand.

**The operator's decisions, not findings:** Details leaves the ring, and Behaviour has a card of its own. He tried both parts on DEV and
accepted them, the numbers coming only with Move, Rotate or Scale among them. As built, and not objected to: Remove only on the
ring; Settings… starting from what is saved; the card staying open after Save; the pencil on the name; Lights… beside Sky…. Say so if
one of them causes a fault, but not as a matter of taste.

**Report:** start with a verdict; then findings, most severe first, each with
an ID (M-n must-fix, S-n should-fix, N-n nit), file:line, the failure
scenario, how you confirmed it, and a suggested fix; say which you verified
by running code.

**To run the tests:** `pnpm install --frozen-lockfile` at the repo root, then
`(cd apps/client && node --test tests/*.test.js)`. At the pin, in the build session, 2,294 passed and
1 was skipped. The new tests are in `behavior-card.test.js`, `rename-card.test.js` and `halo-model.test.js`. The server's tests
don't apply. The browser checks are `os6.py` and `os9.py` in `devtasks/harness/checks/object-sections/` (see
`devtasks/harness/README.md`); last time you couldn't run these, and you needn't try. The rest of what was run is at the end of §31 and §33.
