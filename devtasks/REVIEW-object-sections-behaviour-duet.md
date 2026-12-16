# Claude Duet's fresh check: object sections step 3, Behaviour

Pinned to `cf32e9b` (`1bd5672..cf32e9b`), by `OUTSIDE-REVIEW-PROMPT-object-sections-behaviour.md`.
Received 2026-12-16. A shortened record; the whole review, with its answers to the 12
questions, is at https://claude.ai/artifact/21Li5xzTSvU1b2GBAkvots (the operator's).
What was done about each is in `PREBRIEF-object-sections.md` §21.

**Verdict:** no must-fix, one should-fix, seven nits. Every new rule broken on purpose was caught
by a test.

## Should-fix
- **S-1. Turn off or on from the ring can undo a Save or a Remove that is still out.** Another
  object and back while the answer is out: the form forgot its write, the ring wasn't dimmed, and
  Turn off wrote from the value before it. The importer's write was forgotten the same way. Confirmed
  with a fake server that answers in order. The panel's own Enabled did this on `1bd5672` too.

## Nits
- **N-1.** A pick in the panel that isn't saved is dropped, unsaid, when the ring's Turn off is used.
- **N-2.** "Save cancelled" after a Save that landed while another object was selected.
- **N-3.** The panel's Enabled stayed disabled where the ring was usable.
- **N-4.** "No" to a custom graph's question says nothing on the ring.
- **N-5.** A question left open writes the value from before it was asked.
- **N-6.** Eleven items need a short side of about 294 px.
- **N-7.** The red edge of "Remove it" turned purple under the mouse.
- Not a finding: a two-stage Save interrupted and repeated can send the id twice; harmless.

**Not run by Duet:** any browser check, and the parts of the suite that need outside packages.
