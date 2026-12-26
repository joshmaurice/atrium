# Handoff: model upload is released; next is a small halo round

**Written:** 2026-12-26, about 00:30 PT. **Branch:** `claude/model-upload`.
**Read with:** `HANDOFF-object-sections.md` §3 to §5 (how the operator works, his commands, setting up: all still true) and, for the halos,
`PREBRIEF-halos.md`. `PREBRIEF-model-upload.md` only if uploads come up.

## 1. Where things stand (check it live: `release_status`)
| Where | Commit | State |
| --- | --- | --- |
| DEV, MAIN, PROD | `febd43a` | COMPLETE, all healthy |
| `claude/model-upload` | after `febd43a` | notes only; nothing to deploy |

Nothing is under way. **Start the next round on a new branch from this branch's tip** (say `claude/halo-small`), not from `main`, or these notes are left behind.

## 2. The next round, chosen by the operator (2026-12-26): three small halo changes
He said yes to these three together. Page only; no server or protocol change is expected. A **short** pre-brief is enough: say what each will do and ask only what is marked **Ask**.

**A. The world's halo comes back after Edit is turned on,** with Add and Sky in it. (His words: "it would be helpful if the world Halo immediately afterwards reappeared with the new
options of add and sky included".)
- Now: Edit is a `run` item. `halo-view.js` (about line 308) closes the halo and clicks `edit-toggle-btn`; `worldItems` in `halo-model.js` adds Add, Sky and Lights while `editOn`.
- This is an exception to halos rule R2 (`PREBRIEF-halos.md`: a control that takes you into a mode closes the halo). Write it into the rule.
- Claude proposed, and he didn't object: only when Edit is turned **on**, and only from the halo. Not when it is turned off, and not for Inspect.
- Watch for: Edit that doesn't turn on; the message shown the first time Edit is on (`halo-message.js`) being covered; where the keyboard's focus goes.

**B. Copy a world's address:** a small copy icon by the address in the top left (`#hud-address`) and on the This world card. (His idea. He said the text can't be selected in either.)
- Copy the **whole** `wss://` address, not the text shown: `#hud-address` is written through `readableAddress`.
- Say "Copied" for a moment. Big enough to tap on a phone. Have an answer for a browser that refuses the clipboard. Nothing to copy when not in a world.
- The page's CSS already sets `user-select: text` on `#hud-address`, so find out why it can't be selected before choosing the fix.

**C. A way back to the commons for someone signed in.** Now the only way is Go to, clearing everything after `ewwb.dev`. (His idea.)
- Claude suggested a Commons item in the main halo, beside Home (`youItems` in `halo-model.js`). `guestStartUrl` gives the commons' address and `autoConnectToCommons` in `app.js` shows
  the one connect path. Not offered, or disabled with a reason, when already there.
- **Ask:** is the main halo the place, and is "Commons" the word? The teleporter's list says "The commons".
- **Also raised, not decided:** a hint in a new user's empty home world that the commons is there, gone once something is added. Claude's suggestion; he only said "Yeah". Ask if he wants
  it in this round.

**Tests that exist:** `halo-model.test.js`, `halo-press.test.js`, `halo-message.test.js`; browser checks in `devtasks/harness/checks/halos-1/` and `object-sections/`. Try phone, phone on its
side, and desktop.

## 3. Open, from model upload
- **No backup leaves the server.** The database's copies and the uploaded models' are on the same disk as the originals. The operator was asked whether his host backs up the whole server;
  **no answer yet.** Ask again when it fits; it isn't part of the halo round.
- **Not measured:** memory on a phone when a very large model is made smaller. It worked on his.
- **Rejected for now:** Blender files (it would need Blender on the server). The 25 MB limit stays; he asked why it is per file, and the reason is phones.
- A CGTrader bedroom had slanted lamp legs and a flickering rug. The file is the likely cause: another viewer showed a part out of place too. If another model does it, look at our side.
- The lists of bigger rounds to choose from are still in `HANDOFF-object-sections.md` §2.

## 4. What this session learned
- **The server's tests take 10 to 15 minutes** one file at a time: run them in the background, once, near the end.
- **A real server with sign-in for browser checks:** `HOOKS=1 HARNESS_ROOT=/tmp/ah node devtasks/harness/checks/signin-sync/authserver.mjs`. `model-upload/mu1.py` shows how to
  register, enter a world and press halo items on it.
- **Look at the screenshots.** Two faults on the card passed every check and were plain to see.
- **Client tests at `febd43a`:** 2,362 pass, 1 skipped.
- **Duet's reports** come as `claude.ai/artifact/…` links. The last was a web page, not a doc: `mcp__claude-artifacts__read_artifact` reads those, `mcp__Claude_Docs__read` the others.
- **A past chat may not show its latest messages to a new session.** That is why this file exists: nothing the next session needs is only in the chat.
