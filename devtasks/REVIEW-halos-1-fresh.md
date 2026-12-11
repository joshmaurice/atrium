# Fresh-agent code check: halos-1

**Reviewed:** `claude/halos-1` at `03d6aa8e3838f3ff0b469c483ba4749521991b70` (code diff from `6656e29`). While I worked, someone else added `3896e8b` on the branch. It only adds `devtasks/OUTSIDE-CODE-REVIEW-PROMPT-halos-1.md` and changes no code, so this report covers the code as of 03d6aa8. I made no changes under `/home/claude/atrium`.

**Verdict: CHANGES REQUESTED.** There is one must-fix: with mouse lock on, every click on the halo UI grabs the pointer lock. There are also four should-fix layout and visibility problems that show up on a real phone.

---

## MUST-FIX

### M1. With mouse lock on ([M]), any click on the gear, planet, arc, sheet, scrim or chips takes the pointer lock (breaks R2 and R3)

- **Where:** `apps/client/src/app.js:4268-4270`: `viewportEl.addEventListener('click', () => { if (modes.usePointerLock) viewportEl.requestPointerLock() })`. This listener does not check the click's target. The halo elements now live inside `#viewport` (`halo-view.js:67`: `viewport.append(scrim, arc, sheet, cluster)`), so every click on them bubbles up to it. Before this change, the bars sat outside `#viewport`, so this never happened.
- **What breaks:** on desktop with mouse lock on (press M in Walk):
  - Clicking the gear opens the halo, then immediately locks the pointer. The cursor disappears and you can't click any arc item.
  - The same happens when you click an arc item or into the World address field.
  - The scrim's "closing tap" also takes the lock, which breaks R2 ("does nothing else … no look").
  - Done takes the lock as it leaves Edit: after `setEditMode(false)`, `usePointerLock` is true again, and the same click reaches the listener.
- **Proof:** `review/probes/p1_lock.py` (1280×800, M on, lock released before each step):
  ```
  (halos)  after gear click: lock = viewport | halo open = True
           after arc item Go to click: lock = viewport
           after click into the World address field: lock = viewport | active = wsUrl
           after scrim click: lock = viewport | halo open = False
  ?bars=classic  after click into World address: lock = None
  ```
  `review/probes/p7_done_lock.py`: `(halos) lock after leaving Edit by Done chip = viewport`, while classic's Edit toggle gives `None`.
- **Fix (either one):**
  - In `halo-view.js`, stop `click` propagation on `cluster`, `arc`, `sheet` and `scrim`.
  - Or, in app.js, only request the lock for clicks on the view: `if (modes.usePointerLock && (e.target === canvas || e.target === viewportEl)) …`.

  Add a browser check with M on, since `h1.py` never turns on mouse lock.

## SHOULD-FIX

### S1. Errors written to `#wb-error` are invisible once the halo has closed (a failed saved-world open shows nothing at all)

- **Where:**
  - `halo-view.js:109,228`: `#wb-error` only shows inside the My worlds or Public sheet.
  - `halo-view.js:316-318`: choosing in `#wb-select` closes the halo.
  - app.js writes `'Load failed: …'` into `wbError` after the halo has closed: `app.js:519` (the drop-down's connect) and `app.js:308` (`reconnectSignedIn`, which serves the sign-in reconnect, Home and leaving a deleted world).
  - For Home when not connected, `autoConnectToHomeWorld` only does `console.warn`.
- **Proof:** `review/probes/p3_errors.py`. The script deletes a saved world behind the page's back, then chooses it in My worlds:
  ```
  (halos)        #wb-error = "Load failed: That world doesn't exist, or it isn't public." | visible: False | halo open: False | state: off
  ?bars=classic  #wb-error = "Load failed: …"                                             | visible: True
  ```
  The screenshot `review/p3-halos.png` shows no message, and the planet's badge is grey, not red. Classic shows the line in the world-browser bar. The element was moved without being rebuilt (R6 is kept), but the rule "a failure reads as Load's does" no longer holds.
- **Fix (either one):**
  - While no sheet is open, mirror `#wb-error` text into `#halo-notices` (a `MutationObserver` or a small hook where app.js writes it).
  - Or show failed connects through `showOverlay(...)`, as Connect does.

### S2. On a phone held upright, the chips cover the bottom of the Edit panel

- **Where:** `index.html:757`, `html.halos #edit-panel, html.halos #inspect-panel { max-height: calc(100% - 230px); }`. The sketch picked 230 px before the Done chip existed (§11). Edit now shows four chips stacked up the right side (Clipboard, Redo, Undo, Done), which is about 250 px plus the gear.
- **Proof:** `review/probes/p2_phone.py` at 390×844, Edit on, a cube selected and copied:
  - The panel reaches down to `b: 611`; the clipboard chip spans `y 584–620`.
  - That is reported as `OVERLAPS edit panel`, and `elementFromPoint` at the chip's centre returns the chip.
  - `review/phone-edit-tall.png` shows "📋 Cube copy" over the panel's "Move to…" select.
  - With the Behaviour section open, the panel's maximum bottom is 624, which is worse.
  - The landscape run (844×390) was clear.
- **Fix:** on narrow screens, raise the offset to about 300 px. Better: compute it from the chips' actual height (a CSS variable set in `refresh()`).

### S3. The hint line (and the overlay line) run under the corner icons and chips

- **Where:** `index.html:467` (`#hud-hint`) and `:434` (`#overlay`). Both are `left: 12px` with no right limit. §3.2's premise that the bottom-right corner is empty in every mode doesn't hold for the hint line in Edit mode, or on a phone.
- **Proof:** `review/probes/p5_hint.py`, with Edit on:
  - phone 390×844: the hint box `x 12–390, y 781–834` overlaps the gear and the planet;
  - 900×700: the hint (868 px wide) overlaps the gear, planet, Done, Undo and Redo;
  - 1280×800: clear.

  You can see it in `review/phone-edit-tall.png`, where "Esc goes up · … to look" is cut by the icons. The brief says the hint stays exactly as it is, but now parts of it are hidden.
- **Fix:** `html.halos #hud-hint, html.halos #overlay { right: 140px; }`, or limit the width on narrow screens so the text wraps clear of the cluster.

### S4. In Chrome's "desktop site" mode on a phone, the icons and arc items are about 21 screen px (R4 asks for at least 44)

- **Where:** `index.html:695` (`.halo-icon`, 52 px) and `:713` (`.halo-item`, 54 px) are sized in CSS px. touch-nav already scales the stick by `visualViewport.scale` (N-8) for exactly this mode.
- **Proof:** `review/probes/p4_desktopsite.py`. At 390×760 with the viewport meta removed, as `small-fixes/w1.py` does: `scale 0.398, innerWidth 980`; gear and planet are `20.7 × 20.7` screen px; an arc item is `21.5` screen px. See `review/p4-desktopsite.png`. §9 asks for desktop-site screenshots, but `h1.py` has no desktop-site run.
- **Fix (either one):**
  - Scale the cluster, arc and sheet by `1/visualViewport.scale` (a CSS variable, as the stick does).
  - Or at least record this as a known limit and add a desktop-site case to `h1.py`.

## NIT

1. **R5, focus back to the icon.** Only Escape, ✕ and the icon toggle send focus back to the icon (`halo-view.js:138-147`). These paths call `close()` without `focusIcon`: a scrim tap, Home, Connect/Load/Edit/Inspect, choosing a saved world, and a refresh that drops the open item. Focus is then left on an element that has just been hidden.
2. **R2, a second tap on the same icon.** With a sheet open, tapping the same icon again goes back to the arc instead of closing (`halo-view.js:150`: `open === which && !openItem`). This may be intended, but it differs from R2's wording, so record it in §12 or make it close.
3. **The clipboard chip's tip.** In Edit, when Paste is blocked (for example, a structural request in flight), the tip still says "Turn on Edit in a world you can change to paste this." (`halo-view.js:327`). Show `epPaste.title` (the real reason) when Edit is on.
4. **ARIA roles.**
   - `#halo-arc` has `role="menu"` without arrow-key handling.
   - `#halo-sheet` has `role="dialog"` with no accessible name; a cheap fix is `aria-labelledby` pointing at the section title.
   - The tabs have `role="tab"` but no `tabpanel` or `aria-controls`.
   - Plain buttons in a group (no menu role) would be more honest.
5. **"Writes only what changed" isn't quite true.** `refresh()` calls `doneChip.setAttribute('aria-label', …)` and `clipChip.setAttribute('aria-label', …)` on every call (`halo-view.js:270,277`), and the app refreshes on every edit tick. Use `setIfChanged`, or compare the label first.
6. **Dead CSS and stray spacing.**
   - `#halo-notices:empty` (`index.html:678`) never matches, because `#auth-notice` is always a child. On narrow screens the empty box still adds an 8 px gap above the chips.
   - The Edit panel keeps an empty `#ep-history` row (`index.html:993`) once Undo and Redo have moved out.
7. **The gear's arc and First person (computed, not screenshotted).** At 390×844, signed in, the gear's first arc item (Account, radius 171.7, angle 1.07π) is centred near (182, 766). It overlaps the First person button (x 142–262, y 748–784) once a touch has shown that button. The overlap is visual only, since the item is on top, but it looks crowded.
8. **The sign-in notice is hidden while a halo is open.** This is accepted in §11 and §12. It still means the notice is hidden in the Account sheet, the place it matters most. Consider showing it inside the Account sheet while that sheet is open.
9. **A compiled `.pyc` is committed.** `devtasks/spike-touch-nav/__pycache__/probe12.cpython-313.pyc` has a binary change in the branch diff. Drop it, or ignore `__pycache__`.

## Checked and found fine

- **R12, `?bars=classic`:**
  - Every halo CSS rule is scoped to `html.halos` or to `#halo-*` and `.halo-*` elements that only exist with the halos.
  - In classic, `halos` is null, so `refreshHalos()` and `actionsEl` do nothing, and the DOM and handlers are unchanged.
  - The app never reloads or navigates the page, so the query string can't be lost.
  - `computeWsUrl` ignores `location.search`.
- **The harness:**
  - `h.py`'s default page and all 12 changed scripts now open `?bars=classic`. `grouping/c1` and `c2` use `?bars=classic&visitor`.
  - `grep` found no remaining page open without it, apart from the som-inspector page and `halos-1/h1.py`, which is meant to run without it.
  - The glob `'**/apps/client/local.html?bars=classic'` in `small-fixes/w1.py` does still match under Playwright 1.63 (`review/globtest/g.py`: one hit).
- **Timing:**
  - `var halos` and `var haloConnection` are hoisted, and `refreshHalos()` is `halos?.refresh()`, so calls before the view exists do nothing.
  - `haloState()` is only called once the view exists at the end of the module, by which point every `let` it reads has been set.
  - A world list drawn before the view existed is redrawn (`if (wbWorlds.length) renderWorldList(wbWorlds)`).
  - An open arc is redrawn, and an open sheet's tabs rebuilt, only when their item key changes, so a refresh on every edit tick doesn't rebuild under a press.
- **`setEditMode(false)`** reaches `refreshHalos()` through `updateEditControls`, then `updateInspectControls`, so the chips hide on Done.
- **R6:**
  - Every id is looked up before anything is moved, and everything stays in the document.
  - `style.display` writes on `#auth-logged-in`/`-out`, `#subbar-worlds`, `#world-browser`, `#edit-toggle-btn` and `#inspect-toggle-btn` still win over the sheet CSS, because inline styles take precedence.
  - Undo and Redo keep their ids, titles and enable rules; app.js only writes `disabled` and `title` on them.
- **K9:** the note sits in the same section as the switch and Delete.
- **small-fixes R13/R14:** the switch and Delete are the same elements with the same handlers, moved into `#wb-world-actions`.
- **Sign-out with the Public sheet open** closes it and empties the actions, and the planet then offers only This world (`review/probes/p6_signout.py`). Logout from the Account sheet leaves the sign-in form showing (`p3_errors.py`).
- **Home is off while you are home** right after load (`p6`: `home(off)`).
- **Escape** is taken only while a halo is open, and focus returns to the gear (`p6`).
- **On touch:**
  - The scrim (z 11) is above the stick and First person (z 5) and below the cluster and arc (z 12).
  - A press on the scrim is `'other'` for touch-nav and is never tracked.
  - The view's select, activate and Inspect click handlers all require `e.target === canvas`, so a scrim tap selects or activates nothing (pointer lock aside: M1).
- **The model (`halo-model.js`):** a probe (`review/probes/model_probe.mjs`) shows neighbouring items' minimum chord of at least 57.7 px for 2–12 items (items are 54 px). Empty clipboard names are ignored, and unknown connection states read as off.

## Test suite

`cd …/harness/wt && node --test apps/client/tests/*.test.js`: **1935 tests, 1934 pass, 0 fail, 1 skipped** (267 suites, about 17.6 s).

Probes and screenshots are in `/tmp/claude-0/s/818862483307/scratchpad/review/` (`probes/`, `*.png`). The browser probes ran against `signin-sync/authserver.mjs` with `HARNESS_ROOT=/tmp/claude-0/s/818862483307/scratchpad/harness`, and the server was stopped afterwards.
