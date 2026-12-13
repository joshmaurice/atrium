# Pre-brief: halos, round 2, the object halo (`halos-2`)

Status: **Draft 0.3 (2026-12-12, evening PT): the build brief.** 0.3 folds in
the sketch (§11) and the operator's look at DEV (§11a), and settles §7 with
the recommendations, which the operator accepted at ~18:39 PT ("yeah, sure,
let's do that"). 0.2 added HL-L19 (reach by apparent size). Written from the
operator's voice conversations of 2026-12-12, his H2 notes of 2026-12-11
(`PREBRIEF-halos.md` §6, §6a), and the code at `563a50d`.

**Read with:** `PREBRIEF-halos.md` (H1: the idea in four levels §1, the rules
R1–R12 §5, as built §12) and `HANDOFF-halos-1.md` (what H1 shipped, and §3d–§3e:
what is still to try on PROD).

**Branch:** `claude/halos-2`, from `claude/halos-1` at `563a50d`, which is
`main` at `967da46f` (the halos-1 release) plus notes only. PROD, MAIN and DEV
are on `967da46f`, state `COMPLETE`, lock free (`release_status`, 2026-12-12).

## 1. What this round delivers (H2)
1. **The object halo.** Right-click on a computer, or a long press on a touch
   screen, on an object (the ground included) opens a ring of items around
   it: the object's verbs from the Edit panel for someone who may edit, from
   the Inspect panel for a visitor (§4).
2. **Showing what's selected** (§11a notes 4 and 6): a bolder outline as soon
   as a halo opens, a stronger dimming with a spotlight that leaves the object
   bright, and the handles only once Move, Rotate or Scale is picked.
3. **Big and far objects** (HL-L13, §11a note 3): the ring has a tappable
   minimum and a comfortable maximum; a big object's ring and spotlight sit
   around the point clicked; the label stays on screen; Go near.
4. **Every item is haloable** (§11a note 5, HL-L16): a right-click or long
   press on any halo item, in any of the three halos, opens its own small
   halo: its name as the label and a note of what it does. The label is
   haloable too. Escape steps back out one level.
5. **The main halo's new icon:** the figure in a tilted ring (HL-L3).
6. **Acts or opens, shown before the tap:** "…" and a dot (HL-L15).
7. **Reach by apparent size** (HL-L19, R24), as its own commit series
   (HL-L20).
8. **The three small fixes** (§6).

**Not in H2:** the object's own sections as separate ring items (Behaviour,
Animation, Destination…; §11a note 2 is undecided, so **Details…** opens the
Edit panel's object sections for now); an Edit mode switch (§11a note 1,
kept as a note); the trail (H3) beyond Escape stepping back; representative
images in a halo (later); halos on avatars; the sky's halo.

## 1a. A guiding principle (the operator, 2026-12-12, ~18:00 PT)
**Things spawning around a thing is a big idea, perhaps a very big one, in
ways hard to anticipate now.** A halo is a general pattern, not just a menu:
its ring could hold an object's actions, but also related objects, people,
links to other worlds, or what an AI agent suggests. **Deciding each time what
a halo holds and how it is presented will be a big topic and a lasting
concern,** close to a design language of its own. Every round that touches
halos should treat its choices of contents and layout as part of that
language, not as one-off menus.

## 2. Decided by the operator (voice, 2026-12-12, ~12:00 PT)
- **HL-L9. Right-click and long press only. Decided (b).** Double-click and
  double-tap keep going into a group, as released (selection-parts T13). The
  object halo opens by right-click and long press only. Double-tap stays free
  to be given another meaning later, once the halos have been used for a while.
  Claude's note, agreed: a long press must cancel as soon as the finger moves,
  so it never fights a look-drag or the stick (§5.2).
- **HL-L13. A far-off object. Decided.** The view never moves by itself when
  a halo opens: moving someone who only asked for options is disorienting, and
  in a shared world it moves their avatar in front of everyone. The ring opens
  around the object where it is on screen, **never smaller than a size you can
  tap**, so a tiny distant object still gets a usable halo; a **Go near** item
  (the name is HL-L17) moves you to it, as one deliberate tap.
- **HL-L3. The main halo's icon. Decided:** a small human figure inside a
  tilted ring, like the planet's ring but with the figure in the planet's
  place ("almost like a hula hoop"). It reads as "you", which fits a halo
  holding your account, your worlds and where you go, and the two icons make a
  matched pair. The gear goes. (H1's HL-L3 had already said a ring icon could
  replace the gear.) The figure must stay clear at 52 px: simple and bold.
- **HL-L19. Reach and Go near by apparent size. Decided** (the operator,
  ~15:50 PT, "let's go with your recommendations on that"). Distance alone is
  the wrong test: a large object far away can be easy to see and to aim at.
  - **One measure for both:** how big the object looks **from where your
    avatar stands**: its world-space radius over its distance. Not pixels on
    the screen, because the server checks reach and can't see the screen, and
    zooming would make the two disagree (Go near hidden on an object that
    still won't respond).
  - **Reach grows with size:** an object's own action works when you're
    within 10 m **or** it looks at least as big as a 1 m-radius object does at
    10 m. A small switch keeps the 10 m; a big sign reaches farther.
  - **A hard cap stays** (Claude's recommendation, accepted): reach never
    passes a fixed distance, so an enormous scripted object (a dome over the
    world) doesn't turn the server's reach check off for itself. The rate
    limits stay as they are.
  - **Go near shows** when the object is out of reach, **or** looks small
    even within reach (a coin across the room).
  - The numbers in R24 are drafts, for the sketch to settle.

## 3. Verified facts (read from the code at `563a50d`; no probes run yet)

### 3.1 The pointer today, on the view
- **Mouse look drags with any button.** The viewport's `mousedown`
  (`app.js` ~L4383) sets `dragging` for any button when mouse lock is off;
  `mousemove` turns it. So a right-drag looks today, and must keep looking.
- **No handler takes the right button on the canvas.** The only `contextmenu`
  listener is the dev shortcut on `#connectBtn` (`app.js` L1779). A
  right-click on the view shows the browser's own menu today.
- **A click is a select or an activate by slop, not by button.**
  `isSelectClick` (`edit-selection.js` L22) checks travel under
  `CLICK_SLOP_PX` (4) only. The `click` event itself is the left button's.
- **Double-click goes into a group** through `pickEditTarget`'s
  `drill: e.detail >= 2` (`app.js` ~L2869) and `handlePress.count(e.detail)`
  from `mousedown` (`edit-press.js`). Unchanged by HL-L9 (b).
- **Pointer lock ([M]):** a locked click aims from the screen centre (P17).
  R3: opening a halo leaves pointer lock (`halo-view.js`).

### 3.2 Touch today
- `touch-nav.js` classifies each press (`stick`, `view`, `handle`, `other`);
  a `view` press stays a tap until it travels `TOUCH_LOOK_SLOP_PX` (10).
- `TAP_MAX_MS` is 500: a finger held longer than that is no made-up tap, and
  Chrome sends no click after a long press either. **So a long press and a tap
  never overlap if the long press starts at 500 ms.**
- The canvas has `touch-action: none` (index.html ~L376) but no
  `-webkit-touch-callout: none` or `user-select: none` (only the stick has
  those). Chrome on Android fires `contextmenu` on a long press; iOS Safari
  doesn't, and may show its own callout.

### 3.3 What the panels hold (the verbs to move)
- **Edit panel** (`#edit-panel`, index.html ~L915–1168): Move, Rotate, Scale
  and World/Local (`#ep-modes`); Position, Rotation and Scale fields; Visible;
  Name; Model, Animation (Play, Stop), Behaviour (and the importer);
  Duplicate, Copy, Delete (`#ep-actions`); Group, Ungroup (`#ep-group-actions`);
  Move to… (`#ep-move-to`); Undo, Redo, Paste (`#ep-history`); the palette
  (Teleporter, Model, Library) and the sky.
- **Inspect panel** (`#inspect-panel`, ~L1173): Name, Credit, Behaviour, and
  one verb, Copy (`#ip-copy`).
- **Edit mode is a page mode only:** `setEditMode` (`app.js` L2533) shows the
  panel and the handles, leaves Inspect, and leaves pointer lock; nothing is
  sent to the server. Every panel button acts on `selected` and checks its own
  enable rule.
- **What can be selected:** `pickEditTarget` excludes the local and peer
  avatars (`isEditExcluded`); Inspect skips hidden objects (K4).

### 3.4 Distance
- An object's own action (a tap outside Edit) works within **10 m**
  (`ACTIVATE_MAX_DISTANCE`, `behavior-spec.js` L516, the server's
  `send-policy.js` L1402). Farther, the page says "Move closer to use this."
  (`activate-click.js` L55).
- **The reach is measured from the object's origin**, not its nearest
  surface (`send-policy.js` L1401: "Measured from the object's ORIGIN"). It
  is step 8 of the server's `activate` checks (`session.js` L1198–1205), the
  behaviour node's world position against the sender's avatar; the page
  pre-checks with its own copy (`behavior-spec.js`), and
  `tests/fixtures/behavior-vectors.json` pins the two copies together.
- **The server has no size code.** Nothing in `packages/server`, `som` or
  `behaviors` computes bounds today; glTF-Transform 4 (the server's
  dependency) has `getBounds`. **The server never loads external models**
  (`world.js` L718, S1), so it can't measure a Model object's geometry: the
  page can. R24 has to make the page measure only what the server can.
- The scripting design (`DESIGN-phase3-placement-scripting.md` ~L458) meant
  the reach as a trust rule ("a visitor standing near this object asked to
  activate it"; the server can't know a real click), with a per-behaviour
  `maxDistance` planned and put off (4d G-L10).
- Your avatar is moved by writing the local node's `translation`
  (`NavigationController.js` L125, L152, L210); nothing in the client yet
  moves you to an object.

### 3.5 The halos from H1
- `halo-model.js` gives items `{ id, icon, label, title, kind, enabled }`,
  `kind: 'sheet'` or `'run'`, and `arcLayout` for the corner's arc.
- `halo-view.js` builds the corner (planet, gear), the scrim, the arc and the
  sheet; R2 (one halo at a time; Escape, the icon, ✕ or a tap on the view
  closes); every layer stops its clicks (the fresh check's M1).
- The gear is `gearSvg()` (`halo-view.js` L523), the planet `planetSvg()`
  (L530). The drop message names the gear: "⚙ → Go to → Disconnect"
  (`app.js` L1553).

## 4. The object halo's items
In order, each left out when it has nothing to offer (R7). The ring's label
is the object's name (R25).

**For someone who may edit (`canEditNow()`):**
| Item | Kind | Does |
|---|---|---|
| Move, Rotate, Scale | run | the handles in that mode (R16) |
| Duplicate | run | the panel's Duplicate; the ring moves to the copy |
| Copy | run | the panel's Copy (the clipboard chip shows it) |
| Group / Ungroup | run | the panel's buttons, each when it applies |
| Go inside | run | for a group: what a double-click does |
| Hide / Show | run | the Visible checkbox |
| Use | run | when the object has an action: what a tap does outside Edit |
| Details… | sheet | the Edit panel, for this object (name, numbers, model, animation, behaviour, Move to, destination) |
| Go near | run | R19: out of reach, or looks small |
| Delete | run | the panel's Delete, last |

**For a visitor (`canInspectNow()`):** About… (the Inspect panel), Copy, Go
inside (a group), Use (an action), Go near (R19).

## 5. The rules (for H2)
- **R13. One contract, "haloable".** Anything that can have a halo answers
  "what are my items?" from plain state, in `halo-model.js`: the main halo,
  the world, and now an object (`objectItems(state)`). Halo items stay in the
  overlay: not saved in the world, not synced, not movable (§6a).
- **R14. Right-click.** The halo opens on the right button's **release** with
  travel under `CLICK_SLOP_PX`, aimed like a click (`pickEditTarget`, or the
  screen centre under pointer lock). A right-drag still looks. The browser's
  menu is suppressed on the canvas only (`contextmenu` → `preventDefault`).
  Not on `contextmenu` itself, because macOS and Linux fire it on the press,
  before a drag could show it was a look. Ctrl-click on a Mac: to check (§9).
- **R15. Long press.** A `view` finger held 500 ms (`TAP_MAX_MS`) without
  travelling 10 px opens the halo of the object under it. Any travel past the
  slop cancels it, and the press is a look as today. Never on the stick or on
  a handle. From about 200 ms a faint ring grows under the finger, so you know
  it's coming; lifting before 500 ms is a tap as today. The canvas gains
  `-webkit-touch-callout: none` and `user-select: none`; its `contextmenu` is
  suppressed (Android's long press).
- **R16. What opening does to the selection (HL-L14 (a)).** Opening an
  object's halo selects it with the panel's own rules: Edit's for an owner
  (Edit turns on), Inspect's for a visitor. Every verb is the existing button
  acting on `selected` (R6). **But the handles stay hidden** until Move,
  Rotate or Scale is picked from the ring; a new halo starts without them
  (§11a note 4). Edit mode entered by its own toggle is unchanged. **The Edit
  panel stays out of sight** from the ring's opening until Details… asks for
  it or Edit ends (§11). The toggles stay.
- **R17. The ring.** Round items of 54 px on a ring centred on the object's
  visible on-screen box. The radius is the box's half-diagonal plus a margin,
  **never under the minimum** that keeps items from touching (the chord rule,
  H1's N3) and **never over a comfortable maximum** (about 150 px, §11a note
  3). **A big object** (its box wider than the maximum ring) gets its ring
  centred on the point that was clicked. The ring is moved so it stays on
  screen. It follows the object while open, and closes if the object leaves
  the screen, is removed, or you leave the world.
- **R18. Nothing moves by itself** (HL-L13). Opening a halo never moves the
  camera or the avatar. Go near is the only item that moves you.
- **R19. Go near.** Shown when the object is out of reach (R24) or looks
  small from your avatar (R24's `SMALL`). It puts you about 2 m from the side
  of its box facing you, or farther for a big object so it fits the view,
  turned towards it, with terrain following as usual; it is your own
  movement, as a teleport within the world is. Afterwards the object is
  within reach. The "Move closer to use this." notice gains the same action.
- **R20. Acts or opens (HL-L15 (a)).** An item that opens a sheet or panel
  has "…" after its label and a small dot on its rim, in the main, world and
  object halos alike.
- **R21. Keyboard and screen readers (R5 extended).** The context-menu key
  and Shift+F10 open the halo of the selected object; focus goes into the ring
  and back on close. The ring is a labelled group; its items are buttons.
- **R22. R2 holds.** One halo at a time across all three levels. Escape, a
  tap on the view or the object's icon closes it, and that tap does nothing
  else. A right-click or long press on another object moves the halo to it.
- **R24. Reach by apparent size (HL-L19).** One function, in both copies
  (`send-policy.js` and `behavior-spec.js`), pinned by new rows in
  `behavior-vectors.json`:
  - `r` = the radius of the bounding sphere of the behaviour node's subtree,
    in world space, from geometry **stored in the world** only (an external
    model counts as size 0, so it keeps the plain 10 m on page and server
    alike). `d` = avatar to the sphere's centre.
  - **In reach** when `d ≤ min(CAP, max(10, K × r))`. Draft: `K = 10` (looks
    at least as big as 1 m at 10 m, about 11° across), `CAP = 100` m.
  - **Looks small** when `r / d < SMALL`. Draft: `SMALL = 0.02` (under about
    2° across, a thumbnail at arm's length or less).
  - The server computes `r` when it needs it (step 8) and may cache it per
    node until the node or its subtree changes. Its check order (4c) is
    otherwise unchanged; the error and the notice text stay the same.
  - A world with no stored geometry behaves exactly as today.
- **R23. The classic page.** `?bars=classic` stays as it is: no object halo,
  no new icon, no item halos. The harness's existing checks are unchanged.
- **R25. The label.** The ring's name sits above it and is always kept on
  screen. It is a haloable item itself (R27).
- **R26. The spotlight and the outline (§11a notes 4, 6).** While a ring is
  open the view is dimmed more strongly (about 45 %), except a soft clear
  circle around the object's visible box (around the clicked point for a big
  object), which follows it. The selection outline is drawn with screen-space
  thick lines (three.js `LineSegments2`, about 3 px) in Edit and Inspect
  alike, from the same `Box3.setFromObject` measure as today's `BoxHelper`.
  A big object's outline is not drawn while its ring is open; the spotlight
  marks it.
- **R27. Every item is haloable (HL-L16, §11a note 5).** A right-click or long
  press on any item of any halo (main, world, object), or on a ring's label,
  opens that item's halo: a small ring-less card with its name as the label
  and its note (the item's title, which every item already has). An object's
  label offers Rename… to someone who may edit (it opens Details… at the name
  field). Halos stack: the one you came from dims; Escape or a tap outside
  steps back one level; a tap on the view outside them all closes them all.
  The model gives every halo and item the same shape, so a later round can
  give an item a full ring of its own with no new code path.
- **R28. The long-press finger (§11).** Items ignore clicks until the finger
  that opened their halo is up, and for 350 ms after. A long press on a handle
  opens the selected object's halo; the ring is drawn again when the finger
  lifts, so verbs held off during the press come back.
### 5.6 Recursion
Settled by §11a note 5 and R27: the structure for unlimited nesting, with a
small default halo on every item as its first content. The trail (H3) adds
going back through where you've been.

## 6. The small fixes folded in (the operator, 2026-12-11, §6a)
1. **The world halo's padlock stays stale** until Public and Delete opens:
   fetch the saved worlds when the planet's halo opens too
   (`refreshWorldsFromElsewhere`, today called from `onOpenSheet` for
   `worlds` and `visibility` only, `app.js` L5741).
2. **A dropped file while in a world** could leave the world and open the
   file. The fresh check (§3d S2) found the disconnect's own static reload
   would race the dropped file, so the file is held and opened after the
   disconnect settles. The message's "⚙" goes either way (the gear is gone).
3. **A failed Connect while connected** leaves you in no world: offer Go back,
   reusing the teleport failure panel (`showTeleportFailurePanel`, L1910).

## 7. Decisions (all settled for H2)
The operator accepted the recommendations at ~18:39 PT.
- **HL-L0 / HL-L1. Process. Decided (a):** the sketch first (done, §11);
  now the round from this brief, the harness, a fresh-agent check, an outside
  review, DEV, PROD.
- **HL-L14. Opening turns Edit on. Decided (a),** refined by R16: the handles
  wait for Move, Rotate or Scale, and the panel waits for Details….
- **HL-L15. The mark. Decided (a):** "…" and a dot.
- **HL-L16. Halos on halo items. Decided (a) plus a first step:** R27.
- **HL-L17. Decided (a): Go near.**
- **HL-L18. Decided (a): 500 ms.**
- **HL-L20. Decided (a):** R24 in H2 as its own commit series, reviewed apart,
  so it can be left out of the release (Go near would then use the plain
  10 m).

## 8. Files (expected)
- `apps/client/src/halo-model.js`: `objectItems`, `itemHalo`, `ringLayout`
  (minimum, maximum, the big-object centre, the clamp), the mark.
- `apps/client/src/halo-press.js` (new, pure): right-click and long-press
  timing, slop and the lifting finger (R14, R15, R28).
- `apps/client/src/object-halo.js` (new): the ring, the label, the spotlight,
  the item halos and their stack, Go near; built on the sketch.
- `apps/client/src/halo-view.js`: the figure icon, the mark, item halos on the
  corner arcs.
- `apps/client/src/app.js`: wiring (R14–R16, R19, R21, R26), the three fixes.
- `apps/client/index.html`: CSS; the canvas's touch CSS.
- `apps/client/src/object-halo-proto.js`: removed, with its `?halo-proto` block.
- R24: `packages/server/src/send-policy.js`, `packages/server/src/session.js`
  (step 8), `packages/behaviors/src/behavior-spec.js`,
  `apps/client/src/activate-click.js`, `tests/fixtures/behavior-vectors.json`.
- Tests: `halo-model.test.js` (extended), `halo-press.test.js` (new), R24's.
- Harness: `devtasks/harness/checks/halos-2/h2.py` (from `p1.py`).

## 9. Checks (expected)
- **Unit:** each state's object items (owner, visitor, group or not, hidden or
  not, near or far, an action or not); the ring's radius, its minimum, its
  clamping at each edge; the press: a right release under and over the slop,
  a long press held, moved, lifted early, on the stick and on a handle.
- **Browser:** at 390 × 844 and 844 × 390 with touch, desktop-site mode, and
  1280 × 800: a right-click opens the ring and selects; a right-drag still
  looks; no browser menu; a long press opens it and a moved finger doesn't; a
  short tap still activates or selects; a double-click still goes into a group;
  a far object's ring is at least the minimum and Go near brings it within
  reach; R24's vectors on both copies (a small object at 9.9 m and 10.1 m, a
  5 m-radius object at 49 m and 51 m, a huge one at the cap, an external
  model at 10 m, a group measured over its parts); a real `activate` from a
  far big object accepted and from past the cap refused; the ring follows and closes when the object goes; each verb does what
  its panel button does; under pointer lock, a right-click aims from the
  centre and leaves the lock; Ctrl-click on a Mac (by hand, at DEV); the new
  icon at 52 px; the three fixes; `?bars=classic` unchanged.
- **Added in 0.3:** no handles until Move, Rotate or Scale, and none on the
  next halo; the outline's width (about 3 px) in Edit and Inspect; the
  spotlight's centre bright and the rest dimmed; the ground's ring at most the
  maximum, around the clicked point, its label on screen and no outline; an
  item's halo from a right-click and a long press, on the object ring, the
  main arc and the world arc; the label's halo and Rename…; Escape stepping
  back one level; the lifting finger pressing nothing (R28).

## 10. Release notes (draft)
- Right-click an object, or press and hold it on a phone, to see what you can
  do with it. Your own worlds' objects can be moved, copied, grouped, hidden
  or deleted from there; in other worlds you can see what an object is and
  copy it.
- Far-off objects get a full-size halo too, with Go near to walk you over.
- Big objects can be used from farther away: the bigger something looks from
  where you stand, the farther you can reach it, up to a limit.
- Your menu's icon is now a little figure in a ring, beside the world's planet.

## 11. The sketch (HL-L0/HL-L1 again), and what it showed
**Decided (a)** (the operator, 2026-12-12, ~15:55 PT: "let's do the sketch").

**Files:** `apps/client/src/object-halo-proto.js` (new, throwaway); in
`app.js`, one import, `CLICK_SLOP_PX` added to an import, and one block behind
`?halo-proto` that hands the sketch the page's own picker, selection and
navigation. **Without `?halo-proto` the page is H1's:** no ring, the gear as
before (checked). The app suite: 1,955 pass, 1 skipped.

**What it does, with `?halo-proto`:** right-click (on release, under the slop)
or a 500 ms long press on an object opens a ring of items around it; a
right-drag or a moved finger still looks. The owner's ring: Move, Rotate,
Scale, Duplicate, Copy, Group or Ungroup, Hide or Show, Details…, Go near (R19,
HL-L19's draft numbers), Delete. A visitor's: About…, Copy, Go near. The ring
follows the object, keeps a tappable minimum for a far object, and stays on
screen. Escape, or a tap off the ring, closes it. The figure in a ring
replaces the gear. "…" and a dot mark the items that open something.

**Checked in the harness** (`checks/halos-2/p1.py`, on `server.mjs`, at
390 × 844 and 844 × 390 with touch, and 1280 × 800): all of the above, plus a
verb (Duplicate) keeping the ring, Delete, a far crate at 60 m getting a full
ring and Go near bringing it within 10 m, and no page errors.

**What it showed** (fixed in the sketch, and **H2 must keep them**):
- **The lifting finger pressed an item.** The ring appears under a finger
  that's still down; its release clicked Move. Items now ignore clicks until
  that finger is up, and for 350 ms after.
- **A long press on the selected object lands on its handle,** which sits at
  the object's centre. A handle doesn't move before 10 px, so a long press on
  it now opens the selected object's halo. During that press the panel holds
  Duplicate, Group and Delete off, so the ring is drawn again once the finger
  lifts.
- **The Edit panel covered a phone's view** after the ring closed, so the next
  press landed on the panel. It now stays out of sight from the ring's opening
  until Details… asks for it (or Edit ends). This is HL-L14 (a) in practice:
  the halo turns Edit on, but the panel only shows when asked for.
- **On a phone the ring can cover the chips** (Done, Undo) when the object is
  near the bottom right; the scrim takes those taps while it's open.
  **Settled** (the operator, ~18:38 PT): the chips are part of the dimmed
  background, like everything else the ring overlaps, so it doesn't matter.

**Not in the sketch:** Use (an object's own action), Go inside, Ctrl-click on
a Mac, the keyboard (R21), the reach rule on the server (R24; the server still
uses 10 m), the three small fixes. Go near ignores ORBIT's own camera (it
switches to WALK) and keeps your height.

**For the operator to try on DEV** (phone, desktop-site mode, laptop), with
`?halo-proto` added to the address: long press and right-click on objects near
and far; a short tap and a drag still behaving as before; Go near; the new
icon; whether the ring's size and the 500 ms feel right.

### 11a. The operator's look at DEV (2026-12-12, ~17:10–17:50 PT, at `5a6b3f8`)
1. **The handles show as soon as a halo opens,** in whichever of Move, Rotate
   or Scale was used last (Rotate once picked, every later halo opens ready to
   rotate). This is today's Edit mode carrying over (HL-L14 (a)): the halo
   turns Edit on, and Edit stays on until Done. Discussed:
   - Editing per action (pick Move, drag, tap away, done) suits single
     changes; a persistent Edit mode suits arranging many objects. **The
     operator's principle:** choices like this can be right one way for some
     people or moments and the other way for others, so they belong in the
     interface, easy to find, with the same fluidity as everything else,
     not fixed by us.
   - An Edit mode switch could sit in one of the bottom-right halos (Claude
     leaned to the world halo). Where it is shown needn't decide where it is
     saved: for the visit only, one preference per account, or per world.
   - **Decided: leave it as it is for now** ("we already have the done
     button, which works if you remember about it"), and **keep it as a
     note going forward.** Not for H2 unless the operator raises it again.
2. **Details opens the Edit panel,** so behaviours (and the rest) are still
   only reached there. What the panel holds beyond the ring:
   - about the object: Name; the numbers (position, rotation, scale, snaps,
     World/Local); Model (address, pinned); Animation; Behaviour (and the
     importer); Move to (in or out of a group); a teleporter's Destination;
   - not about the object: the palette (Teleporter, Model, Library), the sky;
     Undo, Redo and Paste are already chips.
   Claude's suggestion, which the operator found good in principle: the
   object's own items become halo items, each opening a small section, shown
   only where they apply (Animation on an animated model, Destination on a
   teleporter); the palette and the sky go to the world halo. **The
   operator's caution:** too many items crowd a halo and make things hard to
   find, unless they are organised further, which leads to shared notation
   and standard ways of showing meaning. Claude's answer: nesting (item 3)
   keeps the top ring small (six to eight), with related items gathered under
   one that opens its own ring (Move, Rotate, Scale and the numbers under
   "Arrange", say). *Not yet decided.*
3. **A very large object's ring** (the ground plane, on the laptop) fills
   the screen top to bottom, and its label sits off the top, under the
   browser's bar. R17's ring grows with the object's on-screen box, and the
   label isn't clamped. **For the real build** (the operator: note it, don't
   fix the sketch): the ring gets a comfortable maximum size; an object bigger
   than that gets its ring around the point that was clicked; the label always
   stays on screen.
4. **Showing what's selected.** The operator: the handles do help show what
   is selected, but they sit at the object's origin, which for many models is
   at the feet, so they can look misplaced. The Inspect box and Edit's outline
   don't have that problem: both are `THREE.BoxHelper`s, measured from the
   object's real geometry (`Box3.setFromObject`), so they wrap the whole
   object wherever its origin is. **For the real build:** the outline (or the
   box) shows the selection as soon as a halo opens; the handles appear only
   when Move, Rotate or Scale is picked (which also settles note 1's handles
   for the halo, without changing Edit mode itself).
   **A bolder outline** (the operator: the box is thin and hard to see, in
   Edit and Inspect alike). WebGL draws plain lines one pixel wide whatever
   width is asked, so a thicker one is drawn another way: screen-space thick
   lines (three.js's `LineSegments2`/`LineMaterial`) or a soft glow around
   the object (an outline pass). For the real build; to pick in the sketch
   or the brief's next draft.
   **A very large object's selection** (the ground plane) also takes the whole
   screen: its box is as big as the view. With note 3, big objects need their
   own way of showing they're selected: a tint or glow on the surface, or a
   marker at the point that was clicked, not a box around everything.
   **Decided** (the operator, ~18:10 PT): a right-click on the ground opens the
   ground's own halo, like any object; the world's halo already has its
   button (the planet).
   **The sky** isn't an object, so a right-click on it does nothing; fine for
   now. Later, since the sky is a world setting, it could open the sky's
   options.
5. **Halos inside halos** (~18:12–18:20 PT). The operator: halos must be able
   to spawn halos indefinitely, though nothing has second-order content yet,
   and the build should be architected for it. **Agreed for the real build
   (HL-L16, now (a) plus a first step):**
   - Every halo item is itself haloable (R13): a second-order halo is the same
     code run on an item, not a special case. It needs a way back out (H3's
     trail) and a rule for where each new ring opens, so rings don't pile up.
   - **A small default halo on every item** (Claude's idea, "a good idea, yes"):
     a right-click or long press on any item shows its name as the ring's
     label and a short note of what it does. Useful now, and it proves the
     nesting works.
   - **The name is the ring's label,** above it, as for objects, not an item
     in the ring. **The label is haloable too:** if you wonder about the name,
     its own halo can offer renaming it or where it came from.
   - **A direction for later, the operator's:** a halo could show images that
     represent the thing, alternatives to its own appearance that give context
     or clarify it. Choosing them takes some intelligence (a person or an AI),
     but once chosen they stay until someone replaces them, so the thinking is
     done once per thing. Room for them is left in the item's halo.
6. **The dimming** (~18:37 PT). While a ring is open the scrim dims the view
   only slightly (`rgba(0,0,0,0.12)` in the sketch), and it dims the object
   too, since it covers the whole view. The operator: dim the background more,
   and keep the object undimmed, so it stands out. For the real build: a
   stronger scrim with a clear "spotlight" around the object (a radial
   gradient or mask on the scrim, centred on the object's on-screen box and
   following it, as the ring does); with note 3, a big object's spotlight sits
   around the point that was clicked.

## 12. As built (2026-12-12, evening PT, at `d1fe268`)
**Commits on `claude/halos-2` after the brief:** the model and presses
(`c37e03a`), the object halo and the rest of the page (`e7c587e`; the pinned
source shapes kept, `8144890`; `99a4677`), the browser check (`b94facb`), the
small fixes (`ca9a2dc`, `0d87c0c`), **R24 as its own pair** (`b492307` the rule, both copies,
vectors, `worldBounds`, the server's step 8 and the runner; `8720eb5` the
page), and halos-1's check updated for the mark (`d1fe268`). Leaving R24 out
(HL-L20) means reverting those two commits only.

**Files:** `halo-model.js` (`objectItems`, `itemLabel`, `itemHalo`,
`ringLayout`); `halo-press.js` (new); `object-halo.js` (new);
`thick-outline.js` (new); `halo-view.js` (the figure icon, the mark, item-halo
data); `app.js` (wiring, R16's held handles, R26's outlines, R19 Go near, R21,
the three fixes); `index.html` (CSS); `packages/som/src/world-bounds.js`
(new); both reach copies, `runner.js`, `session.js` step 8,
`activate-click.js`; the sketch (`object-halo-proto.js`) removed.

**Decisions made while building (for the operator to see):**
- **R24 never reaches less than today:** in reach when within 10 m of the
  origin (today's rule) **or** within 10 × the radius of the stored geometry's
  bounding-sphere centre, capped at 100 m. So no object loses reach.
- **The host's own click** (the runner) uses the same reach, through an
  injected `bounds`, as `position` already is (AC-L3 (a)).
- **"Looks small"** is measured on what is drawn (a Model's geometry
  included); **"out of reach"** on what is stored, as the server measures.
- **Go near** stops within 9 m of the object's centre, so a tap works after.
- **The thick outline** copies the `BoxHelper`'s edges each frame; the
  `BoxHelper` is kept (hidden) as the measure, so the W2 guard and the harness's
  outline checks read the same box as before. It applies on the classic page
  too (the operator asked for it in Edit and Inspect alike).
- **A drop while connected** opens the file in place of the disconnect's own
  static reload (H1's S2 race closed by construction).
- **Go back after a failed Connect** is a ninth connect site, through the one
  path (`signin-sync.test.js` counts nine).
- **R21** listens on the window: the document's three keydown listeners are
  pinned by `edit-key-wiring.test.js`.

**Checks:**
- **Unit:** the app suite 1,986 pass, 1 skipped; `@atrium/behaviors` 269
  pass (with R24's vectors and the host's reach); `@atrium/som` 296 pass; the
  server's `activate.test.js` and `behavior-leaf.test.js` 57 pass, with a new
  case: a 5 m-radius sign in reach at 45 m and refused at 55 m, a 50 m-radius
  dome in reach at 95 m and refused past the 100 m cap, a small switch at 11 m
  refused.
- **Browser (`checks/halos-2/h2.py`, 36 checks)** all pass at 1280 × 800,
  390 × 844 and 844 × 390 with touch; **`fixes.py`** passes (§6.2, §6.3; §6.1
  needs accounts, by hand at DEV).
- **Regression:** halos-1's `h1.py` passes at desktop (74) and landscape
  (71) on `authserver.mjs`; `touch-nav/tn.py` 59 pass; `selection-parts`
  c1, c3, c5 pass; `scripting-4a/sel3.py` printed its usual table with no page
  errors (not compared to a baseline here).

**The fresh-agent check** found 2 must-fix, 7 should-fix and 3 nits; all
fixed at `07853ab` (`REVIEW-halos-2-fresh.md`). Two change the build's
decisions above: the stored bounds now skip external models on the page (as
the server never has them), and come from accessor min/max, measured only
after the 10 m from the origin fails.

**Not yet:** the outside review (HL-L0), the operator's look at DEV.

## 13. The operator's DEV look, and the outside review (2026-12-12, ~20:25 PT)

Built into H2 itself, one build before MAIN (the operator, voice, ~20:25 PT).
The outside review is Claude Duet's, of R24 at `8443b75`: no must-fix
(`REVIEW-halos-2-reach-duet.md`).

### 13.1 The outline stays (the operator's DEV note)
**Seen on DEV:** after a right-click the pink box stays on some objects and
not on others. For some it shows while the button is held and goes when it
is let go. **Why:** R26 hid a big object's outline while its ring was open,
and "big" was measured on screen (a box more than about 230 px across), so a
medium object near you counted. The ring opens on the release, so the box
went then.

**R26 amended.** The outline is drawn while a ring is open, for every object,
**unless its box covers the whole view** (on screen it reaches past all four
edges, or part of it is behind the camera): the ground seen from on it, a
room you're inside. The maximum ring (R25's big object) is unchanged.

### 13.2 The object lights up, not a circle (the operator's DEV note)
**The operator:** the halo's items act on the whole object, not on the point
that was clicked, so the object itself should stay bright, not a circle.

**R26 amended.** While a ring is open, the view outside **the object's own
shape** is dimmed (about 45 %, as before); the object stays at full
brightness. **The whole shape**, even where something stands in front of it
(the operator, ~20:24 PT: a pillar before a statue is lit in the statue's
shape), since the halo acts on the whole object. The selection outline is
drawn over the dimming, at full brightness. It follows the object, and holds
under an item's halo (R27). The ground's halo lights the ground.

- **How:** after each frame, the object's meshes mark the stencil buffer (no
  colour, no depth test), and one quad over the view dims where they didn't.
  The outline is drawn again on top. The renderer is made with a stencil
  buffer (`Stage`'s new `stencil` option; three.js 0.163 has none by
  default).
- **The page's other layers** over the view (name labels and the like) are
  dimmed as before, by CSS, not by the quad.
- **Fallback:** with no stencil buffer, or an object with nothing drawn (an
  empty group), the soft circle as before.
- **The classic page** has no ring, so it is unchanged (R23).

### 13.3 The outside review (Duet), what is done
| ID | Done |
| --- | --- |
| S-1 | `worldBounds` carries the parent's matrix down the walk (O(nodes)), and gives up past **4,096 nodes** (null: the plain 10 m), on both sides alike. On the server, a measure costs a token from a **per-world measure bucket** (20/s, burst 20) spent whatever the answer; an empty bucket answers `RATE_LIMITED`. No cache (the bucket bounds the cost). |
| S-2 | Go near and "out of reach" measure the behaviour node (`activateClickTarget(node) ?? node`), as the server does; "looks small" and the framing keep the drawn object. |
| S-3 | New vectors pin "from the centre" and the 10 m floor around it (origin far, geometry near; an offset object refused at 10.1 m; exactly 10 m and 100 m; a zero box; NaN, Infinity, 1e308), run against both copies; a server case with a group whose mesh sits away from its origin; `world-bounds.test.js` with a rotation, nesting, a mixed stored and external subtree, a replaced array and the budget. |
| S-4 | Step 8 skips a file world's ingested models (`world.externalNodes`), as the page does. |
| N-2 | `Math.hypot` in both copies, with a vector. |
| N-5 | `worldBounds` catches: a bad mesh is the plain 10 m on both sides. |
| N-1, N-3, N-4 | Accepted for H2, as notes: a sparse group's centre can be empty space; Go near aims at the stored centre only; skins, morphs and instancing are measured at rest. All owner-built content; none extends reach past the cap. |

### 13.4 The fresh check of §13 (Claude Duet, ~21:28 PT), what is done
At `2f8c621`; no must-fix (`REVIEW-halos-2-s13-duet.md`). Fixed at the next commit:

| ID | Done |
| --- | --- |
| S-1 | The node budget is spent before a child's matrix is built: a group of 100,000 children costs no more than the budget. A test counts the matrices built. |
| S-2 | The mask pass renders the object alone (the object as the render root, its meshes' materials swapped and put back), so the scene's lights and render state are untouched, and only the object is walked. |
| S-3 | One mask per source material, carrying its `map`, `alphaMap`, `alphaTest` (a blended texture cut at 0.5) and `side`: leaves and fences mark their own shape. |
| S-4 | Go near frames from the part the halo is on again, and only limits the landing point to the behaviour node's reach (`go-near.js`, tested with the review's kiosk: in front of the panel at 8.05 m, not inside the kiosk). |
| N-1 | The covers test clips the box at the near plane in view space before projecting, and counts corners past the far plane: a wall beside you running behind you keeps its outline (checked in the browser). |
| N-2 | A ring that reopens at once keeps its spotlight: no frame of the old scrim. |
| N-4 | A hidden ancestor: nothing is lit, so the circle. |
| N-5 | The page's other layers are darkened with `filter: brightness(0.55)`, not made see-through (none of them holds a fixed-position element). |
| N-6 | The bucket test's title says the measure bucket is spent. A per-session measure allowance and a notice on `RATE_LIMITED` are left for later: honest pages pre-check reach. |
| N-3 | Accepted: a moving object's dimmed outline trails the bright one by a frame (the outline always lagged a frame). |
