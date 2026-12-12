# Pre-brief: halos, round 1, the main halo and the world halo (`halos-1`)

Status: **Rev 1.0 (2026-12-10, late evening): H1 built on `claude/halos-1`,
not yet reviewed or released.** The operator, 22:26 PT: "let's start the real
round". §12 records what was built where it differs from §4–§5, and
`HANDOFF-halos-1.md` what was checked. Draft 0.2 (21:11 PT) recorded HL-L1,
HL-L2 and HL-L7; draft 0.1 was the first version. This file records the direction the operator and Claude settled on in
the vision conversation of 2026-12-10, what the code holds today, a first
round small enough to ship, and the decisions still open (§7).

**Where this comes from.** The operator's writing since 2016 describes the
halo: "Toward the edge(s) of the screen can be what we could call the
relatively 'meta' items … the 'main halo.' Many objects within the display
could also sprout halos of their own, containing meta-items specifically
relevant to the object" ("I can see your halos", 2017-02-03), and
meta-objects that are "structurally connected to their objects" ("3D
Internet interfaces & post-verbal ontologies", 2018-04-01). The last
passdown (2026-11-15 §4) noted that today's panels "may be superseded".
This round starts superseding them.

**The operator, 2026-12-10:** a gear icon in the corner opens the main halo;
a little blue and green planet with a ring around it opens the world halo;
"we're probably going to be thinking in terms of replacing all the current
options buttons … at the top with this new context menu system"; keep as few
things on screen as possible, but the clipboard's contents and the rewind
are worth keeping visible; "let's get started on this".

**Branch (proposed):** `claude/halos-1`, from `main` at `6656e296`. PROD,
MAIN and DEV are on `e129086f` (small-fixes), state `COMPLETE`; `6656e296`
adds only README edits and the passdown on top of it.

## 1. The whole idea, in four levels

A halo is a ring of meta-items around the thing they're about. There are
three nested levels, and they all work the same way:

1. **Your halo (the main halo).** About you, wherever you are: who you are
   signed in as, your home world, your saved worlds, going to an address,
   how you look around, and later your trail and your settings. Opened by
   the gear.
2. **The world's halo.** About the world you're in: its name and address,
   Public or private, Delete, Edit or Inspect, and later its sky, who is
   here, and its defaults. Opened by the ringed planet.
3. **An object's halo.** About one object: its verbs (move, rotate, scale,
   duplicate, copy, delete, group, behaviour) and, later, things related to
   it by meaning, origin, use, likeness or opposition. Opened from the
   object itself (§6, a later round).

Three principles carry through every round:

- **What's in a halo is separate from how it's laid out.** A halo's content
  is a list of items in categories. A ring, an arc from a corner, a grid, a
  tree or a graph are layouts of the same list. A flat screen and a VR
  headset can lay out the same halo differently.
- **A halo configures itself.** The settings for a level live in that
  level's halo (a halo on the halo), so there is never a separate settings
  screen. Later, settings cascade: yours are the base, a world can adjust
  them inside itself, an object for itself.
- **A halo is the viewer's own.** It is page UI, not part of the world: no
  SOM nodes, nothing sent, nothing another visitor sees. Opening a halo
  never opens a new world. Stepping into a related thing and making it your
  focus is navigation, and that is where a new world can open (a later
  round).

## 2. What this round delivers (H1)

1. **The gear and the planet,** side by side in one corner of the view
   (where: HL-L2). Nothing else of today's top bars stays on screen.
2. **The main halo** opens from the gear as an arc of items out of the
   corner (HL-L5). Each item opens a small sheet beside the arc holding
   today's controls, moved there unchanged (§4).
3. **The world halo** opens from the planet the same way, with the controls
   that act on the world you're in (§4).
4. **A few things stay visible without opening anything** (§3.3): the
   sign-in notice (a standing rule), a clipboard chip while something is
   copied, and Undo and Redo while Edit is on (HL-L7).
5. **The old bars can be put back** with a page setting for as long as the
   halos are new (HL-L8), and the harness uses it, so every existing check
   keeps running unchanged.

**Not in this round:** the object halo and the Edit panel (H2); the trail,
meaning Back and rewind through where you've been (H3); settings and their
cascade (H4); related things and concept tags (H5); a VR layout. The Edit
panel, the Inspect panel, the HUD, the hint line, the touch stick and the
First person button stay exactly as they are.

## 3. Verified facts (at `6656e296`, read from the code; no probes run yet)

### 3.1 What sits at the top today (`apps/client/index.html`)
Three bands above the view, each scrolling sideways inside itself on a narrow
screen (touch-nav S-10, `overflow-x: auto`):

- **`.toolbar`:** the ATRIUM title; File (`#worldUrl`) and `#loadBtn`;
  World (`#wsUrl`), the status dot (`#statusDot`) and `#connectBtn` (whose
  right-click is the dev bypass, `app.js` L1657); the Walk/Orbit select
  (`#mode-switcher`).
- **`#subbar`:** My Worlds' create row (`#wb-slug`, `#wb-name`,
  `#wb-create-btn`), shown when signed in; sign-in (`#auth-username`,
  `#auth-password`, the honeypot `#auth-website`, `#auth-submit-btn`,
  `#auth-toggle-btn`, `#auth-error`), or the signed-in label and
  `#auth-logout-btn`; the sign-in notice `#auth-notice`; `#edit-toggle-btn`
  and `#inspect-toggle-btn`.
- **`#world-browser`:** the visibility note (`#wb-visibility-note`, copy-objects
  K9's rule: beside the Public switch), `#wb-error`, and small-fixes' one
  row in `#wb-list` (`#wb-select`, the Public switch, Delete). Since SF-L5,
  Public and Delete act **on the world the tab is in**.

### 3.2 What sits over the view
- Top left: the HUD (`#hud`: world, you, peers). Bottom left: `#overlay`,
  `#hud-hint`, the touch stick (32 px from the left edge, 60 px up) and
  First person (142 px from the left).
- Top right: the Edit panel and the Inspect panel, 250 px wide, scrolling.
- Bottom centre: the activate notice. Centre: the teleport failure panel.
- **The bottom-right corner is empty** in every mode, **except when the Edit
  or Inspect panel is tall:** its `max-height` is the view's height less
  20 px, so on a phone on its side (or with the Behaviour section open) it
  runs down the whole right side and over the corner. Found with the sketch
  (§11); H1 must stop the panels above the corner icons.

### 3.3 Rules already in force that this round must keep
- **signin-sync I4:** the sign-in notice is "in the top bar, in plain
  words, visible without opening anything". It can't move into a halo; it
  becomes a line beside the icons (R9).
- **copy-objects K9:** the visibility note stays beside the Public switch,
  so both go into the same sheet.
- **small-fixes R12–R14:** the saved-worlds row's behaviour (choosing opens,
  Public and Delete act on the world you're in, deleting it sends you home).
- **The copy clipboard** (`copy-paste.js`) is one snapshot held in page
  memory. It survives a teleport in the same tab and is gone on reload.
- **Undo and Redo** (`edit-undo.js`) undo edits to the world, and their
  stacks clear when the edit session ends (W7). They are not a trail of
  where you've been: nothing like that exists yet (no `history.pushState`
  anywhere in the client).
- **`touch-action: none` on the canvas** means the browser's own double-tap
  zoom never fires on the view. (This corrects what Claude said on the call:
  double-tap's real conflict is selection-parts' double-click, §6.)

### 3.4 The harness
- `devtasks/harness/h.py`'s page opens `/apps/client/local.html` (the
  harness server's copy of `index.html`), and its `connect()` fills
  `#wsUrl` and clicks `#connectBtn`; `edit_on()` clicks `#edit-toggle-btn`.
- Checks and tests that name these ids: `#wsUrl` 22 files, `#connectBtn`
  20, `#edit-toggle-btn` 14, `#worldUrl` 5, the sign-in fields 3,
  `#inspect-toggle-btn` 2, `#wb-select` 2. A control inside a closed halo is
  hidden, and Playwright won't click or fill a hidden element, so moving
  them would break all of these unless the old layout stays reachable
  (HL-L8).

## 4. Where every control goes (H1)

All ids stay the same, and every element is **moved, not rebuilt**, so its
handlers, its checks and its rules come along (small-fixes R14's precedent).

**The main halo (the gear): about you**
- **Account:** the sign-in form or the signed-in label and Logout, with
  `#auth-error` in the same sheet.
- **My worlds:** `#wb-select` (choosing opens, as now) and the create row.
  The saved-worlds list belongs to you; what it can do to the world you're
  in moves to the world halo.
- **Go to:** the World address, `#connectBtn` and its dev bypass; File and
  Load.
- **View:** Walk or Orbit (`#mode-switcher`). Later: mouse lock and first or
  third person, which are keys today ([M], [V]).
- **Home** (one new item, optional, HL-L10): goes to your home world through
  the same path login uses.

**The world halo (the planet): about the world you're in**
- **This world:** its name (as the HUD shows it) and its address.
- **Edit** or **Inspect** (whichever is offered, as today).
- **Public** with its note, and **Delete**, from small-fixes' row, with
  `#wb-error`.
- **The planet shows the connection state** (HL-L4): grey, amber while
  connecting, green, red, the colours `#statusDot` uses now.

**Left on screen (R9–R11)**
- The gear and the planet.
- The sign-in notice, as a line beside them when it has something to say.
- A clipboard chip while something is copied: the copied object's name;
  tapping it is Paste where Paste is allowed, otherwise it says what's held.
- Undo and Redo while Edit is on (moved out of the Edit panel's history row,
  ids kept).

**Staying where it is this round:** the sky select and the empty-groups
select (they're in the Edit panel's World row and named by 14 checks;
HL-L11), and everything else in the Edit and Inspect panels.

## 5. The rules (draft, for H1)

- **R1. Two modules.** `apps/client/src/halo-model.js` (new, pure: no DOM,
  no three.js) gives each level's items from plain state: `{ id, label,
  icon, group, enabled, title }`, in order. `apps/client/src/halo-view.js`
  (new) lays them out and moves the existing elements into sheets. The
  model is unit-tested in Node, as `edit-keys.js` and `edit-press.js` are.
- **R2. One halo open at a time.** Opening one closes the other. Escape, a
  tap on the icon again, or a tap on the view closes it. A tap on the view
  that closes a halo does nothing else (no select, no activate, no look).
- **R3. Pointer lock.** Opening a halo leaves pointer lock, as the Edit and
  Inspect toggles do now (`app.js` L2284, L2409).
- **R4. Layout.** An arc of round items out of the icons' corner, each with
  an icon and a short label, at least 44 px across for a thumb. An item
  opens its sheet beside the arc; the sheet fits the screen and scrolls
  inside itself, as the Edit panel does.
- **R5. Keyboard and screen readers.** The icons and items are buttons with
  labels; focus moves into an open halo and back to its icon on close.
- **R6. Moved, not rebuilt.** Every control in §4 keeps its id, its
  handler and its enable rules. The halo only decides where it is shown.
- **R7. Enabled items follow the same state as today.** An item whose
  controls are all hidden today (Account's sign-in form while signed in,
  say) shows its other state; an item with nothing to offer (Public and
  Delete in a world that isn't yours) is left out, not greyed.
- **R8. The view gets the space back.** With the bars gone, `#viewport`
  fills the page.
- **R9. The sign-in notice (I4)** shows beside the icons while it has text,
  in its current colours, and never needs a halo opened.
- **R10. The clipboard chip** shows while `copy-paste.js` holds a snapshot,
  with its name; its tap runs the existing Paste handler when Paste is
  enabled, else shows the chip's own one-line description.
- **R11. Undo and Redo** show beside the icons while Edit is on, with their
  current titles and enable rules.
- **R12. The old bars (HL-L8).** With `?bars=classic` in the page address,
  the page is exactly today's, and the halos are off. The harness's page
  helper adds it, so every existing check runs unchanged; new checks run
  without it.

## 6. Looking ahead: the object halo (H2) and the gesture question

Not built in H1, but it shapes it, so it is recorded here.

- **Opening it.** Right-click on desktop and a long press on a touch screen
  open an object's halo (the operator, 2026-12-10, remappable later). A
  short tap or click keeps doing what it does now: outside Edit it is the
  object's own action (scripting-4c's `activate`; pads teleport), and in
  Edit or Inspect it selects.
- **Double-tap (HL-L9).** The operator suggested a double-tap as a quicker
  touch alternative to the long press. Today a double-click **goes into a
  group** in Edit and Inspect (selection-parts; the hint line says so). Two
  ways forward: (a) double-tap opens the halo, and "go inside" becomes one
  of the halo's verbs, which suits nested halos; or (b) double-tap keeps
  going into a group, and the halo opens by long press and right-click only.
- **What it looks like.** A slim ring around the object at first, the
  object fully visible in the middle. "More" goes deeper: the surroundings
  dim and the ring grows into categories, with the object still anchored in
  the centre. The verbs come from the Edit panel for an owner and from the
  Inspect panel for a visitor, which may make the Edit and Inspect toggles
  unnecessary (a decision for H2).

Later rounds, in the order Claude suggests: **H3 the trail** (Back and
rewind through worlds visited and halos opened, kept in your halo, which is
also where you pick up after time away); **H4 settings** (a halo on each
halo, cascading from you to the world to the object); **H5 related things**
(an object's halo as a neighbourhood, starting with language-neutral concept
ids, for example Wikidata's).

### 6a. Notes for H2 from the operator (voice, 2026-12-11, ~21:30–21:50 PT)
- **Recursion.** A halo can be opened on anything, including an item inside a
  halo, so halos nest without limit. A tap does an item's default action; the
  halo gesture opens that item's own halo (even Home's or Delete's). Going
  deeper moves the focus: the halo you came from dims behind you, and the trail
  (H3) takes you back up.
- **Haloable, not world objects.** Halo items need not be objects in the
  world (the operator: no particular reason to make them so). They need only
  be *haloable*: able to answer "what are my verbs and my related things?".
  A scene object, the world, you, and a halo item all meet that one contract.
  Halo items stay in the overlay: not saved in the world, not synced, not
  movable. Considered and not needed now: others (or an AI) seeing your halos
  (the 2017 essay "I can see your halos"), halos placed in 3D for VR, dragging
  an item out to leave it in the world, builders designing halo items with
  object tools. If wanted later: shared like avatars (live presence, never
  stored), and pulling an item out makes it a real object.
- **Shared trails.** Sharing your path through halos ("peregrination") needn't
  make anything a world object: the trail is the record (each step: what you
  focused on, which halo you opened). Live, someone follows along; afterwards,
  a link replays it. It travels as a small description of the steps, and each
  client redraws the halos, in its own language too.
- **What the trail holds (for H3, after H2).** Not only halo steps: going
  between worlds (portals, teleports, Go to), objects selected, perhaps saved
  viewpoints. Edits stay on their own timeline (Undo and Redo), apart from the
  trail of where you went and what you looked at, so rewinding to look back
  never undoes work. The two may show side by side.
- **Actions apart from sections.** Show before a tap whether an item acts
  (Home, Edit, an object's Move or Delete) or opens something (Account, Go to,
  Behaviours), as menus used "…" for a dialog. Related things may be a third
  kind: neighbours you step to.
- **Small fixes to fold into H2** (the operator prefers batching): the world
  halo's padlock stays stale until Public and Delete opens (fetch the saved
  worlds when the planet opens too); a dropped file could leave the world and
  open the file; a failed Connect while connected could offer Go back.

## 7. Decisions (for the operator)

- **HL-L0. Process.** (a) **Recommended:** as small-fixes: built on the
  branch, the harness checks, a fresh-agent check and an outside review that
  runs the code, then DEV and PROD. (b) The lighter lane: DEV only, one
  review, until the shape settles.
- **HL-L1. A sketch first. Decided (a)** (the operator, 2026-12-10: "that
  sounds okay"). Before the rules are
  final, a throwaway sketch behind `?halo-proto` on DEV (the icons, the arc,
  empty sheets), for the operator to try on his phone in normal and
  desktop-site mode and on the laptop. Then this brief is revised. (b) Build
  straight from this brief.
- **HL-L2. The corner. Decided (a)** (the operator: "that sounds okay, and
  we want to … make sure to implement it for desktop"): bottom right on
  every screen, desktop included:
  it is empty in every mode, a right thumb reaches it, and it is clear of
  the Edit panel at the top right and the stick at the bottom left. (b) Top
  right on desktop, bottom right on touch screens. (c) Top right everywhere.
- **HL-L3. The gear** opens the main halo. **Decided** (the operator). A
  small ring icon could replace it later, since the halo holds more than
  settings. **For H2** (the operator, 2026-12-12): a small human figure in a
  tilted ring replaces the gear (`PREBRIEF-halos-2.md` §2).
- **HL-L4. The planet,** blue and green with a ring, opens the world halo.
  **Decided** (the operator). **Built as (a), the recommendation** (the
  operator may change it): (a) it also shows the
  connection state, and the separate dot goes; (b) the dot stays beside it.
  Later, its colours could come from the world you're in.
- **HL-L5. The halo's shape on a flat screen. Built as (a)** (tried on the
  operator's phone in the sketch): an arc
  unfolding from the corner, each item opening a sheet. (b) A sheet (a
  list) straight away. The model doesn't change either way (R1).
- **HL-L6. What stays visible.** **Decided in principle** (the operator: as
  few as possible; the clipboard and rewind visible). §4's list follows it.
- **HL-L7. "Rewind" in this round. Decided (a)** (the operator: leaving the
  richer rewind and forward for a future round "sounds okay"). Undo and Redo as
  chips while Edit is on; the trail (going back through where you've been)
  is H3, and its back and forward can share that spot then, perhaps as one
  control that steps back through edits or through places. (b) H1 also adds a Back to the previous
  world, reusing the teleport failure panel's Go back.
- **HL-L8. The old bars. Built as (a), the recommendation:** kept behind `?bars=classic`
  for this round and the next, and used by the harness, so 20-odd checks
  stand as they are. (b) Removed now, and every check updated to open halos
  first.
- **HL-L9. Double-tap** (H2, §6). (a) Opens the halo, and going into a group
  becomes a halo verb. (b) Keeps going into a group. Claude leans to (a),
  but it changes released behaviour, so it is the operator's call. No need
  to decide before H2. **Decided (b)** (the operator, 2026-12-12): right-click
  and long press only; see `PREBRIEF-halos-2.md` §2.
- **HL-L10. A Home item** in the main halo. **Built as (a)** (the operator, 22:26
  PT, "let's start the real round", answering a description of the round
  that included making Home work): yes, it's
  small, and today there's no button for it: you get home by
  signing in, or by typing your home world's address. (b) Not in
  this round.
- **HL-L11. The sky. Built as (a), the recommendation:** stays in the Edit panel this
  round (14 checks, and it works). (b) Moves into the world halo now.
- **HL-L12. The name.** "Halo" is the working name in the code and the
  brief; the operator may find a better word.

## 8. Files (expected; §12 has the files as built)
- `apps/client/src/halo-model.js` (new), `apps/client/src/halo-view.js`
  (new).
- `apps/client/index.html`: the icons, the arc, the sheets, the chips, CSS;
  the bars kept for `?bars=classic`.
- `apps/client/src/app.js`: wiring (open, close, R2's tap, R3, R9–R11), the
  page setting, and Home if HL-L10 (a).
- Tests: `apps/client/tests/halo-model.test.js` (new).
- Harness: `h.py`'s default page gets `?bars=classic`;
  `devtasks/harness/checks/halos-1/` for the new checks.

## 9. Checks (expected)
- **Unit:** the model's items for each state (signed in or out, connected
  or not, owner or visitor, Edit on or off, something copied or not).
- **Browser:** every §4 control reachable and working from its halo; R2's
  closing tap selects nothing; the notice, chip and Undo shown without
  opening anything; screenshots at 390 × 844 portrait and landscape, in
  desktop-site mode, and at 1280 × 800; the full existing suite with
  `?bars=classic` as the regression.
- Then the fresh-agent check and the outside review (HL-L0).

## 10. Release notes (draft)
- The buttons along the top are gone. A gear in the corner opens your own
  menu (signing in, your worlds, going to an address, how you look around),
  and the little planet beside it opens this world's (Edit, Public, Delete).
  The planet's colour shows whether you're connected.
- What you've copied shows beside them, and tapping it pastes. Undo and
  Redo sit there while you edit.
- The view now fills the screen, on phones too.

## 11. The sketch (HL-L1), and what it showed

**Commit:** on `claude/halos-1`. **Files:** `apps/client/src/halo-proto.js`
(new, throwaway); one `<script>` line in `index.html`; three lines in
`app.js` exposing the copied object's name read-only
(`window.__atriumClipboardName`). **Without `?halo-proto` in the address the
page is unchanged:** checked in the harness (the bars shown, no corner
icons, no page errors).

**What it does.** With `?halo-proto`: the bars are hidden and their real
controls are moved into sheets. The gear's arc has Account, My worlds, Go to,
View and Home; the planet's has This world, Edit and Public. A tap on an arc
item opens its sheet, with the halo's items as tabs along the sheet's top.
The planet's dot shows the connection. Undo and Redo show while Edit is on,
and the clipboard chip shows the copied object's name; tapping it pastes.
Escape, the icon again, ✕ or a tap on the view closes. Connect, Load, Edit
and Inspect close the halo once pressed, so the world is in view.

**Checked in the harness** (Chromium, at 390 × 844 portrait and 844 × 390
landscape with touch, and 1280 × 800): open the gear, Go to, type an
address, Connect, open the planet, This world, Edit, turn Edit on, select an
object, Copy. All of it works from the halos, with no page errors.

**What it showed** (and fixed in the sketch):
- A quarter-circle of five items at 118 px crowded into the planet and
  overlapped; at about 150 px, starting a little above straight left, they
  clear it. H1's arc needs the radius to grow with the number of items.
- On a phone held upright, chips in a row ran into the touch stick and
  First person at the bottom left; stacked up the right-hand side above the
  gear they are clear. On wide screens they sit in a row beside the icons.
- The tall Edit panel covers the corner (§3.2). The sketch stops it 230 px
  above the bottom on narrow screens and 90 px on wide ones.
- The sign-in notice overlapped the world halo's items on desktop. The
  sketch hides it while a halo is open; it comes back on close, so it still
  never needs anything opened (I4).

**Found at DEV** (the operator, 2026-12-10, 21:43 PT, on his phone, at
`da9db68`): "it looks pretty good on mobile", but once the Edit panel was
open there was no way to close it. On a laptop Escape closes it; a phone has
no Escape key, and the Edit toggle was three taps deep (the planet, Edit,
Edit again), with nothing saying Edit was on. **Fixed in the sketch at
`74d4db2`:** a Done chip shows beside Undo and Redo while Edit (or Inspect)
is on, and closes it. **H1 must keep it:** R11 becomes Undo, Redo and Done
while Edit is on, and Done alone while Inspect is on.

**Known shortcuts (not H1's design):** Public and Delete are still in My
worlds beside the saved-worlds drop-down, because `renderWorldList` rebuilds
that row as one piece (H1 splits it, §4). Home is a placeholder. The chips
poll their state three times a second. No unit tests. In the harness the
sign-in notice always shows "…the page says anonymous", on the normal page
too: the harness world server has no account service, so that is the
harness, not the sketch.

**For later:** the clipboard chip could show a small live thumbnail of the
copied object, not only its name (the operator, on the call).

## 12. As built (Rev 1.0)

**Branch:** `claude/halos-1`. **Code** (`git diff --stat 6656e296 <tip> -- .
':!devtasks'`): `apps/client/src/halo-model.js` (new),
`apps/client/src/halo-view.js` (new), `apps/client/src/app.js`,
`apps/client/index.html`, `apps/client/tests/halo-model.test.js` (new), one
stand-in in `apps/client/tests/copy-objects-wiring.test.js`. The sketch
(`halo-proto.js`, `?halo-proto`) is removed.

**Where it differs from, or adds to, §4–§5:**
- **R1.** `halo-model.js` gives `youItems`, `worldItems`, `chipsFor`,
  `connectionOf`, `planetTitle`, `homeReason` and `arcLayout` (the arc's
  radius grows with the number of items, so neighbours never overlap; the
  gear's arc starts a little above straight left to clear the planet).
  `halo-view.js` draws from it; the app calls `refreshHalos()` when the
  connection, the sign-in, Edit or Inspect, the saved worlds, the clipboard
  or the world's name changes, and at the end of `refreshEditActions` (so the
  clipboard chip says whether a tap pastes). A refresh writes only what
  changed: an arc item's label, title, glyph and pressed state are updated in
  place, and the arc is redrawn only when its items come or go, so a press is
  never lost to a rebuild under it (the app refreshes on every edit tick).
- **R5.** Opening a sheet puts focus on the sheet itself, not in a text
  field: on a phone a focused field pops the keyboard up over the view.
- **The sheet (from the operator's look at DEV, 2026-12-11).** No tabs: a
  sheet has its title and a ✕. The halo is how you reach the other items: a
  tap on the gear or the planet while one of its sheets is open goes back to
  its arc, and a second tap closes it. (A dimmed arc beside the open sheet was
  considered and not built: on a phone the two crowd each other.)
- **R6.** Every control is looked up before any is moved: a section isn't in
  the document until the view is built, and `getElementById` can't find an
  element inside one (the visibility note sits inside `#world-browser`). The
  first browser run found the note missing from the world halo this way.
- **§4, Public and Delete.** `renderWorldList` still builds the one row; with
  the halos it then moves the switch and Delete into `#wb-world-actions` (the
  world halo's sheet), so the drop-down stays in My worlds. The classic layout
  keeps them in the row. `#wb-error` goes with whichever of the two sheets is
  open. The world halo's item reads Public or Private (🔓 or 🔒) and follows
  the switch.
- **§4, Home.** `goHome()`: connected, `reconnectSignedIn(home)` (the path a
  delete of the world you're in takes); not connected,
  `autoConnectToHomeWorld`. Shown only to a signed-in user; off, with the
  reason as its title, while you're home or a connect is under way.
- **R2.** A control that takes you somewhere or into a mode closes the halo
  once pressed: Connect (Disconnect, its own button since §3c, leaves Go to
  open for the next address), Load, Edit, Inspect, and choosing a
  saved world.
- **Edit and Inspect are verbs** (from the operator's look at DEV): the world
  halo's Edit (or Inspect, for a visitor) item turns the mode on in one tap,
  like Home, and shows as pressed while it is on; a tap on it then, or Done,
  turns it off. They have no sheet; the panels' own toggles are kept, hidden,
  so every path into the mode is the one that was there.
- **R9.** The sign-in notice hides while a halo is open and comes back on
  close (§11).
- **R11 and the DEV finding.** Undo and Redo are the panel's own `#ep-undo`
  and `#ep-redo`, moved into the chips (shown as ↶ and ↷, labelled for screen
  readers), shown while Edit is on. Done shows while Edit or Inspect is on and
  leaves it. Paste stays in the panel too.
- **R10.** The clipboard chip shows the copied object's name in or out of
  Edit; a tap pastes when Paste would run, else says how to paste.
- **R12.** `?bars=classic` is checked in `index.html`'s head, so `html.halos`
  is set before the first paint and the bars never flash; app.js reads the
  same test. Every halo style is scoped to `html.halos` or the halo elements.
- **Wide screens** (600 px and up): the chips sit in a row beside the icons
  (Done, Undo, Redo, the clipboard), the notice above. **Narrow:** a column up
  the right side above the gear, clear of the stick and First person. The
  Edit and Inspect panels stop 90 px (wide) or 230 px (narrow) above the
  bottom, clear of the corner.
- **Harness.** Every existing check opens `?bars=classic` (`h.py`'s default
  page and the 12 scripts that name the page). Note for later sessions:
  `setup.sh` copies `h.py` into `$HARNESS_ROOT/harness/` at setup, so a
  harness built before this commit has the old page path until it is set up
  again or the file is copied.

- **Before the release, from the operator's DEV notes** (`HANDOFF-halos-1.md`
  §3c): a guest starts in the commons (`?connect=manual` doesn't); Connect
  works while connected, and Disconnect is its own button; the world's address
  in the HUD; the saved worlds fetched again when My worlds or Public and
  Delete opens and when the page comes back into view; Create from a name,
  the address part made from it; Rename in This world for a world you own.

**Not in H1 (unchanged from §2):** the object halo, the trail, settings,
related things; the Edit panel, the Inspect panel, the HUD and the hint line
as they were.

