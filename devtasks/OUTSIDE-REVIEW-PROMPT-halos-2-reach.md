# Outside review: halos-2 R24, reach by apparent size

You are reviewing one security-facing change in Atrium, a multiplayer glTF
browser (plain ES modules, Node server). **Review only; change nothing on any
branch or deployed site.**

**Repository:** `joshmaurice/atrium`, branch `claude/halos-2`, pinned to
`8443b75b259ec07530bde54273d8089ad094ca89`.

**Read first:** `AGENTS.md`; `devtasks/PREBRIEF-halos-2.md` §2 (HL-L19), §3.4,
R24 in §5, §12; `devtasks/REVIEW-halos-2-fresh.md` (an earlier check and its
fixes).

**The change.** A visitor's `activate` (a tap on a scripted object) used to be
allowed within 10 m of the object's origin. Now it is also allowed within 10 ×
the radius of the object's stored geometry (its bounding sphere, measured from
the sphere's centre), never more than 100 m. The page pre-checks with the same
rule, and so does the owner's own tab (the behaviour runner). Commits:
`b492307` (the rule in both copies, shared vectors, `worldBounds`, the server's
step 8, the runner), `8720eb5` (the page) and the bounds part of `07853ab`.

**Files:**
- `packages/behaviors/src/behavior-spec.js` and
  `packages/server/src/send-policy.js` (two copies that must agree: `boundsSphere`,
  `activateReachOf`, `withinActivateReach`);
- `tests/fixtures/behavior-vectors.json` (`activateReach`), and
  `packages/behaviors/scripts/gen-vectors.mjs`;
- `packages/som/src/world-bounds.js` (accessor min/max, cached per accessor;
  external models skipped on the page);
- `packages/server/src/session.js` (step 8 of the `activate` case);
- `packages/behaviors/src/runner.js` (`bounds`);
- `apps/client/src/activate-click.js` and `apps/client/src/app.js`
  (`storedBounds`).

**Questions:**
1. Can anyone extend reach beyond the 100 m cap, or bypass the check? Think
   about NaN or huge geometry, degenerate or inverted boxes, accessor min/max
   not matching the data, sparse accessors, skins and morph targets, nested
   transforms with extreme scale, and nodes a non-owner could add or change.
2. Do the page and the server always measure the same thing? Look at external
   models, ingested scenes, the accessor cache (keyed on the array's identity)
   after edits, and transforms changed by other users.
3. Cost: can a visitor make step 8 expensive within the existing rate limits
   (5/s per session, 20/s per world)?
4. Is the "never less than today's 10 m from the origin" fallback correct
   everywhere?
5. Do the tests prove the rule? Look at the vectors, `world-bounds.test.js`,
   the `R24` case in `packages/server/test/activate.test.js`, and
   `runner-activate.test.js`.

**Report:**
- start with a verdict;
- then findings, most severe first, each with: an ID (M-n must-fix, S-n
  should-fix, N-n nit), file:line, the failure scenario, how you confirmed it,
  and a suggested fix;
- say which findings you verified by running code.

To run the tests: `node --test packages/behaviors/tests/*.test.js`,
`node --test packages/som/test/world-bounds.test.js` and
`node --test packages/server/test/activate.test.js`. Run the server test files
one at a time.
