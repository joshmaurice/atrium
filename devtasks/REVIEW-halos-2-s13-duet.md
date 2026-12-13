<!-- Claude Duet's fresh check of halos-2 §13, exported from https://claude.ai/artifact/5WMcZEfUehakpV5wmwQUbb on 2026-12-12. What was done with it: PREBRIEF-halos-2.md §13.4. -->

# Fresh check: Atrium halos-2 §13 at 2f8c621

Dec 13, 2026 · @Josh Maurice

Scope: devtasks/OUTSIDE-REVIEW-PROMPT-halos-2-s13.md (read at the branch tip), code read at commit 2f8c621 on claude/halos-2. Review only: nothing in the repo was changed.

## Verdict

No must-fix. The stencil spotlight, the outline rule and the CSS dimming work as described, renderer state is restored on every path, and the S-1 to S-4 fixes do what the section says.

There are four should-fix findings. The most important is that the new 4,096-node budget in worldBounds does not bound a wide group: a group with 100,000 direct children costs about 66 ms per measure on the server before the budget refuses it (S-1). Next is the spotlight's mask pass, which makes every lit material re-derive its shader program on every frame while a spotlight halo is open (S-2).

Verified by running code: S-1 (timing probe on the repo's own world-bounds.js), S-2 (mechanism, probe on three 0.163's render-state code), S-4 (the Go near arithmetic copied from app.js) and N-1 (three's projection math). Mutation checks on both copies of the reach functions were also run. Everything else is from reading.

## Findings at a glance

| ID | Where | Summary | Confirmed by |
| --- | --- | --- | --- |
| S-1 | packages/som/src/world-bounds.js:94-96 | Budget is counted after a node's children are multiplied and pushed, so a wide group is walked in full | Running (timing probe) |
| S-2 | apps/client/src/halo-spotlight.js:83-88 | Mask pass renders the whole scene with no lights, so the light state flips twice per frame and every lit material recomputes its program | Running (three 0.163 probe) + reading |
| S-3 | apps/client/src/halo-spotlight.js:29-33 | Mask material ignores textures and alpha test, so foliage, fences and signs are lit as full rectangles | Reading |
| S-4 | apps/client/src/app.js:5936-5952 | Go near now frames around the behaviour group's centre, so it can land the avatar inside the group, behind the part | Running (copied arithmetic) |
| N-1 | apps/client/src/object-halo.js:304, 310 | Any box that crosses the camera plane or the far plane counts as covering the view | Running (three math) |
| N-2 | apps/client/src/object-halo.js:244-245, 372, 377 | One-frame flash when a reopen runs after afterRender | Reading |
| N-3 | apps/client/src/halo-spotlight.js:98, app.js:2873 | Outline drawn twice; the dimmed copy trails a moving object by a frame | Reading |
| N-4 | apps/client/src/halo-spotlight.js:55-58 | A visible part under a hidden ancestor dims the whole view with nothing lit | Reading |
| N-5 | apps/client/index.html:754 | opacity makes panels see-through instead of darker | Reading |
| N-6 | packages/server/src/session.js \~1206-1225 | Shared measure bucket is fine for honest pages but gives a modified client a cheap way to block other people's far taps | Reading |

## Should-fix

### S-1. The node budget does not bound a wide group

Where: packages/som/src/world-bounds.js:74 and 94-96.

What happens: the walk counts a node when it is popped (`if (++count > budget) return null`, line 74), but when it pops a node it immediately computes `mul(m, c._node.getMatrix())` for every child and pushes them all (lines 94-96). A group with N direct children is popped at count 1, then all N child matrices are built and pushed before the second pop. The answer is still null, which is correct, but the work grows with N rather than with the budget.

Failure scenario: a world with one flat group of 100,000 nodes (an imported point-cloud-as-nodes, a large instanced-by-hand forest, or a hostile upload). Each measure costs about 66 ms. The step 8 measure bucket allows 20 measures per second per world, so tapping that group can burn about 1.3 seconds of CPU per second and stall the server's event loop for every session in the process. The page runs the same walk when the halo opens and when follow() reopens it, so the page also drops frames on such a world.

How confirmed: ran the repo's world-bounds.js against mock nodes (matrix composition from the vendored gl-matrix). Per measure: 5,000 children 5.7 ms, 20,000 children 26.1 ms, 100,000 children 66.0 ms, 400,000 children 322.9 ms. All returned null.

Suggested fix: check the budget before touching the children, for example `const kids = n._node.listChildren(); if (count + stack.length + kids.length > budget) return null;` and only then map and multiply. Add a test that spies on getMatrix and asserts a group with budget + 1 children is refused without more than budget matrix reads.

### S-2. The mask pass churns the light state every frame

Where: apps/client/src/halo-spotlight.js:83-88.

What happens: the mask pass calls `renderer.render(scene, camera)` with the camera limited to layer 31. In three r163, render state is looked up by scene (`renderStates.get(scene, depth)`), so the mask pass reuses the main pass's light state. No light is on layer 31, so the mask pass collects no lights, the light hash changes and `state.version` goes up. The next main pass collects the lights again and the version goes up again. Every lit material then sees `lightsStateVersion !== lights.state.version`, takes the program-change path and rebuilds its program parameters and cache key, every frame. Programs are cached, so nothing recompiles, but the CPU cost is per lit material per frame. The same render call also runs a second full `scene.updateMatrixWorld()`, a second full scene traversal and a second skeleton update.

Failure scenario: a world with a few hundred lit materials. Opening a spotlight halo adds steady per-frame CPU for as long as it stays open, most visible on phones.

How confirmed: a probe using three 0.163's own WebGLRenderStates and WebGLLights. Alternating a lit main pass with a light-less mask pass gave light-state versions 0, 1, 2, 3, 4, 5; the control with only main passes stayed at 6, 6, 6. Frame time was not measured in a browser.

Suggested fix: render only the target subtree in the mask pass, using the object itself as the render root, with a per-mesh swap to the mask material (arrays for multi-material meshes) restored in finally. That gives the pass its own render state and limits the traversal to the object. A smaller fix: set `scene.matrixWorldAutoUpdate = false` for the mask pass and enable layer 31 on the scene's lights so the light hash stays the same.

### S-3. Cut-out and transparent textures are lit as rectangles

Where: apps/client/src/halo-spotlight.js:29-33.

What happens: the mask is a plain MeshBasicMaterial with no map, alphaMap or alphaTest. A mesh whose visible shape comes from an alpha cut-out marks its whole quad in the stencil.

Failure scenario: haloing a tree made of leaf cards, a chain-link fence or a sign with a cut-out shape lights a set of bright rectangles around it rather than the object's outline. Alpha-blended parts such as glass are lit at full strength.

How confirmed: reading.

Suggested fix: keep a small cache of mask variants keyed by source material that copy map, alphaMap, alphaTest (use a threshold such as 0.5 for blended materials) and side.

### S-4. Go near can land inside the behaviour group

Where: apps/client/src/app.js:5936 (`target = activateClickTarget(node) ?? node`), 5947 (wanted distance) and 5952 (`nx = aim[0] + dx * dist`).

What happens: the S-2 fix makes Go near measure from the node that owns the behaviour, which is right for the reach check, but the framing now also uses that group's centre. When the haloed part is a small control on the face of a large group, the avatar is placed relative to the group's centre, not the part.

Failure scenario, from the probe: a kiosk group with box (-6, 0, -6) to (6, 6, 6), a panel on its near face at (5.9, 1.5, 0) with radius 0.15, and the avatar at (40, 0, 0). Go near lands the avatar at (2.15, 0, 0): inside the kiosk and 4.04 m behind the panel. Framing from the panel's own centre lands at (8.05, 0, 0), which is in front of the panel and still within the group's reach.

How confirmed: ran the Go near arithmetic copied from app.js with these values.

Suggested fix: frame from the haloed part's drawn centre and radius, as before, and use the behaviour target only to clamp the distance so the landing point passes withinActivateReach for the target. Add a test with a small part offset from a large group's centre.

## Nits

### N-1. Boxes crossing the camera or far plane count as covering

Where: apps/client/src/object-halo.js:304 (`v.z < 1` counts a corner as in front) and 310 (`if (front < 8)` fills the whole view); the covers test is at 335-337.

What happens: one corner behind the camera plane or past the far plane makes the box fill the whole view, so the outline is hidden. The brief only mentions the camera plane case; the far plane case is new.

Failure scenario, from the probe at 1280 wide: a 30 m wall 1.5 m to the right that extends 10 m behind the camera reports covers=true though it only spans x 692 to 1280. The same wall entirely ahead reports covers=false. A 2 km road that runs past the 1,000 m far plane reports covers=true. The outline disappears while most of the view is clear.

How confirmed: ran three's projection with those boxes.

Suggested fix: clip the box edges against the near plane in view space before projecting, and clamp corners past the far plane rather than counting them as not in front.

### N-2. One-frame flash on reopen

Where: object-halo.js:244-245 (close turns the shape off) with follow() at 372 and 377.

What happens: when follow() or the R28 redraw calls openOn after afterRender has drawn, `close({keep: true})` turns the CSS shape off for one frame before it comes back, so the old full scrim and the spotlight both dim for a frame. Order is inferred from the rAF tick order, not seen.

Suggested fix: keep the shape state across a keep-close.

### N-3. Outline drawn twice

Where: halo-spotlight.js:98 and the outline follow in tickEditMode (app.js:2873), which runs after stage.tick.

What happens: the outline is drawn in the main pass (then dimmed by the quad) and again as an overlay. The main-pass copy uses last frame's position, so a moving object shows a faint trailing outline.

Suggested fix: hide the outline lines during the main pass while the spotlight is on, or move the outline follow before stage.tick.

### N-4. Visible part under a hidden ancestor

Where: halo-spotlight.js:55-58 (meshesOf uses traverseVisible from the object).

What happens: traverseVisible checks the object and its descendants, not its ancestors. If a parent is hidden, three draws nothing, but meshesOf still returns meshes, so the spotlight path runs: the whole view is dimmed and nothing is lit.

Suggested fix: return an empty list when any ancestor is invisible, which falls back to the circle.

### N-5. Panels become see-through rather than darker

Where: apps/client/index.html:754.

What happens: `opacity: 0.55` on the viewport's overlay children lets the 3D view show through panels and labels instead of darkening them as the old scrim did. The set of elements covered is the same as under the old scrim.

Suggested fix: `filter: brightness(0.55)`.

### N-6. Shared measure bucket

Where: packages/server/src/session.js around 1206-1225 (step 8), bucket set at line 500.

Assessment: acceptable for honest pages. The page checks reach before sending, and the step 9 world bucket (also 20 per second) is already the tighter cap on real activations. The new exposure is a modified client: with about four sessions it can drain the world's measure bucket from anywhere with out-of-reach taps, and because the page treats RATE\_LIMITED as console-only (activate-click.js:67, app.js:1329), other people's far taps then fail with no notice.

Suggested fix: give each session its own small measure allowance in front of the world bucket, and show a short notice on RATE\_LIMITED. The test title "refused for DISTANCE do not charge the world bucket" is now partly out of date, since those refusals do charge the measure bucket.

## Answers to the prompt's questions

### 1. Spotlight passes, state restore, cost, drawn twice

- Passes per frame with the spotlight on: main scene, mask (whole scene, layer 31 only, override material), full-view quad with stencil NotEqual, then each outline overlay.
- State saved and restored: autoClear, shadowMap.autoUpdate, scene.background, scene.overrideMaterial, camera.layers.mask and each mesh's layers. The inner finally restores even when a render throws; the outer finally restores autoClear and shadows. After a throw inside three's render, three's own state and list stacks may stay pushed, but afterRender's catch sets spotlightBroken and the page stops using the spotlight for the rest of the session.
- Cost: see S-2. Shadow maps are not re-rendered (autoUpdate is off for the extra passes), and the transmission pass is skipped because overrideMaterial is set.
- Drawn twice: the outline (N-3), and onBeforeRender callbacks on the target's meshes run twice; nothing in the app uses them. renderer.info is reset per render, so after a halo frame it shows only the last overlay draw. The harness reads info.memory, which is unaffected, but anything reading draw-call counts would be misled.
- Camera: the spotlight uses stage.camera, which is the camera Stage.tick renders with, including when a world camera is active. Layer 31 is not used anywhere else in the repo.

### 2. What is lit

The selected object's visible meshes: group parts, external models and avatars, including skinned, instanced and morphed meshes (the override material handles them). Hidden parts and the outline lines are excluded. The lit shape follows the object as it moves and survives reopen, an R27 card and close. It falls back to the circle when there is no stencil, when the object has no meshes or only points, and when the object is hidden. Your own avatar is hidden in first person, so it gets the circle. Gaps: S-3 and N-4.

### 3. Outline rule

Correct for boxes fully in front of the camera. close() resets outlineHidden, so the outline cannot stay hidden after a halo closes. The opposite can happen briefly: attachSelected recreates the outline visible by default, so after reselecting while the box covers the view, the outline shows until the next place(). Gap: N-1.

### 4. CSS dimming

The dimmed set matches the old scrim exactly: every viewport child (HUD, hints, crosshair, touch controls, edit and inspect panels, labels, the halo-view sheet and cluster) sat under the old scrim at z-index 13, and R27 cards on body at z-index 40 and above are untouched in both. Gaps: N-2 and N-5.

### 5. The fixes

- Carried matrix vs getWorldMatrix: bitwise equal. glTF-Transform 4.3's getWorldMatrix multiplies root to leaf with gl-matrix in the same operand order as the walk's mul, and the new tests cover rotation and a deep chain.
- SOM children vs glTF children: SOMNode.children maps listChildren through the node map, so identities are stable, and world.externalNodes holds those same identities, so the external check works.
- Page and server budgets: both 4,096 and both refuse at the same count (the 21/20 test with 20 children). Both share S-1.
- Shared measure bucket: acceptable, with the caveat in N-6.
- Vectors vs the two surviving mutations: both are now killed. On the server copy, 6 vectors kill reach-from-origin, 2 kill the missing 10 m floor ("9.9 m from centre" and "exactly 10 m") and 1 kills sqrt instead of hypot (the 1e154 cube). On the page copy each mutation fails at least one test.

### 6. Anything else

S-4 and N-4 are outside the questions. The five reach functions in behavior-spec.js and send-policy.js are identical. N-5 (never throws) holds: worldBounds catches and returns null. File-world externals are skipped as S-4 in the section describes. Nothing in the prompt or the repo asked the reviewer to write, send or deploy anything.

## What was run

| Check | Result |
| --- | --- |
| node --test apps/client/tests/halo-spotlight.test.js | 4 pass |
| node --test packages/behaviors/tests/\*.test.js | 269 pass (vendored workspace packages linked locally in my clone; nothing installed) |
| Mutations on the page copy (reach from origin, no 10 m floor, sqrt not hypot) | All three killed; file restored after each |
| Server copy of the reach functions with the 20 vectors | 20/20 pass; all three mutations killed |
| three 0.163 light-state probe | Version flips every pass with the mask pass; steady without it |
| worldBounds wide-group timing | 5.7 ms to 322.9 ms per measure from 5k to 400k children |
| Go near arithmetic | Lands at (2.15, 0, 0) inside the group; part-based framing gives (8.05, 0, 0) |
| Covers rule probe | Wall beside and behind: covers; same wall ahead: does not; road past far plane: covers |
| Not run: som (306 tests), renderer-three (320), app suite (1,993), server tests | Need the project's npm packages installed |
| Not run: browser checks (s13.py, h2.py) | Need a browser with Playwright |

Nothing was unreadable.
