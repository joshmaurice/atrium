<!-- Claude Duet's fresh check of the reconnect round, exported from https://claude.ai/artifact/DsYsKoq1XQ9qmEcDgn1qXR on 2026-12-13. What was done with it: PREBRIEF-reconnect.md §6. -->

# Fresh check: the reconnect round at 2489159

Dec 13, 2026 · @Josh Maurice

Two must-fix, six should-fix and seven nits. The rules module is small and clear, and its 18 tests pass, but two rules misfire on the very paths the round is for: a probe's late "no answer" tears down the connection that just came back, and a failed teleport or Connect is taken for a drop of the world you left. Reviewed `git diff 2fbe1f9 2489159` on `claude/reconnect`; nothing was changed anywhere.

## What was run

| Check | Result |
| --- | --- |
| `apps/client/tests/reconnect.test.js` at the pin | 18 pass |
| Nine probes of `reconnect.js` with a fake clock, page and connect path (Node 22, no installs) | Each finding marked "run" below reproduced |
| App suite (2,031), `@atrium/client` (775, with `probe.test.js`), `signin-sync.test.js` | Not run: they need `pnpm install` (ws, glTF-Transform, the workspace packages) |
| Browser check `reconnect/rc.py` | Not run: needs the harness and a browser |

Everything else is by reading.

## Must-fix

### M-1 A probe's late "no" replaces the connection that just came back

- **Where:** `reconnect.js:149–158` (`check`), with `AtriumClient.js:1019–1037` (`probe`) and `:853–857`.
- **Scenario:** a phone comes back into view, or a laptop's network returns, while the page still thinks it's connected, so it probes. The probe's ping meets a socket the server already closed, and the close event follows a moment later: a drop, and the 1 s try reconnects. The probe's 5 s timer is still running on the old record. At 5 s it answers false, `check()` sees connected and ready (the new session) and calls `restart()`, so the fresh world is torn down and connected again. The same happens when a teleport, Go home, the `som:desync` resync or the sign-in reconnect replaces the connection within 5 s of a probe: the new world is reconnected for nothing.
- **How confirmed:** run. Probe at 0, drop at 100 ms, connect at 1,100 ms, a second connect at 5,000 ms. With a teleport at 500 ms, a reconnect of the new world at 5,000 ms. `rc.py` fakes `probe()` as false, so it never meets this order.
- **Fix:** note `gen` when the probe starts and ignore its answer if `gen` has changed (every try and `connected()` bump it). Better still, have `probe()` settle at once as "replaced", not false, when its record closes or is replaced. Test: probe, drop, reconnect, advance past 5 s: one connect.

### M-2 A failed teleport or Connect is taken for a drop of the world you left

- **Where:** `reconnect.js:186–202` (`dropped`) and `:242–245` (`connecting`); the page's teleport `onError` (`app.js:821`), `handleConnect` (`app.js:1812`), `showFailureWithGoBack` (`app.js:1984`).
- **Scenario:** in world A you take a teleport, press Connect for another address, or Go to another world, and B can't be reached (the network, a timeout, or WORLD\_FULL, which closes with no code). `client.connect(B)` replaces A without a `disconnected`, and `connecting(B)` leaves `ready` true while idle. B's failure then reaches `dropped()` as a drop of A. One second later the page reconnects to A, the `connecting` handler hides the failure panel (`app.js:1265`), and you're back in A beside the pad you left from. The panel's reason and its Go back show for about a second. Refusals that close with 1008 (WORLD\_UNAVAILABLE) are not affected.
- **How confirmed:** run. B failing with 1006, a timeout or 1005 each gave a try at A. The test "another connect ends the tries" (`reconnect.test.js:219`) starts from a drop, not from connected.
- **Fix:** in `connecting(wsUrl)`, when it isn't our own try, set `ready = false` (keep it only for the same address, so a failed `som:desync` resync still retries). Test: `connected(A)`, `connecting(B)`, `dropped({reason:'closed'})`: no tries.

## Should-fix

### S-1 Your own connect, or a file you open, can lose to a pending try

- **Where:** `reconnect.js:242–251` (`connecting`, `stop`); every `trackConnect` site; the file drop (`app.js:1622`) and Load (`app.js:1769`).
- **Scenario (a):** "Reconnecting…" is waiting and you press Connect or Go to for B. `trackConnect` awaits the sign-in check (`me()`, up to 3 s) before `client.connect`, so the reconnector still believes it's waiting. If its timer fires in that window, both connects wait on the same check; yours runs first, then the try's `client.connect(A)` supersedes it. You end in A, and your connect resolves "superseded", so nothing says why.
- **Scenario (b):** while it waits you drop a file or press Load. `loadWorld` emits none of the events the reconnector hears, so the next try connects to A and replaces the file.
- **How confirmed:** run. Connect to B pressed at 900 ms, the try at 1,000 ms, the check answering at 1,100 ms: ended in A, your connect "superseded". With a file opened while waiting, the try still went at 1,000 ms.
- **Fix:** `reconnector.stop()` exists and nothing calls it. Call it synchronously at every connect site other than the reconnector's own, before the guard, and when a file or static world opens. For safety, let the connect path ask the reconnector's try whether it's still wanted after the guard.

### S-2 Tries run while hidden or offline, and never give up there

- **Where:** `reconnect.js:161–164` (`cameBack`) and `:213–218` (`tick`).
- **Scenario:** a laptop tab hidden for more than about 5 minutes has its timers throttled to roughly once a minute (Chrome's intensive throttling), so every tick looks like a wake. `cameBack()` restarts from paused with no visibility or online check: one try a minute while hidden, the give-up count reset each time, for as long as the tab stays hidden. A tick gap while offline also tries. RC2 says only in view and online.
- **How confirmed:** run. 10 tries in 10 simulated minutes hidden; 1 try after a gap while offline.
- **Fix:** in `cameBack()`, restart only when `isVisible()` and `isOnline()`, and otherwise stay paused. A gap while hidden can still probe a connection that looks open.

### S-3 The wake check may never see a laptop's sleep

- **Where:** `app.js:5116` (`now: () => performance.now()`), `reconnect.js:213–218`.
- **Scenario:** `performance.now()` is a monotonic clock, and on macOS and Linux browsers it commonly doesn't advance during system sleep. The first tick after waking then shows a 2 s gap, the wake trigger doesn't fire, and recovery waits for `online` or the client's own 30 s ping. `rc.py` fakes the skew inside `performance.now`, so it can't tell.
- **How confirmed:** by reading and known platform behaviour; not tried on a real laptop.
- **Fix:** measure the tick gap with `Date.now()`, which counts sleep (a clock change only costs one extra probe), and check it on DEV with a real lid close.

### S-4 Signing out here, or being put out, leaves the world remembered

- **Where:** `reconnect.js:198` (a refusal keeps the address and pose); `app.js:4407–4416` (logout); `http-routes.js:534` (the server closes the sockets before it answers).
- **Scenario:** on logout the server closes this tab's sockets with SIGNED\_OUT and 1008 before it answers the POST. If the close lands first, `dropped()` calls it refused and keeps the world and pose; the later `client.disconnect()` finds no record and emits nothing, so the forget never runs. A reload as a guest then goes back to the signed-in user's last world, if public, at their pose, instead of the commons. Being signed out in another tab, or evicted by WORLD\_NOW\_PRIVATE, also keeps it (the reload then makes a refused try first). `classifyDrop`'s comment lists sign-out as `client`, which it often won't be.
- **How confirmed:** run for the memory (a 1008 left the address stored); the close-versus-response order by reading.
- **Fix:** forget the world on 1008 too, and have the logout handler forget it explicitly.

### S-5 "Reload the page" arrives as a bare "Disconnected" with a Reconnect button that can't work

- **Where:** `reconnect.js:134` (keeps only `err.code`); `app.js:5140`; `codeToReason` in `teleport-failure.js`.
- **Scenario:** after a deploy that raises the server's capability level, a page that reconnects is refused at hello with PERMISSION\_DENIED, "this page is older than the server: reload it". `codeToReason` has no line for PERMISSION\_DENIED, so the bar reads "Disconnected" and offers Reconnect, which fails the same way. A deploy is the commonest laptop drop.
- **How confirmed:** by reading (`session.js:221` and `:850–853`).
- **Fix:** keep `err.message` with the code and show it when `codeToReason` has nothing; for the stale-page refusal, offer Reload in place of Reconnect.

### S-6 The probe counts any message, even one that may have been queued before it

- **Where:** `AtriumClient.js:853–857`.
- **Scenario:** the server sends a tick every 5 s. A paused phone can hold ticks received before the server dropped it; if they're delivered after the `visibilitychange` that sent the probe, they answer true for a dead socket. If the close never reaches the phone (its network changed), the page stays "connected" to nothing until TCP gives up on a later ping.
- **How confirmed:** by reading; the event order on resume wasn't checked in a browser.
- **Fix:** answer on the `pong` to the probe's own ping (its `clientTime`), which the server sends at once; a slow but live link still answers within 5 s.

## Nits

- **N-1** No randomness in the waits (`reconnect.js:25`). After a deploy every page tries at 1, 3, 7 and 15 s together, each with a `me()` call, an upgrade and a full `som-dump`. Fine at today's numbers; jitter (each wait × 0.5–1.0) is one line.
- **N-2** A refusal's gave-up restarts on every return to view, wake or `online` (`reconnect.js:163`), so a deleted or private world is tried and refused each time you switch back (run). WORLD\_FULL, which can clear, stops at the first refusal.
- **N-3** There's no way to stop the tries: Disconnect is hidden unless connected (`app.js:996`) and does nothing then (`app.js:1850`). Offer Stop beside "Reconnecting…".
- **N-4** `pendingPose` (`app.js:5098`) stays set when a try fails or is superseded, so a later connect of yours to the same address gets the old facing at the spawn point. Clear it on any `connecting` that isn't the try's.
- **N-5** Each failed try reloads the world's plain view (`app.js:1301–1304`): up to 8 fetches of the world's glTF in 2 minutes, plus a scene rebuild, on a phone's data. Skip it while tries continue, or keep the last plain view.
- **N-6** `probe()` was inserted between `disconnect()`'s JSDoc and `disconnect()` (`AtriumClient.js:1005–1037`), so that comment now sits above the wrong method.
- **N-7** `isRefusal` treats any string `err.code` as a refusal (`reconnect.js:51–53`). Browser socket errors carry none, but Node's ws gives ECONNREFUSED one, which would end the tries at once; match the server's codes instead.

## Checked and fine

- Disconnect, Go home, deleting the world you're in, a file dropped while connected, and a sign-out whose answer wins the race: reason `client`, forgotten, no tries.
- Refusals on a try (WORLD\_UNAVAILABLE, WORLD\_NOW\_PRIVATE, SIGNED\_OUT, WORLD\_FULL) end at the bar; a sign-in change mid-try ends as `auth-changed` and idle. None leaves it stuck at "Reconnecting…".
- One try at a time: `cameBack` ignores a try in flight, one probe at a time, and `visibility` with `online` together make one try.
- `tabMemory` and `keepAvatarColour` survive a missing or throwing `sessionStorage`; a remembered cross-origin world connects without your name, as any cross-origin connect does.
- Replacing a dead connection with `connect()`: a signed-in user's stale session is replaced at hello; a guest's old avatar stays until the keepalive (up to about a minute), as the brief says. Edit, the Behaviour host role and pending edits end with the old connection as for any connect.
- The pose is saved each 2 s tick and when the page goes hidden, which covers a phone that throws the page away.

## Tests to add

- A probe, then a drop and a quick reconnect, then 5 s: one connect; and a teleport within 5 s of a probe (M-1).
- `connected(A)`, `connecting(B)`, B fails: no tries (M-2).
- A connect of yours started during the guard wins over a pending try; a file opened while waiting stops the tries (S-1).
- A tick gap while hidden or offline: no try (S-2).
- A 1008 forgets the world, and so does the logout path (S-4).
- `probe.test.js`: a record replaced mid-probe, and an answer only after the probe's own ping (M-1, S-6).
