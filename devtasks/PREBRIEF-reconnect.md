# Pre-brief: reconnect after a drop (round "reconnect", RC)

**Draft 0.2, 2026-12-13 ~09:10 PT: decided.** Branch `claude/reconnect`, from `main`
at `2fbe1f9` (halos-2, released). The operator chose this round next
(~08:46 PT), from `HANDOFF-halos-2.md` §5.

## 1. What's wrong
**The operator, on a phone:** leave the browser, come back, and you've been
disconnected from the world you were in.

**Why (by reading):**
- The page connects by itself only when it loads: `autoConnectToHomeWorld`
  for a signed-in user, `autoConnectToCommons` for a guest (`app.js` ~5030).
- After any drop, `client.on('disconnected')` (`app.js` ~1259) tears the
  world down, reloads it in the plain (static) view, and stops. Nothing
  reconnects.
- A phone pauses a page it isn't showing, so it stops answering the server's
  keepalive (every 30 s), and the server closes the socket
  (`session.js` keepalive, `terminate()`). The phone may also drop the socket
  itself. Either way the page, on its return, finds the socket closed, or
  still believes it's open when it isn't.

**On a laptop (the operator, ~08:48 PT: "what about laptops?"):** the
server's keepalive is a WebSocket protocol ping (`ws.ping()`,
`session.js` ~1877), which the browser answers by itself, with none of the
page's code running. So a laptop tab left in the background, even hidden,
stays connected, unlike a phone, whose whole browser is paused. A laptop
drops in other ways, and the same missing reconnect leaves it disconnected:
- **a deploy or a server restart**: every connected page drops at once (the
  commonest drop on a laptop, and nothing brings anyone back today);
- **sleep** (the lid closed): on waking, the socket is gone, or looks open
  until the network notices;
- **the network changing or dropping** (another Wi-Fi, a VPN, a hotspot).

On waking, the page may already be "in view", so no visibility change fires.
So the triggers include the network coming back (`online`) and **a wake**:
the page notices that its own timer fired far later than it should have (a
gap of, say, more than 10 s), and checks the connection as in RC-L6.

**What already exists to build on:**
- One connect path, `trackConnect` (`app.js` ~1700), with its sign-in check;
  the `som:desync` resync (`app.js` ~1473) already reconnects to
  `currentWorldUrl` through it.
- `disconnected` says why: `reason` is `'client'` (this page called
  `disconnect()`), `'closed'` (the socket closed, with its `code`), or
  `'timeout'` (the connect never opened) (`AtriumClient.js` ~800–1061).
- **Corrected (~11:15 PT):** the server does NOT replace a user's older
  session at `hello`. That was added in September
  (`TASK-reconnect-session-integrity.md`) and removed again (`ce41ccd`, "remove
  same-user eviction"), so one account can be open in two tabs. So after a
  reconnect over a connection the server hasn't yet dropped, your old avatar
  stays until the keepalive drops it (2 missed pings, up to about 90 s),
  signed in or not. Two tabs of one account don't push each other out.

## 2. The decisions
Recommendations first; the operator decides.

**RC-L1. When to reconnect.**
(a) **Recommended:** when the page comes back into view, when the network
comes back (`online`), after a wake from sleep (a laptop: its timer gap),
and after a drop while you're looking at it (a deploy, say), with
growing waits between tries (1, 2, 4, 8, 15, 30 s). Tries pause while the
page is hidden and start again when it's shown. After about 2 minutes of
failed tries in view, stop and offer a button.
(b) Only when the page comes back into view.

**RC-L2. Which drops.** **Recommended:** every drop you didn't ask for, and
none of these:
- you pressed Disconnect, loaded another world, or went home (`reason:
  'client'`);
- the server put you out on purpose: signed out elsewhere or evicted (close
  code 1008), the world full, permission refused, a stale page told to
  reload, the world gone;
- a sign-in change (the connect path's own check already cancels these).

**RC-L3. Where you land.** (a) **Recommended:** back where you were
standing, facing the same way, if that world is the same one. (b) At the
world's spawn point, as a fresh arrival does now.

**RC-L4. Your avatar's colour.** **Recommended:** keep the same colour
(today every connect picks a new random one).

**RC-L5. What you see.**
- **Recommended:** the world stays on screen in its plain view, as it does
  now after a drop. The connection chip says "Reconnecting…".
- When the tries stop: "Disconnected", with a Reconnect button.
- No notice when it comes back, other than the chip.

**RC-L6. A connection that only looks alive.** **Recommended:** when the
page comes back into view, or wakes, while it believes it's connected, it
sends a ping.
With no answer within 5 s, the connection is treated as dropped (closed and
reconnected), as in RC-L1.

**RC-L8. The same world, every time (the operator, ~08:52 PT).** Today,
reconnecting after a drop lands you at home (signed in) or the commons (a
guest), not in the world you were in. Two ways that happens:
- **The phone reloaded the page.** A phone often throws away a page it hasn't
  shown for a while and loads it afresh when you come back. A fresh page runs
  the load-time auto-connect, which goes home or to the commons, since the
  page doesn't remember where it was.
- **Reconnecting by hand.** The planet's Go to (Home, the commons) and a page
  reload both go to a start world, not the last one.

**Recommended:**
- The automatic reconnect (RC1) always goes back to the world you were in,
  and so does the Reconnect button (RC-L5).
- The tab remembers the world it's in (`sessionStorage`: this tab only; it
  survives a reload or a phone throwing the page away, and a new tab still
  starts at home). On load, a remembered world is connected to instead of
  home or the commons (decided: no time limit). Anything else (no memory, a
  world that refuses you) falls back to today's start.
- A deliberate Disconnect forgets it, so a reload after that starts as today.

**RC-L7. No sketch.** **Recommended:** skip the throwaway sketch: there is
almost nothing to look at. Build, check in the browser (a drop forced by the
harness, a hidden page, the network switched off and on), then the fresh
check and DEV as usual.

### Decided (the operator, ~09:09 PT)
All eight as recommended, with one change to RC-L8: **no time limit**. The
tab remembers its world for as long as it stays open (the operator asked why
30 minutes; there was no strong reason, and `sessionStorage` already ends
with the tab). A world that refuses you still falls back to today's start.

**For later (noted, not this round):** the world in the page's address, so a
reload, Back, a bookmark or a shared link all go to it.

## 3. What doesn't change
- An Edit session ends with the drop, and an edit in flight resolves as
  unknown, as today (A3). Reconnecting doesn't reopen Edit mode.
- A deliberate Disconnect stays disconnected.
- The protocol and the server: nothing changes (the page only).

## 4. Rules (to be firmed up once the decisions are made)
- **RC1** A drop you didn't ask for (RC-L2) starts reconnecting to the same
  world URL through `trackConnect`, never another path.
- **RC2** Tries back off (RC-L1), only while the page is in view, and stop
  after about 2 minutes. Any connect you make yourself, or a drop on purpose,
  cancels them.
- **RC3** On the page's return, a connection that seems open is checked with a
  ping (RC-L6).
- **RC4** Landing and colour as RC-L3 and RC-L4.
- **RC5** The chip shows Reconnecting… and Disconnected with a Reconnect
  button (RC-L5).
- **RC5a** The tab remembers its world (and where you stood) while it is
  open, and a load goes back to it (RC-L8).
- **RC6** The rules live in a small module with no page in it
  (`reconnect.js`), tested with a fake clock, a fake client and fake page
  events; `app.js` only wires it.

## 5. As built (2026-12-13 ~10:30 PT)
- **`apps/client/src/reconnect.js`** (new): the rules RC1–RC6, with no page in
  it: `createReconnector`, `classifyDrop`, `isRefusal`, `tabMemory`,
  `keepAvatarColour`. Tried with a fake clock, page and connect path
  (`tests/reconnect.test.js`, 18 tests).
- **`AtriumClient.probe(ms)`** (new): a ping; true as soon as any message
  arrives, false after `ms` or with no open connection; it closes nothing
  (`packages/client/tests/probe.test.js`, against a real socket server).
- **`app.js`** wiring: the client's `connecting`, `session:ready` and
  `disconnected`; `visibilitychange`, `online`, `offline`; a 2 s tick (a wake,
  and the pose saved). The tries go through `trackConnect` (now eleven connect
  sites; `signin-sync.test.js` counts them and tests the two new ones). A
  load resumes the remembered world before home or the commons
  (`resumeRememberedWorld`); `?connect=manual` keeps its plain start. Every
  connect's avatar keeps the tab's colour (`avatarDescriptor()`).
- **Landing (RC-L3):** the avatar is sent at the remembered position (its
  descriptor's `translation`); the facing is restored when it is ready. A pad
  under you doesn't fire: pads start disarmed until you step off.
- **What you see (RC-L5):** the dot and "Reconnecting…" while it tries; when
  it stops, a bar, "Disconnected" (with the server's reason when it refused)
  and a Reconnect button (`#reconnect-bar`).
- **Found on the way:** after any drop the page reloads the world's plain
  view, and offline that load failed as an unhandled page error (which DEV's
  check would count). It is now caught and logged.
- **Each failed try** tears the world down and shows its plain view again,
  as a failed Connect always has. Up to 8 tries in 2 minutes; noted for the
  operator to judge on DEV.

**Checks:** the app suite 2,031 (1 skipped); `@atrium/client` 775; browser
`reconnect/rc.py` at desktop and phone (a socket closed under the page, hidden,
offline, a dead-looking connection, a wake, Disconnect, a reload that resumes),
all pass; `h2.py`, `s13.py`, `fixes.py`, `touch-nav/tn.py` (58), halos-1's
`h1.py` (74, desktop and phone) and `signin-sync` `c.py` (22) and `c4b.py`
pass. Nothing on the server changed.

## 6. The fresh check (Claude Duet, ~10:19 PT), what is done
At `2489159`: 2 must-fix, 6 should-fix, 7 nits (`REVIEW-reconnect-duet.md`).

| ID | Done |
| --- | --- |
| M-1 | A probe acts only on a plain false, and only if nothing has connected since it went out (`gen`); `probe()` answers null, not false, when its connection was replaced. |
| M-2 | Any connect that isn't our own try, to another address, ends our claim on the world we were in: its failure is no drop of it. The same address (a resync) still retries. |
| S-1 | The connect path tells the page at once, before the sign-in check (`onStart`), and every connect but a try stops the tries; a try is asked again after the check (`isCurrent`). Opening a file or loading a world stops them too. |
| S-2 | A return (in view, online, awake) starts tries only in view and online; a gap while hidden can still probe an open-looking connection. |
| S-3 | The wake is measured on the wall clock (`Date.now`), which counts a laptop's sleep; a clock set back no longer stalls the pose's save. **To check on DEV: a real lid close.** |
| S-4 | A 1008 forgets the world too, and signing out here forgets it at once. |
| S-5 | A refusal shows the server's own words when there's no known reason; a page older than the server gets Reload, not Reconnect. |
| S-6 | The probe answers only on the pong to its own ping. |
| N-1 | Each wait is spread over half to all of its step. |
| N-2 | After a refusal, only the button tries again (not every return). |
| N-3 | While it tries, the bar says "Reconnecting…" with Stop (in place of the plain line). |
| N-4 | The remembered facing goes only with the connect it was set for. |
| N-6 | `probe()` moved above `disconnect()`'s comment. |
| N-7 | Only the server's refusal codes end the tries; a socket error's code is the network. |
| N-5 | Accepted for now: each failed try reloads the world's plain view (its file usually comes from the browser's cache). |

**Checks after the fixes:** the app suite 2,042 (1 skipped), `@atrium/client`
777; `reconnect/rc.py` (now also a failed Connect elsewhere, and Stop) at
desktop and phone; `h2.py`, `s13.py`, `fixes.py`, `touch-nav/tn.py` (58),
`h1.py` (74) and `signin-sync/c.py` (22): all pass.

## 7. DEV accepted (the operator, 2026-12-13 ~13:15 PT)
`258b34e` on DEV, healthy. The operator: the automatic reconnect works; a
laptop's lid closed and opened reconnects by itself (S-3's hand check); a
reloaded phone tab lands back in the same world. MAIN and then PROD get
`258b34e`; notes after it stay on the branch.
