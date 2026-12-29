# Fresh check: pictures and notes in a world

You are checking one change in Atrium, a multiplayer glTF browser (plain ES modules, no build step; a Node server and a
three.js page). **Review only; change nothing on any branch or deployed site.**

**Repository:** `joshmaurice/atrium`, branch `claude/pictures-notes`, pinned to `890d45a777cf31d8d3dd08854ac9062c07123ec5`. The change is
everything after `a9a8943`, which is what MAIN and PROD run: `git diff a9a8943 890d45a`. A later tip adds only notes and this prompt.

**Read first:** `AGENTS.md`; `devtasks/PREBRIEF-pictures-notes.md`, all of it (§2 the decisions, §7 and §8 what was built).

**Give the most time to two things:** what one person's picture or note can do to another person's page, and whether anything a person typed can be lost.

**The change, in short** (`apps/client/src/` unless named)
1. **Pictures** (`picture-file.js`, `picture.js`): a picture chosen on the Upload card is redrawn in the browser and made into a `.glb` with two sizes of it: 1024 for the world, and 2048 that nothing uses until it is opened. It is stored as a model is.
   `preflightProblem` (`packages/renderer-three/src/model-parse.js`) now counts only images that a texture names.
2. **Notes** (`note.js`, `note-card.js`, `note-file.js`): words typed, or read from a `.txt` or `.md`, kept in the world as `extras.atrium.note = { text, letters, opens }`.
3. **The words on the card** (`note-words.js`): each page lays them out and draws them itself, onto a sheet inside the card's own object. Its memory is counted in the world's 512 MB.
4. **Seen large** (`large-view.js`; the viewport's `click` and `openLarge` in `app.js`): a tap opens a picture or a note, for anyone, in their own page, with no message sent. Back, Escape, ✕ and a tap outside close it.
5. **An icon** on what opens (`open-marks.js`).
6. **The halos** (`halo-model.js`, `object-halo.js`): Upload and Note in Add; View, Edit note and Opens large on an object's ring. **Undo** (`edit-undo.js`) has two more kinds of step, `opens` and `words`.
7. **The server** (`packages/server/src/send-policy.js`, `session.js`): a rule for each on `add` and `send`; a note has at most 10,000 characters, and a world's notes 1 MB together.

No new kind of message, no new storage, no database migration.

**Questions**
1. **The server's rules.** Can a malformed `picture` or `note` get into a world, or be made of an object that isn't one, by any route: `add`, a group's children, `send` to a deeper or shallower field, the whole of `extras`, an avatar, a saved world loaded again?
   Do the client's rule and the server's ever disagree? (Both read `tests/fixtures/note-vectors.json` and `picture-vectors.json`.)
2. **The limits.** Can a world's notes pass 1 MB: several at once, Undo, Paste, a group? How long does adding them up take in a large world, on each write?
3. **A hostile world.** Its owner may not have used this page at all. Can a note or a picture freeze or crash a visitor's page, or use memory that isn't counted: very many notes, 10,000 characters without a space, joined or combining characters by the thousand,
   a huge, tiny, flat, animated or negative Scale, a note on an odd shape, a picture's `.glb` with a vast hidden image or none?
4. **Text from other people.** Is any of it treated as markup, in the large view, the caption, the card or the icon's hint? Can it mislead: text that runs from the right, look-alike messages?
5. **Drawing the words** (`createNoteWords`). Is its memory always given back, once: a note removed, changed, hidden, resized, the world left, a reconnect, the view made again? Can it draw again and again without end, or stop and leave old words up?
6. **The layout** (`layOut`, `drawingPlan`, `drawWords`). Are words ever left out without a "…", drawn past the card's edge, or is the card left bare when there was memory for it? The letters are never made smaller to fit.
7. **What was typed** (`note-card.js`). Is there a way to lose it other than Cancel or a reload: another object selected, another card or halo opened, Edit ending by itself or by Done, a refusal, no answer, a reconnect, a sign-out, a world change,
   the note removed or changed by another tab? Can a draft come back on the wrong note, or be added twice?
8. **Edit that ends by itself** (`tickAutoEdit`, `tickNoteCard`). Can it end while a note is being typed or is on its way? Can it stay on because of a card nobody can see?
9. **The tap.** Does a behaviour or a teleporter always win, in a group as well? Can one tap do two things, or open something after a drag, a hold, or the tap that closed the last one? What of mouse lock?
10. **Back.** `large-view.js` puts an entry in the browser's history. Can it leave extra ones, take the person out of Atrium, or close the wrong thing: opened twice quickly, closed by ✕ and then Back, a world change while open, a reload?
11. **Keys while it is open.** All but Escape and Tab are stopped before the world has them. Is a key that was held when it opened let go? Can the words still be scrolled, selected and copied by keyboard, and read by a screen reader?
12. **The picture's file.** Can a place, a camera's name or anything else from the original get through? Are turned photos, wide colour, transparency, very long and very small pictures right? Can the page run out of memory on a large one, and is that said?
13. **Counting only images in use.** Does the change to `preflightProblem` let any model past the limit that was stopped before, or that three.js will decode anyway?
14. **A text file** (`note-file.js`): is anything taken as text that isn't, or an ordinary file refused or shown wrongly?
15. **Undo.** `opens` and `words` go through the same table as a teleporter's destination. Is each right when another tab has changed the same note, when a write is refused or unanswered, and after the object is deleted and brought back? Is the destination's own step unchanged?
16. **Copy, Duplicate, Paste into another world, Your files:** does each keep a picture a picture and a note a note?
17. **Rollback.** Is `a9a8943` safe on a world that has them?
18. **The classic page** (`?bars=classic`), **Inspect**, models by address, the Library: is anything different that shouldn't be?
19. **Tests.** Do they prove the rules? What's missing?
20. **Anything else** in the change that looks wrong.

**Where the builder is least sure**
- Question 3: a world with very many notes wasn't tried, nor a hostile one. The time to lay out the longest note was tested with a made-up measure, not a browser's.
- Question 7: ✕ and a stray tap were tried in a browser, a refusal and no answer only in the unit tests; a sign-out or a world change with the card open was reasoned about.
- Question 9: a note that also has a behaviour wasn't tried in a browser.
- Question 17: the old server was run on a world with a note, and kept it. The old page was only read.
- The browser checks ran in Chromium only. Nothing was run in Safari or Firefox. The operator tried it on DEV, and it looks good to him; he didn't say which of the phone's own parts he tried (keyboard, Back, copying words).

**The operator's decisions, not findings:** what an object does when tapped wins over opening large; a bigger card shows more words, not bigger letters; letters keep their size, and "…" shows when they don't fit; four sizes of letters and no other formatting for now; Opens large is on at first;
Upload takes models, pictures and text files; only the owner adds notes; the icon's size and place. Say so if one of these causes a fault, but not as a matter of taste.
**Known:** a web address in a note is only text; a moving GIF becomes its first frame; HEIC is refused in most browsers; a world shows at most 256 models, pictures included; words not finished with are gone after a reload.

**Report:** start with a verdict; then findings, most severe first, each with an ID (M-n must-fix, S-n should-fix, N-n nit), file:line, the failure scenario, how you confirmed it,
and a suggested fix; say which you verified by running code.

**To run the tests:** `pnpm install --frozen-lockfile` at the repo root, then `(cd apps/client && node --test tests/*.test.js)`: 2,562 passed and 1 was skipped at the pin. For the server, from
`packages/server`: `node --test test/note-extras.test.js test/picture-extras.test.js` (38); run its files a few at a time, not all together. If a database test can't find its bindings, see `AGENTS.md`, Gotchas.
The browser checks are `pn1.py` and `nt1.py` in `devtasks/harness/checks/pictures-notes/` (see `devtasks/harness/README.md`); you needn't try to run them.
