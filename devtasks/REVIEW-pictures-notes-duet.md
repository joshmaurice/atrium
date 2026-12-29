# Claude Duet's fresh check of pictures and notes, and what was done

**The report:** https://claude.ai/artifact/61rxVrRcr3svM6LX83dZeK (a doc of the operator's), 2026-12-28, on `890d45a`: "Not ready for MAIN and PROD yet: 2 must-fix, 6 should-fix, and nits."
Shortened here. **Tried** says how each was reproduced before it was fixed; `nt2.py` was run on `890d45a` as well, and fails there where it should.

| | Finding | Tried | Done |
| --- | --- | --- | --- |
| M-1 | A texture naming its image by `"0"` or `[0]` took no texture memory in the count, and three.js draws it. One model could end a visitor's page | Node: 85.3 MiB for `0`, 0.0 for the others; read in GLTFLoader | Fixed: anything but a whole number, and every image counts (`drawnImages`) |
| M-2 | Thousands of notes froze every visitor's page: two lists walked the world for each note, four times a second | Chromium, desktop, 3,000 notes: frames of about 700 ms; 17 ms with 3,000 bare cards | Fixed: the world is walked once for both (`shown-objects.js`). Now 20 ms at the slowest |
| S-1 | Three cards with no memory for them held up all behind them | A unit test | Fixed: only cards that were drawn count toward the three |
| S-2 | The connection lost while Add was out: the words came back, though the note was there | Chromium, both ways | Fixed: not offered if the world has the note. In another world, where it can't be known, the card says to look first |
| S-3 | A photo's size was checked only once it was wholly decoded | Read, and a unit test | Fixed for PNG, JPEG and WebP: refused from the file's own header. A see-through picture is still decoded once for each size |
| S-4 | Classic page: a key held as something opened large was never let go | Chromium: you walk on behind it | Fixed: a release is heard anywhere |
| S-5 | A rollback counts both sizes of a picture: about 25 photos to a world, not 128 | Worked out again | Said in the pre-brief, §5 |
| S-6 | The large view opened an image of any size; the icon showed over a picture that wasn't there | Chromium, a missing file | Fixed: nothing over 4096 a side is opened; the icon waits for the picture. **Not as suggested:** View still opens a picture the world has no room for, since its size is checked now |
| N-3 | A note deleted elsewhere while you change it: the words were kept where nothing reached them | Chromium | Fixed: it says so, and they are there under Note in Add |
| N-4 | A file's unfinished words weren't offered again | A unit test | Fixed: each is offered in turn |
| N-5 | A card that pulses in size could be drawn again at each turn | Reasoned | Fixed: the size must hold for two looks |
| N-6 | A reload with something open left a step in the history | Chromium | Fixed: the step is taken back |
| N-7 | Mirror writing in a mirrored group | A unit test | Fixed |
| N-8 | A note could pass for the page's own words | | The large view says whose it is, "A note from" and the owner's username, in place of the note's name (the operator's words; first built as "A note in this world: Note") |
| N-9 | Ctrl+A took the whole page; the words had no name for a screen reader | Chromium | Fixed. There is still no caret |
| N-10 | The classic page offered text files, then refused them | | Fixed: it doesn't offer them |
| N-11 | Junk named `.txt` could become a note | A unit test | Stricter. UTF-16 without its mark is still refused in the same words |
| N-12, N-13 | A comment; turning a photo in older browsers | | Done. N-13 not tried in one |

**Left as they are**
- **N-1:** a world already holding more than 1 MB of notes, or malformed ones, isn't mended when it loads. Only a page of someone's own making could have saved one so far. Malformed ones aren't shown.
- **N-2:** two tabs changing one note's words and its Opens large in the same moment: the later wins. It is the owner's own two tabs, and Undo has it.
- **N-14:** Opens large and Edit note wait while another such change is out, as a teleporter's destination does.
