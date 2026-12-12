# Fresh-agent code check 2: halos-1 (§3b and §3c)

**Reviewed:** `claude/halos-1` at `5fcfc6a63e3be584c9d0fa3ceac34f7d666028d8`. The code diff runs from `610e4c6d`; I also read the harness edits and `halos-1/h1.py`. The harness root's `wt` is at `04eced0d`, the parent of 5fcfc6a6. 5fcfc6a6 only changes two docs, so the code is the same. I made no changes under `/home/claude/atrium`.

**Verdict: APPROVED, with four should-fixes.** I found no must-fix. Connect-while-connected, Disconnect, the guest start, the one connect path, Rename, the Edit/Inspect verbs and the no-tabs halo all work as described. Nothing I ran raised a page error from this range.

The should-fixes:
- a cross-account window in the new visibility refresh;
- a guest's file drop is now refused, on the product's main use;
- the DEV smoke check now joins the commons on every deploy (a decision to make);
- the "update in place" path almost never runs in the case it was built for.

---

## MUST-FIX

None.

## SHOULD-FIX

### S1. When the page comes back into view, the saved list can be fetched as a different account and acted on before the page knows

- **Where:** `apps/client/src/app.js:4933-4937`. `visibilitychange` starts `authSync.handleVisible()` (that is, `me()`) and `refreshWorldsFromElsewhere()` (`GET /api/worlds`) at the same time.
- **The problem:** `refreshWorldList`'s generation check (signin-sync M2) only drops answers that arrive after `setAuthState` has run. If `/api/worlds` answers before `me()` does, the list belongs to the cookie's new user, while the page still shows the old user. The row is then drawn for the wrong account.
  - Every user has a `home` world. So `connectedWorldId` matches the new user's `home` id against the old user's `/worlds/<old>/home` address.
  - For that moment, the Public switch, Delete and Rename act on the other account's home world, with that account's cookie.
- **What breaks:** the page acts on a world of the wrong account. This is exactly what M2 guards against elsewhere. It is unlikely: it needs a tab that missed the broadcast (a frozen or discarded tab) and a `me()` slower than `/api/worlds`. Before this round the list was never fetched together with `me()`.
- **Proof:** `probes/p_lists.py p2`. Erin is signed in at her home. The cookie becomes Fred's without the tab hearing it, and `me()` is made 2 s slow:
  ```
  before:     top "erin", chosen 09f55c77… (erin's home), url …/worlds/erin/home
  0.6 s after the page comes back:
              top "erin", chosen 54c84a27… (fred's home), inOwnWorld true, url …/worlds/erin/home
  3.1 s after: top "fred", url …/worlds/fred/home   (the sync caught up)
  ```
- **Fix:** refresh only after the sync has answered, and only if nothing changed. A change already re-fetches through `renderAuthState`:
  `authSync.handleVisible().then((r) => { if (!r?.changed) refreshWorldsFromElsewhere() })`

### S2. On the default start, a guest's file drop (and Load) is refused, and the message names a button that isn't on screen

- **Where:** `app.js:1523-1524` (drop) and `app.js:1667` (Load). Both refuse while connected. Since §3c, a guest is connected from the moment the page loads (`autoConnectToCommons`, `app.js:1011`).
- **What breaks:** someone who opens the page and drops a `.gltf` gets "Disconnect to open a local file". This is the headline "glTF browser" use. With the halos, Disconnect is two taps away (gear, Go to, Disconnect). Only `?connect=manual` behaves as before, and a visitor won't know about it.
- **Proof:** `probes/p_drop.py` (dispatches a real `drop` with a `File`):
  ```
  (default):       connected = True  | overlay: 'Disconnect to open a local file' | Disconnect visible: False
  ?connect=manual: connected = False | overlay: ''  (the file loaded)
  ```
- **Fix (either one):**
  - Treat a drop (and Load) as "leave and open": `client.disconnect()`, then load. The `disconnected` handler's static reload must not race the drop; skip it while a drop is pending.
  - At least change the overlay to say where Disconnect is ("Disconnect in ⚙ › Go to to open a file").

### S3. The DEV smoke check now connects to the DEV commons on every deploy

- **Where:** the guest start (`app.js:4911-4914`) meets the smoke check's page (`devtasks/host-drafts/atrium-deploy-H3.patch:9`, `PUBLIC_CLIENT_PAGE=https://dev.ewwb.dev/`, no query).
- **What changes:** H3 says the smoke "doesn't click, connect, place a model or save". Now every deploy's smoke opens a WebSocket to the DEV commons and loads its content during the 3 s settle, in SwiftShader under `MemoryMax=1G`.
  - Any `pageerror` in that path now rolls the deploy back, including one caused by what is in the commons (a model, a sky, a behaviour) rather than by the code being deployed.
  - The smoke's avatar also appears in the commons for a few seconds on each deploy.
- **Proof:** I ran a copy of `atrium-client-smoke` against the harness page with no query. It passes here (`SMOKE OK`), but the harness commons is a five-node fixture. I did not exercise DEV's commons.
- **Fix:** decide deliberately before the DEV deploy.
  - Either add `?connect=manual` to `PUBLIC_CLIENT_PAGE` (a host change), to keep the smoke a startup check.
  - Or keep it, record that the smoke now covers the commons start, and accept the content dependence.

### S4. "Update in place" (`wbApplyFresh`) almost never runs in the case it exists for

- **Where:**
  - `app.js:500` compares `worldOptionLabel(w)`, which includes `formatTime(w.updated_at)`.
  - `world-store.js:118-119`: every PUT, a visibility change included, bumps `updated_at`.
  - `world-store.js:23`: the list is `ORDER BY updated_at DESC`.
- **The problem:** a world made public or private on another device has a new `updated_at`. Its label then differs ("just now" against "5m ago"), and it usually moves to the top of the list. Autosave of the world you're in has the same effect.
- **What breaks:** the row is rebuilt under the open sheet, which is what the in-place path was meant to avoid. The switch and the select are replaced, focus on them is lost, and a press in progress can be dropped. The value shown is still right.
  - `h1.py` passes because its other-device PUT runs within the same minute, and it checks the switch's value, not that the element stayed.
  - Also, when the in-place path does run, the options' relative times are never refreshed: a row drawn at "just now" keeps saying so.
- **Proof:** `probes/p_inplace.py`. Hank, in "deck", waits 65 s; "another device" makes deck public; then he opens Public and Delete:
  ```
  drawn: ['Loft (loft · just now)', 'Deck (deck · just now)', 'Home (home · just now)'], switch False
  after opening Public and Delete: switch element kept = False | select kept = False | switch checked = True
         ['Deck (deck · just now)', 'Loft (loft · 1m ago)', 'Home (home · 1m ago)']
  ```
- **Fix:** match by id set (order-free) and by `name` and `slug` only. Then update `visibility` and `updated_at` in place, and rewrite each option's `textContent` (and the order, if you want it). Add an element-identity assertion to h1's cross-device check, with the PUT more than a minute after the draw.

## NITS

1. **A failed guest start is silent, and the comment says otherwise.** `app.js:1008-1009` says "the planet's dot shows it". Nothing in app.js ever calls `setConnectionState('error')`, so after a failure the dot is grey ("off"). There is no overlay or notice either. `probes/p_homefail.py`: `guest commons connect fails on load: connected = False | badge off | page errors: []`. Either write a line to `#halo-notices` ("Couldn't reach the commons; try again from Go to"), or fix the comment.
2. **A Connect that fails while connected drops you out of the world you were in.** There is no Go back, unlike a teleport. `probes/p_classic.py`, from the commons to a world that doesn't exist: `url: null … overlay: Connect failed: … That world doesn't exist, or it isn't public. | disconnects 1`. This is no worse than the old Disconnect-then-Connect, but with the new "move" wording a typo now costs you your place. Consider the teleport failure panel's Go back.
3. **A guest's action before `me()` answers can be overridden.** `autoConnectToCommons` only checks `client.connected` (`app.js:1012`). A Connect still connecting, or a file just loaded, is replaced by the commons when `me()` lands. The window is short; a `userActed` flag set by Connect, Load and drop would close it.
4. **`slugFromName` can cut a surrogate pair.** `.slice(0, 48)` (`world-names.js:25`) counts UTF-16 units. `'x' + '𠮷'.repeat(30)` gives a slug ending in a lone `\ud842`, and `encodeURIComponent` on it throws "URI malformed" (checked in node). Slice by code points instead: `Array.from(s).slice(0, 48).join('')`.
5. **Non-Latin slugs show percent-encoded in the HUD and This world.** `client.wsUrl` is the encoded form from `buildWorldWsUrl` (`app.js:889`), so `ελληνικά-ώρα` reads `%CE%B5…`. Decode for display (`decodeURI` in a try).
6. **The HUD can now span the whole width on a phone.** `#hud-address { max-width: calc(100vw - 48px) }` (`index.html:436`) lets `#hud` grow to `12…378` at 390 px. With Edit on, the address runs under the Edit panel (`128…378`) and shows through its 0.85 background (`p_ui-edit-hud.png`). The HUD already overlapped the panel, but now by more. Cap it lower (about 60vw), or ellipsize the middle of the address.
7. **A long username pushes the Create row past the sheet.** The `…/<username>/` prefix is `nowrap`. With a 33-character username at 390 px, `#wb-slug` ends at x 386 while the sheet ends at 378 (`scrollWidth 367 > clientWidth 358`; `p_ui-create-longname.png`). Let the prefix ellipsize (`min-width: 0; overflow: hidden; text-overflow: ellipsis`).
8. **Rename's 401 doesn't go through `syncAuth()`.** M2's rule is "every 401 goes through syncAuth()". `renameWorld`'s PUT (`app.js:5645-5650`) only shows "Not authenticated". Call `authSync.syncAuth()` on a 401, as the switch does.
9. **Wording.** The server still answers "A world with that slug already exists", while the UI now says "address". There is also a stale comment in `signin-sync/c.py:213` ("Connect while connected is Disconnect").

## Outside the range (seen while checking, not caused by it)

- **A signed-in page whose home connect fails on load raises an unhandled rejection, which counts as a page error.** `app.js:4909` calls `autoConnectToHomeWorld(user)` and drops its promise, and the same is true of `createAuthSync`'s `autoConnect`. `probes/p_homefail.py`: `signed-in home connect fails on load: … page errors: ['WebSocket error connecting to wss://127.0.0.1:8443/worlds/kim/home']`. The smoke check is a guest, so it doesn't hit this. The new `autoConnectToCommons` already has `.catch(() => {})`, and the fix here is the same.

## Checked and found fine

- **Connect while connected and Disconnect:**
  - `handleConnect` goes through `trackConnect`. The old connection's pending edits resolve as `edit:unknown`, and the `connecting` handler ends the edit session and resets the world.
  - The same address (trailing slash aside) is a no-op.
  - `#disconnectBtn` is hidden unless connected. The halo closes on Connect with an address, and not on Disconnect.
  - `p_classic.py` on `?bars=classic`: the guest start, a same-address no-op (`disconnects 0`) and Disconnect all work. Load is disabled only while connected.
- **The one connect path:**
  - `autoConnectToCommons` uses the load-time answer (`adoptLoadAnswer` → `loadAnswerPending`), as the home autoconnect does. It runs only on a definite "signed out" (the `me()` rejection handler doesn't connect), and only on http(s) pages.
  - A superseded or auth-changed outcome is handled, and there is no unhandled rejection: `p_homefail.py` shows a failed commons start with no page error.
  - The call-site count of 8 matches.
- **`guestStartUrl`:** a page under a subpath gives `wss://host/`, `?connect=manual` gives null, and `file:` gives null.
- **Rename (`probes/p_rename.py`):**
  - The server refusing the document change puts the old name back in the HUD and the document, makes no PUT, and says "Couldn't rename the world: World Info value has an invalid type".
  - A failed PUT says "Renamed in the world, but not in My worlds: boom", and a retry sends only the PUT.
  - The Rename row is shown only when the world is in your own list.
  - Server side: World Info sends need `canEdit`, which is owner-only (`session.js:923`). `PUT /api/worlds/:id` is owner-scoped in `updateWorld`. The commons' row protection covers slug and visibility, not the name.
  - A non-owner can reach neither path.
- **XSS:** I renamed a world to `<img src=x onerror="window.__xss=1">Yard`. The HUD, This world and the option all show it as text, and `__xss` was never set (`p_ui.py`).
- **No tabs / back to arc:**
  - The icon from a sheet goes back to the arc and focuses its first item; from the arc it closes and focuses the icon.
  - The ✕ is a sticky head over the title.
  - `sheet.focus()` keeps the phone keyboard down. The sheet gets an `aria-label` from its item.
- **The Edit/Inspect verbs:**
  - They press the hidden page toggles, so the toggles' own rules apply. The programmatic click bubbles into the sheet, whose `stopPropagation` keeps it away from the pointer-lock listener.
  - `aria-pressed` and `.halo-pressed` follow the mode, and `keyOf` includes `pressed`, so the arc updates in place.
- **Create from a name:**
  - The slug follows the name until you type in the address box, and emptying the box hands it back.
  - `small-fixes/w1.py` fills the slug first, which sets "typed", so its slug is kept.
  - The server decodes `/worlds/<user>/<slug>` (`world-registry.js:132-135`), so non-ASCII slugs connect.
  - Other cases checked in node: `Home` gives `home-world`, `İstanbul` gives `istanbul`, `Ｆｕｌｌｗｉｄｔｈ` gives `fullwidth`, and `🌸🌸` gives `''` with a clear message.
- **Harness edits:**
  - Every `local.html` open has `?connect=manual`, except `h1.py`'s deliberate guest pages and the som-inspector page.
  - All ten disconnect clicks moved to `#disconnectBtn`, and no remaining `#connectBtn` click expects a disconnect.
  - `small-fixes/w1.py`'s route glob with `&connect=manual` still matches (`p_classic.py`: `w1 glob hits: 1`).
  - Guest pages start disconnected as before, so these checks test what they used to.
- **Runs:**
  - App suite: 1953 tests, 1952 pass, 0 fail, 1 skipped.
  - `h1.py` phone, landscape and desktop: ALL PASS.
  - `signin-sync/c.py`: all PASS (on a fresh DB).

Probes, screenshots and notes are in `/tmp/claude-0/s/818862483307/scratchpad/review2/` (`probes/`, `p_ui-*.png`, `hroot/shots/halos-1/`). They ran against `signin-sync/authserver.mjs` with `HARNESS_ROOT=/tmp/claude-0/s/818862483307/scratchpad/harness`. The server was stopped afterwards.
