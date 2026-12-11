Worked for 1m 3s

03d6aa8e3838f3ff0b469c483ba4749521991b70 — GPT-6.2

### Atrium outside implementation review — halos-1

Scope: Pinned implementation commit against base `6656e2968d60cecb44e90c2e9c7b380313089dec` and PREBRIEF-halos Rev 1.0.

Read-only review. No pushes, pull requests, or changes to deployed sites.

### 1\. Checkout and execution status

Clone failed. I attempted the requested Git clone, which returned exit status 128:

```text
Cloning into 'atrium-halos-review'...
fatal: unable to access 'https://github.com/joshmaurice/atrium/':
Could not resolve host: github.com
```

The GitHub comparison page was also inaccessible. However, retrieval of the individual source files at the exact pinned commit succeeded, including `app.js`, `index.html`, both halo modules, the pre-brief and the handoff.

This is therefore a source-only review. I could not independently run pnpm, the unit tests or the Playwright harness. The implementer's reported passing results are not independent verification.

### 2\. Verdict: CHANGES REQUESTED

There are concrete input-handling regressions and violations of the halo interaction contract visible in the source. In particular, moving controls inside the viewport introduces event-propagation problems that need to be addressed before release.

### 3\. MUST-FIX

### M1 — Halo clicks can re-enter pointer lock, including the scrim's closing click

Files: `apps/client/src/app.js:4014–4016`, `apps/client/src/halo-view.js:62, 137–151, 279–287`

Rules: R2, R3.

The halo elements are appended inside `viewport`. The existing viewport click listener requests pointer lock without checking the event's target:

```js
viewportEl.addEventListener('click', () => {
  if (modes.usePointerLock) viewportEl.requestPointerLock()
})
```

Opening a halo explicitly exits pointer lock, but it does not stop the opening click from bubbling to this listener.

The same problem applies to the scrim, sheet controls and chips. When pointer-lock mode is enabled:

* Opening the gear can immediately request pointer lock again.

* Clicking a sheet control can request pointer lock.

* Clicking the scrim can close the halo and request pointer lock, rather than merely closing the halo.

This is a direct consequence of the new DOM ancestry and the existing event listener. GitHub +2

Suggested fix: In halo mode, restrict the viewport's pointer-lock request to actual canvas clicks. Audit the other viewport listeners for the same assumption about event ancestry. Preserve the classic path if exact legacy behavior is required.

Regression test: Enable mouse-lock mode, exit the current lock, open each halo, operate its controls and dismiss it via the scrim. Assert that pointer lock remains disengaged until an intentional canvas click.

### M2 — Saved-world navigation errors are hidden by the automatic closing of the sheet

Files: `apps/client/src/halo-view.js:211, 294–296`, `apps/client/src/app.js:445–506`

Rules: R6; preservation of existing saved-world behavior.

Choosing a saved world starts an asynchronous connection operation. The existing handler reports failures by writing to `wbError`.

The new halo handler independently closes the sheet in a microtask whenever the saved-world selector changes:

```js
sections.worlds.addEventListener('change', (e) => {
  if (e.target?.id === 'wb-select')
    queueMicrotask(() => close())
})
```

The sheet therefore closes before the connection outcome is known. The error element remains inside the hidden sheet.

The user can choose a world, encounter a connection failure and receive no visible explanation from the saved-world error line. Before the relocation, that line was in the visible world browser. GitHub +2

Suggested fix: Close the sheet on successful navigation, or present failures through a persistent visible notification. Do not close unconditionally on the initiating DOM event.

Apply the same audit to Connect and Load, which are also closed through unconditional click listeners.

Regression test: Force a saved-world connection failure after choosing it from My worlds. Verify that the failure is readable without having to reopen a halo.

### M3 — The sign-in notice can be hidden precisely when the user needs it

Files: `apps/client/src/halo-view.js:145–147`, `apps/client/src/app.js:183–184, 3955–3959`

Rules: signin-sync I4, R9.

There is a more consequential problem with hiding the notice than simply its absence during normal halo use.

Consider a failed logout:

* The user opens Account.

* They press Logout.

* The request fails.

* The existing failure handler writes the logout-failed notice.

* The Account sheet stays open, but its notice container remains hidden.

The user receives no visible explanation for why logout failed. The same problem can arise when another tab changes the authentication state while Account remains open.

The notice writer does not reveal the container or close the halo. GitHub +2

I recognize that §12 explicitly records hiding the notice as an implementation decision. However, that decision does not preserve the earlier failure-reporting behavior in these cases.

Suggested fix: Keep authentication notices visible above an open halo, reposition them while a halo is open, or close the halo when an important new authentication notice arrives.

Regression test: Return an HTTP 500 from the logout endpoint while Account is open. Assert that the failure notice is visible and that the user remains signed in.

### 4\. SHOULD-FIX

### S1 — Focus restoration is incomplete, and pressing the same icon from a sheet does not close it

File: `apps/client/src/halo-view.js:127–151, 180–200, 259–296`

Rules: R2, R5.

`close()` defaults to not restoring focus. Several paths use that default, including scrim dismissal and automatic dismissal when an item becomes unavailable.

Additionally, `openHalo()` only treats a second press of the same icon as dismissal if no sheet is open:

```js
if (open === which && !openItem) {
  close({ focusIcon: true })
  return
}
```

When a sheet is open, pressing its parent icon returns to the arc instead of closing the halo altogether.

Both behaviors differ from the stated interaction rules. GitHub +1

Suggested fix: Define one explicit dismissal policy. Ordinary dismissal restores focus to the parent icon; navigation and mode-changing actions may deliberately return focus to the canvas instead. Pressing the active parent icon should dismiss both its arc and its sheet unless the operator explicitly chooses different behavior.

### S2 — Changing state can still rebuild controls underneath a press

File: `apps/client/src/halo-view.js:153–175, 190–201, 259–275`

The change-only rendering approach is good and addresses the original every-tick rebuild problem. However, it does not fully support the handoff's stronger claim that a press cannot be lost.

The render key includes item titles. Those titles can change on a connection update, authentication update or world-name change, without changing the structure of the menu.

When that happens:

* The arc's buttons are replaced.

* All sheet tabs are replaced, including the Close button.

* Focus is restored by item ID for the arc but not for the sheet tabs.

* A button pressed before the update may no longer exist at release.

GitHub

Suggested fix: Reconcile buttons by item ID. Update their text, titles, icons and disabled states in place. Only insert or remove buttons when menu membership changes.

Test: Hold a press on an arc item or sheet tab while a remote update changes the world's name. Release it and verify correct activation.

### S3 — Home's action does not enforce its own availability rule

Files: `apps/client/src/app.js:5176–5207`, `apps/client/src/halo-model.js:68–72`

The model disables Home while connecting or already home. The action itself checks only for a username and a constructible destination.

There is no execution-time check of the same availability rule. The menu's current rendering is therefore the only guard against a redundant or overlapping Home action.

There is also a difference in error handling: the disconnected Home path reports its connection error to the console, whereas the connected path writes to the saved-world error element, which may be hidden. GitHub +2

Suggested fix: Use `homeReason(haloState())` inside `goHome()` before initiating navigation. Give both Home paths a user-visible failure message.

The existing use of the account server's base address rather than the currently visited world's address is appropriate for cross-origin navigation.

### S4 — The keyboard navigation state can become stuck when a halo takes focus

Files: `apps/client/src/app.js:4037–4068`, `apps/client/src/halo-view.js:150, 216`

The navigation keydown and keyup handlers both require the canvas to be the event target.

Opening a halo deliberately transfers focus away from the canvas. If a movement key was pressed while the canvas had focus and released afterward, the app's keyup handler will not deliver that release to the navigation controller.

This is a source-level input risk; I did not reproduce it in a browser or verify whether another lower-level handler independently clears the navigation state. GitHub +1

Suggested fix: Clear active navigation input when opening a halo. Ensure that releases of previously accepted movement keys are processed even after focus has moved.

Test: Hold W, open the gear using the mouse, release W and verify that movement stops.

### S5 — The world-action controls still have an in-flight refresh hazard

File: `apps/client/src/app.js:367–377, 434–443, 508–574`

The ordinary relocation of the visibility switch and Delete appears sound. However, the complete list refresh destroys and recreates the controls, even if a visibility request is pending.

The pending-request guard in `wbSyncChoice` is associated with the old selector's disabled state. A subsequent list rebuild creates another selector and another set of controls.

This can discard the original disabled state and allow another operation before the first finishes.

This may be inherited from the classic implementation; I could not compare the complete base diff. I would not classify it as a proven new regression, but the new independent world-action container makes this an appropriate time to cover the case.

Suggested fix: Maintain pending world mutations separately from the DOM elements, and apply that state whenever the controls are rebuilt.

Also refresh the halo explicitly on the empty-list return at line 377, rather than relying on an unrelated later refresh.

### S6 — The planet's connection state is not reliably exposed through its accessible name

Files: `apps/client/src/halo-view.js:49–52, 240–242`

The connection badge changes color, and the planet's `title` changes. Its explicit `aria-label`, however, remains fixed at `This world`.

An explicit accessible name generally takes precedence over a title. Consequently, screen-reader users may not hear the connection status when focusing the planet.

The dialog also has no explicit accessible name, and the menu and tab roles are not accompanied by the usual arrow-key navigation behavior.

Suggested fix: Update the planet's accessible label alongside its title, provide an accessible name for each sheet, and either implement the expected menu/tab keyboard behavior or use simpler native button semantics.

### S7 — The clipboard failure explanation is not always accurate

Files: `apps/client/src/halo-view.js:302–308`, `apps/client/src/app.js:5214–5215`

The chip correctly delegates its paste decision to the existing Paste button's disabled state.

However, every unavailable state produces a message telling the user to turn on Edit, even when Edit is already enabled and Paste is temporarily unavailable for another reason.

Suggested fix: Distinguish being outside Edit from being temporarily blocked while editing. Reuse the existing Paste availability explanation where possible.

### 5\. NIT

N1 — Unnecessary DOM writes on the hot refresh path. `halo-view.js:250, 257`

The Done and clipboard chips assign their `aria-label` attributes unconditionally when present. This is inconsistent with the otherwise careful change-only refresh implementation. Compare the attribute before assigning it.

N2 — Sheet controls have relatively small touch targets. `index.html:705–707`

Tabs are 34 × 30 pixels, and Close is 30 × 30 pixels. The arc items themselves meet the 44-pixel requirement, so this is not a direct violation of R4's arc sizing rule. Nevertheless, larger sheet navigation targets would make the mobile interface more comfortable.

N3 — Arc spacing uses arc length instead of chord length. `halo-model.js:139–148`

The formula gives the requested separation along the circumference rather than the straight-line distance between item centers. The existing sizes appear to leave enough margin for the current menus, but if `gap` is intended as a guaranteed physical clearance, use:

r_{\\min}=\\frac{\\text{size}+\\text{gap}}
{2\\sin(\\Delta\\theta/2)}

This is a mathematical precision issue rather than a demonstrated overlap defect.

### 6\. What I checked and found satisfactory

| Area                                     | Source-review result                   |
| ---------------------------------------- | -------------------------------------- |
| Separation of model and view             | Good                                   |
| Guest versus signed-in menu membership   | Good                                   |
| Edit versus Inspect availability         | Good                                   |
| Existing static control relocation       | Good in the inspected paths            |
| Public/Delete relocation                 | Good in ordinary operation             |
| Visibility note relocation               | Good                                   |
| Sign-out cleanup of relocated controls   | Good                                   |
| List rendered before halo initialization | Explicitly handled                     |
| Deleting the current world               | Existing return-home handler preserved |
| Clipboard snapshot reuse                 | Good                                   |
| Paste dispatch                           | Existing handler reused                |
| Done dispatch                            | Existing mode setters reused           |
| Ordinary edit-tick refresh               | Mostly change-only                     |
| Escape interception                      | Correct capture-phase approach         |
| Planet connection colors                 | Appropriate                            |
| Classic-layout initialization            | Appears correctly gated                |

### Moved controls and world-list ownership

I particularly checked the previously problematic relocation of the visibility note.

The view captures references to the static controls before moving any of them. That avoids the temporary loss of document lookup access when a parent has been detached during construction.

The dynamically created visibility switch and Delete button are transferred into the world-action container. A fresh world-list render clears both their former list and their new container, and sign-out also clears the new container.

There is an explicit initialization repair for a list populated before the halo view exists. I found no definite duplicate-control defect in these ordinary paths.

### Existing mutation behavior

Public and Delete continue to derive their target from the existing chosen-world logic. Choosing a saved world still invokes its original connection handler. Deleting a non-home world that the tab occupies still invokes the established return-home path.

The clipboard chip delegates to the existing Paste handler instead of introducing a second implementation of object insertion.

These are good architectural decisions: this round primarily changes presentation instead of duplicating established application behavior.

### Escape and the classic layout

The capture-phase Escape listener consumes Escape while a halo is open, preventing the ordinary document-level Escape handlers from also processing it. That is the intended approach for protecting the selection's go-up operation.

The early HTML class test and conditional view creation also provide a reasonable classic-layout escape hatch. I did not find an obvious classic-mode CSS leak in the inspected halo styles.

However, I cannot certify exact classic-mode equivalence without the complete base comparison and browser runs.

### 7\. Test coverage and review limitations

The handoff reports the following:

| Test group                   | Implementer's result    | Independently verified |
| ---------------------------- | ----------------------- | ---------------------- |
| Full client suite            | 1,934 passed, 1 skipped | No                     |
| Halo model                   | 21 tests                | No                     |
| Portrait browser             | 40/40                   | No                     |
| Landscape browser            | 40/40                   | No                     |
| Desktop browser              | 40/40                   | No                     |
| Selected classic regressions | Passed                  | No                     |
| Complete classic harness     | Not run                 | No                     |

The reported coverage is useful, but the complete 28-script regression set was not run even by the implementer. GitHub

My outstanding verification limitations are:

* Git checkout and complete base diff were unavailable.

* Neither the unit suite nor the real-server browser harness could be executed.

* I could not exhaustively audit all DOM lookup sites or all 12 modified harness scripts.

* Pointer-lock behavior, concurrent touch gestures, focus transitions and asynchronous failure cases require browser verification.

* All findings above are static source findings or explicitly identified source-level risks, not experimentally reproduced failures.

### 8\. Release recommendation

CHANGES REQUESTED — three must-fix findings, seven should-fix findings and three nits.

I would retain the overall halo architecture. The main problems are at the boundary between the existing application and its new UI: event propagation, failure-message visibility and focus management.

Before PROD, I would require fixes and real-browser regression tests for M1–M3, particularly the mouse-lock interaction and failed logout. Those are relatively contained changes and should not require revising the halo concept or introducing server or protocol changes.

I would also include the S1 dismissal/focus correction in the same revision, since it is small and directly concerns the agreed interaction contract.

Reviewed target: `03d6aa8e3838f3ff0b469c483ba4749521991b70`

Review type: Source-only, GPT-6.2. No repository or deployment modifications made.
