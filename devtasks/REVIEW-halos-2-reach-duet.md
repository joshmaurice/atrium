<!-- Claude Duet's outside review of halos-2 R24, exported from https://claude.ai/artifact/5TTCkX2LBbrxDLoJavqUwo on 2026-12-12. What was done with it: PREBRIEF-halos-2.md §13.3. -->

# Outside review: halos-2 R24, reach by apparent size

Dec 13, 2026 · @Josh Maurice

Reviewed `joshmaurice/atrium`, branch `claude/halos-2`, pinned at `8443b75`, following `devtasks/OUTSIDE-REVIEW-PROMPT-halos-2-reach.md`. Review only: nothing was changed on any branch or site.

## Verdict

**No must-fix. Ready to merge once S-1 to S-3 are dealt with; S-4 can wait.** Nothing extends reach past 100 m from the bounding sphere's centre, and the 10 m from the origin holds in step 8, the page's tap, the runner and the Use item. The two rule copies are identical in code. The weak spots are cost (S-1), Go near measuring the wrong node (S-2), tests that don't pin "from the centre" (S-3), and a latent page/server split on file worlds (S-4).

| ID | Where | In one line | Confirmed by |
| --- | --- | --- | --- |
| S-1 | `session.js:1208`, `world-bounds.js:47` | A refused activate walks the whole subtree, O(nodes × depth), and never spends the world bucket | Reading + mock timing (run) |
| S-2 | `app.js:5894`, `app.js:5921` | Go near measures the halo's node, not the behaviour node the server measures | Reading |
| S-3 | `behavior-vectors.json`, `activate.test.js` R24 case | Measuring from the origin instead of the centre passes every test | Mutation tests (run) |
| S-4 | `session.js:1209`, `world.js:536` | File worlds ingest external models on the server, and step 8 counts them (latent today) | Reading + mock (run) |
| N-1 | `behavior-spec.js:620` / `send-policy.js:1480` | A sparse subtree reads as huge: 100 m around an empty middle | Probe (run) |
| N-2 | `behavior-spec.js:625` / `send-policy.js:1485` | Radius overflows to Infinity above \~1e154, so a bigger object reaches less | Probe (run) |
| N-3 | `app.js:5928-5941` | Go near aims only at the stored centre; a high centre stays out of reach | Reading |
| N-4 | `world-bounds.js:53` | Skins, morph targets and instancing are measured at rest through the mesh node | Reading |
| N-5 | `world-bounds.js:40` | `worldBounds` no longer catches; the earlier check relied on it | Reading |

## Should-fix

### S-1. A refused activate walks the whole subtree, and refusals never spend the world bucket

- **Where:** `packages/server/src/session.js:1208-1209` (step 8), `packages/som/src/world-bounds.js:47-53` (the walk calls `getWorldMatrix()` per node).
- **Scenario:** an owner builds a world where a scripted node sits over a large or deep subtree (an uploaded document; GR4's 256-node / depth-8 bounds apply only to edits and copies, and I found no node or depth limit at load). Any visitor stands more than 10 m from the origin, so the origin check fails, and sends `activate` at 5/s. Each one walks every node, and each node's `getWorldMatrix()` walks its own parent chain, so the cost is O(nodes × depth). The world bucket (20/s) is charged at step 9, after step 8, so refusals never spend it: 100 sessions (the world's `maxUsers`) give 500 walks a second, in a process shared with every other world.
- **How confirmed:** reading, plus a timing probe of `worldBounds` with mock nodes whose `getWorldMatrix` walks parents as glTF-Transform's does: a flat group of 20,000 nodes took about 27 ms a walk; a nested chain 2,000 deep about 267 ms. These are mock numbers, not glTF-Transform's own (it isn't installed here), so read them as the shape of the cost. The accessor min/max cache works: vertex count no longer matters.
- **Fix:** carry the parent's world matrix down the walk instead of calling `getWorldMatrix()` per node (O(nodes)); cache the sphere per behaviour node, cleared on any mutation in its subtree (R24 already allows this); and cap the walk at a budget (say 4,096 nodes) that falls back to the plain 10 m, in `worldBounds` so the page agrees. Consider charging a small refusal budget per world for step-8 refusals.

### S-2. Go near measures the halo's node, not the behaviour node the server measures

- **Where:** `apps/client/src/app.js:5894-5903` (`haloReach(node)`), `app.js:5921-5928` (`haloGoNear(node)`), used by `object-halo.js:258` and `:344`. The Use item resolves `activateClickTarget(node)` (`app.js:5987`), but these two measure `node` itself.
- **Scenario:** `selectTargetFor` walks up to the nearest ancestor with a behaviour, so the halo can be open on a part whose behaviour lives on its group. Inspect a 20 cm panel inside a scripted kiosk group (radius 6 m, so reach 60 m from its centre) from 40 m: the server would accept a tap, but the halo shows Go near as if out of reach. With the cap the reverse also happens: a 50 m part on the far side of a 150 m group shows no Go near while the server refuses.
- **How confirmed:** reading only (`app.js` can't be imported by a test).
- **Fix:** in both functions measure `const target = activateClickTarget(node) ?? node` (its origin and its `storedBounds`), keeping the drawn sphere of `node` for "looks small" and the camera framing.

### S-3. The tests don't pin "measured from the sphere's centre", or the 10 m floor in the server copy

- **Where:** `tests/fixtures/behavior-vectors.json` (`activateReach`, 12 vectors), `packages/server/test/activate.test.js` (the R24 case), `packages/server/test/behavior-leaf.test.js` (server-copy asserts).
- **Scenario:** every vector and every object in the server's R24 case has its centre at its origin, except one vector that passes by the origin rule. So two wrong rules pass, and the two copies could drift apart in these ways unseen:
  - reach measured from the origin instead of the centre;
  - no 10 m floor around the centre (`10 × r` alone).
- **How confirmed:** mutation tests, run. Measuring from the origin: all 269 `@atrium/behaviors` tests still pass. On the server copy (its R24 functions extracted from `send-policy.js` and run against the vectors and `behavior-leaf`'s three `activateReachOf` asserts), both mutations pass. The clone was restored after each run.
- **Fix:** add vectors where the origin is far and the geometry is near, in reach only through the centre; a small offset object refused at 10.1 m from its centre; the boundaries at exactly 10 m and 100 m from the centre; a zero-size box; NaN, Infinity and 1e308 boxes. Add a server case with a group whose child mesh sits away from the group's origin, and `world-bounds.test.js` cases with a rotation, a mixed stored and external subtree, and an accessor whose array is replaced.

### S-4. Step 8 counts ingested external models on file worlds (latent today)

- **Where:** `packages/server/src/session.js:1209` calls `worldBounds(activateNode)` with no `isExternal`. File worlds (`createWorld`, `world.js:527-560`) DO fetch and ingest external models into the server's SOM; only document worlds don't (`world.js:718`). The brief's "the server never loads external models" holds for document worlds only.
- **Scenario:** on a file world, a Model object's reach on the server includes the model while the page skips it, so the server accepts at 40 m what the page refuses with "Move closer to use this". Today this can't happen: file worlds are registered with no owner (the commons' read-only fallback), so `canEdit` is false, there is no script host, and step 6 refuses first. It becomes live the day a file world gets an owner (`registerWorld` takes one).
- **How confirmed:** reading the two loaders, plus a mock: a container with an ingested 10 m board measures ±5 m without `isExternal` and `null` with it; at 40 m the server answers in reach, the page out of reach.
- **Fix:** one line: `worldBounds(activateNode, { isExternal: (n) => world.externalNodes.has(n) })`.

## Nits

### N-1. A sparse subtree reads as huge

- **Where:** `boundsSphere` in both copies (`behavior-spec.js:620`, `send-policy.js:1480`), over the subtree's one union box.
- **Scenario:** a scripted group with two 1 cm parts 1 km apart has a 500 m radius, so it reaches 100 m around the empty midpoint, about 510 m from either part. The cap holds from the centre, but the centre need not be inside any geometry, so "looks at least as big as 1 m at 10 m" doesn't hold for sparse groups. Owner-built content only.
- **How confirmed:** probe, run.
- **Fix (if the operator wants it):** take the best of per-primitive spheres instead of one union sphere, still capped. Otherwise note it in the brief as accepted.

### N-2. Above \~1e154 the radius overflows, so a bigger object reaches less

- **Where:** `behavior-spec.js:625`, `send-policy.js:1485`: `Math.sqrt(dx*dx + dy*dy + dz*dz) / 2`.
- **Scenario:** a cube of half-side 1e153 reaches 100 m; one of half-side 1e154 gets Infinity for its radius and falls back to 10 m. Safe (less reach, never more), just non-monotonic.
- **How confirmed:** probe, run. `Math.hypot` gives the finite 1.73e154.
- **Fix:** `Math.hypot(dx, dy, dz) / 2` in both copies, with a vector.

### N-3. Go near aims only at the stored centre

- **Where:** `app.js:5928-5941`.
- **Scenario:** a small sign whose geometry sits 25 m up on a node whose origin is on the ground: Go near aims at the centre with 10 m reach; `flat = sqrt(max(1, 9² − 25²))` = 1, so you land 25 m away and the tap is still refused, though the origin (in reach from the ground) would have worked. The earlier check's N-1 fix covers the height only while it is under 90 % of the reach.
- **How confirmed:** reading.
- **Fix:** try both aims (the origin with 10 m, the centre with `activateReachOf(r)`) and take one reachable at your height; if neither is, don't offer Go near, or say it can't get you there.

### N-4. Skins, morph targets and instancing are measured at rest through the mesh node

- **Where:** `world-bounds.js:53-58`.
- **Scenario:** glTF ignores a skinned mesh node's own transform, but `worldBounds` uses it, so a skinned mesh on a node scaled 100× draws normal-size and measures 100× (up to the 100 m cap). Morph weights and `EXT_mesh_gpu_instancing` can also draw outside the rest box. Page and server agree; owner-built content only.
- **How confirmed:** reading.
- **Fix:** count skinned primitives as size 0 (plain 10 m), or note it as accepted.

### N-5. `worldBounds` no longer catches

- **Where:** `world-bounds.js:40-74`.
- **Scenario:** the earlier check's "Step 8 has no throw path (`worldBounds` catches)" was true of the `getBounds` version; the accessor version has no try. I found no throw with valid glTF-Transform objects, and on the server the message handler's outer `try` (`session.js:777`) would answer an error. On the page a throw would break the tap and the halo's build.
- **How confirmed:** reading.
- **Fix:** wrap the body in `try { … } catch { return null }`, so a bad mesh falls back to the plain 10 m on both sides.

## Answers to the prompt's questions

1. **Beyond the cap, or a bypass?** No. A 300,000-case fuzz of `withinActivateReach` (random avatars, origins and boxes, with NaN, ±Infinity and ±1e308 mixed in) found no acceptance more than 10 m from the origin and more than 100 m from the centre. NaN, Infinity, malformed and inverted boxes fall back to the plain 10 m; overflowing sums fail `isPoint3`. Accessor min/max can't lie: glTF-Transform computes them from the stored array and skips non-finite values, and it densifies sparse accessors on read (from its documented behaviour; not run here). Extreme scale only grows the radius toward the cap or overflows it to 10 m (N-2). Skins and morphs: N-4. Non-owners can't change the measure: an avatar `add` can't carry a parent, nothing can be added or moved under an avatar or external content, and owner-policy worlds refuse visitors' edits. In open-policy worlds anyone can edit, but could already move the node itself. And as the code says, the check measures the client's own `view` claim, so it was never a security boundary. The one caveat: the centre can sit in empty space (N-1).
2. **Do page and server measure the same thing?** In document worlds, yes: the page skips `ingestExternalScene` nodes and the server never has them. Two gaps: file worlds ingest externals on the server (S-4, latent), and the halo's Go near measures the halo's node instead of the behaviour node (S-2). The accessor cache is sound today: no production code writes an accessor array in place (only fresh `setArray` calls), so keying on the array's identity can't go stale; a future in-place write would. Transforms changed by other users reach each side through its own mirror, with the same lag the origin rule always had.
3. **Cost within the rate limits?** Yes, for an owner-built world with a large or deep scripted subtree: S-1. The bounds are now measured only after the origin check fails, and vertex counts no longer matter, but node count × depth does, and step-8 refusals spend only the 5/s session bucket.
4. **"Never less than 10 m from the origin"?** Correct in step 8, the page's tap (`activate-click.js:98`), the runner (`runner.js:948`) and the Use item. Not in Go near (S-2, N-3). No other origin-only check is left in `apps/` or `packages/`.
5. **Do the tests prove the rule?** The cap and the fallbacks, yes. "Measured from the centre" and the server copy's 10 m floor, no: S-3. `world-bounds.test.js` checks a translated, scaled node against `getBounds` (it would differ under rotation, where the 8-corner box is looser; fine, since both sides use the same function) and the M-2 external case. `runner-activate.test.js` covers the host at 45 m and 55 m with a box centred on the origin.

**Also checked and fine:** the two copies differ only in comments (diffed); the earlier check's S-1 laziness holds in step 8; `ACTIVATE_LOOKS_SMALL` is used only for Go near and is the same in both copies.

## What was run

| What | Result |
| --- | --- |
| `node --test packages/behaviors/tests/*.test.js` | 269 pass, 0 fail (the repo's own vendored workspace packages linked locally; nothing downloaded) |
| Probes of the page copy and `worldBounds` (fuzz, overflow, sparse and offset boxes, page vs server with an ingested model, walk cost with mock nodes) | Results as quoted in the findings |
| Mutation tests: the page copy against the behaviours suite; the server copy's R24 functions, extracted, against the vectors and `behavior-leaf`'s asserts | Two mutations survive (S-3); the clone was restored after each |
| `node --test packages/som/test/world-bounds.test.js` | Pass, as reported by the user from another Claude session (not run in this review) |
| `node --test packages/server/test/activate.test.js` | Pass, as reported by the user from another Claude session (not run in this review) |
| Browser checks (`h2.py`) | Not run |

The som and server tests need `@gltf-transform/core` and the server's other packages from npm, so they weren't installed here; their pass comes from the user, not from this review. Everything else in the prompt's file list was read at `8443b75`. The branch tip `cacf42b` adds only this prompt and a handoff update, so the review applies to the tip too.
