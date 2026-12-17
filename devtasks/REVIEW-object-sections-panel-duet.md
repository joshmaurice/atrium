# Fresh check: object sections, step 5, parts 2 and 3 (the Edit panel goes)

**Reviewed:** `joshmaurice/atrium`, branch `claude/object-sections`, pinned commit `7f27a6f3189a86efedfbb37d217d040ef2103e71`.
The change is `9304990..7f27a6f` (part 2 `0d8b8e7`, part 3 `7f27a6f`). The tip `219ec76` adds only notes and the prompt.
Review only: nothing in the repository was changed, committed or pushed.

## Verdict

**Fit to go on. No must-fix, 2 should-fix, 8 nits.**

The new cards, the name card, Lights… and the messages over the view do what the prompt says, and the operator's
decisions cause no fault I could find. The two things worth fixing first:

- **S-1:** Escape pressed while the Behaviour or Rename card is open, with the focus outside it, goes up a level or
  deselects instead of only closing the card. The Destination card is handled; these two aren't.
- **S-2:** The new rules in the card modules are well tested, but the wiring in `app.js` isn't. Ten deliberate breaks in
  `app.js` and `object-halo.js` left every test passing.

## Tests run

- `pnpm install --frozen-lockfile`, then `(cd apps/client && node --test tests/*.test.js)` at the pin:
  **2,295 tests, 2,294 pass, 1 skipped, 0 fail**, the same as the build session.
- **Mutation checks** on a scratch copy of the whole repo. Each break was applied alone, the client suite was run, and the
  file was put back. Results are under S-2.
- **Cost probe:** building the Lights… list (`unseenNodes`) on synthetic worlds took about 0.15 ms at 1,000 nodes,
  0.6 ms at 10,000 and 2.2 ms at 50,000, and the result is cached.
- **Browser checks** `os6.py` and `os9.py` were **not run**: there is no Playwright browser here, and the prompt says
  they needn't be tried. So nothing about focus, layout on a phone or what is drawn was seen in a browser.

## Findings, most severe first

### S-1. Escape outside the Behaviour or Rename card goes up a level or deselects

- **Where:** `apps/client/src/app.js:2051–2106` (the page's Escape handler). It closes the Destination card, the Library,
  the Model form and the teleporter form first, but has no branch for `behaviorCard` or `renameCard`.
- **Scenario:** In Edit, a part is selected and its Behaviour or Rename card is open. The user taps the view or the ring
  (focus leaves the card) and presses Escape. The handler runs `escapeTarget` and `selectForEdit(up.node)`: the selection
  moves up to the parent, or clears. The card then closes only because the selection changed (`behaviorCard.sync`,
  `renameCard.sync`). The user meant to close the card and has also lost the selection. With the focus inside the card,
  the card's own keydown stops the key, so that case is fine.
- **How confirmed:** by reading the handler and both cards' `sync`. Not run in a browser.
- **Fix:** add branches like the Destination card's, before the Edit branch:
  `if (behaviorCard?.isOpen()) { behaviorCard.close(); return }` and the same for `renameCard`, keeping the card open
  while a save waits, as the Destination card does with `waiting`.

### S-2. The `app.js` wiring has no tests: ten deliberate breaks went unnoticed

- **Where:** `app.js` (`openBehaviorCard` ~6685, `sendRename` 3470, the edit answers 3972–3997, `haloShowPanels`,
  `runnerStatus`, the Lights… cache and choice) and `object-halo.js:151`.
- **Verified by running.** Each break was applied alone and the whole client suite run:

  | Break | Result |
  |---|---|
  | Rename card stays open on another selection (`rename-card.js`) | caught |
  | Rename card takes an answer for another seq | caught |
  | Another owner's rename overwrites what's typed | caught |
  | Same file picked twice isn't read again (`graph-import-panel.js`) | caught |
  | Behaviour card: direct Import… Cancel goes to settings, stays on another selection, file button counted as typing | caught (earlier run, single test file) |
  | Name card's `about` shown for items; Lights… outside Edit; `placeViewCard` ignores `above`; `noneText` dropped | caught (earlier run, single test file) |
  | Label tap without `press.canClick` (`object-halo.js:151`) | **survived** |
  | `haloShowPanels` shows the Edit panel again with the halos | **survived** |
  | `runnerStatus` no longer says `none` | **survived** |
  | Import… opens no file chooser | **survived** |
  | A second rename allowed while one is pending (`sendRename`) | **survived** |
  | A refused rename said twice (card and page) | **survived** |
  | Lights… list not refreshed after a reparent | **survived** |
  | Settings… keeps an unsaved pick instead of what is saved | **survived** |
  | Rename card can send for an object that isn't the selection | **survived** |
  | A Lights… choice not checked again before it's used | **survived** |

- **Scenario:** any later edit to `app.js` can undo one of these rules (the panel back in sight, a double message, a
  rename for the wrong object) with the suite still green.
- **Fix:** the rules are small enough to pull out of `app.js` into a testable helper, the way `rename-card.js` and
  `behavior-card.js` were: for example a `behaviorCardOpenPlan({ view, waiting, open, parsed, importOpen })` that returns
  whether to reload the form, open the importer and click the chooser; and a `renameRoute` that decides card or page for
  each answer. Add one test for the label's lift guard in `object-halo`'s tests, and one that `haloShowPanels` never
  shows `editPanel` while the halos are on.

### N-1. A rename that gets no answer is silent if its card was closed

- **Where:** `app.js:3990–3997`. On `edit:unknown`, only `renameCard?.onAnswer` is called. `onAnswer` returns false when
  the card is closed or shows another object (`rename-card.js:107`), and nothing else is said. The refusal path at
  3982–3988 does fall back to `showEditError`.
- **Scenario:** rename, close the card or select something else, and the answer never comes. Nothing says so. In practice
  `edit:unknown` comes just before the connection drops, which says its own thing, so the user is rarely left guessing.
- **How confirmed:** by reading.
- **Fix:** `if (!renameCard?.onAnswer(seq, 'unknown')) showEditError(RENAME_NO_ANSWER)`, for typed renames only, as the
  refusal does.

### N-2. Rename card's Save is enabled while another object's rename is pending

- **Where:** `rename-card.js:52–60` (`held` follows only `editDispatchBlocked()`); `app.js:3473` (`sendRename` returns
  `{}` while `pendingRename` is set); `app.js:2775` disables the name only when the pending rename is the selection's.
- **Scenario:** rename A from its card, select B straight away, open Rename… and press Save before A's answer comes. The
  button was enabled, and the press is refused with "Not possible just now". The window is one round trip.
- **How confirmed:** by reading. The "second rename allowed" break in S-2 shows no test covers this path.
- **Fix:** pass `blocked: editDispatchBlocked() || !!pendingRename` to `renameCard.sync`.

### N-3. A corner halo can open over an open card

- **Where:** `halo-view.js:217` (`openHalo`) closes no cards. `haloOpenChange` (`app.js:6959`) closes the Destination,
  Behaviour and Rename cards and the model gate, but only when an object's ring opens.
- **Scenario:** with the Behaviour or Rename card open, tap the planet or the gear. The corner's halo opens and the card
  stays open under it, so two things are over the view. Both can still be closed, so nothing is stuck. The Destination
  card already behaved this way before this change.
- **How confirmed:** by reading.
- **Fix:** have the corner halo's open call the same closing as `haloOpenChange(true)`.

### N-4. Paste's note puts the raw name in a message that keeps line breaks

- **Where:** `app.js:4347` builds `Pasted “${name}”…` from the raw name. Other text in the change goes through
  `shownText`. Notes are shown with `white-space: pre-line` (`halo-message.js` and its CSS in `index.html`).
- **Scenario:** a pasted object whose name holds a line break, or a very long name, adds lines to the note. It is
  `textContent`, so it is never markup. This only matters if such names can exist (for example from a model file).
- **How confirmed:** by reading.
- **Fix:** `shownText(name)`.

### N-5. Opening a card or changing the selection wipes a note that may still matter

- **Where:** `clearEditError` (`app.js:3527`) also clears the message over the view. It runs on every selection change
  (`app.js:2977`), in `openBehaviorCard` and `openRenameCard`, and in `sendRename`. The model-failed message, shown with
  `showEditError`, replaces a Paste note that is still up.
- **Scenario:** Paste says what it left out, and the user taps the pasted object or opens its Behaviour card. The note
  goes before it was read. A model that fails right after a Paste replaces the Paste note.
- **How confirmed:** by reading.
- **Fix:** let notes (`{note:true}`) survive `clearEditError` and go only on their own timer or close; keep clearing
  refusals as now.

### N-6. "Clip 'X' not found" is said only inside the clip list

- **Where:** `model-animation-panel.js:95` ('clip-missing'). With the panel gone, this line is seen only where the Choose
  clip list is offered.
- **Scenario:** a model whose saved clip has gone, offered no list (for example one clip or none), never says that its
  saved clip is missing.
- **How confirmed:** by reading. Not tried with such a model.
- **Fix:** add the line to the name card's lines in `aboutObject` when the status is 'clip-missing'.

### N-7. Import… after a cancelled chooser shows the earlier file

- **Where:** `graph-import-panel.js:656–669`. `open()` keeps `state.parsed` and maps it again for the new object.
  `openBehaviorCard` (`app.js:6699–6702`) clicks the chooser, whose value is emptied on click.
- **Scenario:** import a file for object A, later choose Import… on object B and cancel the chooser. The card shows A's
  file, mapped for B, and its name is shown. Saving puts that file's graph on B. It is honest (the file name is shown),
  but the user didn't pick a file this time.
- **How confirmed:** by reading.
- **Fix:** on a fresh Import… from a ring, forget the earlier file (`state.parsed = null`) before the chooser opens, or
  leave as is if keeping it is intended.

### N-8. An importer save whose card was closed is silent (pre-existing)

- **Where:** the importer's two-stage Save (`graph-import-panel.js`, `close()` at 672 drops `pending`).
- **Scenario:** Save, then close the card or change the selection between the two writes. The second write isn't sent
  and nothing says so, leaving the object with its `objectId` but no behaviour. A save that succeeds after the card was
  closed is not said either. This was the same in the panel, so not caused by this change, but the card makes closing
  easier.
- **How confirmed:** by reading.
- **Fix:** say the outcome over the view when the card isn't showing, as `showBehaviorError` already does for refusals.

## Answers to the prompt's questions

1. **Left behind in the panel:** nothing needed was found. The read-only lines (problem with the name, group, credits,
   model and its state, spawn note) are in the name card (`aboutObject`). Refusals go over the view
   (`showEditError` → `haloMessage`). See N-6 for the one line that is only in a list.
2. **Code that thinks the panel can be seen:** none found. Nothing focuses, scrolls to or measures it; it is
   `visibility: hidden`, so Tab can't reach it; `boxSurroundings` ignores it. Init runs `hideHaloPanels(); haloShowPanels()`
   and `haloShowPanels` skips it with the halos on. Edit off and on, Inspect, reconnect and world change go through the
   same paths. That skip is untested (S-2).
3. **Rename:** accepted, refused and unanswered are each said once, in the card if it is open on that object, else on the
   page for a refusal. Another owner's rename doesn't overwrite typing; a delete or a selection change closes the card;
   the card sends only for the selection. Gaps: N-1 (unanswered with the card closed), N-2 (second rename).
4. **Behaviour's card:** Settings… starts from what is saved unless a save waits. The importer resets its mapping per
   object, so a half-mapped graph isn't kept for the wrong object. Closing between the two writes: N-8.
5. **File chooser:** opens on a fresh Import… or when nothing is parsed, inside the tap. Same file twice is read again
   (tested). Cancelled: N-7.
6. **One thing over the view at a time:** the cards close each other and the number box when a ring opens; the corner
   halos don't (N-3). Nothing is left without a way to close it.
7. **Tap on the name:** guarded by `press.canClick`, so it can't fire from the press that opened the ring, a step back
   or a long press; the ring is inert under levels. The guard is untested (S-2).
8. **`unseenItem` cache:** dropped on reparent, add, remove, rename and on sets of `extras`, the model and `mesh`; a new
   world brings a new SOM. A light moved, given a mesh, removed or a model arriving later all refresh it. The choice is
   checked again before use.
9. **Lights and cameras:** Move, Rotate, Scale, Hide, Grouping, Behaviour and Undo work as for any node; Duplicate and
   Copy say "attached" and are disabled; Delete asks when it can't be undone. Avatars and parts of external models are
   left out of the list (`bareNodes`).
10. **`runnerStatus` 'none':** only `behavior-form` reads it, and 'none' shows nothing. The classic page is the same.
11. **Text from others:** everything is `textContent`, and names go through `shownText`, except N-4.
12. **Messages:** a refusal is never hidden by an Edit message. Notes can be wiped too early: N-5.
13. **Keys and focus:** keys inside a card stay there (it stops them; its Enter and Escape are its own). Escape from
    outside: S-1. Where focus lands after each way out was not seen in a browser.
14. **Classic page and Inspect:** the classic page keeps the panel, the importer's own open button and Remove. Inspect is
    unchanged.
15. **Cost:** light. See the probe numbers above; the per-frame syncs do little when no card is open.
16. **Rights:** everything is behind `modes.edit`, and the server still decides every write.
17. **Tests:** the card modules and `halo-model` are well covered; the `app.js` wiring isn't (S-2).
18. **Anything else:** nothing beyond the findings.
