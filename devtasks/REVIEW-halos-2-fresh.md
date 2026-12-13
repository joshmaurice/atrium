# Fresh-agent check: halos-2 at 0a9efba (base 25184a5)

**Verdict: not ready.** I found 2 must-fix issues, 7 should-fix issues and 3 nits. The unit suites pass: app 1986, behaviors 269, server activate 25. My probes ran against the running harness (wt at 8720eb5, which has the same apps/packages as the tip). The probes are in `/tmp/claude-0/s/198438451343/scratchpad/fresh/` (p1–p5.py, ext-bounds.mjs, cost.mjs).

## Must fix

**M-1. Ghost handles after a deselect or after Edit off, on the classic page too.** `apps/client/src/app.js:2698` sets `gizmo.visible = !held`. In three r163, `TransformControls.detach()` sets `visible = false`. `syncGizmoEnabled()` runs right after it and sets the gizmo visible again with no object attached, so the arrows are drawn at the last object's place, even after Edit is off.
- *Verified:* p1.py on `?bars=classic`. With Edit off and nothing selected the gizmo reads `{enabled:false, visible:true, obj:false}`, and the screenshot `shots/classic-3-editoff.png` shows the arrows on the crate. This breaks R23.
- *Fix:* `gizmo.visible = !held && !!gizmo.object`, or touch `visible` only when it is held.

**M-2. R24: the page and the server measure different bounds for Model objects.** `worldBounds()` (`packages/som/src/world-bounds.js`) assumes the external geometry is not in the document. On the page, though, `AtriumClient._loadExternalRef` → `ingestExternalScene` copies the model's meshes into the page's SOM document as children of the container. So the page's measure includes the model and the server's does not.
- *Verified:* ext-bounds.mjs. A Model container with a 10 m board ingested gives page bounds `[-5,-5,0]…[5,5,0]` but `null` with no ingest (the server's case). At 40 m: page in reach `true`, server `false`.
- *Effects:*
  - The tap pre-check (`app.js:3024`) passes, then the server refuses.
  - The host's own click (runner `bounds`, `app.js:4935`) gets reach that visitors don't.
  - `haloReach` (`app.js:5871`) hides Go near while the server would refuse.
- *Fix:* in `worldBounds`, skip subtrees whose SOM node `isExternalNode` (it needs the SOMDocument). Or traverse SOM children and stop at ingested nodes. Add a vector or test with an ingested model.

## Should fix

**S-1. Step 8 now walks every index of the subtree on every activate, eagerly and uncached.**
- `session.js:1204` evaluates `worldBounds(activateNode)` as an argument, so it runs even when the 10 m origin check would pass.
- glTF-Transform's `getBounds` transforms every index through the world matrix.
- *Measured (cost.mjs):* 3.4 ms for 30 k indices, 22 ms for 300 k, 213 ms for 3 M per call.
- Any visitor can call this at 5/s per session, as long as the node has a select behaviour and a host is ready. Ten sessions on a 300 k-index behaviour subtree would use about 1.1 s of CPU per second, which is enough to stall the server.
- *Fix:*
  - Compute the bounds only after the origin check fails.
  - Cache per node, dropped on a mutation of the subtree (R24 allows this).
  - Or bound it from the accessors' stored min/max: the 8 corners of each local box, transformed. That is O(nodes), and because both sides share the function they still agree.

**S-2. Duplicate (and Group) leave a stale ring that acts on another object.** `object-halo.js:259` redraws synchronously, while the request is pending: the panel holds Duplicate, Group, Hide and Delete off, so they drop out of the ring. When the copy arrives, `selected` becomes the copy, but the ring stays labelled with the original and is never redrawn.
- *Verified:* p2.py / p2b.py. The ring stays on `crate-01` with items `[move, rotate, scale, copy, details]`, while `selected` is `crate-01 copy`. Pressing Move on the ring labelled crate-01 put the handles on **the copy**.
- §4 says "the ring moves to the copy".
- *Fix:* redraw (or move the ring) when the selection or panel state changes while the ring is open, for example from `refreshEditActions`/`selectForEdit`. Never let `selected` and the ring's `node` diverge.

**S-3. The ring survives a disconnect or a world change.** Nothing closes it. `follow()` only checks `objectFor(node)` by name, and the static reload has the same names.
- *Verified:* p2.py. After `atriumClient.disconnect()`: `connected:false`, `edit:false`, ring still open (`mode:'edit'`, full items), scrim shown. R17 says it closes when you leave the world.
- *Fix:* call `objectHalo?.close(); objectHalo?.closeCards()` in the `disconnected` handler and in `beginNewWorld`/`teardownWorld`.

**S-4. A finger held still for 500 ms on the sky can no longer look.** `object-halo.js:162` calls `deps.resetTouch()` before `openAt()` finds out whether anything opens. On the sky, or with no Edit/Inspect rights, nothing opens but the look finger has already been dropped.
- *Verified:* p3.py, phone. "Hold 0.2 s then drag 120 px" turns the view. "Hold 0.8 s then drag" does not, both connected (sky) and unconnected.
- *Fix:* pick first. Call `resetTouch` only when `openOn` succeeds. Ideally, also show no hint when nothing is under the finger.

**S-5. Dropping any file while connected leaves the world, even an unsupported one.** `app.js:1585` disconnects before checking the type. For a `.txt` or `.png` (Chrome gives a File when an image is dragged from another tab), or a config with no usable glTF, `loadDroppedFile` does nothing. The static reload is skipped (`app.js:1256` handler returns early), so you end up disconnected, with no world reloaded and an empty overlay.
- *Verified:* p4.py, on both the halos and classic pages: `connected False`, overlay `''`.
- This also changes the classic page's released behaviour (the old message, and you stayed connected).
- *Fix:* check the extension first, and keep the old message for unsupported files. If the classic page is meant to stay unchanged, gate the new flow on `HALOS_ON`.

**S-6. R22: a right-click or long press on another object while a ring is open only closes the ring.** The scrim (`object-halo.js:74`) takes the press, and `rightDown` requires `target === canvas`.
- *Verified:* p2.py. The first right-click on the lamp gives `__objectHalo = None`. A second right-click opens it.
- *Fix:* in the scrim's pointerdown, for button 2 (mouse) or a touch, close and then arm R14/R15 with the same coordinates.

**S-7. Android: one long press on a halo item opens two stacked cards.** The 500 ms timer opens a card, and Chrome Android's long-press `contextmenu` (brief §3.2) reaches the R27 listener (`object-halo.js:121`), which opens another. Escape or a tap outside then has to be done twice.
- *Verified:* p3.py, phone, with a synthetic `contextmenu` at 450 ms during a CDP long press. Result: 2 cards, `depth 2`. Headless Chromium itself fires no contextmenu on touch.
- *Fix:* in the contextmenu listener, ignore events whose pointer is armed or holding (`pressTargets` non-empty), or `e.pointerType === 'touch'`. Or de-duplicate by target when the top card already belongs to it.

## Nits

**N-1. Go near can leave the object out of reach.** `haloGoNear` (app.js ~5893) keeps your height (`ny = p[1]`) and aims at the drawn centre, while the server measures the origin or the stored centre. A small sign 25 m up, or a Model offset from its origin, is still refused after Go near, against R19's "afterwards within reach". *Reading.*

**N-2. A lost touch release would disable halo items until a reload.** If the opening finger's pointerup/pointercancel never arrives, `holding` stays set and `canClick` is false forever. The capture listener at object-halo.js:89 then swallows clicks on every `.ohalo-item` and also the corner arcs' `.halo-item`. touch-nav already guards against lost releases (a primary press resets); halo-press has no such guard and `press.reset()` is never called. *Reading.* *Fix:* reset on a primary `touchDown`, and on blur or visibilitychange.

**N-3. Two still fingers open twice.** `tick()` opens one finger per 30 ms tick, so two still fingers open the halo twice, ending on the second finger's object. *Reading.*

## Checked and fine
- Both reach copies are byte-identical and the vectors agree.
- The cap holds: NaN, Infinity and overflow (radius → ∞) fall back to 10 m, and the reach is never more than 100 m from a centre inside the stored geometry.
- Visitors can't add or parent nodes, so they can't change the bounds. Step 8 has no throw path (`worldBounds` catches).
- Go back after a failed Connect: stale listeners are killed by the clone-and-replace in `showTeleportFailurePanel`.
- `pendingDropFile` can't leak: it is consumed in the same deferred `disconnected` event, which is skipped only if a newer connection exists within 0 ms.
- Panels can't stay hidden past the end of their mode.
- The corner icons sit under the object scrim, so R22 holds there.

---

## What was done (Claude, 2026-12-12, at `07853ab`)
Every finding fixed in one commit, each named in its message.
- **M-1:** `gizmo.visible = !held && !!gizmo.object`. `h2.py` checks it on
  the classic page: handles shown on a selection, none after Edit off.
- **M-2:** `worldBounds(node, { isExternal })` skips nodes created by
  `ingestExternalScene`. The page passes `som.isExternalNode` everywhere
  (`storedBounds`): the pre-check, the runner and Go near. Test:
  `packages/som/test/world-bounds.test.js` (an ingested 10 m board measures as
  nothing).
- **S-1:** the bounds now come from each POSITION accessor's min and max (8
  corners through the world matrix), cached per accessor until its array is
  replaced, so the cost scales with nodes, not vertices. The server measures
  them only after the 10 m from the origin fails.
- **S-2:** while the ring is open, every 10 frames it checks the selection
  and its own items. When either changes it reopens on what is selected now:
  the copy after Duplicate, with its verbs back. `h2.py` checks this.
- **S-3:** the ring and its cards close on `disconnected` and in
  `beginNewWorld`. `h2.py` checks this.
- **S-4:** the look finger is released only when a halo actually opens.
  `h2.py` checks this on touch.
- **S-5:** only `.gltf`, `.glb` and `.json` leave the world, and only with
  the halos. The classic page keeps its message (R23). Any other file says it
  isn't a world file and you stay. `fixes.py` checks this.
- **S-6:** a right press or a touch on the scrim closes the ring and arms
  R14/R15 at that point. `h2.py` checks this on the laptop.
- **S-7:** the item-halo `contextmenu` is ignored while a touch is armed or
  holding.
- **N-1:** Go near aims at the stored centre (or the origin) and keeps the
  3D distance within 90 % of the server's reach, height included.
- **N-2:** the press state resets on a new first finger, on blur and when the
  page is hidden.
- **N-3:** one halo per long press: the other still fingers are forgotten.

**After the fixes:**
- **Tests:**
  - the app suite: 1,988 pass;
  - `@atrium/som`: 300;
  - `@atrium/behaviors`: 269;
  - the server's `activate.test.js`: 25.
- **Browser:** `h2.py` passes at three sizes (39 checks on the laptop), and
  `fixes.py` passes.
