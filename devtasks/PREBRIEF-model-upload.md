# Pre-brief: model upload (round "model-upload", MU)

**Draft 0.5, 2026-12-25. Claude Duet's fresh check (pinned to `f5f4d24`): one must-fix, six should-fix, ten nits. All are dealt with (§12), not
yet on DEV. The backup is written and tried in a scratch folder, not installed (§13). Next: DEV, the operator's try, the backup, then MAIN and PROD.**
Branch `claude/model-upload`, from `claude/object-sections` at `b92e33c` (code the same as
DEV, MAIN and PROD at `bfce00b`). Facts below were read in the code at that commit, except where marked.

## 1. What this round is
Today a model can only be added by its address. Many model sites offer a download and no direct address,
so those models can't be used. This round lets the owner choose a file from their device instead.
**Settled by the operator:** upload is on the same card as the address (planet's halo, Add, Model), not a separate halo.

Design §7 item 3 listed "model upload and storage quotas" as later work. This is it, without the server-side cache.

## 2. What exists
- **The card** (`model-form.js`, `#model-form`): address, Check, Pin, Add. Check loads the model through the real
  loader and holds the result, so Add needs no second download.
- **The stored value:** `extras.atrium.model = { url, sha256?, bounds? }`. A `url` may be `https://…` or a path on the
  world's own server (`/…`). **An uploaded file can use such a path, so the message format and the server's edit rules don't change.**
- **Limits:** 25 MiB per model and 150 MiB of downloads per world visit (`model-fetch.js`); 512 MiB of textures per world.
- **Server:** Node answers `/api/*`, behind Caddy. Sign-in is a cookie; the same-origin check is `isOriginAllowed`.
  `parseJSONBody` has no size limit, so an upload must not go through it.
- **Database:** SQLite, at migration 4.
- **Disk:** 42 GB free of 75 GB, 3.8 GB memory (host, 2026-12-25). DEV and PROD share the host.
- **Accounts are open to anyone,** so storage needs a limit for the whole server as well as one per account.

## 3. The design
### 3.1 On the card
Under the address: **Choose a file…**. After choosing:
1. The browser reads the file, checks it, and shows the same "Loaded: … vertices, … MB" line. **Nothing is sent yet.**
2. **Add** sends the file, with progress, then adds the object. Cancel stops the sending.
3. The object is named after the file.

Choosing a file clears the address, and typing an address clears the file. The privacy note about other hosts is for addresses only.

How step 1 works before the file is on the server: its address is made from its SHA-256, so the browser already knows it.
The loader is given that address and a `fetchFn` that answers from the chosen file. The held result has the key the new
object will ask for, so Add downloads nothing.

### 3.2 On the server
- `POST /api/models`: signed in, same origin, rate limited. The raw body is streamed to a temporary file, hashed as it
  arrives, and stopped at the size limit whatever `Content-Length` says. The server checks the GLB header (magic, version 2,
  stated length equal to the real one), then renames the file into place.
- `GET /api/models/<sha256>.glb`: exact pattern only. `model/gltf-binary`, `nosniff`, a `sandbox` CSP, open CORS (as the
  Library has, so a page on another host can visit), cached as immutable.
- `GET /api/models` and `DELETE /api/models/<sha256>`: the owner's own list, and removal from it (MU-D3).
- Files go in `models/` beside the database (`dirname(dbPath)`), one copy per distinct file. DEV and PROD stay separate.
- **Migration 5:** `model_files` (user, sha256, name, bytes, created_at). It only adds a table, so the previous release still runs.
- Free space and both limits are checked before and after receiving; unfinished temporary files are removed at start.

### 3.3 Always pinned
The address is the file's hash, so `sha256` is always stored and the Pin box isn't shown for a file.

### 3.4 Only on this server's own worlds
The sign-in cookie belongs to the page's host. In a world on another server, Choose a file… is disabled and says why.

## 4. Decisions: the operator accepted every recommendation (2026-12-25)
**MU-D1. Which files?** (a) `.glb` only. **(b) `.glb`, and a `.zip` holding a `.gltf` with its textures.** Many sites give the
zip. The browser unpacks it and makes one `.glb` with glTF-Transform, already loaded by the page, so the server only ever
stores `.glb`. Built as part 2, after `.glb` works on DEV. *Recommended: (b).* FBX, OBJ and Blender files are refused with
a message naming the formats that work.

**MU-D2. How much space?** *Recommended:* 25 MB per file (today's model limit), **250 MB per account**, **10 GB for the whole server**.

**MU-D3. When is a file deleted?** Not when its object is deleted: Undo, copies and other worlds may still need it.
*Recommended:* a **Your files** list on the card, to add one again without uploading it, or to delete it. Before deleting, it says which
of your worlds still use it. Never deleted automatically.

**MU-D4. Who can fetch a file?** *Recommended:* anyone who has its address, which can't be guessed. A private world's visitors' list
isn't checked, because the loader never sends a sign-in. The card says so in a line.

**MU-D5. Shrink large textures on the way in?** A typical remote model with four 2K textures uses about 85 MB of the world's 512 MB; at 1K, about 21 MB.
Shrinking at upload saves download as well as memory, and is done once. *Recommended:* part 3, as a box on the card, on by default
when a texture is over 1K. It could wait for its own round.

## 5. Parts, each tried on DEV
1. `.glb`: the server's storage and limits, Choose a file…, progress, errors.
2. Your files; then `.zip` (MU-D1, MU-D3).
3. Smaller textures (MU-D5), if wanted.

## 6. Risks and what must be checked
- **Backups:** the deploy script backs up the database. **Uploaded files would not be in that backup.** The operator needs to decide on a host step before PROD.
- **Write access:** the DB's folder is writable by the service on DEV (D6 notes). **PROD not verified.**
- **Caddy:** no body limit was found by the copy-objects round. To confirm with a 25 MB upload on DEV.
- **Zip:** unpacked size, number of entries and paths are limited before anything is unpacked (a small zip can expand hugely).
- **What people upload:** the site would now host other people's files. A line on the card asks them to upload only what they may share. The operator
  can delete a file on the host; a tool for that isn't in this round.
- **Two uploads at once** by one account must not both pass the limit: it is checked again in the transaction that records the file.
- **Phones:** choosing a `.glb` on iOS and Android can't be tried from a session.

## 7. Tests
Server: signed out, other origin, over the limit with a false or missing `Content-Length`, cut off midway, not a GLB, a wrong stated length,
the same file from two accounts, each limit, two at once, path tricks on GET, response headers, the previous release opening a migrated database.
Client: file and address replacing each other, Cancel while checking and while sending, a failed upload leaving the card usable, no object without a stored file, name from the file.
Browser: choose, Check, Add, reload, and a second visitor sees it.

## 8. Not in this round
Uploading skies, avatars or images; FBX and OBJ; Draco, meshopt and KTX2 (still refused); sharing files between accounts; the commons button.

## 9. Part 1 as built
- **Server:** `model-files.js` (storage, limits), `/api/models` in `http-routes.js`, migration 5. Also a limit of two uploads at once and 30 a
  minute for one account, and 2 GB always left free on the disk. If the folder can't be made, uploads are off and the server runs on.
- **Page:** `model-upload.js` (reading, refusing, sending) and `model-form.js` (`chooseFile`, `sendThenAdd`).
- **Before sending,** the page asks for the account's list: a file already there isn't sent again, and a full account is told before 25 MB goes up.
  The server alone can't know a file until it has arrived, so without that a repeat could be refused when space is nearly gone.
- **No `accept` on the file picker:** phones can grey out a `.glb` whose type they don't know. A wrong choice is refused in words instead.
- **If Add is cancelled after the file has arrived** the file stays in the account's space. Until part 2 there is no way to delete one.
- **Rollback:** `bfce00b`'s `db.js` opens a database at migration 5 (tried). Under the old release uploaded models fail to load, and come back with the new one.
- **Checks:** `model-files.test.js`, `model-upload.test.js`, and `checks/model-upload/mu1.py` on the real server in three sizes. Its screenshots showed
  the browser's own file control beside ours (the page's input styles beat `hidden`), and an error said twice; both fixed.
- **Not checked:** a real phone's file picker; a 25 MB file through DEV's Caddy; write access on PROD; Claude Duet's fresh check.

### 9.1 The operator's try on DEV (`8327930`, 2026-12-25)
- A Khronos `.glb` went up and shows.
- A CGTrader dog was refused as 42.7 MB. That is the size of its page's `.blend`, so he probably chose that one: it should have been refused by its
  kind. Fixed: the kind is checked before the size. (Not yet on DEV.)
- **For part 3:** that dog's glTF download is 33.6 MB, with about 423,000 vertices and only about 9 MB of textures. Smaller textures alone may not bring such a model
  under 25 MB; packing its shapes more tightly would be needed too.

## 10. Part 2 as built (the old parts 2 and 3 together)
- **Zips** (`zip-read.js`): the first `.glb`, else the `.gltf` nearest the top with its files, made into one `.glb`. A missing file is named; a zip with no
  glTF says what it does hold. Up to 100 MB to open and 200 MB unpacked, enforced while unpacking.
- **Smaller** (`model-shrink.js`), in this order and no further than needed: textures over 1024 become 1024 (the card's box, on by default); if still
  over 25 MB, normals, texture positions, colours and weights in fewer bits (`KHR_mesh_quantization`); if still over, solid PNGs become JPEG.
  **Points keep full precision,** so nothing moves and no seam opens. A `.glb` that needs none of this keeps its own bytes.
- **Measured:** a stand-in for the dog (476,100 points, two 2048 textures) went from 31.6 to 21.4 MB, in 2 to 5 s in the harness. The real dog hasn't been tried.
- **Your files** (`stored-files.js`): Use, and Delete…, which asks and says where the file is used: his worlds by name, other people's only counted.
  `GET /api/models/<sha256>/uses` and `DELETE /api/models/<sha256>`. "Used" is as the worlds were last saved, plus the world on screen.
- **Known:** glTF-Transform drops extensions it doesn't know when it rewrites a model. Draco, meshopt and KTX2 are still refused, in a zip too.
  Undo of a removed object whose file has since been deleted brings back an object that can't show.
- **Checks:** `mu1.py` and `mu2.py` in three sizes; `model-upload.test.js`, `stored-files.test.js`, `model-files.test.js`.

### 10.1 Delete takes the objects too (the operator, 2026-12-25)
He couldn't think of a reason to delete a file and keep its objects, which would only show a placeholder. **This changes MU-D3.** Delete now removes every object
made from the file from all his worlds, then the file. His words for the question: "It will be deleted from there."
- **Open worlds** change live for everyone in them (`removeWhere`, `session.js`). **Closed ones** are opened for it through the join's own in-flight guard
  (`removeModel`, `world-registry.js`), saved and closed. The file goes only once every saved world no longer names it; else it is kept, and the world is named.
- **Other people's worlds aren't touched:** a file copied there stops showing, and the question says so.
- **It can't be undone,** and the question says that too. An object that uses the file by a full `https://` address is left alone.
- **Checks:** `model-files-worlds.test.js` (open, closed, being opened at that moment, one that can't be opened), and `mu2.py`.

### 10.2 The operator's bedroom (CGTrader, over 25 MB, 2026-12-25)
A lamp's legs were slanted and apart from its shade, and a rug flickered with the room's own floor. In another viewer a part of the window was also far out of
place, so the file itself is the likely cause. It hasn't been looked at here. **Shrinking was checked:** 40 nested, turned, mirrored and stretched parts stay
exactly where they were (now a test in `model-upload.test.js`).

## 11. For later, not this round (the operator, 2026-12-25)
Two small things he noticed on DEV. Good candidates for a small-fixes round.
- **After Edit is turned on in the planet's halo, show that halo again** with what editing adds (Add, Sky). Today it closes: halos-1 R2 says a control that
  goes into a mode closes the halo. This would be an exception to R2. To settle: turning Edit on only, not off; and only from the halo, not from other ways in.
- **Copy a world's address.** The `wss://` address in the top left (`#hud-address`) and on the This world card can't be selected. He suggests a small copy
  icon in both places. It should say "Copied", and be big enough to tap on a phone.

## 12. Claude Duet's fresh check, and what was done
Every finding was checked against the code, and all were right. "Test" means a new one that covers it.
| ID | What | Done |
| --- | --- | --- |
| M-1 | No `Content-Length`: nothing reserved, so many uploads could fill the disk | Refused with 411 before anything is written; a body may not run past what it stated. Test |
| S-1 | `uses` read every world's document, unlimited | It reads only the asker's own worlds, 30 times a minute at most. **Other people's worlds are no longer counted** |
| S-2 | Slow uploads hold the space | Ended after 20 s of silence, or if slower than 32 KB/s after the first 20 s. Test |
| S-3 | A 2D canvas loses colour where alpha is low | Pictures with any alpha go through WebGL, an averaging of our own and a PNG writer of our own. In the browser, PNG and WebP, off by 2 of 255 at most. Test |
| S-4 | A listed file that is missing was never sent again | The list says if it is there; it is sent again, and Your files says so. Test |
| S-5 | Delete could reach worlds the question didn't name | DELETE carries the worlds named; if there are more now, it deletes nothing and asks again. Uploads of that file wait meanwhile. Test |
| S-6 | Any bytes behind a 20-byte header were kept | The whole layout is checked, and the JSON must be glTF 2. Data can still hide inside a buffer |
| N-1 | Keep could be pressed during Deleting… | Nothing to press then. Test |
| N-2 | A file without a row was served | Not served; cleared at a start once 30 days old. Test |
| N-3, N-9 | "It will stop showing there" isn't always so; the count reached private worlds | "Copies in other people's worlds may stop showing." No count |
| N-4 | Unknown extensions dropped silently; normal maps as JPEG | A model that fits is left alone and the card says why; else the card names what was left out. Normal maps are never JPEG. Test |
| N-5 | Old zip names, a comment, a stored entry's size | All three. Test |
| N-6 | A world could stay open; a read-only commons | `finally`; a read-only world isn't touched |
| N-7 | Objects using the site's whole address | They count, and go too. Test |
| N-8 | Reading went on after Cancel | It stops at the next step. Test. Memory on a phone is still unmeasured |
| N-10 | Something could be added into a model | Refused, as moving is. Test |

A world closing at the moment of a delete now has a test as well. A server restart midway still doesn't: the file stays listed, and Delete can be pressed again.

## 13. The backup (`devtasks/host-drafts/models-backup/`)
- **As it is:** the deploy copies the **database**, at each deploy, to `/var/backups` on the **same disk**. Nothing found in the notes copies anything off the host.
- **So an uploaded model was at risk from** a deletion, a mistake or a bug. Putting an older database back doesn't touch the files.
- **The script:** every hour, for PROD and DEV, a second name (hard link) for each model in `/var/backups/<site>-models`. No extra space while the site has it; kept 30 days after
  it is deleted there. That is also how long a user's deleted file stays on the host.
- **It doesn't protect against losing the disk or the server,** and nor do the database's copies. That needs a copy somewhere else: the operator's choice, with a cost, and
  not only about models.
- **To put one back:** copy it into the site's `models/` folder, owned as the others are. If its row is gone too, its owner uploads it again.
