# Pre-brief: pictures and notes in a world

**Written:** 2026-12-27. **Branch:** `claude/pictures-notes`, from `0e405c6` (the tip of `claude/directory`; DEV, MAIN and PROD run `a9a8943`, COMPLETE).
**Status: decided on 2026-12-27. Part 1 (pictures) is built (§7); he tried `8908570` on DEV on 2026-12-28: "looks good". Part 2 (notes) is built the same day (§8); he tried `27f3480` on DEV and asked for larger letters, then `890d45a` with them: "looks good". Claude Duet checked it the same day; the findings are fixed (`REVIEW-pictures-notes-duet.md`). MAIN and PROD still run `a9a8943`.**
Page and server. No new kind of message, no new storage, no database migration.
Facts in §3 were read in the code at `0e405c6` (the same code as `a9a8943`), except where it says they were run.

## 1. What this round is
- **A picture** from your device stands in the world as a flat object. A tap shows it large, filling most of the screen.
- **A note** is a card in the world with your words on it, as many as fit. A tap shows all of it, easy to read.
- **Anyone can open either, at any time,** with the owner away. It happens in the visitor's own page and changes nothing in the world.

He described both on 2026-12-27 (`HANDOFF-pictures-notes.md` §1). A note is typed, or made from a text file (PN4).

## 2. Decisions
PN1 to PN6 are the handoff's; PN3 changed here, and PN7 and PN8 are new. **He chose** PN1 and PN7 as suggested, and **PN4 is his own.**
He was shown PN5 and PN6 and didn't change them. PN3 and PN8 are Claude's, in the brief he was sent, and weren't asked about.

| | Question | Answer |
| --- | --- | --- |
| PN1 | Which tap wins when a picture or note also does something when tapped? | **What it does.** The large view is then View, in its halo, which visitors can open too. A behaviour that doesn't wait for a tap (spinning, say) doesn't get in the way: the tap opens it large |
| PN2 | How is a picture made scenery only? | A switch in its halo, **Opens large**, on at first. Off, a tap does nothing. The same for a note. (He asked what this meant, then said yes) |
| PN3 | How large is a stored picture? | **Two sizes in one file: 1024 on the long side in the world, 2048 when opened** (§3.1) |
| PN4 | One card for all files, or a separate one for pictures? | **His:** in Add, Model is renamed **Upload**, and takes 3D files, pictures and text files. **Note** is beside it, for typing. No Picture item. *Claude's:* a text file becomes a note, and a 3D model's web address stays on the Upload card |
| PN5 | Who can write notes? | Only the owner for now, as with everything else in a world |
| PN6 | Must you be near to open one? | No |
| PN7 | When a note is made bigger, does it show **more words** or **bigger letters**? | **More words,** which is how he put it. The card has a letter size as well, Normal or Large, for a sign to be read from a distance |
| PN8 | How long can a note be? | 10,000 characters, about 1,600 words |
| PN9 | How do you see that something opens? | **His, during the build:** a small icon on the object, a framed painting for a picture and a page of text for a note. With a mouse over it, it says what it means |

**Taken as settled unless he objects:**
- A new picture is 1.5 m on its long side, upright, in front of you and facing you. It keeps its shape and is resized with Scale.
- It shows its own colours whatever the world's light, so a photo isn't dark in a dark world.
- Its name is the file's, and shows under the large view.
- A note is plain text with its line breaks. A web address in it is only text, not a link, in this round.

## 3. What the code has now
### 3.1 Pictures: why two sizes
A world may use 512 MB of texture memory. What a picture takes depends on its width and height, not its file size (worked out with `estimateTextureBytes`):

| A 3:2 photo, long side | Memory | How many fill a world |
| --- | --- | --- |
| 2048 | 14.2 MB | 36 |
| 1024 | 3.6 MB | 143 |

Models share the same 512 MB, and past it an object doesn't show at all. At 2048 a small museum would run out, though 2048 matters only when a picture is opened.

**Run in Node, not in a browser:** a `.glb` with the 1024 picture on the flat shape, and the 2048 one stored in the file with nothing using it.
- The server's own check (`glbLayoutOk`) accepts it. It was 696 KB, against 578 KB with the 2048 one alone (a made-up photo; real ones will differ).
- **The page counts both pictures** toward the 512 MB (`glbImages`, `preflightProblem`). It has to count only those a material uses.
- **To check in the browser first:** that three.js never decodes the unused one. If it does, fall back to one picture at 1536 (8 MB, 64 to a world).

### 3.2 Pictures: preparing the file
- **`browserPicture` can't be used as it is.** It leaves colours unconverted, which is right for a model's textures and wrong for a phone photo in a wide colour range.
  A picture needs a function of its own: apply the turn, convert to sRGB, draw at both sizes, write a JPEG, or a PNG if anything is see-through.
- **That redraw also leaves behind where the photo was taken.** No picture's own bytes are ever sent, even when it is small enough already.
- **Smaller textures** must not apply to a picture: the card's box would cut the 2048 one down (run: it does see it as too large).
- **Kinds:** whatever the browser can open. If it can't (HEIC in most), say so in words. A moving GIF becomes its first frame.
- **Your files** lists only names and sizes, and Use adds a model. So the file has to say it is a picture as well, or one added again would come back as a plain model.

### 3.3 Where "this is a picture" and a note's words are kept
- `extras.atrium.picture = { opens }`, beside `model`. `extras.atrium.note = { text, letters, opens }`, on an ordinary flat card.
- **An `add` accepts keys in `extras.atrium` that it doesn't know, without checking them,** and leaves `atrium` out of the 16 KB limit on extras. So a note has no length limit
  except the 1 MB message until this round adds a rule. The rule goes in `checkAtriumExtras` (adding) and `authorizeNodeSend` (changing).
- **Paste drops keys it doesn't know** (`ATRIUM_KEYS`), so both have to be added there, and to `atriumProblem`, which Duplicate and Undo use.
- **Everyone who enters gets all the notes in the world.** So there is also a limit for a whole world, 1 MB, as behaviours have.
- **Undo** has a kind for each thing it can take back. Changing a note's words needs one, modelled on a teleporter's destination.

### 3.4 The tap
- The new branch goes in the viewport's `click`, outside Edit and Inspect, where `activateClickTarget` finds nothing. PN1 also covers a picture in a group that does something when tapped.
- **On a computer with mouse lock on, the same click also locks the mouse** (a second `click` listener). Opening large must stop that, let go of a lock already held, and aim from the crosshair.
- **In Edit a tap still selects.** The owner uses View in the halo. A halo opened outside Edit turns Edit on by itself, so View has to end that.
- **Back on an Android phone** would leave Atrium while a picture is open. Nothing in the page uses the browser's history today, so this is new: Back should close the picture.

### 3.5 Notes
- **Nothing in Atrium draws text inside a world today.** Each page will draw a note's words onto its card itself. The picture of the words isn't stored or sent.
- That uses texture memory too, and has to be counted: about 1.3 MB for a card drawn at 512 × 512.
- Words are written to the page only as text, never as HTML.

## 4. The build
**Part 1: pictures.** He tries it on DEV before part 2 starts.
- **P1** The browser check in §3.1, first, since the rest depends on it.
- **P2** Preparing a picture (§3.2); the card tells a picture from a model by the file itself, and shows the picture before Add.
- **P3** Model becomes Upload in Add, with a new drawing, and the card's words change from "model" to "file". It says which kinds it takes: in part 1, 3D files and pictures.
  One button for every kind can't ask the phone for its photos alone, so how easily his phone offers them is to be tried on DEV.
- **P4** `picture`: the server's rule, Paste, Duplicate, Undo, Your files.
- **P5** The large view: the tap, View and Opens large in the halo; closed by ✕, a tap outside, Escape or Back. The world goes on behind it, and you don't move.
- **P6** Dimming the planet while the figure's halo is open, and the other way round (his small fix).

**Part 2: notes.**
- **N1** `note`: the server's rule and both limits, Paste, Duplicate, Undo.
- **N2** The Note card: a box to type in, the letter size, how much room is left. Words typed aren't lost by a stray tap or a refused Add.
- **N3** The page icon (PN9): a second kind in `open-marks.js`. Drawing the words on the card, ending in "…" when they don't all fit; drawn again when the words or the card's size change.
- **N4** The large view for a note, scrolling, with text that can be selected. Edit note in the owner's halo.
- **N5** Upload takes a text file (`.txt`, `.md`) and makes a note of it, named after the file. The words go in the world, not the file store, so nothing is added to Your files.
  A `.md` shows as it was typed. One over 10,000 characters is refused, saying how long it is; nothing is cut off silently.

**Not in this round:** longer texts, PDF and Word files, links, bold and headings, captions, next and previous, visitors' notes, a picture by its web address, video, chat.

## 5. If it has to be rolled back
`a9a8943` would show pictures as flat models that don't open, and notes as blank cards; the words stay saved.
**And fewer pictures:** it counts both sizes of each, so about 25 phone photos fill a world, not 128. Past that they don't show at all until this version is back (Duet's S-5).
**Run for a note, the server's half:** `a9a8943` loaded a world with one and saved it again, words and card unchanged. The page's half is read, not run.

## 6. Tests
- **Pictures:** a turned photo comes out upright; one with a place in it is sent without it; wide colour; see-through PNG; one smaller than 1024; very long and thin; not a picture at all; HEIC refused in words.
- **Memory:** only the picture in use is counted; one past the limit says so.
- **The rules:** each key wrong in turn, a note one character too long, a world past its total, someone who isn't the owner. Client and server read the same file of cases.
- **The tap:** with and without something it does, in a group, spinning, scenery only, far away, owner away, mouse lock, in Edit, after a drag.
- **Undo, Copy to another world, Duplicate, Your files, a reload, a second visitor,** for both.
- **A text file:** empty, too long, not really text, accents and other scripts, Windows line ends.
- **A note with HTML in it** shows it as typed.
- **Only he can try:** his phone's photo chooser, a photo from its camera, Back, and the keyboard over the Note card.

## 7. Part 1 as built
- **The browser check (P1) passed in Chrome:** the unused 2048 picture is never decoded, so two sizes in one file it is. Not tried in Safari or Firefox.
- **Page:** `picture.js` (what a picture is), `picture-file.js` (making the file), `large-view.js`, `open-marks.js` (the icon), and small changes in `model-form.js`, `halo-model.js`,
  `object-halo.js`, `edit-undo.js`, `halo-view.js` (the dimmed icon). **Server:** the rule for `picture` in `send-policy.js`. **Renderer:** `preflightProblem` counts only images a texture names.
- **The icon** is in the world, near the top of the picture's right edge, half on it and half off (his word on DEV), 13 to 23 px on the screen (a third smaller than first built, his word on DEV). None on scenery, on a picture where a tap does something else, or on one that looks smaller than 64 px.
  A phone has no hover: there a tap on the icon opens the picture, as a tap on the picture does.
- **Found by him on DEV:** after a while every icon was gone, in other worlds too, until a reload. A phone had taken its graphics memory back, which clears a canvas for good, and the icon's
  texture was made from one. Reproduced by restarting Chrome's graphics process; the icon is now kept as numbers (`rowsUp`). **Part 2 draws a note's words on a canvas: the same must hold there.**
- **A new picture's middle is 0.4 m above the floor plus half its height.** Behind a clear picture the large view is mid grey, so dark and light ones both show.
- **A world shows 256 models at most,** pictures included (`MODEL_INSTANCE_LIMIT`), whatever memory is left.
- **Limits:** a file up to 100 MB and 100 million points. A see-through PNG keeps its colours as numbers: its colour profile isn't followed.
- **The card** says what it takes until something is chosen or typed; the note on other hosts comes with an address.
- **Checks:** `picture.test.js`, `large-view.test.js`, `open-marks.test.js`, `picture-extras.test.js` (server); `checks/pictures-notes/pn1.py` in three sizes; `mu1.py` and `mu2.py` again. All packages' tests pass.
- **Not checked:** a real phone (its photo chooser, its camera's photo, Back), Copy to another world in the browser, the rollback in §5, Claude Duet's fresh check.

## 8. Part 2 as built
- **Page:** `note.js` (what a note is, and its card), `note-words.js` (drawing the words), `note-card.js` (where they are typed), `note-file.js` (a text file), and changes in `large-view.js`,
  `open-marks.js`, `edit-undo.js` (a third row in `LEAVES`), `halo-model.js`, `object-halo.js`, `model-form.js`, `app.js`. **Server:** the rule and both limits in `send-policy.js`, the total for `add` in `session.js`.
- **The card** is 1.5 m × 1 m, 2 cm thick, its lower edge 0.7 m above the floor. Letters are 9 cm (Normal), 18 cm (Large), 36 cm (Huge) or 72 cm (Giant): seven lines, three, one and one on a new card.
  First built at 1 m with 5.5 cm letters, which were too small to read from where you see yourself standing.
  Huge and Giant came after he tried `27f3480` on DEV (2026-12-28): he wanted "a few larger sizes", and more formatting held off for now.
- **The letters are never made smaller to fit** (his word, the same day). What doesn't fit ends in "…"; a card too small for even one line shows "…" alone, in the middle, until it is made bigger.
- **The words** are on a sheet just in front of the card, inside the card's own object, so they move, hide and light up with it. Drawn at 480 points a metre, 1.8 MB for a new card, 8 MB at most, counted
  in the world's 512 MB. With little left it is drawn at half that; with none the card is blank and still opens. While a card is being resized the drawing stretches, and is drawn again when it stops.
- **They outlive a graphics restart** (`rowsUp`, as the icons). The front shows its own colours whatever the light, and takes the card's colour if a behaviour changes it.
- **Hebrew and Arabic** run from the right, each paragraph for itself. Text without spaces breaks where it must; a joined emoji isn't cut.
- **Typed words are kept** when the card closes any way but Cancel, or a change is refused, until the page is reloaded. With words unsaved, selecting something else doesn't close the card.
- **A typed note is called Note, Note 2…** One from a file has the file's name. Rename changes either.
- **What is sent:** a change of the words or the letters is the whole `extras.atrium.note`; Opens large is `extras.atrium.note.opens`. The words alone can't be written, so they are always checked together.
- **A text file** may be UTF-8, UTF-16 with its mark, or an older Windows file. It opens on the Note card with its words, to look over before Add. In the classic page there is no Note card, and Upload says so.
- **Checks:** `note.test.js`, `note-extras.test.js` (server, with a real session), more in `large-view.test.js`; `checks/pictures-notes/nt1.py` in three sizes; `pn1.py`, `mu1.py`, `mu2.py` and `os8.py` again. All packages' tests pass.
- **Not checked:** a real phone (the keyboard over the Note card, Back, copying words), Safari and Firefox, a world with very many notes, Claude Duet's fresh check.

## 9. Next
1. **He tried the fixes on DEV** (`36f2ca2`, 2026-12-28; `REVIEW-pictures-notes-duet.md` says what changed) and asked for one change: under an open note, "A note from" and the world's owner's
   username (`client.world.owner.name`, from the server's `hello`), not "A note in this world: Note". Built; a quick look on DEV is left. Without a name, as in a file opened by itself, it says "A note in this world".
2. **MAIN and PROD** with his approval (his commands are in `HANDOFF-object-sections.md`).
3. **Not heard about, from his phone:** the keyboard over the Note card, Back, holding a finger on a note's words to copy some.
4. **Not tried:** Safari and Firefox. A world with thousands of notes draws the words of the first few hundred, as far as its 512 MB go; the rest are bare cards that still open.
5. After this round he thinks text chat between two people in the same world is next. The directory round stays paused.
