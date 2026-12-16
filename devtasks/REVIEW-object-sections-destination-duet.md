# Claude Duet's fresh check: object sections step 4, Destination

Pinned to `19d069a` (`efccd8d..19d069a`), by `OUTSIDE-REVIEW-PROMPT-object-sections-destination.md`.
Received 2026-12-16. A shortened record; the whole review, with its answers to the 15
questions, is at https://claude.ai/artifact/UasTcU8A9EKQmpj6LdpGko (the operator's).
What was done about each is in `PREBRIEF-object-sections.md` §25.

**Verdict:** ready, with one should-fix; no must-fix, nine nits. The Undo engine, the card and the
server's rule held in every sequence Duet ran. Of ten small breakages of the new code, the tests
caught nine.

## Should-fix
- **S-1. Duplicate or Copy while a Save is out copies the old destination.** They build the copy from
  what the tab holds, which changes only with the server's answer, and nothing held them back.
  Delete is fine. Found by reading; unlikely, since it has to happen within one round trip.

## Nits
- **N-1.** The list goes blank for other spellings of the same world (no slash after the host, capitals
  in it, the default port, a slash at the end).
- **N-2.** Addresses are accepted that aren't a world's: `..` in a path, a space, `ws://` from an https page,
  a user name and password, marks that turn text around, more than 2,048 characters. Older than this
  step, and shared with the New teleporter form. No way to inject markup.
- **N-3.** The card isn't placed again when the view moves, or when a reason makes it taller.
- **N-4.** After it closes the focus is on the page, not the view.
- **N-5.** Enter with nothing changed does nothing: a browser doesn't submit a form whose Save is dimmed.
- **N-6.** The ring can reach 11 or 12 items; 11 need a short side of 295 px, 12 need 314.
- **N-7.** Goes to… is missing, without a word, when another object has the teleporter's name.
- **N-8.** Another owner's change just before our Undo is overwritten unsaid, as with every other edit.
  And if another owner set the destination to "" before our Save landed, Undo sent null and was refused.
- **N-9.** No tests of `app.js`'s own part, nor of the cases above; one breakage in `save()` went unnoticed.

**For step 5** (the card with no teleporter yet): it won't close when the selection changes; `busy(null)` is
shared by every such write; a refusal says "it"; the button always says "Save".

**Not run by Duet:** any browser check.
