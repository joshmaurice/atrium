# Handoff: `halos-1`, the main halo and the world halo

**Read with:** `devtasks/PREBRIEF-halos.md` Rev 1.0 (the design, the
decisions, §11 the sketch, §12 as built).

## 1. Where things stand (2026-12-11, evening PT)
- **Branch:** `claude/halos-1`, from `main` at `6656e296`. Built, checked in
  the harness, a fresh-agent check (§2a) and an outside review (§2b), both
  fixed.
- **DEV** ran `cce5aea7` (the phone checklist passed, §3a), then `ce73bd86`
  (§3b, "it's all working"). Since then, §3c: the rest of his notes and the
  guest start, to deploy and try before the release.
- **History:** DEV first ran the sketch (`da9db68`); nothing about the sketch
  goes to MAIN or PROD.
- **PROD and MAIN** are unchanged: PROD `e129086f` (small-fixes), MAIN
  `6656e296`.

## 2. What was checked
- **Unit:** the app suite, 1,934 pass, 0 fail (one skipped, as before),
  including `halo-model.test.js` (21 tests: each halo's items per state, the
  chips, the planet, the arc never overlapping for 2–9 items).
- **Browser, the new checks** (`checks/halos-1/h1.py` on the real-accounts
  server), **40/40 at each of** 390 × 844 portrait and 844 × 390 landscape
  with touch, and 1280 × 800: the layout; a guest's halos; Escape and a tap
  on the view closing (R2); Go to and Connect; the planet's dot; Inspect
  and Done; signing in from Account and following the same world (SF-1);
  alice's halos; Public and Delete in the world halo with K9's note, and not
  in My worlds; the switch to private and back, its tab following; Edit from
  the world halo; Undo, Redo and Done; a cube added, undone, redone; Copy,
  the clipboard chip, a tap pasting; Done; the chip after Edit off; Home and
  Home off while home; creating and opening a world from My worlds; Delete
  of the world you're in, back home; the notice beside the icons; no page
  errors; `?bars=classic` unchanged.
- **Regressions, classic layout:** `signin-sync/c.py` (all), `small-fixes/w1`
  and `m1` (all), `touch-nav/tn.py` 59/59, `grouping/c1` 140/140, `c2`
  49/49, `smoke` 7/7, `edit-polish-3/a`, `b` and `library-sky/c1` (no page
  errors; observations as before). The full 28-script set was not run.
- **Found and fixed along the way:** the visibility note missing from the
  world halo (§12, R6); the world halo's tab not following the switch; a text
  field taking focus on opening a sheet (the phone's keyboard, R5); the arc
  redrawn under a press on every edit tick.

## 2a. The fresh-agent code check (at `03d6aa8e`)
A fresh Claude agent, given only the contract and the diff, ran the app
suite (1,934 pass) and its own browser probes. Its report is
`REVIEW-halos-1-fresh.md`. Verdict: **CHANGES REQUESTED**, one must-fix,
four should-fix, nine nits. Every finding was reproduced with its own probes
before the fix, and each probe was rerun after:
- **M1, mouse lock:** with [M] on, any click on the halos asked for the
  pointer lock (the view's click listener has no target check, and the halos
  live inside `#viewport`). Opening a halo locked the cursor at once. **Fixed:**
  the halos' layers stop their clicks; a click on the view still locks. Probe:
  every halo click `lock = None`; `h1.py` desktop now checks it (§10).
- **S1, the error line:** `#wb-error` lived only in its sheets, so a failed
  open (or Home) after the halo closed showed nothing. **Fixed:** it sits
  beside the icons when its sheets aren't open; Home now takes
  `reconnectSignedIn` connected or not (it writes the error; the old
  not-connected path only logged it).
- **S2, S3, room for the corner:** on an upright phone the chips covered the
  Edit panel's bottom (the sketch's 230 px predated Done), and the hint line
  ran under the icons. **Fixed:** the view publishes the corner's measured
  size (`--halo-reserve-w`, `--halo-reserve-h`); the panels and the hint
  lines keep clear of it.
- **S4, desktop-site mode:** the icons and items were about 21 screen px.
  **Fixed** as touch-nav does for the stick: the corner, the items and the
  sheet are scaled by 1 / `visualViewport.scale`; 52 and 54 screen px now.
  `h1.py` phone checks it (§11), with the sheet fitting on screen.
- **Nits taken:** focus goes back to the icon whenever what held it hides
  (N1); the icon again closes the halo even with a sheet open (N2); the
  clipboard tip gives Paste's own reason in Edit (N3); plainer roles: the arc
  a group, the sheet a labelled region, the tabs buttons with
  `aria-current` (N4); `aria-label`s written only on change (N5); the
  notices' container hides when nothing in it has text (N6); the sign-in
  notice shows inside the Account sheet while that is open (N8); the stray
  `.pyc` removed and `__pycache__/` ignored (N9).
- **Not taken:** N6's "empty `#ep-history`" (Paste is still in that row);
  N7 (the gear's first item near First person: visual only, under the
  scrim; left for H2's look at the corner).

After the fixes: the app suite 1,934 pass, 0 fail; `h1.py` all pass at
phone (with desktop-site), landscape and desktop (with mouse lock).

## 2b. The outside review (ChatGPT, GPT-6.2, source-only, at `03d6aa8e`)
The operator sent the first prompt (pinned to `03d6aa8e`, before §2a's
fixes). Its clone failed on DNS; it read the files at the pinned commit. Its
report is `REVIEW-halos-1-code-chatgpt.md`. Verdict: **CHANGES REQUESTED**,
three must-fix, seven should-fix, three nits. Each was checked against the
code as fixed in §2a, and each fix below has a browser check in `h1.py` §12:
- **Already fixed by §2a:** M1 (the pointer lock, = the fresh check's M1);
  M2 (the error line after the halo closes, = its S1); S1 (focus, and the
  icon again closing, = its N1, N2); S7 (the clipboard tip, = its N3); N1
  (`aria-label` writes, = its N5); part of S6 (the sheet's name, the roles).
- **M3, the sign-in notice hidden while a halo is open.** §2a already shows
  it inside the Account sheet (a failed Logout there: checked, with the
  logout answered 500). **Fixed** for the rest: a notice that arrives while
  any other sheet or the arc is open closes the halo.
- **S2, a rebuild under a press:** titles change with the world's name and
  the connection. **Fixed:** the same items in the same order are updated in
  place (the arc and the sheet's tabs); a click looks its item up again.
  Only a change in which items there are redraws.
- **S3, Home's own guard:** **fixed**, `goHome()` checks `homeReason()`.
- **S4, a key held when a halo opens** was never let go (the keyup is heard
  only on the canvas). **Fixed** in the halos only: a key released anywhere
  is let go. Reproduced first: `nav._keys` kept `KeyW`.
- **S5:** the empty-list return now refreshes the halos. The in-flight
  visibility guard lost to a list rebuild is **older than this round** (the
  classic row has it too); left for a later round.
- **S6:** **fixed**, the planet's accessible name follows its title.
- **N2:** the sheet's tabs are 44 × 40, Close 40 × 40. **N3:** the arc's
  radius uses the chord, `(size + gap) / (2 sin(step / 2))`.

At `610e4c6d`: the app suite 1,942 pass, 0 fail; `h1.py` all pass at phone,
landscape and desktop.

## 3. Next
1. **The operator's look at DEV.** Deploy the tip and try it on the phone,
   in desktop-site mode, and on the laptop. The command (Claude fills in the
   tip and checks it first):
   `atrium-deploy-gate "dev <the 40-character tip SHA>"`
2. **The outside review** (`OUTSIDE-CODE-REVIEW-PROMPT-halos-1.md`, through
   ChatGPT; the operator's Pro plan has no Fable credits), pinned to
   `cb3e00b0`, the code with the fresh check's fixes, with §2a as context.
3. **Then H2, the object halo:** right-click and long press open an object's
   halo; HL-L9 (double-tap) to decide; the Edit and Inspect panels' verbs move
   into it. The operator's notes for it (recursion, haloable not world objects,
   shared trails, actions apart from sections, and the small fixes to fold in)
   are in `PREBRIEF-halos.md` §6a.
4. **The plan agreed at 21:2x PT:** the operator tries the second fresh
   check's fixes on DEV (`967da46f`); if they hold, DEV acceptance, the release
   to MAIN, then PROD; then H2 with the small fixes folded in.

## 3a. For later (the operator at DEV, 2026-12-11, on `cce5aea7`)
The operator tried the round on his phone and found it good: every item of
the phone checklist passed, desktop-site mode included. He noted one thing,
**to address later**:
- **A world made public or private on one device doesn't show on another
  signed in as the same user** (the switch and the tab's lock stay as they
  were), even after going to another world and back; signing out and in
  shows it. Other edits to a world appear at once on both. **Cause** (from
  the code): the saved-worlds list (`wbWorlds`) is fetched only at sign-in
  and after this tab's own create, delete or open-failure
  (`refreshWorldList`); the switch updates that list in place. Nothing tells
  another tab or device that a world's visibility changed, and opening a
  world doesn't fetch it. **Older than this round:** `main` (`6656e296`) has
  the same logic. The server's rule is right either way (who may enter);
  only the other device's switch is stale. **A likely fix, client-only:**
  fetch the list when My worlds or the Public sheet opens, and when the page
  becomes visible again (switching back to the phone or the laptop). A push
  from the server would be the full answer, but needs a protocol change.

More observations from the operator, 2026-12-11, 17:52 PT ("things that
might or might not be worth addressing … might be superseded"):
- **Show the current world's address (wss://…) in the HUD** at the top left.
  Today the HUD shows the world's name, you and the peers. The address is only
  in This world (the planet) and Go to, so nothing always on screen shows it.
- **Connect while connected.** The one button is Connect, then Disconnect
  while connected (`setConnectionState`), so going to a new address means
  Disconnect, then typing, then Connect. **Older than this round.** The
  operator's suggestion: Connect to a new address straight from a connected
  world (no Disconnect first), with Disconnect as its own control or gone.
  The teleport path already switches worlds without a Disconnect, so the
  pieces exist. **One part is this round's:** the halo closes on any press
  of that button (R2's "a control that takes you somewhere closes the
  halo"), Disconnect included, so the Go to sheet is gone just when you'd
  type the next address. It should close only when the press starts a
  connect.

- **Home is missing from the sheet's tabs** (the operator, 17:57 PT: "a
  little bit of an asymmetry or inconsistency … okay for now"). By design in
  this round: Home is a verb that runs at once (`kind: 'run'`), so it has no
  sheet, and the tabs list only items with sheets. Options for later: show
  Home in the tab strip too, as a button that runs it; or mark verbs apart
  from sheets in the arc (a different ring or outline), so the difference
  reads as intended. This will come up again with object halos, which are
  mostly verbs.

- **"World: Space" in the HUD** (the operator, 18:01 PT: why "Space", why
  "home"; show the world's name, or its address). The HUD shows the name
  saved inside the world's own document (`extras.atrium.name`), not the
  saved-worlds list's name. A home world's template says "Home"; worlds
  created since step 0b get the name typed at Create; **"Space" is the old
  test template's name** (`tests/fixtures/generate-space.js`), which the
  commons and worlds created before step 0b (copied from the live world)
  still carry. Options for later: show the list's name for your own worlds,
  let an owner rename a world (the document's name with it), and, with the
  address idea above, show the address under the name.
- **Create asks for a slug and a name** (the operator: one should be
  enough). The server already makes the name optional (it falls back to the
  slug). For later: ask only for the name, and derive the slug from it
  (lowercase, spaces to dashes, other characters dropped), shown as the
  address-to-be and editable if wanted.

- **Done (§3b): the sheet's tabs** (the operator, 18:07 PT: possibly "overly
  complicated"; the halo itself is how you reach the other items). They
  were added so switching sections takes one tap, not two (the icon, then
  the item). A simpler shape that keeps the one tap: **no tabs; the arc
  stays visible (dimmed) while a sheet is open,** the current item marked.
  Another item switches the sheet; the current item, the icon, Escape or the
  view closes. The halo is then its own navigation. To check on a phone: the
  arc and the sheet together, without crowding.
- **Done (§3b): Edit and Inspect take two taps** (the planet, Edit, then the Edit button
  in its sheet). For later or now: make the arc's Edit (or Inspect) item a
  verb, like Home: one tap turns it on, and Done turns it off. Its sheet
  would go.

## 3b. Done before the release (the operator agreed, 2026-12-11, ~18:15 PT)
The three items above that belong to this round's own design:
- **Disconnect keeps Go to open.** Connect closes the halo only when the press
  starts a connect (the connection was off or failed when it began).
- **No tabs.** A sheet has its title and a ✕. A tap on the gear or the planet
  while one of its sheets is open goes back to its arc; a second tap closes.
  The dimmed-arc-beside-the-sheet idea was not built: on a phone the two crowd
  each other.
- **Edit and Inspect in one tap.** The arc's Edit (Inspect, for a visitor) is
  a verb; it shows pressed while on, and a tap on it or Done turns it off. Its
  sheet is gone; the panels' toggles stay, hidden, and are what it presses.

Checked at `c65b6f6`: the app suite 1,942 pass, 0 fail; `h1.py` all pass at
phone, landscape and desktop (updated for the three).

(Then superseded for Connect by §3c: Connect no longer doubles as
Disconnect.)

## 3c. More before the release (the operator, 2026-12-11, ~19:10 PT)
On `ce73bd86` at DEV ("it's all working"), the operator asked to fold the rest
of §3a into this round, and added one: connect when the page loads.
- **A guest starts in the commons.** Signed in, the page already went home on
  load; signed out, it now connects to `wss://<this host>/` (the server's
  default world, the commons) through the one connect path
  (`autoConnectToCommons`, `guestStartUrl` in `wsUrl.js`). Only on a definite
  "signed out" (not when the sign-in check fails), only on an http(s) page.
  **`?connect=manual`** keeps the old start (nothing connects until Connect):
  every harness page uses it, beside `?bars=classic`.
- **Connect while connected.** Connect always reads Connect and goes to the
  address in the box; the client's connect replaces the current connection
  (the teleport's path), so there is no Disconnect first. The address you're
  already in does nothing. **Disconnect is its own button** (`#disconnectBtn`),
  shown while connected; it leaves Go to open. In the halo, Connect closes it
  whenever the box has an address. The harness checks that disconnected with
  `#connectBtn` now press `#disconnectBtn` (10 lines).
- **The address in the HUD**, under the world's name, while connected
  (`#hud-address`, from `client.wsUrl`).
- **Public or Private changed elsewhere.** The saved worlds are fetched again
  when My worlds or Public and Delete opens, and when the page becomes visible
  again (`refreshWorldsFromElsewhere`). The same worlds update the switch in
  place (`wbApplyFresh`), so nothing is rebuilt under a finger; while the
  switch's own request is in flight its answer decides. The server's rule was
  always right; only the other device's switch was stale.
- **Create from a name.** The name comes first; the address part fills from it
  as you type (`slugFromName` in `world-names.js`: lower case, a Latin
  letter's accents dropped, letters and digits of any language kept, one dash
  between words, 48 at most, Home → `home-world`), shown after `…/<you>/`.
  Typing in the address box yourself stops the filling; emptying it hands it
  back to the name.

Checks: the app suite 1,952 pass, 0 fail (new: `world-names.test.js`,
`guestStartUrl` in `wsUrl.test.js`; the one-connect-path count is 8). `h1.py`
gains §0 (the guest start, the HUD address), 6b (Connect from a connected
world with no disconnect, the same address doing nothing, Disconnect keeping
Go to open), Create from a name, and the cross-device refresh (on opening
Public and Delete, and on the page coming back into view).

Regressions on the classic page (with `?connect=manual`): signin-sync `c.py`
22/22 and `c4b.py` (after `c.py`, as it needs alice); small-fixes `w1` and
`m1` (no fails); touch-nav `tn.py` 59/59; grouping `c1` 140/140, `c2` 49/49,
`smoke` 7/7; edit-polish-3 `a` and library-sky `c1` (no page errors).
scripting-4c `c2.py` fails check 11's visitor click and its browser then
crashes for memory in this sandbox; **main (`6656e296`) does the same here**,
so it is the sandbox, not this round.

- **Renaming** (the operator, 20:07 PT: "go ahead with the renaming in this
  round"). This world (the planet) has a Rename row for the owner of the saved
  world you're in. It changes the name inside the world's document
  (`extras.atrium.name`, a World Info leaf the server already allows: the HUD,
  and every visitor's HUD at once) and then the saved list's name (`PUT
  /api/worlds/:id { name }`, after the document's answer, since that request
  also saves the live world). A refusal puts the old name back locally. The
  address (slug) never changes. `renameWorld` and `sendWorldName` in app.js.
  The commons: its owner opens it from My worlds (its `/worlds/<owner>/<slug>`
  address, so it counts as one of theirs) and renames it there; "Space" is the
  old test template's name it still carries. No rename in `?bars=classic`.
  `h1.py`: no Rename for a guest; Rename offered with the current name; Rose
  Garden in the HUD, My worlds and the saved list with the address unchanged;
  back to Garden; a visitor's HUD following the owner's rename at once.

**Still for later:** marking one-tap items apart from those that open a
section. **The reviews** (§2a, §2b) were of the code
before §3b and §3c.

## 3d. The second fresh check (at `5fcfc6a6`, §3b–§3c and Rename)
`devtasks/REVIEW-halos-1-fresh-2.md`: **APPROVED, four should-fixes, no
must-fix.** Fixed at `967b9898` and re-probed with the reviewer's probes:
- **S1** (the list fetched as another account when the page comes back):
  `refreshWorldsFromElsewhere` fetches only after `syncAuth()` answers with no
  change. `p_lists.py`: at 0.6 s the page keeps erin's own home; fred's list
  arrives with the switch to fred.
- **S4** (the in-place update almost never ran): matched by id; labels and
  order updated on the same options. `p_inplace.py` (65 s later): the switch
  and the select kept, the labels moved on.
- **S2** (a guest's drop refused on the default start): the drop's message, with
  the halos, says where Disconnect is (⚙ → Go to → Disconnect). Making a drop
  leave the world and open the file is left for later: the disconnect's own
  static reload would race the dropped file.
- **S3** (the DEV smoke now joins the DEV commons): **the operator decided
  (21:00 PT) to leave the smoke as it is.** If it ever rolls a deploy back for
  something in the commons, add `?connect=manual` to `PUBLIC_CLIENT_PAGE` on
  the host then.
- **Nits fixed:** a failed guest start leaves the dot red (`p_homefail.py`:
  badge `error`); the guest start skips a visitor who already started a connect
  or loaded a file; a failed home start on load is no page error (outside the
  range; `.catch`); `slugFromName` cuts by whole characters; addresses shown
  decoded (`readableAddress`); the HUD address at most 300 px; Create's
  `…/<you>/` prefix at most 90 px; Rename's 401 re-checks through `syncAuth()`.
- **Nits left:** a failed Connect while connected leaves you out of any world
  (no Go back, unlike a teleport); "slug" in the server's messages.

At `967b9898`: the app suite 1,953 pass, 0 fail; `h1.py` all pass at phone,
landscape and desktop; signin-sync `c.py` 22/22.

## 3e. DEV acceptance (the operator, 2026-12-11, 22:28 PT)
DEV runs `967da46f` (checked with `release_status`: DEV actual = recorded =
reviewed, healthy; MAIN `6656e296`, PROD `e129086f`, lock free). The
operator tested the version before it (`5fcfc6a6`'s code, with Rename)
thoroughly on the phone and the laptop. **He chose to defer hand-testing the
second fresh check's fixes** (§3d: the list after a sign-in in another tab,
the switch updated in place, the drop's message, the long-name prefix) and to
move on to the release. Those fixes were checked in the harness with the
reviewer's own probes (`p_lists.py`, `p_inplace.py`, `p_homefail.py`,
`p_drop.py`) and `h1.py` at three sizes. **To try on PROD after the release,
or at the start of the next round:** sign in as another account in a second
tab, come back, open My worlds (the right account's worlds; Rename, Public
and Delete on the right world); the Public switch while the other device
changes it; a guest's file drop (the message names ⚙ → Go to → Disconnect); a
long username in Create.

## 4. Known limits (for the release notes)
- The Edit panel and the Inspect panel are unchanged (H2 replaces them).
- Mouse lock and first or third person are still keys ([M], [V]).
- `?bars=classic` gives the old bars, for anyone who needs them meanwhile.
- A world's Public or Private, changed on another device, shows here when My
  worlds or Public and Delete opens, or the page comes back into view (§3c);
  not pushed while you watch.
- A guest page connects to the commons on load; `?connect=manual` doesn't.
