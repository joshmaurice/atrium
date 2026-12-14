# Notes, 2026-12-13 evening: halo groups, and what could come next

From a voice conversation with the operator (~17:30–18:40 PT), after the
reconnect release (`258b34e`, COMPLETE). **Nothing here is decided as a
round yet**: the operator wants to choose the next round from the whole list
below, not just the last thing talked about.

## 1. The aim behind the design (the operator, ~17:34 PT)
Atrium isn't an app for a few users. It is an attempt to re-engineer the
internet's human interface from the ground up, as Tony Parisi's *Seven Rules
of the Metaverse* suggest. So halo rules are basic rules of that interface,
like clicking a link is on the web, and should work alike on a laptop, a
phone and, later, a headset or glasses.

## 2. Halo contents and halo layout are separate concerns
- **Contents:** which items a halo holds, as a tree (an item can hold items).
- **Layout:** how a halo appears (a ring around the thing, a smaller ring
  around an item, replacing the ring, …).
- Both are meant to become **configurable by the user**. For now, ship
  sensible defaults, such as an **Arrange** group holding **Move, Rotate and
  Scale**.

## 3. How items behave (as discussed; to settle in the next halo brief)
- **Every item has one halo.** It shows the item's name and note, and the
  items it holds, if any. Holding none, one or several is just its content:
  it looks and works the same.
- **Two kinds of item:**
  - **An item with its own action** (Move, Delete…): a tap or click **uses
    it**. A right-click or long press **opens its halo**.
  - **A pure group** (Arrange): it has no action of its own, so using it means
    showing what's inside. A tap and a right-click both open its halo, the
    ring of its items.
- **Using an item is the main thing people do** (the operator), so a tap must
  simply do it. The "peek / open" idea was set aside for that reason.
- **Hover** (laptop) or a glance (headset) could later give a light preview.
  It is not part of the core rules, since a phone has no hover.

## 4. Marking a group
- **Only pure groups get a mark**, so you know a tap will show more items
  rather than do something.
- **Not a count of dots:** one or two dots would barely show. A bold, fixed
  shape, the same on every group, around the button's rim, with the item's
  own icon still in the middle.
- **Candidates for the sketch** (the operator's images): spokes ending in
  round knobs, like a simplified coronavirus drawing; a ring of small circles
  around the item, like a mini halo; a bolder ring. Try two or three and
  judge by eye.

## 5. The list to choose from
**Smaller:**
- **Labels that scale with distance:** names over teleporters and other
  avatars keep their size at any distance and crowd the screen from far off.
  Shrink them with distance, perhaps fade or hide them past some distance.
- **The world in the page's address:** a reload, Back, a bookmark or a shared
  link goes to that world (from the reconnect round, RC-L8).
- **Leftover review notes, none urgent:**
  - halos-2: a sparse group's centre in empty space (N-1); Go near aiming
    only at the stored centre (N-3); skins, morphs and instancing measured at
    rest (N-4); the outline trailing a moving object by a frame (§13.4 N-3).
  - reconnect: each failed try reloading the plain view (N-5); a
    per-session limit on far-away taps, and a notice when one is refused for
    coming too fast (halos-2 §13.4 N-6).

**Larger:**
- **Halo groups and the object's own sections as ring items:** Behaviour,
  Animation, Destination… on the ring, with groups (Arrange) and their mark
  to keep rings uncrowded. Sections 2–4 above.
- **An Edit mode switch in a halo**, and where that preference is kept
  (halos-2 §11a.1).
- **Pictures in a halo; full rings for items**, not only the small cards
  (§11a.5).
- **The sky's halo; halos on avatars.**
- **The trail (H3).**
