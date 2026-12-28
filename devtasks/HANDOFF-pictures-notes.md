# Handoff: pictures and notes in a world

**Written:** 2026-12-27, about 22:00 PT. **Branch:** `claude/directory` (notes only, nothing to deploy). **Start the new branch from its tip.**
**Read with:** `HANDOFF-object-sections.md` §3 to §5 (how he works, his commands, setting up), `PREBRIEF-model-upload.md`, and `NOTES-2026-12-27-directions.md`.
DEV, MAIN and PROD run `a9a8943`, COMPLETE. Check with `release_status`.

## 1. The round, as he described it
- **Pictures:** choose a JPEG or the like on the card that takes models now, perhaps called a file upload. It stands in the world as a flat object.
- **Seen large:** a tap on it shows the whole picture, filling most of the screen, as in a Mastodon post. Some pictures are only scenery and needn't do that.
- **Text the same way:** an object in the world showing the first words or sentences, as many as its size allows. A tap shows all of it, easy to read.
- **From Claude, and he went along with it:** typing a note is the everyday way; a text file can come later or as well.

**First step: a pre-brief with the decisions in §3, and his go on it.** Then build pictures, then notes, each tried on DEV.

## 2. What the code says
**His question: must the owner be there for a tap to work? For behaviours, yes. For seeing something large, no.**
- Outside Edit and Inspect, a click on an object does one thing: it runs a behaviour that listens for it (`app.js`, the viewport's `click`). The server passes the click to
  the owner's open page and refuses if there is none (`NO_SCRIPT_HOST`, `session.js`). It also has to be within reach, about 10 m.
- Seeing a picture large changes nothing in the world. It can happen in the visitor's own page, with no message, for anyone, at any time. It is a new branch in
  that handler, before the behaviour's.

**Pictures can use the model store as it is.** Tried 2026-12-27 in Node, not in a browser: a 2048 × 1365 JPEG on a flat shape, through `makeGlb`, became a `.glb` 1 KB larger
than the photo. `glbLayoutOk`, the server's check, accepted it. So: no new storage, limit, address or migration, and Your files, Copy and Undo should work as for a model (to check).

**What needs care**
- **Phone photos carry the place they were taken,** and an upload can be downloaded by anyone who has its address. The bytes go in unchanged today.
  Redraw every picture in the browser before it is sent, which leaves that behind.
- **Phone photos can also come out sideways:** the turn is a note in the file that a texture doesn't read. The same redraw fixes it, if it applies the turn first.
- **Size:** the card's box makes textures 1024 a side. That is small for looking closely, and larger costs the world's 512 MB of texture memory. A picture needs its own number.
- **`extras.atrium.model` takes only `url`, `sha256` and `bounds`,** so "this is a picture" has to be written somewhere else, with a server rule.
- **A note has no home yet.** It needs its own field, a rule in `send-policy.js` for adding and changing it, a length limit, and Undo. Write it to the page only as text, never as HTML.
- **HEIC** (iPhone) opens in few browsers. Refuse it in words, as the card does for `.blend`.

## 3. To settle with him
| | Question | Suggested |
| --- | --- | --- |
| PN1 | Which tap wins when a picture also has a behaviour? | The behaviour. The large view is then in its halo, as View |
| PN2 | How is a picture made scenery only? | A switch in its halo, "Opens large", on at first |
| PN3 | How large is a stored picture? | 2048 on its long side. Measure the memory first |
| PN4 | One card for all files, or Picture beside Model in Add? | One card and one file button, as he said. Picture and Note also have items in Add, so they can be found |
| PN5 | Who can write notes? | Only the owner for now, like everything else. Visitors' notes go with changing a world together |
| PN6 | Does the large view need you to be near? | No. It changes nothing |

**Can go along:** dimming the planet or the figure while the other's halo is open.

## 4. To start the next session
> Continue Atrium from `devtasks/HANDOFF-pictures-notes.md` on the branch `claude/directory`. Write the pre-brief for pictures and notes, and ask me what you need to.
