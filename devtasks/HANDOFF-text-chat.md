# Handoff: pictures and notes are released; text chat is probably next

**Written:** 2026-12-28, about 20:00 PT. **Branch:** `claude/pictures-notes`. **Start the new branch from its tip,** not from `main`, or these notes are left behind.
**Read with:** `HANDOFF-object-sections.md` §3 to §5 (how he works, his commands, setting up).

## 1. Where things stand (check it live: `release_status`)
DEV, MAIN and PROD run `b08bcf3`, COMPLETE, healthy. The round is in `PREBRIEF-pictures-notes.md` (§7 and §8 as built) and `REVIEW-pictures-notes-duet.md`.
**Open from it, small:**
- Not heard about, from his phone: the keyboard over the Note card, Back, holding a finger on a note's words to copy some.
- Not tried: Safari and Firefox.
- A world with thousands of notes draws the words of the first few hundred; the rest are bare cards that still open.

## 2. Text chat: what he has said
He "thinks" it is next. **Confirm it, then write a pre-brief with the decisions he has to make, before any code.**
- Select another person in the same world and invite them to chat: type, and send images; perhaps files. Voice and video later.
- He sees it as natural, useful and entertaining, but not much progress toward the larger aim (`NOTES-2026-12-27-directions.md` §3).
- Chats might be logged as part of your history and reached through the trail, which isn't built.
- The directory (`PREBRIEF-directory.md`) is planned and stays paused.

## 3. To look into for the pre-brief
- **It needs a new kind of message,** the first in several rounds: schema, server and tests together (`AGENTS.md`, rule 1). There are none for talk in `packages/protocol/src/schemas` today.
- **Who is it to?** One person's session, not the whole world. The server has `broadcastExcept`; what sends to one session wasn't looked at.
- **To decide with him:** only the two of you, or everyone in the world as well; whether someone without an account can chat; what happens when one leaves the world; whether anything is kept, and whether both can see that it is.
- **From the start:** a way to refuse and to block someone, limits on how much and how fast, and words written to the page only as text, as notes are.
- **A phone:** the keyboard, and the world still in sight. What the Note card does (`note-card.js`) is a beginning.

## 4. To start the next session
> Continue Atrium from `devtasks/HANDOFF-text-chat.md` on the branch `claude/pictures-notes`. Write the pre-brief for text chat, and ask me what you need to.
