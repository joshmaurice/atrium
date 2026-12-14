<!-- Claude Duet's fresh check of the halo groups round, exported from https://claude.ai/artifact/1pMwNox5SP3nAo6PSwvbc5 on 2026-12-13. What was done with it: PREBRIEF-halo-groups.md §9. -->

# Fresh check: the halo groups round at faf0de1

Dec 14, 2026 · @Josh Maurice

**Verdict: 1 must-fix, 4 should-fix, 7 nits.** The rule itself (HG1) holds: a tap on Arrange never runs an action, and Move, Rotate and Scale from inside it do exactly what they did on the ring. The must-fix is placement: whenever the object sits in the upper part of the view, the small ring fans off the top of the screen and Rotate can't be reached. Reviewed `git diff 258b34e faf0de1` on `claude/halo-groups`; nothing in the repo was changed.

## What was run

| Check | Result |
| --- | --- |
| `halo-model.test.js` and `label-distance.test.js` | 47 pass, 0 fail |
| Client suite, `node --test tests/*.test.js`, with the repo's own `@atrium/*` packages linked locally (no installs) | 1,213 of 1,249 pass; the 36 failures are all files that need `@gltf-transform/core` or `ws`, which aren't installed here |
| Probe: `ringLayout` then `groupRingLayout` with an object near the top of the view (desktop, phone portrait, big-object layout) and centred in phone landscape | Confirms M-1 (numbers below) |
| Not run | `pnpm install` (the lockfile's packages, so the full 2,057 suite), `hg.py` and `h2.py` (no browser here). Everything marked "by reading" below is unconfirmed in a browser. |

## Must-fix

### M-1. The small ring isn't kept on screen; near the top, Rotate is unreachable

`halo-model.js:295` (`groupRingLayout`), `object-halo.js:342` (`openGroup`).

- **Failure.** Arrange is the ring's first item, at its top. `ringLayout` keeps the ring on screen, so Arrange can sit as high as 37 px from the top of the view (size/2 + edge). The small ring then fans outward, which is upward, 60 px further. Nothing checks the view's edges. The halo page hides the toolbar, so the view starts at the top of the window.
- **Confirmed by running the layout code.** An object near the top of a 1280 × 800 view: Arrange at y 37; Rotate's centre at y −23, so 4 px of it shows; Move and Scale at y 9, about two-thirds shown. Phone portrait (390 × 844) with the object near the top, and a big object clicked near the top (R25), give the same numbers. Phone landscape with the object centred is fine (Rotate at y 44). Roughly: any object whose ring centre is within about R + 87 px of the top, which in landscape is most of the upper half.
- **Why must-fix.** Before this round Move, Rotate and Scale were always on screen. Now a core verb can't be tapped on a phone. `hg.py` only picks targets near the middle of the view, so it passes.
- **Fix.** Pass the view (and edge) to `groupRingLayout`. If the outward fan doesn't fit, turn it toward the inside of the view, nearest angle first; at the top edge that means fanning down over the dimmed ring, which the operator already accepted for the all-around case. Same check for the all-around case and the label. Add a test with `at: {x: 640, y: 37}`, `from: {x: 640, y: 129}` in 1280 × 800, and a `hg.py` case with a target near the top.

## Should-fix

### S-1. The small ring is placed once and doesn't follow the ring

`object-halo.js:506` (`follow`), `object-halo.js:342` (`openGroup`).

- **Failure.** While a level is open, `follow()` skips its selection check but still calls `place()` every frame, so the dimmed ring keeps tracking the object. The group's ring has fixed pixel positions from the moment it opened. An animated object, a peer moving it, a window resize or a phone rotation leaves the lit Arrange and its items in one place and the dimmed ring's Arrange somewhere else; after a rotation from portrait to landscape the items can land off screen.
- **Confirmed by reading.**
- **Fix.** Keep the group's level placed from the live ring: store the group's ring button on the stack level and re-run `groupRingLayout` from its current rect in `place()`, or close the group level on resize or orientation change and when the ring moves by more than a few px.

### S-2. Shift+F10 or the menu key on an item inside the group reopens the ring

`app.js:6254` (R21's window keydown).

- **Failure.** HG-L7 says the context-menu key or Shift+F10 opens an item's halo. The R21 handler on the window runs for any focus outside a text field and calls `openOnSelection()`, which closes every level and rebuilds the ring. With focus on Rotate inside Arrange, the key closes the group instead of opening Rotate's card. If the browser then also sends `contextmenu`, it lands on the new ring's Arrange and reopens the group. The same was already true on the ring before this round, but HG-L7 now relies on it, and `hg.py` doesn't press either key.
- **Confirmed by reading;** whether the `contextmenu` also arrives depends on the platform.
- **Fix.** In the R21 handler, return early when `e.target.closest('.ohalo-item, .ohalo-label, .halo-item')` matches, and let the `contextmenu` path open that item's halo. Add the key to `hg.py` on desktop.

### S-3. Contents and layout apart (HG5): three things that would make the next group awkward

`object-halo.js:519`, `object-halo.js:528`, `object-halo.js:349`.

- **The change check sees only the top level.** `follow()` compares `objectItems(s).map(i => i.id)` against the ring. A group whose contents depend on state (a later group holding Hide or Show, Ungroup, Use) would change without the ring noticing. `flatItems` is exported but unused here; compare the flattened ids instead.
- **An item's card rebuilds the item from its `data-*` attributes.** `openCardFor` reads label, title and kind off the button, so an item that has an action and also holds items (HG-L1's "none, one or several") would show a card with no items. Use `haloItemOf.get(target)` for every item, not only groups.
- **A nested group always fans upward.** `from` falls back to `{x, y + 1}` unless the target is on `#ohalo-ring`. A group inside a group should fan away from its parent's centre; keep `at` on each stack level and pass it.
- **Confirmed by reading.** None of these breaks Arrange today.

### S-4. The tests don't cover the cases most likely to break

The model tests prove the tree, the fan, spacing and the all-around switch. Missing: the view's edges (M-1), the ring moving under an open group (S-1), Shift+F10 and the menu key (S-2), a tap on the lit Arrange stepping back (`hg.py` checks a tap outside and Escape, not this), a resize or rotation with the group open, and focus after stepping back from a card to the group. `window.__itemHalo` after stepping back carries only depth, group and label, so checks can't confirm the items are still the group's (N-4).

## Nits

1. **N-1 Names for screen readers** (`object-halo.js:317`). `aria-haspopup="true"` means a menu, but the popup is a group of buttons; add `aria-expanded` on the ring's Arrange while open, and name the lit copy as the way back ("Close Arrange"). "Arrange (3 more)" reads oddly; "Arrange, 3 items" is plainer.
2. **N-2 The mark looks clickable but isn't.** The circles reach 10 px past the button and have `pointer-events: none`. On the ring, a finger on them lands on the scrim and closes the whole halo. A transparent ring of hit area the size of the mark would fix it.
3. **N-3 Reduced motion.** The `.ohalo-sub` fade (120 ms) isn't in the `prefers-reduced-motion` rule (`index.html:811`); neither is the card's.
4. **N-4 `window.__itemHalo` after stepping back** (`object-halo.js:592`) loses items, note and `around`, and after stepping back to a card it loses the card's label. Keep the level's own record on the stack and restore it.
5. **N-5 Labels get very small** (`label-distance.js:19`). Half of 12 px is 6 px, hard to read on a phone. A minimum of about 0.75, or a 9 px floor, keeps them readable.
6. **N-6 Pad labels vanish from 60 m** with the avatar names. Pads are how people find their way; a longer range for `pad-label` may suit better. The operator's call.
7. **N-7 Every label's `transform` and `opacity` are rebuilt and written every frame** (`LabelOverlay.js:77`). Cheap with a few labels; caching the last value per label avoids style work with many.

## Answers to the prompt's questions

- **1. The rule.** A tap, Enter or Space on Arrange only opens its halo; `deps.run` never sees `arrange`. Items inside go through the same `useItem` as the ring, and Move, Rotate and Scale close everything, so the next halo starts on the ring. Inspect's ring, the corner halos, R15's timer, R28's click guard and `haloRun` don't assume Move is on the ring. The R21 keyboard path is the one exception (S-2).
- **2. The stack.** A tap outside, Escape, a tap on the lit item, a card from inside, a verb from inside, the ring closing and the object being deleted all leave no level behind and un-dim the ring. The gaps are the ring moving under an open group (S-1) and focus going to the page after a verb closes the halo (as before this round).
- **3. Placement.** Right for the big-object layout and page zoom (both use the same client px and `pageScale`); wrong near a view edge (M-1). The all-around case lays out correctly in the tests but isn't reachable with three items.
- **4. Touch and accessibility.** Long press inside the group, the catcher, a moving finger and Android's own `contextmenu` follow the ring's paths and look right. See N-1, N-2, N-3.
- **5. Contents and layout apart.** Yes for Arrange: `objectItems` is a tree and the small ring is one replaceable layout. See S-3 for what a second or nested group would trip on.
- **6. The labels.** The camera's world position is right for apparent size in first and third person, and works for any camera `stage.camera` returns. Nothing else styles those elements' `transform` or `opacity` (`.pad-label` sets only border and colours). The `translate` then `scale` about the bottom centre keeps the label's anchor in place. See N-5 to N-7.
- **7. Tests.** See S-4.
