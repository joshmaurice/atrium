# Handoff: Edit that ends by itself is released; the next round is the operator's to choose

**Written:** 2026-12-26, about 23:30 PT. **Branch:** `claude/edit-mode`.
**Read with:** `HANDOFF-object-sections.md` §3 to §5 (how the operator works, his commands, setting up: still true) and `PREBRIEF-edit-auto-off.md`
(what was just built, his decisions, Duet's findings). `PREBRIEF-edit-mode.md` is October's, a different round.

## 1. Where things stand (check it live: `release_status`)
| Where | Commit | State |
| --- | --- | --- |
| DEV, MAIN, PROD | `8139981` | COMPLETE, all healthy |
| `claude/edit-mode` | `a9a8943` | **not deployed yet:** no Done while Edit is on by itself (2026-12-27; `PREBRIEF-edit-auto-off.md`, EM8) |

Next for `a9a8943`: it is on DEV and he says it looks right (2026-12-27); MAIN and PROD are next. Nothing else is under way. **Start a new branch from this branch's tip**, not from `main`, or these notes are left behind.
On DEV he tried a double-tap on another object, Undo of a rename, and a model upload from his phone, as asked: "Those look right".

## 2. The next round: ask him, don't start one
- **The trail (H3):** Back, and a way to retrace where you've been. Suggested to him first. Of Undo and Redo staying on the screen he said "this kind of prefigures the well maybe
  the navigation buttons, trail and so on". So: buttons beside those, probably. To work out: what a step is (a world, or a place in one), and how they fit a phone with Undo, Redo and the clipboard.
- **A web link that opens a world:** a copied `wss://` address can't be tapped. Useful for sharing and for his video. Not agreed: on 2026-12-13 he wasn't sure it is wanted.
- **Halos a user can set up**, contents apart from layout (his rule). Nearest to his larger aim, and the biggest.
- The rest of the list is in `HANDOFF-object-sections.md` §2.
- **A Patreon update** was offered. His last was on 2026-11-07.

## 3. Open, small
- The hint line at the bottom left can hardly be read on a phone, and the world halo covers it. Older than this round.
- A sky that can't be reached says its reason twice in one message. Older than this round.
- Skies aren't covered by Undo.
- Backups, and the copy button in other browsers: as in `HANDOFF-edit-mode.md` §3.

## 4. What this session learned
- **Look before writing a file.** `cat >` went over October's `PREBRIEF-edit-mode.md`; `git status` showed it as modified, not new, and it was put back before the commit.
- **Reading isn't trying.** Undo of a rename outside Edit was judged safe by Claude and by Duet, from the code. The browser showed both buttons stuck.
- **Browser checks for this area:** `edit-mode/em1.py` and `em2.py` (`phone`, `desktop`), on the server and with the copying described in `HANDOFF-edit-mode.md` §4.
- Playwright's `click_count=2` sends two clicks. For a real double-click after a click, use `mouse.down(click_count=2)` and `mouse.up(click_count=2)`.
- **Client tests at `a9a8943`:** 2,395 pass, 1 skipped.
- The browser checks' last line says `ALL PASS`: filtering with `grep -v PASS` hides it.
