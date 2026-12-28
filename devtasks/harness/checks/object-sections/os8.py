# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
#
# object-sections browser checks for Add in the planet's halo (PREBRIEF-object-sections.md
# §22), on server.mjs:
#   HARNESS_ROOT=/tmp/ah python3 devtasks/harness/checks/object-sections/os8.py [phone|landscape|desktop]
# Add and Sky in the planet's halo, in Edit only; Shape…, Teleporter…, Model…, Library… and
# Group…; the new object's ring; a slow answer, a refusal, Undo and Redo, a second owner,
# the ways out, a turned phone, a visitor.
import json, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
from h import ctl
_os7 = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'os7.py')
_os1 = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'os1.py')
exec(compile(open(_os1).read().split('\nwith sync_playwright()')[0], _os1, 'exec'))
exec(compile('LEAF = ' + open(_os7).read().split('LEAF = ', 1)[1].split('\nwith sync_playwright()')[0], _os7, 'exec'))   # its helpers

ARC = "(() => { const a = document.getElementById('halo-arc'); if (!a || a.hidden) return null; return [...a.children].map(b => { const r = b.getBoundingClientRect(); return { id: b.dataset.id, off: b.disabled, label: b.querySelector('.halo-label').textContent, marks: b.querySelectorAll('.ohalo-mark circle').length, x: r.left + r.width/2, y: r.top + r.height/2, w: r.width, title: b.title } }) })()"
LIST = "(() => { const c = document.querySelector('.ohalo-choices'); if (!c) return null; const r = c.getBoundingClientRect(); return { title: c.querySelector('.ohalo-choices-title').textContent, names: [...c.querySelectorAll('.ohalo-choice-name')].map(e => e.textContent), now: c.querySelector('[aria-current] .ohalo-choice-name')?.textContent ?? null, note: c.querySelector('.ohalo-card-note')?.textContent ?? '', x: r.left, y: r.top, r: r.right, b: r.bottom } })()"
ADD = """(() => { const c = document.getElementById('add-card'); if (!c || c.hidden) return null
  const r = c.getBoundingClientRect(), hit = (id) => { const h = document.getElementById(id)?.getBoundingClientRect(); return h && h.width && h.height && Math.min(h.right, r.right) - Math.max(h.left, r.left) > 1 && Math.min(h.bottom, r.bottom) - Math.max(h.top, r.top) > 1 }
  return { x: r.left, y: r.top, r: r.right, b: r.bottom, title: c.querySelector('.dc-title').textContent, tiles: [...c.querySelectorAll('.lg-tile')].filter(t => t.offsetWidth).length, form: !!document.getElementById('model-form').offsetWidth,
    wide: [...c.querySelectorAll('*')].filter(e => e.offsetWidth && e.getBoundingClientRect().right > r.right + 1).length, under: ['hud', 'touch-stick', 'halo-cluster'].filter(hit), save: document.getElementById('model-save-btn').textContent, saveOff: document.getElementById('model-save-btn').disabled, focus: document.activeElement?.className || document.activeElement?.id } })()"""
NAMES = "atriumClient.som.nodes.map(n => n.name)"
SELN = "__ep().selected?.name ?? null"
PANEL = "getComputedStyle(document.getElementById('edit-panel')).visibility === 'visible' && getComputedStyle(document.getElementById('edit-panel')).display !== 'none'"
GATE = """() => { const P = WebSocket.prototype, send = P.send
  P.send = function (d) { const h = window.__adds; let m = null; try { m = JSON.parse(d) } catch {}
    if (h && m?.type === 'add') { if (h.mode === 'reject') { setTimeout(() => this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ type: 'error', seq: m.seq, code: 'INVALID_VALUE', message: 'stubbed: add refused' }) })), h.ms); return }
      (h.queue ??= []).push(() => send.call(this, d)); return }
    return send.call(this, d) } }"""
LETGO = "(() => { const q = window.__adds?.queue ?? []; window.__adds = null; q.forEach((f) => f()) })()"

def planet(pg):
    if pg.evaluate(ARC) is None: press_item(pg.locator('#halo-planet')); time.sleep(0.45)
def arc_item(pg, id_): return pg.locator(f'#halo-arc .halo-item[data-id="{id_}"]')
def open_add(pg):
    planet(pg); press_item(arc_item(pg, 'add-group')); time.sleep(0.4)
def pick(pg, text): press_item(pg.locator('.ohalo-choice', has=pg.get_by_text(text, exact=True))); time.sleep(0.2)
def ring_for(pg, prefix, label, timeout=8000):
    try: pg.wait_for_function("(p) => window.__objectHalo && window.__objectHalo.node.startsWith(p)", arg=prefix, timeout=timeout); check(label, True)
    except Exception: check(label, False, (pg.evaluate(SELN), halo(pg), pg.evaluate(MSG)))
    time.sleep(0.35)
def shut(pg): pg.evaluate("window.__objectHalo_.close()"); time.sleep(0.2)
def names(pg): return set(pg.evaluate(NAMES))
def apart(s): return min([((a['x'] - b['x']) ** 2 + (a['y'] - b['y']) ** 2) ** 0.5 for i, a in enumerate(s) for b in s[i + 1:]] or [999]) >= s[0]['w'] - 1

ctl(catalog='small')
with sync_playwright() as p:
    br, ctx, pg, errors = boot7(p)
    key = f'atr{random.randint(0, 1 << 30)}'
    connect(pg, key); pg.evaluate(GATE)
    cdp = ctx.new_cdp_session(pg) if TOUCH else None

    # 1. in Edit only
    planet(pg)
    check('not editing: Add and Sky all the same (halo-small A)', {'add-group', 'sky'} <= {i['id'] for i in pg.evaluate(ARC)}, pg.evaluate(ARC))
    press_item(arc_item(pg, 'edit')); time.sleep(0.4)
    check('Edit on, and no Edit panel (§33)', pg.evaluate('__ep().modes.edit') and not pg.evaluate(PANEL))
    planet(pg); a = pg.evaluate(ARC)
    check('editing: Add and Sky after Edit', [i['id'] for i in a][:4] == ['here', 'edit', 'add-group', 'sky'], a)
    check('Add carries the group mark, the others don’t', [i['marks'] for i in a][:4] == [0, 0, 8, 0], a)
    check('the arc is on the view, its items apart', inside_view(a) and apart(a), a)
    shot(pg, 'arc')
    press_item(arc_item(pg, 'add-group')); time.sleep(0.45)
    s = pg.evaluate(SUB)
    check('Add opens its ring: six items', [i['id'] for i in s] == ['add-shape', 'add-teleporter', 'add-model', 'add-note', 'add-library', 'add-empty'], s)
    check('on the view, apart, clear of its own item', inside_view(s) and apart(s + [dict(pg.evaluate(LIT), w=54)]), s)
    check('every name in full', pg.evaluate("[...document.querySelectorAll('.ohalo-sub .ohalo-sub-item .ohalo-label-text')].every(t => t.scrollWidth <= t.clientWidth)"), pg.evaluate("[...document.querySelectorAll('.ohalo-sub .ohalo-sub-item .ohalo-label-text')].map(t => [t.textContent, t.scrollWidth, t.clientWidth])"))
    check('every icon a drawing', pg.evaluate("document.querySelectorAll('.ohalo-sub .ohalo-sub-item .ohalo-drawing').length") == 6)
    shot(pg, 'add')
    if TOUCH:
        w, h_ = VIEW['viewport']['width'], VIEW['viewport']['height']
        pg.set_viewport_size({'width': h_, 'height': w}); time.sleep(0.7)
        s = pg.evaluate(SUB); ok = bool(s) and all(27 <= i['x'] <= h_ - 27 and 27 <= i['y'] <= w - 27 for i in s)
        check('the phone turned: its ring follows, still on the view', ok and apart(s), s)
        pg.set_viewport_size({'width': w, 'height': h_}); time.sleep(0.7)
    pg.keyboard.press('Escape'); time.sleep(0.3)
    check('Escape steps back to the arc', pg.evaluate(SUB) == [] and pg.evaluate(ARC) is not None)
    ctx_on(pg, cdp, arc_item(pg, 'add-group'))
    check('a right-click or a long press opens it too', len(pg.evaluate(SUB)) == 6, pg.evaluate(SUB))
    check('the arc beneath is out of Tab’s reach, and back after (Duet’s N-1)', pg.evaluate("document.getElementById('halo-arc').inert") is True)
    tap = pg.evaluate("({ x: 8, y: innerHeight / 2 })")
    (pg.touchscreen.tap if TOUCH else pg.mouse.click)(tap['x'], tap['y']); time.sleep(0.3)
    check('a tap outside steps back', pg.evaluate(SUB) == [] and pg.evaluate(ARC) is not None and pg.evaluate("document.getElementById('halo-arc').inert") is False)
    (pg.touchscreen.tap if TOUCH else pg.mouse.click)(tap['x'], tap['y']); time.sleep(0.15)
    check('a second one right after closes the halo: it isn’t swallowed (N-2)', pg.evaluate(ARC) is None)
    # S-1: the tap that steps back, on a dimmed item, is not also a tap on that item
    BARE = "([x, y]) => { for (const r of [0, 8, 16, 22]) for (let k = 0; k < 12; k++) { const X = x + r * Math.cos(k * Math.PI / 6), Y = y + r * Math.sin(k * Math.PI / 6); if (document.elementFromPoint(X, Y)?.className === 'ohalo-catcher') return [X, Y] } return null }"
    tried = []
    for id_ in ['here', 'edit', 'sky']:
        open_add(pg); a = next(i for i in pg.evaluate(ARC) if i['id'] == id_); at = pg.evaluate(BARE, [a['x'], a['y']])
        if at:
            (pg.touchscreen.tap if TOUCH else pg.mouse.click)(*at); time.sleep(0.5)
            tried.append((id_, pg.evaluate('__ep().modes.edit') and pg.evaluate(ARC) is not None and pg.evaluate(SUB) == [] and pg.evaluate(LIST) is None))
        for _ in range(4):
            if pg.evaluate(ARC) is not None: pg.keyboard.press('Escape'); time.sleep(0.15)
    check('stepping back on a dimmed item of the arc only steps back (S-1)', len(tried) >= 2 and all(t[1] for t in tried), tried)
    check('no catcher is left behind', pg.evaluate("document.querySelectorAll('.ohalo-catcher').length") == 0)
    planet(pg)

    # 2. Shape…
    press_item(arc_item(pg, 'add-group')); time.sleep(0.4); press_item(sub_item(pg, 'add-shape')); time.sleep(0.4)
    l = pg.evaluate(LIST)
    check('Shape…: the five shapes', l and l['names'] == ['Cube', 'Plane', 'Sphere', 'Cylinder', 'Ramp'], l)
    check('the list is on the view', l and on_view(l), l)
    shot(pg, 'shapes')
    before = names(pg); pick(pg, 'Cube')
    ring_for(pg, 'Cube', 'a cube, and its ring opens on it')
    cube = halo(pg)['node']
    check('the halo is closed, the panel out of sight, the cube selected', pg.evaluate(ARC) is None and not pg.evaluate(PANEL) and pg.evaluate(SELN) == cube and names(pg) - before == {cube}, (names(pg) - before))
    g = ring_geom(pg); check('its ring is on the view', g['onScreen'], g)
    check('Arrange is there, ready for Move', halo(pg)['items'][0] == 'arrange', halo(pg))
    shot(pg, 'cube-ring')
    press_item(item(pg, 'Arrange')); time.sleep(0.4)
    d = pg.evaluate("(() => { const b = [...document.querySelectorAll('#ohalo-ring .ohalo-item')].find(b => b.dataset.label?.startsWith('Duplicate')); const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] })()")
    at = pg.evaluate(BARE, d); was = names(pg); (pg.touchscreen.tap if TOUCH else pg.mouse.click)(*at); time.sleep(0.6)
    check('the same on an object’s ring: no copy is made (S-1)', names(pg) == was and pg.evaluate(SUB) == [] and (halo(pg) or {}).get('node') == cube, (names(pg) - was, halo(pg)))
    shut(pg); key_or_chip(pg, 'undo'); time.sleep(0.5)
    check('one Undo takes it out', cube not in names(pg))
    key_or_chip(pg, 'redo'); time.sleep(0.5); check('Redo', cube in names(pg))
    # beside a selection: the number box goes
    ring_on(pg, cube); press_item(item(pg, 'Arrange')); time.sleep(0.35); press_item(sub_item(pg, 'move')); time.sleep(0.4)
    check('(the number box is open)', pg.evaluate("!document.getElementById('number-box').hidden"))

    # 3. Teleporter…
    open_add(pg); press_item(sub_item(pg, 'add-teleporter')); time.sleep(0.6)
    c = pg.evaluate(CARD)
    check('Teleporter…: the card, for a new one', c and c['title'] == 'New teleporter' and c['now'] == '' and c['save'] == 'Add' and c['saveOff'] and c['address'] == '', c)
    check('on the view, clear of the controls; no number box, no panel', on_view(c) and c['wide'] == 0 and c['under'] == [] and pg.evaluate("document.getElementById('number-box').hidden") and not pg.evaluate(PANEL), c)
    shot(pg, 'teleporter')
    pg.fill('#dc-address', 'nonsense'); pg.press('#dc-address', 'Enter'); time.sleep(0.2)
    check('a bad address is refused in it', 'isn’t a world’s address' in pg.evaluate(CARD)['error'])
    pg.select_option('#dc-world', ONE)
    pg.evaluate("window.__adds = { mode: 'reject', ms: 900 }"); before = names(pg)
    press_item(card_item(pg, '.primary')); time.sleep(0.1)
    check('Adding… while it is out', pg.evaluate(CARD)['save'] == 'Adding…', pg.evaluate(CARD))
    time.sleep(1.2); c = pg.evaluate(CARD)
    check('refused: the reason in the card, the choice kept', c and c['error'].startswith('Couldn’t add it') and c['address'] == ONE and not c['saveOff'], c)
    pg.evaluate("window.__adds = null"); steps = len(pg.evaluate(UNDO)['undo'])
    press_item(card_item(pg, '.primary'))
    ring_for(pg, 'Teleporter', 'added, and its ring opens on it')
    pad = halo(pg)['node']
    check('the card is gone; it goes where you said; one Undo step', pg.evaluate(CARD) is None and pg.evaluate(DEST, pad) == ONE and len(pg.evaluate(UNDO)['undo']) == steps + 1, (pad, pg.evaluate(DEST, pad)))
    check('it has Goes to…', 'destination' in halo(pg)['items'])
    shot(pg, 'teleporter-ring'); shut(pg)
    # left while its answer is out
    open_add(pg); press_item(sub_item(pg, 'add-teleporter')); time.sleep(0.5); pg.select_option('#dc-world', '/')
    pg.evaluate("window.__adds = { mode: 'gate' }"); press_item(card_item(pg, '.primary')); time.sleep(0.2)
    planet(pg); check('meanwhile Add’s items are dimmed', (press_item(arc_item(pg, 'add-group')), time.sleep(0.4), pg.evaluate("document.querySelectorAll('.ohalo-sub-item[aria-disabled]').length"))[2] == 6)
    before = names(pg); pg.evaluate("window.__destinationCard.close()"); pg.evaluate(LETGO); time.sleep(0.6)
    check('and come back as it is answered, the ring of Add still open', pg.evaluate("document.querySelectorAll('.ohalo-sub-item').length") == 6 and pg.evaluate("document.querySelectorAll('.ohalo-sub-item[aria-disabled]').length") == 0)
    check('the card had gone: it is there, not selected', len(names(pg) - before) == 1 and pg.evaluate(SELN) == pad, (names(pg) - before, pg.evaluate(SELN)))
    pg.keyboard.press('Escape'); pg.keyboard.press('Escape'); time.sleep(0.3)
    # it goes when something else is selected, and with Escape
    open_add(pg); press_item(sub_item(pg, 'add-teleporter')); time.sleep(0.5); pg.evaluate("(n) => __ep().selectForEdit(atriumClient.som.getNodeByName(n))", cube); time.sleep(0.2)
    check('something else selected: the card goes', pg.evaluate(CARD) is None)
    open_add(pg); press_item(sub_item(pg, 'add-teleporter')); time.sleep(0.5); pg.keyboard.press('Escape'); time.sleep(0.2)
    check('Escape closes it, and only it', pg.evaluate(CARD) is None and pg.evaluate(SELN) == cube and pg.evaluate('__ep().modes.edit'))
    # where visitors arrive
    pg.evaluate("() => { const a = stage.avatar.localNode; window.__at = [...a.translation] }")
    open_add(pg); press_item(sub_item(pg, 'add-teleporter')); time.sleep(0.4)
    seen = False
    for _ in range(24):
        pg.evaluate("""async () => { const T = await import('three'), f = new T.Vector3(); stage.camera.getWorldDirection(f); f.y = 0; f.normalize(); window.__k = (window.__k ?? 0) + 0.25
          const s = window.__spawn ?? [0, 0, 0]; stage.avatar.localNode.translation = [s[0] - f.x * window.__k, window.__at[1], s[2] - f.z * window.__k] }"""); time.sleep(0.06)
        if 'Visitors arrive here' in pg.evaluate("document.querySelector('.dc-note').textContent"): seen = True; break
    check('in front of the arrival point: it says so', seen)
    pg.select_option('#dc-world', '/'); pg.evaluate("window.__adds = { mode: 'reject', ms: 1200 }"); press_item(card_item(pg, '.primary')); time.sleep(0.1)
    here = pg.evaluate("[...stage.avatar.localNode.translation]"); pg.evaluate("(h) => { stage.avatar.localNode.translation = [h[0] + 40, h[1], h[2] + 40] }", here); time.sleep(0.4)
    check('once sent, moving away doesn’t change the note (N-4)', 'Visitors arrive here' in pg.evaluate("document.querySelector('.dc-note').textContent") and pg.evaluate(CARD)['save'] == 'Adding…', pg.evaluate(CARD))
    time.sleep(1.2); check('refused: it follows you again', pg.evaluate("document.querySelector('.dc-note').textContent") == '')
    pg.evaluate("(h) => { window.__adds = null; stage.avatar.localNode.translation = h }", here); time.sleep(0.3)
    c = pg.evaluate(CARD); check('still on the view with the note', on_view(c), c); shot(pg, 'teleporter-note')
    pg.evaluate("() => { stage.avatar.localNode.translation = window.__at }"); press_item(card_item(pg, '.dc-close')); time.sleep(0.3)

    # 4. Library…
    open_add(pg); press_item(sub_item(pg, 'add-library')); time.sleep(0.9)
    c = pg.evaluate(ADD)
    check('Library…: the tiles in a card of their own', c and c['title'] == 'Library' and c['tiles'] == 8 and not c['form'], c)
    check('on the view, clear of the controls, nothing cut off', on_view(c) and c['under'] == [] and c['wide'] == 0, c)
    check('no panel; the ✕ has the focus', not pg.evaluate(PANEL) and c['focus'] == 'dc-close', c)
    shot(pg, 'library')
    before = names(pg); press_item(pg.locator('#add-card .lg-tile').first)
    pg.wait_for_function("(n) => atriumClient.som.nodes.length > n", arg=0); time.sleep(0.2)
    try: pg.wait_for_function("() => window.__objectHalo", timeout=9000)
    except Exception: pass
    new = names(pg) - before
    check('a tile: it is added, the card goes, its ring opens', len(new) == 1 and pg.evaluate(ADD) is None and (halo(pg) or {}).get('node') in new, (new, halo(pg), pg.evaluate(MSG)))
    time.sleep(0.4); shot(pg, 'library-ring'); shut(pg)
    open_add(pg); press_item(sub_item(pg, 'add-library')); time.sleep(0.4); pg.keyboard.press('Delete'); time.sleep(0.3)
    check('Delete in the card deletes nothing', new <= names(pg)); pg.keyboard.press('Escape'); time.sleep(0.2)
    check('Escape closes it', pg.evaluate(ADD) is None and pg.evaluate('__ep().modes.edit'))

    # 5. Model…
    open_add(pg); press_item(sub_item(pg, 'add-model')); time.sleep(0.5)
    c = pg.evaluate(ADD)
    check('Model…: the form in a card', c and c['title'] == 'Upload' and c['form'] and c['tiles'] == 0 and c['save'] == 'Add' and c['saveOff'], c)
    check('on the view, clear of the controls, nothing cut off (Model)', on_view(c) and c['under'] == [] and c['wide'] == 0, c)
    pg.fill('#model-url-input', f'{A}/khronos/Fox.glb'); press_item(pg.locator('#model-check-btn'))
    pg.wait_for_function("() => !document.getElementById('model-save-btn').disabled", timeout=15000); time.sleep(0.3)
    c = pg.evaluate(ADD); check('checked: still on the view, Add can be used', on_view(c) and c['wide'] == 0, c); shot(pg, 'model')
    pg.evaluate("window.__adds = { mode: 'reject', ms: 100 }"); press_item(pg.locator('#model-save-btn')); time.sleep(0.6)
    check('refused: said in the card, which stays', pg.evaluate(ADD) is not None and 'refused' in pg.evaluate("document.getElementById('model-form-error').textContent"))
    pg.evaluate("window.__adds = null"); before = names(pg); press_item(pg.locator('#model-save-btn'))
    try: pg.wait_for_function("() => window.__objectHalo", timeout=9000)
    except Exception: pass
    new = names(pg) - before
    check('added: the card goes, its ring opens', len(new) == 1 and pg.evaluate(ADD) is None and (halo(pg) or {}).get('node') in new, (new, halo(pg), pg.evaluate(MSG)))
    time.sleep(0.5); check('with Animation, as it has clips', 'animation' in (halo(pg) or {}).get('items', []), halo(pg)); shot(pg, 'model-ring'); shut(pg)

    # 6. Group…: make an empty one, put something in it, find it
    open_add(pg); press_item(sub_item(pg, 'add-empty')); time.sleep(0.4)
    l = pg.evaluate(LIST); base = l['names']
    check('Group…: New empty group first, and why it is a list', l['names'][0] == 'New empty group' and 'Add to' in l['note'] and on_view(l), l)
    pick(pg, 'New empty group'); ring_for(pg, 'group-', 'made, and its ring opens though nothing shows')
    grp = halo(pg)['node']; g = ring_geom(pg)
    check('its ring: Arrange and Delete, on the view', {'arrange', 'delete'} <= set(halo(pg)['items']) and g['onScreen'], (halo(pg), g))
    check('the server has it', grp in pg.evaluate("(k) => fetch('/__doc?key=' + k).then(r => r.text())", key))
    shot(pg, 'empty-ring')
    time.sleep(1); check('the ring stays open', (halo(pg) or {}).get('node') == grp, halo(pg)); shut(pg)
    pg.evaluate("document.getElementById('canvas')?.focus(); __ep().selectForEdit(null)"); time.sleep(0.2)
    # looked away from it: it can still be found
    pg.evaluate("() => { const a = stage.avatar.localNode, n = atriumClient.som.getNodeByName(%s).translation; window.__at = [...a.translation]; const d = [n[0] - a.translation[0], n[2] - a.translation[2]]; a.translation = [n[0] + d[0], a.translation[1], n[2] + d[1]] }" % json.dumps(grp)); time.sleep(0.4)
    open_add(pg); press_item(sub_item(pg, 'add-empty')); time.sleep(0.4)
    check('it is in the list', pg.evaluate(LIST)['names'] == sorted(base[1:] + [grp], key=lambda n: n)[:0] + ['New empty group'] + sorted(base[1:] + [grp]), pg.evaluate(LIST)); shot(pg, 'empty-list')
    pick(pg, grp); ring_for(pg, grp, 'found from the list, though it is behind you')
    g = ring_geom(pg); check('and its ring is on the view', g['onScreen'], g); shut(pg)
    pg.evaluate("() => { const t = window.__at; stage.avatar.localNode.translation = [t[0] + 30, t[1], t[2] + 30] }"); time.sleep(0.3)
    ring_on(pg, grp); check('far from it: Go near is offered', 'near' in halo(pg)['items'], halo(pg)); press_item(item(pg, 'Go near')); time.sleep(0.5)
    FAR = "(n) => { const a = stage.avatar.localNode.translation, g = atriumClient.som.getNodeByName(n).translation; return Math.hypot(a[0] - g[0], a[2] - g[2]) }"
    check('and goes there', pg.evaluate(FAR, grp) < 6, pg.evaluate(FAR, grp)); shut(pg)
    pg.evaluate("() => { stage.avatar.localNode.translation = window.__at }"); time.sleep(0.3)
    ring_on(pg, cube); open_grouping(pg); press_item(sub_item(pg, 'add-to')); time.sleep(0.4)
    check('Add to, on an object, offers it', grp in pg.evaluate(LIST)['names'], pg.evaluate(LIST))
    pick(pg, grp); time.sleep(0.6)
    check('the cube is in it', pg.evaluate("(n) => atriumClient.som.getNodeByName(n).parent?.name", cube) == grp)
    shut(pg); open_add(pg); press_item(sub_item(pg, 'add-empty')); time.sleep(0.4)
    check('so it is off the list', grp not in pg.evaluate(LIST)['names']); pg.keyboard.press('Escape'); pg.keyboard.press('Escape'); pg.keyboard.press('Escape'); time.sleep(0.3)
    check('three Escapes: list, ring, halo', pg.evaluate(ARC) is None and pg.evaluate('__ep().modes.edit'))
    key_or_chip(pg, 'undo'); time.sleep(0.6); key_or_chip(pg, 'undo'); time.sleep(0.6)
    check('Undo twice: the cube out, the group gone', cube in names(pg) and grp not in names(pg), names(pg))
    key_or_chip(pg, 'redo'); time.sleep(0.6); key_or_chip(pg, 'redo'); time.sleep(0.6)
    check('Redo both', pg.evaluate("(n) => atriumClient.som.getNodeByName(n).parent?.name", cube) == grp)

    # 7. the sky
    sky = "atriumClient.som.extras?.atrium?.background?.texture ?? ''"
    planet(pg); press_item(arc_item(pg, 'sky')); time.sleep(0.4); l = pg.evaluate(LIST)
    check('Sky…: None and the library’s', l['title'] == 'Sky' and l['names'][0] == 'None' and len(l['names']) >= 4 and on_view(l), l); shot(pg, 'sky')
    was = pg.evaluate(sky); one = l['names'][1]; pick(pg, one); time.sleep(0.8)
    check('chosen: the world has it, the halo closed', pg.evaluate(sky) != was and pg.evaluate(sky) != '' and pg.evaluate(ARC) is None, pg.evaluate(sky)); shot(pg, 'sky-set')
    planet(pg); check('its title says which', one in next(i for i in pg.evaluate(ARC) if i['id'] == 'sky')['title'], pg.evaluate(ARC))
    press_item(arc_item(pg, 'sky')); time.sleep(0.4); check('and the list marks it', pg.evaluate(LIST)['now'] == one, pg.evaluate(LIST))
    pick(pg, 'None'); time.sleep(0.5); check('None', pg.evaluate(sky) == '')

    # the ring doesn't open over what you are doing (N-3)
    for how in ('typing', 'a press'):
        pg.evaluate("window.__adds = { mode: 'gate' }"); before = names(pg); open_add(pg); press_item(sub_item(pg, 'add-shape')); time.sleep(0.3); pick(pg, 'Ramp')
        if how == 'typing': pg.evaluate("() => { const i = document.createElement('input'); i.id = 'probe'; document.body.append(i); i.focus() }")
        else: pg.evaluate("() => window.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 77, isPrimary: true, pointerType: 'touch' }))")
        pg.evaluate(LETGO); time.sleep(1)
        check(f'{how} as it arrives: it is there, its ring stays shut', len(names(pg) - before) == 1 and halo(pg) is None, (names(pg) - before, halo(pg)))
        pg.evaluate("() => { document.getElementById('probe')?.remove(); window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 77 })) }"); time.sleep(0.5)
        check(f'nor once {how} ends', halo(pg) is None)

    # 8. Add refused; another owner; Edit lost with it open
    pg.evaluate("window.__adds = { mode: 'reject', ms: 150 }"); before = names(pg)
    open_add(pg); press_item(sub_item(pg, 'add-shape')); time.sleep(0.3); pick(pg, 'Sphere'); time.sleep(0.6)
    check('a shape refused: said over the view, no ring', 'Couldn’t add' in pg.evaluate(MSG) and halo(pg) is None and names(pg) == before, pg.evaluate(MSG)); pg.evaluate("window.__adds = null")
    br2, ctx2, pg2, errors2 = boot7(p); connect(pg2, key)
    open_add(pg); press_item(sub_item(pg, 'add-empty')); time.sleep(0.3)
    pg2.evaluate("atriumClient.addNode({ name: 'theirs', translation: [0, 0, 0] })"); time.sleep(0.4)
    pg.keyboard.press('Escape'); time.sleep(0.2); press_item(sub_item(pg, 'add-empty')); time.sleep(0.3)
    check('another owner’s empty group is listed', 'theirs' in pg.evaluate(LIST)['names'], pg.evaluate(LIST))
    pg2.evaluate("atriumClient.removeNode('theirs')"); time.sleep(0.4); pick(pg, 'theirs'); time.sleep(0.4)
    check('gone while the list was open: it says so', 'gone' in pg.evaluate(MSG) and halo(pg) is None, pg.evaluate(MSG))
    check('no page errors (the other owner)', not errors2, errors2); br2.close()
    open_add(pg); pg.evaluate("document.getElementById('edit-toggle-btn').click()"); time.sleep(0.4)
    # halo-small A: Add doesn't wait for Edit any more
    check('Edit off with Add open: Add is still offered', 'add-group' in [i['id'] for i in pg.evaluate(ARC) or []], pg.evaluate(ARC))
    for _ in range(3):
        if pg.evaluate(ARC): pg.keyboard.press('Escape'); time.sleep(0.2)
    planet(pg); press_item(arc_item(pg, 'edit')); time.sleep(0.3); check('Edit again: still no panel', not pg.evaluate(PANEL))
    # the panel's own buttons, out of sight (§33), still go to the same cards
    pg.evaluate("document.getElementById('ep-library').click()"); time.sleep(0.4)
    check('the panel’s Library opens the same card', (pg.evaluate(ADD) or {}).get('title') == 'Library')
    pg.evaluate("document.getElementById('ep-teleporter').click()"); time.sleep(0.4)
    check('its Teleporter the other one, one at a time', pg.evaluate(ADD) is None and (pg.evaluate(CARD) or {}).get('title') == 'New teleporter')
    ring_on(pg, cube); check('a ring: no card', pg.evaluate(CARD) is None and pg.evaluate(ADD) is None); shut(pg)
    if TOUCH:
        open_add(pg); press_item(sub_item(pg, 'add-model')); time.sleep(0.4); hh = 420 if SIZE == 'phone' else 190
        pg.focus('#model-url-input')
        pg.evaluate("(h) => { Object.defineProperty(visualViewport, 'height', { value: h, configurable: true }); visualViewport.dispatchEvent(new Event('resize')) }", hh); time.sleep(0.3)
        c = pg.evaluate(ADD); check('a keyboard up: the card is above it', c['y'] >= 0 and c['b'] <= hh + 0.5, (c, hh)); shot(pg, 'model-keyboard')
        pg.evaluate("() => { delete visualViewport.height; visualViewport.dispatchEvent(new Event('resize')) }")
    check('no page errors', not errors, errors)

    # 9. a visitor; the classic page
    br3, ctx3, pg3, errors3 = boot(p); connect(pg3, key + '?visitor'); planet(pg3)
    check('a visitor has neither', not {'add-group', 'sky'} & {i['id'] for i in pg3.evaluate(ARC)}, pg3.evaluate(ARC)); br3.close()
    br.close()
    br5, ctx5, pg5, errors5 = boot(p, extra='&bars=classic'); connect(pg5, key)
    pg5.evaluate("document.getElementById('edit-toggle-btn').click()"); time.sleep(0.3); pg5.evaluate("document.getElementById('ep-model').click()"); time.sleep(0.3)
    check('the classic page: the form in the panel, as before', pg5.evaluate("document.getElementById('edit-panel').contains(document.getElementById('model-form')) && document.getElementById('model-form').offsetWidth > 0 && document.getElementById('model-save-btn').textContent === 'Save' && !document.getElementById('add-card')"))
    check('no page errors (visitor, classic)', not errors3 and not errors5, (errors3, errors5)); br5.close()

print('ALL PASS' if not fails else f'{len(fails)} FAIL: {fails}')
sys.exit(1 if fails else 0)
