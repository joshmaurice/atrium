# Pre-brief: object sections (round "object-sections", OS)

**Draft 0.1, 2026-12-14 ~23:45 PT.** For branch `claude/object-sections`, from
`claude/halo-groups` at `1591fbf` (`main` at `09ad42b` plus one notes-only commit).
Read with `PREBRIEF-halo-groups.md` and `NOTES-2026-12-13-halo-groups-and-agenda.md`.

## 1. What this round is
The parts of an object's Details panel become items on its ring, one step at a
time. halo-groups set the grammar (one halo per item; pure groups with a mark);
this round uses it for Behaviour, Animation and Destination, and gathers the
grouping items so the ring doesn't grow with them.

## 2. What exists (by reading, at `1591fbf`)
- **The Edit ring** (`halo-model.js` `objectItems`): Arrange (a group),
  Duplicate, Copy, Group, Ungroup, Go inside, Hide or Show, Use, Details, Go
  near, Delete. 7 items for a plain object, up to 11.
- **Visibility is already done:** Hide / Show.
- **Go inside** does what a double-click does: it selects the part under the
  point where the ring was opened, or the group's first part if there is none
  there. It is on the Inspect ring too.
- **The way back out** isn't on the ring. It is the selection path at the top
  of the panel (`renderPath`, `wireCrumbs`).
- **Behaviour** (`behavior-form.js`): template, settings, Enabled, Save,
  Remove, Import a graph, a log. **Animation** (`model-animation-panel.js`):
  clip, Loop, Play, Stop.
- **Destination:** `teleporter-form.js` only ADDS a teleporter. The panel has no
  field to change an existing one's destination. The server's rules already
  accept that change (`send-policy.js`, `TELEPORTER_LEAF`).
- **Icons** are text characters (`it.icon`, written as `textContent`).

## 3. Decided by the operator (2026-12-14, 23:24–23:37 PT)
- **OS-D1.** Something with one action is a plain item; several actions make a
  group. Hide / Show stays a plain item.
- **OS-D2.** A **Grouping** item holds Group, Ungroup, **Go in** and **Go out**.
  The last two only select, but they are about object groups, so they belong.
- **OS-D3.** The names are **Go in** and **Go out** (Go in replaces Go inside).
- **OS-D4.** Their icons: a small shape inside a larger one (circles or
  squares), with arrows from the outer to the inner for Go in, and from the
  inner to the outer for Go out.

## 4. To decide (recommendations first)
**OS-L1. Which icon drawing.** `sketches/object-sections-go-in-out.svg`:
(A) circles, four arrows; (B) squares, four arrows; (C) squares, one arrow.
**Recommended: C.** It is the clearest at the ring's real size, and four arrows
can read as "resize". Squares also match Group and Ungroup (▣ ▢), and circles
are already the group mark.

**OS-L2. When only one Grouping item applies.** A plain object that isn't in a
group can only be put in one. **Recommended:** show that one item (Group)
directly on the ring in Grouping's place, with no group around it, as OS-D1
suggests. The alternative is to always show Grouping, so the spot never changes
meaning, at the cost of an extra tap. The same rule covers the Inspect ring,
where only Go in and Go out can apply.

**OS-L3. What's in Behaviour.** **Recommended:** with one: On / Off (one item
that switches, like Hide / Show), Settings…, Import a graph…, Remove. With none:
Add… and Import a graph…. Settings and the log stay in a panel.

**OS-L4. What's in Animation.** **Recommended:** Play / Stop (one item that
switches), Loop, Choose clip…. Only on models that have clips.

**OS-L5. Destination….** **Recommended:** a plain item, on teleporters only. It
opens the world list and address field the New teleporter form uses, filled with
the current destination. Undo must cover it (to check).

**OS-L6. What stays in Details.** **Recommended:** everything, for now; the ring
is a second way in, so nothing is lost if an item turns out wrong. A later round
can trim the panel.

## 5. The ring after this round (Edit)
| Object | Now | After | After, without Grouping |
| --- | --- | --- | --- |
| Plain object | 7 | 8 | 8 |
| Animated model | 7 | 9 | 9 |
| A group, top level | 9 | 8 | 10 |
| Everything at once | 11 | 12 | 15 |

Use and Go near are left out of the first three rows; each adds one when it
applies. Grouping's four items fit the existing fan (about 180° of the 200°
allowed), so the layout code should not need to change.

## 6. Rules (to firm up once §4 is decided)
- **OS1** Grouping = Group, Ungroup, Go in, Go out, each only when it applies
  (OS-D2, OS-L2).
- **OS2** Go in is today's Go inside, renamed. Go out selects the object's direct
  parent, only when it has one, with the breadcrumb's own checks (a duplicated
  name is refused). Both in Edit and Inspect; the ring redraws on the new
  selection.
- **OS3** An item's icon may be a drawing as well as a character; drawings come
  from our own fixed set, never from a world's data.
- **OS4** Behaviour and Animation act through the panel's own code
  (`setEnabled`, `remove`, `play`, `stop`, `setLoop`), as the other items do; no
  second way to write.
- **OS5** Destination… (OS-L5).

## 7. What doesn't change
Arrange, the corner halos, double-click, the selection path, and what Behaviour
and Animation do. No server or protocol change is expected.

## 8. Order of work, cheapest first
1. Grouping, Go in, Go out and the icons.
2. Animation, then Behaviour.
3. Destination…, in its own commits so it can be dropped.

Each step can stop and release on its own if credits run short. No separate
sketch page is needed: the layout is halo-groups'. Then Claude's browser checks,
Claude Duet's fresh check, and DEV, MAIN and PROD by the operator.
