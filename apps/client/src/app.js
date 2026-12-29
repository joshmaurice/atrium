// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

import * as THREE from 'three'
import { AtriumClient }          from '@atrium/client'
import { LabelOverlay }          from './LabelOverlay.js'
import { Stage, PointerInputBridge, initDocumentView, createSkyLoader, buildAvatarDescriptor, buildTeleporterDescriptor, buildPrimitiveDescriptor, setNodeVisible, applyVisibility, visibleHits } from '@atrium/renderer-three'
import { register, login, logout, me } from './auth.js'
import { computeWsUrl, guestStartUrl, addressToShare, buildWorldWsUrl, resolveWorldAddress, worldAddressKey, isValidDestination, shouldUseFileBase, sameOriginAsAccount } from './wsUrl.js'
import { createTeleportTrigger, TELEPORT_TRIGGER_RADIUS, nearSpawn, padNearSpawn } from './teleport-trigger.js'
import { isTeleporter, teleporterDestination, DESTINATION_FIELD } from './teleporter-marker.js'
import { teleporterLabel, truncateMiddle } from './teleporter-label.js'
import { syncPadLabels } from './pad-labels.js'
import { teleportFailureMessage, evictionMessage, codeToReason, formatDestination } from './teleport-failure.js'
import { TransformControls } from 'three/addons/controls/TransformControls.js'
import { resolveScopedSelection, topLevelAncestor } from '@atrium/interaction'   // selection-parts T13
import { createEditModes } from './edit-modes.js'
import { createEditTracker, createBehaviorHold, handleUpdate, sanitizeTransform, TRANSFORM_FIELDS, REMOVED_MESSAGE } from './edit-gesture.js'
import { CLICK_SLOP_PX, pickEditSelection, isSelectClick, nodeForHitObject, findNodeObject, isNodeObject, selectionPath, breadcrumbItems, escapeTarget, DUPLICATE_NAME_MESSAGE } from './edit-selection.js'
import { createHandlePress } from './edit-press.js'   // selection-parts T17
import { createTouchNav, TOUCH_LOOK_SLOP_PX, STICK_RADIUS_PX } from './touch-nav.js'       // touch-nav T2
import { createBehaviorForm, behaviorRowAction, NONE_LABEL, CUSTOM_LABEL, ENABLE_DECLINED } from './behavior-form.js'
// scripting-4d-1 (G6) — the importer's panel, beside the template list.
import { createGraphImportPanel } from './graph-import-panel.js'
import { clipsFor, clipsForNode } from './behavior-clips.js'
import { objectNameOf } from './object-name.js'
import { createBehaviorRunner } from '@atrium/behaviors/runner'
import { TEMPLATE_IDS, TEMPLATE_LABELS } from '@atrium/behaviors/templates'
import { worldPosition, subtreeSome } from './world-position.js'
// scripting-4d-1 G-L4 — the read-only `matrix` / `globalMatrix` pointers the
// behaviour runner injects: the SAME `@atrium/som` implementation the page's
// own `worldPosition` re-export uses.
import { localMatrix, worldMatrix } from '@atrium/som'
import { quatToEulerDeg, eulerDegToQuat } from './rotation-degrees.js'
// `firstFreeName` is imported for the guard's sake only: app.js no longer calls
// it, but the name still appears in app.js as the key of the dep the Model form
// reads (`deps.firstFreeName`), and `import-guard.test.js` requires any of a
// module's exports that appears in app.js to be in its import list (V2).
import { palettePlacement, paletteName, teleporterName, copyName, modelName, firstFreeName } from './edit-palette.js'
import { createModelForm, createFormGate, middleTruncate, modelNameFromFile } from './model-form.js'
import { uploadModelFile, uploadProblem } from './model-upload.js'
import { createStoredFiles } from './stored-files.js'
import { newObjectId } from '@atrium/client/object-id'
import { createTeleporterForm } from './teleporter-form.js'
import { createLibraryGrid, libraryAnswerError, libraryTilesKey } from './library-grid.js'
import { loadCatalog, storedUrl, EMPTY_CATALOG } from './library-catalog.js'
import { createSkyPicker, skyOptionsKey, SKY_NONE, SKY_CUSTOM } from './sky-picker.js'
import { createDiagnosticListeners } from './model-listeners.js'
import { fetchModel, fetchImage } from '@atrium/client/model-fetch'
import { createModelBridge, countVertices, measureBounds, specTemplateKey, MODEL_STATUS, createModelAnimations, readGlb, glbImages, imageHeader } from '@atrium/renderer-three'
import { createAnimationControls, MODEL_ANIMATION_FIELD } from './model-animation-panel.js'
import { prepareDuplicate, duplicateRuleProblem, prepareRestore, DUPLICATE_OFFSET_X, ownNodeProblem, isReferenced } from './edit-duplicate.js'
import {
  groupPlan, ungroupPlan, groupName, moveValue, moveProblem, moveTargets, hasMoveTarget, breadcrumbText, bareNodes, bareNodesKey, isBareNode, isEmptyGroup,
  regroupCounts, ungroupUndoProblem, moveUndoProblem, deleteUndoProblem, MOVE_REASONS, BOUNDS_REASON,
} from './edit-group.js'   // grouping GR8
import { treeBoundsProblem } from '@atrium/client/add-spec'   // grouping GR4 (the client's copy)
import { parentFrameOffset } from './part-transform.js'   // selection-parts T11
import { copyObject, preparePaste, renamePaste, treeMembers, partsSummary, partsText, descriptorPartsSummary, creditLines, behaviorSummary, behaviorSummaryLines, refsRecordText, shownText, VISIBILITY_NOTE, partCopyProblem } from './copy-paste.js'   // copy-objects K4–K9; subtree-add T6; selection-parts T11
import { createStructureTracker, countDescendants, collectSubtree, structuralBlockReason, editBlocked, fieldsDisabled, isActiveCameraStale } from './edit-structure.js'
import { createEditUndo } from './edit-undo.js'    // Phase 3 step 2 (Y1, Y4)
import { editKeyAction } from './edit-keys.js'   // edit-tweaks (K3, Z4)
import { withNewObjectId } from './object-identity.js'   // scripting-4b-1 E7
// scripting-4c AC6 — the pure parts of a click outside Edit mode: the aim, the
// page's pre-check, the notice texts, and the transient notice element.
import { behaviorAim, activateNoticeText, activateClickTarget, performActivateClick, createActivateNotice } from './activate-click.js'
import { isPicture, largestImage, PICTURE_OPENS_FIELD } from './picture.js'   // pictures-notes
import { noteOf, noteFrom, noteWords, opensLarge, opensField, buildNoteDescriptor, NOTE_FIELD, NOTE_OPENS_FIELD } from './note.js'
import { createNoteCard, noteCardElements } from './note-card.js'
import { createNoteWords, cardFace } from './note-words.js'
import { indexShown } from './shown-objects.js'
import { readUploadFile, saysPicture } from './picture-file.js'
import { createLargeView } from './large-view.js'
import { createOpenMarks, MARK_TEXT } from './open-marks.js'
import { withinActivateReach, ACTIVATE_LOOKS_SMALL, boundsSphere, activateReachOf } from '@atrium/behaviors/behavior-spec'   // halos-2 R19, R24
import { worldBounds } from '@atrium/som'                                     // halos-2 R24
import { hostStatusText } from './host-status.js'        // scripting-4b-1 E8
import { setIfChanged } from './dom-write.js'   // small-fixes R4
import { createAuthSync, createConnectPath, NOTICE, ownLoginPlan } from './auth-sync.js'   // signin-sync I2–I4, r2 J1/J2; small-fixes R1
import { createHaloView } from './halo-view.js'   // halos-1
import { createObjectHalo } from './object-halo.js'               // halos-2
import { createThickOutline } from './thick-outline.js'           // halos-2 R26
import { createHaloSpotlight } from './halo-spotlight.js'         // halos-2 §13.2
import { goNearSpot } from './go-near.js'                          // halos-2 §13.3
import { createReconnector, tabMemory, keepAvatarColour, TICK_MS } from './reconnect.js'   // reconnect RC1–RC6
import { PAD_LABEL_RANGE } from './label-distance.js'                // halo-groups HG7 (N-6)
import { createNumberBox, NUMBER_BOX_MODES, plainNumber } from './number-box.js'   // object-sections OS-D5, OS-L7
import { createHaloMessage } from './halo-message.js'   // object-sections S-2
import { createDestinationCard, destinationCardElements } from './destination-card.js'   // object-sections OS-L5
import { createAddCard, addCardElements } from './add-card.js'   // object-sections §22
import { createBehaviorCard, SETTINGS, IMPORT } from './behavior-card.js'   // object-sections §30
import { createRenameCard, renameCardElements, RENAME_NO_ANSWER } from './rename-card.js'   // object-sections §33
import { wantRing, ringDecision } from './auto-ring.js'
import { createWholeScaleHandle, proportionalScale } from './whole-scale.js'   // object-sections OS-L8

/** reconnect — this tab's sessionStorage, or null where the page has none. */
const tabStorage = (() => { try { return window.sessionStorage } catch { return null } })()
/** reconnect RC-L4 — every connect's avatar, in the tab's one colour. */
function avatarDescriptor() { return keepAvatarColour(buildAvatarDescriptor(), tabStorage) }
import { homeReason, commonsReason, WORLD_EDIT_IDS } from './halo-model.js'
import { createCopyAddress } from './copy-address.js'   // halo-small B
import { slugFromName } from './world-names.js'

// halos-1 (PREBRIEF-halos.md) — the gear and the planet replace the bars at the
// top, unless the address asks for the old layout (HL-L8, R12: `?bars=classic`,
// which the harness uses). The same test sets `html.halos` in index.html's
// head, before the first paint. `var`: functions above the view's creation (at
// the end of this file) call `refreshHalos()` and may run first.
const HALOS_ON = new URLSearchParams(window.location.search).get('bars') !== 'classic'
var halos = null
// halos-2 — the object halo (object-halo.js); null on the classic page (R23)
var objectHalo = null
// R16 — the handles wait until Move, Rotate or Scale is picked from a ring
var handlesHeld = false
// edit-mode EM1 (PREBRIEF-edit-auto-off.md) — Edit came on by itself (a hold, or something added), so it ends by itself
var editAuto = false
var skyAsked = null    // edit-mode EM6 — the sky chosen here (its texture): what the picker says of it is shown, Edit on or not
var spentTap = null    // edit-mode EM2 — the tap away that ended Edit: a double-click's second click is part of it
// R26 — the bolder outlines, drawn from the BoxHelpers' own measure
var outlineThick = null
var inspectOutlineThick = null
var haloConnection = 'off'   // the last `setConnectionState`, for the planet
/** halos-1 — bring the halos up to date; nothing in the classic layout. */
function refreshHalos() { halos?.refresh(); objectHalo?.refreshCorner() }

// ---------------------------------------------------------------------------
// DOM refs
// ---------------------------------------------------------------------------

const worldUrlInput = document.getElementById('worldUrl')
const wsUrlInput    = document.getElementById('wsUrl')
wsUrlInput.value    = computeWsUrl(window.location)
const loadBtn       = document.getElementById('loadBtn')
// Capture account-server WS base at startup
const accountWsBase = computeWsUrl(window.location)
const connectBtn    = document.getElementById('connectBtn')
// halos-1 (the operator at DEV) — Connect goes to the address in the box even
// while connected (the connection moves, as a teleport does); leaving is this
// button's, shown while connected.
const disconnectBtn = document.getElementById('disconnectBtn')
const statusDot     = document.getElementById('statusDot')
const viewportEl    = document.getElementById('viewport')
const overlayEl     = document.getElementById('overlay')
const hudWorldEl    = document.getElementById('hud-world')
const hudYouEl      = document.getElementById('hud-you')
const hudPeersEl    = document.getElementById('hud-peers')
const hudAddressEl  = document.getElementById('hud-address')   // halos-1
const hudAddressRow = document.getElementById('hud-address-row')
// halo-small B — the whole address, copied; `client` is made further down
hudAddressRow?.append(createCopyAddress({ address: () => (client.connected ? addressToShare(client.wsUrl || currentWorldUrl) : null) }))
const hudHintEl     = document.getElementById('hud-hint')
// touch-nav T4 — the stick, its knob, the first-person button and the gesture state
const touchStickEl  = document.getElementById('touch-stick')
const touchKnobEl   = document.getElementById('touch-stick-knob')
const touchFpBtn    = document.getElementById('touch-fp')
// N-8 (the second review) — the look slop is in screen px: at a page zoom
// other than 1, CSS px are scaled by visualViewport.scale.
/**
 * The page zoom. 1 on a phone's normal page; about 0.4 in Chrome's "desktop
 * site" mode in portrait (the page laid out 980 px wide and zoomed out). The
 * touch controls are sized and placed, and the look turns, by SCREEN px: the
 * operator at DEV (2026-11-12) found the look 2.5 × too fast and the stick
 * small and 8 px from the edge there (probe12).
 */
const pageScale     = () => window.visualViewport?.scale || 1
const touchSlopPx   = () => TOUCH_LOOK_SLOP_PX / pageScale()
const touchNav      = createTouchNav({ slop: touchSlopPx, stickRadius: () => STICK_RADIUS_PX / pageScale() })
/** TN-L7 (a) — set by the first touch `pointerdown` on the page; never cleared. */
let touchSeen = false
// scripting-4c AC6 — the transient notice for a refused click, beside the HUD hint.
const activateNoticeEl = document.getElementById('activate-notice')
const activateNotice   = createActivateNotice({ element: activateNoticeEl })
const modeSwitcher  = document.getElementById('mode-switcher')

// Auth DOM refs
const authLoggedOut = document.getElementById('auth-logged-out')
const authLoggedIn  = document.getElementById('auth-logged-in')
const authUsername  = document.getElementById('auth-username')
const authPassword  = document.getElementById('auth-password')
const authSubmitBtn = document.getElementById('auth-submit-btn')
const authToggleBtn = document.getElementById('auth-toggle-btn')
const authLogoutBtn = document.getElementById('auth-logout-btn')
const authUserLabel = document.getElementById('auth-user-label')
const authError     = document.getElementById('auth-error')
const authNoticeEl  = document.getElementById('auth-notice')
const authWebsite   = document.getElementById('auth-website')

// World browser DOM refs
const worldBrowser  = document.getElementById('world-browser')
const subbarWorlds  = document.getElementById('subbar-worlds')
const wbSlug        = document.getElementById('wb-slug')
const wbSlugPrefix  = document.getElementById('wb-slug-prefix')
const wbName        = document.getElementById('wb-name')
const wbCreateBtn   = document.getElementById('wb-create-btn')
const wbError       = document.getElementById('wb-error')
const wbList        = document.getElementById('wb-list')

// ---------------------------------------------------------------------------
// Auth state
// ---------------------------------------------------------------------------

let currentUser = null   // { id, username, displayName } or null

/**
 * The DOM writer for the auth state. It does NOT bump the auth generation:
 * `setAuthState()` below is the page's only writer after load and it bumps
 * first, so nothing here can be mistaken for a fresh sign-in.
 */
function renderAuthState(user) {
  currentUser = user
  if (user) {
    authLoggedOut.style.display = 'none'
    authLoggedIn.style.display  = ''
    authUserLabel.textContent   = user.displayName || user.username
    if (wbSlugPrefix) wbSlugPrefix.textContent = `…/${user.username}/`   // halos-1 — Create's address part
    authError.textContent       = ''
    // Show world browser and subbar worlds, refresh list
    worldBrowser.style.display = ''
    subbarWorlds.style.display = ''
    refreshWorldList()
  } else {
    authLoggedOut.style.display = ''
    authLoggedIn.style.display  = 'none'
    authSubmitBtn.textContent   = 'Login'
    authToggleBtn.textContent   = 'Register'
    authUsername.value          = ''
    authPassword.value          = ''
    authError.textContent       = ''
    // Hide world browser and subbar worlds, clear list
    worldBrowser.style.display = 'none'
    subbarWorlds.style.display = 'none'
    wbList.innerHTML = ''
    halos?.worldActionsEl.replaceChildren()   // halos-1 — the world halo's switch and Delete
    wbSyncChoice = null   // small-fixes R13 — no row, nothing to follow
    wbApplyFresh = null
    wbWorlds = []
  }
  refreshHalos()
}

// ---------------------------------------------------------------------------
// signin-sync I2–I4 — the sign-in re-check
// ---------------------------------------------------------------------------

/**
 * I4 — the notice line in the top bar. Plain words, visible without opening
 * anything, and never inside `authError` (the signed-in form hides that one).
 * It stays until the next sign-in or sign-out in this tab, or until cleared.
 */
function showAuthNotice(text) { authNoticeEl.textContent = text || '' }
function clearAuthNotice()    { authNoticeEl.textContent = '' }

// Every dependency is a closure, so nothing the module holds is read until one
// of its calls happens. `setAuthState` below is the page's only writer.
const authSync = createAuthSync({
  me: () => me(),
  getCurrentUser: () => currentUser,
  setAuthState: renderAuthState,
  showNotice: showAuthNotice,
  clearNotice: clearAuthNotice,
  isConnected: () => client.connected === true,
  connectionIsSameOrigin: () => sameOriginAsAccount(currentWorldUrl || '', accountWsBase),
  disconnect: () => client.disconnect(),
  // J1 — the change handling's own autoconnect passes `confirmedUser` through
  // to the connect path, which skips the guard for that one connect.
  autoConnect: (user, opts) => autoConnectToHomeWorld(user, opts),
})

/**
 * I2 — the page's one writer of the auth state after load. It bumps the auth
 * generation, so a response that started under an earlier sign-in is ignored,
 * a 401 included. The only callers are syncAuth()'s change handling, the login
 * and register submit, the logout button, and the load-time check.
 */
function setAuthState(user) {
  authSync.setAuthState(user)
}

async function handleAuthSubmit() {
  const username = authUsername.value.trim()
  const password = authPassword.value
  if (!username || !password) {
    authError.textContent = 'Username and password required'
    return
  }
  const isRegister = authSubmitBtn.textContent === 'Register'
  authSubmitBtn.disabled = true
  authError.textContent = ''

  // ── Pre-auth honeypot guard ──────────────────────────────────────
  // If Register mode and the hidden website field is non-empty, the
  // request IS a honeypot trigger. Call register() so bots that read
  // HTTP responses see a fake 200 (server returns fake success), but
  // do NOT set auth state, persist the session, or auto-connect — the
  // client stays logged out silently.
  const isHoneypot = isRegister && authWebsite.value.trim().length > 0

  try {
    let result
    if (isRegister) {
      result = await register(username, password, authWebsite.value.trim())
    } else {
      result = await login(username, password)
    }

    if (isHoneypot) {
      // Silent swallow — don't setAuthState, don't persist session,
      // don't show logged-in UI. Reset form to login mode.
      authSubmitBtn.textContent = 'Login'
      authToggleBtn.textContent = 'Register'
      authUsername.value = ''
      authPassword.value = ''
      authError.textContent = ''
      return
    }

    setAuthState(result)

    // signin-sync I2 — every tab posts this after its own login or register.
    // The honeypot branch returned above, so it posts nothing.
    authSync.postAuthChanged()

    // small-fixes R1/R2 — the connection follows this tab's own sign-in. Not
    // connected: the home world, as before. Connected to a same-origin world
    // as anyone but this user (a guest, or unknown): reconnect to the SAME
    // world, signed in. It used to keep the guest socket, so the world still
    // treated the tab as anonymous (no Edit) until a reconnect.
    const plan = ownLoginPlan({
      user: result,
      connected: client.connected === true,
      sameOrigin: sameOriginAsAccount(currentWorldUrl || '', accountWsBase),
      admittedUserId: client.signedIn === true ? (client.userId ?? null)
        : (client.signedIn === false ? null : undefined),
      worldUrl: currentWorldUrl,
    })
    if (plan.action === 'home') autoConnectToHomeWorld(result)
    else if (plan.action === 'reconnect') reconnectSignedIn(plan.url, result)

    // Surface home_world_creation_failed warning if present
    if (result && result.warning === 'home_world_creation_failed') {
      authError.textContent = 'Home world creation encountered an issue — continuing with limited functionality'
    }
  } catch (err) {
    authError.textContent = err.message || 'Authentication failed'
  } finally {
    authSubmitBtn.disabled = false
  }
}

/**
 * small-fixes R2 — reconnect to the world this tab is in, as the user who just
 * signed in. Through the one connect path (its guard included), with what the
 * world list's Load sends; a failure reads as Load's does.
 */
function reconnectSignedIn(wsUrl, user, { onFail = null } = {}) {
  hideTeleportFailurePanel()
  showOverlay('Connecting to world…')
  return trackConnect(wsUrl, {
    avatar: avatarDescriptor(),
    displayName: user.displayName || user.username,
  }, {
    onError: (msg, err) => {
      const reason = codeToReason(err?.code || null)
      wbError.textContent = 'Load failed: ' + (reason || msg)
      onFail?.()
    },
  }).then((outcome) => {
    if (outcome?.status === 'superseded') return
    showOverlay('')
  }).catch(() => { showOverlay('') })
}

function toggleAuthMode() {
  const isRegister = authSubmitBtn.textContent === 'Register'
  authSubmitBtn.textContent = isRegister ? 'Login' : 'Register'
  authToggleBtn.textContent = isRegister ? 'Register' : 'Login'
  authError.textContent = ''
}

// ---------------------------------------------------------------------------
// World browser
// ---------------------------------------------------------------------------

async function refreshWorldList({ inPlace = false } = {}) {
  // signin-sync Rev 1, M2 — note the auth generation this request starts
  // under. When the response arrives under a different one, it belongs to an
  // earlier sign-in and is dropped, a 401 included.
  const gen = authSync.currentGeneration()
  try {
    const res = await fetch('/api/worlds')
    if (authSync.currentGeneration() !== gen) return
    if (res.status === 401) {
      // Session expired — ask the one re-check. It runs I4's handling (with the
      // disconnect and the notice); this path never signs the page out itself.
      authSync.syncAuth()
      return
    }
    if (!res.ok) return
    const worlds = await res.json()
    if (authSync.currentGeneration() !== gen) return
    // halos-1 — a look for changes made elsewhere updates the row in place
    // when it lists the same worlds, so nothing is rebuilt under a finger
    if (inPlace && wbApplyFresh?.(worlds)) return
    renderWorldList(worlds)
  } catch {
    // Network error — leave current list visible
  }
}

// small-fixes R12–R15, SF-L5 — the saved worlds are ONE row: a drop-down of
// the worlds, then the Public switch and Delete. Choosing a world in the
// drop-down OPENS it (there is no Load button), so the drop-down always shows
// the world this tab is in, and the switch and Delete act on that world only
// (the operator, 2026-11-14: a choice apart from the world you are in let the
// switch act on a world you were not looking at). The requests, generation
// checks and messages are the per-world row's, moved (R14).
// `var`: renderAuthState (above) clears them on sign-out, and can run first.
var wbChosenId = null      // the world this tab is in, when it is in the list
var wbWorlds = []          // the list the row was drawn from
var wbSyncChoice = null    // set while a row exists: follows the connected world
var wbApplyFresh = null    // halos-1 — set while a row exists: takes a fresh list in place

/**
 * halos-1 (the operator at DEV, 2026-12-11) — a world made public or private
 * on another device showed here only after signing in again: the list was
 * fetched only at sign-in and after this tab's own changes. It is fetched
 * again when My worlds or Public and Delete opens, and when the page comes
 * back into view (switching back to the phone or the laptop).
 */
function refreshWorldsFromElsewhere() {
  if (!currentUser) return
  // The fresh check's S1 — the page first confirms who it is: a tab that
  // missed a sign-in elsewhere would otherwise fetch the cookie's new user's
  // list and show it under the old name. A change found here is handled by the
  // sync itself (which redraws the list for the new user).
  authSync.syncAuth().then((result) => {
    if (!result?.changed && currentUser) refreshWorldList({ inPlace: true })
  }, () => {})
}

/** R12 — an option's label: "name (slug · time)". */
function worldOptionLabel(w) {
  return `${w.name || w.slug} (${w.slug} · ${formatTime(w.updated_at)})`
}

/** R13 — the world this tab is connected to, when it is one of these. */
function connectedWorldId(worlds) {
  if (!client.connected || !currentUser || !currentWorldUrl) return null
  const here = String(currentWorldUrl).replace(/\/+$/, '')
  for (const w of worlds) {
    const url = buildWorldWsUrl(accountWsBase || computeWsUrl(window.location), currentUser.username, w.slug)
    if (url && String(url).replace(/\/+$/, '') === here) return w.id
  }
  return null
}

/** SF-L5 — the placeholder shown while this tab is in none of these worlds. */
const WB_PLACEHOLDER = 'Open a saved world…'

/**
 * The follow-up review's S-3 (the operator, 2026-11-14: "Go to your home
 * world") — after a Delete of the world this tab is in, the tab leaves it:
 * to the home world, or, when the home world itself was deleted, off.
 * The server keeps a deleted world's sessions open, so staying would leave
 * the tab editing a world that no longer exists.
 */
function leaveDeletedWorld(w) {
  if (!currentUser || connectedWorldId([w]) !== w.id) return
  if (w.slug === 'home') { client.disconnect(); return }
  const homeUrl = buildWorldWsUrl(accountWsBase || computeWsUrl(window.location), currentUser.username, 'home')
  if (homeUrl) reconnectSignedIn(homeUrl, currentUser)
  else client.disconnect()
}

function renderWorldList(worlds) {
  wbList.innerHTML = ''
  // halos-1 §4 — with the halos, the Public switch and Delete act on the world
  // you are in, so they are drawn in the world halo; the drop-down stays in
  // My worlds. Same elements, same handlers (R6); in the classic layout they
  // stay in the one row (small-fixes R12).
  const actionsEl = halos ? halos.worldActionsEl : null
  actionsEl?.replaceChildren()
  wbWorlds = Array.isArray(worlds) ? worlds : []
  wbSyncChoice = null
  wbApplyFresh = null
  if (wbWorlds.length === 0) { refreshHalos(); return }   // the outside review's S5: no world, no Public item

  // R13 (SF-L5) — the row shows the world this tab is in, and nothing else
  wbChosenId = connectedWorldId(wbWorlds)
  const chosenWorld = () => wbWorlds.find((w) => w.id === wbChosenId) ?? null

  const item = document.createElement('div')
  item.className = 'wb-item wb-row'

  const select = document.createElement('select')
  select.id = 'wb-select'
  select.setAttribute('aria-label', 'Saved worlds')
  select.title = 'Choose a saved world to open it'
  const placeholder = document.createElement('option')
  placeholder.value = ''
  placeholder.textContent = WB_PLACEHOLDER
  placeholder.disabled = true
  select.appendChild(placeholder)
  for (const w of wbWorlds) {
    const option = document.createElement('option')
    option.value = w.id
    option.textContent = worldOptionLabel(w)   // text, never HTML
    select.appendChild(option)
  }
  select.value = wbChosenId ?? ''
  item.appendChild(select)

  // V6: visibility toggle switch
  const toggleLabel = document.createElement('label')
  toggleLabel.className = 'wb-vis-toggle'
  const toggle = document.createElement('input')
  toggle.type = 'checkbox'
  toggle.setAttribute('role', 'switch')
  const toggleText = document.createTextNode('')
  toggleLabel.appendChild(toggle)
  toggleLabel.appendChild(toggleText)

  const delBtn = document.createElement('button')

  /** The switch and Delete show the world this tab is in; none: both off. */
  const showChoice = () => {
    const w = chosenWorld()
    const isPublic = w?.visibility === 'public'
    const isCommons = w?.isCommons === true
    toggle.checked = isPublic
    toggleText.textContent = ' ' + (isPublic ? 'Public' : 'Private')
    toggle.disabled = !w || isCommons
    delBtn.disabled = !w
    if (!w) {
      toggleLabel.title = 'Open one of your worlds to change who can see it'
    } else if (isCommons) {
      toggleLabel.title = 'The commons is always public'
    } else {
      // copy-objects K9 — C2's note, beside the toggle (and above the list).
      toggleLabel.title = VISIBILITY_NOTE
    }
    refreshHalos()   // halos-1 — the world halo's Public item follows the world you are in
  }
  showChoice()

  // halos-1 — a fresh copy of the same worlds (the same ids and names, in the
  // same order) updates the switch where it is; anything else redraws the row.
  // While the switch's request is in flight its answer decides, so the copy is
  // left alone (true: nothing to redraw).
  wbApplyFresh = (fresh) => {
    if (select.disabled) return true
    if (!Array.isArray(fresh) || fresh.length !== wbWorlds.length) return false
    // The fresh check's S4 — the same worlds by id; their labels (a change
    // elsewhere moves the save time) and order (the server sorts by it) may
    // differ, and are brought up to date on the options already there.
    const byId = new Map([...select.options].filter((o) => o.value).map((o) => [o.value, o]))
    if (!fresh.every((w) => byId.has(w.id))) return false
    for (const w of fresh) {
      const o = byId.get(w.id)
      const label = worldOptionLabel(w)
      if (o.textContent !== label) o.textContent = label
      select.appendChild(o)   // moves it (the same element), in the list's order
    }
    wbWorlds = fresh
    select.value = wbChosenId ?? ''
    showChoice()
    return true
  }

  // SF-L5 — the row follows the connection: a connect to one of these worlds
  // (choosing it here, a teleport, a sign-in's reconnect), a disconnect.
  wbSyncChoice = () => {
    // the code check's finding 4 — not while the switch's request is in flight
    // (the select is held then): its answer is for the world it was sent for
    if (select.disabled) return
    const id = connectedWorldId(wbWorlds)
    if (id !== wbChosenId || select.value !== (id ?? '')) {
      wbChosenId = id
      select.value = id ?? ''
      showChoice()
    }
  }

  // SF-L5 — choosing a world opens it (the old row's Load, moved)
  select.addEventListener('change', async () => {
    // the follow-up review's S-4 — off the drop-down after a pick, so a held
    // key or an arrow key doesn't go on opening worlds
    select.blur()
    const w = wbWorlds.find((x) => x.id === select.value)
    if (!w) { wbSyncChoice?.(); return }
    // until the connect lands, the switch and Delete act on no world
    wbChosenId = null
    showChoice()
    try {
      // Hide failure panel at start of user-initiated Load
      hideTeleportFailurePanel()
      // Perform a real WS connect via buildWorldWsUrl (pre-brief #1/#3, F1 fix)
      if (!currentUser) {
        wbError.textContent = 'Not logged in'
        refreshWorldList()
        return
      }
      const wsUrl = buildWorldWsUrl(
        accountWsBase || computeWsUrl(window.location),
        currentUser.username,
        w.slug
      )
      if (!wsUrl) {
        wbError.textContent = 'Invalid world identifier or missing username'
        refreshWorldList()
        return
      }
      showOverlay('Connecting to world…')
      try {
        const outcome = await trackConnect(wsUrl, {
          avatar: avatarDescriptor(),
          displayName: currentUser.displayName || currentUser.username,
        }, {
          onError: (msg, err) => {
            // V8: use code-specific wording when available
            const loadCode = err?.code || null
            const reason = codeToReason(loadCode)
            wbError.textContent = 'Load failed: ' + (reason || msg)
          },
        })
        if (outcome.status === 'superseded') {
          // Superseded — a newer connect took over; do nothing
          return
        }
        // N-7 — an older failure is not left up. (Inside this block: `outcome`
        // is its const. Outside it, DEV acceptance found it threw on every
        // open, and the outer catch showed "Load failed: outcome is not defined".)
        if (outcome.status === 'ready') wbError.textContent = ''
      } catch {
        refreshWorldList()
        showOverlay('')
        return
      }
      showOverlay('')
    } catch (err) {
      wbError.textContent = 'Load failed: ' + err.message
    } finally {
      // the drop-down shows where the tab is now (the old world, if this failed)
      wbSyncChoice?.()
    }
  })
  toggle.addEventListener('change', async () => {
    const w = chosenWorld()
    if (!w) return
    toggle.disabled = true
    select.disabled = true
    delBtn.disabled = true   // the follow-up review's N-6 — not while the switch's request runs
    // signin-sync Rev 1, M2 — the auth generation this request starts under,
    // and the toggle's state before the click.
    const gen = authSync.currentGeneration()
    const wasChecked = !toggle.checked
    // The switch shows the chosen world: an answer changes it only while
    // that is still `w` (the code check's finding 4).
    const restore = () => {
      if (chosenWorld() !== w) return
      toggle.checked = wasChecked
      toggleText.textContent = ' ' + (wasChecked ? 'Public' : 'Private')
    }
    const newVis = toggle.checked ? 'public' : 'private'
    try {
      const res = await fetch(`/api/worlds/${w.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ visibility: newVis }),
      })
      // A response that started under an earlier sign-in is ignored, a 401
      // included, and the toggle returns to its state before the click.
      if (authSync.currentGeneration() !== gen) {
        restore()
        return
      }
      if (res.ok) {
        const data = await res.json()
        if (authSync.currentGeneration() !== gen) {
          restore()
          return
        }
        // Update in-place instead of refreshWorldList(): the world's entry and
        // its option's label (it used to be the row's meta line)
        w.visibility = data.visibility
        if (data.updated_at) w.updated_at = data.updated_at
        if (data.slug) w.slug = data.slug
        if (chosenWorld() === w) showChoice()
        const option = [...select.options].find((o) => o.value === w.id)
        if (option) option.textContent = worldOptionLabel(w)
        wbError.textContent = ''
        return
      }
      // Failure: restore, then let the one re-check decide who we are
      restore()
      const data = await res.json().catch(() => ({}))
      if (res.status === 401) {
        // Rev 1, M2 — every 401 goes through syncAuth(). This path never
        // signs the page out itself.
        authSync.syncAuth()
        return
      }
      wbError.textContent = data.error || "Couldn't change visibility"
    } catch {
      restore()
      wbError.textContent = "Couldn't change visibility"
    } finally {
      select.disabled = false
      // the review's N-3 — a sign-out mid-request empties the list
      toggle.disabled = !chosenWorld() || chosenWorld()?.isCommons === true
      delBtn.disabled = !chosenWorld()
      wbSyncChoice?.()   // a connect that landed meanwhile is shown now
    }
  })
  item.appendChild(toggleLabel)
  actionsEl?.appendChild(toggleLabel)   // halos-1 — moved on to the world halo

  delBtn.textContent = 'Delete'
  delBtn.className = 'danger'
  delBtn.title = 'Delete the world you are in'
  delBtn.addEventListener('click', async () => {
    const w = chosenWorld()
    if (!w) return
    if (!confirm(`Delete "${w.name || w.slug}"?`)) return
    delBtn.disabled = true
    try {
      const res = await fetch(`/api/worlds/${w.id}`, { method: 'DELETE' })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        wbError.textContent = data.error || 'Delete failed'
      } else {
        leaveDeletedWorld(w)
      }
      refreshWorldList()
    } catch (err) {
      wbError.textContent = 'Delete failed: ' + err.message
    } finally {
      delBtn.disabled = !chosenWorld()
    }
  })
  item.appendChild(delBtn)
  actionsEl?.appendChild(delBtn)        // halos-1 — likewise

  wbList.appendChild(item)
}

function escHtml(str) {
  const div = document.createElement('div')
  div.textContent = str || ''
  return div.innerHTML
}

function formatTime(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  const now = new Date()
  const diffMs = now - d
  const diffMin = Math.floor(diffMs / 60000)
  if (diffMin < 1) return 'just now'
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  return d.toLocaleDateString()
}

// ---------------------------------------------------------------------------
// Third-person camera constants (passed to Stage and used for V-key toggle)
// ---------------------------------------------------------------------------

const CAMERA_OFFSET_Y = 2.0
const CAMERA_OFFSET_Z = 4.0

// ---------------------------------------------------------------------------
// Client + Stage
// ---------------------------------------------------------------------------

const client = new AtriumClient({ debug: false })
window.atriumClient = client   // expose for manual console testing

const stage = new Stage(viewportEl, {
  client,
  cameraOffsetY:   CAMERA_OFFSET_Y,
  cameraOffsetZ:   CAMERA_OFFSET_Z,
  backgroundColor: 0x1a1a2e,
  cameraPosition:  [0, 1.6, 4],
  stencil:         true,   // halos-2 §13.2 — the object spotlight
})
const { renderer, nav, animCtrl, scene: threeScene } = stage
const avatar = stage.avatar
const canvas  = renderer.domElement

// Z3 (library-sky) — the sky controller. It ALONE writes scene.background and
// scene.environment: the clearing this file used to do before a load, and the
// free `loadBackground` it used to call, are gone. Every world boundary calls
// `sky.resetWorld()`, beside `modelBridge.resetWorld()`.
const sky = createSkyLoader({ scene: threeScene, fetchImage })
// Firefox can start a native drag of a <canvas> as an image (seen once Edit
// mode's TransformControls had pointer capture): the viewport's drop outline
// appears and look-drags stop. The canvas is never something to drag.
canvas.draggable = false
canvas.addEventListener('dragstart', (e) => e.preventDefault())
window.stage = stage

// ---------------------------------------------------------------------------
// Navigation / camera mode state
// ---------------------------------------------------------------------------

// Pointer lock (M key) lives in `modes` (edit-modes.js): off while editing.
let firstPerson    = false   // default: third-person when connected; V key toggles

// ---------------------------------------------------------------------------
// Peer label overlay
// ---------------------------------------------------------------------------

const labels = new LabelOverlay(viewportEl, () => stage.camera)

// Teleporter trigger (T4)
let currentWorldUrl = null
let avatarReady = false
let readySessionId = null // V8: tracks the session id that reached session:ready for eviction listener

function derivePads() {
  if (!client.som) return []
  const result = []
  for (const node of client.som.nodes) {
    if (isTeleporter(node)) {
      result.push({
        name: node.name,
        // B7/G13 — world position, so a pad inside a moved group follows it.
        position: worldPosition(node),
        destination: teleporterDestination(node),
      })
    }
  }
  return result
}

const trigger = createTeleportTrigger({
  onTrigger: ({ name, destination, worldUrl }) => {
    // Capture current world URL before connecting
    const prevWorldUrl = currentWorldUrl
    const connectOpts = { avatar: avatarDescriptor() }
    // T7: only send displayName when same origin as account
    if (sameOriginAsAccount(worldUrl, accountWsBase)) {
      connectOpts.displayName = client.displayName
    }
    // Show connecting overlay
    showOverlay('Connecting to world…')
    trackConnect(worldUrl, connectOpts, {
      onError: (msg, err) => {
              // V8: pass code to teleportFailureMessage for specific reason
              const code = err?.code || null
              showTeleportFailurePanel(teleportFailureMessage(worldUrl, {}, code), { showGoBack: !!prevWorldUrl })
              // Wire Go back — only if a previous world exists
              if (!prevWorldUrl) return
              const panelGoBack = document.getElementById('tp-fail-goback')
              if (panelGoBack) {
                panelGoBack.addEventListener('click', function goBackHandler() {
                  panelGoBack.removeEventListener('click', goBackHandler)
                  hideTeleportFailurePanel()
                  showOverlay('Connecting to previous world\u2026')
                  const goBackOpts = { avatar: avatarDescriptor() }
                  if (sameOriginAsAccount(prevWorldUrl, accountWsBase)) {
                    goBackOpts.displayName = client.displayName
                  }
                  trackConnect(prevWorldUrl, goBackOpts, {
                    onError: (msg2, err2) => {
                      // No second Go back — Dismiss only
                      const code2 = err2?.code || null
                      showTeleportFailurePanel(teleportFailureMessage(prevWorldUrl, { returning: true }, code2), { showGoBack: false })
                    },
                  }).then((outcome2) => {
                    if (outcome2.status === 'superseded') return
                    hideTeleportFailurePanel()
                    showOverlay('')
                  }).catch(() => {})
                })
              }
            },
    }).then((outcome) => {
      if (outcome.status === 'superseded') return
      hideTeleportFailurePanel()
      showOverlay('')
    }).catch(() => {
      // Error already displayed via onError
    })
  },
  resolveDestination: (destination) => {
    return resolveWorldAddress(destination, currentWorldUrl)
  },
})

// B1/E6 — one place decides whether teleport triggers are active: only when
// Edit mode is off. Handlers change the mode through `modes`; none of them call
// trigger.setActive directly. Edit is the only editing mode (edit-polish-2, L6).
const modes = createEditModes({ setTriggerActive: (active) => trigger.setActive(active) })

// The pad label keys currently on screen. rebuildPads() removes exactly these,
// rather than matching a 'teleporter-' prefix, so a renamed pad's label goes too
// (see pad-labels.js). teardownWorld() resets it along with the labels.
let padLabelNames = new Set()

function rebuildPads() {
  const newPads = derivePads()
  trigger.setPads(newPads)
  // Update pad labels (T13)
  padLabelNames = syncPadLabels(labels, padLabelNames, newPads, (pad) => ({
    text: '\u21B3 ' + teleporterLabel(pad.destination, currentWorldUrl),
    target: { name: pad.name, translation: pad.position },
    options: { heightOffset: 1.2, className: 'pad-label', range: PAD_LABEL_RANGE },   // HG7: pads shrink at half the scene's rate (the operator)
  }))
}

/**
 * The view's size, and its drawing buffer at the screen's real resolution:
 * device px per CSS px times the page zoom (touch-nav, the operator at DEV
 * 2026-11-13: in Chrome's "desktop site" mode, zoom ≈ 0.4, the buffer was
 * 6–10 × the screen's pixels, so the page lagged, and past the GPU's limit
 * the picture no longer lined up with taps). Never above the device ratio.
 * Called on a window resize, a page-zoom change, and any change in the view's
 * size (100dvh follows the phone's address bar without a window resize).
 */
function onResize() {
  const zoom = window.visualViewport?.scale || 1
  const pixelRatio = (globalThis.devicePixelRatio || 1) * Math.min(1, zoom)
  stage.resize(viewportEl.clientWidth, viewportEl.clientHeight, { pixelRatio })
}
window.addEventListener('resize', onResize)
window.visualViewport?.addEventListener('resize', onResize)
if (typeof ResizeObserver === 'function') new ResizeObserver(() => onResize()).observe(viewportEl)
onResize()

// ---------------------------------------------------------------------------
// DocumentView / animation state
// ---------------------------------------------------------------------------

let docView    = null
let sceneGroup = null

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------

function updateHud() {
  hudPeersEl.textContent = client.connected
    ? `Peers: ${avatar.peerCount}`
    : ''
  hudYouEl.textContent = client.connected && client.displayName
    ? `You: ${client.displayName}`
    : ''
  // halos-1 (the operator at DEV) — the address of the world you're in, so it
  // is always on screen, not only in This world and Go to.
  if (hudAddressEl) hudAddressEl.textContent = client.connected ? readableAddress(client.wsUrl || currentWorldUrl || '') : ''
  if (hudAddressRow) hudAddressRow.hidden = !hudAddressEl?.textContent
}

/** halos-1 — an address as people read it: a non-Latin name, not %E6%9D%B1… */
function readableAddress(url) {
  try { return decodeURI(url) } catch { return url }
}

function updateHintText() {
  updateTouchUI()     // touch-nav T4 — the stick follows the same state changes
  const activeCam = nav.activeCamera
  const camSuffix = activeCam ? ` · 🎥 ${activeCam.name}` : ''

  // touch-nav T4 — once a touch has been seen, the hint says what touch does
  if (touchSeen) {
    hudHintEl.textContent = touchHint() + camSuffix
    return
  }

  if (nav.mode === 'ORBIT') {
    hudHintEl.textContent = `Drag to orbit · Scroll to zoom${camSuffix}`
    return
  }

  if (modes.edit && editAuto) {
    hudHintEl.textContent = `Editing one object · Click away to stop · Right-click another to change it · Esc goes up · Drag to look · WASD to move${camSuffix}`
    return
  }

  if (modes.edit) {
    hudHintEl.textContent = `Edit mode · ${HALOS_ON ? 'Right-click an object to change it · ' : ''}Click to select · Double-click goes into a group · Alt-click selects a part · Esc goes up · Drag to look · WASD to move${camSuffix}`
    return
  }

  // copy-objects K4 — Inspect changes clicks only: pads still teleport.
  if (modes.inspect) {
    hudHintEl.textContent = `Inspect mode · Click an object to see it and copy it · Double-click goes into a group · Esc goes up · Drag to look · WASD to move${camSuffix}`
    return
  }

  const hasAvatar   = !!avatar.localNode
  const mouseMode   = modes.usePointerLock ? 'Click to look' : 'Drag to look'
  const mouseToggle = modes.usePointerLock ? '[M] drag mode'  : '[M] mouse lock'

  if (hasAvatar) {
    const cameraToggle = firstPerson ? '[V] third person' : '[V] first person'
    hudHintEl.textContent = `${mouseMode} · WASD to move · ${mouseToggle} · ${cameraToggle}${camSuffix}`
  } else {
    hudHintEl.textContent = `${mouseMode} · WASD to move · ${mouseToggle}${camSuffix}`
  }
}

// ---------------------------------------------------------------------------
// Connection state UI
// ---------------------------------------------------------------------------

function setConnectionState(state) {
  statusDot.className = 'status-dot ' + state
  haloConnection = state   // halos-1 — the planet's dot

  if (state === 'connecting') {
    connectBtn.textContent = 'Connecting...'
    connectBtn.disabled    = true
  } else if (state === 'connected') {
    // halos-1 — still Connect: a press goes to the address in the box.
    connectBtn.textContent = 'Connect'
    connectBtn.disabled    = false
  } else {
    // disconnected or error
    connectBtn.textContent = 'Connect'
    connectBtn.disabled    = false
    // Re-enable Load button — it was disabled while connected
    loadBtn.disabled = false
    loadBtn.title = 'Load a static file'
  }

  if (disconnectBtn) disconnectBtn.hidden = (state !== 'connected')

  // Update Load button state based on connection status
  loadBtn.disabled = (state === 'connected')
  loadBtn.title = (state === 'connected')
    ? 'Disconnect to open a local file'
    : 'Load a static file'

  updateHud()
  refreshHalos()
}

// ---------------------------------------------------------------------------
// Home world auto-connect helpers
// ---------------------------------------------------------------------------

function homeWorldWsUrl(username) {
  return buildWorldWsUrl(accountWsBase, username, 'home')
}

function autoConnectToHomeWorld(user, { confirmedUser } = {}) {
  // Builds the canonical /worlds/<username>/home URL from accountWsBase
  // (pre-brief #2/#5), regardless of any pathname in the connection box.
  // Auto-connect always targets the home world via buildWorldWsUrl; manual
  // Connect uses whatever URL the user entered in the box.
  // The server's /home/<uuid>/home route stays for compatibility.
  if (!user || !user.id) return
  if (client.connected) return

  if (!user.username) return
  const homeWsUrl = homeWorldWsUrl(user.username)
  if (!homeWsUrl) return

  setConnectionState('connecting')
  const avatarDesc = avatarDescriptor()
  const connectOpts = { avatar: avatarDesc }
  connectOpts.displayName = user.displayName || user.username
  // signin-sync I2 — this is a connect site like the other five: it goes
  // through the one path, so a change found first cancels it. J1 — the change
  // handling's own autoconnect passes `confirmedUser`, and the guard then
  // skips exactly this one connect: its answer is already the one that found
  // the change.
  return trackConnect(homeWsUrl, connectOpts, {
    onError: (msg) => { console.warn(`[app] home world connect failed: ${msg}`) },
    confirmedUser,
  })
}

/**
 * halos-1 (the operator at DEV, 2026-12-11) — a signed-out visitor lands in
 * the commons when the page loads, as a signed-in one lands at home. The
 * address is the one Connect would use (`guestStartUrl`); `?connect=manual`
 * keeps the old start, where nothing connects until you press Connect. It
 * goes through the one connect path, like every other connect site. A failure
 * is only logged: the planet's dot shows it, and Go to is where to try again.
 */
function autoConnectToCommons({ afterResume = false } = {}) {
  // the fresh check's nit — not when the visitor has already started a
  // connect of their own (or loaded a file) before the sign-in check answered.
  // reconnect RC5a — after a remembered world failed to open, the page's own
  // attempt is what set the state and the static world, so only `connected`
  // still counts.
  if (client.connected) return
  if (!afterResume && (haloConnection !== 'off' || client.som)) return
  const url = guestStartUrl(window.location)
  if (!url) return
  setConnectionState('connecting')
  trackConnect(url, { avatar: avatarDescriptor() }, {
    onError: (msg) => {
      console.warn(`[app] commons connect failed: ${msg}`)
      // the planet's dot says so (red, not grey). The failed socket's own
      // 'disconnected' sets the plain state after this answer, so a moment later.
      setTimeout(() => { if (!client.connected && haloConnection === 'disconnected') setConnectionState('error') }, 300)
    },
  }).catch(() => {})
}

// ---------------------------------------------------------------------------
// Pointer input — PointerInputBridge
// ---------------------------------------------------------------------------

// Bridge constructed once; sceneRoot is a getter so it follows world reloads.
const pointerBridge = new PointerInputBridge({
  client,
  canvas,
  camera:            () => stage.camera,
  sceneRoot:         () => sceneGroup,
  suppressOnCapture: true,   // stop camera drag when a node has pointer capture
})

// ---------------------------------------------------------------------------
// Client event listeners
// ---------------------------------------------------------------------------

/**
 * Z1 (edit-polish-3, S2) — THE one writer of the HUD's world line, with today's
 * text rule. Called from `world:loaded` with the event's name, and from the
 * `som:set` `__document__` branch with the document's current
 * `extras.atrium.name`: a rename through World Info reaches the HUD at once,
 * where it used to wait for the next connection (the operator saw that at
 * library-sky acceptance). A rename is not logged; only a load is.
 */
function showWorldName(name) {
  hudWorldEl.textContent = name ? `World: ${name}` : ''
  refreshHalos()   // halos-1 — the planet's title and This world
}

client.on('world:loaded', ({ name, description, author }) => {
  if (!client.som) return

  // Derive base URL for resolving relative texture paths from client.worldBaseUrl
  // (pre-brief #7) — always use the client's base, not the module-level worldUrlInput.
  const bgBaseUrl = client.worldBaseUrl || ''

  // Z3 — the slots are NOT cleared here any more: the sky controller owns them,
  // and it re-asserts an unchanged URL instead of refetching it (R1).
  // B1 — the old sceneGroup (and anything attached to it) is about to go.
  endEditSession()

  // A9 — a view change keeps the model cache: detach every wrapper from its
  // old host BEFORE the view is rebuilt, and re-attach after the new
  // sceneGroup is in place. `world:loaded` repeats on the SAME SOM for an
  // external reference, so this is the path that must not refetch.
  modelBridge.detachView()
  ;({ docView, sceneGroup } = initDocumentView(renderer, threeScene, client.som, { prevDocView: docView, prevSceneGroup: sceneGroup }))
  stage.setSceneGroup(sceneGroup)
  modelBridge.attachView(docView, sceneGroup)

  // F6 (scripting-4b-2) — at view creation every node's view object takes the
  // SOM's current `visible`. Placed models are children of their host's object,
  // so three's inheritance covers them: no second visibility path.
  applyVisibility(docView, client.som)

  // Z4 — the Sky picker follows the world too.
  skyPicker?.sync()
  sky.update(client.som.extras?.atrium?.background, bgBaseUrl)
    .then((result) => skyPicker?.onSkyResult(result))

  // HUD world line — Z1: through the one writer.
  showWorldName(name)

  // Console metadata
  console.log(`[app] World: ${name ?? '(unnamed)'}${author ? ` by ${author}` : ''}`)
  if (description) console.log(`[app]   ${description}`)

  // ── Diagnostic pointer-event handlers (all non-ephemeral nodes) ──────────
  // A11 — registered ONCE per SOM node: this event repeats on the same SOM
  // when an external reference loads, and the listeners used to pile up.
  diagnosticListeners.registerAll(client.som)

  // ── Models (Z5, models-by-url) ──────────────────────────────────────────
  // The scene matches the SOM: a model node's host gets a placeholder, then
  // the model. `attachView` above re-attached everything the cache already
  // holds, so an external ref's repeat costs no download.
  modelBridge.reconcile()

  // ── The models' animations (Z6, scripting-4a) ───────────────────────────
  // Every model node hands the layer its saved state. For a node whose instance
  // is already there (an external ref's repeat) this drives it at once; for one
  // still loading, `onInstanceCreated` applies it the moment the instance is
  // built, so a late joiner's first rendered frame is the world's frame.
  syncModelAnimations()

  // R2.2: rebuild pads after world finishes loading so pads saved in a world
  // trigger and show labels for joiners and after reload (session:ready fires
  // before som-dump, so the rebuild there sees no SOM).
  // In static (disconnected) mode, use accountWsBase as the current world URL.
  if (client.connected) {
    // Connected: use the WS URL from the input (session:ready hasn't fired yet
    // but the SOM is available now, so rebuild pads here)
    if (!currentWorldUrl) {
      currentWorldUrl = wsUrlInput.value.trim()
    }
    rebuildPads()
  } else {
    // Static mode: use accountWsBase so pad labels resolve correctly
    const savedUrl = currentWorldUrl
    currentWorldUrl = accountWsBase
    rebuildPads()
    currentWorldUrl = savedUrl
  }
})

client.on('session:ready', ({ sessionId, displayName, url: connectUrl, signedIn, userId } = {}) => {
  setConnectionState('connected')
  updateHintText()
  // Hide failure panel on successful session
  hideTeleportFailurePanel()
  // V8: track ready session id for eviction listener
  readySessionId = sessionId
  // Sync the connection box with the actual connection URL (pre-brief decision:
  // AtriumClient is source of truth for the connection URL)
  if (connectUrl) {
    wsUrlInput.value = connectUrl
  }
  // Capture current world URL for teleporter resolution (T4)
  currentWorldUrl = connectUrl || wsUrlInput.value
  // small-fixes R13 — the saved-worlds row shows the world this tab is in
  wbSyncChoice?.()
  // Rebuild pads on session ready (world loaded before session:ready)
  rebuildPads()

  // -------------------------------------------------------------------------
  // signin-sync I3 — the backstop. On a SAME-ORIGIN connection whose hello
  // carried `signedIn`, compare what the world admitted with what the page
  // says. Cross-origin connections and a hello without `signedIn` are never
  // compared: a hello the server did not annotate means UNKNOWN, never
  // anonymous.
  // -------------------------------------------------------------------------
  authSync.handleSessionReady({
    sameOrigin: sameOriginAsAccount(currentWorldUrl, accountWsBase),
    signedIn,
    userId,
    displayName,
  })
})

// ---------------------------------------------------------------------------
// Shared world-teardown (pre-brief #9, DEV FINDING 1)
// ---------------------------------------------------------------------------

function teardownWorld() {
  resetTouch()        // touch-nav T4 — a disconnect lets go of the stick
  labels.clear()
  padLabelNames = new Set()
  firstPerson = false   // reset to third-person for next session
  // V6 (round 5) — the same ONE visibility path as the `V` key: coming back to
  // third person shows the capsule again, through the node's view object.
  if (docView && avatar?.localNode) setNodeVisible(docView, avatar.localNode, true)
  updateHud()
  updateHintText()
}

client.on('connecting', () => {
  endEditSession()
  teardownWorld()
  setConnectionState('connecting')
  refreshHostStatus()
  // Clear teleporter state (T4)
  avatarReady = false
  readySessionId = null // V8: clear ready session on new connect
  currentWorldUrl = null
  wbSyncChoice?.()   // small-fixes, the follow-up review's M-2 — mid-connect, the row acts on no world
  trigger.setReady(false)
  trigger.reset()
  // A9 — a new world generation: abort every model request and parse, drop the
  // ledger and dispose every template and instance. It does NOT wait for a new
  // client.som (the client emits `connecting` long before the next som-dump).
  modelBridge.resetWorld()
  // Z6 — the animation layer goes with it: no action and no wanted value from
  // the previous world survives (the instances it was driven by are gone).
  modelAnimations?.clear()
  // Z3 — the sky's world boundary, beside the bridge's. A world change never
  // reuses a pending sky request from the previous world, even for one URL.
  sky.resetWorld()
  // Z7 — the Model form goes with the panel.
  modelForm.reset()
  // Z2 — and the Library grid.
  libraryGrid?.close()
  // Z4 — and the Sky picker's failure.
  skyPicker?.reset()
  // Z7 — and the clip controls' wait and remembered choice.
  animationControls?.reset()
  refreshModelRow()
  // F9 — the Behaviour form resets with the world (M4: `connecting` bumps the
  // generation, so no stage of a Save goes out afterwards).
  behaviorForm?.reset()
  // Close the destination form (Z3 — its own module forgets the wait and closes)
  teleporterForm?.reset()
  // Hide failure panel (connecting covers teleport/Go back retry)
  hideTeleportFailurePanel()
})

client.on('disconnected', () => {
  objectHalo?.close()   // halos-2 R17 (the fresh check's S-3)
  wbSyncChoice?.()   // small-fixes SF-L5 — the switch and Delete act on no world now
  endEditSession()
  teardownWorld()
  setConnectionState('disconnected')
  refreshHostStatus()
  // A9 — the same world reset the connecting path takes.
  modelBridge.resetWorld()
  modelAnimations?.clear()
  sky.resetWorld()
  modelForm.reset()
  libraryGrid?.close()
  // Z4 — the Sky picker's failure and any wait go with the world.
  skyPicker?.reset()
  animationControls?.reset()
  refreshModelRow()
  // F9 — the Behaviour form resets with the world (M4).
  behaviorForm?.reset()
  // Close the destination form (Z3 — its own module forgets the wait and closes)
  teleporterForm?.reset()

  // halos-2 §6.2 — a file dropped while connected is opened instead of the
  // static reload below (which would race it)
  const dropped = pendingDropFile
  pendingDropFile = null
  if (dropped) { openDroppedFile(dropped); return }

  // Reload the world in static mode — clears avatar/peer nodes from the scene
  // and restores NavigationController's localNode for input to work again.
  const url = worldUrlInput.value.trim()
  // reconnect — offline (or mid-restart) the plain view can't load either; a
  // reconnect follows, so it is only logged, not a page error
  if (url) {
    beginNewWorld()
    Promise.resolve(client.loadWorld(url)).catch((err) => console.warn(`[app] the plain view didn't load (${err?.message || err})`))
  }
})

// scripting-4b-1 E8 — the role changing hands is the line's main event.
client.on('script-host:changed', () => { refreshHostStatus() })

client.on('error', (err) => {
  console.error(`[app] client error: connected=${client.connected} message="${err.message}"`, err)
  // V8: eviction listener — WORLD_NOW_PRIVATE after session:ready shows panel
  if (err.code === 'WORLD_NOW_PRIVATE' && err.sessionId === readySessionId) {
    showTeleportFailurePanel(
      evictionMessage(err.url),
      { showGoBack: false }
    )
  }
  // add-check A10/RA-L8 — the world could not be loaded after session:ready.
  // Go back is hidden, as for eviction: there may be no previous world.
  if (err.code === 'WORLD_UNREADABLE' && err.sessionId === readySessionId) {
    showTeleportFailurePanel(
      teleportFailureMessage(err.url, {}, 'WORLD_UNREADABLE'),
      { showGoBack: false }
    )
  }
  // signin-sync I5 — the server closed this socket because the sign-in it was
  // admitted with signed out. The client does NOT assume it is signed out:
  // another tab may already have signed back in, so it asks `me()` and I4
  // applies to whatever the answer is. While this tab's own logout is in
  // flight, its own SIGNED_OUT is expected and nothing happens here.
  if (err.code === 'SIGNED_OUT') {
    authSync.handleSignedOut()
  }
})

// ---------------------------------------------------------------------------
// scripting-4c AC6 — the click's answer
// ---------------------------------------------------------------------------

/**
 * The SERVER refused a click. AC-L6 (Rev 1 N1): the page shows the server's own
 * text — one code for "no avatar or too far", one for "nobody home" — and
 * `RATE_LIMITED`, `NODE_NOT_FOUND` and `INVALID_FIELD` go to the console only,
 * because the clicker cannot act on any of them.
 */
client.on('activate:refused', ({ node, code, message }) => {
  const text = activateNoticeText({ by: 'server', code })
  if (text) activateNotice.show(text)
  else console.warn(`[app] activate refused (${code}) on "${node}": ${message ?? ''}`)
})

// No notice outlives the connection it was about — a reconnect or a load is a
// different world, and the element must not keep a stale sentence on screen.
client.on('connecting', () => activateNotice.clear())
client.on('world:loaded', () => activateNotice.clear())

// ---------------------------------------------------------------------------
// Avatar controller event listeners
// ---------------------------------------------------------------------------

avatar.on('avatar:local-ready', () => {
  updateHud()
  updateHintText()
  // Teleporter trigger: set ready when local avatar is ready (T4)
  avatarReady = true
  trigger.setReady(true)
  updateEditControls()
})

avatar.on('avatar:peer-added', ({ displayName, nodeName, node }) => {
  console.log(`[app] Peer joined: ${displayName} (${avatar.peerCount} peer${avatar.peerCount === 1 ? '' : 's'})`)
  labels.addLabel(nodeName, displayName, node)
  updateHud()
  refreshHalos()   // `som:add` came before this was known to be a person (Duet's S-1)
})

avatar.on('avatar:peer-removed', ({ displayName, nodeName }) => {
  console.log(`[app] Peer left: ${displayName} (${avatar.peerCount} peer${avatar.peerCount === 1 ? '' : 's'})`)
  labels.removeLabel(nodeName)
  updateHud()
  refreshHalos()
})

// Live property updates on the selected node, and world-info panel for document extras
client.on('som:set', ({ nodeName, path, origin }) => {
  if (!client.som) return
  if (nodeName === '__document__') {
    // Z1 — the document's name reaches the HUD at once, BEFORE the sky work and
    // before this branch's return (a rename used to need a reconnect).
    showWorldName(client.som.extras?.atrium?.name)
    // Z4 — a document change from another session, or the server's own update:
    // the select follows the SOM, and a sky failure is reported under it.
    // edit-mode — someone else's sky now: its failure is theirs to hear (Duet's N-1)
    if (skyAsked !== null && skyPicker?.waiting == null && skyTexture() !== skyAsked) skyAsked = null
    skyPicker?.sync()
    sky.update(client.som.extras?.atrium?.background, client.worldBaseUrl)
      .then((result) => skyPicker?.onSkyResult(result))
    return
  }
  // Rebuild pads if a teleporter node was modified (T4), or a transform of a
  // node holding one (B7: a moved group moves its pads' zones)
  const node = nodeName ? client.som.getNodeByName(nodeName) : null
  if (node) {
    // U16 — another session's change reaches the gesture tracker, so a revert
    // puts back the server's value, never an older one. Edit mode on or off.
    // R5 (round 3) — a behaviour's OWN echo (`origin: 'own'`; the runner's
    // `sendField`) is the server's value too, so it updates `confirmed`, but it
    // is NOT another session's change: `ownEchoSet` records the typed edit that
    // overlaps it instead of reporting the batch as "changed elsewhere".
    if (TRANSFORM_FIELDS.includes(path)) {
      if (origin === 'own') editTracker.ownEchoSet(node, path, [...node[path]])
      else editTracker.remoteSet(node, path, [...node[path]])
    }
    // object-sections OS-L5 — another session's change of a pad's destination is what
    // an Undo of ours, still on its way, must put back
    if (path === DESTINATION_FIELD && origin !== 'own') undo.destinationSet(node, teleporterDestination(node))
    if ((path === PICTURE_OPENS_FIELD || path === NOTE_OPENS_FIELD || path === NOTE_FIELD) && origin !== 'own') undo.opensSet(node, opensLarge(node))
    if (path === NOTE_FIELD && origin !== 'own') undo.wordsSet(node, noteWords(node))
    if (isTeleporter(node) || path === DESTINATION_FIELD || (TRANSFORM_FIELDS.includes(path) && subtreeSome(node, isTeleporter))) {
      rebuildPads()
    }
    if (node === selected) refreshEditPanel()
    // Z7 — the spawn note follows a transform of the selection OR of ANY node
    // below it (the panel above refreshes only when the changed node IS the
    // selection): a child pad moved inside the selected group.
    if (TRANSFORM_FIELDS.includes(path) && isUnder(node, selected)) refreshSpawnNote()
    // Z6 (scripting-4a) — the animation leaf: the layer takes the value the SOM
    // now holds. This is the path another session's Play reaches, and the path
    // the server's own answer to ours reaches (the echo applies the broadcast
    // value through setPath, then emits this).
    if (path === MODEL_ANIMATION_FIELD) {
      modelAnimations?.set(nodeName, node.extras?.atrium?.animation ?? null)
    }
  }
  // Y2 — a delete's capture is redone on every remote change until its removal
  undo.reCapture()
})

// subtree-add (the outside code review's S-1) — a node that arrives HIDDEN in
// a live add (a pasted, duplicated or restored group's hidden part, or a hidden
// object restored by Undo) is hidden in the view too: applyVisibility runs only
// at view creation, setNodeVisible only on a som:set. The view object can come
// a frame after som:add (model-bridge.js, A9), so retry, at most
// VIEW_FRAME_LIMIT frames, while the node is still the one that arrived.
const VIEW_FRAME_LIMIT = 10
client.on('som:add', ({ nodeName: addedName } = {}) => {
  const node = client.som?.getNodeByName(addedName)
  if (!node || node.visible !== false) return
  const hide = (frames) => {
    if (!docView || client.som?.getNodeByName(addedName) !== node) return
    if (setNodeVisible(docView, node, node.visible !== false) > 0 || frames >= VIEW_FRAME_LIMIT) return
    requestAnimationFrame(() => hide(frames + 1))
  }
  hide(0)
})

// Teleporter pad tracking (T4): rebuild pads on add/remove/set of teleporter nodes
client.on('som:add', ({ nodeName, root }) => {
  if (!client.som) return
  if (nodeName) {
    const node = client.som.getNodeByName(nodeName)
    if (node && isTeleporter(node)) {
      rebuildPads()
    }
  }
  // Y2 — a remote add re-captures a pending delete. subtree-add T4: once per
  // message (a tree fires one som:add per member, each naming its root).
  if (root === undefined || root === nodeName) undo.reCapture()
})

client.on('som:remove', ({ nodeName }) => {
  if (!client.som) return
  // Rebuild pads on any remove — we check isTeleporter below by looking
  // at the current SOM (the node is already removed, but we just rebuild
  // from what's left)
  if (nodeName) {
    // Always rebuild — removes are infrequent and it's simpler than tracking
    // which removed node was a teleporter
    rebuildPads()
  }
})

// A10 — a rename re-keys everything that is keyed by node name. rebuildPads()
// is the one that matters here: the som:set handler above re-resolves by the
// OLD name and misses the pad.
client.on('som:rename', () => {
  if (!client.som) return
  rebuildPads()
  undo.reCapture()                     // Y2 — a remote rename re-captures a pending delete
})

// A7/C7 — the client missed state: an `add` named a parent this client does
// not have. Reconnect to the same world through trackConnect (as Go Back
// does), which brings a fresh som-dump.
client.on('som:desync', ({ reason, node, parent }) => {
  console.warn(`[app] som:desync (${reason}) — "${node}" under missing parent "${parent}"; resyncing`)
  const url = currentWorldUrl
  if (!url) return
  const connectOpts = { avatar: avatarDescriptor() }
  if (sameOriginAsAccount(url, accountWsBase)) {
    connectOpts.displayName = client.displayName
  }
  trackConnect(url, connectOpts, {
    onError: (msg) => {
      console.warn(`[app] som:desync resync failed: ${msg}`)
    },
  }).then((outcome) => {
    if (outcome.status !== 'superseded') rebuildPads()
  }).catch(() => {})
})

// ---------------------------------------------------------------------------
// .atrium.json config loading
// ---------------------------------------------------------------------------

async function loadAtriumConfig(config, baseUrl) {
  if (!config?.world) {
    console.warn('.atrium.json: missing "world" key')
    return null
  }

  const gltfUrl = config.world.gltf
    ? (baseUrl ? new URL(config.world.gltf, baseUrl).href : null)
    : null

  let userMessage = null

  if (gltfUrl) {
    beginNewWorld()
    await client.loadWorld(gltfUrl)
    worldUrlInput.value = gltfUrl
  } else if (config.world.gltf) {
    console.warn('.atrium.json dropped locally — cannot resolve relative glTF path')
    userMessage = 'Loaded server URL from config. Drop the .gltf file directly to load the world.'
  }

  if (config.world.server) {
    wsUrlInput.value = config.world.server
  }

  return userMessage
}

// ---------------------------------------------------------------------------
// Drag-and-drop file loading
// ---------------------------------------------------------------------------

async function loadDroppedFile(file) {
  const name = file.name.toLowerCase()

  if (name.endsWith('.atrium.json') || name.endsWith('.json')) {
    const text = await file.text()
    let config
    try { config = JSON.parse(text) } catch {
      console.warn(`Invalid JSON in dropped file: ${file.name}`)
      return
    }
    return await loadAtriumConfig(config, null)
  }

  if (name.endsWith('.glb')) {
    const buffer = await file.arrayBuffer()
    beginNewWorld()
    await client.loadWorldFromData(buffer, file.name)
    return
  }

  if (name.endsWith('.gltf')) {
    const text = await file.text()
    beginNewWorld()
    await client.loadWorldFromData(text, file.name)
    return
  }

  console.warn(`Unsupported file type: ${file.name}`)
}

// halos-2 §6.2 — a file dropped while connected, opened once the disconnect is handled
var pendingDropFile = null
/** The files `loadDroppedFile` opens. */
function isOpenableFile(file) {
  const name = String(file?.name ?? '').toLowerCase()
  return name.endsWith('.gltf') || name.endsWith('.glb') || name.endsWith('.json')
}
async function openDroppedFile(file) {
  reconnector?.stop()   // reconnect (the fresh check's S-1): a file you open wins
  overlayEl.textContent = 'Loading…'
  try {
    const msg = await loadDroppedFile(file)
    overlayEl.textContent = msg ?? ''
  } catch (err) {
    overlayEl.textContent = 'Load failed: ' + err.message
    console.error(err)
  }
}

viewportEl.addEventListener('dragover', (e) => {
  e.preventDefault()
  e.dataTransfer.dropEffect = 'copy'
  viewportEl.classList.add('drag-over')
})

viewportEl.addEventListener('dragleave', () => {
  viewportEl.classList.remove('drag-over')
})

viewportEl.addEventListener('drop', async (e) => {
  e.preventDefault()
  viewportEl.classList.remove('drag-over')
  const file = e.dataTransfer.files[0]
  if (!file) return
  // Reject drops while connected (pre-brief #15)
  if (client.connected) {
    // halos-2 §6.2 (the operator) — a drop leaves the world and opens the file.
    // The file is held until the disconnect is handled, which opens it IN
    // PLACE OF its own static reload, so the two never race (H1's S2). Only a
    // file the page can open, and only with the halos: the classic page keeps
    // its message (R23), and a picture dragged in leaves no one stranded (the
    // fresh check's S-5).
    if (!HALOS_ON || !isOpenableFile(file)) {
      showOverlay(HALOS_ON ? `${file.name} isn't a world file Atrium can open` : 'Disconnect to open a local file')
      return
    }
    pendingDropFile = file
    showOverlay(`Leaving this world to open ${file.name}…`)
    client.disconnect()
    return
  }
  await openDroppedFile(file)
})

// ---------------------------------------------------------------------------
// WebSocket connect helper — trackConnect (pre-brief #5)
// ---------------------------------------------------------------------------

/**
 * Connect to a world and track the outcome with lifecycle events.
 * The caller provides a render callback for error display, so Load
 * can show errors via wbError and Connect can use the overlay.
 *
 * @param {string} wsUrl — WebSocket URL to connect to
 * @param {object} connectOpts — options passed to client.connect()
 * @param {object} ui — UI callbacks
 * @param {(msg: string, err?: object) => void} ui.onError — render error (V8: second arg is the error object)
 * @returns {Promise<{status: string, data?: object}>} resolves on
 *   session:ready ({status:'ready', data}) or superseded
 *   ({status:'superseded'}), rejects on error/disconnect
 */
function connectNow(wsUrl, connectOpts, { onError } = {}) {
  return new Promise((resolve, reject) => {
    // scripting-4c AC6 (Rev 1.2 M1) — THE one call every connect site goes
    // through, so the `scriptRunner` capability is decided exactly once. It rides
    // only a SAME-ORIGIN connection, where the server runs the same code as this
    // page: a hello field older servers do not know is refused by them, and a
    // cross-origin connection is always anonymous, so it could never be the host.
    // No other site in this file passes `scriptRunner`.
    const sid = client.connect(wsUrl, {
      ...connectOpts,
      scriptRunner: sameOriginAsAccount(wsUrl, accountWsBase),
    })
    if (!sid) {
      reject(new Error('Connect failed to return a session ID'))
      return
    }

    let settled = false

    const onReady = (data) => {
      if (data.sessionId !== sid) return
      cleanup()
      settle(true, { status: 'ready', data })
    }
    const onErr = (err) => {
      if (err.sessionId !== sid) return
      cleanup()
      settle(false, err)
    }
    const onDisco = (d) => {
      if (d.sessionId !== sid) return
      cleanup()
      settle(false, new Error(d.reason || 'Disconnected'))
    }
    // A connecting event with previousSessionId === sid means superseded
    const onConnecting = (d) => {
      if (d.previousSessionId === sid) {
        cleanup()
        // Superseded — no error shown, the new connect handles it
        settle(true, { status: 'superseded' })
      }
    }

    function cleanup() {
      settled = true
      client.off('session:ready', onReady)
      client.off('error', onErr)
      client.off('disconnected', onDisco)
      client.off('connecting', onConnecting)
    }

    function settle(ok, value) {
      if (!ok) {
        // V8: pass the error object as second argument so callers can read err.code
        if (typeof onError === 'function') onError(value.message || 'Connection failed', value)
        reject(value)
      } else {
        resolve(value)
      }
    }

    client.on('session:ready', onReady)
    client.on('error', onErr)
    client.on('disconnected', onDisco)
    client.on('connecting', onConnecting)
  })
}

/**
 * signin-sync I2 (round 2: J1/J2) — the ONE connect path. It is built here
 * from `auth-sync.js`'s `createConnectPath` so its rules can be driven in a
 * test against the real guard. Every connect site in this file goes through
 * it — the world list's Load, the teleport trigger, its Go back,
 * `autoConnectToHomeWorld`, the `som:desync` resync and the Connect button —
 * so a seventh site cannot miss the re-check.
 *
 * It awaits the guard first. When that reports a change the connect is
 * CANCELLED: no `client.connect` call, the overlay and failure panel go, and
 * (J2) the connection state is set to what it actually is. The caller gets
 * `{ status: 'auth-changed' }`.
 *
 * @type {ReturnType<typeof createConnectPath>}
 */
const trackConnect = createConnectPath({
  guardConnect: (opts) => authSync.guardConnect(opts),
  connect: connectNow,
  isConnected: () => client.connected === true,
  setConnectionState,
  clearOverlays: () => { showOverlay(''); hideTeleportFailurePanel() },
  // reconnect (the fresh check's S-1) — any connect but a reconnect try ends
  // the tries at once, before the sign-in check
  onStart: (url, { reconnectTry }) => { if (!reconnectTry) reconnector?.stop() },
})
/** reconnect — set below; declared here for the connect path's onStart. */
let reconnector = null

// ---------------------------------------------------------------------------
// Overlay feedback
// ---------------------------------------------------------------------------

function showOverlay(msg) {
  overlayEl.textContent = msg || ''
}

// ---------------------------------------------------------------------------
// UI actions
// ---------------------------------------------------------------------------

loadBtn.addEventListener('click', async () => {
  const url = worldUrlInput.value.trim()
  if (!url) return
  reconnector?.stop()   // reconnect (the fresh check's S-1): a world you load wins
  loadBtn.disabled = true

  // Load works whether or not connected (pre-brief decision).
  try {
    // Hide failure panel at start of user-initiated Load
    hideTeleportFailurePanel()
    // While connected, Load opens no new content — use Connect or Disconnect.
    if (client.connected) {
      // #7: no WS world URL while connected branch; Load works only
      // when disconnected. While connected, use Connect or Disconnect.
      showOverlay('Disconnect to open a file')
    } else {
      showOverlay('Loading…')
      if (url.endsWith('.json')) {
        const configUrl = new URL(url, window.location.href).href
        const resp = await fetch(configUrl)
        const config = await resp.json()
        const msg = await loadAtriumConfig(config, configUrl)
        showOverlay(msg ?? '')
      } else {
        const absoluteUrl = new URL(url, window.location.href).href
        beginNewWorld()
        await client.loadWorld(absoluteUrl)
        showOverlay('')
      }
    }
  } catch (err) {
    showOverlay('Load failed: ' + err.message)
    console.error(err)
  } finally {
    loadBtn.disabled = false
  }
})

// ---------------------------------------------------------------------------
// WebSocket connect/Disconnect — uses trackConnect for outcome visibility (#5)
// ---------------------------------------------------------------------------

function handleConnect() {
  // halos-1 (the operator at DEV) — Connect no longer doubles as Disconnect:
  // while connected it goes to the address in the box, and the client's
  // connect replaces the current connection (the path a teleport takes). The
  // address you're already in is left alone, rather than leaving and coming
  // back.
  const wsUrl = wsUrlInput.value.trim()
  if (!wsUrl) return
  if (client.connected && isCurrentAddress(wsUrl)) return
  // halos-2 §6.3 — the world this tab was in, for Go back if the connect fails
  const prevWorldUrl = client.connected ? currentWorldUrl : null
  // Hide failure panel at start of user-initiated Connect
  hideTeleportFailurePanel()
  setConnectionState('connecting')
  const worldUrl = worldUrlInput.value.trim()
  const connectOpts = { avatar: avatarDescriptor() }

  // Apply File box base only when HTTP origins match (#1)
  if (worldUrl && shouldUseFileBase(worldUrl, wsUrl)) {
    connectOpts.worldBaseUrl = new URL(worldUrl, window.location.href).href
  }
  // T7: only send displayName when the destination is the same origin as the account server
  if (currentUser && sameOriginAsAccount(wsUrl, accountWsBase)) {
    connectOpts.displayName = currentUser.displayName || currentUser.username
  }

  showOverlay('Connecting to world…')
  trackConnect(wsUrl, connectOpts, {
    onError: (msg, err) => {
      // V8: use code-specific wording when available
      const connectCode = err?.code || null
      const reason = codeToReason(connectCode)
      let text
      if (reason) {
        const dest = formatDestination(
          new URL(wsUrl).host,
          new URL(wsUrl).pathname || '/'
        )
        text = `Connect failed: Couldn't open ${dest}. ${reason}`
      } else {
        text = 'Connect failed: ' + msg
      }
      // halos-2 §6.3 (the operator) — a failed Connect while in a world leaves
      // you in none: offer to go back, as a failed teleport does
      if (prevWorldUrl && !client.connected) showFailureWithGoBack(text, prevWorldUrl)
      else showOverlay(text)
    },
  }).then((outcome) => {
    if (outcome.status === 'superseded') {
      // Superseded — a newer connect took over; do nothing
      return
    }
    showOverlay('')
  }).catch(() => {
    // Error already displayed via onError
  })
}

// Dev right-click Connect bypasses Load
connectBtn.addEventListener('contextmenu', (e) => {
  e.preventDefault()
  handleConnect()
})

connectBtn.addEventListener('click', handleConnect)
disconnectBtn?.addEventListener('click', () => { if (client.connected) client.disconnect() })

/** halos-1 — is `url` the world this tab is connected to? (a trailing slash aside) */
function isCurrentAddress(url) {
  const norm = (u) => String(u || '').trim().replace(/\/+$/, '')
  return !!currentWorldUrl && norm(url) === norm(currentWorldUrl)
}

// ---------------------------------------------------------------------------
// The destination form — opened by the panel's Teleporter button (edit-polish-2
// Z3; its own module since edit-polish-3 Z3, L2a).
//
// The form's LOGIC lives in teleporter-form.js, tested with fake elements. What
// stays here is the wiring: the palette placement the button reads, the two DOM
// adapters (the world list and the select), the gate registration — made here,
// because all three panel forms share that gate — and the answer branch in
// onStructureAnswer. Cancel, Escape, turning Edit mode off and a new connection
// all close it. There is no toolbar placement mode any more (Z4): a pad goes
// through the palette's path, so Undo removes it and Redo brings it back.
// ---------------------------------------------------------------------------

// Z7 — the gate that keeps ONE panel form open at a time: the destination form,
// the Model form and the Library grid. It is declared here because the
// destination form is the first of the three; Z2's `closeCurrent()` closes
// whichever form holds it.
const modelGate = createFormGate()

// Z3 — the form itself, created below beside the Model form and the grid (all
// three need the same gate). Declared here so the handlers above it can reach it.
let teleporterForm = null

// ---------------------------------------------------------------------------
// The destination form's DOM (T5; edit-polish-2 L2/Z3)
//
// The form sits inside the Edit panel, under the Add row, and is opened by the
// Teleporter button beside it. The pad delete mode and its toolbar button were
// retired in the earlier edit-tweaks round (K4, Z6), and the pad placement mode
// and its toolbar button in this round (Z4): a pad is added from the palette,
// moved with the handles and deleted with Delete, all in Edit mode.
// ---------------------------------------------------------------------------

const tpForm = document.getElementById('tp-form')
const tpWorldSelect = document.getElementById('tp-world-select')
const tpDestInput = document.getElementById('tp-dest-input')
const tpSpawnWarn = document.getElementById('tp-spawn-warn')
const tpFormError = document.getElementById('tp-form-error')
const tpSaveBtn = document.getElementById('tp-save-btn')
const tpFormCancel = document.getElementById('tp-form-cancel')

// The position the next Save uses is the palette's ground point, taken by the
// Teleporter button's click and handed to the form's `open()` (only x and z
// matter; the descriptor forces y = 0). It lives in the form now (Z3).

/**
 * Z3 — the first DOM adapter: the worlds the form offers. It answers `null`
 * SYNCHRONOUSLY for a world on another server, which is the form's manual-entry-
 * only signal; otherwise it is a promise of `{ value, label }`.
 */
function listTeleporterWorlds() {
  const accountHttp = AtriumClient.wsOriginToHttpOrigin(accountWsBase)
  const worldHttp = currentWorldUrl ? AtriumClient.wsOriginToHttpOrigin(currentWorldUrl) : null
  const sameOrigin = worldHttp && accountHttp && (() => {
    try { return new URL(worldHttp).origin === new URL(accountHttp).origin } catch { return false }
  })()
  if (!sameOrigin) return null
  return fetch('/api/worlds').then((res) => (res.ok ? res.json() : [])).then((worlds) => {
    const username = currentUser?.username || ''
    return (worlds ?? []).map((w) => ({
      value: `/worlds/${encodeURIComponent(username)}/${encodeURIComponent(w.slug)}`,
      label: `${w.name || w.slug}${w.visibility === 'private' ? ' (private)' : ''}`,
    }))
  }).catch(() => [])
}

/**
 * Z3 — the second DOM adapter, and the ONE writer of the select: the placeholder
 * ("The commons" is always offered), the worlds, or the manual-only state for a
 * world on another server. The form calls it empty in its loading state as it
 * opens, and again with the worlds its own opening asked for.
 *
 * V1 (round 2) — the form hands the value the select showed before the fill as
 * `selected`. When the list just written still offers that value it is re-selected,
 * so a list that lands late does not throw away a destination the owner chose
 * while it loaded; otherwise the select stays on the placeholder.
 */
function fillTeleporterWorlds(options, { loading = false, manualOnly = false, selected = '' } = {}) {
  tpWorldSelect.textContent = ''
  if (manualOnly) {
    tpWorldSelect.disabled = true
    const only = document.createElement('option')
    only.value = ''
    only.textContent = '-- Manual entry only (different server) --'
    tpWorldSelect.appendChild(only)
    return
  }
  tpWorldSelect.disabled = false
  const head = document.createElement('option')
  head.value = ''
  head.textContent = loading ? '-- Loading your worlds… --' : '-- Select your world --'
  tpWorldSelect.appendChild(head)
  const commons = document.createElement('option')
  commons.value = '/'
  commons.textContent = 'The commons'
  tpWorldSelect.appendChild(commons)
  for (const world of options ?? []) {
    const opt = document.createElement('option')
    opt.value = world.value
    opt.textContent = world.label
    tpWorldSelect.appendChild(opt)
  }
  // V1 (round 2) — put back the choice the form passed in, when this list still
  // offers it. A value the list no longer carries leaves the select on the
  // placeholder; the form re-derives Save either way.
  if (selected && [...tpWorldSelect.options].some((opt) => opt.value === selected)) {
    tpWorldSelect.value = selected
  }
}

// Teleporter failure panel — stub for U1, fleshed out in U2.
// Called from connecting, session:ready, Escape handler before the panel DOM exists.
function hideTeleportFailurePanel() {
  const panel = document.getElementById('tp-fail-panel')
  if (panel) panel.style.display = 'none'
}

/**
 * halos-2 §6.3 — the teleport failure panel with a Go back to `prevWorldUrl`
 * (the same path a failed teleport's Go back takes; one Go back only).
 */
function showFailureWithGoBack(msg, prevWorldUrl) {
  showTeleportFailurePanel(msg, { showGoBack: true })
  const panelGoBack = document.getElementById('tp-fail-goback')
  if (!panelGoBack) return
  panelGoBack.addEventListener('click', function goBackHandler() {
    panelGoBack.removeEventListener('click', goBackHandler)
    hideTeleportFailurePanel()
    showOverlay('Connecting to previous world\u2026')
    const goBackOpts = { avatar: avatarDescriptor() }
    if (sameOriginAsAccount(prevWorldUrl, accountWsBase)) goBackOpts.displayName = client.displayName
    trackConnect(prevWorldUrl, goBackOpts, {
      onError: (msg2, err2) => {
        showTeleportFailurePanel(teleportFailureMessage(prevWorldUrl, { returning: true }, err2?.code || null), { showGoBack: false })
      },
    }).then((outcome2) => {
      if (outcome2.status === 'superseded') return
      hideTeleportFailurePanel()
      showOverlay('')
    }).catch(() => {})
  })
}

function showTeleportFailurePanel(msg, { showGoBack = true } = {}) {
  const panel = document.getElementById('tp-fail-panel')
  if (!panel) return
  const msgEl = document.getElementById('tp-fail-msg')
  if (msgEl) msgEl.textContent = msg
  const goBackBtn = document.getElementById('tp-fail-goback')
  if (goBackBtn) {
    // Clone-and-replace to kill stale listeners (same pattern as Dismiss)
    const newGoBack = goBackBtn.cloneNode(true)
    goBackBtn.parentNode.replaceChild(newGoBack, goBackBtn)
    newGoBack.style.display = showGoBack ? '' : 'none'
  }
  const dismissBtn = document.getElementById('tp-fail-dismiss')
  if (dismissBtn) {
    // Replace with clone to kill stale listeners, then attach fresh one
    const newDismiss = dismissBtn.cloneNode(true)
    dismissBtn.parentNode.replaceChild(newDismiss, dismissBtn)
    newDismiss.addEventListener('click', hideTeleportFailurePanel)
  }
  panel.style.display = ''
  // Clear overlay when panel shows
  showOverlay('')
}

// One capability gate for Edit mode (A1: canEdit replaces canPlaceTeleporters,
// which stays on the wire for one release).
/** edit-mode EM5 — Undo, Redo and the sky need the right to edit, not Edit mode (the classic page: as before). */
function changeAllowed() { return modes.edit || (HALOS_ON && canEditNow() === true) }

/** EM5 — Undo and Redo show outside Edit too, once there is something for them to do. */
function undoShown() {
  return changeAllowed() && (undo.undoCount > 0 || undo.redoCount > 0 || undo.inFlight())
}

function canEditNow() {
  return client.canEdit && avatarReady && client.connected
}

// Escape key closes the destination form and hides the failure panel
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    // If teleporter failure panel is visible, hide it
    const failPanel = document.getElementById('tp-fail-panel')
    if (failPanel && failPanel.style.display !== 'none') {
      hideTeleportFailurePanel()
      return
    }
    // Ignore Escape while a save is pending (Z3 — the form's own wait).
    if (teleporterForm?.waitSeq != null) return
    // object-sections OS-L5 — the destination card, over the view
    if (destinationCard?.isOpen()) {
      if (!destinationCard.waiting) destinationCard.close()
      return
    }
    if (noteCard?.isOpen()) {   // pictures-notes — what is typed is kept
      if (!noteCard.waiting) noteCard.close()
      return
    }
    // §35 (Duet's S-1) — the focus is outside them: inside, the key is theirs
    if (behaviorCard?.isOpen()) { behaviorCard.close(); return }
    if (renameCard?.isOpen()) { renameCard.close(); return }
    // Z2 — the Library grid, before the forms: it is the panel's last-opened
    // section and the only one with no text field to swallow the key.
    if (libraryGrid?.isOpen()) {
      libraryGrid.close()
      return
    }
    // Z7 — the Model form, same order as the destination form's.
    if (modelForm.isOpen()) {
      modelForm.close()
      return
    }
    if (teleporterForm?.isOpen()) {
      teleporterForm.close()
      return
    }
    // Edit mode (B2): first Escape deselects, a second leaves Edit mode.
    // An Escape inside a panel field never gets here (B5).
    // Escape typed in another text field (sign-in, world browser) is theirs.
    //
    // selection-parts T15 (SP-L3 (b)) — and first it goes UP a level: a part
    // selects its parent, a top-level object deselects, nothing leaves Edit
    // mode. During a handle drag T18 (in selectForEdit) ends the drag first,
    // keeping the move (SP-L9 (a)). A parent whose name another node holds
    // can't be selected (E7): Escape deselects and says so.
    if (modes.edit && !e.target.closest?.('input, textarea, select')) {
      if (selected) {
        const up = escapeTarget(selected, { isDuplicatedName })
        selectForEdit(up.node)
        if (up.refused) showEditError(up.refused)
      } else {
        setEditMode(false)
      }
      return
    }
    // Inspect: the same first two steps (selection-parts T15).
    if (modes.inspect && inspected && !e.target.closest?.('input, textarea, select')) {
      const up = escapeTarget(inspected, { isDuplicatedName })
      inspectSelect(up.node)
      ipStatus.textContent = up.refused ?? ''
    }
  }
})

// ── The Teleporter button (edit-polish-2 Z3, L2, L4; its own form since Z3) ──
//
// A pad goes through the palette's path: the same placement (the palette's
// fixed distance ahead of you, on the ground), the structure tracker's one-at-a-time rule and
// `undo.registerAdd`, answered through `onStructureAnswer`. Its answer is the
// only record of the pending add — there is no second pending-seq bookkeeping.
//
// The button is NOT a palette button (no `data-kind`, P2): the palette handler
// would throw on an unknown kind. It has this handler and joins the palette's
// enable rule (`!blocked && modes.edit`) in refreshEditActions.
//
// Z3 — the click only takes the placement and hands it to the form: the form
// owns the fields, the four listeners, the world list and the wait, and it
// refuses a fresh opening while it waits on its own Save.

const epTeleporter = document.getElementById('ep-teleporter')

epTeleporter.addEventListener('click', () => {
  if (!modes.edit || editDispatchBlocked()) return
  if (HALOS_ON) { openAddTeleporter(); return }   // object-sections §22: the card; this form is the classic page's
  const origin = avatar.localNode?.translation ?? [0, 0, 0]
  const forward = new THREE.Vector3()
  stage.camera.getWorldDirection(forward)
  // Exactly as a palette add; only x and z matter (the descriptor forces y = 0).
  const { position } = palettePlacement(origin, forward.toArray())
  teleporterForm?.open([position[0], 0, position[2]])
})

// ---------------------------------------------------------------------------
// Edit mode (Phase 3 step 1b-1) — devtasks/PREBRIEF-edit-mode-ui-1.md
//
// Owner-only: select a world node, move/rotate/scale it with handles, edit its
// transform and name in a panel. The logic that needs tests lives in pure
// modules (edit-modes, edit-gesture, edit-selection, rotation-degrees,
// world-position); this section wires them to the DOM, three.js and the client.
// ---------------------------------------------------------------------------

const editToggleBtn  = document.getElementById('edit-toggle-btn')
const editPanel      = document.getElementById('edit-panel')
// copy-objects K4 — the Inspect toggle and its read-only panel.
const inspectToggleBtn = document.getElementById('inspect-toggle-btn')
const inspectPanel     = document.getElementById('inspect-panel')
const ipEmpty          = document.getElementById('ip-empty')
const ipFields         = document.getElementById('ip-fields')
const ipName           = document.getElementById('ip-name')
const ipCreditRow      = document.getElementById('ip-credit-row')
const ipCredit         = document.getElementById('ip-credit')
const ipBehaviorRow    = document.getElementById('ip-behavior-row')
const ipBehavior       = document.getElementById('ip-behavior')
const ipCopy           = document.getElementById('ip-copy')
const ipPath           = document.getElementById('ip-path')         // selection-parts T14
const ipReason         = document.getElementById('ip-reason')
const ipStatus         = document.getElementById('ip-status')
const epHostStatus   = document.getElementById('ep-host-status')
const epModes        = document.getElementById('ep-modes')
const epSpaceBtn     = document.getElementById('ep-space')
const epSnapGrid     = document.getElementById('ep-snap-grid')
const epSnapAngle    = document.getElementById('ep-snap-angle')
const epSnapScale    = document.getElementById('ep-snap-scale')
const epEmpty        = document.getElementById('ep-empty')
const epFields       = document.getElementById('ep-fields')
const epName         = document.getElementById('ep-name')
const epNameStatus   = document.getElementById('ep-name-status')
const epSpawnNote    = document.getElementById('ep-spawn-note')     // Z7, edit-polish-3
const epError        = document.getElementById('ep-error')
const epVectorInputs = [...epFields.querySelectorAll('input[data-field]')]
const epVisible      = document.getElementById('ep-visible')       // scripting-4b-2 F6
// scripting-4b-2 (F9) — the Behaviour section's elements. `behavior-form.js` is
// the one writer of everything inside them; app.js only hands them over.
const epBehaviorRow      = document.getElementById('ep-behavior-row')
const epBehaviorTemplate = document.getElementById('ep-behavior-template')
const epBehaviorParams   = document.getElementById('ep-behavior-params')
const epBehaviorHint     = document.getElementById('ep-behavior-hint')   // r3 (T1)
const epBehaviorActions  = document.getElementById('ep-behavior-actions')
const epBehaviorEnabled  = document.getElementById('ep-behavior-enabled')
const epBehaviorSave     = document.getElementById('ep-behavior-save')
const epBehaviorRemove   = document.getElementById('ep-behavior-remove')
const epBehaviorStatus   = document.getElementById('ep-behavior-status')
const epBehaviorLines    = document.getElementById('ep-behavior-lines')   // 4d G4/G6
const epBehaviorNotes    = document.getElementById('ep-behavior-notes')   // 4d G6
const epBehaviorNote     = document.getElementById('ep-behavior-note')
const epBehaviorLog      = document.getElementById('ep-behavior-log')
const epBehaviorLogLines = document.getElementById('ep-behavior-log-lines')
// scripting-4d-1 (G6) — the importer's panel's elements. `graph-import-panel.js`
// is the one writer of everything inside them.
const epImportOpen      = document.getElementById('ep-import-open')
const epImportPanel     = document.getElementById('ep-import-panel')
const epImportFile      = document.getElementById('ep-import-file')
const epImportFileName  = document.getElementById('ep-import-file-name')
const epImportGraph     = document.getElementById('ep-import-graph')
const epImportGraphRow  = document.getElementById('ep-import-graph-row')
const epImportMapping   = document.getElementById('ep-import-mapping')
const epImportReport    = document.getElementById('ep-import-report')
const epImportGrants    = document.getElementById('ep-import-grants')
const epImportNotes     = document.getElementById('ep-import-notes')
const epImportStatus    = document.getElementById('ep-import-status')
const epImportSave      = document.getElementById('ep-import-save')
const epImportClose     = document.getElementById('ep-import-close')

/** F9 — the picker's options: "None", the five display names, and "Custom graph". */
if (epBehaviorTemplate) {
  const option = (value, label) => {
    const element = document.createElement('option')
    element.value = value
    element.textContent = label
    return element
  }
  epBehaviorTemplate.appendChild(option(NONE_LABEL, NONE_LABEL))
  for (const id of TEMPLATE_IDS) epBehaviorTemplate.appendChild(option(id, TEMPLATE_LABELS[id]))
  epBehaviorTemplate.appendChild(option(CUSTOM_LABEL, CUSTOM_LABEL))
}
const epPalette      = document.getElementById('ep-palette')        // 1b-2 N1
const epPaletteBtns  = [...epPalette.querySelectorAll('button[data-kind]')]

// ── The Library grid's elements (Z2, library-sky) ────────────────────────
const epLibrary       = document.getElementById('ep-library')
const libraryGridEl   = document.getElementById('library-grid')
const libraryTilesEl  = document.getElementById('library-tiles')
const libraryCreditEl = document.getElementById('library-credit')
const libraryStatusEl = document.getElementById('library-status')
const libraryCancel   = document.getElementById('library-cancel')
// Assigned below, once the model form and the gate exist. Declared here so the
// enable-rule refresher (which runs early) can read them.
let libraryGrid = null
let libraryCatalog = EMPTY_CATALOG

// ── The Sky picker's elements (Z4, library-sky) ──────────────────────────
const epSky        = document.getElementById('ep-sky')
const epSkyStatus  = document.getElementById('ep-sky-status')
const epSkyRetry   = document.getElementById('ep-sky-retry')
// Assigned below; declared here for the same reason as the grid.
let skyPicker = null

// ── The model row's clip controls (Z7, scripting-4a) ─────────────────────
// W3 (round 3) — two rows: the label and the clip select, then the Loop box and
// the two buttons. Shown and hidden together.
const epAnimRow     = document.getElementById('ep-anim-row')
const epAnimActions = document.getElementById('ep-anim-actions')
const epAnimClip   = document.getElementById('ep-anim-clip')
const epAnimLoop   = document.getElementById('ep-anim-loop')
const epAnimPlay   = document.getElementById('ep-anim-play')
const epAnimStop   = document.getElementById('ep-anim-stop')
const epAnimStatus = document.getElementById('ep-anim-status')
// The options the select was last built from, so re-rendering does not rebuild
// the list (and does not stomp the open dropdown) on every frame-loop refresh.
let lastAnimationOptions = null
// Assigned below, beside the bridge they read; declared here so the handlers
// registered above them can reach them.
let modelAnimations = null
let animationControls = null
const epDuplicate    = document.getElementById('ep-duplicate')      // 1b-2 N3
const epCopy         = document.getElementById('ep-copy')           // copy-objects K5
const epPaste        = document.getElementById('ep-paste')          // copy-objects K6
const epPasteNotes   = document.getElementById('ep-paste-notes')    // copy-objects K6
const epCreditRow    = document.getElementById('ep-credit-row')     // copy-objects, post-review
const epCredit       = document.getElementById('ep-credit')
const epDelete       = document.getElementById('ep-delete')         // 1b-2 N2
// grouping GR8 — Group, Ungroup, Move to, and the world's Empty groups
const epGroupActions = document.getElementById('ep-group-actions')
const epGroup        = document.getElementById('ep-group')
const epUngroup      = document.getElementById('ep-ungroup')
const epMoveRow      = document.getElementById('ep-move-row')
const epMoveTo       = document.getElementById('ep-move-to')
const epMoveNote     = document.getElementById('ep-move-note')
const epEmptyRow     = document.getElementById('ep-empty-row')
const epEmptyGroups  = document.getElementById('ep-empty-groups')
const epPath         = document.getElementById('ep-path')           // selection-parts T14
const epUndo         = document.getElementById('ep-undo')           // step 2, Y5
const epRedo         = document.getElementById('ep-redo')           // step 2, Y5
// R1 — Undo and Redo live in their own row (#ep-history) outside #ep-fields,
// so they stay visible with no selection; the ids and this wiring are unchanged.

let selected      = null   // the selected SOMNode, held by object (B2)
let modelForm     = null   // the Edit panel's Model form (Z7), wired at the end of this file
let selectedObj   = null   // its three.js object, owned by DocumentView
let gizmo         = null   // TransformControls (r163: an Object3D in the scene)
let outline       = null   // BoxHelper on selectedObj
// object-sections OS-D5 — the box of three numbers (made at the end of this file,
// only with the halos), and whether Move, Rotate or Scale asked for it
let numberBox       = null
let numberBoxWanted = false
let numberBoxFor    = null   // { node, mode } it was last placed for
let numberBoxEye    = { at: null, still: 0, moved: false }   // S-3: has the camera come to rest?
let editNoteSeq     = null   // the edit whose message says it was limited (S-1)
let haloMessage     = null   // S-2: a refusal, where it can be seen
let destinationCard = null   // object-sections OS-L5: where a teleporter goes (made at the end, with the halos)
let addCard = null           // object-sections §22: holds the New model form and the Library
let noteCard = null          // pictures-notes: a note's words
let behaviorCard = null      // object-sections §30: holds the Behaviour form and the importer
let renameCard = null        // object-sections §33: Rename…, from the card of a ring's name
let editHowSaid = false      // §33: how to begin has been said
let unseenItem = null        // §33: { som, item }: the planet's Lights…, or that there are none
let activeGesture = null   // the handle drag under way (B4)
let pressDown     = null   // { x, y, onHandle } at the last viewport mousedown
let pendingRename = null   // { seq, node } while a rename is unanswered
// grouping GR8 — the Group row's state (declared here: refreshEditActions reads it early)
let compositeHold  = false // a composite's behaviour hold is ours to release
let structureStamp = 0     // bumped on every add, remove, rename and reparent (Move to's key)
let moveOptions    = []    // the Move to select's choices: [{ node: SOMNode|null (Top level) }]
let moveOptionsKey = null
let emptyList      = []    // the Empty groups select's nodes, by option index
let emptyKey       = null

// F-L5 — the drag rule's hold (undo-hold, H2/H3). ONE collaborator keeps the
// runner's gesture: it holds one node OBJECT. `writeSend` and a handle drag's
// begin hold it; the handle drag's end clears it; the tracker's idle releases
// it. This is the only place the file names the runner's gesture setter.
const hold = createBehaviorHold({ setGesture: (n) => runner?.setGesture(n) })

const editTracker = createEditTracker({
  read: (node, field) => node[field],
  // Local only: DocumentView renders it, nothing is sent (G2).
  //
  // W1 (round 6) — the Visible checkbox's commit, Undo and Redo of it, and a
  // rejection's revert all write the node locally through here, and NONE of
  // them raises a `som:set` in this tab (the tracker's own echo only resolves
  // the pending edit; there is no local apply to repeat). So the renderer is
  // told here, from the SOM node's own value, for exactly those paths. Every
  // change that arrives from the server — another session's broadcast, or an
  // applied echo (the runner's `sendField`) — goes through the `som:set`
  // handler instead. Together the two cover every path, once each.
  writeLocal: (node, field, value) => {
    client.applyLocally(() => { node[field] = value })
    if (field === 'visible' && docView) setNodeVisible(docView, node, node.visible !== false)
  },
  // Assigning outside applyLocally sends; lastSendSeq moves only if it did.
  writeSend: (node, field, value) => {
    // F-L5 — a form write in flight is a gesture too: hold the drag rule.
    hold.hold(node)
    const before = client.lastSendSeq
    node[field] = value
    return client.lastSendSeq !== before ? client.lastSendSeq : null
  },
  onMessage: (text) => showEditError(text),
  onReverted: (node) => {
    if (node === selected) refreshEditVectors()
    if (subtreeSome(node, isTeleporter)) rebuildPads()
  },
  // Y3 — one settle batch at a time: what the server accepted becomes an entry
  // Y4 — the gesture is over; nothing is replayed.
  onTransformsSettled: (results, info) => {
    undo.onTransformsSettled(results, info)
    refreshEditActions()
  },
  // undo-hold (H1/H3) — the node has nothing in flight any more (including
  // after an Undo's or a Redo's unrecorded send). Release the hold if it is
  // still ours; another node's settle can no longer release it.
  onNodeIdle: (node) => hold.released(node),
})

// 1b-2 N4 — the pending add, duplicate or delete (one at a time).
const structure = createStructureTracker()

// ---------------------------------------------------------------------------
// Undo and redo (Phase 3 step 2, Y1/Y4) — devtasks/PREBRIEF-undo-redo.md
//
// Every entry goes through a handle (W2) and every send is preceded by an
// identity-and-value check (W4, Y4). Recording does not depend on Edit mode
// (Y7); the stacks are cleared only when the edit session ends (W7).
// ---------------------------------------------------------------------------

/** One shared guard for every Edit-mode change's dispatch path (Y4). */
function editDispatchBlocked() {
  return editBlocked({ undoing: undo.inFlight(), pending: !!structure.pending })
}

/**
 * subtree-add T7 — the server keeps `add` level 3 (children, material refs).
 * Below it (an older server, after a rollback) a group is handled as before
 * the round: Duplicate refuses it, its Delete asks, Paste refuses it, and no
 * material ref is built.
 */
function treesAllowed() {
  return Number.isInteger(client.serverAddFields) && client.serverAddFields >= 3
}

const undo = createEditUndo({
  getNodeByName: (name) => client.som?.getNodeByName(name) ?? null,
  // subtree-add T5 — every part of a captured group addressable by its name
  getObjectByName: (name) => client.som?.getObjectByName(name) ?? null,
  trees: treesAllowed,
  checkNewName: (name, node) => client.som?.checkNewName(name, node) ?? { ok: true },
  // Y2's capture, from edit-duplicate, with selection-parts T11's part rules
  prepareRestore: (gltfNode, opts) => prepareRestore(gltfNode, { ...opts, ...partRules() }),
  // Y3 — an undo's or a redo's send is never recorded as a new edit
  sendTransform: (node, field, value) => editTracker.commit(node, field, value, { record: false }),
  // Y4 — a rename goes through the same pendingRename path as the name field.
  // R10 — a throw from the client is reported like `structural`'s and sends
  // nothing.
  rename: (node, from, to, direction) => {
    let seq
    try {
      seq = client.renameNode(from, to)
    } catch (err) {
      showEditError(`Couldn’t ${direction}: ${err.message}`)
      return null
    }
    pendingRename = { seq, node, direction }
    return seq
  },
  // object-sections OS-L5 — a teleporter's destination, put back or done again
  sendDestination: (node, value, direction) => {
    try {
      return client.sendField(node.name, DESTINATION_FIELD, value)
    } catch (err) {
      showEditError(`Couldn’t ${direction}: ${err.message}`)
      return null
    }
  },
  // pictures-notes — whether a tap shows a picture or a note large, and a note's words
  sendOpens: (node, value, direction) => {
    try {
      return client.sendField(node.name, opensField(node), value)
    } catch (err) {
      showEditError(`Couldn’t ${direction}: ${err.message}`)
      return null
    }
  },
  sendWords: (node, words, direction) => {
    try {
      return client.sendField(node.name, NOTE_FIELD, { ...noteOf(node), ...words })
    } catch (err) {
      showEditError(`Couldn’t ${direction}: ${err.message}`)
      return null
    }
  },
  // Y4 — a remove or a re-add through the structure tracker, marked as ours
  structural: (request, direction) => {
    // grouping, the code check's must-fix 1 — the tracker has one slot. A
    // composite's later step (a group's remove) comes a round trip after its
    // check; if another request took the slot meanwhile, send nothing: the
    // runner stops the composite and says why, instead of waiting forever for
    // an answer the tracker would never hand it.
    if (structure.pending) return null
    let seq
    try {
      seq = request.kind === 'delete'
        ? client.removeNode(request.name)
        : client.addNode(request.descriptor, { parent: request.parent ?? undefined })   // selection-parts T11
    } catch (err) {
      showEditError(`Couldn’t ${direction}: ${err.message}`)
      return null
    }
    structure.begin(request.kind, seq, {
      name: request.name,
      node: request.node ?? null,
      subtree: request.subtree ?? null,
      undo: direction,
    })
    return seq
  },
  // W10 (R5) — select what changed. A re-add selects the new node with the
  // same next-frame retry `selectAdded` uses (J6); a removal clears the
  // selection only when the removed node was the selected one; with Edit off
  // nothing is selected (Y7).
  select: ({ node, removed }) => {
    if (!modes.edit) return
    if (removed) {
      if (removed === selected) selectForEdit(null)
      return
    }
    if (node) selectAddedNode(node)
  },
  message: (text) => showEditError(text),
  // grouping GR7 — a parent change (Move to, Group, Ungroup, and their Undo
  // and Redo). A throw from the client is reported like `structural`'s.
  move: (node, value, direction) => {
    try {
      return client.moveNode(node.name, value)
    } catch (err) {
      showEditError(`Couldn’t ${direction === 'do' ? 'move' : direction}: ${err.message}`)
      return null
    }
  },
  // Group's one retry when another tab took the name ("already in use")
  freeName: () => groupName(isNameFree),
  // GR8 (second review S4) — the runner is held off the subtree a composite
  // moves; the request's own answer releases it (refreshEditActions)
  holdNode: (node) => {
    if (!node) return
    hold.hold(node)
    compositeHold = true
  },
  isEditOn: () => changeAllowed(),
  isDragging: () => !!activeGesture || !!gizmo?.dragging,
  isRenamePending: () => !!pendingRename,
  hasPendingSend: () => editTracker.pendingCount > 0,
  // Z4 — the structure tracker holds the pending add, including a pad's: there
  // is no second pending-seq bookkeeping in the app.
  hasPendingStructural: () => !!structure.pending,
})

// E4 — the local avatar and peers' avatars are never selectable. The server
// refuses edits to live avatars anyway; this is for the UI.
function isEditExcluded(node) {
  return node === avatar.localNode || !!avatar.getPeerNode(node.name)
}

/**
 * selection-parts T11 — the part rules edit-duplicate.js asks of a part's
 * ancestors, given glTF-Transform nodes (as it walks them): an ancestor that
 * is an avatar, and a parent that isn't the SOM's node of its name.
 */
function partRules() {
  return {
    isExcluded: (g) => {
      const n = client.som?.getNodeByName(g.getName?.())
      return !!n && n._node === g && isEditExcluded(n)
    },
    // an empty name can't travel as `parent` (the client drops it, the server
    // reads it as none), so an unnamed group is not addressable
    parentAddressable: (g) => {
      const name = g.getName?.()
      return typeof name === 'string' && name !== '' && client.som?.getNodeByName(name)?._node === g
    },
  }
}

/** selection-parts T11 — a part's parent's world matrix (from the SOM node), or null at the top level. */
function parentWorldOf(node) {
  return node?.parent ? worldMatrix(node.parent) : null
}

function updateEditControls() {
  const allowed = canEditNow()
  editToggleBtn.style.display = allowed ? '' : 'none'
  // Z4 — a pad's save no longer disables the Edit toggle: the structural request
  // is one at a time like any other, and the button's state follows `modes`.
  if (!allowed && modes.edit) setEditMode(false)
  updateInspectControls()
}

// ── Inspect (copy-objects K4) ────────────────────────────────────────────
//
// A read-only mode for anyone who can't edit: select an object (hidden ones
// excluded), read its name, credit and behaviour, and Copy it. One gate both
// ways: offered exactly when `canEditNow()` is false and the world is
// connected, and left when either changes.

/** The object an Inspect click selected, or null. */
let inspected = null
let inspectOutline = null

/** copy-objects K2/K5 — the clipboard: one snapshot, in memory (CP-L2). */
let clipboard = null

function canInspectNow() {
  return !canEditNow() && client.connected === true
}

function updateInspectControls() {
  const allowed = canInspectNow()
  if (inspectToggleBtn) inspectToggleBtn.style.display = allowed ? '' : 'none'
  if (!allowed && modes.inspect) setInspectMode(false)
  refreshHalos()   // halos-1 — Edit or Inspect in the world halo, and the Done chip
}

function setInspectMode(on) {
  if (on) {
    if (modes.inspect || !canInspectNow()) return
    modes.setInspect(true)
    // Pointer lock is suspended, as in Edit mode: the picker reads clientX/Y.
    if (document.pointerLockElement) document.exitPointerLock()
    inspectPanel.style.display = ''
    inspectToggleBtn.classList.add('active')
  } else {
    if (!modes.inspect) return
    modes.setInspect(false)
    inspectPanel.style.display = 'none'
    inspectToggleBtn.classList.remove('active')
    haloShowPanels()   // halos-2 R16
  }
  inspectSelect(null)
  ipStatus.textContent = ''
  updateHintText()
  refreshHalos()
}

inspectToggleBtn?.addEventListener('click', () => setInspectMode(!modes.inspect))

/** An object's name in THIS world, by its id; null when it isn't here. */
function objectNameHere(id) {
  const name = client.som?.resolveObjectId?.(id)?.node?.name
  return typeof name === 'string' && name !== '' ? name : null
}

function inspectSelect(node) {
  inspected = node ?? null
  if (inspectOutline) {
    threeScene.remove(inspectOutline)
    inspectOutline.geometry.dispose()
    inspectOutline.material.dispose()
    inspectOutline = null
  }
  inspectOutlineThick?.dispose()
  inspectOutlineThick = null
  const obj = inspected && sceneGroup ? findNodeObject(sceneGroup, inspected.name) : null
  if (obj) {
    obj.updateWorldMatrix(true, false)
    obj.updateMatrixWorld(true)
    inspectOutline = new THREE.BoxHelper(obj, 0x22d3ee)
    threeScene.add(inspectOutline)
    inspectOutlineThick = createThickOutline(inspectOutline, { color: 0x22d3ee, scene: threeScene })
  }
  renderInspectPanel()
}

/**
 * K4 — the panel's ONE writer. Everything another user wrote (the name, the
 * credit, the graph's labels) is set with `textContent`.
 */
function renderInspectPanel() {
  const node = inspected
  renderPath(ipPath, node)
  ipEmpty.style.display = node ? 'none' : ''
  ipFields.style.display = node ? '' : 'none'
  if (!node) return
  ipName.textContent = node.name
  const atrium = node.extras?.atrium
  const credit = creditLines(atrium)
  ipCreditRow.style.display = credit.length > 0 ? '' : 'none'
  ipCredit.textContent = credit.join('\n')
  // subtree-add T6 — a group: "N parts" (the members below the root), hidden
  // parts said (a Copy carries them), and every member's behaviour, each named.
  const behaviorLines = []
  const summary = behaviorSummary(atrium, { nameOf: objectNameHere, templateLabel: (id) => TEMPLATE_LABELS[id] ?? id })
  if (summary) behaviorLines.push(...behaviorSummaryLines(summary))
  const gltfNode = node._node
  const parts = gltfNode ? partsSummary(gltfNode) : { parts: 0, hidden: 0 }
  if (parts.parts > 0) {
    for (const part of collectSubtree(node).slice(1)) {
      const s = behaviorSummary(part.extras?.atrium, { nameOf: objectNameHere, templateLabel: (id) => TEMPLATE_LABELS[id] ?? id })
      if (s) behaviorLines.push(`Its part “${shownText(part.name, 40)}”: ${behaviorSummaryLines(s).join('; ')}`)
    }
  }
  ipBehaviorRow.style.display = behaviorLines.length > 0 ? '' : 'none'
  ipBehavior.textContent = behaviorLines.join('\n')
  ipName.textContent = `${node.name}${partsText(parts)}`
  const reason = copyHint(node)
  ipCopy.disabled = !!reason
  ipCopy.title = reason ?? 'Copy this object'
  ipReason.textContent = reason ?? ''
}

/** Copy's reason it can't, Duplicate's rule with the credit skipped (K5). A hint: the click checks again. */
function copyHint(node) {
  const gltfNode = node?._node
  if (!gltfNode) return 'Select an object first'
  return duplicateRuleProblem(gltfNode, { credit: false, trees: treesAllowed(), ...partRules() })?.reason ??
    partCopyProblem(gltfNode, parentWorldOf(node))       // selection-parts T11: a shear can't be carried
}

/**
 * K5 — Copy, from the live node at click time, with where it came from taken
 * from the live connection (`client.wsUrl`, never the File box's base) and
 * K1's `client.world`. A refusal leaves the clipboard as it was.
 */
function copyNode(node) {
  const gltfNode = node?._node
  if (!gltfNode) return { ok: false, reason: 'Select an object first' }
  // selection-parts T11 — a part's Copy carries its world placement
  const result = copyObject(gltfNode, { wsUrl: client.wsUrl, world: client.world }, { nameOf: objectNameHere, trees: treesAllowed(), parentWorld: parentWorldOf(node), ...partRules() })
  if (result.ok) { clipboard = result.snapshot; refreshHalos() }   // halos-1 R10 — the clipboard chip
  return result
}

ipCopy?.addEventListener('click', () => {
  if (!modes.inspect || !inspected) return
  const result = copyNode(inspected)
  ipStatus.textContent = result.ok
    ? `Copied “${inspected.name}”${partsText(descriptorPartsSummary(result.snapshot.descriptor))}. Paste it in a world you can edit.`
    : result.reason
})

// scripting-4b-1 E8 (E-L6) — the ONE writer of the Edit panel's host line. The
// text is a pure function of the three facts, so a test reads it without a DOM.
function refreshHostStatus() {
  if (!epHostStatus) return
  epHostStatus.textContent = hostStatusText({
    connected:  client.connected === true,
    canEdit:    client.canEdit === true,
    scriptHost: client.scriptHost ?? null,
  })
}

/**
 * `auto` (EM1): nobody asked for Edit, so `tickAutoEdit` ends it. `keepMessage`: what
 * was just said (a refused add, say) outlives the Edit it was said in.
 */
function setEditMode(on, { auto = false, keepMessage = false } = {}) {
  if (on) {
    if (!canEditNow() || modes.edit) return
    refreshHostStatus()
    // copy-objects K4 — Inspect and Edit are exclusive.
    if (modes.inspect) setInspectMode(false)
    modes.setEdit(true)
    editAuto = auto
    handlesHeld = false   // halos-2 R16 — Edit by its own toggle is unchanged
    if (document.pointerLockElement) document.exitPointerLock()
    ensureGizmo()
    syncGizmoEnabled()
    editPanel.style.display = ''
    editToggleBtn.classList.add('active')
  } else {
    if (!modes.edit) return
    // Z2 (S1) — leaving Edit mode closes whichever panel form is open: the gate
    // knows which one (the destination form, the Model form or the Library grid).
    // The direct closeTeleporterForm() call that used to be here is REPLACED, not
    // supplemented: separate modelForm.close()/libraryGrid.close() calls would
    // duplicate what the gate already does. Closing while a Save is unanswered
    // forgets the form's wait only: the answer is still recorded by undo (Y7).
    modelGate.closeCurrent()
    // V13 (round 5) — Edit off closes the Behaviour section explicitly: it is
    // part of the Edit panel, not one of the gate's mutually exclusive forms
    // (it never claims the gate), so `closeCurrent()` can't reach it. M4's
    // cancellation on Edit off still holds: `close()` bumps the generation, so
    // a Save in flight stops and says "Save cancelled".
    behaviorForm?.close()
    // W2 (round 6) — clear the cached node beside the close, so the two can't
    // drift apart: the next `refreshBehaviorRow` re-opens and re-reads even if
    // the same object is still selected.
    lastBehaviorNode = null
    // G6 — the importer's panel is part of the Behaviour section too, so Edit
    // off closes it with it.
    importPanel?.close()
    // Z2 — and Edit off discards the Model form's draft (`reset()` clears the
    // URL, the Check result and the pin, and forgets any wait). The destination
    // form starts empty on its next fresh opening, and the grid has no draft.
    modelForm?.reset()
    selectForEdit(null)          // ends a drag with its final send
    // Y7 (Rev 2) — the structure tracker is NOT reset here: it holds 1b-2's
    // one-at-a-time rule and the S1 evidence, and a request answered while
    // Edit mode is off is handled as usual. Only the session end resets it.
    modes.setEdit(false)
    editAuto = false
    syncGizmoEnabled()
    editPanel.style.display = 'none'
    editToggleBtn.classList.remove('active')
    handlesHeld = false
    numberBoxWanted = false   // object-sections OS-D5
    haloShowPanels()   // halos-2 R16 — the panel is back for the next Edit
  }
  if (!keepMessage) clearEditError()
  refreshEditPanel()
  updateEditControls()
  updateHintText()
}

/** EM4 — the Edit button while Edit is on by itself: it stays, until Done. */
function keepEdit() {
  editAuto = false
  handlesHeld = false
  syncGizmoEnabled()
  refreshHalos()
  updateHintText()
}

function editCardOpen() {
  return !!(destinationCard?.isOpen() || addCard?.isOpen() || noteCard?.isOpen() || behaviorCard?.isOpen() || renameCard?.isOpen())
}

/**
 * EM3 — a card is open, or a Save is out: a tap away must not lose it. The importer
 * saves in stages for its own object, whatever is selected (Duet's S-1).
 */
function tapAwayHeld() {
  return !!(editCardOpen() || pendingRename || haloBehavior(selected)?.waiting || importPanel?.state.saving)
}

/** EM2 — while Edit is on by itself, a tap off the selected object only lets go of it. */
function tapAway(e) {
  spentTap = e ? { t: e.timeStamp, x: e.clientX, y: e.clientY } : null
  const held = tapAwayHeld()
  if (!held) selectForEdit(null)
  // a card on the screen explains itself; a wait doesn't (Duet's N-5)
  if (!editCardOpen() && (held || editDispatchBlocked())) haloMessage?.show('Waiting for the last change to go through.')
}

/** Duet's S-2 — the second click of a double-click whose first ended Edit: it runs nothing. */
function isSpentTap(e) {
  const first = spentTap
  spentTap = null
  if (!first) return false
  return e.timeStamp - first.t < (e.detail >= 2 ? 600 : 300) && Math.hypot(e.clientX - first.x, e.clientY - first.y) < 30
}

/** EM1 — once a frame: Edit that came on by itself ends when nothing is selected, open or awaited. */
function tickAutoEdit() {
  if (!modes.edit || !editAuto) return
  if (selected || selectRetry || tapAwayHeld() || editDispatchBlocked() ||
      modelForm?.isOpen() || libraryGrid?.isOpen() || teleporterForm?.isOpen()) return
  setEditMode(false, { keepMessage: true })
}

// Connection lifecycle and world reloads (B1): Edit mode off, and every
// unanswered edit forgotten — the next som-dump is the truth. W7: this, and
// only this, clears the undo and redo stacks.
function endEditSession() {
  setEditMode(false)
  // copy-objects K4 — leaving the world leaves Inspect; the clipboard is kept
  // (CP-L2: it survives a teleport and a sign-in, not a reload).
  setInspectMode(false)
  if (epPasteNotes) epPasteNotes.textContent = ''
  updateInspectControls()
  editTracker.reset()
  // R2 (round 2) — the session's end clears the hold, after the tracker's
  // reset: a reset reports no idle, so nothing else would release a hold still
  // in force at a reconnect or a world change.
  hold.clear()
  structure.reset()
  undo.endSession()
  skyAsked = null
  spentTap = null
  refreshHalos()   // EM5 — Undo and Redo go with their history
  destinationCard?.reset()   // object-sections OS-L5
  noteCard?.reset()
  renameCard?.close()
  pendingRename = null
  // Z7 — Edit off closes the Model form too (it lives in the Edit panel).
  if (modelForm?.isOpen()) modelForm.close()
  // Z2 — and the Library grid, which lives there as well.
  if (libraryGrid?.isOpen()) libraryGrid.close()
}

editToggleBtn.addEventListener('click', () => {
  if (modes.edit && editAuto) keepEdit()
  else setEditMode(!modes.edit)
  // object-sections §33 — no panel opens any more: how to begin, once a page
  if (!modes.edit || !haloMessage || editHowSaid) return
  editHowSaid = true
  haloMessage.show(`${touchSeen ? 'Hold' : 'Right-click'} an object to change it. To add something, open the planet.`, { note: true })
})

// ── Handles (B3) ────────────────────────────────────────────────────────

// TransformControls captures the pointer on every press while enabled, even
// with nothing attached. Enable it only in Edit mode, with an object selected,
// and not while that object's rename is unanswered — nor while an undo or a
// redo is in flight or a structural request is pending (Y4, Rev 2 #3).
function syncGizmoEnabled() {
  if (!gizmo) return
  const renaming = !!pendingRename && pendingRename.node === selected
  // halos-2 R16 — held handles (typeof: the wiring tests run this body alone)
  const held = typeof handlesHeld !== 'undefined' && handlesHeld === true
  const on = modes.edit && !!selectedObj && !renaming && !editDispatchBlocked() && !held
  // selection-parts T18 — a control turned off mid-drag never hears the
  // release (its onPointerUp returns when disabled), so its drag would stay
  // on and every later press would be refused until a reload (SP-L12). End
  // the drag first.
  if (!on) endHandleDrag()
  gizmo.enabled = on
  // halos-2 R16 — held handles are not drawn either (the outline shows the selection)
  // (and never drawn with nothing attached: `detach()` hides it — the fresh check's M-1)
  gizmo.visible = !held && !!gizmo.object
  // object-sections OS-D5 — the number box comes and goes with the handles
  if (typeof syncNumberBox === 'function') syncNumberBox()
}

/**
 * selection-parts T18 (SP-L9 (a), SP-L12 (a)) — end the control's own drag, if
 * one is under way, BEFORE the selection, the handles or their enabled state
 * change. `pointerUp` clears `dragging` and `axis`, which fires
 * `dragging-changed(false)`: `onHandleDragging(false)` then ends the gesture
 * with its final send (the move is kept and recorded). The press is spent:
 * the click that follows the real release selects nothing.
 */
function endHandleDrag() {
  if (!gizmo?.dragging) return
  handlePress.reset()
  gizmo.pointerUp({ button: 0 })
}

// selection-parts T17 (SP-L8 (a), SP-L11 (a)) — a press on a handle is a click
// until the pointer travels CLICK_SLOP_PX, and a double-click's second press
// never drags. The rule is edit-press.js's; this is the DOM half.
const handlePress = createHandlePress()
/**
 * The verdict of the last handle press that released as a click, for the
 * `click` that follows (SP-L10, SP-L11). Kept apart from `pressDown`: on touch
 * the compatibility `mousedown` (which makes `pressDown`) comes AFTER the
 * release, so a flag on `pressDown` would be lost (the fresh-agent code
 * check's finding 2). Cleared at every new press and used once.
 */
let handleClick = null
// Capture phase on the viewport: before the handles' own listeners on the
// canvas, so the press and every move are known before the object moves.
// touch-nav (the outside reviews' S-3, then S-5) — the press is the pointer that
// pressed: a touch pressed while a handle drags (TransformControls sets
// `dragging` at its press, before 4 px) is not a new press, and only the
// pressing pointer's moves count. Keyed on `isPrimary` instead, a stick held
// first would own the press and measure a handle press by the thumb.
let pressPointerId = null
viewportEl.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch' && gizmo?.dragging) return
  pressPointerId = e.pointerId
  handleClick = null
  // S-9 (the third review) — a touch press on a handle gets the touch slop: a
  // thumb-roll tap of 6 px moved the object and sent the edit.
  handlePress.down({ x: e.clientX, y: e.clientY, slop: e.pointerType === 'touch' ? touchSlopPx() : undefined })
}, true)
viewportEl.addEventListener('pointermove', (e) => {
  if (e.pointerId !== pressPointerId) return
  handlePress.move({ x: e.clientX, y: e.clientY })
}, true)

/** Put the selected object back where the SOM has it (T17: the live node is the record). */
function putBackHandle() {
  if (!selected || !selectedObj) return
  selectedObj.position.fromArray(selected.translation ?? [0, 0, 0])
  selectedObj.quaternion.fromArray(selected.rotation ?? [0, 0, 0, 1])
  selectedObj.scale.fromArray(selected.scale ?? [1, 1, 1])
}

function ensureGizmo() {
  if (gizmo) return
  gizmo = new TransformControls(stage.camera, canvas)
  // object-sections OS-L8 — before the two listeners below: they read the scale
  // it has put right
  createWholeScaleHandle({
    THREE, control: gizmo, surface: viewportEl, pageScale,
    step: () => (epSnapScale.checked ? SCALE_STEP : null),
    begun: () => !!activeGesture,
  })
  gizmo.addEventListener('dragging-changed', (e) => onHandleDragging(e.value))
  gizmo.addEventListener('objectChange', onHandleChange)
  // object-sections OS-L7 — a drag may have put the object under the number box
  gizmo.addEventListener('dragging-changed', (e) => { if (!e.value) placeNumberBox() })
  threeScene.add(gizmo)          // the scene, not sceneGroup (replaced on reload)
  applySnaps()
}

function onHandleDragging(isDragging) {
  if (isDragging) {
    // selection-parts T17 — the press grabbed a handle; the gesture begins
    // only once the pointer has travelled (onHandleChange).
    handlePress.grab()
  } else {
    const released = handlePress.release()
    if (activeGesture) {
      activeGesture.end()
      activeGesture = null
      // A drag that changed nothing sends nothing, so no idle comes for it: the
      // drag's own end clears the hold (undo-hold, H3).
      hold.clear()
      // A drag is no selection. On touch the tap's `click` can still follow a
      // short drag, with a `pressDown` made after the release (outside code
      // review, S-1): the verdict says so.
      if (released.handle) handleClick = { drag: true }
    } else {
      // T17 — no gesture began: whatever the handles drew is put back.
      putBackHandle()
      if (released.click) {
        // the click that follows is a select click (SP-L8), from a handle
        // (SP-L10), and a double-click's second press counts whatever it
        // travelled (SP-L11)
        handleClick = { forced: released.forced === true }
        if (pressDown) pressDown.onHandle = false
      }
    }
  }
  refreshEditActions()
}

function onHandleChange() {
  if (!selectedObj) return
  if (!activeGesture) {
    // selection-parts T17 — within the slop (or a double-click's second
    // press) the change is put back and nothing else happens; past it the
    // gesture begins, unless a block holds it (Y4: no gesture begins while an
    // undo or a redo is in flight or a structural request is pending).
    const step = handlePress.change()
    if (step !== 'begin' || !selected || editDispatchBlocked()) {
      putBackHandle()
      return
    }
    activeGesture = editTracker.begin(selected)
    handlePress.begin()
    // F-L5 — the drag rule: behaviour sends to the edited node, its
    // descendants and its ancestors are dropped while the gesture lasts.
    hold.hold(selected)
    refreshEditActions()
  }
  // R1 (round 2) — the gesture records only the field the handle's own mode
  // changes: a Move drag cannot pick up a rotation an echo wrote mid-drag.
  activeGesture.update(handleUpdate(gizmo.mode, selectedObj))
  refreshEditVectors()
  // Z7 — LIVE during the drag: the pad's own world position is read again, so the
  // note appears as it is dragged onto the spawn point and hides as it leaves.
  refreshSpawnNote()
}

const SCALE_STEP = 0.1

function applySnaps() {
  syncNumberBox()   // object-sections OS-L7 — its Snap switch is the panel's box
  if (!gizmo) return
  gizmo.setTranslationSnap(epSnapGrid.checked ? 0.25 : null)
  gizmo.setRotationSnap(epSnapAngle.checked ? THREE.MathUtils.degToRad(15) : null)
  // Scale's snapping is createWholeScaleHandle's, for every handle (Duet's A):
  // the control's own would pull a small object up to a whole step
}
for (const cb of [epSnapGrid, epSnapAngle, epSnapScale]) cb.addEventListener('change', applySnaps)

epModes.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-mode]')
  if (!btn || !gizmo) return
  gizmo.setMode(btn.dataset.mode)
  for (const b of epModes.querySelectorAll('button[data-mode]')) b.classList.toggle('active', b === btn)
  syncNumberBox()
})

epSpaceBtn.addEventListener('click', () => {
  if (!gizmo) return
  const next = gizmo.space === 'world' ? 'local' : 'world'
  gizmo.setSpace(next)
  epSpaceBtn.textContent = next === 'world' ? 'World' : 'Local'
  syncNumberBox()
})

// Every frame: the handles follow the active camera (Space cycles cameras),
// and the outline follows the object.
function tickEditMode() {
  // copy-objects K4 — Inspect's outline follows its object too (Inspect and
  // Edit are never on together, so this comes before Edit's guard).
  if (inspectOutline) inspectOutline.update()
  if (inspectOutlineThick) inspectOutlineThick.follow(viewportEl.clientWidth, viewportEl.clientHeight)
  if (!modes.edit) return
  if (gizmo && gizmo.camera !== stage.camera) gizmo.camera = stage.camera
  if (outline) outline.update()
  if (outlineThick) outlineThick.follow(viewportEl.clientWidth, viewportEl.clientHeight)
}

// ── Selection (B2) ──────────────────────────────────────────────────────

function selectForEdit(node) {
  if (node === selected) return
  // selection-parts T18 — a handle drag ends first (the move kept), so the
  // handles never carry a drag to another object (SP-L9 (a)).
  endHandleDrag()
  if (activeGesture) { activeGesture.end(); activeGesture = null }
  leaveNumberBox()   // a number being typed is the old selection's
  selected = node
  attachSelected()
  clearEditError()
  refreshEditPanel()
  // Z7 — the spawn note follows the selection.
  refreshSpawnNote()
}

// Look the selected node's three.js object up by name (G4), and put the
// handles and outline on it. Called again after a rename and a reload.
function attachSelected() {
  selectedObj = selected && sceneGroup ? findNodeObject(sceneGroup, selected.name) : null
  if (selected && !selectedObj) selected = null
  if (gizmo) {
    if (selectedObj) gizmo.attach(selectedObj)
    else gizmo.detach()
  }
  syncGizmoEnabled()
  if (outline) {
    threeScene.remove(outline)
    outline.geometry.dispose()
    outline.material.dispose()
    outline = null
  }
  outlineThick?.dispose()
  outlineThick = null
  if (selectedObj) {
    // W2 (round 3) — a node selected before its first render (Duplicate and Undo
    // select the new node at once) still carries stale world matrices, and
    // `BoxHelper` measures with `Box3.setFromObject`, which walks with
    // `updateWorldMatrix` and so never refreshes a `SkinnedMesh`'s
    // `bindMatrixInverse`. Make the object's own transforms current FIRST: the
    // outline is then built from fresh ones, and a click on it lands on the
    // model. `outline.update()` per frame is unchanged.
    selectedObj.updateWorldMatrix(true, false)
    selectedObj.updateMatrixWorld(true)
    outline = new THREE.BoxHelper(selectedObj, 0xa78bfa)
    threeScene.add(outline)
    // halos-2 R26 — drawn bolder; the BoxHelper stays the measure
    outlineThick = createThickOutline(outline, { color: 0xa78bfa, scene: threeScene })
  }
}

// The SOM node an Edit-mode click lands on, resolved per B2.
function pickEditTarget(e, { includeHidden = true, current = null } = {}) {
  if (!sceneGroup || !client.som) return null
  const rect = viewportEl.getBoundingClientRect()
  const ndc = new THREE.Vector2(
    ((e.clientX - rect.left) / rect.width) * 2 - 1,
    -((e.clientY - rect.top) / rect.height) * 2 + 1,
  )
  const raycaster = new THREE.Raycaster()
  raycaster.setFromCamera(ndc, stage.camera)
  // Each hit → the SOM node of the nearest node object above it. Mesh and
  // primitive objects are skipped: a mesh is often named like another node.
  const lookup = { getNodeByName: (n) => client.som.getNodeByName(n), isDuplicatedName }
  const hits = []
  // F6 (S10) — in Edit mode hidden objects STAY selectable (F-L8: the owner can
  // select one, its outline shows, and the Visible checkbox un-hides it), so
  // this call keeps the hidden hits (`includeHidden: true`). Outside Edit mode
  // `PointerInputBridge._hitTest` is what skips them.
  //
  // copy-objects K4 — Inspect passes `includeHidden: false`: what a visitor is
  // offered is what they see.
  for (const hit of visibleHits(raycaster.intersectObjects(sceneGroup.children, true), { includeHidden })) {
    const node = nodeForHitObject(hit.object, lookup)
    if (node) hits.push(node)
  }
  return pickEditSelection(hits, {
    isSeeThrough: (node) => node === avatar.localNode,   // third person: it sits mid-view
    isExcluded: isEditExcluded,
    isDuplicatedName,
    // selection-parts T13 — the scoped policy: a click selects the top-level
    // object, a double-click goes one level deeper from `current`, a click
    // stays at the current level, Alt goes to the leaf.
    resolveRoot: resolveScopedSelection,
    descend: e.altKey,
    current,
    drill: e.detail >= 2,
  })
}

// E7 — a name shared by more than one glTF node. som.nodes can't show this:
// it is built from a name-keyed map, so duplicates collapse into one entry.
function isDuplicatedName(name) {
  const doc = client.som?.document
  if (!doc) return false
  let count = 0
  for (const n of doc.getRoot().listNodes()) {
    if (n.getName() === name && ++count > 1) return true
  }
  return false
}

// Capture phase, so the press is recorded before anything else handles it.
viewportEl.addEventListener('mousedown', (e) => {
  pressDown = { x: e.clientX, y: e.clientY, onHandle: !!gizmo?.dragging }
  // selection-parts T17 — the click count (`pointerdown` carries none)
  handlePress.count(e.detail)
}, true)

viewportEl.addEventListener('click', (e) => {
  // copy-objects K4 — an Inspect click selects with Edit mode's rules, hidden
  // objects excluded, and NEVER sends `activate`. Pointer lock is suspended in
  // Inspect, so clientX/Y is the real pointer.
  if (modes.inspect) {
    if (e.target !== canvas) return
    const down = pressDown
    pressDown = null
    if (!isSelectClick(down, { x: e.clientX, y: e.clientY }, { gestureEnded: false })) return
    const { node } = pickEditTarget(e, { includeHidden: false, current: inspected }) ?? { node: null }
    if (node !== inspected) inspectSelect(node)
    ipStatus.textContent = ''
    return
  }
  // F5/M3 (scripting-4b-2) — OUTSIDE Edit mode a click is the host's `select`:
  // the same slop and button rules as a selection (M3: a SOM `click` fires on
  // any button and any distance, so it is not used), and the same hit
  // resolution as `pickEditTarget`.
  //
  // scripting-4c AC6 — and it is now the click EVERY tab sends: the host runs the
  // behaviour here, and every other tab asks the server to run it in the host's.
  // While `#viewport` holds the pointer lock a click's target is the VIEWPORT and
  // clientX/Y are stuck at the lock's start point (P17), so a locked click is
  // accepted and aims from the screen centre.
  if (!modes.edit) {
    const locked = document.pointerLockElement === viewportEl
    if (locked) {
      if (e.target !== viewportEl) return
    } else if (e.target !== canvas) {
      return
    }
    const down = pressDown
    pressDown = null
    if (!isSelectClick(down, { x: e.clientX, y: e.clientY }, { gestureEnded: !!down?.onHandle })) return
    if (isSpentTap(e)) return
    // PN9 — half of an icon is off its picture: a tap there is a tap on the picture, not on
    // what stands behind
    const hit = markUnder(e, { locked })?.node ?? pickBehaviorTarget(e, { locked })
    // AC2/AC6 — ONE rule for every tab: an ordinary click on scenery shows
    // nothing and sends nothing.
    const target = activateClickTarget(hit)
    if (!target) {
      // pictures-notes PN1, PN6 — nothing here acts on a tap: a picture or a note opens large, in
      // this page alone, from any distance. The click ends here: the viewport's next
      // listener would take the mouse lock.
      if (opensLarge(hit) === true) { e.stopImmediatePropagation(); openLarge(hit) }
      return
    }

    // The decision and its execution live in `performActivateClick` (tested):
    // this tab IS the host, so it runs the behaviour here (AC-L3 (a) — the same
    // 10 m rule applies to the host's own clicks, so the same click works in
    // every one of the owner's tabs); any other tab pre-checks and then asks the
    // server to run it in the host's tab.
    const avatarNode = avatar?.localNode ?? null
    performActivateClick({
      hit,
      target,
      isHost: client.scriptHost?.active === true,
      runner,
      client,
      avatarNode,
      avatarPosition: avatarNode ? worldPosition(avatarNode) : undefined,
      targetPosition: worldPosition(target),
      targetBox: storedBounds(target),   // halos-2 R24
      notice: activateNotice,
    })
    return
  }
  if (e.target !== canvas) return
  const down = pressDown
  pressDown = null
  // A look-drag, or a press on a handle that became a drag, is not a
  // selection. selection-parts T17: a short press on a handle is (its mark is
  // cleared at the release), and a double-click's second press on a handle is
  // whatever it travelled (SP-L11).
  const fromHandle = handleClick
  handleClick = null
  if (fromHandle?.drag) return
  const forced = fromHandle?.forced === true && !down?.onHandle
  if (!forced && !isSelectClick(down, { x: e.clientX, y: e.clientY }, { gestureEnded: !!down?.onHandle })) return
  const { node, refused } = pickEditTarget(e, { current: selected }) ?? { node: null, refused: null }
  // edit-mode EM2 — Edit that came on by itself is about the one object
  if (editAuto && !(node && selected && topLevelAncestor(node) === topLevelAncestor(selected))) {
    // a part that can't be picked by name says why; the object stays held (Duet's N-7)
    if (refused) showEditError(refused)
    else if (!fromHandle) tapAway(e)
    return
  }
  // halos-2 R16 — an Edit-mode click is today's selection: handles and all
  if (handlesHeld) { handlesHeld = false; syncGizmoEnabled() }
  // SP-L10 — a click that began on a handle changes the selection only within
  // the selected object's top-level object (drilling and siblings); a press
  // over the floor or the sky behind a handle changes nothing.
  if (fromHandle && selected && !(node && topLevelAncestor(node) === topLevelAncestor(selected))) return
  selectForEdit(node)
  if (refused) showEditError(refused)
})

/**
 * pictures-notes P5, N4 — a note's words, or a picture shown large from its own file: the
 * loader's address, its limits and its pinned hash, and the largest image in it.
 */
const largeView = createLargeView({ parent: document.body })
function openLarge(node) {
  const spec = isPicture(node) ? node.extras.atrium.model : null
  const note = noteOf(node)
  if (!spec && !note) return
  if (document.pointerLockElement) document.exitPointerLock()
  resetTouch()   // a stick still held lets go
  markTip.hidden = true
  const worldBaseUrl = client.worldBaseUrl ?? null
  if (note) {
    const owner = client.connected ? client.world?.owner?.name : null
    largeView.open({ name: noteFrom(owner && shownText(owner, 100)), text: note.text })
    return
  }
  largeView.open({
    name: shownText(node.extras?.displayName || node.name, 200),
    load: async (signal) => {
      // not charged to the world's downloads: it is asked for, one at a time, and mostly in the browser's cache
      const got = await fetchModel({ url: spec.url, sha256: spec.sha256 ?? null, worldBaseUrl, signal })
      if (!got.ok) return got
      const glb = got.kind === 'glb' ? readGlb(got.bytes) : null
      const image = glb ? largestImage(glbImages(glb.json, glb.bin), imageHeader) : null
      return image ? { ok: true, ...image } : { ok: false, message: 'its file has no picture in it' }
    },
  })
}

/** PN9 — the icon on what a tap opens large: not on scenery, nor where a tap does something else. */
const openMarks = createOpenMarks({
  THREE,
  scene: threeScene,
  objectFor: (node) => shownNow().shown(node.name),
  list: () => (client.som?.allNodes ?? []).flatMap((node) => {
    if (opensLarge(node) !== true || activateClickTarget(node)) return []
    const { isDuplicated, shown } = shownNow()
    const object = isDuplicated(node.name) ? null : shown(node.name)
    if (!object) return []
    if (!isPicture(node)) return [{ node, kind: 'note', size: cardFace(object, isNodeObject)?.size ?? [0, 0] }]
    // not over an empty place: one still on its way, or that this world has no room for
    if (modelBridge.status(node.name)?.status !== MODEL_STATUS.loaded) return []
    return [{ node, kind: 'picture', size: node.extras.atrium.model.bounds ?? [1, 1] }]
  }),
})

/** The world by name, as it is drawn now: walked once for a frame that asks, not once for each note. */
let shownIndex = null
function shownNow() {
  return shownIndex ??= indexShown({
    names: (client.som?.document?.getRoot().listNodes() ?? []).map((n) => n.getName()), root: sceneGroup, isNodeObject,
  })
}

/** N3 — the words on the notes, whether or not a tap opens them. */
const noteDrawings = createNoteWords({
  THREE,
  objectFor: (node) => shownNow().shown(node.name),
  isNodeObject,
  budget: () => modelBridge.textureBudget,
  anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()),   // read from the side too
  list: () => (client.som?.allNodes ?? []).flatMap((node) => {
    const words = noteWords(node)
    return words && !shownNow().isDuplicated(node.name) && shownNow().shown(node.name) ? [{ node, ...words }] : []
  }),
})

/** The icon under the pointer, unless something stands in front of it. */
function markUnder(e, { locked = false } = {}) {
  if (!sceneGroup) return null
  const { x, y } = behaviorAim({ locked, clientX: e.clientX, clientY: e.clientY, rect: viewportEl.getBoundingClientRect() })
  const raycaster = new THREE.Raycaster()
  raycaster.setFromCamera(new THREE.Vector2(x, y), stage.camera)
  const mark = openMarks.under(raycaster)
  if (!mark) return null
  const front = visibleHits(raycaster.intersectObjects(sceneGroup.children, true))[0]
  return front && front.distance < mark.distance ? null : mark
}

// A mouse over an icon: what it means. A touch screen has no hover; there the tap itself says it.
const markTip = Object.assign(document.createElement('div'), { id: 'open-mark-tip', hidden: true })
viewportEl.append(markTip)
let markMove = null
function showMarkTip() {
  const e = markMove
  markMove = null
  const mark = e && e.target === canvas && e.buttons === 0 && !touchSeen && !modes.edit && !modes.inspect && !document.pointerLockElement ? markUnder(e) : null
  setIfChanged(markTip, 'hidden', !mark)
  setIfChanged(canvas, 'style.cursor', mark ? 'pointer' : '')
  if (!mark) return
  setIfChanged(markTip, 'textContent', MARK_TEXT[mark.kind])
  const box = viewportEl.getBoundingClientRect()
  markTip.style.left = `${Math.min(Math.max(e.clientX - box.left, 110), box.width - 110)}px`
  markTip.style.top = `${e.clientY - box.top}px`
  markTip.classList.toggle('below', e.clientY - box.top < 60)
}
viewportEl.addEventListener('mousemove', (e) => {
  if (!markMove) requestAnimationFrame(showMarkTip)
  markMove = e
})
viewportEl.addEventListener('mouseleave', () => { markTip.hidden = true })

/**
 * F5 — the SOM node under the cursor, for the host's `select` outside Edit mode.
 *
 * scripting-4c AC6 — with the pointer lock held the aim comes from the screen
 * centre (`behaviorAim`), never from the stale `clientX/Y` (P17).
 */
function pickBehaviorTarget(e, { locked = false } = {}) {
  if (!sceneGroup || !client.som) return null
  const rect = viewportEl.getBoundingClientRect()
  const { x, y } = behaviorAim({ locked, clientX: e.clientX, clientY: e.clientY, rect })
  const ndc = new THREE.Vector2(x, y)
  const raycaster = new THREE.Raycaster()
  raycaster.setFromCamera(ndc, stage.camera)
  const hit = visibleHits(raycaster.intersectObjects(sceneGroup.children, true))[0]
  if (!hit) return null
  return nodeForHitObject(hit.object, {
    getNodeByName: (n) => client.som.getNodeByName(n),
    isDuplicatedName,
  })
}

// ── The spawn note (Z7, edit-polish-3 L5a) ──────────────────────────────
//
// A selected pad — or a selected group holding one — within `nearSpawn` of the
// origin may catch an arriving visitor. The PAD's own world position decides
// (world-position.js composes the parents' translation, rotation and scale), and
// the note is only SHOWN: the trigger rules and the form's own spawn warning are
// untouched.

const SPAWN_NOTE = 'Near the spawn point: arriving visitors may land on this pad (it won\'t fire until they step off)'

/** Z7 — the ONE function that reads the current selection and sets the note. */
function refreshSpawnNote() {
  if (!epSpawnNote) return
  const near = Boolean(selected) && padNearSpawn(selected, worldPosition)
  const changed = epSpawnNote.textContent !== (near ? SPAWN_NOTE : '')
  epSpawnNote.textContent = near ? SPAWN_NOTE : ''
  epSpawnNote.style.display = near ? '' : 'none'
  if (changed) { refreshNumberBox(); if (!gizmo?.dragging) placeNumberBox() }   // §33: Move's box says it
}

/** An ancestor walk: is `node` at or below `root`? (Z7, the som:set rule) */
function isUnder(node, root) {
  if (!node || !root) return false
  for (let current = node; current; current = current.parent) {
    if (current === root) return true
  }
  return false
}

// ── The breadcrumb (selection-parts T14) ────────────────────────────────
//
// One row per panel (#ep-path, #ip-path), rebuilt ONLY when the path changes
// (the node objects and their names): refreshEditPanel runs on every som:set
// of the selection, and a row rebuilt between press and release delivers no
// click. Every name is another user's text: textContent, through shownText.

/** row → { path, names } as last rendered */
const pathRendered = new Map()

function renderPath(row, node) {
  if (!row) return
  const path = selectionPath(node)
  const names = path.map((n) => n.name)
  const last = pathRendered.get(row)
  if (last && last.path.length === path.length &&
      last.path.every((n, i) => n === path[i]) && last.names.every((x, i) => x === names[i])) return
  pathRendered.set(row, { path, names })
  const items = breadcrumbItems(path, { show: shownText })
  row.replaceChildren()
  row.style.display = items.length > 0 ? '' : 'none'
  items.forEach((item, i) => {
    if (i > 0) {
      const sep = document.createElement('span')
      sep.className = 'ep-crumb-sep'
      sep.setAttribute('aria-hidden', 'true')
      sep.textContent = '›'
      row.append(sep)
    }
    let el
    if (item.kind === 'crumb') {
      el = document.createElement('button')
      el.type = 'button'
      el.className = 'ep-crumb'
      el.dataset.level = String(path.indexOf(item.node))
    } else {
      el = document.createElement('span')
      if (item.kind === 'current') el.setAttribute('aria-current', 'location')
    }
    el.textContent = item.text
    if (item.title) el.title = item.title
    row.append(el)
  })
}

/**
 * A crumb's click: select that level if it is still the node of that name and
 * its name isn't another node's too (E7); else re-render. Focus goes back to
 * the canvas, so the movement keys work.
 */
function wireCrumbs(row, current, select, refuse) {
  row?.addEventListener('click', (e) => {
    const button = e.target.closest?.('button.ep-crumb')
    if (!button) return
    const node = pathRendered.get(row)?.path[Number(button.dataset.level)] ?? null
    button.blur()
    canvas.focus?.()
    // E7 first: with a duplicated name the lookup may return the other node
    if (node && isDuplicatedName(node.name)) { refuse(DUPLICATE_NAME_MESSAGE); return }
    if (!node || client.som?.getNodeByName(node.name) !== node) {
      // the path changed under the click: show the current selection's again
      pathRendered.delete(row)
      renderPath(row, current())
      return
    }
    select(node)
  })
}
wireCrumbs(epPath, () => selected, (node) => { if (modes.edit) selectForEdit(node) }, (text) => showEditError(text))
wireCrumbs(ipPath, () => inspected, (node) => { if (modes.inspect) { inspectSelect(node); ipStatus.textContent = '' } }, (text) => { ipStatus.textContent = text })


// ── Property panel (B5) ─────────────────────────────────────────────────

function fmt(v) {
  return String(Number(v.toFixed(3)))
}

/** One number of a field. A small scale keeps its digits: 0.0005 isn't "0.001", nor 0.0001 "0" (S-1). */
function fmtField(field, v) {
  return field === 'scale' && v !== 0 && Math.abs(v) < 0.1 ? String(Number(v.toPrecision(3))) : fmt(v)
}

function refreshEditPanel() {
  renderPath(epPath, selected)
  // small-fixes R4: runs on every som:set of the selection; change-only
  if (!selected) {
    setIfChanged(epEmpty, 'style.display', '')
    setIfChanged(epFields, 'style.display', 'none')
    refreshEditActions()
    return
  }
  setIfChanged(epEmpty, 'style.display', 'none')
  setIfChanged(epFields, 'style.display', '')
  refreshEditVectors()
  refreshNameField()
  refreshCreditRow()
  refreshModelRow()
  refreshBehaviorRow()
}

// copy-objects (post-review, from the DEV acceptance) — the selected object's
// credit, as the Inspect panel words it (claimed, never verified), set with
// textContent. Hidden when it carries none. `send` can't change a credit, so
// the selection is the only thing that moves it.
function refreshCreditRow() {
  if (!epCreditRow || !epCredit) return
  const lines = selected ? creditLines(selected.extras?.atrium) : []
  setIfChanged(epCreditRow, 'style.display', lines.length > 0 ? '' : 'none')
  setIfChanged(epCredit, 'textContent', lines.join('\n'))
}

// Position, rotation (degrees) and scale. A field being typed in is left alone.
function refreshEditVectors() {
  if (!selected) return
  const values = {
    translation: selected.translation ?? [0, 0, 0],
    rotation:    quatToEulerDeg(selected.rotation ?? [0, 0, 0, 1]),
    scale:       selected.scale ?? [1, 1, 1],
  }
  for (const input of epVectorInputs) {
    if (document.activeElement === input) continue
    // small-fixes R4 — only a value that changed is written
    setIfChanged(input, 'value', fmtField(input.dataset.field, values[input.dataset.field][Number(input.dataset.i)]))
    setIfChanged(input.dataset, 'shown', input.value)
  }
  // F6 — the Visible checkbox reads the SOM's own value, through the one
  // visibility path (`extras.__atrium_visible`, SOMNode.visible).
  if (epVisible) setIfChanged(epVisible, 'checked', selected.visible !== false)
  refreshNumberBox(values)
}

// Why the selected node's name can't be edited, or '' — the same rules the
// name field shows and the answers still decide.
function nameFieldProblem(node) {
  if (!node) return ''
  if (node.camera || node.light) {
    return 'Renaming a node with a camera or light is not supported yet'
  }
  if (isDuplicatedName(node.name)) {
    // E7 — until the server cleanup round fixes the name setter
    return 'Another node has the same name, so this one can’t be renamed yet'
  }
  return ''
}

function refreshNameField() {
  if (!selected) return
  const renaming = !!pendingRename && pendingRename.node === selected
  const reason = nameFieldProblem(selected)
  // R3 — the fields are held by a rename AND by any block: an undo or a redo
  // in flight, or a structural request pending. A move sent while either is
  // true would name the node by a stale name or write a hidden offset.
  const locked = fieldsDisabled({ renaming, blocked: editDispatchBlocked() })
  syncGizmoEnabled()
  // small-fixes R4 — change-only (this runs on every som:set of the selection)
  for (const input of epVectorInputs) setIfChanged(input, 'disabled', !!locked)
  refreshNumberBox()
  if (epVisible) setIfChanged(epVisible, 'disabled', !!locked)       // F6 — disabled in flight
  setIfChanged(epName, 'disabled', !!(locked || reason))
  setIfChanged(epName, 'title', reason)
  if (document.activeElement !== epName) {
    setIfChanged(epName, 'value', selected.name)
    setIfChanged(epName.dataset, 'shown', selected.name)
  }
  setIfChanged(epNameStatus, 'textContent', renaming ? 'Renaming…' : '')
  refreshEditActions()
}

// Enter commits (via blur → change). Escape restores the field and keeps the
// selection: it never reaches the document-level Escape handler (B5).
function onEditFieldKey(e) {
  if (e.key === 'Enter') {
    e.target.blur()
  } else if (e.key === 'Escape') {
    e.stopPropagation()
    e.target.value = e.target.dataset.shown ?? ''
    e.target.blur()
  }
}

/** `box`: the number box, when the number was typed there and not in the panel (OS6). */
function commitVectorField(field, box = null) {
  if (!selected) return
  const inputs = box ? box.inputs : epVectorInputs.filter(i => i.dataset.field === field)
  // Y4 — the dispatch path, not only the button state: an undo or a redo in
  // flight (or a pending structural request) leaves the field as it was
  // object-sections — a number that isn't taken says why (Duet's N-7, N-13)
  const typed = inputs.findIndex((input) => input.value.trim() !== input.dataset.shown)
  const refuse = (why) => {
    for (const i of inputs) i.value = i.dataset.shown ?? ''
    if (typed >= 0) showEditError(why)
  }
  if (editDispatchBlocked()) return refuse('That number wasn’t saved: another change is still going through. Try it again.')
  const texts = inputs.map(i => plainNumber(i.value))
  const nums = texts.map(Number)
  if (texts.some(t => t === '') || nums.some(n => !Number.isFinite(n))) {
    return refuse('That isn’t a number. Use a dot for decimals, and no commas.')
  }
  // Start from the node's full-precision value and replace only the axes whose
  // text changed, so the other axes aren't re-sent rounded to the display.
  const current = field === 'rotation'
    ? quatToEulerDeg(selected.rotation ?? [0, 0, 0, 1])
    : [...(selected[field] ?? (field === 'scale' ? [1, 1, 1] : [0, 0, 0]))]
  // object-sections OS-L7 — Keep proportions: the three by the ratio of the one typed
  const before = [...current]
  if (field === 'scale' && typed >= 0 && nums[typed] < 0 && before[typed] >= 0) {
    return refuse('A size can’t be negative.')   // Duet's C
  }
  if (field === 'scale' && box?.keepProportions && typed >= 0) {
    proportionalScale(current, typed, nums[typed]).forEach((v, i) => { current[i] = v })
  } else {
    inputs.forEach((input, i) => {
      if (input.value.trim() !== input.dataset.shown) current[i] = nums[i]
    })
  }
  if (!current.every(Number.isFinite)) return refuse('That number is too large.')   // N-2
  const value = field === 'rotation' ? eulerDegToQuat(current) : current
  clearEditError()
  let limited = ''
  if (field === 'scale' && typed >= 0) {
    // S-1: say so when the number typed is under what an edit allows
    const least = sanitizeTransform('scale', value, before)[typed]
    if (Math.abs(least - nums[typed]) > 1e-12) showEditError(limited = `The smallest it can go from here is ${fmtField('scale', Math.abs(least))}.`)
  }
  const seq = editTracker.commit(selected, field, value)
  if (limited) editNoteSeq = seq   // its own answer mustn't clear what was said about it
  refreshEditVectors()
  // Z7 — a numeric commit moves the pad too.
  refreshSpawnNote()
}

for (const input of epVectorInputs) {
  input.addEventListener('keydown', onEditFieldKey)
  input.addEventListener('change', () => commitVectorField(input.dataset.field))
}

// F6 (scripting-4b-2) — the Visible checkbox goes out through the SAME tracker
// as every node field: one dispatch path, one place that sees the block.
if (epVisible) {
  epVisible.addEventListener('change', () => {
    if (!selected) return
    if (editDispatchBlocked()) {
      epVisible.checked = selected.visible !== false
      return
    }
    editTracker.commit(selected, 'visible', epVisible.checked)
    refreshEditVectors()
  })
}

epName.addEventListener('keydown', onEditFieldKey)
epName.addEventListener('change', () => {
  if (!selected || epName.value === selected.name) return
  const node = selected
  const { seq, error } = sendRename(node, epName.value)
  if (error) showEditError(error)
  if (seq == null) epName.value = node.name
})

/** A new name for an object: the one way to send one. `{}`: not just now (Y4). */
function sendRename(node, value) {
  // Y4 — the dispatch path: while an undo or a redo is in flight or a
  // structural request is pending, the name stays as it is
  if (editDispatchBlocked() || pendingRename) return {}
  // Instant check against the D3 rules; the server still decides.
  const check = client.som?.checkNewName(value, node)
  if (check && !check.ok) return { error: check.message }
  try {
    const seq = client.renameNode(node.name, value)
    pendingRename = { seq, node }
    // Y1 — recorded only when the answer arrives AND the rename applied (U15)
    undo.registerRename(seq, { node, from: node.name, to: value })
    clearEditError()
    refreshNameField()
    return { seq }
  } catch (err) {
    return { error: err.message }
  }
}

/** Rename…: its card, on the selection (object-sections §33). */
function openRenameCard(node) {
  if (!renameCard || node !== selected || epName.disabled) { showEditError('Not possible just now. Try again in a moment.'); return }
  clearEditError()
  numberBoxWanted = false   // one box over the view at a time
  syncNumberBox()
  renameCard.show(node)
}

/** The card's place, worked out again; not under someone's typing. */
function placeRenameCard({ viewChanged = false } = {}) {
  if (!renameCard?.isOpen() || (renameCard.typing && !viewChanged)) return
  renameCard.place(boxSurroundings())
}

/** What the card of a ring's name says of the object: the Edit panel's read-only lines (§33). */
function aboutObject(node) {
  if (!node || node !== selected) return []
  const model = node.extras?.atrium?.model
  const clips = model ? animationControls?.offered() : null
  return [
    nameFieldProblem(node),
    node.parent ? `In ${shownText(breadcrumbText(node.parent))}` : '',
    ...creditLines(node.extras?.atrium),
    ...(model ? [`Model: ${shownText(model.url)} (${[epModelPinned.textContent, epModelStatus.textContent].filter(Boolean).join(', ')})`] : []),
    clips?.state === 'clip-missing' ? shownText(clips.text, 200) : '',
    epSpawnNote.textContent,
  ].filter(Boolean)
}

function showEditError(text) {
  epError.textContent = text || ''
  // object-sections — the panel is out of sight while a ring or the number box is
  // in use: the box says it, else a message over the view (Duet's S-2)
  numberBox?.setError(text)
  if (text && !numberBox?.open && haloHiddenPanels?.has(editPanel)) haloMessage?.show(text)
  else haloMessage?.clear()
}

function clearEditError() {
  epError.textContent = ''
  numberBox?.setError('')
  haloMessage?.clear()
}

// ── The number box (object-sections OS-D5, OS-L7) ───────────────────────
//
// Move, Rotate and Scale from a ring open it; ✕ closes it until one of them is
// chosen again. It shows only while the handles do, and not beside the Edit
// panel, which has the same numbers.

function syncNumberBox() {
  if (!numberBox) return
  const show = numberBoxWanted && modes.edit && !!gizmo && !!selected && !!selectedObj &&
    !handlesHeld && haloHiddenPanels.has(editPanel)
  if (!show) {
    if (numberBox.open) numberBox.hide()
    numberBoxFor = null
    return
  }
  numberBox.show()
  refreshNumberBox()
  // This runs on every som:set of the selection (a spinner sends 35 a second),
  // and placing measures the object: only when it is another object or mode.
  if (numberBoxFor?.node === selected && numberBoxFor.mode === gizmo.mode) return
  numberBoxFor = { node: selected, mode: gizmo.mode }
  placeNumberBox()
}

/** The numbers, the switches and the lock, as they are now. */
function refreshNumberBox(values = null) {
  if (!numberBox?.open || !selected || !gizmo) return
  const { field } = NUMBER_BOX_MODES[gizmo.mode]
  const now = values?.[field] ?? (field === 'rotation'
    ? quatToEulerDeg(selected.rotation ?? [0, 0, 0, 1])
    : selected[field] ?? (field === 'scale' ? [1, 1, 1] : [0, 0, 0]))
  numberBox.update({
    mode: gizmo.mode,
    texts: now.map((v) => fmtField(field, v)),
    inGroup: !!selected.parent,
    snap: snapBoxFor(gizmo.mode).checked,
    space: gizmo.space,
    warn: gizmo.mode === 'translate' ? epSpawnNote?.textContent ?? '' : '',
    disabled: fieldsDisabled({
      renaming: !!pendingRename && pendingRename.node === selected,
      blocked: editDispatchBlocked(),
    }),
  })
}

/** The panel's own snapping box for a mode: the number box's switch is that box. */
function snapBoxFor(mode) {
  return { translate: epSnapGrid, rotate: epSnapAngle, scale: epSnapScale }[mode]
}

/**
 * The selection is about to change: a number half typed belongs to the object it
 * was typed for, so it is committed now, or dropped if that object has gone.
 */
function leaveNumberBox() {
  const field = numberBox?.inputs.find((i) => i === document.activeElement)
  if (!field) return
  if (!selected || client.som?.getNodeByName(selected.name) !== selected) field.value = field.dataset.shown ?? ''
  field.blur()
}

/**
 * S-3 — the part of the viewport that can be seen, in its own px: less than all of
 * it while a phone's keyboard is open, or on a page zoomed in (the visual
 * viewport, as the corner halo uses).
 */
function visibleView() {
  const r = viewportEl.getBoundingClientRect(), v = window.visualViewport
  if (!v) return { x: 0, y: 0, w: r.width, h: r.height }
  const x = Math.max(0, v.offsetLeft - r.left), y = Math.max(0, v.offsetTop - r.top)
  const w = Math.min(r.width, v.offsetLeft + v.width - r.left) - x
  const h = Math.min(r.height, v.offsetTop + v.height - r.top) - y
  return w > 0 && h > 0 ? { x, y, w, h } : { x: 0, y: 0, w: r.width, h: r.height }
}

/**
 * At an edge of the view, clear of the page's controls and of the object. Left
 * where it is while a number is typed, unless what can be seen has changed
 * (`viewChanged`: the keyboard opened over it).
 */
function placeNumberBox({ viewChanged = false } = {}) {
  if (!numberBox?.open || (numberBox.typing && !viewChanged)) return
  numberBox.place(boxSurroundings())
}

/** What a box over the view is placed by: what can be seen, the page's controls, the object. */
function boxSurroundings() {
  const view = viewportEl.getBoundingClientRect()
  const fixed = []
  for (const id of ['hud', 'touch-stick', 'touch-fp', 'halo-cluster', 'reconnect-bar']) {
    const r = document.getElementById(id)?.getBoundingClientRect()
    if (r && r.width > 0 && r.height > 0) fixed.push({ x: r.left - view.left, y: r.top - view.top, w: r.width, h: r.height })
  }
  return { view: visibleView(), fixed, object: selectionRect(view.width, view.height) }
}

// ── Where a teleporter goes (object-sections OS-L5) ─────────────────────

/**
 * Why a destination can't be sent this moment: an Undo, an add or a delete, or this
 * object's new name is still out (a send names the object).
 */
function destinationHeld(node) {
  return editDispatchBlocked() || pendingRename?.node === node
}

/**
 * Why Copy waits: what is copied is what this tab holds, and a new destination is
 * only here once the server has answered (a move is here at once).
 */
function destinationOut() {
  return undo.destinationPending() ? 'Waiting for the server…' : null
}

/** What the ring's Destination… shows, or null where there is none. */
function haloDestination(node) {
  if (!destinationCard || node !== selected || !isTeleporter(node)) return null
  return {
    // E7: a send names the object, and would reach the other one
    problem: client.som?.getObjectByName(node.name) === node ? null : DUPLICATE_NAME_MESSAGE,
    label: truncateMiddle(teleporterLabel(teleporterDestination(node), currentWorldUrl)),
    waiting: destinationHeld(node) || destinationCard.busy(node),
  }
}

/** Destination…: the card, with where it goes now; its Save is one write and one Undo step. */
function openDestinationCard(node) {
  const now = haloDestination(node)
  if (now?.problem) { showEditError(now.problem); return }
  if (!now || now.waiting) { showEditError('Not possible just now. Try again in a moment.'); return }
  clearEditError()
  numberBoxWanted = false   // one box over the view at a time
  syncNumberBox()
  destinationCard.open({
    title: 'Destination',
    node,
    value: teleporterDestination(node),
    send: (to) => {
      const can = haloDestination(node)
      if (!modes.edit || !can || can.problem || destinationHeld(node)) return null
      const seq = client.sendField(node.name, DESTINATION_FIELD, to)
      undo.registerDestination(seq, { node, to })
      refreshEditActions()
      return seq
    },
  })
  destinationCard.place(boxSurroundings())
}

/** Once a frame: the card follows its teleporter, and goes when it isn't the selection any more. */
function tickDestinationCard() {
  if (destinationCard?.adding) { tickAddTeleporter(); return }   // §22
  const node = destinationCard?.node
  if (!node) return
  if (!modes.edit || node !== selected || !isTeleporter(node)) { destinationCard.close(); return }
  destinationCard.update({ value: teleporterDestination(node), blocked: destinationHeld(node) })
}

/** The card's place, worked out again; not under someone's typing. */
function placeDestinationCard({ viewChanged = false } = {}) {
  if (!destinationCard?.isOpen() || (destinationCard.typing && !viewChanged)) return
  destinationCard.place(destinationCard.adding ? { ...boxSurroundings(), object: null } : boxSurroundings())
}

// ── Add, in the planet's halo (object-sections §22) ─────────────────────
//
// Shape… and Group… are lists over the halo; Teleporter… opens the destination
// card for a new one, Model… and Library… the add card. A new object goes where
// the panel's buttons put it, in front of you, and its ring opens on it.

const NEW_EMPTY_GROUP = Symbol('new'), SKY_AGAIN = Symbol('again')   // choices that aren't a node or a sky
let addSelected = null     // what was selected when an add card opened
let addedFromCard = null   // the seq of a teleporter the open card added
let ringWanted = null      // a new object's ring, once there is something to put it round (auto-ring.js)
let padSentAt = null       // [x, z]: where the teleporter being added goes (§29, N-4)
const pressing = new Set()   // the pointers down, anywhere

/** In front of you, on the ground: the palette's own place. */
function inFrontOfYou() {
  const forward = new THREE.Vector3()
  stage.camera.getWorldDirection(forward)
  return palettePlacement(avatar.localNode?.translation ?? [0, 0, 0], forward.toArray())
}

/** halo-small A — may the planet's halo offer Add, Sky and Lights: in Edit, or where it can be turned on. */
function canAddHere() { return modes.edit || canEditNow() === true }

/** What the planet's Add offers, or null where you can't edit. */
function haloAdd() {
  if (!canAddHere()) return null
  return { blocked: editDispatchBlocked(), library: (libraryCatalog.models?.length ?? 0) > 0, groups: groupingAllowed() }
}

/** The sky's item: the panel's own select, read as it is now. Null with nothing to choose. */
function haloSky() {
  if (!canAddHere() || !epSky || epSky.options.length < 2) return null
  return { now: epSky.value === SKY_CUSTOM ? 'one that isn’t in the list' : epSky.selectedOptions[0]?.textContent ?? 'None', enabled: skyPicker?.waiting == null }   // the picker's own rule but for Edit (Duet's S-2)
}

/** §33 — what a tap in the view can't select, empty groups aside (they are in Add): lights, cameras. */
function unseenNodes() {
  return client.som ? bareNodes(client.som, groupRules()).map((e) => e.node).filter((n) => !isEmptyGroup(n)) : []
}

/** The planet's item for them, named for what there is; null where you can't edit, or with none. */
function haloUnseen() {
  if (!canAddHere() || !client.som) return null
  // asked on every som:set of the selection: worked out again only when what is in the world changes
  if (unseenItem?.som !== client.som) {
    const all = unseenNodes()
    const label = all.some((n) => n.light) ? 'Lights' : all.some((n) => n.camera) ? 'Cameras' : 'Unseen'
    unseenItem = { som: client.som, item: all.length ? { label } : null }
  }
  return unseenItem.item
}

/** A choice that is an object: its name, and the group it is in. */
const nodeChoice = (node) => ({ value: node, label: shownText(node.name), path: node.parent ? shownText(breadcrumbText(node.parent)) : '' })

/** The lists: shapes, empty groups, skies, lights and cameras. */
function addChoices(id) {
  if (!canAddHere()) return { note: 'You can’t change this world just now.', choices: [] }
  if (id === 'unseen') {
    const choices = unseenNodes().map(nodeChoice)
    return { note: choices.length ? '' : 'There are none any more.', choices }
  }
  if (id === 'add-shape') return { note: '', choices: epPaletteBtns.map((b) => ({ value: b.dataset.kind, label: b.textContent })) }
  if (id === 'sky') {
    const again = epSkyRetry && epSkyRetry.style.display !== 'none' ? [{ value: SKY_AGAIN, label: 'Try this sky again' }] : []
    const custom = epSky.value === SKY_CUSTOM ? 'The sky it has now isn’t in this list.' : ''
    return {
      note: epSkyStatus?.textContent || custom,
      choices: [...again, ...[...epSky.options].filter((o) => !o.disabled).map((o) => ({ value: o.value, label: o.textContent, current: o.value === epSky.value }))],
    }
  }
  const empty = client.som ? bareNodes(client.som, groupRules()).filter(({ node }) => isEmptyGroup(node)) : []
  return {
    note: 'Nothing shows in the view for an empty group. To put an object in one, use Grouping, then Add to, on the object’s ring.',
    choices: [
      { value: NEW_EMPTY_GROUP, label: 'New empty group', out: true },
      ...empty.map(({ node }) => nodeChoice(node)),
    ],
  }
}

/** One of Add's items, or a choice from one of its lists. */
function addRun(id, choice) {
  if (id === 'sky') {   // edit-mode EM6 — a sky is chosen, not edited: no Edit mode
    if (!canAddHere()) return
    skyAsked = skyTexture()
    skyPicker.refresh()
    if (choice === SKY_AGAIN) {
      if (epSkyStatus) epSkyStatus.textContent = ''   // the same failure again is said again (Duet's N-2)
      skyPicker.retry()
    } else if (epSky.disabled) showEditError('Not possible just now. Try again in a moment.')
    else { skyPicker.change(choice); skyAsked = skyTexture() }
    return
  }
  if (!modes.edit) setEditMode(true, { auto: true })   // halo-small A — as holding an object does (`haloSelect`)
  if (!modes.edit) return
  if (id === 'unseen') {
    if (client.som?.getNodeByName(choice?.name) !== choice || !isBareNode(choice)) { showEditError('That is gone. Open the list again.'); return }
    selectForEdit(choice)
    ringWhenThere(choice.name)
    return
  }
  if (id === 'add-empty' && choice !== NEW_EMPTY_GROUP) {   // one that is already here: it is only selected
    if (client.som?.getNodeByName(choice?.name) !== choice || !isEmptyGroup(choice)) { showEditError('That group is gone, or isn’t empty any more.'); return }
    selectForEdit(choice)
    ringWhenThere(choice.name)
    return
  }
  if (editDispatchBlocked()) { showEditError('Not possible just now. Try again in a moment.'); return }
  clearEditError()
  switch (id) {
    case 'add-shape': return addPrimitive(choice, { ring: true })
    case 'add-empty': return addEmptyGroup()
    case 'add-teleporter': return openAddTeleporter()
    case 'add-model': modelForm.open(); addCard?.sync(); return
    case 'add-note': return openAddNote()
    case 'add-library': if (!libraryGrid.isOpen()) libraryGrid.open(); addCard?.sync(); return
  }
}

/** A group with nothing in it, in front of you, to put things in. */
function addEmptyGroup() {
  const name = groupName(isNameFree)
  if (!name) { showEditError('No free name for a new group'); return }
  const descriptor = withNewObjectId({ name, translation: inFrontOfYou().position })
  let seq
  try {
    seq = client.addNode(descriptor)
  } catch (err) {
    showEditError(`Couldn’t add: ${err.message}`)
    return
  }
  structure.begin('add', seq, { name, descriptor, emptyGroup: true, ring: true })
  undo.registerAdd(seq, { name, duplicate: false })
  refreshEditActions()
}

/** Teleporter…: the destination card, for one that isn't there yet. */
function openAddTeleporter() {
  if (!destinationCard) return
  modelGate.closeCurrent()
  addCard?.sync()
  addCardOpened()
  destinationCard.open({
    title: 'New teleporter',
    words: { save: 'Add', saving: 'Adding…', refused: 'Couldn’t add it', noAnswer: ADD_NO_ANSWER },
    send: (destination) => {
      if (!modes.edit || editDispatchBlocked()) return null
      const name = teleporterName(isNameFree)
      if (!name) throw new Error('no free name for a new teleporter')
      const [x, , z] = inFrontOfYou().position
      const descriptor = withNewObjectId(buildTeleporterDescriptor({ name, position: [x, 0, z], destination }))
      const seq = client.addNode(descriptor)
      padSentAt = [x, z]
      structure.begin('add', seq, { name, descriptor, card: true })
      undo.registerAdd(seq, { name, duplicate: false })
      clearEditError()
      refreshEditActions()
      return seq
    },
    done: (seq) => { addedFromCard = seq },
  })
  tickAddTeleporter()
  placeDestinationCard({ viewChanged: true })
}

/**
 * pictures-notes N2, N5 — Note…: the card for one that isn't there yet, empty or with the
 * words of a text file (`{ name, note: { text } }`), which then gives the note its name.
 */
function openAddNote(read = null) {
  if (!noteCard) return
  modelGate.closeCurrent()
  addCard?.sync()
  destinationCard.close()
  addCardOpened()
  noteCard.show({
    key: 'new',
    title: 'New note',
    file: read && { text: read.note.text, hint: modelNameFromFile(read.name) },
    words: { save: 'Add', saving: 'Adding…', refused: 'Couldn’t add it', noAnswer: ADD_NO_ANSWER },
    send: (words, hint) => {
      if (!modes.edit || editDispatchBlocked()) return null
      const name = (hint && modelName(hint, isNameFree)) || modelName('Note', isNameFree)
      if (!name) throw new Error('no free name for a new note')
      const descriptor = withNewObjectId(buildNoteDescriptor({ name, ...inFrontOfYou(), ...words }))
      const seq = client.addNode(descriptor)
      structure.begin('add', seq, { name, descriptor, card: true })
      undo.registerAdd(seq, { name, duplicate: false })
      clearEditError()
      refreshEditActions()
      // S-2 — for a connection lost before the answer: is it there after all?
      const { objectId } = descriptor.extras.atrium, world = client.wsUrl
      const landed = () => (!client.connected || client.wsUrl !== world || !client.som ? null
        : client.som.allNodes.some((n) => n.extras?.atrium?.objectId === objectId))
      return { seq, landed }
    },
    done: (seq) => { addedFromCard = seq },
  })
  tickNoteCard()
  placeNoteCard({ viewChanged: true })
}

/** Why a note's words can't be changed just now, in words; null when they can. */
function noteHeld(node) {
  if (client.som?.getObjectByName(node.name) !== node) return DUPLICATE_NAME_MESSAGE   // E7: a send names the object
  return destinationHeld(node) || undo.destinationPending() ? 'Not possible just now. Try again in a moment.' : null
}

/** N4 — Edit note…: the card, with what it says now; its Save is one write and one Undo step. */
function openNoteCard(node) {
  if (!noteCard || !modes.edit || node !== selected || !noteOf(node)) return
  const held = noteHeld(node)
  if (held) { showEditError(held); return }
  clearEditError()
  numberBoxWanted = false   // one box over the view at a time
  syncNumberBox()
  noteCard.show({
    key: node.extras.atrium.objectId ?? node,
    title: 'Edit note',
    node,
    value: noteWords(node),
    send: (words) => {
      if (!modes.edit || noteHeld(node)) return null
      const seq = client.sendField(node.name, NOTE_FIELD, { ...noteOf(node), ...words })
      undo.registerWords(seq, { node, to: words })
      refreshEditActions()
      return seq
    },
  })
  placeNoteCard({ viewChanged: true })
}

/**
 * Once a frame. The card goes with Edit, with its note, and when something else is selected,
 * but not while there are words in it that aren't saved.
 */
function tickNoteCard() {
  if (!noteCard?.isOpen()) return
  const { node, adding, unsaved } = noteCard
  const left = adding ? addCardLeft() : node !== selected
  const gone = !adding && (!noteOf(node) || client.som?.getNodeByName(node.name) !== node)
  if (modes.edit && gone) {
    if (noteCard.gone()) showEditError('That note is gone from the world. Your words are kept: open Note in Add to use them.')
    return
  }
  if (!modes.edit || (left && !unsaved && !noteCard.waiting)) { noteCard.close(); return }
  noteCard.update({ value: adding ? null : noteWords(node), blocked: adding ? editDispatchBlocked() : noteHeld(node) !== null })
}

/** The card's place, worked out again; not under someone's typing. */
function placeNoteCard({ viewChanged = false } = {}) {
  if (!noteCard?.isOpen() || (noteCard.typing && !viewChanged)) return
  noteCard.place(noteCard.adding ? { ...boxSurroundings(), object: null } : boxSurroundings())
}

/** An add card shows: the panel and the number box make way, as for a ring. */
function addCardOpened() {
  behaviorCard?.close()
  renameCard?.close()
  addSelected = selected
  ringWanted = null
  numberBoxWanted = false
  hideHaloPanels()
  syncNumberBox()
}

/** Once a frame, while the New teleporter card is open. */
function tickAddTeleporter() {
  if (!modes.edit || addCardLeft()) { destinationCard.close(); return }
  let [x, , z] = inFrontOfYou().position
  if (destinationCard.waiting && padSentAt) [x, z] = padSentAt   // it has its place: turning changes nothing now
  destinationCard.update({
    value: null,
    blocked: editDispatchBlocked(),
    note: nearSpawn([x, 0, z]) ? 'Visitors arrive here and will land on this pad.' : '',
  })
}

/** Something else was selected since the card opened: it isn't what you're doing any more. */
function addCardLeft() { return !!selected && selected !== addSelected }

/** The add card's place, worked out again; not under someone's typing. */
function placeAddCard({ viewChanged = false } = {}) {
  if (!addCard?.isOpen() || (addCard.typing && !viewChanged)) return
  addCard.place({ ...boxSurroundings(), object: null })
}

/** Once a frame: the add card follows its forms; a new object's ring opens when it can. */
function tickAdd() {
  if (!addCard) return
  if (addCard.isOpen() && addCardLeft()) modelGate.closeCurrent()
  addCard.sync()
  const w = ringWanted
  if (!w) return
  const what = ringDecision(w, {
    now: performance.now(), editing: modes.edit, selected: selected?.name ?? null,
    shown: !!selectedObj && (isBareNode(selected) || !!haloSphere(selectedObj)),   // not a model still on its way
    busy: halos.isOpen() || objectHalo.isOpen() || addCard.isOpen() || noteCard.isOpen() || destinationCard.isOpen() || behaviorCard.isOpen() || renameCard.isOpen(),
    typing: !!document.activeElement?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])'),
    pressing: pressing.size > 0,
  })
  if (what === 'wait') return
  ringWanted = null
  if (what === 'open') objectHalo.openOn(selected, null)
}

function ringWhenThere(name) { ringWanted = wantRing(name, performance.now()) }

/** The server took a new object: select it, and open its ring. */
function selectAddedWithRing(name) {
  selectAdded(name)
  ringWhenThere(name)
}

/** S-3 — once a frame: when the camera comes to rest after moving, the box (or the card) may be over the object. */
function tickNumberBox() {
  if (!numberBox?.open && !destinationCard?.isOpen() && !addCard?.isOpen() && !noteCard?.isOpen() && !behaviorCard?.isOpen() && !renameCard?.isOpen()) return
  const now = stage.camera.matrixWorld.elements, eye = numberBoxEye
  if (!eye.at || now.some((v, i) => Math.abs(v - eye.at[i]) > 1e-4)) {
    numberBoxEye = { at: [...now], still: 0, moved: true }
  } else if (eye.moved && ++eye.still >= 15 && !gizmo?.dragging) {
    eye.moved = false
    placeNumberBox()
    placeDestinationCard()
    placeAddCard()
    placeNoteCard()
    placeBehaviorCard()
    placeRenameCard()
  }
}

/** The selection and its handles on the view, in px; null when they are out of it. */
function selectionRect(w, h) {
  if (!selectedObj) return null
  stage.camera.updateMatrixWorld()
  selectedObj.updateWorldMatrix(true, true)
  const toView = (v) => {
    const p = v.project(stage.camera)
    return p.z > 1 ? null : { x: (p.x + 1) / 2 * w, y: (1 - p.y) / 2 * h }   // z > 1: behind the camera
  }
  const points = []
  const box = new THREE.Box3().setFromObject(selectedObj)
  if (!box.isEmpty()) {
    for (let i = 0; i < 8; i++) {
      points.push(toView(new THREE.Vector3(
        i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z)))
    }
  }
  // the handles keep one size on the screen: about 0.13 of the view's height each way
  const at = toView(selectedObj.getWorldPosition(new THREE.Vector3()))
  const reach = 0.13 * h
  if (at) points.push({ x: at.x - reach, y: at.y - reach }, { x: at.x + reach, y: at.y + reach })
  const seen = points.filter(Boolean)
  if (seen.length === 0) return null
  const x0 = Math.max(0, Math.min(...seen.map((p) => p.x))), x1 = Math.min(w, Math.max(...seen.map((p) => p.x)))
  const y0 = Math.max(0, Math.min(...seen.map((p) => p.y))), y1 = Math.min(h, Math.max(...seen.map((p) => p.y)))
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null
}

// ── Answers from the server (B4, B6, B7) ────────────────────────────────

client.on('edit:accepted', ({ seq, applied, landed }) => {
  const mine = editTracker.accepted(seq)
  if (mine) {
    if (seq !== editNoteSeq) clearEditError()
    // F14 / B7 — the editor's own move of a pad, or of a group holding one
    if (subtreeSome(mine.node, isTeleporter)) rebuildPads()
  }
  // Y4 — the undo engine's own answers (a transform send, or a rename it sent)
  if (undo.onAccepted(seq, { applied, landed })) {   // grouping GR7: a move's applied/landed
    refreshEditVectors()          // the node holds the undone value now
    refreshEditActions()
    // Z7 — an undo or a redo of a transform moves its pads too.
    refreshSpawnNote()
  }
  renameAnswered(seq, 'accepted')
})

let opensSeq = null   // pictures-notes: “Opens large”, sent and unanswered
client.on('edit:rejected', ({ seq, code, message }) => {
  if (seq === opensSeq) showEditError(`Couldn’t change it: ${message || code}`)
  editTracker.rejected(seq, { code, message })
  if (undo.onRejected(seq, { code, message })) refreshEditActions()
  renameAnswered(seq, 'rejected', message || code)
})

client.on('edit:unknown', ({ seq }) => {
  editTracker.unknown(seq)
  if (undo.onUnknown(seq)) refreshEditActions()
  renameAnswered(seq, 'unknown')
})

/** A rename's answer, said once: in its card, or over the view if that has closed. */
function renameAnswered(seq, status, message = '') {
  if (!pendingRename || seq !== pendingRename.seq) return
  const typed = !pendingRename.direction     // an undo's rename brings its own message
  pendingRename = null
  const said = renameCard?.onAnswer(seq, status, message)
  if (typed && !said && status !== 'accepted') showEditError(status === 'rejected' ? `Couldn’t rename: ${message}` : RENAME_NO_ANSWER)
  refreshNameField()
  refreshEditActions()   // edit-mode EM5 — Undo and Redo waited for it too, Edit on or not
}

// The three.js object is renamed before som:rename fires (G4); attach again.
client.on('som:rename', () => {
  if (!selected) return
  attachSelected()
  refreshEditPanel()
})

// A removed node (or one under a removed ancestor): cancel its gestures, never
// write to it again, and drop it from the selection (B2, B4).
client.on('som:remove', ({ nodeName: goneName, removed } = {}) => {
  if (!client.som) return
  // subtree-add T5 (the fresh-agent check's M3) — a removal re-captures a
  // pending delete too: another tab removing a PART of the group we are
  // deleting changes what our Undo must bring back. (A removal of the pending
  // node itself ends the window, edit-undo.js reCapture.)
  undo.reCapture()
  const alive = (n) => client.som.getNodeByName(n.name) === n
  editTracker.pruneRemoved(alive)
  if (pendingRename && !alive(pendingRename.node)) pendingRename = null
  // N2 (1b-2) — this tab's own pending delete: the removal may be ours or
  // another tab's that reached the server first. Hold the message until our
  // own answer says which (it always arrives after this broadcast).
  const pendingDelete = structure.pending?.kind === 'delete' ? structure.pending.node : null
  if (pendingDelete && !alive(pendingDelete)) structure.removalSeen(pendingDelete)
  if (selected && !alive(selected)) {
    const gone = selected
    activeGesture = null           // already cancelled by pruneRemoved
    selectForEdit(null)
    if (structure.removalSeen(gone) === 'show') showEditError(REMOVED_MESSAGE)
  } else if (selected) {
    refreshNameField()             // a duplicate name may have gone
    // Z7 — a pad (or a group holding one) may have gone from under the selection.
    refreshSpawnNote()
  }
  resetStaleWorldCamera()
  // Z5 — the scene follows the SOM: a removed model node loses its instance.
  modelBridge.reconcile()
  // Z6 — and its wanted animation value goes with it. subtree-add T4 (the
  // ChatGPT review's N1): every member of a removed group, not only its root.
  for (const name of Array.isArray(removed) && removed.length > 0 ? removed : (goneName ? [goneName] : [])) {
    modelAnimations?.set(name, null)
  }
  refreshModelRow()
})

client.on('som:add', ({ nodeName }) => {
  if (selected) refreshNameField()
  // Z7 — a pad may have arrived under the selection.
  if (selected) refreshSpawnNote()
  modelBridge.reconcile()
  // Z6 — a model node that arrives carrying a saved state hands it over at once.
  const added = nodeName ? client.som?.getNodeByName(nodeName) : null
  if (added?.extras?.atrium?.model) {
    modelAnimations?.set(nodeName, added.extras.atrium.animation ?? null)
  }
  refreshModelRow()
})

// ── Add palette, Duplicate, Delete (Phase 3 step 1b-2) ──────────────────
// devtasks/PREBRIEF-edit-mode-ui-1b-2.md N1–N4. One structural request at a
// time (edit-structure.js); the server's answer decides what the panel shows.

function isNameFree(name) {
  return !!client.som?.checkNewName(name).ok
}

// N3 — read at click time, from current values (I14: an own edit emits no
// som:set, so nothing computed earlier is trusted). J4: the SOM wrappers don't
// expose geometry, so this reads the glTF-Transform node behind SOMNode.
function checkDuplicate(node) {
  const gltfNode = node?._node
  if (!gltfNode) return { ok: false, reason: 'Select an object first' }
  const name = copyName(node.name, isNameFree)
  if (!name) return { ok: false, reason: 'No free name for a copy' }
  // selection-parts T11 — a part's copy goes into the same group, 1.5 m along
  // world x (SP-L4 (b)): the offset in the parent's frame
  const offset = node.parent ? parentFrameOffset(worldMatrix(node.parent)) : DUPLICATE_OFFSET_X
  return prepareDuplicate(gltfNode, { name, isFree: isNameFree, trees: treesAllowed(), offset, ...partRules() })
}

function structuralBlock() {
  return structuralBlockReason({
    hasSelection: !!selected,
    // grouping GR8 — a Move to, Group or Ungroup in flight is a structural
    // request: it blocks what a pending one blocks, and says so
    pending:      !!structure.pending || undo.doing(),
    dragging:     !!activeGesture || !!gizmo?.dragging,
    renaming:     !!pendingRename && pendingRename.node === selected,
    // Y2, U14; and a teleporter's destination: a copy made now would have the old one
    sending:      editTracker.pendingCount > 0 || undo.destinationPending(),
    undoing:      undo.inFlight() && !undo.doing(), // Y4, Rev 2 #3
  })
}

// The hint runs on many events (remote sets, avatars joining), so it checks
// rules 1–8 each time but measures the copy's real size (rule 9) once per
// selected node (outside review S2). The click measures again.
let dupSize = { node: null, result: null }

function duplicateHint(node) {
  const gltfNode = node?._node
  if (!gltfNode) return 'Select an object first'
  const problem = duplicateRuleProblem(gltfNode, { trees: treesAllowed(), ...partRules() })
  if (problem) return problem.reason
  if (dupSize.node !== node) dupSize = { node, result: checkDuplicate(node) }
  return dupSize.result.ok ? null : dupSize.result.reason
}

// Enabled state and tooltips. A hint only: every click checks again.
function refreshEditActions() {
  const blocked = editDispatchBlocked()
  // the open Model form's Save follows the same block (it re-reads dispatchAllowed)
  if (modelForm?.isOpen()) modelForm.render()
  // R3 — the block reaches the handles and the fields, not only the buttons:
  // a handle left live during an undo or a pending request would move the
  // object with nothing sent, and the next real drag would commit the hidden
  // offset. Every place a block starts or ends calls this.
  syncGizmoEnabled()
  const locked = fieldsDisabled({
    renaming: !!pendingRename && pendingRename.node === selected,
    blocked,
  })
  for (const input of epVectorInputs) setIfChanged(input, 'disabled', !!(locked))
  if (epVisible) setIfChanged(epVisible, 'disabled', !!(locked))
  const nameProblem = nameFieldProblem(selected)
  setIfChanged(epName, 'disabled', !!(locked || !!nameProblem))
  setIfChanged(epName, 'title', nameProblem)
  // Z3/Z7/Z2 — the Teleporter, Model and Library buttons join the palette's
  // enable rule. They are not palette buttons (no data-kind), so they are added
  // here. The Library button is HIDDEN when the catalog has no models (Z1).
  const hasLibraryModels = (libraryCatalog.models?.length ?? 0) > 0
  if (epLibrary) setIfChanged(epLibrary, 'style.display', hasLibraryModels ? '' : 'none')
  for (const b of [...epPaletteBtns, epTeleporter, epModel, epLibrary]) setIfChanged(b, 'disabled', !!(blocked || !modes.edit))
  // Z2 — the grid re-reads the tile rule wherever the palette refreshes its
  // buttons: a tile is enabled only while !blocked && modes.edit AND no library
  // add is in flight.
  libraryGrid?.refresh()
  // Z4 — the Sky picker's enable rule (the select and its Retry button).
  skyPicker?.refresh()
  const block = structuralBlock()
  setIfChanged(epDelete, 'disabled', !!block)
  setIfChanged(epDelete, 'title', block ?? 'Delete the selected object')
  let dupReason = block
  if (!dupReason) dupReason = duplicateHint(selected)
  setIfChanged(epDuplicate, 'disabled', !!dupReason)
  setIfChanged(epDuplicate, 'title', dupReason ?? 'Duplicate the selected object')
  // copy-objects K5/K6 — Copy follows the selection (Duplicate's rule, the
  // credit skipped); Paste needs Edit mode, a clipboard and nothing blocking.
  if (epCopy) {
    const copyReason = destinationOut() ?? copyHint(selected)
    setIfChanged(epCopy, 'disabled', !!copyReason)
    setIfChanged(epCopy, 'title', copyReason ?? 'Copy the selected object')
  }
  if (epPaste) {
    setIfChanged(epPaste, 'disabled', !!(blocked || !modes.edit || !clipboard))
    setIfChanged(epPaste, 'title', clipboard ? `Paste “${clipboard.descriptor.name}” in front of you` : 'Nothing has been copied')
  }
  // Y5 — Undo and Redo, beside Duplicate and Delete. The tooltip is the Y1
  // label, or the Y4 reason (`Nothing to undo`, `Waiting for the server…`).
  const undoReason = undo.reason('undo')
  setIfChanged(epUndo, 'disabled', !!undoReason)
  setIfChanged(epUndo, 'title', undoReason ?? undo.label('undo'))
  const redoReason = undo.reason('redo')
  setIfChanged(epRedo, 'disabled', !!redoReason)
  setIfChanged(epRedo, 'title', redoReason ?? undo.label('redo'))
  // grouping GR8 — the composite's hold is released by its own answer (the
  // tracker's idle never fires for a move), and the Group row follows
  if (compositeHold && !undo.inFlight()) { compositeHold = false; hold.clear() }
  refreshGroupActions()
  refreshHalos()   // halos-1 — the clipboard chip says whether a tap pastes
}

// Y5 — the two buttons. A click checks again (Y4): the reason is the tooltip,
// and the same guard blocks the keys.
epUndo.addEventListener('click', () => { undo.run('undo'); refreshEditActions() })
epRedo.addEventListener('click', () => { undo.run('redo'); refreshEditActions() })

// Y5/W9 + K3/Z5 — the ONE Edit-mode key listener: Ctrl+Z (Cmd+Z) undo;
// Ctrl+Shift+Z (Cmd+Shift+Z) and Ctrl+Y redo; Delete and Backspace delete;
// Ctrl/Cmd+D duplicates. Which key is which lives in edit-keys.js (Z4); this
// is the DOM half. It stays registered BEFORE the canvas navigation listener,
// which passes e.code to navigation with no modifier check.
//
// Nothing happens unless Edit mode is on and focus is not in a text-entry
// field — that Ctrl+Z, that Backspace and that Ctrl/Cmd+D are the browser's
// own (U9). R9: a checkbox, a radio or a button (a snap toggle) does not
// swallow the keys.
//
// Every recognised key takes the event (preventDefault +
// stopImmediatePropagation), whether or not it runs: in Edit mode Ctrl/Cmd+D
// must never reach navigation (KeyD strafes) or open the bookmark dialog.
// A repeat is taken but not run, so holding the key makes one change.
document.addEventListener('keydown', (e) => {
  const result = editKeyAction(keyEventFor(e), { editOn: modes.edit, undoOn: undoShown() })
  if (!result) return
  e.preventDefault()
  e.stopImmediatePropagation()
  if (!result.run) return

  if (result.action === 'undo' || result.action === 'redo') {
    undo.run(result.action)
    refreshEditActions()
    return
  }
  // Delete and Duplicate do exactly what their buttons' clicks do: same
  // handler, so W6's dialog, the pause and the identity re-check all apply.
  // Nothing selected: the key is taken and nothing more happens (no message).
  // Selected but blocked: the button's tooltip is the reason shown.
  const button = result.action === 'delete' ? epDelete : epDuplicate
  if (!selected) return
  if (button.disabled) {
    showEditError(button.title)
    return
  }
  button.click()
})

// The small target description edit-keys.js reads (Z4): the field the event
// target sits inside, if any, so a key inside a name field stays the field's.
function keyEventFor(e) {
  const el = e.target?.closest?.('input, textarea, select') ?? e.target
  return {
    key: e.key,
    ctrlKey: e.ctrlKey,
    metaKey: e.metaKey,
    shiftKey: e.shiftKey,
    altKey: e.altKey,
    repeat: e.repeat,
    target: { tagName: el?.tagName, type: el?.type },
  }
}

// N1 — a palette primitive, along the view, resting on y = 0.
epPalette.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-kind]')
  if (!btn || !modes.edit || editDispatchBlocked()) return
  addPrimitive(btn.dataset.kind)
})

/** `ring`: from the planet's Add (object-sections §22), its ring opens on it. */
function addPrimitive(kind, { ring = false } = {}) {
  const name = paletteName(kind, isNameFree)
  if (!name) { showEditError('No free name for a new object'); return }
  const origin = avatar.localNode?.translation ?? [0, 0, 0]
  const forward = new THREE.Vector3()
  stage.camera.getWorldDirection(forward)
  const { position, rotation } = palettePlacement(origin, forward.toArray())
  // E7 — every new object carries a permanent id. The stamped descriptor is
  // what the structure tracker records, so the retry reuses it unchanged.
  const descriptor = withNewObjectId(buildPrimitiveDescriptor({ kind, name, position, rotation }))
  let seq
  try {
    seq = client.addNode(descriptor)
  } catch (err) {
    showEditError(`Couldn’t add: ${err.message}`)
    return
  }
  // The answer can't be handled before this handler returns (one thread).
  structure.begin('add', seq, { name, primitive: kind, descriptor, ring })
  // Y7 — recorded from its answer, whatever the Edit mode then
  undo.registerAdd(seq, { name, duplicate: false })
  clearEditError()
  refreshEditActions()
}

// N3 — the copy is built from the node as it is now.
epDuplicate.addEventListener('click', () => {
  if (!modes.edit || !selected || structuralBlock()) return
  const node = selected
  const check = checkDuplicate(node)
  if (!check.ok) {
    showEditError(check.reason)
    refreshEditActions()
    return
  }
  // selection-parts T11 — a part's copy goes under the same parent (by name,
  // as `parent` travels); the Undo engine is told where, to notice a group
  // replaced meanwhile (N-4)
  const parent = node.parent ?? null
  let seq
  try {
    seq = client.addNode(check.descriptor, { parent: parent?.name })
  } catch (err) {
    showEditError(`Couldn’t duplicate: ${err.message}`)
    return
  }
  structure.begin('duplicate', seq, { name: check.descriptor.name, node })
  undo.registerAdd(seq, { name: check.descriptor.name, duplicate: true, expectParent: parent })
  clearEditError()
  refreshEditActions()
})

// copy-objects K5 — Copy in Edit mode, for Paste here or in another world.
epCopy?.addEventListener('click', () => {
  if (!modes.edit || !selected) return
  const out = destinationOut()
  const result = out ? { ok: false, reason: out } : copyNode(selected)
  if (!result.ok) {
    showEditError(result.reason)
  } else {
    clearEditError()
    epPasteNotes.textContent = `Copied “${selected.name}”${partsText(descriptorPartsSummary(result.snapshot.descriptor))}.`
  }
  refreshEditActions()
})

// copy-objects K6 — Paste: an ordinary world `add` at the palette's spot ahead
// of you, prepared from a copy of the clipboard (never the clipboard itself),
// with its own answer branch in onStructureAnswer and an Undo entry.
epPaste?.addEventListener('click', () => {
  if (!modes.edit || !clipboard || editDispatchBlocked()) return
  const origin = avatar.localNode?.translation ?? [0, 0, 0]
  const forward = new THREE.Vector3()
  stage.camera.getWorldDirection(forward)
  const { position } = palettePlacement(origin, forward.toArray())
  const prepared = preparePaste(clipboard, {
    isFree: isNameFree,
    position,
    destOrigin: AtriumClient.wsOriginToHttpOrigin(client.wsUrl),
    destWorldId: client.world?.id ?? null,
    // subtree-add T7 — this server's add level: no group, and no material ref, below 3
    destAddFields: client.serverAddFields,
    // K8 — the other-host question, through the page's own confirm; none declines.
    confirm: (question) => (typeof window === 'undefined' || typeof window.confirm !== 'function'
      ? false
      : window.confirm(question)),
  })
  if (!prepared.ok) {
    if (!prepared.declined) showEditError(`Couldn’t paste: ${prepared.reason}`)
    return
  }
  if (!modes.edit || editDispatchBlocked()) return     // the question paused the page
  const name = prepared.descriptor.name
  let seq
  try {
    seq = client.addNode(prepared.descriptor)
  } catch (err) {
    showEditError(`Couldn’t paste: ${err.message}`)
    return
  }
  // subtree-add T6 — every member's original name, for the retry's re-choice
  const originals = treeMembers(clipboard.descriptor).map((d) => d.name)
  structure.begin('add', seq, { name, descriptor: prepared.descriptor, paste: true, baseName: clipboard.descriptor.name, originals })
  // Y7 — recorded from its answer: a refused paste records nothing.
  undo.registerAdd(seq, { name, duplicate: false })
  clearEditError()
  // subtree-add T6 — the paste note summarises a group after its name
  const pastedLine = prepared.parts.parts > 0 ? [`Pasted “${shownText(name, 80)}”${partsText(prepared.parts)}.`] : []
  epPasteNotes.textContent = [...pastedLine, ...prepared.notes].join('\n')
  refreshEditActions()
})

/** copy-objects K6 — the paste branch's error, or null for an accepted answer. */
function pasteAnswerError(status, message) {
  if (status === 'accepted') return null
  return `Couldn’t paste: ${message ?? 'the world did not answer'}`
}

// K6 — one retry of a paste whose name another tab took first, with the next
// `copyName`, as the palette's retry; never retried twice. subtree-add T6 (S4):
// the NAMES only are chosen again, every member's, against the world as it
// now is (the taken name may be a part's); the position, the ids and K8's
// answers stay as prepared.
function retryPaste(request, name) {
  const descriptor = renamePaste(request.descriptor, { rootName: name, originals: request.originals ?? [request.baseName], isFree: isNameFree })
  if (!descriptor) return false
  let seq
  try {
    seq = client.addNode(descriptor)
  } catch {
    return false
  }
  const begun = structure.begin('add', seq, { name, descriptor, paste: true, baseName: request.baseName, originals: request.originals, retried: true })
  if (begun) undo.registerAdd(seq, { name, duplicate: false })
  return begun
}

// N2 — a delete of a node that can come back asks nothing; one that can't
// asks, and says so (W6 supersedes design §4.1 for restorable nodes).
// The pause after the dialog lets messages that arrived meanwhile be handled.
const AFTER_DIALOG_MS = 50
epDelete.addEventListener('click', async () => {
  if (!modes.edit || !selected || structuralBlock()) return
  const node = selected
  // Y2 — captured at click time, before the delete is sent, from current
  // values only (a pending transform send blocks the click, U14)
  const capture = undo.capture(node)
  // grouping GR-L5 (a) (the code check's finding 4) — a Delete in a tree just
  // over a GR4 bound can't come back either: its re-add would be refused
  const tooLarge = capture.ok && groupingAllowed() && !!deleteUndoProblem(node)
  if (!capture.ok || tooLarge) {
    const n = countDescendants(node)
    const why = tooLarge ? `This can’t be undone: ${BOUNDS_REASON}.` : 'This can’t be undone.'
    const question = n > 0
      ? `Delete "${node.name}" and ${n} object${n === 1 ? '' : 's'} inside it? ${why}`
      : `Delete "${node.name}"? ${why}`
    if (!window.confirm(question)) return
    // Outside review S1: the dialog paused this page, so messages that arrived
    // meanwhile are still queued. Let them land before sending: if another tab
    // removed this object (and perhaps made a new one with its name), the
    // delete-by-name would hit the wrong object. Re-check by identity.
    await new Promise((r) => setTimeout(r, AFTER_DIALOG_MS))
  }
  if (!modes.edit || selected !== node || structuralBlock()) return
  if (client.som?.getNodeByName(node.name) !== node) return
  const subtree = collectSubtree(node)
  let seq
  try {
    seq = client.removeNode(node.name)
  } catch (err) {
    showEditError(`Couldn’t delete: ${err.message}`)
    return
  }
  structure.begin('delete', seq, { name: node.name, node, subtree })
  // W5 — a delete that can't come back isn't recorded; its answer clears redo
  undo.registerDelete(seq, { node, name: node.name, descriptor: capture.ok && !tooLarge ? capture.descriptor : null })
  clearEditError()
  refreshEditActions()
})


// ---------------------------------------------------------------------------
// grouping GR8 — Group, Ungroup, Move to and Empty groups
// (devtasks/PREBRIEF-grouping.md FINAL Rev 2). The plans and lists are
// edit-group.js's; the messages and the Undo entries are edit-undo.js's
// (`undo.group`, `undo.ungroup`, `undo.moveTo`). Each is a structural request:
// one at a time, blocking what a pending one blocks (`structuralBlock`).
// ---------------------------------------------------------------------------

/** GR5 — the server applies parent changes (level 4); below it the row is hidden. */
function groupingAllowed() {
  return Number.isInteger(client.serverAddFields) && client.serverAddFields >= 4
}

// Function declarations (hoisted): refreshEditActions can run before this
// block is reached while the module evaluates.
function groupRules() { return { isExcluded: isEditExcluded } }
function isAddressable(node) { return !!node && !!node.name && client.som?.getObjectByName(node.name) === node }
function underOrIs(node, test) { for (let n = node; n; n = n.parent) if (test(n)) return true; return false }
function hasOwnSource(n) { return n?.extras?.atrium?.source != null }
function hasModel(n) { return n?.extras?.atrium?.model != null }
var ANIMATED_REASON = 'an animation moves it in local values'   // var: read by hoisted functions

/** Why the selected object can't be moved at all (Group, Move to), or null. */
function movableProblem(node) {
  if (!node) return 'Select an object first'
  if (underOrIs(node, isEditExcluded)) return 'Avatars can’t be grouped'
  if (underOrIs(node, hasOwnSource)) return 'External content can’t be grouped'
  if (!isAddressable(node)) return 'This object can’t be found by its own name'
  if (isReferenced(node._node)) return ANIMATED_REASON
  // GR3 step 3: nothing goes back into a model, so its parts don't leave (the outside review's N-1)
  if (hasModel(node.parent)) return 'It is part of a model'
  return null
}

/** GR8's Group rule, or null. */
function groupHint(node) {
  const block = structuralBlock() ?? movableProblem(node)
  if (block) return block
  if (node.parent && !isAddressable(node.parent)) return 'Its group can’t be found by its name'
  if (treeBoundsProblem(regroupCounts(node.parent ?? null, [node]))) return BOUNDS_REASON
  return null
}

/** A behaviour's granted targets name this objectId (GR-L6 (a): Ungroup would delete a grant's target). */
function isGrantedTarget(node) {
  const id = node.extras?.atrium?.objectId
  if (id == null || !client.som) return false
  return client.som.nodes.some((n) => (n.extras?.atrium?.behavior?.targets ?? []).includes(id))
}

/** GR-L6 (a)'s Ungroup rule, or null: a group with nothing of its own. */
function ungroupHint(node) {
  const block = structuralBlock()
  if (block) return block
  if (!node) return 'Select a group first'
  if (node.children.length === 0) return 'It has nothing inside to take out'
  if (underOrIs(node, isEditExcluded) || underOrIs(node, hasOwnSource)) return 'This can’t be ungrouped'
  if (node._node.getMesh()) return 'It is an object with a shape of its own: use Move to on its parts'
  const atrium = node.extras?.atrium ?? {}
  if (atrium.model != null) return 'It is a model'
  if (atrium.behavior != null) return 'It has a behaviour'
  if (isTeleporter(node)) return 'It is a teleporter'
  if (node.visible === false) return 'Show the group first'
  if (hasModel(node.parent)) return 'It is inside a model'   // its parts would go into the model (N-1)
  if (isGrantedTarget(node)) return 'A behaviour is allowed to change it'
  // the Delete capture's own rule, credit included (GR-L6 (a); the code check's finding 3)
  const own = ownNodeProblem(node._node)
  if (own) return own.reason
  if (!isAddressable(node)) return 'This group can’t be found by its own name'
  if (node.parent && !isAddressable(node.parent)) return 'Its group can’t be found by its name'
  for (const part of node.children) {
    if (!isAddressable(part)) return `“${part.name}” can’t be found by its own name`
    if (isReferenced(part._node)) return `“${part.name}”: ${ANIMATED_REASON}`
  }
  const plan = ungroupPlan(node)
  if (!plan.ok) return `“${plan.node.name}”: ${MOVE_REASONS[plan.rule]}`
  return null
}

/** GR-L5 (a) — an action whose Undo GR4 would refuse asks first; not recorded if confirmed. */
function askUnundoable(problem) {
  if (!problem) return { go: true, record: true }
  const ok = typeof window !== 'undefined' && typeof window.confirm === 'function' &&
    window.confirm(`This can’t be undone: ${BOUNDS_REASON}. Go ahead?`)
  return { go: ok, record: false }
}

epGroup?.addEventListener('click', () => {
  if (!modes.edit || !selected || !groupingAllowed()) return
  const node = selected
  const reason = groupHint(node)
  if (reason) { showEditError(reason); refreshEditActions(); return }
  const plan = groupPlan(node, { isFree: isNameFree })
  if (!plan.ok) { showEditError(`Couldn’t group: ${plan.reason}`); return }
  if (undo.group(node, plan)) clearEditError()
  refreshEditActions()
})

epUngroup?.addEventListener('click', async () => {
  if (!modes.edit || !selected || !groupingAllowed()) return
  const node = selected
  const reason = ungroupHint(node)
  if (reason) { showEditError(reason); refreshEditActions(); return }
  const ask = askUnundoable(ungroupUndoProblem(node))
  if (!ask.go) return
  // The question paused the page: messages that arrived meanwhile are still
  // queued. Let them land, then check again and plan from the values as they
  // are NOW (the code check's finding 2; Delete's outside review S1).
  if (!ask.record) await new Promise((r) => setTimeout(r, AFTER_DIALOG_MS))
  if (!modes.edit || selected !== node || !groupingAllowed() || ungroupHint(node)) return
  if (client.som?.getNodeByName(node.name) !== node) return
  const plan = ungroupPlan(node)
  if (!plan.ok) { showEditError(`“${plan.node.name}”: ${MOVE_REASONS[plan.rule]}`); return }
  if (undo.ungroup(node, plan, { record: ask.record })) clearEditError()
  refreshEditActions()
})

// ── Move to: the list is built when the select opens (and when its key
// changes), never on every som:set (review S8); option values are indices
// into `moveOptions`, which keeps the node objects; a choice is checked again.

function moveListKey() {
  return selected ? `${selected.name}\u0000${structureStamp}` : ''
}

function buildMoveOptions() {
  if (!epMoveTo) return
  const node = selected
  epMoveTo.textContent = ''
  moveOptions = []
  const head = document.createElement('option')
  head.value = ''
  head.textContent = 'Move to…'
  epMoveTo.appendChild(head)
  epMoveNote.style.display = 'none'
  if (!node || !client.som || movableProblem(node)) { moveOptionsKey = moveListKey(); return }
  const list = moveTargets(node, client.som, groupRules())
  for (const t of list.targets) {
    const o = document.createElement('option')
    o.value = String(moveOptions.length)
    o.textContent = t.label
    epMoveTo.appendChild(o)
    moveOptions.push({ node: t.node })
  }
  if (list.topLevel) {
    const o = document.createElement('option')
    o.value = String(moveOptions.length)
    o.textContent = 'Top level'
    epMoveTo.appendChild(o)
    moveOptions.push({ node: null })
  }
  if (list.skipped > 0) {
    epMoveNote.textContent = `${list.skipped} group${list.skipped === 1 ? '' : 's'} can’t take it without distorting it.`
    epMoveNote.style.display = ''
  }
  moveOptionsKey = moveListKey()
}

function syncMoveOptions() {
  if (moveOptionsKey !== moveListKey()) buildMoveOptions()
}

epMoveTo?.addEventListener('focus', () => syncMoveOptions())
epMoveTo?.addEventListener('mousedown', () => syncMoveOptions())
epMoveTo?.addEventListener('change', async () => {
  if (epMoveTo.value === '') return   // the header (the outside review's N-5: Number('') is 0)
  const choice = moveOptions[Number(epMoveTo.value)]
  epMoveTo.value = ''
  if (!choice || !modes.edit || !selected || !groupingAllowed()) return
  const node = selected
  const target = choice.node
  // the choice is resolved to its node object and checked again (S8)
  const block = structuralBlock() ?? movableProblem(node)
  if (block) { showEditError(block); refreshEditActions(); return }
  if (target && client.som?.getNodeByName(target.name) !== target) { showEditError('That group is gone'); buildMoveOptions(); return }
  const problem = moveProblem(node, target, client.som, groupRules())
  if (problem) { showEditError(`Couldn’t move: ${problem.reason}`); buildMoveOptions(); return }
  let value = moveValue(node, target)
  if (!value.ok) { showEditError(`Couldn’t move: ${MOVE_REASONS[value.rule]}`); return }
  const ask = askUnundoable(moveUndoProblem(node, target))
  if (!ask.go) return
  if (!ask.record) {
    // The question paused the page: let the queued messages land, check
    // again, and compute the move from the values as they are NOW (the code
    // check's finding 2).
    await new Promise((r) => setTimeout(r, AFTER_DIALOG_MS))
    if (!modes.edit || selected !== node || !groupingAllowed()) return
    if (client.som?.getNodeByName(node.name) !== node) return
    if (target && client.som?.getNodeByName(target.name) !== target) { showEditError('That group is gone'); return }
    const block = structuralBlock() ?? movableProblem(node)
    if (block) { showEditError(block); refreshEditActions(); return }
    const again = moveProblem(node, target, client.som, groupRules())
    if (again) { showEditError(`Couldn’t move: ${again.reason}`); return }
    value = moveValue(node, target)
    if (!value.ok) { showEditError(`Couldn’t move: ${MOVE_REASONS[value.rule]}`); return }
  }
  if (undo.moveTo(node, target, value.value, { record: ask.record })) clearEditError()
  refreshEditActions()
})

// ── Empty groups: the bare nodes the viewport can't reach. Its key is the
// list of their names (a cheap scan, no matrices); the DOM is rebuilt only
// when the key changes (second review N4).

function refreshEmptyGroups() {
  if (!epEmptyRow) return
  const on = modes.edit && groupingAllowed() && !!client.som
  // this tab's own request makes a group bare for one round trip: wait for it
  if (on && undo.inFlight()) return
  const list = on ? bareNodes(client.som, groupRules()) : []
  const key = bareNodesKey(list)
  epEmptyRow.style.display = list.length > 0 ? '' : 'none'
  if (key === emptyKey) return
  emptyKey = key
  emptyList = list.map((e) => e.node)
  epEmptyGroups.textContent = ''
  const head = document.createElement('option')
  head.value = ''
  head.textContent = `Empty groups (${list.length})`
  epEmptyGroups.appendChild(head)
  list.forEach((e, i) => {
    const o = document.createElement('option')
    o.value = String(i)
    o.textContent = e.label
    epEmptyGroups.appendChild(o)
  })
}

epEmptyGroups?.addEventListener('change', () => {
  if (epEmptyGroups.value === '') return   // the header (N-5)
  const node = emptyList[Number(epEmptyGroups.value)]
  epEmptyGroups.value = ''           // it picks; it holds no state
  if (!node || !modes.edit || !client.som) return
  if (client.som.getNodeByName(node.name) !== node || !isBareNode(node)) { emptyKey = null; refreshEmptyGroups(); return }
  selectForEdit(node)
})

/** GR8 — the row's enabled state and tooltips. A hint only: every click checks again. */
function refreshGroupActions() {
  if (!epGroupActions) return
  const allowed = groupingAllowed() && modes.edit
  setIfChanged(epGroupActions, 'style.display', allowed ? '' : 'none')
  setIfChanged(epMoveRow, 'style.display', allowed ? '' : 'none')
  // the Empty groups list is rescanned only when its key was cleared (a
  // structural event, a bareness set) — never on every som:set (the outside
  // review's S-2); a hidden row is scanned again when it shows
  if (!allowed) { setIfChanged(epMoveNote, 'style.display', 'none'); refreshEmptyGroups(); emptyKey = null; return }
  const g = groupHint(selected)
  setIfChanged(epGroup, 'disabled', !!g)
  setIfChanged(epGroup, 'title', g ?? 'Put the selected object in a new group')
  const u = ungroupHint(selected)
  setIfChanged(epUngroup, 'disabled', !!u)
  setIfChanged(epUngroup, 'title', u ?? 'Take the selected group apart, keeping every part where it is')
  const m = structuralBlock() ?? movableProblem(selected)
  setIfChanged(epMoveTo, 'disabled', !!m)
  setIfChanged(epMoveTo, 'title', m ?? 'Move the selected object into a group')
  if (m) setIfChanged(epMoveNote, 'style.display', 'none')
  // A select that keeps the focus after a choice gets no new focus or
  // mousedown before the keyboard's next choice: rebuild it here when its key
  // has changed (harness c1, a stale list after a move).
  else if (typeof document !== 'undefined' && document.activeElement === epMoveTo) syncMoveOptions()
  if (emptyKey === null) refreshEmptyGroups()
}

// GR8 — a parent change (this tab's own or another's). The local values of the
// moved node changed frame: a handle drag or gesture on it is CANCELLED, not
// ended (second review S1, r7: ending makes a final send of an old-frame
// value), before the transform som:sets that follow mark it as another
// session's. Then the panel, both breadcrumbs, the handles and the lists.
client.on('som:reparent', ({ nodeName }) => {
  structureStamp += 1
  structure.reparentSeen()
  const node = client.som?.getNodeByName(nodeName) ?? null
  if (node && activeGesture && activeGesture.node === node) {
    // harness c3: the drag's sends may all be answered already, so no later
    // som:set finds an open record; mark them as another session's now, with
    // the new frame's values, so the cancel records nothing and writes nothing.
    for (const f of ['translation', 'rotation', 'scale']) editTracker.remoteSet(node, f, node[f] == null ? node[f] : [...node[f]])
    activeGesture.cancel()
    activeGesture = null
    hold.clear()
  }
  if (node && node === selected && gizmo?.dragging) endHandleDrag()
  if (selected) {
    attachSelected()
    refreshEditPanel()
  }
  if (inspected) renderInspectPanel()
  emptyKey = unseenItem = null
  refreshEditActions()
})
// harness c5: another tab's add, remove or rename refreshes the Empty groups at
// once (its own refreshEditActions only follows this tab's answers)
// (the halos once for a whole added tree: Duet's N-2)
for (const ev of ['som:add', 'som:remove', 'som:rename']) client.on(ev, (e) => { structureStamp += 1; emptyKey = unseenItem = null; refreshEmptyGroups(); if (!e?.root || e.root === e.nodeName) refreshHalos() })
// a set that can change bareness (a mesh, a model, a node's extras) refreshes the list
client.on('som:set', ({ path }) => {
  if (typeof path === 'string' && (path === 'extras' || path.startsWith('extras.atrium.model') || path === 'mesh')) { emptyKey = unseenItem = null; refreshEmptyGroups() }
})

const STRUCTURE_VERB = { add: 'add', duplicate: 'duplicate', delete: 'delete' }

/**
 * Z2 (edit-polish-3) — the generic error for an add whose form no longer owns the
 * answer, or null. An accepted answer reports nothing (and selects nothing); a
 * rejection or an unknown answer is this line. `libraryAnswerError` is the same
 * rule for the Library grid's own branch.
 */
function orphanAddError(status, message) {
  if (status === 'accepted') return null
  return `Couldn’t add: ${message ?? 'the world did not answer'}`
}

function onStructureAnswer(seq, status, message) {
  const result = structure.settle(seq, status)
  if (!result) return
  const { request, removedMessage } = result
  // Y4 — the undo engine sees every structural answer, and handles its own
  // before anything else. In particular the palette retry must never run for
  // an undo's or a redo's request.
  undo.onStructureAnswer(result, message)
  if (request.undo) {
    if (removedMessage === 'show') {
      showEditError(REMOVED_MESSAGE)             // another tab's delete won
    } else if (removedMessage === 'replaced') {
      // S1: ours was already gone; the server removed a newer object of that name.
      showEditError(`This object was removed elsewhere, and a newer “${request.name}” was deleted instead.`)
    }
    refreshEditActions()
    return
  }
  if (request.paste) {
    // copy-objects K6 — the paste's own branch. "Already in use" (another tab
    // took the name) retries once with the next copyName; a refusal is
    // "Couldn’t paste: <the server's text>"; an unknown answer is "Couldn’t
    // paste: the world did not answer"; an accepted one is selected, as
    // Duplicate's copy is. It returns either way, so the palette's retry and
    // the generic text never run for a paste.
    if (status === 'rejected' && !request.retried && modes.edit && /already in use/.test(message ?? '')) {
      // subtree-add T6 (the fresh-agent code check's nit 2): a group refused for
      // a PART's name keeps its root's name when that is still free
      const name = isNameFree(request.name) ? request.name : copyName(request.baseName, isNameFree)
      if (name && retryPaste(request, name)) { refreshEditActions(); return }
    }
    const error = pasteAnswerError(status, message)
    if (error) showEditError(error)
    else if (modes.edit) {
      selectAdded(request.name)
      if (epPasteNotes.textContent) haloMessage?.show(epPasteNotes.textContent, { note: true, keep: true })   // §33: the panel's line is out of sight
    }
    refreshEditActions()
    return
  }
  if (request.library) {
    // Z2 — the Library grid's own add. `onAnswer` returns whether the grid still
    // owned this wait: a CLOSED grid's rejection is the generic error, and a
    // closed grid's acceptance selects NOTHING. Either way this branch returns,
    // so the generic `selectAdded` and the palette's `retryAdd` never run for a
    // library add; the undo registration above is untouched, so a closed grid's
    // add stays undoable.
    const owned = libraryGrid?.onAnswer(seq, status, message) ?? false
    const error = libraryAnswerError(owned, status, message)
    if (error) showEditError(error)
    refreshEditActions()
    return
  }
  if (request.card) {
    // object-sections §22 — the card has had this answer already (`onAnswer`) and
    // said a refusal; `addedFromCard` is set only if it was still open for it
    if (status === 'accepted' && addedFromCard === seq && modes.edit) selectAddedWithRing(request.name)
    addedFromCard = null
    refreshEditActions()
    return
  }
  if (request.teleporter) {
    // Z3 (edit-polish-3) — the destination form's own add. Its `onAnswer` owns
    // every answer it was waiting on and handles it completely: accepted closes
    // the form and selects the new pad, rejected shows in the form, unknown shows
    // "The world did not answer; try again". There is no `retryAdd` for a pad: it
    // has no `primitive`, so a name taken meanwhile shows in the form and the next
    // Save picks a fresh one.
    const owned = teleporterForm?.onAnswer(seq, status, message) ?? false
    // Z2 — an answer for a pad the form NO LONGER owns (Edit off closed it, or a
    // newer opening): an accepted one selects NOTHING, and a rejected or unknown
    // one is the generic edit error. Either way this branch returns, so the
    // generic `selectAdded` below is reached by palette and Duplicate adds only.
    const error = owned ? null : orphanAddError(status, message)
    if (error) showEditError(error)
    refreshEditActions()
    return
  }
  if (request.model) {
    // Z7 (models-by-url) — the Model form's own add. A rejection it is still
    // waiting on shows in it; an acceptance selects through it. There is no
    // `retryAdd` for a model either: a name taken meanwhile shows in the form and
    // the next Save picks a fresh one.
    //
    // V5 (round 2) — an answer this form OWNS adds no generic edit error, whatever
    // its status. The form's own message (its "The world did not answer; try
    // again" for an unknown answer) is the only one, so an owned answer is
    // handled completely by its form, as Z2 asks.
    if (modelForm?.onAnswer(seq, status, message)) {
      refreshEditActions()
      return
    }
    // Z2 (edit-polish-3) — an answer the Model form no longer owns: an accepted
    // one selects NOTHING (it used to fall through to `selectAdded` and steal the
    // selection), a rejected or unknown one is the generic edit error. This branch
    // returns either way, so the generic `selectAdded` below belongs to palette and
    // Duplicate adds only.
    const error = orphanAddError(status, message)
    if (error) showEditError(error)
    refreshEditActions()
    return
  }
  if (removedMessage === 'show') {
    showEditError(REMOVED_MESSAGE)             // another tab's delete won
  } else if (removedMessage === 'replaced') {
    // S1: ours was already gone; the server removed a newer object of that name.
    showEditError(`This object was removed elsewhere, and a newer “${request.name}” was deleted instead.`)
  } else if (request.kind === 'add' && status === 'rejected' && !request.retried && modes.edit &&
             /already in use/.test(message ?? '')) {
    // Another tab took the name first: try once more with the next free one.
    const name = request.primitive ? paletteName(request.primitive, isNameFree) : request.emptyGroup ? groupName(isNameFree) : null
    if (name && retryAdd(request, name)) { refreshEditActions(); return }
    showEditError(`Couldn’t add: ${message}`)
  } else if (removedMessage === null && status === 'rejected' && modes.edit) {
    showEditError(`Couldn’t ${STRUCTURE_VERB[request.kind]}: ${message}`)
  } else if (status === 'accepted' && request.kind !== 'delete' && modes.edit) {
    if (request.ring) selectAddedWithRing(request.name)   // object-sections §22
    else selectAdded(request.name)             // J6
  }
  refreshEditActions()
}

// One retry of a palette add whose name another tab took first (outside
// review nit). Same shape and place, the next free name; never retried twice.
// Y1 — the final name is what gets recorded.
function retryAdd(request, name) {
  const descriptor = { ...request.descriptor, name }
  let seq
  try {
    seq = client.addNode(descriptor)
  } catch {
    return false
  }
  const begun = structure.begin('add', seq, { name, primitive: request.primitive, emptyGroup: request.emptyGroup, ring: request.ring, descriptor, retried: true })
  if (begun) undo.registerAdd(seq, { name, duplicate: false })
  return begun
}

// J6 — select the new node once the server has it. The node is in the SOM
// before edit:accepted (I1); its DocumentView object should be too.
function selectAdded(name) {
  const node = client.som?.getNodeByName(name)
  if (!node) return
  selectAddedNode(node)
}

// Select a node, retrying once on the next frame when DocumentView has not
// built its object yet (J6). An undo's or a redo's re-add uses this too (R5).
let selectRetry = false   // EM1 — holds Edit on until the next frame's try
function selectAddedNode(node) {
  selectForEdit(node)
  if (selected === node) return
  selectRetry = true
  requestAnimationFrame(() => {
    selectRetry = false
    if (modes.edit && !selected && client.som?.getNodeByName(node.name) === node) selectForEdit(node)
  })
}

// S1 — a new node named like our held delete: our delete-by-name may hit it.
client.on('som:add', ({ nodeName }) => structure.addSeen(nodeName))

// copy-objects K4 — the inspected object went away: the panel says so.
// selection-parts T13 — by identity: a part whose group was removed goes too.
client.on('som:remove', () => {
  if (inspected && client.som?.getNodeByName(inspected.name) !== inspected) inspectSelect(null)
})
// selection-parts T14 — a rename of the inspected node or one of its ancestors
// re-renders the name and the path.
client.on('som:rename', () => {
  if (inspected) renderInspectPanel()
})

// Z4 — the document's own sky write. The picker owns the select's wait and the
// rejection's rollback; a seq the picker does not own is ignored here.
client.on('edit:accepted', ({ seq }) => {
  skyPicker?.onAccepted(seq)
  // Z7 — the clip controls own their own wait; a seq they do not own is ignored.
  animationControls?.onAccepted(seq)
  // F9 — the Behaviour form's own wait.
  behaviorForm?.onAnswer('edit:accepted', { seq })
  destinationCard?.onAnswer(seq, 'accepted')   // object-sections OS-L5
  noteCard?.onAnswer(seq, 'accepted')
  // G6 — and the importer's panel's own wait.
  if (importPanel?.onAnswer('edit:accepted', { seq })) behaviorForm?.render()
  onStructureAnswer(seq, 'accepted')
})
client.on('edit:rejected', ({ seq, code, message }) => {
  skyPicker?.onRejected(seq, message || code)
  animationControls?.onRejected(seq, message || code)
  behaviorForm?.onAnswer('edit:rejected', { seq, code, message: message || code })
  destinationCard?.onAnswer(seq, 'rejected', message || code)
  noteCard?.onAnswer(seq, 'rejected', message || code)
  if (importPanel?.onAnswer('edit:rejected', { seq, code, message: message || code })) behaviorForm?.render()
  onStructureAnswer(seq, 'rejected', message || code)
})
client.on('edit:unknown',  ({ seq }) => {
  skyPicker?.onUnknown(seq)
  animationControls?.onUnknown(seq)
  behaviorForm?.onAnswer('edit:unknown', { seq })
  destinationCard?.onAnswer(seq, 'unknown')
  noteCard?.onAnswer(seq, 'unknown')
  if (importPanel?.onAnswer('edit:unknown', { seq })) behaviorForm?.render()
  onStructureAnswer(seq, 'unknown')
})

// A remote change to the selection, or to a material it shares, can change
// whether it may be duplicated.
client.on('som:set', () => { if (modes.edit || undoShown()) refreshEditActions(); refreshModelRow() })

// F9 (scripting-4b-2) — the row re-renders on `som:set` of the leaf (its own
// echo and a remote write alike). W3 (round 6): under the SAME selection it
// re-reads the stored value; `refreshBehaviorRow` re-opens only when the
// SELECTION changed, so a Save's echo never cancels the sequence it belongs to.
client.on('som:set', ({ path } = {}) => {
  if (path === 'extras.atrium.behavior' || path === 'extras' || path === 'name') {
    refreshBehaviorRow({ reread: true })
  }
})

// F6 (scripting-4b-2) — the renderer honours `visible` on the node's view
// object. This fires for a local write's echo and for a visitor's broadcast
// alike, so the host and every visitor agree. In Edit mode the checkbox reads
// the SOM again.
client.on('som:set', ({ nodeName, path } = {}) => {
  if (path !== 'visible') return
  const node = client.som?.getNodeByName(nodeName)
  if (node && docView) setNodeVisible(docView, node, node.visible !== false)
  if (modes.edit && node === selected) refreshEditVectors()
})
client.on('som:rename', ({ from, to } = {}) => {
  if (modes.edit || undoShown()) refreshEditActions()
  // A rename changes the name an instance is keyed on, so the scene catches up.
  modelBridge.reconcile()
  // Z6 — and the animation layer's entry moves with it.
  if (from && to) modelAnimations?.rename(from, to)
  refreshModelRow()
})

// J8 — the world camera being rendered from is stale once its host is gone,
// or once its three.js camera no longer hangs under the scene (a shared
// camera whose wrapper moved to a surviving host).
function resetStaleWorldCamera() {
  const cam = nav.activeCamera
  if (!cam) return
  const host = cam.node
  const hostAlive = !!host && client.som?.getNodeByName(host.name) === host
  if (isActiveCameraStale({ active: true, hostAlive, rendered: stage.camera, sceneRoot: sceneGroup })) {
    stage.setActiveCamera(null)
    updateHintText()
  }
}

// ---------------------------------------------------------------------------
// Auth UI actions
// ---------------------------------------------------------------------------

authSubmitBtn.addEventListener('click', handleAuthSubmit)

authPassword.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') handleAuthSubmit()
})

authToggleBtn.addEventListener('click', toggleAuthMode)

authLogoutBtn.addEventListener('click', async () => {
  authLogoutBtn.disabled = true
  // signin-sync Rev 1 — this tab's own logout. Marked in flight BEFORE the
  // POST, so a SIGNED_OUT arriving on this tab's own sockets while it is in
  // flight is expected: no syncAuth() and no notice.
  authSync.beginOwnLogout()
  reconnector?.forget()   // reconnect (the fresh check's S-4): signing out forgets the world
  try {
    await logout()
    // On success: disconnect, sign the page out, tell the other tabs. No notice.
    client.disconnect()
    clearAuthNotice()
    authSync.setAuthState(null)
    authSync.postAuthChanged()
  } catch {
    // signin-sync I5's failure contract: the tab STAYS signed in and
    // connected, and nothing is posted.
    authSync.showNotice(NOTICE.LOGOUT_FAILED)
  } finally {
    authSync.endOwnLogout()
    authLogoutBtn.disabled = false
  }
})

// ---------------------------------------------------------------------------
// World browser actions
// ---------------------------------------------------------------------------

// halos-1 (the operator at DEV) — Create needs only a name: the address box
// fills from it as you type (`slugFromName`), until you type in the box
// yourself; emptying the box hands it back to the name.
let wbSlugTyped = false
wbName.addEventListener('input', () => { if (!wbSlugTyped) wbSlug.value = slugFromName(wbName.value) })
wbSlug.addEventListener('input', () => { wbSlugTyped = wbSlug.value.trim() !== '' })

wbCreateBtn.addEventListener('click', async () => {
  const name = wbName.value.trim()
  const slug = wbSlug.value.trim() || slugFromName(name)
  if (!slug) {
    wbError.textContent = name ? 'Give the world a name with a letter or a digit in it' : 'Give the world a name'
    return
  }
  wbCreateBtn.disabled = true
  wbError.textContent = ''
  try {
    const res = await fetch('/api/worlds', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug, name }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      wbError.textContent = data.error || `Create failed (${res.status})`
      return
    }
    wbSlug.value = ''
    wbName.value = ''
    wbSlugTyped = false
    refreshWorldList()
  } catch (err) {
    wbError.textContent = 'Create failed: ' + err.message
  } finally {
    wbCreateBtn.disabled = false
  }
})

wbSlug.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') wbCreateBtn.click()
})
wbName.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') wbCreateBtn.click()
})

// ---------------------------------------------------------------------------
// Navigation — delegate input to NavigationController
// Both paths are wired at startup; the active path is gated by usePointerLock.
// ---------------------------------------------------------------------------

let pointerLocked = false
let dragging      = false

document.addEventListener('pointerlockchange', () => {
  pointerLocked = !!document.pointerLockElement
})

viewportEl.addEventListener('click', () => {
  if (modes.usePointerLock) viewportEl.requestPointerLock()
})

viewportEl.addEventListener('mousedown', (e) => {
  // Presses on panels and forms over the viewport (the Edit panel's fields,
  // the teleporter form) aren't look-drags.
  if (e.target !== canvas) return
  // B3 — a press that grabbed a handle drags the handle, not the camera.
  // TransformControls sets `dragging` on pointerdown, before mousedown fires.
  if (gizmo?.dragging) return
  if (!modes.usePointerLock) dragging = true
})

document.addEventListener('mouseup', () => { dragging = false })

document.addEventListener('mousemove', (e) => {
  if (gizmo?.dragging) return
  if (modes.usePointerLock && pointerLocked) {
    nav.onMouseMove(e.movementX, e.movementY)
  } else if (!modes.usePointerLock && dragging) {
    nav.onMouseMove(e.movementX, e.movementY)
  }
})

document.addEventListener('keydown', (e) => {
  if (e.target !== canvas) return

  // M / V — mode-specific hot keys, ignored in ORBIT
  if (e.code === 'KeyM' && nav.mode !== 'ORBIT') {
    // E6 — ignored while editing (the lock would put every click at the centre)
    if (!modes.togglePointerLock()) return
    if (!modes.usePointerLock && document.pointerLockElement) {
      document.exitPointerLock()
    }
    updateHintText()
    return
  }

  // V — toggle camera perspective (third-person ↔ first-person); ignored in ORBIT
  if (e.code === 'KeyV' && avatar.localNode && nav.mode !== 'ORBIT') {
    toggleFirstPerson()
    return
  }

  // Space — cycle through world cameras (null = default nav camera)
  if (e.code === 'Space') {
    const cameras = client.som?.cameras ?? []
    if (cameras.length === 0) return
    const current = nav.activeCamera
    const idx = cameras.indexOf(current)
    const next = cameras[(idx + 1) % (cameras.length + 1)]
    stage.setActiveCamera(next ?? null)
    updateHintText()
    return
  }

  nav.onKeyDown(e.code)
})

// The outside review's S4, and pictures-notes S-4 — the navigation keys are heard only on the
// canvas, and a halo or the large view takes the focus: a key held when it opened (W, say)
// must still be let go. A release of a key that isn't held changes nothing.
document.addEventListener('keyup', (e) => nav.onKeyUp(e.code))

modeSwitcher.addEventListener('change', (e) => {
  nav.setMode(e.target.value)
  resetTouch()        // touch-nav T4 — a mode change drops every touch gesture
  updateHintText()
})

viewportEl.addEventListener('wheel', (e) => {
  if (e.target !== canvas) return     // scrolling over a panel doesn't zoom
  e.preventDefault()
  nav.onWheel(e.deltaY)
}, { passive: false })

/**
 * V — third person ↔ first person (the V key and, touch-nav T4, the
 * first-person button). Ignored in ORBIT and without an avatar.
 */
function toggleFirstPerson() {
  if (!avatar.localNode || nav.mode === 'ORBIT') return
  firstPerson = !firstPerson
  if (firstPerson) {
    avatar.cameraNode.translation = [0, 1.6, 0]
    avatar.localNode.visible = false
  } else {
    avatar.cameraNode.translation = [0, CAMERA_OFFSET_Y, CAMERA_OFFSET_Z]
    avatar.localNode.visible = true
  }
  // V6 (round 5) — F6's ONE visibility path is the node's view object, and
  // `setNodeVisible` only runs on a `som:set`. The avatar's visibility is
  // local (nothing is sent), so nothing would redraw it: the own capsule is
  // written here the same way. §5.1 check 9 watches this.
  if (docView) setNodeVisible(docView, avatar.localNode, !firstPerson)
  updateHintText()
}

// ---------------------------------------------------------------------------
// touch-nav T4 — walking and looking on a touch screen.
// The gestures are touch-nav.js's (pure); this is the DOM half. Touch pointers
// only: the mouse, key and wheel paths above are unchanged.
// ---------------------------------------------------------------------------

// (touch-nav T4's elements and state are declared at the top of the file,
// beside hudHintEl: updateHintText reads them.)

/** T4's hint once a touch has been seen (the fresh check's F3: as the contract words it). */
function touchHint() {
  if (nav.mode === 'ORBIT') return 'Drag to orbit · Pinch to zoom'
  const walk = avatar.localNode ? 'Drag to look · Stick to walk' : 'Drag to look'
  if (modes.edit && editAuto) return `Editing one object · Tap away to stop · Hold another to change it · ${walk}`
  if (modes.edit)    return `Edit mode · ${HALOS_ON ? 'Hold an object to change it · ' : ''}Tap to select · Double-tap goes into a group · ${walk}`
  if (modes.inspect) return `Inspect mode · Tap to select · Double-tap goes into a group · ${walk}`
  return avatar.localNode && client.connected ? `${walk} · 👤 first person` : walk   // N-1: the button is a connected avatar's
}

/** TN-L3 (a), TN-L7 (a), TN-L8 (a) — the stick shows after a touch, with an avatar, outside ORBIT. */
function updateTouchUI() {
  const show = touchSeen && !!avatar.localNode && nav.mode !== 'ORBIT'
  // A hidden stick lets go; a look or a pinch in progress (ORBIT's) goes on.
  if (!show) applyTouch(touchNav.releaseStick())
  touchStickEl.hidden = !show
  // N-1 — a static world walks by the stick too, but V's first person is a
  // connected avatar's: the button shows only while connected.
  touchFpBtn.hidden   = !show || !client.connected
  layoutTouchControls()
  touchFpBtn.textContent = firstPerson ? '👤 Third person' : '👤 First person'
}

/**
 * The stick and the button, in screen px whatever the page zoom: the stick
 * 32 px from the screen's left edge (clear of Android's edge swipe), 60 px up,
 * 96 px across; the button beside it. At zoom 1 these are the CSS values.
 */
const STICK_LEFT_PX = 32, TOUCH_BOTTOM_PX = 60, FP_LEFT_PX = 142
function layoutTouchControls() {
  const s = pageScale()
  for (const [el, left] of [[touchStickEl, STICK_LEFT_PX], [touchFpBtn, FP_LEFT_PX]]) {
    el.style.left = `${left / s}px`
    el.style.bottom = `${TOUCH_BOTTOM_PX / s}px`
    el.style.transformOrigin = 'left bottom'
    el.style.transform = s === 1 ? '' : `scale(${1 / s})`
  }
}
window.visualViewport?.addEventListener('resize', () => { if (touchSeen) layoutTouchControls() })

function applyTouch(effects) {
  for (const fx of effects) {
    if (fx.type === 'move') nav.setMoveInput(fx.x, fx.z)
    // the knob moves inside the stick, which is scaled by 1 / pageScale(): its px are the stick's
    else if (fx.type === 'knob') touchKnobEl.style.transform = `translate(${fx.dx * pageScale()}px, ${fx.dy * pageScale()}px)`
    else if (fx.type === 'look') {
      // by screen px (pageScale): in desktop-site portrait a drag was 2.5 × too fast
      const s = pageScale()
      if (!gizmo?.dragging) nav.onTouchLook(fx.dx * s, fx.dy * s)
    }
    else if (fx.type === 'pinch') nav.onPinch(fx.ratio)
    else if (fx.type === 'swallow-click') swallowNextClick = true
    else if (fx.type === 'tap') touchTap(fx.x, fx.y)
  }
}

/**
 * The outside review's S-2 — a tap on the view while another finger holds the
 * stick: Chrome sends no click (probe 7), so the page makes the click it
 * would have made (the compatibility mousedown, mouseup, then click) for the
 * select, Inspect and activate paths, and drops a real one if it follows.
 */
function touchTap(x, y) {
  const init = { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, detail: 1, view: window }
  canvas.dispatchEvent(new MouseEvent('mousedown', init))
  canvas.dispatchEvent(new MouseEvent('mouseup', init))
  swallowNextClick = false
  canvas.dispatchEvent(new MouseEvent('click', init))
  swallowNextClick = true      // a real click, if Chrome sends one after all
}

/**
 * A view finger that looked or pinched: the click Chrome may still send for a
 * drag inside its own tap slop must not select or activate. Capture phase on
 * the viewport runs before every click listener there. Only a click on the
 * canvas is dropped (the drag's own click lands there; a button or a panel is
 * never eaten), and the next press of any kind disarms it: Chrome sends a
 * drag's click right after its `pointerup`, before any new press (the
 * fresh-agent check's F1). A flag, not a clock (the second review's S-7: one
 * slow frame between the release and its click defeated a 500 ms window).
 */
let swallowNextClick = false
viewportEl.addEventListener('click', (e) => {
  if (!swallowNextClick || e.target !== canvas) return
  swallowNextClick = false
  e.stopImmediatePropagation()
  e.preventDefault()
}, true)

/** Mode change, disconnect, blur, hidden page: the stick lets go. */
function resetTouch() { applyTouch(touchNav.reset()) }

// Seen anywhere on the page (capture), so a first tap on a panel counts too.
document.addEventListener('pointerdown', (e) => {
  swallowNextClick = false   // F1, N-5 — a new press (any kind): the last drag's click has come or never will
  fpTouched = false          // S-7 — likewise the First person button's
  if (e.pointerType !== 'touch') return
  // S-6 (the second review) — a primary touch means no other finger is down,
  // so a handle drag still under way lost its release: end it (its final send).
  if (e.isPrimary && gizmo?.dragging) endHandleDrag()
  if (touchSeen) return
  touchSeen = true
  updateHintText()
}, true)

// Bubble phase on the viewport: TransformControls' own pointerdown on the
// canvas has already run, so `gizmo.dragging` says whether it took the press (B3).
viewportEl.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch') return
  let on = 'other'
  let stickCentre
  if (!touchStickEl.hidden && touchStickEl.contains(e.target)) {
    on = 'stick'
    const r = touchStickEl.getBoundingClientRect()
    stickCentre = { x: r.left + r.width / 2, y: r.top + r.height / 2 }
    touchStickEl.setPointerCapture?.(e.pointerId)
  } else if (e.target === canvas) {
    on = gizmo?.dragging ? 'handle' : 'view'
  }
  applyTouch(touchNav.down({ id: e.pointerId, x: e.clientX, y: e.clientY, on, stickCentre, primary: e.isPrimary, t: e.timeStamp }))
})
// Capture phase on the document: before the viewport's handle-drag filter
// (below), so a tracked finger's move and release always arrive.
document.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'touch') return
  applyTouch(touchNav.move({ id: e.pointerId, x: e.clientX, y: e.clientY }))
}, true)
for (const type of ['pointerup', 'pointercancel']) {
  document.addEventListener(type, (e) => {
    if (e.pointerType !== 'touch') return
    // S-6 — TransformControls hears no pointercancel: a cancelled handle finger
    // would leave `dragging` set, and the filter below would then keep every
    // other touch from the canvas. End the drag here.
    if (e.pointerId === handlePointerId) {
      handlePointerId = null
      if (type === 'pointercancel' && gizmo?.dragging) endHandleDrag()
    }
    applyTouch(touchNav.up({ id: e.pointerId, cancelled: type === 'pointercancel', t: e.timeStamp }))
  }, true)
}
/** Blur or a hidden page: the stick lets go, and a touch handle drag ends (S-6). */
function letGoOfTouch() {
  resetTouch()
  if (handlePointerId !== null && gizmo?.dragging) { handlePointerId = null; endHandleDrag() }
}
window.addEventListener('blur', letGoOfTouch)
/**
 * The page never scrolls (body is `overflow: hidden`, so a user can't scroll
 * it back), but the browser still scrolls it to show a focused element in
 * full: a tap on the canvas (tabindex 0, for the keys) scrolled the bars off
 * the top on a phone, with no way back (the operator's screenshots,
 * 2026-11-11; probe10). Put it back at once.
 */
window.addEventListener('scroll', () => { if (window.scrollX || window.scrollY) window.scrollTo(0, 0) })
document.addEventListener('visibilitychange', () => { if (document.hidden) letGoOfTouch() })

/**
 * The outside review's S-3 — TransformControls reads every pointer on the
 * canvas and checks no `pointerId`, so a second finger during a handle drag
 * steered the object (dbg11: it jumped 1.90 at cba7f8b). While a handle drags, the
 * canvas hears only the finger that last pressed it before the drag began:
 * a handle press only becomes a drag after 4 px (T17), so the grabbing finger
 * is known by its press, not by `dragging` at that moment.
 */
let handlePointerId = null
for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
  viewportEl.addEventListener(type, (e) => {
    if (e.pointerType !== 'touch' || e.target !== canvas) return
    if (!gizmo?.dragging) { if (type === 'pointerdown') handlePointerId = e.pointerId; return }
    if (handlePointerId === null || e.pointerId === handlePointerId) return
    e.stopPropagation()
  }, true)
}

/**
 * The First person button. The outside review's S-2: with a thumb on the
 * stick Chrome sends no `click` for a tap (probe 7), so a touch acts on its
 * `pointerup`, and the click that may follow is ignored: a flag the next
 * press clears, not a clock (S-7).
 */
let fpTouched = false
function firstPersonFromButton() {
  toggleFirstPerson()
  canvas.focus?.({ preventScroll: true })   // a touch laptop's keys go back to the view (N-7)
}
touchFpBtn.addEventListener('pointerup', (e) => {
  if (e.pointerType !== 'touch') return
  // N-13 (the third review) — a touch stays captured by the button it pressed:
  // only a release still on the button counts, as a click would. A slide-off
  // makes no click either, so the flag is set only when it toggles (N-b).
  const r = touchFpBtn.getBoundingClientRect()
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return
  fpTouched = true
  firstPersonFromButton()
})
touchFpBtn.addEventListener('click', () => {
  if (fpTouched) { fpTouched = false; return }
  firstPersonFromButton()
})

// ---------------------------------------------------------------------------
// Tick loop
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Behaviours (scripting-4b-2, F5 and F9)
//
// The RUNNER (packages/behaviors) is one engine per behaviour node, on the host
// tab; the FORM (behavior-form.js) is the panel's Behaviour section. app.js is
// wiring only: it hands both the page's pieces and its own facts.
// ---------------------------------------------------------------------------

let runner = null
let behaviorForm = null
let lastBehaviorNode = null

/**
 * F9's status line, from the role, `canEdit` and the runner's own record.
 * scripting-4d-1 G4 — `lines` carries the runner's own status lines
 * ("Partially supported" with `graphReport`'s list, and "Throttled: …"), and
 * `notes` the G6 notes the owner sees; the form renders them (card 4).
 */
function runnerStatus() {
  if (!selected?.extras?.atrium?.behavior) return { state: 'none' }   // §30: nothing to be running
  if (client.scriptHost?.active !== true) {
    // A non-host OWNER tab gets F-L9's text; a tab that isn't an owner at all
    // (a visitor never sees the panel) gets the plainer one.
    return client.canEdit === true ? { state: 'other-tab' } : { state: 'idle' }
  }
  const name = selected?.name
  const record = name ? runner?.engines.get(name) : null
  if (record?.reason) return { state: 'disabled', reason: record.reason }
  return {
    state: 'running',
    lines: name ? (runner?.statusLines?.(name) ?? []) : [],
    notes: name ? (runner?.statusNotes?.(name) ?? []) : [],
  }
}

/**
 * V5 (round 5) — F4's `clipStatus`, from 4a's model animations, for the form's
 * picker AND for the adapter's own clip check. One source, so the picker and
 * the check can never disagree (round 4 answered `loaded` with no ids here,
 * which left the picker a text box and the clip check inert).
 */
function clipStatusFor(objectId) {
  return clipsFor(objectId, {
    resolveObjectId: (id) => client.som?.resolveObjectId?.(id),
    modelAnimations,
  })
}

/**
 * X6 (round 7) — F4's clip status by NODE, for the form's picker. `clipsFor`
 * resolves an id to its node and calls this, so the picker and the adapter's
 * S7 check still read one source; the id-only lookup simply found no clips for
 * a world's models saved before ids existed (§1.2 item 6).
 */
function clipStatusForNode(node) {
  return clipsForNode(node, { modelAnimations })
}

behaviorForm = createBehaviorForm({
  elements: {
    row: epBehaviorRow, select: epBehaviorTemplate, params: epBehaviorParams,
    // T1 — the form's hint element: the one it writes the chosen template's
    // help lines into. Without it the form's hint is computed and rendered
    // nowhere (round 3's finding).
    hint: epBehaviorHint,
    actions: epBehaviorActions, enabled: epBehaviorEnabled, save: epBehaviorSave,
    remove: epBehaviorRemove, status: epBehaviorStatus, note: epBehaviorNote,
    lines: epBehaviorLines, notes: epBehaviorNotes,
    log: epBehaviorLog, logLines: epBehaviorLogLines,
  },
  gate: modelGate,
  deps: {
    selected: () => selected,
    nodes: () => client.som?.allNodes ?? [],
    status: () => runnerStatus(),
    // G6 / Q3 — the Enable confirmation asks the page's own `confirm`, and the
    // grants are named through the SOM (R18, through objectNameOf).
    confirm: (prompt) => (typeof window === 'undefined' || typeof window.confirm !== 'function'
      ? false
      : window.confirm(prompt)),
    nodeName: (id) => objectNameOf(client.som, id),
    // copy-objects K7 — a grant not in this world is named so in the Enable
    // question, and a pasted behaviour's record is shown in the form.
    // An ambiguous or unaddressable id is still an object here: only
    // `not-found` is "not in this world".
    objectInWorld: (id) => {
      const found = client.som?.resolveObjectId?.(id)
      return !!found && found.problem !== 'not-found'
    },
    recordLines: (node) => {
      const text = refsRecordText(node?.extras?.atrium)
      return text ? [text] : []
    },
    write: {
      setObjectId: (name, id) => client.setObjectId(name, id),
      sendField: (name, field, value) => client.sendField(name, field, value),
    },
    newObjectId,
    writeOut: (node) => importPanel?.busy(node) === true,   // Duet's S-1: the importer writes the same leaf
    // V5/X6 — the form's clip picker reads the SAME source the adapter's clip
    // check does, by NODE: a loaded model shows its clips as a `<select>`, a
    // model with no animations says so (X2), and a model saved before ids
    // existed is found too.
    clipStatus: (node) => clipStatusForNode(node),
    noneText: HALOS_ON ? 'To take its behaviour away, use Remove… on its ring.' : null,
    showError: (text) => showBehaviorError(text, SETTINGS),
    onCut: (node) => sayBehaviorCut(node),
    clearError: () => clearEditError(),
    document,
    createElement: (tag) => document.createElement(tag),
    logLines: (name) => (runner?.log ?? [])
      .filter((line) => line.node === name)
      .slice(-8)
      .map((line) => `[${new Date(line.time).toLocaleTimeString()}] ${line.message}`),
  },
})
behaviorForm.wire()

// ---------------------------------------------------------------------------
// scripting-4d-1 (G6) — the importer's panel
//
// One graph onto the selected object, mapped by hand (G-L8). The panel reads
// the file's bytes, converts through the pure importer and sends the leaf
// through the SAME `write` seam the Behaviour form uses, so the node's
// `objectId` is given first exactly as F9 does.
// ---------------------------------------------------------------------------

let importPanel = null

importPanel = createGraphImportPanel({
  elements: {
    open: HALOS_ON ? null : epImportOpen,   // §30: with the halos the button is the card's
    panel: epImportPanel, file: epImportFile, fileName: epImportFileName,
    graphs: epImportGraph, source: epImportGraphRow, mapping: epImportMapping,
    report: epImportReport, grants: epImportGrants, notes: epImportNotes,
    status: epImportStatus, save: epImportSave, close: epImportClose,
  },
  deps: {
    selected: () => selected,
    nodes: () => client.som?.allNodes ?? [],
    // R16 — the grants line names the objects through the SAME `nameOf` the
    // Behaviour form hands the Q3 confirmation (R18, through objectNameOf).
    nodeName: (id) => objectNameOf(client.som, id),
    write: {
      setObjectId: (name, id) => client.setObjectId(name, id),
      sendField: (name, field, value) => client.sendField(name, field, value),
    },
    newObjectId,
    showError: (text) => showBehaviorError(text, IMPORT),
    onCut: (node) => sayBehaviorCut(node),
    clearError: () => clearEditError(),
    document,
    createElement: (tag) => document.createElement(tag),
    // The form re-reads the stored leaf and shows the custom-graph state (Enabled,
    // Remove, the report). With the halos the importer closes (§30); the classic
    // page's stays open, and says it is saved.
    onSaved: () => {
      refreshBehaviorRow({ reread: true })
      if (!behaviorCard) return
      importPanel.close()
      behaviorCard.importSaved()
    },
  },
})
importPanel.wire()

runner = createBehaviorRunner({
  client,
  now: () => performance.now(),
  frame: 50,
  clips: clipStatusFor,
  position: (node) => (node ? worldPosition(node) : undefined),
  // scripting-4d-1 G-L4 — the read-only `matrix` and `globalMatrix` pointers,
  // from the SAME `@atrium/som` implementation the page's own reads use.
  matrix: (node) => (node ? localMatrix(node) : undefined),
  worldMatrix: (node) => (node ? worldMatrix(node) : undefined),
  // scripting-4c AC-L3 (a)/AC5 — the local avatar node, so the host's OWN click
  // obeys the same 10 m rule as every visitor's.
  localAvatar: () => avatar?.localNode ?? null,
  // halos-2 R24 — and the same reach by stored size as the server's
  bounds: (node) => (node ? storedBounds(node) : null),
  onEntry: () => { if (behaviorForm?.openState) behaviorForm.render() },
})

/** F9 — the row renders on selection, and again on `som:set` of the leaf. */
/** A Save of two or three writes was left before its last, the behaviour itself (Duet's N-8). */
function sayBehaviorCut(node) {
  showEditError(`The behaviour of “${shownText(node?.name ?? 'it', 80)}” wasn’t saved: it was left too soon. Save it again.`)
}

function refreshBehaviorRow({ reread = false } = {}) {
  if (!behaviorForm) return
  if (!selected) {
    lastBehaviorNode = null
    behaviorForm.close()
    return
  }
  // W2 (round 6) — the decision itself lives in `behaviorRowAction` (tested):
  // re-OPEN (and so re-read the stored leaf) whenever the selection changed OR
  // the form is closed. Relying on the selection alone was the bug: Edit off →
  // Edit on with the same object still selected left `lastBehaviorNode`
  // matching, so only `render()` ran, on a closed form, and the section never
  // came back until another object was selected first.
  // W3 (round 6) — a `som:set` refresh passes `reread: true`, so the form
  // re-reads the stored value rather than redrawing its own stale copy.
  const action = behaviorRowAction({
    open: behaviorForm.openState, lastNode: lastBehaviorNode, selected, reread,
  })
  // G6 — the importer's panel is bound to the object it was opened for, so a
  // selection change (and the re-open that follows it) closes it.
  if (action === 'open') importPanel?.close()
  if (action === 'open') {
    lastBehaviorNode = selected
    behaviorForm.open(selected)
    return
  }
  if (action === 'reread') {
    behaviorForm.reread()
    return
  }
  behaviorForm.render()
}



let lastTick = performance.now()

function tick(now) {
  requestAnimationFrame(tick)

  const dt = (now - lastTick) / 1000
  lastTick = now

  // Z6 (scripting-4a) — the model animations advance from the server's clock
  // BEFORE the stage renders, so every viewer draws the frame the world's state
  // asks for.
  modelAnimations?.update()
  // F5 — behaviours tick once per rendered frame, after the model animations and
  // before the stage renders: the proximity pass first, then the one coalesced
  // send opportunity this frame allows.
  runner?.tick()
  shownIndex = null
  noteDrawings.update()
  openMarks.update(stage.camera, viewportEl.clientHeight)
  shownIndex = null   // nor is a world that has gone held on to
  stage.tick(dt)
  labels.update()
  tickEditMode()
  // halos-2 §13.2 — over the frame just rendered: the object halo's spotlight
  objectHalo?.afterRender()
  tickNumberBox()
  tickDestinationCard()
  tickNoteCard()
  tickAdd()
  tickBehaviorCard()
  renameCard?.sync(modes.edit ? selected : null, { blocked: editDispatchBlocked() || !!pendingRename })
  tickAutoEdit()
  // Teleporter trigger update (T4): feed avatar position every frame
  if (avatarReady && avatar.localNode) {
    trigger.update(avatar.localNode.translation ?? [0, 0, 0])
  }
}

requestAnimationFrame(tick)

// Initial hint text
updateHintText()

// ---------------------------------------------------------------------------
// Page load: determine auth state from the server, not from local cache
// ---------------------------------------------------------------------------

me().then(user => {
  // signin-sync I2 — the load-time answer IS the page's starting answer, and it
  // counts as the guard's answer for the autoconnect below: syncAuth() is not
  // called again before it.
  authSync.adoptLoadAnswer()
  setAuthState(user ?? null)
  if (user) {
    clearAuthNotice()
    // Auto-connect to home world on page load if a valid session exists
    // and we're not already connected.
    if (!client.connected) {
      // the fresh check (outside its range) — a failed home connect is logged by
      // its onError; unhandled, the rejection was a page error
      // reconnect RC5a — the world this tab was in first, when it remembers one
      resumeRememberedWorld(() => autoConnectToHomeWorld(user)?.catch(() => {}))
    }
  } else {
    // halos-1 — a definite "signed out" (not a failed check, below): the commons.
    resumeRememberedWorld((after) => autoConnectToCommons({ afterResume: after }))
  }
// Z5 — `auth.js`'s `me()` throws on any status but 401 and on a network error,
// so a transient 502 from `/api/auth/me` was an UNHANDLED REJECTION: a page
// error, which the smoke check reports and which would roll a DEV deploy back.
// A visitor we cannot identify is a signed-out visitor.
//
// R10 — the second argument is `me()`'s OWN rejection handler, not a trailing
// `.catch`: a throw from the body above (say `autoConnectToHomeWorld`) is a
// different fault, and labelling it "the sign-in check failed" hid it.
}, (error) => {
  console.warn('the sign-in check failed; staying signed out', error)
})

// ---------------------------------------------------------------------------
// signin-sync I2 — the two re-check triggers that are not connects
// ---------------------------------------------------------------------------

// 1. The tab became visible again. A hidden tab misses the broadcast (a closed
//    laptop, a throttled background tab), so this is what catches it up.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') return
  authSync.handleVisible()        // shared with the list's own check below (one request)
  refreshWorldsFromElsewhere()   // halos-1 — a change made on another device
})

// ---------------------------------------------------------------------------
// reconnect (devtasks/PREBRIEF-reconnect.md) — back into the same world after
// a drop you didn't ask for. The rules are reconnect.js's; this is wiring.
// ---------------------------------------------------------------------------

/** The connect options for `url`, landing at the remembered pose (RC-L3). */
function reconnectOpts(url) {
  const avatarDesc = avatarDescriptor()
  const pose = reconnector.poseFor(url)
  if (Array.isArray(pose?.translation) && pose.translation.length === 3 && pose.translation.every(Number.isFinite)) {
    avatarDesc.translation = [...pose.translation]
    pendingPose = { url, yaw: pose.yaw, pitch: pose.pitch, armed: true }
  }
  const opts = { avatar: avatarDesc }
  if (currentUser && sameOriginAsAccount(url, accountWsBase)) opts.displayName = currentUser.displayName || currentUser.username
  return opts
}
/** RC-L3 — the facing to restore once the avatar is back. */
let pendingPose = null

const reconnectBar = document.createElement('div')
reconnectBar.id = 'reconnect-bar'
reconnectBar.hidden = true
reconnectBar.setAttribute('role', 'status')
reconnectBar.innerHTML = '<span class="rc-text">Disconnected</span><button type="button" class="rc-btn">Reconnect</button>'
document.getElementById('viewport')?.appendChild(reconnectBar)
const reconnectText = reconnectBar.querySelector('.rc-text')
const reconnectBtn = reconnectBar.querySelector('.rc-btn')
/** What the bar's button does now: 'stop', 'retry' or 'reload'. */
let reconnectAction = 'retry'
function showReconnectBar(text, action, label) {
  reconnectText.textContent = text
  reconnectAction = action
  reconnectBtn.textContent = label
  reconnectBar.hidden = false
}
/** S-5 — the server's refusal in words: the known reason, else its own message. */
function refusalWords(info) {
  const known = codeToReason(info?.code)
  if (known) return known
  const m = typeof info?.message === 'string' ? info.message.trim() : ''
  return m ? m.charAt(0).toUpperCase() + m.slice(1) + (/[.!?]$/.test(m) ? '' : '.') : ''
}

reconnector = createReconnector({
  // S-3 (fresh check) — the wall clock counts a laptop's sleep; a monotonic one may not
  now: () => Date.now(),
  setTimer: (fn, ms) => setTimeout(fn, ms),
  clearTimer: (t) => clearTimeout(t),
  isVisible: () => document.visibilityState !== 'hidden',
  isOnline: () => navigator.onLine !== false,
  isConnected: () => client.connected === true,
  connect: (url, { isCurrent }) => trackConnect(url, reconnectOpts(url), {
    onError: (msg) => console.warn(`[app] reconnect failed: ${msg}`),
    isCurrent,
  }),
  probe: (ms) => client.probe(ms),
  memory: tabMemory(tabStorage),
  // RC-L5 — what you see: the dot, and the bar: "Reconnecting…" with Stop
  // while it tries (the fresh check's N-3); "Disconnected" with Reconnect when
  // it stops, or the server's reason (S-5), with Reload for a page older
  // than the server
  onStatus: (status, info) => {
    if (status === 'reconnecting') {
      statusDot.className = 'status-dot connecting'
      haloConnection = 'connecting'
      refreshHalos()
      showReconnectBar('Reconnecting…', 'stop', 'Stop')
    } else if (status === 'gave-up') {
      setConnectionState(info?.why === 'refused' ? 'error' : 'disconnected')
      const why = info?.why === 'refused' ? refusalWords(info) : ''
      const stale = /reload it/i.test(info?.message || '')
      showReconnectBar(why ? `Disconnected. ${why}` : 'Disconnected', stale ? 'reload' : 'retry', stale ? 'Reload' : 'Reconnect')
    } else {
      reconnectBar.hidden = true
    }
  },
})
window.__reconnect = reconnector   // the harness's checks read its state

reconnectBtn.addEventListener('click', () => {
  if (reconnectAction === 'reload') { window.location.reload(); return }
  reconnectBar.hidden = true
  if (reconnectAction === 'stop') {
    reconnector.stop()
    setConnectionState('disconnected')
    return
  }
  reconnector.retryNow()
})

client.on('connecting', ({ url } = {}) => {
  // N-4 (fresh check) — the facing goes only with the connect it was set for
  if (pendingPose?.armed && pendingPose.url === url) pendingPose.armed = false
  else pendingPose = null
  reconnector.connecting(url)
})
client.on('session:ready', ({ url } = {}) => reconnector.connected(url || currentWorldUrl))
client.on('disconnected', (info) => reconnector.dropped(info))
avatar.on('avatar:local-ready', () => {
  // RC-L3 — facing the same way as before the drop
  const p = pendingPose
  pendingPose = null
  if (!p || p.armed || !client.connected || p.url !== (client.wsUrl || currentWorldUrl)) return
  if (Number.isFinite(p.yaw)) nav.yaw = p.yaw
  if (Number.isFinite(p.pitch)) nav.pitch = p.pitch
})
/** RC5a — where you stand now, for the tab's memory. */
function currentPose() {
  const n = avatar?.localNode
  return client.connected && n?.translation ? { translation: [...n.translation], yaw: nav.yaw, pitch: nav.pitch } : null
}
document.addEventListener('visibilitychange', () => {
  // a hidden phone page may be thrown away: keep where you stood first
  if (document.visibilityState === 'hidden') reconnector.savePose(currentPose(), { now: true })
  reconnector.visibility()
})
window.addEventListener('online', () => reconnector.online())
window.addEventListener('offline', () => reconnector.offline())
setInterval(() => {
  reconnector.tick()
  reconnector.savePose(currentPose())
}, TICK_MS)

/**
 * RC5a (RC-L8) — on a page load, the world this tab remembers (a reload, or
 * a phone that threw the page away) before home or the commons; any failure
 * falls back to that start. `?connect=manual` keeps its plain start.
 */
function resumeRememberedWorld(fallback) {
  const mem = reconnector.remembered()
  const manual = new URLSearchParams(window.location.search || '').get('connect') === 'manual'
  if (!mem?.url || manual || client.connected) { fallback(false); return }
  setConnectionState('connecting')
  trackConnect(mem.url, reconnectOpts(mem.url), {
    onError: (msg) => console.warn(`[app] the remembered world didn't open (${msg}); starting as usual`),
  }).then((outcome) => {
    // 'superseded' or 'auth-changed': another connect, or the sign-in
    // handling, has taken over; only a plain miss falls back
    if (outcome?.status === 'ready' || outcome?.status === 'superseded' || outcome?.status === 'auth-changed') return
    if (!client.connected) fallback(true)
  }, () => { if (!client.connected) fallback(true) })
}

// 2. Another tab says the sign-in changed. The message carries no identity;
//    `me()` stays the only source of truth. A page with no BroadcastChannel
//    still works — `start()` returns a no-op stop().
authSync.start()

// ---------------------------------------------------------------------------
// Models by URL (Phase 3 step 3a) — devtasks/PREBRIEF-models-by-url.md
//
// Z5–Z7: the bridge keeps the scene matching the SOM; this section wires it to
// the client, the stage and the Edit panel, and gives the Model form its real
// calls. Every decision the form makes lives in model-form.js; what is here is
// wiring: elements, the client calls, the placement and the panel refreshers.
// ---------------------------------------------------------------------------

const epModel = document.getElementById('ep-model')

/** object-sections §29, N-5 — no answer to an add: it may have gone through all the same. */
const ADD_NO_ANSWER = 'The world did not answer. It may have been added, so look before you try again.'
const modelFormEls = {
  form: document.getElementById('model-form'),
  url: document.getElementById('model-url-input'),
  privacy: document.getElementById('model-privacy'),
  check: document.getElementById('model-check-btn'),
  status: document.getElementById('model-status'),
  pinRow: document.getElementById('model-pin-row'),
  pin: document.getElementById('model-pin-check'),
  error: document.getElementById('model-form-error'),
  save: document.getElementById('model-save-btn'),
  cancel: document.getElementById('model-form-cancel'),
  choose: document.getElementById('model-file-btn'),
  fileInput: document.getElementById('model-file-input'),
  fileName: document.getElementById('model-file-name'),
  shrinkRow: document.getElementById('model-shrink-row'),
  shrink: document.getElementById('model-shrink-check'),
}

const epModelRow = document.getElementById('ep-model-row')
const epModelUrl = document.getElementById('ep-model-url')
const epModelPinned = document.getElementById('ep-model-pinned')
const epModelStatus = document.getElementById('ep-model-status')

// Z7 — only one of the panel's forms is open at a time. The gate itself and the
// destination form's closer are made in that form's own section above
// (edit-polish-3 Z3); the Model form's and the grid's closers are registered
// where each of them is created, below.

// A11 — the diagnostic pointer listeners, once per SOM node.
const diagnosticListeners = createDiagnosticListeners()

// model-upload — the Model form's file, `{ url, bytes }`, while its Check is held.
// It is loaded under the address it will have, from its own bytes: nothing is
// downloaded, so the world's download ledger isn't charged.
let chosenModel = null
function fetchModelOrChosen(args) {
  if (!chosenModel || args.url !== chosenModel.url) return fetchModel(args)
  const { bytes } = chosenModel
  return fetchModel({ ...args, ledger: null, fetchFn: async () => new Response(bytes) })
}

/**
 * Z5/A9 — the bridge. Its hosts come from DocumentView's own view objects
 * (`listViews(node._node)`), its `worldBaseUrl` from the client, and its
 * statuses reach the Edit panel when the node is the selected one.
 */
const modelBridge = createModelBridge({
  som: () => client.som,
  listViews: (node) => (node?._node && docView?.listViews ? docView.listViews(node._node) : []),
  worldBaseUrl: () => client.worldBaseUrl ?? null,
  nextFrame: (fn) => requestAnimationFrame(fn),
  onStatus: (node, status) => {
    modelStatuses.set(node, status)
    if (node !== selected) return
    refreshModelRow()
    if (modes.edit && status.status === MODEL_STATUS.failed) haloMessage?.show(`Its model couldn’t be shown: ${statusText(status)}`)   // §33
  },
  // scripting-4a Z5 — the animation layer's three lifecycle events. Each carries
  // the INSTANCE object, never just its name, so a late event for a replaced
  // instance under the same name cannot touch the replacement.
  onInstanceCreated:   (event) => modelAnimations?.onInstanceCreated(event),
  onInstanceRehosted:  (event) => modelAnimations?.onInstanceRehosted(event),
  onInstanceDisposing: (event) => modelAnimations?.onInstanceDisposing(event),
  // V3 — the bridge has NO default fetcher (it throws without one): this is the
  // real loader, the same one Check runs, so a placed model renders.
  hooks: { fetchModel: (args) => fetchModelOrChosen(args) },
})

/**
 * Z5/Z6 (scripting-4a) — the model animations. `now` is the SERVER's clock
 * (Z3), so every session computes the same frame from the same state; the bridge
 * above drives it through the three lifecycle events.
 */
modelAnimations = createModelAnimations({
  bridge: modelBridge,
  now: () => client.serverNow(),
  // V1 — the row follows the LAYER's state: this is called only when what
  // `status(name)` reports could have changed (a load that finished, a clip that
  // ended, a Stop), never per frame. The bridge's own `onStatus` above still
  // carries its loading/ready/failed line.
  onChange: (name) => {
    if (selected?.name === name) refreshModelRow()
    // X2 (round 7) — a change of the OPEN form's target's clip status or clip
    // list redraws the section (a load that finished, a different list); a clip
    // starting or stopping alone does not, so typing in a field isn't
    // interrupted. The decision is the form's own `onClipStatusChange`.
    behaviorForm?.onClipStatusChange(name)
  },
})

/**
 * Z7 (scripting-4a) — the model row's clip controls. The logic is pure
 * (`model-animation-panel.js`); this is the wiring: the selection, the layer's
 * `status`, the client's `setModelAnimation`, and the row's DOM.
 */
animationControls = createAnimationControls({
  deps: {
    selected: () => selected,
    status: (name) => modelAnimations.status(name),
    write: (name, value) => client.setModelAnimation(name, value),
    render: (panel) => renderAnimationRow(panel),
    showError: (text) => showEditError(text),
    // V8 — a new write clears the old rejection's line first, exactly as the
    // edit tracker clears it for its own accepted answer.
    clearError: () => clearEditError(),
  },
})

/** The last status the bridge reported for a node (Z5/L11). */
const modelStatuses = new WeakMap()

const statusText = (status) => {
  if (!status) return ''
  if (status.status === MODEL_STATUS.loaded) return status.message || 'ready'
  if (status.status === MODEL_STATUS.loading) return 'loading…'
  return status.message || status.reason || 'failed'
}

/**
 * Z5/L11 — the selected model node's row: the URL, whether it follows the URL
 * or is pinned, and the bridge's status or reason.
 */
function refreshModelRow() {
  if (!epModelRow) return
  // small-fixes R4 — this runs on every som:set (Edit on or off): change-only
  const spec = selected?.extras?.atrium?.model
  if (!selected || !spec) {
    setIfChanged(epModelRow, 'style.display', 'none')
    if (epModelStatus) setIfChanged(epModelStatus, 'textContent', '')
    // Z7 — no selection (or a node that is not a model): no clip controls either.
    animationControls?.refresh()
    return
  }
  setIfChanged(epModelRow, 'style.display', '')
  if (epModelUrl) {
    setIfChanged(epModelUrl, 'textContent', middleTruncate(spec.url))
    setIfChanged(epModelUrl, 'title', spec.url)
  }
  if (epModelPinned) setIfChanged(epModelPinned, 'textContent', spec.sha256 ? 'pinned' : 'follows the URL')
  if (epModelStatus) {
    const status = modelStatuses.get(selected)
    setIfChanged(epModelStatus, 'textContent', statusText(status))
    // the review's N-5 — rgb(), the form the DOM stores, so the comparison matches
    setIfChanged(epModelStatus, 'style.color', status?.status === MODEL_STATUS.failed ? 'rgb(248, 113, 113)' : '')
  }
  // Z7 — the clip controls live in this row, so this one place re-renders them.
  animationControls?.refresh()
}

/**
 * Z6 (scripting-4a) — hand every model node's saved animation state to the
 * animation layer. Called from `world:loaded`; a node whose instance exists is
 * driven at once, and one still loading gets it the moment it arrives
 * (`onInstanceCreated`).
 */
function syncModelAnimations() {
  const som = client.som
  if (!som?.allNodes || !modelAnimations) return
  for (const node of som.allNodes) {
    if (!node?.extras?.atrium?.model) continue
    modelAnimations.set(node.name, node.extras?.atrium?.animation ?? null)
  }
}

/**
 * Z7 — the one writer of the clip controls' DOM: the select's options, the Loop
 * box, the two buttons' enabled state and the status line, all from the pure
 * panel state. A clip id is written with `textContent`, never as markup.
 */
function renderAnimationRow(panel) {
  if (!epAnimRow) return
  if (!panel) {
    epAnimRow.style.display = 'none'
    // W3 (round 3) — the actions row goes with the row it belongs to.
    if (epAnimActions) epAnimActions.style.display = 'none'
    if (epAnimStatus) epAnimStatus.textContent = ''
    return
  }
  epAnimRow.style.display = ''
  if (epAnimActions) epAnimActions.style.display = ''
  // V7 — the cache key is JSON.stringify: a clip id may contain any character,
  // `\u0000` included, so a joined key could collide two different lists.
  const optionsKey = JSON.stringify(panel.clips)
  if (optionsKey !== lastAnimationOptions) {
    lastAnimationOptions = optionsKey
    epAnimClip.textContent = ''
    for (const id of panel.clips) {
      const option = document.createElement('option')
      option.value = id
      option.textContent = id
      epAnimClip.appendChild(option)
    }
  }
  if (panel.clip !== null) epAnimClip.value = panel.clip
  // W3 (round 3) — the select is cut short by its own width, so the chosen id is
  // shown in full by its `title`.
  epAnimClip.title = panel.clip ?? ''
  epAnimClip.disabled = !panel.clipEnabled
  epAnimLoop.checked = panel.loop
  epAnimLoop.disabled = !panel.loopEnabled
  epAnimPlay.disabled = !panel.playEnabled
  epAnimStop.disabled = !panel.stopEnabled
  epAnimStatus.textContent = panel.text ?? ''
}

// ── The checked template (Z7/A8) ─────────────────────────────────────────

// A successful Check holds the template it loaded — and the reference the
// bridge's `loadTemplate` gave it — until Save, Cancel, a URL edit, the form
// closing or a world change. The held entry IS the cache entry the new node's
// instance then finds, so Save costs no second download and no second
// reservation.
let heldCheck = null

// S3 (round 6) — the Check's own generation. A check in flight is ended by
// editing the URL, Cancel, closing the form (all through `onDropResult`) and by
// a world change. A result that arrives after that is ignored AND the reference
// it took is given back: round 5's late result set `heldCheck` again, so a
// template the form had already let go was held until the next URL edit.
let checkGeneration = 0

// S3/Z2 — the in-flight Check's own controller. `endCheck` aborts it, so the
// Check's requester leaves the bridge's shared job exactly as a removed node's
// does: an `endCheck` with no node waiting on the same key stops its fetch.
let checkController = null

function releaseHeldCheck() {
  if (!heldCheck) return
  // W4 — the entry was acquired by `loadTemplate`; giving the reference back
  // idles it. It is kept, and still counted (A8): its bytes go back only when the
  // template is evicted. Round 3 released the budget here and deleted the entry —
  // on bytes that had never been reserved, which `release` clamps at 0.
  modelBridge.releaseTemplate(heldCheck.key)
  heldCheck = null
}

/** S3/Z2 — end the check in flight: a late result is ignored and nothing is held. */
function endCheck() {
  checkGeneration += 1
  // Z2 — the in-flight Check has its OWN controller, aborted here: its requester
  // leaves the shared job at once (as a removed node's does), so the fetch the
  // Check started stops when no one else wants it, and no other requester is
  // touched.
  checkController?.abort('check-ended')
  checkController = null
  chosenModel = null
  releaseHeldCheck()
}

function holdCheckedTemplate({ url, worldBaseUrl, entry, key }) {
  releaseHeldCheck()
  // V4 (round 2) — the template the Check holds is what the bridge looks up after
  // Save: `loadTemplate` keyed it exactly as `specForSave`'s spec will be keyed.
  // A Save with the pin box ticked asks under the PINNED key instead, so that key
  // is made an ALIAS of the same entry (W3): one byte count, one dispose, no
  // second download.
  if (entry.bytesSha256) {
    modelBridge.cache.alias(specTemplateKey({ url, sha256: entry.bytesSha256 }, worldBaseUrl), key)
  }
  heldCheck = { key }
}

/** pictures-notes — does a checked file say it is a picture, and its image for the card. */
function pictureOf(template) {
  if (!saysPicture(template.asset)) return {}
  let preview = null
  template.scene.traverse((o) => { preview ??= o.material?.map?.image ?? null })
  return { picture: true, preview }
}

const modelPreview = document.getElementById('model-preview')
let previewShown = null
/** The card's own small picture, drawn when it changes (the form renders often). */
function showPreview(image) {
  if (image === previewShown) return
  previewShown = image
  modelPreview.style.display = image ? '' : 'none'
  if (!image) return
  modelPreview.width = image.width
  modelPreview.height = image.height
  modelPreview.getContext('2d').drawImage(image, 0, 0)
}

/** Z7/L9 — Check: the client's spec rules first (in the form), then the real
 *  loader through the bridge's one load entry point. */
async function checkModelNow({ url, worldBaseUrl, bytes = null }) {
  chosenModel = bytes ? { url, bytes } : null
  // S3 — the generation this check belongs to. If the form has moved on by the
  // time it answers (an edited URL, Cancel, a close, a world change), the result
  // is not held and not reported: the entry goes straight back to the cache.
  const generation = checkGeneration
  // Z2 — this Check's own controller, aborted by `endCheck`.
  const controller = new AbortController()
  checkController = controller
  // W4 — the Check goes through the bridge: it reserves the model's texture
  // estimate, takes its turn in the serialized parse, and holds the entry until
  // the form lets it go. Round 3 fetched and parsed here — outside the budget and
  // outside the parse queue — and seeded the cache with an uncharged entry, so
  // the owner's `textureBudget.taken` stayed at 0.0 MiB through all five
  // Check-then-Save cycles.
  const loaded = await modelBridge.loadTemplate({ url, sha256: null, signal: controller.signal })
  if (checkController === controller) checkController = null
  if (generation !== checkGeneration) {
    if (loaded.ok) modelBridge.releaseTemplate(loaded.key)
    return { ok: false, reason: 'aborted', message: 'the check was cancelled' }
  }
  if (!loaded.ok) return { ok: false, reason: loaded.reason, message: loaded.message }

  const template = loaded.entry.template
  holdCheckedTemplate({ url, worldBaseUrl, entry: loaded.entry, key: loaded.key })

  // A12 — the bounds are a Box3 of the model at rest, rounded up to 1 mm and
  // clamped into [0.001, 1000].
  const bounds = measureBounds(template.scene, THREE.Box3, THREE.Vector3)
  return {
    ok: true,
    vertices: countVertices(template.scene),
    bytes: loaded.entry.totalBytes ?? 0,
    bounds,
    sha256: loaded.entry.bytesSha256 ?? null,
    kind: loaded.entry.kind ?? 'glb',
    ...pictureOf(template),
  }
}

// ── The Model form (Z7) ──────────────────────────────────────────────────

// model-upload — "Your files", under the form's file button
const storedFiles = createStoredFiles({
  elements: { toggle: document.getElementById('model-stored-btn'), box: document.getElementById('model-stored') },
  deps: {
    use: (file) => modelForm.chooseStored(file),
  },
})

modelForm = createModelForm({
  elements: modelFormEls,
  gate: modelGate,
  words: HALOS_ON ? { save: 'Add', saving: 'Adding…', noAnswer: ADD_NO_ANSWER } : undefined,
  deps: {
    checkModel: checkModelNow,
    syncStored: (now) => storedFiles.sync(now),
    readFile: (file, opts) => readUploadFile(file, { ...opts, headerOf: imageHeader }),
    showPreview,
    openNote: HALOS_ON ? (read) => openAddNote(read) : undefined,   // the Note card is the halos'
    uploadFile: (file, opts) => uploadModelFile(file, opts),
    uploadProblem: () => uploadProblem({ worldBaseUrl: client.worldBaseUrl ?? null, pageOrigin: window.location.origin, signedIn: currentUser !== null }),
    worldBaseUrl: () => client.worldBaseUrl ?? null,
    placement: () => {
      const origin = avatar.localNode?.translation ?? [0, 0, 0]
      const forward = new THREE.Vector3()
      stage.camera.getWorldDirection(forward)
      // Exactly as a palette add.
      return palettePlacement(origin, forward.toArray())
    },
    isNameFree,
    // Z7/V2 — the URL's file name, made free and cut to the name rules.
    // `modelName` is `firstFreeName` with its suffix rule; round 1 passed a
    // string where `firstFreeName` wants the suffix *function*, so every Save
    // threw `TypeError: suffix is not a function`.
    firstFreeName: (text) => modelName(text, isNameFree),
    addNode: (descriptor) => client.addNode(withNewObjectId(descriptor)),
    structureBegin: (seq, pending) => structure.begin('add', seq, pending),
    undoRegisterAdd: (seq, entry) => undo.registerAdd(seq, entry),
    refreshActions: () => refreshEditActions(),
    selectNode: (name) => (HALOS_ON ? selectAddedWithRing(name) : selectAdded(name)),
    onDropResult: () => endCheck(),
    // grouping (the code check's finding 1) — no Save while an edit is waiting
    // for the server: it would take the structural slot a pending step needs
    dispatchAllowed: () => modes.edit && !editDispatchBlocked(),
  },
})
modelForm.wire()
// Z7 — the other direction: the destination form's own open closes this one.
modelGate.register('model', () => modelForm.close())

// ── The destination form (Z3, edit-polish-3) ─────────────────────────────
//
// The logic lives in teleporter-form.js; this is its wiring, beside the Model
// form's and the grid's. `buildDescriptor` stays a dependency because it comes
// from renderer-three, which this package's tests cannot import; `dispatchAllowed`
// is Edit mode on and nothing blocking, as the palette's own rule.

teleporterForm = createTeleporterForm({
  elements: {
    form: tpForm,
    worldSelect: tpWorldSelect,
    destInput: tpDestInput,
    spawnWarn: tpSpawnWarn,
    error: tpFormError,
    save: tpSaveBtn,
    cancel: tpFormCancel,
  },
  gate: modelGate,
  name: 'teleporter',
  deps: {
    // Z3 — the two DOM adapters: the list answers `null` synchronously for a
    // world on another server, and `fillWorlds` is the select's one writer.
    listWorlds: listTeleporterWorlds,
    fillWorlds: fillTeleporterWorlds,
    isValidDestination,
    resolveDestination: (dest) => resolveWorldAddress(dest, currentWorldUrl),
    teleporterName: () => teleporterName(isNameFree),
    buildDescriptor: buildTeleporterDescriptor,
    addNode: (descriptor) => client.addNode(withNewObjectId(descriptor)),
    structureBegin: (seq, pending) => structure.begin('add', seq, pending),
    undoRegisterAdd: (seq, entry) => undo.registerAdd(seq, entry),
    refreshActions: () => refreshEditActions(),
    dispatchAllowed: () => modes.edit && !editDispatchBlocked(),
    nearSpawn,
    clearEditError: () => clearEditError(),
    selectNode: (name) => selectAdded(name),
  },
})
teleporterForm.wire()
modelGate.register('teleporter', () => teleporterForm.close())

// Z7 — the Model button: the palette's placement, no data-kind, its own form.
// Opening it closes whichever form holds the gate (the destination form included).
epModel.addEventListener('click', () => {
  if (!modes.edit || editDispatchBlocked()) return
  modelForm.open()
})

/**
 * A9 — a new world generation, called immediately before every
 * `loadWorld`/`loadWorldFromData` (the client's `connecting` and `disconnected`
 * events call the same pair).
 */
function beginNewWorld() {
  largeView.close()
  openMarks.clear()
  noteDrawings.clear()
  objectHalo?.close()   // halos-2 R17 — leaving the world closes the ring (the fresh check's S-3)
  endCheck()
  modelBridge.resetWorld()
  modelAnimations?.clear()
  sky.resetWorld()
  modelForm.reset()
  libraryGrid?.close()
  skyPicker?.reset()
  animationControls?.reset()
  refreshModelRow()
  behaviorForm?.reset()       // F9 — the Behaviour form goes with the world
  importPanel?.close()        // G6 — and the importer's panel with it
}

// ---------------------------------------------------------------------------
// The Library grid (Phase 3 step 3b, Z2) — devtasks/PREBRIEF-library-sky.md
//
// The logic lives in library-grid.js; this is the wiring: the tiles' DOM, the
// panel's status line, the client calls and the catalog. A tile adds at once,
// exactly as the Model form's Save does, and the grid stays open for more.
// ---------------------------------------------------------------------------

/** The grid's status line (a refusal or "the world did not answer"). */
function renderLibraryStatus(text, kind = null) {
  if (!libraryStatusEl) return
  libraryStatusEl.style.display = text ? '' : 'none'
  libraryStatusEl.style.color = kind === 'error' ? '#f87171' : '#94a3b8'
  libraryStatusEl.textContent = text ?? ''
}

// R4 (round 3) — the tiles are rebuilt only when what they SHOW changes. The
// key and the entry names of the last build are kept here; `onPick` is kept
// too, so a surviving tile's click handler calls the CURRENT one, never the
// closure captured when the tile was built.
let libraryTilesBuiltKey = null
let libraryTileNames = []
let libraryTilesOnPick = null

/**
 * Build the tiles: one group per category, each tile a thumbnail and its name.
 * `enabled` is the grid's rule (`!blocked && modes.edit` AND no add in flight),
 * re-read on every refresh.
 *
 * R4 (round 3) — a behaviour's own writes call this about 13 times a second.
 * The structure is rebuilt only when `libraryTilesKey` changes; on an unchanged
 * key each existing tile's `disabled` and `title` are re-read IN PLACE (and
 * only where they differ), so a click's press and release land on the same
 * element.
 */
function renderLibraryTiles(groups, { enabled, reason, credit, creditUrl, onPick }) {
  if (!libraryTilesEl) return
  libraryTilesOnPick = onPick
  const base = client.worldBaseUrl ?? null
  const key = libraryTilesKey(groups, { credit: credit ?? null, creditUrl: creditUrl ?? null, base })
  if (key === libraryTilesBuiltKey) {
    const tiles = libraryTilesEl.querySelectorAll('.lg-tile')
    for (let i = 0; i < tiles.length; i++) {
      const name = libraryTileNames[i] ?? ''
      const disabled = !enabled
      const title = enabled ? name : (reason ?? name)
      if (tiles[i].disabled !== disabled) tiles[i].disabled = disabled
      if (tiles[i].title !== title) tiles[i].title = title
    }
    return
  }
  libraryTilesBuiltKey = key
  libraryTilesEl.textContent = ''

  const names = []
  for (const group of groups) {
    const heading = document.createElement('div')
    heading.className = 'lg-category'
    heading.textContent = group.category
    libraryTilesEl.appendChild(heading)

    const row = document.createElement('div')
    row.className = 'lg-tiles'
    for (const entry of group.entries) {
      const tile = document.createElement('button')
      tile.className = 'lg-tile'
      tile.disabled = !enabled
      tile.title = enabled ? entry.name : (reason ?? entry.name)

      const thumb = document.createElement('img')
      thumb.loading = 'lazy'
      thumb.alt = entry.name
      thumb.src = storedUrl(entry.thumbnail, client.worldBaseUrl ?? null, window.location.origin)

      const label = document.createElement('span')
      label.className = 'lg-name'
      label.textContent = entry.name

      tile.append(thumb, label)
      tile.addEventListener('click', () => libraryTilesOnPick?.(entry.id))
      row.appendChild(tile)
      names.push(entry.name)
    }
    libraryTilesEl.appendChild(row)
  }
  libraryTileNames = names

  if (!libraryCreditEl) return
  libraryCreditEl.textContent = ''
  if (!credit) return
  libraryCreditEl.append(credit)
  if (creditUrl) {
    libraryCreditEl.append(' — ')
    const link = document.createElement('a')
    link.href = creditUrl
    link.target = '_blank'
    link.rel = 'noopener'
    link.textContent = creditUrl
    libraryCreditEl.appendChild(link)
  }
}

libraryGrid = createLibraryGrid({
  gate: modelGate,
  name: 'library',
  deps: {
    catalog: () => libraryCatalog,
    canEdit: () => ({ edit: modes.edit, blocked: editDispatchBlocked() }),
    firstFreeName: (text) => modelName(text, isNameFree),
    isNameFree,
    // The palette's own placement, exactly as the Model form's.
    placement: () => {
      const origin = avatar.localNode?.translation ?? [0, 0, 0]
      const forward = new THREE.Vector3()
      stage.camera.getWorldDirection(forward)
      return palettePlacement(origin, forward.toArray())
    },
    storedUrl: (path) => storedUrl(path, client.worldBaseUrl ?? null, window.location.origin),
    addNode: (descriptor) => client.addNode(withNewObjectId(descriptor)),
    structureBegin: (seq, pending) => structure.begin('add', seq, pending),
    undoRegisterAdd: (seq, entry) => undo.registerAdd(seq, entry),
    // object-sections §22 — with the halos the tiles make way for the new object's ring
    selectNode: (name) => {
      if (!HALOS_ON) { selectAdded(name); return }
      libraryGrid.close()
      selectAddedWithRing(name)
    },
    refreshActions: () => refreshEditActions(),
    renderTiles: renderLibraryTiles,
    setStatus: renderLibraryStatus,
    // V1 (round 2) — the ONLY writer of this element's visibility. The grid calls
    // it from open()/close()/reset(), so its state and its `display` can never
    // disagree again (round 1's bug: the grid was logically open and invisible).
    setVisible: (visible) => {
      if (libraryGridEl) libraryGridEl.style.display = visible ? '' : 'none'
    },
  },
})
// Z2 — the other direction: opening another form closes the grid.
modelGate.register('library', () => libraryGrid.close())

libraryCancel?.addEventListener('click', () => libraryGrid.close())

// Z2 — the Library button: the palette's placement, no data-kind, its own panel.
// Opening it closes the Model or teleporter form through the gate.
epLibrary?.addEventListener('click', () => {
  if (!modes.edit || editDispatchBlocked()) return
  if (libraryGrid.isOpen()) { libraryGrid.close(); return }
  libraryGrid.open()
})

/**
 * Z1 — the catalog, once, at startup. A missing or broken catalog leaves the
 * Library button hidden and Sky with None only; the rest of Edit mode is
 * unaffected. The grid is re-rendered so an already-open one shows the tiles.
 */
/**
 * Z4 — the select's options: None, the catalog's skies, and a disabled Custom
 * entry only while the world's texture is not a catalog sky. The value is the
 * SOM's, so another session's change shows up.
 *
 * R4 (round 3) — the `<option>` list is rebuilt only when `skyOptionsKey`
 * changes; on an unchanged key the select's `value` and `disabled` are set in
 * place, and only when they differ, so a behaviour's own writes no longer empty
 * and recreate the select on every `som:set`.
 */
let skyOptionsBuiltKey = null
let skyWaited = false   // what the planet's Sky was last told

function renderSkySelect({ value, options, custom, enabled }) {
  if (!epSky) return
  const key = skyOptionsKey(options, custom)
  if (key !== skyOptionsBuiltKey) {
    skyOptionsBuiltKey = key
    epSky.textContent = ''
    const none = document.createElement('option')
    none.value = SKY_NONE
    none.textContent = 'None'
    epSky.appendChild(none)
    for (const option of options) {
      const el = document.createElement('option')
      el.value = option.id
      el.textContent = option.name
      epSky.appendChild(el)
    }
    if (custom) {
      const el = document.createElement('option')
      el.value = SKY_CUSTOM
      el.textContent = 'Custom (set in the SOM Inspector)'
      el.disabled = true
      epSky.appendChild(el)
    }
  }
  if (epSky.value !== value) epSky.value = value
  if (epSky.disabled !== !enabled) epSky.disabled = !enabled
  // the planet's Sky follows the wait
  const waits = skyPicker?.waiting != null
  if (waits !== skyWaited) { skyWaited = waits; refreshHalos() }
}

const skyTexture = () => client.som?.extras?.atrium?.background?.texture ?? ''

function renderSkyStatus(text) {
  if (!epSkyStatus) return
  // object-sections §22 — chosen from the planet's halo, with the panel out of sight
  if (text && text !== epSkyStatus.textContent && (modes.edit || skyAsked !== null) && haloHiddenPanels?.has(editPanel)) haloMessage?.show(text)
  epSkyStatus.style.display = text ? '' : 'none'
  epSkyStatus.textContent = text ?? ''
}

function setSkyRetryVisible(visible) {
  if (!epSkyRetry) return
  epSkyRetry.style.display = visible ? '' : 'none'
}

skyPicker = createSkyPicker({
  deps: {
    som: () => client.som,
    catalog: () => libraryCatalog,
    canEdit: () => changeAllowed(),
    worldBaseUrl: () => client.worldBaseUrl ?? null,
    pageOrigin: () => window.location.origin,
    storedUrl: (path, worldBaseUrl, pageOrigin) => storedUrl(path, worldBaseUrl, pageOrigin),
    // Assigning extras sends the document edit; lastSendSeq is its seq.
    applyExtras: (extras) => {
      client.som.extras = extras
      return client.lastSendSeq
    },
    applyLocally: (fn) => client.applyLocally(fn),
    sky,
    renderSelect: renderSkySelect,
    setStatus: renderSkyStatus,
    setRetryVisible: setSkyRetryVisible,
  },
})

// V3.1 (round 2) — the select and the Retry button. The picker routes its own
// controller calls to `onSkyResult` (one place, inside sky-picker.js) and returns
// the promise, so neither handler here can drop a result: round 1 called
// `sky.update(...)` and threw its answer away, which is why a failed sky left the
// owner with no reason and no Retry.
epSky?.addEventListener('change', () => skyPicker.change(epSky.value))
epSkyRetry?.addEventListener('click', () => skyPicker.retry())

// ── The model row's clip controls (Z7, scripting-4a) ─────────────────────
// Every handler is one call into the controls, which own the write, its wait and
// its own answers (`onAccepted`/`onRejected`/`onUnknown` above).
epAnimClip?.addEventListener('change', () => animationControls?.change(epAnimClip.value))
epAnimLoop?.addEventListener('change', () => animationControls?.setLoop(epAnimLoop.checked))
epAnimPlay?.addEventListener('click', () => animationControls?.play())
epAnimStop?.addEventListener('click', () => animationControls?.stop())

loadCatalog().then((loaded) => {
  if (!loaded.ok) {
    console.warn(`[app] the library catalog could not be read: ${loaded.message}`)
    return
  }
  if (loaded.dropped.models > 0 || loaded.dropped.skies > 0) {
    console.warn(`[app] the library catalog dropped ${loaded.dropped.models} model and ${loaded.dropped.skies} sky entries`)
  }
  libraryCatalog = loaded.catalog
  refreshEditActions()
  skyPicker?.sync()
  if (libraryGrid.isOpen()) libraryGrid.render()
}, (error) => {
  console.warn('[app] the library catalog could not be read', error)
})

// ---------------------------------------------------------------------------
// halos-1 — the main halo and the world halo (PREBRIEF-halos.md §4, §5)
// ---------------------------------------------------------------------------

/** The plain state the halos are drawn from (`halo-model.js`). */
function haloState() {
  const chosen = wbWorlds.find((w) => w.id === wbChosenId) ?? null
  const base = accountWsBase || computeWsUrl(window.location)
  const homeUrl = currentUser?.username ? buildWorldWsUrl(base, currentUser.username, 'home') : null
  const trim = (u) => String(u ?? '').replace(/\/+$/, '')
  const commons = commonsUrl()
  const atHome = !!(client.connected && homeUrl && currentWorldUrl && trim(currentWorldUrl) === trim(homeUrl))
  const connection = haloConnection === 'connected' && client.connected ? 'connected'
    : haloConnection === 'connecting' ? 'connecting'
      : haloConnection === 'error' ? 'error' : 'off'
  return {
    signedIn: !!currentUser,
    userLabel: currentUser ? (currentUser.displayName || currentUser.username) : null,
    connection,
    editAllowed: canEditNow() === true,
    inspectAllowed: canInspectNow() === true,
    editOn: modes.edit === true,
    editAuto: modes.edit === true && editAuto,
    undoable: undoShown(),
    inspectOn: modes.inspect === true,
    add: haloAdd(),   // object-sections §22
    sky: haloSky(),
    unseen: haloUnseen(),   // object-sections §33
    inOwnWorld: !!chosen,
    inOwnWorldPublic: chosen?.visibility === 'public',
    atHome,
    homeEmpty: atHome && worldEmpty(),   // halo-small D
    commons: !!commons,
    atCommons: !!(client.connected && commons && currentWorldUrl && worldAddressKey(currentWorldUrl, null) === worldAddressKey(commons, null)),
    clipboardName: clipboard?.descriptor?.name ?? null,
    worldName: hudWorldEl.textContent.replace(/^World:\s*/, '') || null,
    worldAddress: (client.wsUrl || currentWorldUrl) ? readableAddress(client.wsUrl || currentWorldUrl) : null,
    worldUrl: addressToShare(client.wsUrl || currentWorldUrl),   // halo-small B: what is copied
  }
}

/** The commons on this page's own server, whatever the page's address asks of its start; null with no server. */
function commonsUrl() {
  const { protocol, host } = window.location
  return guestStartUrl({ protocol, host })
}

/** halo-small D — nothing in the world but the ground it was made with, and whoever is here. */
function worldEmpty() {
  return !!client.som && client.som.nodes.every((n) => (n.name === 'Ground' && isEmptyGroup(n)) || underOrIs(n, isEditExcluded))
}

/**
 * halos-1 (the operator at DEV, 2026-12-11) — rename the world you're in, when
 * it is one of yours (This world, in the world halo). Two names change: the
 * one inside the world's document (`extras.atrium.name`: the HUD's, and every
 * visitor's, through the World Info leaf the server already allows), and its
 * name in your saved worlds (`PUT /api/worlds/:id`, the request the Public
 * switch makes). The address (the slug) stays. The commons can be renamed by
 * its owner the same way; its slug never changes.
 *
 * @returns {Promise<{ ok: boolean, message?: string }>}
 */
async function renameWorld(typed) {
  const name = String(typed ?? '').trim()
  if (!name) return { ok: false, message: 'Give the world a name' }
  if (name.length > 100) return { ok: false, message: 'A name can be at most 100 characters' }
  const w = wbWorlds.find((x) => x.id === wbChosenId) ?? null
  if (!w || !client.connected || !client.som) return { ok: false, message: 'Open one of your worlds to rename it' }
  const previous = client.som.extras?.atrium?.name
  // The document first: the list's request also saves the live world, so it
  // goes once the server has the new name (or has refused it).
  const doc = previous === name ? { status: 'accepted' } : await sendWorldName(name)
  const list = doc.status === 'rejected' || w.name === name ? { ok: true } : await fetch(`/api/worlds/${encodeURIComponent(w.id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  }).then(async (res) => {
    if (res.ok) return { ok: true }
    if (res.status === 401) authSync.syncAuth()   // signed out elsewhere: the one re-check handles it
    return { ok: false, message: (await res.json().catch(() => ({}))).error || `status ${res.status}` }
  },
    (err) => ({ ok: false, message: err?.message ?? String(err) }))
  if (doc.status === 'rejected' && client.som && client.som.extras?.atrium?.name === name) {
    // The client keeps what it sent; a refusal puts the old name back, without sending
    const back = structuredClone(client.som.extras)
    back.atrium.name = previous ?? ''
    client.applyLocally(() => { client.som.extras = back })
    showWorldName(previous)
  }
  refreshWorldList()
  if (doc.status === 'rejected') return { ok: false, message: `Couldn’t rename the world: ${doc.message || 'refused'}` }
  if (!list.ok) return { ok: false, message: `Renamed in the world, but not in My worlds: ${list.message}` }
  return { ok: true }
}

/** The document's name, sent as a World Info change; resolves with the server's answer. */
function sendWorldName(name) {
  const next = structuredClone(client.som.extras ?? {})
  next.atrium = { ...(next.atrium ?? {}), name }
  client.som.extras = next          // assigning extras sends it (the sky picker's path)
  const seq = client.lastSendSeq
  showWorldName(name)               // the server's echo of our own send emits no som:set
  return new Promise((resolve) => {
    const done = (answer) => {
      client.off('edit:accepted', onOk); client.off('edit:rejected', onNo); client.off('edit:unknown', onUnknown)
      clearTimeout(timer)
      resolve(answer)
    }
    const onOk = (e) => { if (e.seq === seq) done({ status: 'accepted' }) }
    const onNo = (e) => { if (e.seq === seq) done({ status: 'rejected', message: e.message || e.code }) }
    const onUnknown = (e) => { if (e.seq === seq) done({ status: 'unknown' }) }
    const timer = setTimeout(() => done({ status: 'unknown' }), 15000)
    client.on('edit:accepted', onOk); client.on('edit:rejected', onNo); client.on('edit:unknown', onUnknown)
  })
}

/** Home's verb (HL-L10 (a)): the home world, by the path a sign-in reconnect or a delete takes. */
function goHome() {
  if (!currentUser?.username) return
  // the outside review's S3 — the action keeps its own rule, not only the menu's
  if (homeReason(haloState())) return
  const homeUrl = buildWorldWsUrl(accountWsBase || computeWsUrl(window.location), currentUser.username, 'home')
  if (!homeUrl) return
  // One path, connected or not: it shows "Connecting…" and writes a failure
  // to #wb-error, which the halos show beside the icons (the fresh check's S1;
  // autoConnectToHomeWorld only logged it).
  reconnectSignedIn(homeUrl, currentUser)
}

/** halo-small C — Commons' verb: Home's path, for a visitor without an account too. */
function goCommons() {
  const url = commonsUrl()
  if (!url || commonsReason(haloState())) return
  reconnectSignedIn(url, currentUser ?? {}, {
    // Duet's N-3 — the reason shows above the icons for a visitor too; this is the
    // planet's red dot. A moment later, as `autoConnectToCommons` does: the socket's
    // own answer comes after this one.
    onFail: () => setTimeout(() => { if (!client.connected && haloConnection === 'disconnected') setConnectionState('error') }, 300),
  })
}

// ── halos-2: the object halo's side of the app (PREBRIEF-halos-2.md) ────────

/** R16 — select with the panel's own rules; Edit's handles wait for a mode. */
function haloSelect(node) {
  if (canEditNow()) {
    setEditMode(true, { auto: true })
    if (!modes.edit) return null
    handlesHeld = true
    selectForEdit(node)
    syncGizmoEnabled()
    return selected === node ? 'edit' : null
  }
  if (canInspectNow()) {
    setInspectMode(true)
    if (!modes.inspect) return null
    if (inspected !== node) inspectSelect(node)
    return 'inspect'
  }
  return null
}

/** A panel control that can be used now: enabled and not in a hidden row. */
function haloUsable(el) {
  if (!el || el.disabled) return false
  for (let e = el; e && e !== document.body; e = e.parentElement) {
    if (e.style?.display === 'none' || e.hidden) {
      // the panels themselves may be out of sight (R16) or moved into a sheet
      if (e.id === 'edit-panel' || e.id === 'inspect-panel') continue
      return false
    }
  }
  return true
}

/** §4 — what the object halo offers, read from the panel as it is now. */
function haloObjectState(node, mode) {
  const name = node?.extras?.displayName || node?.name || ''
  const isGroup = (node?.children?.length ?? 0) > 0
  const hasAction = !!activateClickTarget(node)
  // object-sections OS2 — Go out: offered when Escape would go up a level (a
  // parent whose name another node shares can't be selected, E7)
  const canGoOut = !!node?.parent && !!escapeTarget(node, { isDuplicatedName }).node
  const opens = opensLarge(node)
  const picture = opens === null ? null : { kind: isPicture(node) ? 'picture' : 'note', opens, waiting: undo.destinationPending() }
  if (mode === 'inspect') return { mode, name, isGroup, canGoOut, hasAction, picture, canCopy: haloUsable(ipCopy) }
  return {
    mode, name, isGroup, canGoOut, hasAction, picture,
    canDuplicate: haloUsable(epDuplicate),
    canCopy: haloUsable(epCopy),
    canDelete: haloUsable(epDelete),
    canGroup: haloUsable(epGroup),
    canUngroup: haloUsable(epUngroup),
    canAddTo: haloCanAddTo(),
    visible: epVisible && haloUsable(epVisible) ? epVisible.checked : null,
    animation: node === selected ? animationControls?.offered() ?? null : null,   // OS-L4
    behavior: haloBehavior(node),   // OS-L3
    destination: haloDestination(node),   // OS-L5
  }
}

/** OS-L3 — the Behaviour form's own view of it. */
function haloBehavior(node) {
  return node && node === selected ? behaviorForm?.offered() ?? null : null
}

/** A behaviour as one string, so Remove removes only the one it asked about. */
const behaviorKey = (node) => JSON.stringify(node?.extras?.atrium?.behavior ?? null)

/**
 * object-sections §30 — Behaviour's card, on the selection: its settings, or the
 * importer. Import… asks for the file at once, in the tap itself (a browser opens its
 * chooser for nothing less), unless a graph is being mapped already: then it shows that.
 */
function openBehaviorCard(view = SETTINGS) {
  const b = haloBehavior(selected)
  if (!behaviorCard || !b) return
  clearEditError()
  destinationCard?.close()
  noteCard?.close()
  modelGate.closeCurrent()
  addCard?.sync()
  ringWanted = null
  numberBoxWanted = false   // one box over the view at a time
  hideHaloPanels()
  syncNumberBox()
  // It starts from what is saved, not from a pick left behind when it was last closed
  if (view === SETTINGS && !b.waiting && !behaviorCard.isOpen()) behaviorForm.open(selected)
  const fresh = !importPanel.openState
  if (view === IMPORT && fresh) importPanel.open({ fresh: true })
  behaviorCard.show(selected, view)
  if (view === IMPORT && !importPanel.state.parsed) epImportFile.click()
}

/** The card's place, worked out again; not under someone's typing. */
function placeBehaviorCard({ viewChanged = false } = {}) {
  if (!behaviorCard?.isOpen() || (behaviorCard.typing && !viewChanged)) return
  const around = boxSurroundings()
  const corner = document.getElementById('halo-cluster')?.getBoundingClientRect()
  const above = corner?.height > 0 ? { y: corner.top - viewportEl.getBoundingClientRect().top } : null
  behaviorCard.place({ ...around, above })
}

/** Once a frame: it goes when its object isn't the selection any more. */
function tickBehaviorCard() {
  if (!behaviorCard?.isOpen()) return
  behaviorCard.sync(modes.edit ? selected : null)
  if (!behaviorCard.isOpen()) return
  const none = !selected?.extras?.atrium?.behavior
  if (epBehaviorEnabled.hidden !== none) epBehaviorEnabled.hidden = none   // nothing saved to turn on or off
  const named = epImportFile.files.length > 0
  if (epImportFileName.hidden !== named) epImportFileName.hidden = named   // the file button says it
}

/** A refusal: in the card while it shows that part of it, else as any other. */
function showBehaviorError(text, view) {
  if (!behaviorCard?.shows(view)) { showEditError(text); return }
  requestAnimationFrame(() => behaviorCard.reveal(view === IMPORT ? epImportStatus : epBehaviorStatus))   // once it is written
}

/**
 * object-sections OS-D6 — would the panel's Move to list have anything in it?
 * Asked every few frames, so it is worked out again only when the list's key
 * changes, and without making the list (N-1).
 */
let haloAddTo = { key: null, can: false }
function haloCanAddTo() {
  if (!haloUsable(epMoveTo) || movableProblem(selected)) return false
  const key = moveListKey()
  if (haloAddTo.key !== key) haloAddTo = { key, can: hasMoveTarget(selected, client.som, groupRules()) }
  return haloAddTo.can
}

/**
 * OS-D6 — what Add to offers: the panel's own Move to list, built afresh (its
 * key doesn't see a group being hidden or turned), with its words for what was
 * left out. `value` is the group's node, or null for the top level.
 */
function haloChoices(id, node) {
  if (WORLD_EDIT_IDS.has(id)) return addChoices(id)   // §22: the planet's halo
  if (id === 'choose-clip') {
    // OS-L4 — the panel's own list, and which one it shows; a clip id is text
    const a = node === selected ? animationControls?.offered() : null
    if (!a?.clips.length) return { note: 'Its clips aren’t there just now. Try again in a moment.', choices: [] }
    return { note: a.state === 'clip-missing' ? a.text : '', choices: a.clips.map((c) => ({ value: c, label: c, current: c === a.clip })) }
  }
  if (id === 'behavior-remove') {
    if (!haloBehavior(node)?.has) return { note: 'It has no behaviour any more.', choices: [] }
    return { note: 'Undo can’t bring it back. Turn off keeps it for later.', choices: [{ value: behaviorKey(node), label: 'Remove it', danger: true }] }
  }
  if (id !== 'add-to' || node !== selected || !haloUsable(epMoveTo)) return { note: 'Not possible just now. Try again in a moment.', choices: [] }
  buildMoveOptions()
  const choices = moveOptions.map((o) => (o.node
    ? { value: o.node, label: shownText(o.node.name), path: o.node.parent ? shownText(breadcrumbText(o.node.parent)) : '' }
    : { value: null, label: 'No group (top level)', out: true }))
  const skipped = epMoveNote.style.display === 'none' ? '' : epMoveNote.textContent
  return { note: choices.length ? skipped : skipped || 'No group here can take it.', choices }
}

/**
 * R24 — the stored geometry's bounds, as the SERVER measures them: an external
 * model copied into this page's SOM is skipped (the fresh check's M-2).
 */
function storedBounds(node) {
  return worldBounds(node, { isExternal: (n) => client.som?.isExternalNode?.(n) === true })
}

/**
 * R19, R24 — is it out of reach, or does it look small, from your avatar? The
 * SAME rule and the same stored bounds as the server's step 8, so Go near is
 * offered exactly when a tap would be refused (or the object looks small).
 */
function haloReach(node) {
  const a = avatar?.localNode
  if (!a?.translation || !node) return null
  const p = worldPosition(a)
  // §13.3 (Duet's S-2): reach is the behaviour node's, as the server measures it
  const target = activateClickTarget(node) ?? node
  const box = storedBounds(target)
  const inReach = withinActivateReach(p, worldPosition(target), box)
  // looks small: measured on what is drawn (a Model's geometry included)
  const obj = sceneGroup ? findNodeObject(sceneGroup, node.name) : null
  const sphere = obj ? haloSphere(obj) : null
  const c = sphere?.center
  const d = c ? Math.hypot(c.x - p[0], c.y - p[1], c.z - p[2]) : 0
  const small = !!sphere && d > 0 && sphere.radius / d < ACTIVATE_LOOKS_SMALL
  return { inReach, small }
}
function haloSphere(obj) {
  obj.updateWorldMatrix(true, true)
  const box = new THREE.Box3().setFromObject(obj)
  if (box.isEmpty()) return null
  return box.getBoundingSphere(new THREE.Sphere())
}

/**
 * R19 — Go near: about 2 m from the side facing you, or far enough to fit the
 * view, and always within the reach the SERVER measures (the fresh check's
 * N-1): aimed at the stored geometry's centre (or the origin, with none), with
 * the height difference counted, so a tap works afterwards.
 */
function haloGoNear(node) {
  const a = avatar?.localNode
  const obj = sceneGroup ? findNodeObject(sceneGroup, node.name) : null
  if (!a?.translation || !obj) return
  // §22 — an empty group has no size: where it is
  const drawn = haloSphere(obj) ?? (isBareNode(node) ? new THREE.Sphere(obj.getWorldPosition(new THREE.Vector3()), 0.15) : null)
  if (!drawn) return
  if (nav.mode === 'ORBIT') nav.setMode('WALK')
  // R19 — framed from the part the halo is on; §13.3 (Duet's S-2, the fresh
  // check's S-4): landed within the BEHAVIOUR node's reach, as the server
  // measures it, without framing from the group's centre
  const stored = boundsSphere(storedBounds(node))
  const aim = stored ? stored.center : worldPosition(node)
  const reach = stored ? activateReachOf(stored.radius) : 10
  const target = activateClickTarget(node) ?? node
  const targetBox = storedBounds(target)
  const targetOrigin = worldPosition(target)
  const c = drawn.center, p = a.translation
  const cam = stage.camera
  const half = ((cam.fov || 60) * Math.PI / 180) / 2
  const wanted = Math.max(drawn.radius + 2, (drawn.radius / Math.sin(half)) * 1.1, 1.5)
  const { at } = goNearSpot({ avatar: p, aim, reach, wanted, within: (q) => withinActivateReach(q, targetOrigin, targetBox) })
  const [nx, ny, nz] = at
  // aim the pitch from the real camera (third person sits behind and above)
  const camPos = cam.getWorldPosition(new THREE.Vector3())
  const yaw = Math.atan2(-(c.x - nx), -(c.z - nz))
  const t = yaw - nav.yaw, cs = Math.cos(t), sn = Math.sin(t)
  const ox = camPos.x - p[0], oy = camPos.y - p[1], oz = camPos.z - p[2]
  const camX = nx + ox * cs + oz * sn, camZ = nz - ox * sn + oz * cs, camY = ny + oy
  a.translation = [nx, ny, nz]
  nav.yaw = yaw
  nav.pitch = Math.max(-1.2, Math.min(1.2, Math.atan2(c.y - camY, Math.hypot(c.x - camX, c.z - camZ))))
}

/** §4 — every verb is the page's own (R6). `point` is in view px, or null. */
function haloRun(id, node, point, choice) {
  const press = (el) => { if (haloUsable(el)) el.click() }
  if (WORLD_EDIT_IDS.has(id)) { addRun(id, choice); return }   // §22
  switch (id) {
    case 'move': case 'rotate': case 'scale': {
      handlesHeld = false
      numberBoxWanted = true   // object-sections OS-D5
      epModes?.querySelector(`button[data-mode="${{ move: 'translate', rotate: 'rotate', scale: 'scale' }[id]}"]`)?.click()
      syncGizmoEnabled()
      return
    }
    case 'duplicate': return press(epDuplicate)
    case 'copy': return press(modes.inspect ? ipCopy : epCopy)
    case 'group': return press(epGroup)
    case 'ungroup': return press(epUngroup)
    case 'add-to': {
      // OS-D6 — the panel's own Move to: its checks, its question, its one Undo step
      if (node !== selected || !haloUsable(epMoveTo)) { showEditError('Not possible just now. Try again in a moment.'); return }
      buildMoveOptions()
      const i = moveOptions.findIndex((o) => o.node === choice)
      if (i < 0) {   // it went, or was hidden, while the list was open (S-2)
        showEditError(choice && client.som?.getNodeByName(choice.name) !== choice ? 'That group is gone. Pick another.' : 'It can’t go there any more. Pick another.')
        return
      }
      epMoveTo.value = String(i)
      epMoveTo.dispatchEvent(new Event('change'))
      return
    }
    case 'play': case 'stop': case 'loop': case 'choose-clip': {
      // OS-L4, OS4 — the panel's own controls: one write at a time, its errors
      const a = node === selected ? animationControls?.offered() : null
      if (!a || a.waiting) { showEditError('Not possible just now. Try again in a moment.'); return }
      // Duet's N-3: `choice` is what Loop's button showed. Where another owner
      // has just changed it, the tap does nothing and the ring shows how it is
      if (id === 'play') { if (a.playEnabled) animationControls.play() }
      else if (id === 'stop') { if (a.stopEnabled) animationControls.stop() }
      else if (id === 'loop') { if (a.loop === choice) animationControls.setLoop(!a.loop) }
      else if (!a.clips.includes(choice)) showEditError('That clip is gone. Pick another.')
      else if (choice !== a.clip) animationControls.change(choice)
      return
    }
    case 'behavior-on': case 'behavior-off': case 'behavior-remove': {
      // OS-L3, OS4 — the panel's own Enabled (with its question) and Remove
      const b = haloBehavior(node)
      if (!b || b.waiting) { showEditError('Not possible just now. Try again in a moment.'); return }
      clearEditError()
      if (id === 'behavior-remove') {
        if (b.has && behaviorKey(node) !== choice) showEditError('Its behaviour has just changed, so it wasn’t removed. Look again first.')
        else if (b.has) behaviorForm.remove()
      } else if (b.has && b.enabled !== (id === 'behavior-on')) {
        behaviorForm.turn(id === 'behavior-on')
        // Duet's N-4 — "no" to the panel's question: its status line is out of sight
        if (behaviorForm.state.status === ENABLE_DECLINED) haloMessage?.show('Left off.')
      }
      return
    }
    case 'behavior-add': case 'behavior-settings': return openBehaviorCard()
    case 'behavior-import': return openBehaviorCard(IMPORT)
    case 'destination': return openDestinationCard(node)
    case 'edit-note': return openNoteCard(node)
    case 'view-large':
      if (modes.edit && editAuto) tapAway(null)   // Edit that a hold turned on ends: looking isn't editing
      return openLarge(node)
    case 'opens-large': {
      // `choice` is what the button showed: if another owner has just changed it, the tap does nothing
      const now = opensLarge(node)
      if (!modes.edit || node !== selected || now === null || undo.destinationPending()) { showEditError('Not possible just now. Try again in a moment.'); return }
      if (now !== choice) return
      clearEditError()
      try {
        opensSeq = client.sendField(node.name, opensField(node), !now)
        undo.registerOpens(opensSeq, { node, to: !now })
      } catch (err) { showEditError(`Couldn’t change it: ${err.message}`) }
      refreshEditActions()
      return
    }
    case 'hide': case 'show': {
      if (epVisible && haloUsable(epVisible) && epVisible.checked !== (id === 'show')) epVisible.click()
      return
    }
    case 'delete': return press(epDelete)
    case 'go-in': {
      // what a double-click does: one level deeper, at the point it was opened
      const b = viewportEl.getBoundingClientRect()
      const at = point ?? { x: b.width / 2, y: b.height / 2 }
      const ev = { clientX: b.left + at.x, clientY: b.top + at.y, altKey: false, detail: 2 }
      const current = modes.edit ? selected : inspected
      let part = pickEditTarget(ev, { includeHidden: modes.edit, current })?.node ?? null
      if (!part || part === node) part = node.children?.[0] ?? null
      if (!part) return
      if (modes.edit) selectForEdit(part)
      else inspectSelect(part)
      return
    }
    case 'go-out': {
      // what Escape does: the parent (selection-parts T15)
      const up = escapeTarget(node, { isDuplicatedName }).node
      if (!up) return
      if (modes.edit) selectForEdit(up)
      else inspectSelect(up)
      return
    }
    case 'use': {
      const target = activateClickTarget(node)
      if (!target) return
      const avatarNode = avatar?.localNode ?? null
      performActivateClick({
        hit: node, target,
        isHost: client.scriptHost?.active === true,
        runner, client, avatarNode,
        avatarPosition: avatarNode ? worldPosition(avatarNode) : undefined,
        targetPosition: worldPosition(target),
        targetBox: storedBounds(target),
        notice: activateNotice,
      })
      return
    }
    case 'near': return haloGoNear(node)
    case 'about': return
    case 'rename': return openRenameCard(node)
  }
}

/**
 * R16 — while a ring is open, and after it until About… asks for it or the mode
 * ends, Inspect's panel is out of sight (on a phone it would cover the view).
 * object-sections §33 — the Edit panel always is, with the halos: everything in it
 * has another home. It stays in the document: its controls are what the halos press.
 */
var haloHiddenPanels = new Set()   // var: setEditMode may run before this line
function haloOpenChange(open, { showPanel = false } = {}) {
  if (open) {
    closeViewCards()
    hideHaloPanels()
    return
  }
  if (showPanel) haloShowPanels()
}
/** OS-L5 — one thing over the view at a time: a ring, or a corner's halo (Duet's N-3), and no card. */
function closeViewCards() {
  destinationCard?.close()
  noteCard?.close()
  behaviorCard?.close()
  renameCard?.close()
  modelGate.closeCurrent()   // §22 — the add card with it
  addCard?.sync()
}
function hideHaloPanels() {
  for (const p of [editPanel, inspectPanel]) if (p) { p.style.visibility = 'hidden'; haloHiddenPanels.add(p) }
}
function haloShowPanels() {
  for (const p of [...haloHiddenPanels]) {
    if (HALOS_ON && p === editPanel) continue
    p.style.visibility = ''
    haloHiddenPanels.delete(p)
  }
  syncNumberBox()   // object-sections OS-L7 — the panel has the same numbers
}

if (HALOS_ON) {
  hideHaloPanels(); haloShowPanels()   // §33: the Edit panel is never in sight
  halos = createHaloView({
    viewport: viewportEl,
    getState: haloState,
    onHome: goHome,
    onCommons: goCommons,
    onDone: (kind) => { if (kind === 'edit') setEditMode(false); else setInspectMode(false) },
    // edit-mode EM7 — as adding does: Paste turns Edit on by itself
    canPaste: () => !!epPaste && !!clipboard && canAddHere() && !editDispatchBlocked(),
    onPaste: () => {
      if (!modes.edit) setEditMode(true, { auto: true })
      epPaste?.click()
    },
    onOpenSheet: (id) => { if (id === 'worlds' || id === 'visibility') refreshWorldsFromElsewhere() },
    onRename: renameWorld,
    // object-sections §22 — Add and the sky open over the arc, by the object halo's own code
    onOpen: () => closeViewCards(),
    onClose: () => objectHalo?.cornerClosed(),
    onArcDrawn: (arc) => objectHalo?.cornerDrawn(arc),
    onGroupItem: (button, item) => objectHalo?.setItem(button, item),
    onOpenOver: (button, item) => objectHalo?.openOver(button, item),
  })
  // A list drawn before the view existed put its switch and Delete in the row.
  if (wbWorlds.length) renderWorldList(wbWorlds)
  // object-sections OS-D5, OS-L7 — the number box
  numberBox = createNumberBox({
    parent: viewportEl,
    pageScale,
    onKey: onEditFieldKey,
    onCommit: (field) => commitVectorField(field, numberBox),
    onLeave: () => refreshNumberBox(),
    onSnap: (on) => { snapBoxFor(gizmo.mode).checked = on; applySnaps() },
    onSpace: (space) => { if (gizmo.space !== space) epSpaceBtn.click() },
    onClose: () => { numberBoxWanted = false; syncNumberBox() },
  })
  haloMessage = createHaloMessage({
    parent: document.body, pageScale,
    view: () => { const r = viewportEl.getBoundingClientRect(), v = visibleView(); return { ...v, x: v.x + r.left, y: v.y + r.top } },
  })
  // object-sections OS-L5 — where a teleporter goes
  destinationCard = createDestinationCard({
    elements: destinationCardElements(viewportEl),
    deps: {
      listWorlds: listTeleporterWorlds,
      isValidDestination,
      resolveDestination: (dest) => resolveWorldAddress(dest, currentWorldUrl),
      worldKey: (dest) => worldAddressKey(dest, currentWorldUrl),
      onResize: () => placeDestinationCard({ viewChanged: true }),
      focusBack: () => canvas.focus?.({ preventScroll: true }),   // as a crumb's click: the keys go to the view
      labelFor: (dest) => truncateMiddle(teleporterLabel(dest, currentWorldUrl)),
      showError: (text) => showEditError(text),
      pageScale,
    },
  })
  window.__destinationCard = destinationCard   // for the harness checks
  // pictures-notes — a note's words
  noteCard = createNoteCard({
    elements: noteCardElements(viewportEl),
    deps: {
      pageScale,
      focusBack: () => canvas.focus?.({ preventScroll: true }),
      onResize: () => placeNoteCard({ viewChanged: true }),
      showError: (text) => showEditError(text),
    },
  })
  // object-sections §22 — the New model form and the Library, out of the Edit panel
  addCard = createAddCard({
    elements: addCardElements(viewportEl),
    forms: {
      model: { title: 'Upload', element: modelFormEls.form, isOpen: () => modelForm.isOpen(), close: () => modelForm.close(), busy: () => modelForm.seq !== null },
      library: { title: 'Library', element: libraryGridEl, isOpen: () => libraryGrid.isOpen(), close: () => libraryGrid.close() },
    },
    deps: {
      pageScale,
      focusBack: () => canvas.focus?.({ preventScroll: true }),
      onOpen: () => { destinationCard.close(); noteCard.close(); addCardOpened(); placeAddCard({ viewChanged: true }) },
    },
  })
  // its height follows what it says (a checked model, the tiles' pictures)
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => placeAddCard({ viewChanged: true })).observe(document.querySelector('#add-card .ac-body'))
  // object-sections §33 — Rename…
  renameCard = createRenameCard({
    elements: renameCardElements(viewportEl),
    deps: {
      pageScale,
      focusBack: () => canvas.focus?.({ preventScroll: true }),
      onResize: () => placeRenameCard({ viewChanged: true }),
      send: (node, name) => (modes.edit && node === selected ? sendRename(node, name) : {}),
    },
  })
  // object-sections §30 — Behaviour, out of the Edit panel
  behaviorCard = createBehaviorCard({
    elements: addCardElements(viewportEl, { id: 'behavior-card', titleId: 'bc-title' }),
    section: [
      epBehaviorRow, epImportPanel, epBehaviorParams, epBehaviorHint, epBehaviorActions, epBehaviorStatus,
      epBehaviorLines, epBehaviorNotes, epBehaviorNote, epHostStatus, epBehaviorLog,
    ],
    focus: { [SETTINGS]: epBehaviorTemplate, [IMPORT]: epImportFile },
    deps: {
      importing: () => importPanel.openState,
      pageScale,
      focusBack: () => canvas.focus?.({ preventScroll: true }),
      onShow: () => placeBehaviorCard({ viewChanged: true }),
    },
  })
  epImportClose.textContent = epImportClose.title = 'Cancel'
  epImportClose.classList.remove('ep-danger')
  epImportClose.addEventListener('click', () => behaviorCard.importCancelled())   // after the importer's own
  epImportOpen.addEventListener('click', () => openBehaviorCard(IMPORT))
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => placeBehaviorCard({ viewChanged: true })).observe(document.querySelector('#behavior-card .ac-body'))
  // a press on the view is yours: a ring doesn't open under it
  canvas.addEventListener('pointerdown', () => { ringWanted = null }, true)
  // nor under one that began before it (a finger looking round, the stick) (§29, N-3)
  window.addEventListener('pointerdown', (e) => { if (e.isPrimary) pressing.clear(); pressing.add(e.pointerId) }, true)
  for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, (e) => pressing.delete(e.pointerId), true)
  window.addEventListener('blur', () => pressing.clear())
  // S-3 — a phone's keyboard, a turn, a page zoom or its pan
  const viewChanged = () => {
    placeNumberBox({ viewChanged: true })
    placeDestinationCard({ viewChanged: true })
    placeAddCard({ viewChanged: true })
    placeNoteCard({ viewChanged: true })
    placeBehaviorCard({ viewChanged: true })
    placeRenameCard({ viewChanged: true })
  }
  window.addEventListener('resize', viewChanged)
  for (const type of ['resize', 'scroll']) window.visualViewport?.addEventListener(type, viewChanged)
  window.__halos = halos   // for the harness checks, like window.atriumClient
  // halos-2 §6.1 (the operator) — the planet's padlock was stale until Public
  // and Delete opened: opening the world halo fetches the saved worlds too
  document.getElementById('halo-planet')?.addEventListener('click', () => {
    if (halos.isOpen()) refreshWorldsFromElsewhere()
  })
  // halos-2 — the object halo and every item's halo (PREBRIEF-halos-2.md)
  objectHalo = createObjectHalo({
    THREE, viewportEl, canvas,
    camera: () => stage.camera,
    pick: (x, y) => pickEditTarget({ clientX: x, clientY: y, altKey: false, detail: 1 },
      { includeHidden: modes.edit, current: modes.edit ? selected : null })?.node ?? null,
    objectFor: (n) => (sceneGroup ? findNodeObject(sceneGroup, n.name) : null),
    selectForHalo: haloSelect,
    stateFor: haloObjectState,
    reachFor: haloReach,
    run: haloRun,
    choicesFor: haloChoices,
    currentSelection: () => (modes.edit ? selected : modes.inspect ? inspected : null),
    closeCornerHalo: () => halos.close(),
    cornerHaloOpen: () => halos.isOpen(),
    cornerItems: () => halos.items(),
    cornerCentre: () => halos.centre(),
    isBare: (n) => isBareNode(n),
    onHandle: () => !!gizmo?.dragging,
    resetTouch,
    pageScale,
    touchSlop: touchSlopPx,
    clickSlop: CLICK_SLOP_PX,
    setOutlineHidden: (hidden) => { outlineThick?.setHidden(hidden); inspectOutlineThick?.setHidden(hidden) },
    canRename: () => !!epName && !epName.disabled,
    aboutFor: aboutObject,
    onOpenChange: haloOpenChange,
    onTapAway: (e) => { if (modes.edit && editAuto) tapAway(e) },   // edit-mode EM2
    // §13.2 — the object's own shape stays bright; the outline over the dimming
    spotlight: createHaloSpotlight({ THREE, renderer }),
    spotlightOverlays: () => [outlineThick?.lines, inspectOutlineThick?.lines].filter(Boolean),
  })
  window.__objectHalo_ = objectHalo   // for the harness checks
  // R21 — the keyboard: the context-menu key or Shift+F10 opens the selection's
  // halo (on the window: the document's three keydown listeners are pinned)
  window.addEventListener('keydown', (e) => {
    if (!(e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey))) return
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
    e.preventDefault()
    // halo-groups HG-L7 (the fresh check's S-2): on a halo item, that item's
    // own halo (a group's: its ring), not the selection's ring over again
    const item = e.target?.closest?.('.ohalo-item, .ohalo-label, .halo-item')
    if (item) { objectHalo.openHaloOf(item); return }
    objectHalo.openOnSelection()
  })
}
