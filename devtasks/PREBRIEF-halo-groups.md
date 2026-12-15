# Pre-brief: halo groups (round "halo-groups", HG)

**Draft 0.2, 2026-12-13 ~20:05 PT: recommendations accepted; the sketch is up.** Branch `claude/halo-groups`, from `main`
at `258b34e` (reconnect, released). The operator chose this round (~19:25 PT)
after asking for the big picture first. The thinking behind it is in
`NOTES-2026-12-13-halo-groups-and-agenda.md` §1–4.

## 1. Why this round, and why now
- **The aim (the operator):** Atrium re-engineers the internet's human
  interface. Halo rules are basic rules of that interface, so they should
  read the same everywhere and work alike on a laptop, a phone and, later, a
  headset.
- **The next items will crowd the ring.** The object's own sections
  (Behaviour, Animation, Destination…), an Edit mode switch, avatar halos.
  The Edit ring already holds up to 13 items. Groups are what keep rings
  readable, so they come first, and the later items follow their pattern.
- **This round sets the grammar; it doesn't fill the rings.** One group,
  **Arrange** (Move, Rotate, Scale), proves the mechanism. Other groups and
  the object's sections come in later rounds.

## 2. What exists (by reading, `main` at `258b34e`)
- `halo-model.js` `objectItems(s)`: a flat list of `{ id, icon, label, title,
  kind }` per mode. `kind` is `'run'` (does a thing) or `'sheet'` (opens a
  panel; shown with "…" and a small mark).
- `object-halo.js` `build()`: one button per item on the object's ring. A tap
  runs it (`deps.run(id)`). A right-click or long press on any item opens
  **its halo** (R27, `openCardFor`): a small card with its name, its note and
  its own items (only the object's label has one: Rename). Halos nest: each
  card can open another, and a tap outside steps back one level.
- `itemHalo(item)` already returns `{ label, note, items }`: the same shape as
  every halo, "so a later round can give an item a full ring of its own"
  (halos-2 R27). This round is that later round, for groups.

## 3. The decisions
Recommendations first; the operator decides.

**HG-L1. The rule (from the operator's thinking, ~18:00–18:40 PT).**
**Recommended**, as discussed:
- Every item has **one halo**: its name, its note, and the items it holds
  (none, one or several; it looks and works the same either way).
- **An item with its own action:** a tap or click **uses it**; a right-click
  or long press **opens its halo**.
- **A pure group** has no action of its own, so a tap and a right-click both
  **open its halo**.
- The items inside a group follow the same rule (halos nest).

**HG-L2. What a group's halo looks like.**
(a) **Recommended:** a **small ring around the group's item**: Arrange stays
where it is, its name as the label, and Move, Rotate and Scale appear around
it. The object's ring dims behind it, as it does under an item's card now.
A tap outside, or Escape, steps back to the object's ring. This is the
operator's picture (~18:05 PT).
(b) The group's items take the object ring's place, around the object, with a
Back item.
(c) The card, as an item's halo is now, listing its items.

**HG-L3. What's in Arrange, and where it sits.** **Recommended:** Move,
Rotate and Scale, in Edit mode, where Move was (top of the ring). The Edit
ring goes from up to 13 items to up to 11. Nothing else is grouped yet.

**HG-L4. After you use Move from inside Arrange.** **Recommended:** exactly
as Move does now from the ring (the ring closes and the handles take over).
The next right-click opens the object's ring as usual, not Arrange's.

**HG-L5. The group mark (the operator, ~18:30 PT).** Only pure groups get it.
A bold, fixed shape, the same on every group, not a count of its items,
around the button's rim with the icon still in the middle. **Recommended:**
the sketch tries **three**, and the operator picks by eye:
1. **spokes ending in round knobs** (a simplified coronavirus drawing);
2. **a ring of small circles** around the item (a mini halo);
3. **a bold outer ring.**

**HG-L6. Contents and layout apart (the operator).** **Recommended:**
- **Contents:** `objectItems` returns a **tree**. A group is an item with
  `items` and no action. The ring and the card don't know what's in them.
- **Layout:** how a group's halo opens (HG-L2) is one function of the halo
  code. Another layout can replace it without touching the contents.
- **Configurable by the user later**, not this round: no settings yet, but
  nothing that would stop them.

**HG-L7. The keyboard (R21).** **Recommended:** Enter or Space on a group
opens its halo; on any other item it uses it, as now. The context-menu key or
Shift+F10 opens an item's halo. Escape steps back one level.

**HG-L8. Labels that shrink with distance (ride-along, optional).** The names
over other avatars and teleporters keep one size at any distance, so they
crowd the screen from far off (the operator, ~08:12 PT). It's a small change
in `LabelOverlay.js` and `pad-labels.js`. **Recommended:** include it, in
its own commits so it can be dropped. Full size up close, shrinking with
distance to about half, then fading out far away.

**HG-L9. The sketch first.** **Recommended:** yes. A throwaway page with the
Edit ring, Arrange opening its small ring (HG-L2 a, with b beside it for
comparison), and the three marks (HG-L5) on a few items, at desktop and phone
sizes. The operator picks before the real build.

## 4. What doesn't change
- Every other item, the Inspect ring, the corner halos (planet, figure), and
  the item cards for items that aren't groups.
- What Move, Rotate and Scale do.
- Nothing on the server or in the protocol.

## 5. Rules (to be firmed up once the decisions are made)
- **HG1** One halo per item; a tap uses an item with an action; a right-click
  or long press opens its halo; a pure group's tap opens its halo (HG-L1).
- **HG2** A group's halo is a small ring around its item; the ring behind it
  dims; a tap outside or Escape steps back (HG-L2 a).
- **HG3** Arrange = Move, Rotate, Scale, in Edit mode (HG-L3, HG-L4).
- **HG4** Pure groups carry the chosen mark (HG-L5).
- **HG5** Contents are a tree from `halo-model.js`; the layout is separate
  and replaceable (HG-L6).
- **HG6** The keyboard as HG-L7.
- **HG7** (optional) Labels shrink and fade with distance (HG-L8).

## 6. Decided, and the sketch (~20:00 PT)
**The recommendations HG-L1 to HG-L9 are accepted** (the operator, by voice,
~20:00 PT). HG-L2 (the layout) and HG-L5 (the mark) are for the sketch to
settle.

**The sketch** (HG-L9) is a standalone page, not the real page behind a flag
as in halos-2: it is about looks (the layout and the mark), and a standalone
page reaches the operator's phone at once, with no DEV deploy.
`devtasks/sketches/halo-groups-sketch.html`, published privately at
https://claude.ai/artifact/C6vWQ1nk4irHopVubMc8u2 . It has the Edit ring
(Arrange first, then Duplicate, Copy, Group, Hide, Use, Details…, Go near,
Delete) around a crate, with switches for the layout (a small ring, or
replacing the ring) and the mark (spokes, circles, a bold ring), and the
three marks side by side under it. Tap, right-click and long press behave as
HG-L1; Esc and a tap outside step back.

**Found while making it:**
- An open group shows its real items, so its mark steps aside while it is
  open: the spokes otherwise ran into its label and its items.
- Arrange needs its own icon (it had Move's). The sketch uses ◈.

Checked at 390 × 844 with touch and at 1100 × 800: opening Arrange, using
Rotate from it (the ring closes), the replacing layout with Back, an item's
card on right-click, no page errors.

## 7. The sketch's answers (the operator, ~20:12 PT)
- **HG-L2: (a), the small ring** around the group's item, not replacing the
  object's ring.
- **HG-L5: the ring of small circles.**
- **The mark stays on an open group** (in place of the sketch's "steps
  aside"): its items sit a little further out, and a slight overlap with the
  mark is fine.
- **Where the group's items go:** a few fan out away from the object (as in
  the sketch, above Arrange). More than fit that way **surround the group's
  item** completely: the object's ring is dimmed then, so covering it doesn't
  matter.

**So the rules read:**
- **HG2** A group's halo is a small ring around its item, its label beside
  it. The items fan out away from the object while they fit in an arc of
  about 200°, and otherwise go all around. The object's ring dims behind it;
  a tap outside or Escape steps back.
- **HG4** Pure groups carry a ring of small circles, open or not.

## 8. As built (2026-12-13 ~21:00 PT)
- **`halo-model.js`:** `objectItems` returns a tree. In Edit mode,
  **Arrange** (◈, `kind: 'group'`) holds Move, Rotate and Scale, first on the
  ring. Also new: `groupItem`, `isGroupItem` (app.js already says `isGroup`
  for an object with parts), `flatItems`, and `groupRingLayout` (HG2: a fan
  away from the ring's centre while it fits in 200°, otherwise all around,
  far enough out to clear the item and its mark). `itemHalo(group)` holds its
  items.
- **`object-halo.js`:** `itemButton` draws any item; a group carries the mark
  (8 small circles, `.ohalo-mark`), `aria-haspopup`, and "Arrange (3 more)"
  as its name, with no "…". A tap on a group, and a right-click or long press
  on it (through `openCardFor`), opens `openGroup`: a lit copy of the group's
  item with its mark, its label on the object's side, and its items around
  it. That is one more level of the halo's stack (`pushLevel`, shared with
  the cards), so a tap outside, Escape, or a tap on the lit item steps back.
  Using an item from inside a group goes through the same `useItem` as the
  ring (Move, Rotate, Scale close the halo, HG-L4); an item inside has its
  own card on a right-click or long press.
- **HG7 (its own commit, `label-distance.js`):** a name label is full size to
  8 m from the camera, then shrinks with distance to half size, fades from
  40 m and is hidden from 60 m. `LabelOverlay.update` applies it, so both
  avatar names and pad names follow it.
- **Checks:** the app suite 2,057 (1 skipped), including the model's tree, the
  group's halo and the small ring's layout (fan, no overlaps at 2–12 items,
  all around past the fan, facing away), and `label-distance.test.js`. The
  new browser check, `halo-groups/hg.py`, passes at desktop, phone and
  landscape. It covers the ring, the mark, opening by tap, right-click and
  long press, the geometry, stepping back, Escape, the card from inside,
  Rotate from inside, the keyboard, and a peer's label at 3, 12 and 90 m.
  `halos-2/h2.py` (now reaching Move through Arrange) passes at all three;
  `s13.py`, `fixes.py`, `touch-nav/tn.py` (58), `reconnect/rc.py`, halos-1's
  `h1.py` (74) and `signin-sync/c.py` (22) pass. Nothing on the server
  changed.

## 9. The fresh check (Claude Duet, ~20:54 PT), what is done
At `faf0de1`: 1 must-fix, 4 should-fix, 7 nits (`REVIEW-halo-groups-duet.md`).
The rule (HG1) held.

| ID | Done |
| --- | --- |
| M-1 | `groupRingLayout` takes the view: a fan that would cross an edge turns inward, the nearest turn first (5° steps), and an all-around ring or a fan that fits no way is pulled inside the edges; the label too. Model tests use the review's case (Arrange 37 px from the top of 1280 × 800) and phone portrait; `hg.py` pitches the view until the object is high (y 79–170 px), opens Arrange, finds all three items on screen and taps Rotate. |
| S-1 | A group's level keeps its item, its buttons and its centre, and `place()` lays it out again every frame from where its item is now; `hg.py` turns the view (a phone rotated; 1000 × 700 on desktop) with the group open, and finds the lit item on the ring's Arrange and its items on screen. |
| S-2 | Shift+F10 or the menu key on a halo item opens that item's own halo (`openHaloOf`), not the selection's ring; checked on Rotate inside Arrange. |
| S-3 | `follow()` compares the whole tree (`flatItems`); an item's card is built from the item itself, so an item with an action that holds items shows them (`itemHalo` gives any item's items); a group inside a group fans away from its parent's centre. |
| S-4 | The missing cases are in `hg.py`: high in the view, a resize with the group open, Shift+F10, a tap on the lit Arrange, focus back on the item a card came from, and what a check reads after stepping back. |
| N-1 | `aria-expanded` on the ring's Arrange (true while open), "Arrange, 3 items", and the lit copy named "Close Arrange"; `aria-haspopup` dropped. |
| N-2 | The mark is part of the button's hit area: a press on it opens the group (checked). |
| N-3 | The small ring, the cards and their catchers are in the reduced-motion rule. |
| N-4 | Each level keeps what checks read (`setRecord`), and stepping back restores the level below's whole record. |
| N-5 | Labels shrink to 0.75 at the least (9 px), not 0.5. |
| N-6 | **Decided by the operator (~22:29 PT):** pad labels get smaller with distance like anything in the scene, but half as quickly (size as √(8 m / d)), with no minimum size and no fade; unreadable far away is fine. Hidden once under a quarter of full size (beyond about 128 m). Names keep the review's 0.75 minimum and fade at 40–60 m. |
| N-7 | A label's transform and opacity are written only when they change. |

**Checks after the fixes:** the app suite 2,070 (1 skipped); `hg.py` at
desktop, phone and landscape; `h2.py` (desktop, phone), `s13.py`, `fixes.py`,
`tn.py` (58), `rc.py`, `h1.py` (74) and `c.py` (22): all pass.

## 10. On DEV (the operator, ~22:30 PT)
- **Both buttons alike on an open group:** a left-click on the open Arrange
  closed its small ring, a right-click did nothing. Now a right-click or a
  long press on it closes it too, as a tap does (`hg.py` checks it at all
  three sizes).
- **No text selection on a long press (2026-12-14 ~06:40 PT, on DEV at
  `b00080d`):** Chrome on Android drew its text-selection handles beside the
  ring after a long press. Nothing over the 3D view can be selected now except
  the world's address, the panels and the fields to type in; while a halo is
  open or a long press is under way no selection starts, and any is cleared
  when the press opens a halo (`hg.py` 4b, at all three sizes).
- **Teleporter labels "stop shrinking":** seen on `b00080d`, which still had
  the names' rule for pads (down to ¾, then a fade at 80–120 m). The half-rate
  rule with no minimum is `2b32df7`, not yet on DEV.

## 11. Accepted and released (the operator, 2026-12-14 ~23:00 PT)
- Accepted on DEV at `09ad42b` (the long-press selection fix on top of `dfaf5e0`)
  and released: DEV, MAIN and PROD at `09ad42b`, release state COMPLETE, both
  healths ok.
- On the way: the morning's DEV deploy of `09ad42b` was cut off before its
  health checks (marker `HEALTHY=0`, phase pre-commit), which left the record at
  `b00080d` and refused the next gate. `atrium-deploy recover` rolled DEV back to
  `b00080d`, and a fresh `atrium-deploy-gate "dev 09ad42b…"` ran to the end
  before the MAIN and PROD approvals. Lesson: keep the terminal open until
  `DEV DEPLOY SUCCESS`, and if a gate refuses with "an interrupted DEV deploy is
  recorded", run `atrium-deploy recover` (it rolls back unless the deploy had
  passed health), then deploy again.
