# Pre-brief: object sections (round "object-sections", OS)

**Draft 1.9, 2026-12-17: step 5, parts 2 and 3 (§30 to §36), is released on DEV, MAIN and PROD at `bfce00b`. That was the last step:
the round is done.** Draft 1.4:
step 5, part 1, Add in the planet's halo (§27 to §29), released on DEV, MAIN and PROD at `9304990`. Draft 1.2: step 4, Destination (§23 to §25), released on DEV, MAIN and PROD at `224ae71`. Draft 1.0: Behaviour, step 3's other half
(§18 to §21), released on DEV, MAIN and PROD at `efccd8d`. Draft 0.8: Animation, its first half (§15 to §17), released on DEV, MAIN and PROD at `1bd5672`.
Draft 0.7: steps 1 and 2 and Add to released at
`a52c6ab`. Draft 0.6: steps 1 (Grouping, §9) and 2 (the number box, §10) and Add to (OS-D6, §11) are built, and Claude Duet's findings fixed (§12, §13). Draft 0.3: the operator accepts OS-L1 (C), OS-L2 and the rest. Draft 0.2 (the operator's notes on 0.1: Details, the number box, snapping, scaling all three). For branch `claude/object-sections`, from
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
  of the panel (`renderPath`, `wireCrumbs`), or, with a keyboard, Escape
  (`escapeTarget`, selection-parts T15). A phone has only the path.
- **Behaviour** (`behavior-form.js`): template, settings, Enabled, Save,
  Remove, Import a graph, a log. **Animation** (`model-animation-panel.js`):
  clip, Loop, Play, Stop.
- **Destination:** `teleporter-form.js` only ADDS a teleporter. The panel has no
  field to change an existing one's destination. The server's rules already
  accept that change (`send-policy.js`, `TELEPORTER_LEAF`).
- **Details opens the whole Edit panel**, not only the object's part: Add (cube …
  Library), the sky, empty groups and Paste are in it too. The panel shows when
  Edit is turned on; opening a ring hides it, and only Details… (or leaving and
  re-entering Edit) brings it back.
- **Snapping** (`applySnaps`): Grid 0.25 m, 15° and Scale 0.1 make the HANDLES
  move in steps. All are off by default. Typed numbers are not snapped. The
  operator never knew what the boxes did.
- **Scaling all three at once exists:** the small white cube at the centre of the
  Scale handles (three r163, axis `XYZ`). It is small and nothing explains it.
  With Scale 0.1 on, each axis is rounded on its own, so an object whose three
  scales differ can lose its proportions.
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

- **OS-D5 (2026-12-15 00:06 PT).** Choosing Move, Rotate or Scale opens a small
  **number box** on the screen with that one's three numbers, and an ✕ in its
  corner to close it when it's in the way.
- **OS-D6 (2026-12-15 01:00–01:02 PT).** The panel's **Move to…** belongs in
  Grouping too, and is called **Add to** there (§11).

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

**OS-L6. Details leaves the object's ring (the operator's doubt about keeping it,
00:06 PT).** **Recommended:** yes, as this round's LAST step, once everything in it
has another home:
| In the panel now | New home |
| --- | --- |
| Position, Rotation, Scale, snapping, World / Local | the number box (OS-L7) |
| Name | Rename, on the ring's label (it exists; it must stop needing the panel) |
| Credit, model address and status | the ring label's card |
| Move to… (a group) | Grouping, as Add to (OS-D6) |
| Behaviour, its log; Animation; Destination | their own items |
| Add, sky, empty groups, Paste | not about the object: an **Add…** item in the world's halo while editing, opening what's left of the panel |

**OS-L7. The number box.** **Recommended:**
- at an edge of the view, clear of the object and of the touch stick;
- the numbers follow the handles live, and typing one moves the object;
- one **Snap** switch, in plain words for the one you chose ("Snap to 0.25 m",
  "Snap to 15°", "Snap to 0.1"); World / Local on Move and Rotate;
- on Scale, a **Keep proportions** switch, on by default: changing one number
  scales all three by the same ratio. Off: each on its own;
- ✕ closes it until Move, Rotate or Scale is next chosen.

**OS-L8. The all-three Scale handle.** **Recommended:** make the centre cube bigger
and easier to touch, and keep proportions when Scale snapping is on.

## 5. The ring after this round (Edit)
| Object | Now | After | After, without Grouping |
| --- | --- | --- | --- |
| Plain object | 7 | 7 | 7 |
| Animated model | 7 | 8 | 8 |
| A group, top level | 9 | 7 | 9 |
| Everything at once | 11 | 11 | 14 |

Counted with Details gone (OS-L6). Use and Go near are left out of the first three rows; each adds one when it
applies. Grouping's items (Group, Ungroup, Go in, Go out) fit the existing fan (about 180° of the
200° allowed); with Move to… as a fifth it goes all around, which the layout
already does.

## 6. Rules (to firm up once §4 is decided)
- **OS1** Grouping = Group, Add to, Ungroup, Go in, Go out, each only when it applies
  (OS-D2, OS-D6, OS-L2).
- **OS2** Go in is today's Go inside, renamed. Go out selects the object's direct
  parent, only when it has one, by Escape's own rule (`escapeTarget`: left out when another
  node shares the parent's name). Both in Edit and Inspect; the ring redraws on the new
  selection.
- **OS3** An item's icon may be a drawing as well as a character; drawings come
  from our own fixed set, never from a world's data.
- **OS4** Behaviour and Animation act through the panel's own code
  (`setEnabled`, `remove`, `play`, `stop`, `setLoop`), as the other items do; no
  second way to write.
- **OS5** Destination… (OS-L5).
- **OS6** The number box writes through the panel's own path (`commitVectorField`),
  so Undo and the checks are unchanged (OS-D5, OS-L7).

## 7. What doesn't change
Arrange, the corner halos, double-click, the selection path, and what Behaviour
and Animation do. No server or protocol change is expected.

## 8. Order of work, cheapest first
1. Grouping, Go in, Go out and the icons.
2. The number box, snapping and the Scale handle.
3. Animation, then Behaviour.
4. Destination….
5. Details off the ring, with Add… in the world's halo, and a panel of its own for Behaviour (§19).

Each step can stop and release on its own if credits run short. No separate
sketch page is needed: the layout is halo-groups'. Then Claude's browser checks,
Claude Duet's fresh check, and DEV, MAIN and PROD by the operator.

## 9. Step 1 built: Grouping (2026-12-15, ~00:40 PT)
**Accepted by the operator (00:13 PT):** OS-L1 (C), OS-L2 (a lone item on the ring
itself), the rest of the brief, and starting with Grouping.
- `halo-model.js`: `groupingItems` (OS1, OS-L2); `go-in` and `go-out` replace `inside`;
  `canGoOut` in the state.
- `object-halo.js`: `DRAWINGS`, a fixed set of icon drawings (OS3). Grouping has one
  too: four small squares in a frame (Claude's choice, for the operator to judge).
- `app.js`: Go out is Escape's own rule (OS2).
- **In Inspect** a visitor gets Go in or Go out on the ring, or Grouping when both
  apply.
- **Checked:** client tests 2,074 passed, 1 skipped; the new
  `checks/object-sections/os1.py` (desktop, phone, landscape, and a visitor);
  `hg.py` at three sizes; `h2.py` and `s13.py` (desktop, phone); `fixes.py`.
- **Not done yet:** see §14.

## 10. Step 2 built: the number box, snapping, the Scale handle (2026-12-15, ~01:20 PT)
- **`number-box.js`** (OS-D5, OS-L7): the box, and `numberBoxSpot`, which picks an
  edge of the view clear of the page's controls first and of the object second,
  top spots first (a phone's keyboard covers the bottom). It stays put while it is
  clear.
- **When it shows:** Move, Rotate or Scale chosen from a ring opens it, and from
  then it comes and goes with the handles, so clicking another object keeps it.
  ✕ closes it until the next choice. It is never beside the Edit panel, which has
  the same numbers until step 5, and not on the classic page.
- **OS6:** typing goes through `commitVectorField`, so one number is one Undo step.
  The Snap switch IS the panel's box, and World / Local is the panel's button.
- **Keep proportions** is about typed numbers. The X, Y and Z handles still scale
  one axis each; the white cube does all three.
- **A half-typed number** is sent to the object it was typed for before the halo
  moves to another object.
- **`whole-scale.js`** (OS-L8): the centre cube is drawn 1.8 × bigger and more solid,
  and wins where it is drawn (the zone of a handle pointing at the camera lay in
  front of it). With Snap on, the largest axis lands on 0.1 and the others follow.
- **Beyond the brief, for the operator to judge:** the cube's drag is new. three
  measured it from the cube's middle, so a press there could only grow the object,
  by a jump. Now right or up grows, left or down shrinks, and 120 px doubles or
  halves. The box also says "The white cube scales all three."
- **Checked:** client tests 2,104 passed, 1 skipped (20 of them in the new `number-box.test.js`); the
  new `checks/object-sections/os2.py` (desktop, phone, landscape); `os1.py` and
  `hg.py` at three sizes; `h2.py` and `s13.py` (desktop, phone); `fixes.py`;
  selection-parts `c5.py`, `c6.py`; `tn.py`. In phone portrait `os2.py` skips the
  half-typed number (no second object in view); landscape covers it by touch.

## 11. Add to built (OS-D6, 2026-12-15, ~02:00 PT)
- **The item:** after Group in Grouping, in Edit only, when the panel's Move to list has
  anything in it. A tap opens a list over the ring; a tap outside or Escape steps back.
- **Taking it out:** an object in a group also has **No group (top level)** at the end of
  the same list (Claude's wording; the operator went ahead without picking one).
- **One way to write:** the list is the panel's own, built afresh when it opens, and a
  choice goes through the panel's own control: its checks, its question when an Undo
  would be refused, its one Undo step. The object doesn't move in the world.
- **OS-L2 follows:** in a world with a group, a plain object now has two grouping items
  (Group, Add to), so it gets Grouping and not a lone Group. The ring's count is the same.
- **Code:** `choose` on an item (`halo-model.js`), `openChoices` (`object-halo.js`),
  `haloChoices` (`app.js`). Any later item with a list (Choose clip…, OS-L4) can use it.
- **Five in Grouping near an edge** (a group inside a group): all around, they were pulled
  in on top of each other on a phone on its side. Near an edge they now fan out, turned
  inward (`groupRingLayout`); in the open they still go all around. A test puts the item
  everywhere on two phone views and a laptop's.
- **Checked:** client tests 2,107 passed, 1 skipped; the new `os3.py` at three sizes (in, out,
  Undo, a hidden group, a group that goes while the list is open, 17 groups, a name that
  looks like markup, a visitor); `os1.py` (now without the world's lamp, and with Add to)
  and `os2.py` at three sizes; `hg.py` (three sizes; it expects Grouping's mark
  too now), `h2.py`; grouping `c1.py`, `c2.py`, `c5.py`.

## 12. Claude Duet's fresh check, and what was done (2026-12-15)
`REVIEW-object-sections-duet.md`: no must-fix, 3 should-fix, 13 notes. Each was checked
against the code first; all were real.
- **S-1 fixed, and it went further than the review.** The 0.01 floor is applied again where
  every scale edit is sent (`sanitizeTransform`), so changing only the cube would not have
  helped. That older floor also made **Undo** put an object at 0.001 back at 0.01, changed
  the other axes when one was typed, and flattened a mirrored object (-1 became 0.01).
  Now: an axis an edit doesn't change is left alone; a mirrored one stays mirrored; the
  floor is 0.01, or a hundredth of what the axis is when that is small already
  (`scaleFloor`); an Undo or Redo puts back exactly what was there. Snapping doesn't pull
  an object smaller than a step up to one. Small scales show their digits. A number under
  the floor says how far it went. Move to's own refusal under 0.01 (GR8) is unchanged.
- **S-2 fixed:** `halo-message.js`, a message over the view for 6 s, whenever the panel's
  error line is out of sight and the number box isn't open (the box shows its own). Add to
  says when the group is gone or can't take the object any more.
- **S-3 fixed:** the box is placed in what can be seen (the visual viewport), moves out from
  under a keyboard while typing, and is checked again once the camera has been still for
  15 frames. It stays put unless another spot is clearer.
- **Fixed:** N-1 (`hasMoveTarget`), N-2, N-3, N-5, N-7 (it says so), N-9 (no clear place: no
  label, since the lit item says the same word), N-10 (`inert` beneath; placed again on a
  resize), N-11 (the name, then "in …"; the way out is dashed), N-12, N-13 (but not before
  exactly three digits: "1,000" is refused, not read as 1). In a group the box says
  "Measured from its group."
- **Left as they are:** N-4 (an axis that close to the camera can hardly be dragged with or
  without the cube: turn a little, or type), N-6 and N-8 (the panel's older behaviour).
- **Checked:** client tests 2,127 passed, 1 skipped; the new `os4.py` (the fixes) with
  `os1.py`, `os2.py`, `os3.py` and `hg.py` at three sizes; `h2.py`, `s13.py`, `fixes.py`;
  grouping `c1.py`, `c2.py`, `c5.py`; selection-parts `c5.py`, `c6.py`; `tn.py`. The phone
  keyboard is simulated (a smaller visual viewport): worth a try on a real phone.

## 13. Duet's second check, of the scale fix (2026-12-15)
The operator tried `5e48130` on DEV: "everything seems fine". Duet then checked only the
S-1 fix (`REVIEW-object-sections-duet.md`, second part): fixed, with three findings next to it.
- **A fixed:** every Scale handle's snapping is now in `whole-scale.js` (`axisScale`); three's
  own is off. An axis smaller than a step isn't snapped until it has grown to one.
- **B fixed:** an axis dragged by its handle stays on its side of zero.
- **C fixed:** a negative size typed on an ordinary axis is refused, with the reason, in the
  box and in the panel (which used to make it 0.01). On a mirrored axis a negative number
  is taken, and a positive one turns that axis back.
- **Notes:** (1) a zero axis from a world's file is sent as 0.000001, which the server takes;
  (2) the comment is corrected, the rule is unchanged; (3) the message has no minus sign;
  (4) left, by the rule.
- **The operator's decisions (07:25–07:44 PT):** Keep proportions stays for typed numbers only,
  since the white cube is always there for dragging; its wording stays; the cube keeps
  right / up to grow and left / down to shrink.
- **Checked:** client tests 2,133 passed, 1 skipped (among them 20,000 random edits against the
  server's own rule); `os4.py` at three sizes, now with real X handle drags, Undo and Redo;
  `os1.py`, `os2.py`, `os3.py`, `hg.py`, `h2.py`; selection-parts `c5.py`, `c6.py`.

## 14. Where it stands
- **Released:** steps 1 (Grouping) and 2 (the number box) and Add to, on PROD at `a52c6ab`
  (2026-12-15, by the operator; the host's release status says COMPLETE, with DEV, MAIN and PROD
  all there and healthy).
- **Released:** Animation (§15 to §17), on PROD at `1bd5672` (2026-12-16, by the operator, who
  accepted it on DEV with Play and Stop both always shown). The host's release status says
  COMPLETE, with DEV, MAIN and PROD all there and healthy.
- **Deploys cut off (2026-12-15):** two DEV deploys of this round stopped before their health checks,
  as one did in halo-groups (its §11). Likely the operator's terminal connection dropping (not
  proven; the host had no out-of-memory kills). `atrium-deploy recover`, then the deploy run
  detached, worked, and PROD was given the same way:
  `setsid nohup atrium-deploy-gate "dev <sha>" > /root/atrium-dev-deploy.log 2>&1 < /dev/null &`,
  then `tail -f` the log.
- **Released:** Behaviour and the Loop highlight (§18 to §21), on PROD at `efccd8d` (2026-12-16, by the
  operator, who saw both on DEV). The host's release status says COMPLETE, with DEV, MAIN and PROD all
  there and healthy.
- **Released:** step 4, Destination (§23 to §25), at `224ae71`.
- **Released:** step 5, part 1, Add (§27 to §29), at `9304990`.
- **Released:** step 5, parts 2 and 3, Behaviour's own card and Details off the ring (§30 to §36), at `bfce00b`. All five steps are out.

## 15. Step 3, first half, built: Animation (OS-L4, 2026-12-15)
*As first built. §17 changed how Play and Stop are shown: both are always there, one dimmed.*
- **On the ring**, in Edit, after Hide / Show: **Animation**, a group, only on a model that has
  clips. It holds Play or Stop, **Loop** (lit when on) and **Clip…**, which opens the list
  "Choose clip" with the current one lit. With one clip there is no Clip….
- **OS4 holds:** every item goes through the panel's own controls (`play`, `stop`, `setLoop`,
  `change`), and is there when the panel's control would be enabled. `offered()` in
  `model-animation-panel.js` is what the ring reads. No server or protocol change.
- **It stays open**, so you can pick a clip, turn Loop on and press Play in one visit, and it
  follows what happens: Play becomes Stop when the server answers, and changes back when the clip
  ends or another owner stops it. While an answer is out the items are dimmed. A refusal is
  said over the view.
- **It holds still:** a model whose parts move has an on-screen box that moves, and the ring
  follows that box (about 25 px on a small one). While Animation is open the halo stays put.
  With only the ring open it still follows, as it did before.
- **For the operator to judge (Claude's choices):**
  1. **Play and Stop are both there when a clip has played to its end:** Play starts it again, Stop
     goes back to the rest pose. The panel does the same. OS-L4 says one item that switches;
     it is one in every other case, except a saved clip that the model doesn't have.
  2. **"Clip…" on the ring, not "Choose clip…":** the longer name is cut off at the ring's size.
  3. **Choosing a clip while stopped doesn't start it,** as in the panel. While it plays, the
     new clip starts at once.
  4. The icons: a strip of film for Animation, the usual triangle, square and arrows, and a list.
- **As in the panel:** Loop and the clip chosen while stopped are remembered only until another
  object is selected, and Play and Stop are not Undo steps.
- **A lone Stop** is on the ring itself (OS-L2) for a model with no clips that was saved as
  playing: it is the only way out, and Details will go.
- **Code:** `animationItems`, `itemsKey` (`halo-model.js`); `stay` and `live` items, `refreshOpen`
  (`object-halo.js`); `haloRun`, `haloChoices` (`app.js`). Behaviour can use `stay` and `live` too.
- **Checked:** client tests 2,143 passed, 1 skipped; the new `os5.py` at three sizes (the fox's
  three clips, a one-clip model, one with moving parts, a slow answer, a refusal, a second owner,
  a visitor, the keyboard); `os1.py` to `os4.py` and `hg.py` at three sizes; `h2.py` and `s13.py`
  (desktop, phone); `fixes.py`; scripting-4a `c1.py`, `r2.py` (the panel; they print what they
  saw, with no page errors in `r2.py`).

## 16. The operator on DEV: another clip after Stop (2026-12-15)
**Found by the operator:** choose a clip, Play, Stop, Play again: a different clip plays.
- **Why:** Stop saves nothing, and with nothing saved the controls went back to the model's first
  clip. They are the panel's own controls, so Details did the same, since scripting-4b-2.
- **Fixed** in `model-animation-panel.js` (`syncChoice`): with nothing saved, the clip last shown for
  the object stays, while the model still has it. A saved value still wins, so another owner's
  choice shows as before. Selecting another object still forgets it, as §15 says.
- **A test had the bug written into it** ("V2 + F-L12 item 1" expected the first clip when nothing
  was saved). It now tests what it was for: a saved value wins over a pick.
- **Checked:** client tests 2,145 passed, 1 skipped; `os5.py` at three sizes, with these steps added
  (they fail on `e8bd88d`); scripting-4a `c1.py`, `r2.py`.

## 17. Claude Duet's fresh check of Animation, and what was done (2026-12-15)
`REVIEW-object-sections-animation-duet.md`: no must-fix, 3 should-fix, 8 nits. Each was checked
against the code first; all were real.
- **S-1 fixed, and it changes what the operator saw:** Play, Stop, Loop and Clip… are always there,
  each in its own place, and what can't be used now is dimmed. Before, Play and Stop took each
  other's place and both showed when a clip ended, which moved every item about 31 px just as it
  did. His decision stays: after a clip has ended, both can be used. With one clip there are
  three. OS-L4's "one item that switches" gives way to this. Also, no ring is drawn again while a
  mouse button or Space is down on an item, as with a finger.
- **S-2 fixed** (`syncChoice`): another owner's Play ends a clip picked here and not yet played, so the
  ring and Details name what plays, and Loop keeps it. With a write of ours out, its answer decides.
- **S-3 done:** `object-halo-refresh.test.js`, with a small stand-in for the page (no new package).
- **N-1 fixed:** the selection gone or changed closes or moves the whole halo, with a group open too.
  **N-3:** a tap on something another owner has just changed does nothing. **N-4:** only the list
  scrolls. **N-5:** the focus stays on its item when the ring is opened again. **N-6, N-7, N-8** done.
- **N-2 left as it is:** standing still even when the object really moves keeps the items easy to
  hit, and it lasts only while Animation is open.
- **Checked, all on this code:** client tests 2,159 passed, 1 skipped (eight of the new ones fail on
  `9deafe8`); `os5.py` at three sizes, with S-1, S-2 and N-1 added; `os1.py` to `os4.py` and `hg.py` at
  three sizes; `h2.py` and `s13.py` (desktop, phone); `fixes.py`; scripting-4a `c1.py`, `r2.py`.

## 18. Step 3, second half, built: Behaviour (OS-L3, 2026-12-16)
- **On the ring**, in Edit, after Hide / Show and Animation: **Behaviour**, a group, on every object.
  With one saved: **Turn off** or **Turn on**, **Settings…**, **Import…**, **Remove…**. With none:
  **Add…** and **Import…**. It stays open and follows what changes, like Animation (`live`, `stay`),
  and everything in it is dimmed while an answer is out.
- **OS4 holds:** Turn off, Turn on and Remove go through the panel's own code, and a custom graph's
  Turn on asks the panel's own question. The ring is about what is SAVED, never a pick in the panel
  that hasn't been. No server or protocol change.
- **Settings…, Add… and Import…** open the Edit panel scrolled to its Behaviour section; Import… opens
  the importer there too, and leaves it alone if it is open already, so a mapping isn't lost.
- **For the operator to judge (Claude's choices):**
  1. **"Turn off" and "Turn on", not "On / Off":** the item says what a tap does, as Hide / Show do.
  2. **Remove asks first** (a list with one answer, "Remove it"), which the panel doesn't: Undo can't bring
     a behaviour back, and on a ring a tap can land on a neighbour. If another owner changes the
     behaviour while it asks, it isn't removed, and a message says so.
  3. **"Import…", not "Import a graph…":** the longer name is cut off at the ring's size.
  4. **Settings opens the whole Edit panel**, as Details does. A panel of its own belongs with step 5.
  5. The icons: a lightning bolt, the power sign, sliders, a plus, an arrow into a tray, a bin.
- **The ring is one longer until step 5:** 8 on a plain object, 7 once Details goes (§5).
- **Fixed on the way, all older than this round:**
  - The panel's Behaviour picker ran past the panel's edge and took "Import a graph…" out of sight with it.
    The section now fits, and the button has a line of its own.
  - A refused Enabled left its button showing what was asked for and not what is saved.
  - Enabled pressed, then another object and back before the answer: the form kept the old value, and
    its next write would have been made from it.
- **Code:** `behaviorItems` (`halo-model.js`); `offered`, `turn` (`behavior-form.js`); `haloBehavior`,
  `haloShowBehavior`, `haloRun`, `haloChoices` (`app.js`); `PANELS`, six drawings (`object-halo.js`).
- **Two older checks changed:** `hg.py` expects Behaviour's group mark too; `os3.py` closes the ring before a
  long press on the crate, since with one more item the press landed on the ring.
- **Checked:** client tests 2,172 passed, 1 skipped; the new `os6.py` at three sizes (a template added, off
  and on, a slow answer, a refusal, a second owner, Remove, an imported graph and its question, a
  visitor, the keyboard); `os1.py` to `os5.py` and `hg.py` at three sizes; `h2.py` and `s13.py` (desktop,
  phone); `fixes.py`; scripting-4b-2 `f1.py`, `f1b.py`, `f2.py`, `f3.py`, `r7.py`, compared with the same on
  `1bd5672`'s code. `f1.py`, `f1b.py` and `f2.py` stop at their last part on both: the harness server answers
  500 to the lights world, so the light template wasn't checked in a browser here. A real phone and
  a real file chooser weren't tried.

## 19. The operator on DEV: Behaviour (2026-12-16)
He tried `cf32e9b`: Turn off, Settings and Remove work ("I see those working").
- **Import… and Add… seemed only to open the Edit panel.** The importer does open, but on a phone it is
  a small "Choose File" strip under the Behaviour picker, lost in the rest of the panel; and in
  portrait Add… stops a little above the section, because the panel has no further to scroll.
- **Decided: left as it is until step 5**, when Behaviour gets a panel of its own and Details goes. For
  that step: show only the Behaviour part, and let Import… open the file chooser at once.
- **Next:** Claude Duet's fresh check (`OUTSIDE-REVIEW-PROMPT-object-sections-behaviour.md`, pinned to
  `cf32e9b`), then MAIN and PROD by the operator, then step 4, Destination….

## 20. The operator on DEV: Loop didn't light until Play (2026-12-16)
- **Why:** Loop was on at once, but the page's general hover style for buttons is grey and won over the
  ring's purple. On a phone the hover stays on what was tapped last, so it showed until the next tap.
- **Fixed** in `index.html`, for everything that is lit: Loop, the open group's own item, the current one in a
  list, and Edit in the planet's halo. On a phone the hover now shows nothing on the ring.
- **`os5.py` had only read the button's state.** It now looks at the colour; it fails on `cf32e9b`.

## 21. Claude Duet's fresh check of Behaviour, and what was done (2026-12-16)
`REVIEW-object-sections-behaviour-duet.md`: no must-fix, 1 should-fix, 7 nits. Each was checked against
the code first.
- **S-1 fixed:** the form remembers every write still out, with the object it is for (`out`, `busy` in
  `behavior-form.js`), and so does the importer. While one is, that object's Behaviour items and the
  panel's Enabled are dimmed, and neither can write, wherever the owner has been meanwhile. Other
  objects aren't held up. An answer, a lost one or a new connection lets it go. **N-3** is the same fix.
- **N-1 fixed:** what is picked in the panel and not saved is still there after Turn off or Turn on, "None" too.
- **N-2 fixed:** a Save that landed is no longer called cancelled. A test had that written into it; it now
  uses a refused one. A refusal that comes back after another object and back is said.
- **N-4 fixed:** "Left off." over the view.
- **N-5 left as it is:** the page gets no messages while the browser's question is open, so there is
  nothing new to compare with when it closes. Two owners changing one behaviour at the same
  moment still end with the last write, as everywhere else.
- **N-6 left as it is:** about 2 px past the edge on a view 270 px high, with all eleven items. Step 5 takes
  one off; to look at again there.
- **N-7** was fixed with §20.
- **Checked, all on this code:** client tests 2,182 passed, 1 skipped; `os6.py` at three sizes, with S-1, N-1
  and N-4 added (they fail on the code before); `os5.py` (desktop, phone); `h2.py` (phone); scripting-4b-2
  `f1b.py`, `f2.py`, `f3.py`, `r7.py`, the same as on `1bd5672`'s code. With §20 alone: `os5.py` landscape,
  `os3.py` and `hg.py` (phone). `os1.py`, `os2.py` and `os4.py` were last run before §20.

## 22. Making new objects (raised by the operator, 2026-12-16)
**The operator, 10:55 PT: "Yeah sounds good"** to Add in the planet's halo, as recommended below. Still open:
a home for empty groups, Paste, Undo and Redo, and whether the long press on the ground is wanted.

He noticed that this had not been talked through: new shapes, teleporters, models and the library. The
brief had one line for it (OS-L6's table): an Add… item in the world's halo that opens what is left of
the Edit panel. That would keep the old panel alive for adding.
- **Today,** in the panel: five shapes, Teleporter, Model and Library, each put in front of you; under them
  the New teleporter form, the New model form and the Library's tiles. Also there: the sky, empty
  groups, Paste, Undo and Redo.
- **The recommendation he accepted:**
  1. **Add** is a group in the world's halo, in Edit only: **Shape…** (a list of the five), **Teleporter…**,
     **Model…** and **Library…**. The last three each open a small card of their own, not the panel.
  2. A new object goes in front of you, as now, and its ring opens on it, ready for Move.
  3. Later, perhaps: a long press on the ground offers the same Add, and puts the object there.
  4. The sky becomes an item of the world's halo too. Empty groups, Paste, Undo and Redo still need a home.
- **For step 4:** make Destination…'s world list and address box a card of its own, so Teleporter… in Add can
  use the same card.

## 23. Step 4 built: Destination (OS-L5, 2026-12-16)
- **On the ring**, in Edit, on a teleporter only, after Behaviour: **Goes to…**, a plain item. It opens a small
  card over the view, "Destination": where it goes now, in words; a list with the commons and your worlds; an
  address box; Save and Cancel. Until now a teleporter's destination couldn't be changed at all: you deleted it
  and made another.
- **The address box is the one value.** Choosing a world writes its address there, and the list shows the world
  the box names. The New teleporter form has two fields of which the list silently wins; this doesn't.
- **Undo didn't cover it (OS-L5's "to check"), and does now:** one Save is one step, "Destination of “Pad”", and
  Redo works. It puts back what the save replaced, also when another owner's change got in just before it. If
  someone has changed it since, it isn't undone, and it says so. Undo waits while a Save is out.
- **Nothing changes until the server has answered.** The pad's label then follows. A refusal shows in the card,
  with what you typed still there; if the card has closed meanwhile, over the view. While an answer is out, that
  teleporter's item is dimmed.
- **Another owner's change** shows in the card at once, and in the box unless you have typed something else.
- **On the view:** at an edge, clear of the controls and the object, as the number box is (the same code places
  both), above a phone's keyboard. One of the two at a time; opening a ring, selecting something else or leaving Edit
  closes it.
- **No server or protocol change:** the server already took this field.
- **For the operator to judge (Claude's choices):**
  1. **"Goes to…" on the ring, not "Destination…":** the longer name is cut off at the ring's size, as "Choose
     clip…" and "Import a graph…" were. The card and Undo still say Destination.
  2. The icon: a map pin.
  3. The list has the focus when the card opens, so a phone's keyboard stays down until the box is tapped.
- **For step 5:** Teleporter… in Add can open this card with its own title and send; the old New teleporter form
  can go then. The note about a pad at the arrival point ("Visitors arrive here") isn't in the card yet.
- **The classic page** (`?bars=classic`) has no ring, so it has no Destination.
- **Code:** `destination-card.js` (new); `destinationItems` (`halo-model.js`); `registerDestination`,
  `destinationSet` (`edit-undo.js`); `openDestinationCard`, `tickDestinationCard`, `boxSurroundings` (`app.js`).
- **Checked:** client tests 2,216 passed, 1 skipped; the new `os7.py` at three sizes (a world picked, an address typed,
  a bad one, a slow answer, refusals in the card, over the view and of an Undo, a second owner, Undo and Redo, the
  keys, a phone's keyboard, a world on another server, a visitor); `os1.py` to `os6.py` and `hg.py` at three sizes;
  `h2.py` and `s13.py` (desktop, phone); `fixes.py`; edit-polish-3 `a.py`, `b.py`, `c.py`, `e.py`, `f.py` (the old form;
  no page errors where they say). The phone's keyboard is simulated and no real phone was tried.
- **Seen on the way, not from this step:** `c.py`'s drag of a teleporter onto the arrival point shows no "Visitors arrive
  here" note. It is the same on the code before this step; whether the check or the note is at fault wasn't looked into.

## 24. The operator on DEV: Destination (2026-12-16)
He tried `19d069a` and asked for the fresh-check prompt. He reported no problem, and didn't speak to the three
choices in §23 one by one.
- **Next:** Claude Duet's fresh check (`OUTSIDE-REVIEW-PROMPT-object-sections-destination.md`, pinned to
  `19d069a`), then MAIN and PROD by the operator, then step 5.

## 25. Claude Duet's fresh check of Destination, and what was done (2026-12-16)
`REVIEW-object-sections-destination-duet.md`: no must-fix, 1 should-fix, 9 nits. Each was checked against
the code first.
- **S-1 fixed:** while a destination is on its way, an owner's or an Undo's, Duplicate, Copy and Delete wait, as
  Duplicate and Delete do for a move. That holds for any object, since a group being copied may have the teleporter in it.
- **N-1 fixed:** worlds are compared however they are written (`worldAddressKey`, `wsUrl.js`). What is saved is
  still what was typed.
- **N-2, most of it fixed,** in `isValidDestination`, so for the New teleporter form too: a path must be
  `/worlds/<user>/<world>`, as the server's router reads it; no user name or password, since everyone who
  visits can read the world's file; no unseen characters or marks that turn text around. **Left:** a space, which the
  server takes; over 2,048 characters, which the server refuses in words; `ws://` from an https page, which
  can't connect but may be meant for a page served another way.
- **N-3 fixed:** placed again when the view comes to rest after moving, as the number box is, and when a line comes
  or goes. Not while an address is being typed.
- **N-4 fixed:** the focus goes back to the view. **N-5 fixed:** Enter closes it.
- **N-6 left as it is:** step 5 takes Details off the ring; to look at again there, with §21's.
- **N-7 fixed, with other words than Duet's:** the item is there, and a tap says that another node has the same
  name. "Rename it first" would be wrong: such a node can't be renamed either (E7).
- **N-8:** the null is fixed: no Undo step is kept when there was no destination before. The other half is the
  last write winning, as everywhere else.
- **N-9 fixed:** `destination-wiring.test.js` runs `app.js`'s own functions. `os7.py` now has Undo and Redo of a
  destination with an add, a delete, a rename and a duplicate around it, on the real server; these had only been
  reasoned through. All held.
- **For step 5,** with no teleporter yet: close the card when the selection changes, and give it its own button
  text and refusal text.
- **Checked, all on this code:** client tests 2,239 passed, 1 skipped; `os7.py` at three sizes, with every finding
  above added except N-7 and N-8 (unit tests); S-1, N-3, N-4 and N-5 were each broken again on purpose and `os7.py` caught
  it, and N-1 fails on the code before; `os2.py` and `os4.py` (the number box) at three sizes; `os1.py`, `os3.py`,
  `os5.py`, `os6.py` and `hg.py` (phone); `h2.py` (desktop); edit-polish-3 `b.py` (the old form). No real phone.

## 26. Destination released; what step 5 starts from (2026-12-16)
On DEV, MAIN and PROD at `224ae71`, all three healthy and recorded (`atrium-release-status`, about 15:05 PT).
Notes for step 5 that other sections hold, in one place:
- **Add** in the planet's halo, as accepted: §22. Its Teleporter… uses the destination card: what the card still
  needs for that is at the end of §25, and the "Visitors arrive here" note isn't in it (§23).
- **Behaviour** gets a panel of its own, showing only that part; Import… opens the file chooser at once (§19).
- **Still to decide with the operator:** a home for empty groups, Paste, Undo and Redo, and whether the long press
  on the ground is wanted (§22).
- **To look at again** once Details is off: the ring's size with 10 or 11 items on a small phone (§21, §25).
- **Not looked into:** why `c.py` shows no "Visitors arrive here" note in a drag (§23).

## 27. Step 5, part 1, built: Add in the planet's halo (§22, 2026-12-16)
**Decided by the operator (15:19 and 15:25 PT):** step 5 is built in three parts: Add; Behaviour's own panel; Details
off the ring. Add gets its own fresh check and release; the other two are built one after the other, each tried on
DEV, and share one check and one release, since both take the same panel apart. Undo and Redo stay the corner
buttons, Paste stays on the clipboard button, empty groups go in Add, and there is no long press on the ground for now.
- **In the planet's halo**, in Edit only, after Edit: **Add**, a group with the group mark (**Shape…**,
  **Teleporter…**, **Model…**, **Library…**, **Group…**), and **Sky…**, a list. A right-click or a long press opens Add too.
  It follows what changes: its items are dimmed while another add, a delete or an Undo is out.
- **A new object** goes in front of you, where the panel's buttons put it, and its ring opens on it. The ring waits up
  to 5 s for a model to arrive; a press on the view, another selection or another halo means it isn't opened.
- **Teleporter…** is the destination card, for one that isn't there yet: Add and Adding… on its button, its own refusal
  text, and the note about a pad where visitors arrive, worked out as you look around. The pad goes where you look when you
  press Add (the old form took the place when it opened).
- **Model… and Library…** are the panel's own forms, moved into a card (`add-card.js`): one way to add, not two. A tile
  adds one and closes the card, so that its ring can open; the old grid stayed open for more.
- **All three cards:** at an edge, clear of the controls, above a phone's keyboard; one at a time; they go when something
  else is selected, a ring opens or Edit ends. Closed while its answer is out, the object still comes, not selected.
- **Group…** is a list, "Empty groups": **New empty group** first, then those already here. The panel's list only found
  them; making one is new. Nothing shows for an empty group, so its ring opens where it is, or in the middle of the
  view when that is out of sight, and Go near works on it. The server already took such a node: no server or protocol change.
- **Sky…** is the panel's own select. A sky that can't be shown is said over the view, and "Try this sky again" heads the list.
- **The Edit panel still has its Add buttons** until part 3. With the halos, its Teleporter, Model and Library open the
  new cards. The classic page (`?bars=classic`) keeps the old forms in the panel.
- **For the operator to judge (Claude's choices):**
  1. **"Group…", not "Empty groups…":** the longer name is cut off at the ring's size. The list is headed "Empty groups".
  2. **The Library closes after one** (above).
  3. **Sky… is beside Add, not in it:** there is one sky, and choosing it adds nothing. It has no Undo, as in the panel.
  4. The icons: a plus and a sunrise in the arc; a cube, a pin, a gem, four tiles and Grouping's squares in Add.
- **Found and fixed on the way:** on a phone, the tap that stepped back from something open over a corner halo also
  closed the halo.
- **Code:** `addItems`, `worldItems` (`halo-model.js`); `openOver`, `cornerDrawn`, `bareBox` (`object-halo.js`); `halo-view.js`;
  `add-card.js` (new); `placeViewCard`, `words`, `done`, `note` (`destination-card.js`); the section "Add, in the planet's
  halo" (`app.js`).
- **For part 3,** what still lives only in the Edit panel: Rename's name box, the credit, the model's address and status, Paste's
  notes, the script host's line, and the panel opening when Edit is turned on.
- **Checked:** client tests 2,259 passed, 1 skipped; the new `os8.py` at three sizes (all of the above, a slow answer, refusals,
  a second owner, Undo and Redo, a turned phone, a visitor, the classic page); `os7.py`, `hg.py` at three sizes; `os1.py` and
  `os3.py` to `os5.py` (phone); `os2.py` (phone, desktop); `os6.py` (phone, landscape); `h2.py` (desktop, phone); `s13.py`,
  `fixes.py` (desktop); the classic page's forms, edit-polish-3 `b.py`, library-sky `c1.py`, `c23.py` (they print what they
  saw; no page errors where they say). The phone's keyboard is simulated and no real phone was tried. The library and the
  skies were the harness's own, not Poly Haven's.

## 28. The operator on DEV: Add (2026-12-16)
He tried `f3dde11`: "it looks fine on the phone". He didn't speak to the choices in §27 one by one.
- **Next:** Claude Duet's fresh check (`OUTSIDE-REVIEW-PROMPT-object-sections-add.md`, pinned to `f3dde11`), then
  MAIN and PROD by the operator, then part 2.
- **Who builds the later parts is open:** he has more credits left on Claude Duet this week and asked whether it could do
  some of the building. The prompt asks Duet whether it can install, run the tests and run the browser check. Whether it
  can push to the repository isn't known. If Duet builds a part, its fresh check is done elsewhere.

## 29. Claude Duet's fresh check of Add, and what was done (2026-12-16)
`REVIEW-object-sections-add-duet.md`: no must-fix, 2 should-fix, 7 nits. Each was checked against the code first.
- **S-1 was real, and older than Add.** Tried in a browser at phone size on `f3dde11`: a tap meant to step back turned Edit
  off, opened the sky's list, or pressed This world. On an object's ring, with Arrange open, it **made a copy**, and the same
  path leads to Delete. That part is on PROD since the halo groups. A mouse doesn't do it. **Fixed for both:** the catcher
  stays, unseen, until the tap's own click has come (`spendCatcher`, `object-halo.js`).
- **N-2 fixed by the same:** the 700 ms guard of §27 is gone.
- **S-2 fixed in Add's list only** (`isEmptyGroup`, `edit-group.js`): no lights, cameras or teleporters. **Not as Duet had it:** an
  empty group with a behaviour on it stays, since it is still a group. The Edit panel's list keeps showing lights and cameras,
  because it is the only way to select one. **So part 3 must give them another way** before that list goes.
- **N-1 fixed:** the arc is inert under what is open over it.
- **N-3 fixed:** no ring while you type or a finger is down, and not once that ends either. The rule is now a small function
  of its own (`auto-ring.js`). The page's only dialogs are the halos' and the cards, which already held it back.
- **N-4 fixed:** once sent, the note is about the place that was sent.
- **N-5 fixed** for Teleporter… and Model…: "It may have been added, so look before you try again."
- **N-6 fixed.** **N-7:** tests for `auto-ring.js` and `isEmptyGroup` (with the lights fixture); `os8.py` has S-1 on the arc and on an
  object's ring, N-1, N-2, N-3 and N-4. `addRun` is still covered only by the browser check.
- **Left for part 3:** one list of the ids of Add's items.
- **Who builds part 2 is still open:** Duet can install and run the client tests, not the browser checks. Whether it can push
  isn't known. It could build, with the browser checks and the fresh check done elsewhere.
- **Checked:** client tests 2,268 passed, 1 skipped; the same browser checks as in §27, on this code, `os8.py` again at three
  sizes. S-1 was seen on `f3dde11` and gone here with the same script; `os8.py`'s N-1 check fails on `f3dde11`, and the script
  stops there, so N-2 to N-4 weren't seen failing first. No real phone.

## 30. Add released; what parts 2 and 3 start from (2026-12-16)
The operator tried `9304990` on his phone, the step-back taps on both halos among it: "everything looks fine". On DEV, MAIN and
PROD at `9304990`, all three healthy and recorded (`atrium-release-status`, about 22:03 PT).
- **Part 2, Behaviour:** a panel of its own, showing only that part, for Settings… and Add…; Import… opens the file chooser at
  once (§19). `add-card.js` shows how a form of the page's was moved out of the Edit panel into a card (§27).
- **Part 3, Details off the ring,** once everything in the Edit panel has another home: the list at the end of §27; a way to
  select lights and cameras (§29, S-2); one list of the ids of Add's items (§29); the ring's size on a small phone (§26).
- **Parts 2 and 3** are each tried on DEV, then share one fresh check and one release (§27).
- **Open:** who builds part 2 (§29). Not looked into: the `c.py` note (§23).

## 31. Step 5, part 2, built: Behaviour's own card (§19, §30, 2026-12-16)
Built by Claude, which settles §29's and §30's "who builds part 2".
- **Settings…, Add… and Import…** on the ring open a card over the view, "Behaviour", and no longer the Edit panel. It holds
  the page's own Behaviour section and importer, moved out of the panel once (`behavior-card.js`, as `add-card.js` did): one way
  to write, not two. It shows ONE of the two at a time, the settings or the importer ("Import a graph").
- **Import… opens the file chooser at once**, with the importer behind it. Not when a graph is being mapped already: then that
  is shown, as it was left. Cancel goes back to the settings if it was opened from there, and closes the card if it came
  straight from the ring. Once saved, the card shows the settings, with the graph in them.
- **Where it is:** as the other cards, at an edge, clear of the object and the controls, above a phone's keyboard; one at a time.
  On a phone on its side a tall one would have run under Done, so it stops above the corner's buttons and scrolls (`above`
  in `placeViewCard`). The Library's card doesn't have that; it wasn't looked at here.
- **It goes** when something else is selected, a ring opens or Edit ends. ✕ and Escape close it; it stays after a Save, so that
  you can see whether it runs, and read the log.
- **A refusal** shows in the card, or over the view if the card has gone, not in both.
- **For the operator to judge (Claude's choices):**
  1. **Remove isn't in the card.** It is on the ring, where it asks first; in the panel it sat beside Save and didn't ask, and
     Undo can't bring a behaviour back. "None" picked over a saved behaviour says where Remove is.
  2. **Settings… starts from what is saved.** A pick not saved is forgotten when the card closes, as in Goes to…. In the panel it
     was kept, but there it stayed in sight; here it would look like what is saved. (A half-mapped graph IS kept.)
  3. **It stays open after Save** (above). Goes to…, Model… and Library… close.
  4. **Enabled / Disabled keep the panel's words**, the state and not what a tap does, unlike the ring's Turn on / Turn off. An
     imported graph starts Disabled, as before.
- **Details** has a button, "Behaviour  Open…", in the section's place, until part 3. The classic page is unchanged: the section
  is in the panel, with its Remove.
- **Found and fixed on the way:**
  - With no behaviour saved the status still said "Running". It says nothing now, and the card has no Enabled then.
  - The same file picked again did nothing (a browser doesn't call it a change); edit the file and pick it again now works.
  - The importer showed an empty "Graph" line before a file was chosen.
- **Code:** `behavior-card.js` (new); `openBehaviorCard`, `placeBehaviorCard`, `tickBehaviorCard`, `showBehaviorError` (`app.js`);
  `noneText` (`behavior-form.js`); `addCardElements` takes ids. No server or protocol change.
- **For part 3:** the "Open…" row goes with the panel; the rest of the list is in §30.
- **Checked:** client tests 2,281 passed, 1 skipped (`behavior-card.test.js` is new); `os6.py`, rewritten for the card, at three sizes (the file
  chooser, Cancel both ways, a half-mapped graph kept, refusals in the card and after it closed, the Details button, the
  classic page's importer); five of its checks were seen failing with the code broken on purpose. `os7.py`, `os8.py` and `hg.py` at
  three sizes; `os1.py`, `os3.py`, `os4.py` (phone); `os2.py` (phone, landscape); `os5.py` (phone, desktop); `h2.py`, `s13.py` (desktop,
  phone); `fixes.py`; scripting-4b-2 `f3.py`, `r7.py`, and `f1b.py`, `f2.py`, the same as on `9364b51`'s code (they stop at the lights
  world, §18). With two checks running at once, one of `os8.py`'s and one of `os4.py`'s failed; alone, both scripts pass. The
  phone's keyboard and the file chooser's files are simulated, and no real phone was tried.

## 32. The operator on DEV: Behaviour's own card (2026-12-17)
He deployed `0d8b8e7` on 2026-12-16 at about 23:33 PT and said at 03:51 PT: "Ok looks good". He didn't speak to §31's four
choices one by one; they stay as built.

## 33. Step 5, part 3, built: Details off the ring (OS-L6, §27, §30, 2026-12-17)
Built by Claude. With the halos the Edit panel is never in sight: not when Edit is turned on, not from a ring. It stays in the
page, because its controls are what the halos press. The classic page (`?bars=classic`) keeps it as it was.
- **Where each thing went:**
  | In the panel | Now |
  | --- | --- |
  | Rename's name box | a card of its own, from Rename… (`rename-card.js`) |
  | Credit; model address, pinned or not, status; the group it is in; why it can't be renamed | the card of the ring's name |
  | The pad where visitors arrive | that card, and Move's number box while it is true |
  | Paste's notes | a message over the view, not in a refusal's red |
  | The script host's line | Behaviour's card |
  | Lights and cameras, in the Empty groups list | **Lights…** in the planet's halo, after Sky…, in Edit, if there are any |
  | The panel opening with Edit | a message, once a page: "Hold an object to change it. To add something, open the planet." |
- **A tap on the ring's name opens its card.** Until now only a right-click or a long press did, so without Details almost
  nobody would have found Rename…. A pencil before the name shows it, in Edit only.
- **Rename…:** the name selected and ready to type; Enter or Rename sends it; a refusal is said in the card with what was typed
  kept, or over the view if it was closed first. One way to send a name (`sendRename`), for the card and the classic box.
- **Lights…** is called Cameras… with cameras only, Unseen… with neither (a bare pad from a file, say). Choosing one selects it
  and opens its ring. A light's name still can't be changed (the server's rule), and the card says so.
- **A model that fails while it is selected** is said over the view; the panel's status line did that.
- **The ids of the planet's editing items** are one list (`WORLD_EDIT_IDS`, §29).
- **The ring's size on a small phone (§26):** by the chord rule, 11 items need 294 px with the margins, so they fit a view 320 px
  either way. By calculation, not looked at on such a phone.
- **For the operator to judge (Claude's choices):**
  1. The pencil on the name, and the tap.
  2. Lights… beside Sky…, not in Add: it adds nothing.
  3. The message when Edit is first turned on. The grey hint line says the same, but on a phone it can hardly be read and is
     partly under First person (seen in the pictures; not new, left as it is).
  4. A plain click on an object shows the handles with no numbers; the numbers come with Move, Rotate or Scale on the ring. Only
     the panel, when it was in sight, showed them sooner (§34).
- **Code:** `rename-card.js` (new); `aboutObject`, `sendRename`, `openRenameCard`, `unseenNodes`, `haloUnseen` (`app.js`); `about` in
  `itemHalo` (`halo-model.js`). No server or protocol change.
- **Left:** the panel's markup and its old forms stay for the classic page. `halos-2/p1.py`, a one-off from that round, still looks
  for Details.
- **Checked:** client tests 2,294 passed, 1 skipped (`rename-card.test.js` is new); the new `os9.py` at three sizes (all of the above, refusals
  before and after the card closes, a world with two lights and a camera, a visitor, the classic page); three of its checks were
  seen failing with the code broken on purpose. `os2.py`, `os6.py`, `os7.py`, `os8.py`, `hg.py` at three sizes; `os1.py`, `os3.py`, `os4.py`
  (phone); `os5.py`, `h2.py`, `s13.py` (phone, desktop); `fixes.py`; scripting-4b-2 `f3.py`, `r7.py`, and `f1b.py`, `f2.py`, the same as before
  (they stop at the lights world, §18). The list of lights was made cheaper after that round; `os9.py` at three sizes and `os8.py`
  (phone) were run again on the final code. The phone's keyboard is simulated and no real phone was tried.

## 34. The operator on DEV: Details off the ring (2026-12-17)
He tried `7f27a6f` (05:13 PT): renaming works, and the name's card shows the source and the group.
- **The numbers:** right as they are, "although I thought it was like that already". It was: the number box has only ever come with
  Move, Rotate or Scale. What went is the panel's own numbers, and those were out of sight as soon as a ring had been opened.
- **Lights… he couldn't try,** because he has nothing to try it on: no world made on the site has a light or a camera, and nothing in the
  page adds one. Only a world file made elsewhere has them, such as `tests/fixtures/space-lights.gltf`. So it rests on `os9.py`, which
  uses that file. In his worlds the item should not be there at all.
- **Not spoken to:** Paste's note, the message when Edit is turned on, the keyboard over the Rename card.

## 35. Claude Duet's fresh check of parts 2 and 3, and what was done (2026-12-17)
`REVIEW-object-sections-panel-duet.md`, of `7f27a6f`: "Fit to go on", no must-fix, 2 should-fix, 8 nits. Each was checked against the
code first. Duet ran the client tests and breaks of its own, not the browser checks.
- **S-1 was real, fixed:** Escape with the focus outside Behaviour's or Rename's card went up a level, or deselected. It only closes
  the card now. Unlike Goes to…, it closes it with an answer out too, as ✕ does; a refusal is then said over the view.
- **S-2 was right, fixed with tests, not by moving code:** `panel-wiring.test.js` runs `app.js`'s own functions with stand-ins, as
  `destination-wiring.test.js` does. All ten of Duet's breaks are caught by the client tests now, and so is a break of S-1, N-2,
  N-3, N-5, N-7 and N-8 (N-1, N-4 and N-6 weren't broken on purpose). (Some of the ten were caught by `os6.py` and `os9.py` before; Duet couldn't run those.)
- **N-1 fixed:** a rename with no answer is said over the view if its card has closed. The three answers go through one function
  (`renameAnswered`). The classic page says it too, where it was silent.
- **N-2 fixed:** the Rename button waits while any rename is out.
- **N-3 fixed:** a corner's halo closes whatever card is open, as a ring does (`closeViewCards`); Goes to…, Model… and Library… too,
  which is new for them.
- **N-4 fixed.** **N-5 fixed for Paste's note:** it stays its few seconds whatever is done next. A refusal, or a model that fails,
  still takes its place: that matters more. The message about how to begin goes as soon as you do something.
- **N-6 fixed:** a saved clip that isn't in the model is said in the name's card.
- **N-7 fixed:** Import… from a ring starts without the last file. A graph half mapped on the same object is still kept.
- **N-8, partly as Duet had it:** closing the card doesn't stop an import; it goes on, and is saved. Selecting something else, or
  leaving Edit, between the first write and the last does stop it, and did so silently. The Behaviour form had the same, since the
  line that said "Save cancelled" went with the panel. **Fixed for both:** "The behaviour of “X” wasn’t saved: it was left too soon."
  Not done: saying that a Save whose card was closed went through. Nothing else does that either.
- **Cost:** Duet measured the Lights… list at 0.6 ms for 10,000 nodes, and it is remembered.
- **Checked:** client tests 2,313 passed, 1 skipped (`panel-wiring.test.js` and `halo-message.test.js` are new). `os6.py` and `os9.py`, with S-1, N-3,
  N-5, N-7 and N-8 added, and `os7.py`, `os8.py`, `hg.py`, at three sizes; `os1.py` to `os5.py` (phone); `h2.py`, `s13.py` (phone, desktop);
  `fixes.py`; scripting-4b-2 `f3.py`, `r7.py`. With two checks running at once, one timing check in `os7.py` (phone) and one in `os8.py`
  (desktop) failed; alone, both scripts pass. No real phone was tried.

## 36. Step 5 released; the round is done (2026-12-17)
On DEV, MAIN and PROD at `bfce00b`, all three healthy and recorded (`atrium-release-status`, about 07:40 PT). Before that the
operator tried `bfce00b` on DEV: opening the planet puts away the Rename card and the object's ring, as meant. He released it
after being asked to try Import… and a save in each card; he didn't say how those went.
- **Left over, none of it started:**
  - the grey hint line can hardly be read on a phone, and is partly under First person (§33);
  - the Library's card doesn't stop above the corner's buttons on a phone on its side, as Behaviour's does (§31);
  - a long press on the ground that offers Add and puts the object there (§22, "later, perhaps");
  - why `c.py` shows no "Visitors arrive here" note in a drag (§23); `halos-2/p1.py` still looks for Details (§33);
  - the old panel's markup and forms, kept for the classic page only (§33).
