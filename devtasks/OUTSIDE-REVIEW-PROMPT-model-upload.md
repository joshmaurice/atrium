# Fresh check: model upload

You are checking one change in Atrium, a multiplayer glTF browser (plain ES modules, no build step; a Node server and a
three.js page). **Review only; change nothing on any branch or deployed site.**

**Repository:** `joshmaurice/atrium`, branch `claude/model-upload`, pinned to `f5f4d2420e2785849b5b9993b92473a16d0a7b9b`. The change is
everything after `bfce00b`, which is what MAIN and PROD run: `git diff bfce00b f5f4d24`. A later tip adds only notes, one test and this prompt.

**Read first:** `AGENTS.md`; `devtasks/PREBRIEF-model-upload.md`, all of it (§4 the decisions, §9 and §10 what was built).

**This is the first time Atrium keeps files from its users, and anyone can make an account.** Give the server's side the most time.

**The change, in short**
1. **Storage** (`packages/server/src/model-files.js`, new; migration 5 in `db.js`): `.glb` files named by their SHA-256 in `models/` beside the database, with a row
   for each account that has one. 25 MB a file, 250 MB an account, 10 GB in all, 2 GB of the disk always left free, two uploads at once for one account.
2. **Routes** (`handleModelFiles`, `http-routes.js`): `POST` and `GET /api/models`; `GET /api/models/<sha>.glb`, open to anyone; `GET /api/models/<sha>/uses`;
   `DELETE /api/models/<sha>`.
3. **Delete takes the objects too:** `removeModel` (`world-registry.js`) opens each of the owner's worlds that uses the file, if it isn't open, takes the
   objects out (`removeWhere`, `session.js`), saves, and checks the saved copy. The file goes last.
4. **The Model card** (`model-form.js`, `index.html`, `app.js`): Choose a file…, checked in the browser from its own bytes under the address it will have
   (`fetchModelOrChosen`); nothing is sent before Add.
5. **Zips** (`zip-read.js`, new) and **smaller models** (`model-shrink.js`, new; glTF-Transform and a canvas in the browser).
6. **Your files** (`stored-files.js`, new): Use, and Delete….

No message in the protocol changed. The server's own `remove` has neither `requestSeq` nor `session`, which its schema already allowed.

**Questions**
1. **The limits.** Can one account, or many together, get past any of them: uploads at once, no `Content-Length`, a false one, chunked, cut off and tried
   again, the same file from many accounts, slow uploads held open? Can partial files fill the disk? Are the reservations always given back?
2. **What is stored.** Only the GLB header is checked. Can a stored file harm the site or a visitor when it is served from the site's own origin? Are the
   response headers enough? Can any path but an exact address read a file, or anything outside the folder?
3. **Who may do what.** Sign-in, same origin, one's own files only, on every route. Does any answer tell one account about another's files or worlds more than the count
   in `uses` does, and is that count too much?
4. **Refusing an upload** (`refuseUpload`): is every request answered or closed? Can it hang, be answered twice, throw outside a handler, or be used to hold memory
   or connections?
5. **Deleting from worlds.** This changes saved worlds and can't be undone. Can it remove anything but an object made from that file, in a world of that owner's? Can it lose
   other edits: one being made at that moment, a save under way, a world being opened or closed, two deletes at once, a server restart midway? Can a world be opened twice,
   or be left open for good? What does a client see if it is editing, dragging, undoing or has selected an object that goes?
6. **File and rows apart.** A crash between the rename and the row, or between the last row and the file; an upload of the file while it is deleted. What is left, and does it mend?
7. **Large databases.** `uses` reads every world's document, in the one process that runs every world. How long does that block for, and can one account make it happen often?
8. **Rollback.** Is the previous release safe on a migrated database, with uploaded models in its worlds?
9. **Zips.** Can a hostile one hang the page, run out of memory, or take the wrong file as the model? Are ordinary zips refused (data descriptors, a comment, a folder
   inside, other name encodings)?
10. **Smaller models.** Does what comes out look the same as what went in, but for detail? Think of skins, morph targets, vertex colours, tangents, sparse or shared accessors, several
    buffers, unusual texture positions, WebP, transparency, and a normal map as a JPEG. What does glTF-Transform drop without saying so?
11. **The check and the upload.** Can what is added differ from what was checked? Can the file's bytes stay in use after the card has moved on, for that file's address or another's? Is
    the world's download limit still right?
12. **The card.** Cancel, ✕, Edit off, a sign-out, a reconnect or a world change, at each stage: reading, checking, sending, adding. Can it stick, add twice, or add to the wrong world?
13. **Your files.** Can Delete ever act on a file other than the one it asked about? Is the question true when it is answered? Late answers, a double tap, two tabs.
14. **Text from other people** (file names, names inside zips, world names): is any of it treated as markup, or able to mislead?
15. **The address way** of adding a model, the Library and the classic page (`?bars=classic`): is anything different that shouldn't be?
16. **Tests.** Do they prove the rules? What's missing?
17. **Anything else** in the change that looks wrong.

**Where the builder is least sure**
- Question 5: a world closing at the very moment of a delete, two deletes at once, and a restart midway were reasoned about, not tried. A world being opened then was tried.
- Question 7 wasn't measured.
- Question 10: tried with simple models, Khronos samples and one made-up large one. No model with morph targets or WebP was made smaller.
- Question 1 with many accounts at once wasn't tried.
- Memory on a real phone wasn't measured. The operator made large models smaller on his, and it worked.

**The operator's decisions, not findings:** the limits; anyone with a file's address can fetch it, and the card says so; a file stays when its object is deleted; deleting a file deletes its
objects from all the owner's worlds, with no Undo; other people's worlds aren't touched; textures are made smaller by default; Blender, FBX and OBJ files are refused. Say so if one
of them causes a fault, but not as a matter of taste.
**Known, and next:** the deploy's backup doesn't cover the uploaded files. It will be dealt with before PROD.

**Report:** start with a verdict; then findings, most severe first, each with an ID (M-n must-fix, S-n should-fix, N-n nit), file:line, the failure scenario, how you confirmed it,
and a suggested fix; say which you verified by running code.

**To run the tests:** `pnpm install --frozen-lockfile` at the repo root, then `(cd apps/client && node --test tests/*.test.js)`: 2,354 passed and 1 was skipped at the pin. The
server's run one file at a time, from `packages/server`: start with `test/model-files.test.js` (15) and `test/model-files-worlds.test.js` (5). All the server's test files passed in the
build session. The browser checks are `mu1.py` and `mu2.py` in `devtasks/harness/checks/model-upload/` (see `devtasks/harness/README.md`); you needn't try to run them.
