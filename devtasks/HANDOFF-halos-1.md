# Handoff: `halos-1`, the main halo and the world halo

**Read with:** `devtasks/PREBRIEF-halos.md` Rev 1.0 (the design, the
decisions, §11 the sketch, §12 as built).

## 1. Where things stand (2026-12-10, late evening PT)
- **Branch:** `claude/halos-1`, from `main` at `6656e296`. Built, checked in
  the harness, **not yet reviewed, not on DEV.**
- **DEV** runs the sketch (`74d4db2`'s code at tip `da9db68`), deployed by
  the operator at 21:3x PT; release state `WAITING_FOR_HUMAN_DEV_ACCEPTANCE`
  with that SHA. **Nothing about the sketch goes to MAIN or PROD.** The next
  DEV deploy replaces it.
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

## 3. Next
1. **The operator's look at DEV.** Deploy the tip and try it on the phone,
   in desktop-site mode, and on the laptop. The command (Claude fills in the
   tip and checks it first):
   `atrium-deploy-gate "dev <the 40-character tip SHA>"`
2. **Reviews (HL-L0, the operator's call):** Claude recommends a fresh-agent
   code check and one outside review that runs the code, as small-fixes had,
   before PROD. The diff is small and contained (two new modules, about 120
   lines of wiring in `app.js`, CSS).
3. **Then H2, the object halo:** right-click and long press open an object's
   halo; HL-L9 (double-tap) to decide; the Edit and Inspect panels' verbs move
   into it.

## 4. Known limits (for the release notes)
- The Edit panel and the Inspect panel are unchanged (H2 replaces them).
- Mouse lock and first or third person are still keys ([M], [V]).
- `?bars=classic` gives the old bars, for anyone who needs them meanwhile.
