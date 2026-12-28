# Pre-brief: a directory of people

**Written:** 2026-12-27. **Branch:** `claude/directory`, from `552c70d` (the tip of `claude/edit-mode`; PROD is `a9a8943`).
**Status: paused, nothing built.** The operator agreed the shape and liked every suggestion in §2 (2026-12-27, by voice), then chose to pause here and take
pictures and notes first (`HANDOFF-pictures-notes.md`). Check `a9a8943` is still what runs before building from this.
Server and page. No change to the protocol (SOP). One database migration, which only adds a column.

## 1. What was agreed

- **Asked when you make an account:** would you like to be listed? The box starts unticked. You can change it later.
- **Directory,** an item in the main halo. It opens a ring of the people who are listed, as halo items.
- **More,** an item in that ring, goes to the next group when they don't all fit.
- **A tap on a person** opens a ring of their public worlds. A home world shows only if its owner made it public.
  Someone with none shows a note, "No public worlds yet", and is not left out.
- **A gear in the directory's ring** opens its settings: the order people are listed in.
- **Following people is a later round.** A Follow item would go in a person's ring, beside their worlds.

## 2. Decisions: settled as suggested

| | Question | Suggested |
| --- | --- | --- |
| DR1 | Can a visitor without an account see the directory? | **Yes.** They can already enter any public world by its address, and it is how a visitor finds something to see. The box then has to say "anyone" (DR2). The other way: only people who are signed in |
| DR2 | The name shown is the username, which is also what you sign in with. There is no other name yet: `display_name` is a copy of it, and nothing changes it | **Say so at the box:** "List me in the directory. Anyone can see your username and your public worlds." A username may be an email address, so this matters. A separate display name is a round of its own |
| DR3 | Whose setting is the order? | **Each viewer's own,** kept in their browser. Keeping it with the account can come with the halos people set up themselves |
| DR4 | The first order | **Newest first.** The others: oldest first, most public worlds, A to Z |

## 3. What the code has now (read, not run, except where it says so)

- `users` has no such column. `worlds.visibility` is `private` or `public`; **every new world starts private, the home world too**, so
  "No public worlds yet" is what most newly listed people will show.
- No route gives anyone else's worlds: `GET /api/worlds` is your own only. `/worlds/<username>/<slug>` already lets anyone into a public world.
- The main halo can hold a group already (the planet's Add is one), and the ring code keeps a stack, so a ring in a ring has a place to go.
  A ring whose items come from the server is new.
- **How many fit** (run through `groupRingLayout`, 54 px items): on a 360 × 640 phone, 8 in one ring at the worst place on the arc.
  At the arc's top end on a phone held sideways, only 2. So Directory goes in the middle of the arc, after My worlds, and not last.
- With Directory the main halo has 7 items. The arc grows from 215 to 258 px and still fits a 360 px phone (44 px to spare).

## 4. The build

**Server**
- **S1** Migration 6: `ALTER TABLE users ADD COLUMN listed INTEGER NOT NULL DEFAULT 0`. Everyone who has an account now stays unlisted until they say so.
- **S2** `POST /api/auth/register` takes `listed`; only `true` lists. `GET /api/auth/me`, register and login answer with it.
- **S3** `PUT /api/account` `{ listed }`: signed in, own account only, the same origin check as the other writes.
- **S4** `GET /api/directory?order=&offset=&limit=`: listed people only, each with username, display name and the number of public worlds. An unknown order is a 400; `limit` is capped.
- **S5** `GET /api/directory/<username>`: that person's public worlds, name and slug. Someone unlisted gets the same 404 as someone who doesn't exist.
- **S6** Neither route gives an id, a date, or the name or number of private worlds. Neither is cached, so leaving the directory takes effect at once. Both have a limit per address.

**Page**
- **P1** The box in the Account sheet, shown only while registering. Once signed in, the same box is there to change it; it goes back if the server refuses.
- **P2** Directory in the main halo, after My worlds (after Sign in for a visitor).
- **P3** Its ring: up to 6 people, then More, then the gear: 8 at most. On the last group, More becomes First.
- **P4** While it loads, one dimmed item says so. If it fails, the note says why and a tap tries again. With nobody listed: "Nobody is listed yet".
- **P5** A person's ring: their public worlds, with the same More. A tap goes there by the path Commons and Home take. The world you are in is dimmed.
- **P6** A long name is cut short in the ring and whole in its title. Names are only ever written as text.
- **P7** An answer that arrives after the ring has closed, or for an older order, is dropped.

**Not in this round:** search, following, profile pictures, display names, who is online, worlds listed apart from people.

## 5. Tests

- **Server:** the migration on a database that has accounts; each route with a listed, an unlisted and an unknown person; a world made private or
  someone leaving is gone from the next answer; a private world never shows in a name or a count; another origin refused; each order, with ties, across pages.
- **Page:** `halo-model.test.js` for the items and the groups of 6; `panel-wiring.test.js` for the box and for late answers.
- **In a browser:** `harness/checks/directory/`, at the four sizes, with 0, 1, 7 and 20 people. **On a real phone:** the operator, on DEV.

## 6. Order of work

1. The server and its tests. 2. The box. 3. The rings. 4. The gear. Then DEV, Claude Duet's fresh check, fixes, MAIN and PROD.
Going back to the release before should work with the new column in place, since its queries name their columns; to be tried in a test before DEV.
