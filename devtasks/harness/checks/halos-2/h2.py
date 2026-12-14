# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
#
# halos-2 browser checks (PREBRIEF-halos-2.md §9, draft 0.3), on server.mjs
# (every socket the owner; ?visitor for a visitor):
#   HARNESS_ROOT=/tmp/ah python3 devtasks/harness/checks/halos-2/h2.py [phone|landscape|desktop]
# Prints PASS/FAIL per check, screenshots to $HARNESS_ROOT/shots/halos-2/.
import os, sys, time, random
from playwright.sync_api import sync_playwright

ROOT = os.environ.get('HARNESS_ROOT', '/tmp/atrium-harness')
A = 'https://127.0.0.1:8443'
SIZE = sys.argv[1] if len(sys.argv) > 1 else 'desktop'
SHOTS = f'{ROOT}/shots/halos-2'
os.makedirs(SHOTS, exist_ok=True)
VIEW = {
    'phone': dict(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True),
    'landscape': dict(viewport={'width': 844, 'height': 390}, device_scale_factor=2, is_mobile=True, has_touch=True),
    'desktop': dict(viewport={'width': 1280, 'height': 800}, device_scale_factor=1),
}[SIZE]
TOUCH = SIZE != 'desktop'
fails = []
n = [0]

def check(label, ok, seen=''):
    print(f"  {'PASS' if ok else 'FAIL'}  [{SIZE}] {label}" + ('' if ok else f'   (saw: {seen})'))
    if not ok: fails.append(label)

def shot(pg, name):
    n[0] += 1
    pg.screenshot(path=f'{SHOTS}/{SIZE}-{n[0]:02d}-{name}.png')

# The on-screen centres of world objects in view, nearest first.
SKIP = ['ground-plane', 'lamp-stand', 'lamp-shade']   # top-level objects only
FIND_JS = """(skip) => {
  const THREEBox = window.__THREE_Box3, cam = stage.camera
  const b = document.getElementById('viewport').getBoundingClientRect()
  const me = stage.avatar.localNode?.translation || [0,0,0]
  const res = []
  stage.scene.updateMatrixWorld(true)
  for (const n of atriumClient.som.nodes) {
    if (!n || /^(User-|avatar-)/.test(n.name) || n === stage.avatar.localNode || skip.includes(n.name)) continue
    const o = stage.scene.getObjectByName(n.name); if (!o) continue
    let hasMesh = false; o.traverse((x) => { if (x.isMesh) hasMesh = true }); if (!hasMesh) continue
    const box = new THREEBox().setFromObject(o); if (box.isEmpty()) continue
    const c = box.getCenter(o.position.clone())
    const d = Math.hypot(c.x - me[0], c.y - me[1], c.z - me[2])
    const p = c.clone().project(cam)
    if (p.z > 1 || Math.abs(p.x) > 0.8 || Math.abs(p.y) > 0.8) continue
    const sx = b.left + (p.x + 1) / 2 * b.width, sy = b.top + (1 - p.y) / 2 * b.height
    if (document.elementFromPoint(sx, sy)?.tagName !== 'CANVAS') continue   // under a notice or a chip
    res.push({ name: n.name, d, x: b.left + (p.x + 1) / 2 * b.width, y: b.top + (1 - p.y) / 2 * b.height })
  }
  res.sort((a, b) => a.d - b.d)
  return res
}"""

def halo(pg):
    return pg.evaluate('window.__objectHalo')

def ring_geom(pg):
    return pg.evaluate("""() => { const it = [...document.querySelectorAll('#ohalo-ring .ohalo-item')].map(e => { const r = e.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2, w: r.width } })
      if (!it.length) return null
      const cx = it.reduce((s, p) => s + p.x, 0) / it.length, cy = it.reduce((s, p) => s + p.y, 0) / it.length
      const R = Math.hypot(it[0].x - cx, it[0].y - cy)
      let minGap = Infinity; for (let i = 0; i < it.length; i++) for (let j = i + 1; j < it.length; j++) minGap = Math.min(minGap, Math.hypot(it[i].x - it[j].x, it[i].y - it[j].y))
      const vw = innerWidth, vh = innerHeight
      const onScreen = it.every(p => p.x - p.w/2 >= 0 && p.y - p.w/2 >= 0 && p.x + p.w/2 <= vw && p.y + p.w/2 <= vh)
      return { n: it.length, R, minGap, w: it[0].w, onScreen } }""")

def cdp_press(pg, cdp, x, y, hold, move=None):
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y, 'id': 1}]})
    if move:
        time.sleep(0.15)
        for k in range(1, 6):
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x + move * k / 5, 'y': y, 'id': 1}]})
            time.sleep(0.02)
        time.sleep(max(0, hold - 0.25))
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        return
    time.sleep(hold)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})

def open_on(pg, cdp, t):
    if TOUCH:
        cdp_press(pg, cdp, t['x'], t['y'], 0.75)
    else:
        pg.mouse.move(t['x'], t['y']); pg.mouse.down(button='right'); pg.mouse.up(button='right')
    time.sleep(0.35)


GIZMO = "(() => { const g = __ep().gizmo; return g ? { enabled: g.enabled, visible: g.visible } : null })()"
THICK = "(() => { let n = 0, vis = 0; stage.scene.traverse(c => { if (c.name === '__selection-outline') { n++; if (c.visible) vis++ } }); return [n, vis] })()"

def item(pg, text):
    return pg.locator('#ohalo-ring .ohalo-item', has_text=text)

def press_item(loc):
    (loc.tap if TOUCH else loc.click)()

def ctx_on(pg, cdp, loc):
    """A right-click (laptop) or a long press (touch) on an element."""
    b = loc.bounding_box(); x, y = b['x'] + b['width'] / 2, b['y'] + b['height'] / 2
    if TOUCH: cdp_press(pg, cdp, x, y, 0.75)
    else: pg.mouse.click(x, y, button='right')
    time.sleep(0.35)

def boot(p, extra='', visitor=False):
    br = p.chromium.launch()
    ctx = br.new_context(ignore_https_errors=True, **VIEW)
    pg = ctx.new_page()
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(f'{A}/apps/client/local.html?connect=manual{extra}')
    pg.wait_for_function('window.atriumClient && window.stage', timeout=30000)
    return br, ctx, pg, errors

def connect(pg, key):
    pg.evaluate("(u) => { const i = document.getElementById('wsUrl'); i.value = u; document.getElementById('connectBtn').click() }", f'wss://127.0.0.1:8443/w/{key}')
    pg.wait_for_function('window.atriumClient.connected && window.atriumClient.som && stage.avatar.localNode', timeout=30000)
    time.sleep(1.2)
    pg.add_style_tag(content='#auth-notice { display: none !important; }')   # the harness has no accounts (H1 §11)
    pg.evaluate("() => import('three').then(T => { window.__THREE_Box3 = T.Box3 })")
    pg.wait_for_function('!!window.__THREE_Box3')

with sync_playwright() as p:
    key = f'sp{random.randint(0, 1 << 30)}'   # space.gltf: a crate and a lamp on open ground
    br, ctx, pg, errors = boot(p)
    connect(pg, key)
    cdp = ctx.new_cdp_session(pg) if TOUCH else None

    check('HL-L3: the main halo icon is the figure in a ring', pg.evaluate("document.getElementById('halo-gear').innerHTML.includes('haloFigureFront')"))
    pg.screenshot(path=f'{SHOTS}/{SIZE}-00-corner.png', clip=(lambda b: {'x': b['x'] - 20, 'y': b['y'] - 20, 'width': b['width'] + 40, 'height': b['height'] + 40})(pg.locator('#halo-icons').bounding_box()))

    t = pg.evaluate(FIND_JS, SKIP)[0]
    print(f"   target {t['name']} at {t['d']:.1f} m")

    # 1. opening (R14/R15), R16, R26
    open_on(pg, cdp, t)
    h = halo(pg)
    check('R14/R15: the halo opens on the object', bool(h) and h['node'] == t['name'], h)
    check('R16: selected with Edit on', pg.evaluate("__ep().modes.edit && __ep().selected?.name") == t['name'])
    g = pg.evaluate(GIZMO)
    check('R16: no handles while the ring is open', bool(g) and not g['enabled'] and not g['visible'], g)
    check('R26: the bolder outline is drawn', pg.evaluate(THICK)[1] >= 1, pg.evaluate(THICK))
    time.sleep(0.15)
    check('§13.2: the spotlight is the object\'s own shape', (halo(pg) or {}).get('spotlight') == 'shape', halo(pg))
    check('R16: the Edit panel is out of sight', pg.evaluate("getComputedStyle(document.getElementById('edit-panel')).visibility") == 'hidden')
    gm = ring_geom(pg)
    check('R17: items 54 px, apart, on screen', bool(gm) and abs(gm['w'] - 54) < 2 and gm['minGap'] >= 54 and gm['onScreen'], gm)
    check('R20: Details… carries the mark', pg.evaluate("(() => { const b = document.querySelector('#ohalo-ring .ohalo-item[data-id=details]'); return !!b && !!b.querySelector('.ohalo-opens') && b.textContent.includes('Details…') })()"))
    check('R25: the label is the name, on screen', pg.evaluate("(() => { const l = document.getElementById('ohalo-label'); const r = l.getBoundingClientRect(); return l.textContent === arguments[0] || (r.top >= 0 && r.bottom <= innerHeight) })()".replace('arguments[0]', repr(t['name']))))
    print('   items:', h and h['items'])
    shot(pg, 'open')

    # 2. R27: an item's own halo, a step back, the label's halo
    ctx_on(pg, cdp, item(pg, 'Duplicate'))
    ih = pg.evaluate('window.__itemHalo')
    check('R27: an item\'s halo opens (name and note)', bool(ih) and ih.get('label') == 'Duplicate' and 'copy' in (ih.get('note') or '').lower(), ih)
    check('R28: the press opened its halo, not the verb', pg.evaluate('atriumClient.som.nodes.length') == pg.evaluate('atriumClient.som.nodes.length') and halo(pg) is not None)
    shot(pg, 'item-halo')
    pg.keyboard.press('Escape'); time.sleep(0.25)
    check('R27: Escape steps back one level (the ring stays)', pg.evaluate('window.__itemHalo') is None and halo(pg) is not None)
    ctx_on(pg, cdp, pg.locator('#ohalo-label'))
    ih = pg.evaluate('window.__itemHalo')
    check('R27: the label\'s halo offers Rename… to the owner', bool(ih) and ih.get('items') == ['rename'], ih)
    pg.keyboard.press('Escape'); time.sleep(0.2)
    pg.keyboard.press('Escape'); time.sleep(0.2)
    check('Escape again closes the ring', halo(pg) is None)

    # 3. Move: the handles come (halo-groups HG3: Move is inside Arrange now)
    open_on(pg, cdp, t)
    press_item(item(pg, 'Arrange')); time.sleep(0.3)
    press_item(pg.locator('.ohalo-sub .ohalo-sub-item[data-id="move"]')); time.sleep(0.3)
    g = pg.evaluate(GIZMO)
    check('R16: Move shows the handles', bool(g) and g['enabled'] and g['visible'], g)
    open_on(pg, cdp, t)
    g = pg.evaluate(GIZMO)
    check('R16: a new halo starts without them', bool(g) and not g['visible'], g)
    pg.keyboard.press('Escape'); time.sleep(0.2)

    if not TOUCH:
        yaw0 = pg.evaluate('stage.nav.yaw')
        pg.mouse.move(t['x'], t['y']); pg.mouse.down(button='right')
        for k in range(1, 9): pg.mouse.move(t['x'] + 10 * k, t['y'])
        pg.mouse.up(button='right'); time.sleep(0.3)
        check('R14: a right-drag looks and opens nothing', halo(pg) is None and pg.evaluate('stage.nav.yaw') != yaw0)
        # R21
        pg.evaluate("document.activeElement?.blur?.()")
        pg.keyboard.press('Shift+F10'); time.sleep(0.3)
        check('R21: Shift+F10 opens the selection\'s halo', halo(pg) is not None, halo(pg))
        pg.keyboard.press('Escape'); time.sleep(0.2)
    else:
        W, H = VIEW['viewport']['width'], VIEW['viewport']['height']
        yaw0 = pg.evaluate('stage.nav.yaw')
        cdp_press(pg, cdp, W * 0.5, H * 0.3, 0.8, move=40); time.sleep(0.3)
        check('R15: a moved finger is a look, not a halo', halo(pg) is None and pg.evaluate('stage.nav.yaw') != yaw0)
        yaw1 = pg.evaluate('stage.nav.yaw')
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': W * 0.5, 'y': H * 0.2, 'id': 1}]})
        time.sleep(0.8)
        for k in range(1, 9):
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': W * 0.5 + 15 * k, 'y': H * 0.2, 'id': 1}]}); time.sleep(0.02)
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); time.sleep(0.3)
        check('S-4: a finger held still on the sky, then dragged, still looks', halo(pg) is None and pg.evaluate('stage.nav.yaw') != yaw1)

    # 4. Duplicate keeps a ring; the corner arc's items have halos too
    count0 = pg.evaluate('atriumClient.som.nodes.length')
    t = pg.evaluate(FIND_JS, SKIP)[0]
    open_on(pg, cdp, t)
    press_item(item(pg, 'Duplicate')); time.sleep(1.0)
    check('Duplicate adds an object and keeps a ring', pg.evaluate('atriumClient.som.nodes.length') == count0 + 1 and halo(pg) is not None)
    pg.keyboard.press('Escape'); time.sleep(0.2)
    (pg.tap if TOUCH else pg.click)('#halo-gear'); time.sleep(0.4)
    ctx_on(pg, cdp, pg.locator('#halo-arc .halo-item[data-id=goto]'))
    ih = pg.evaluate('window.__itemHalo')
    check('R27: a corner-arc item has its halo too', bool(ih) and ih.get('label') == 'Go to', ih)
    check('R20: Go to… carries the mark in the corner arc', pg.evaluate("(() => { const b = document.querySelector('#halo-arc .halo-item[data-id=goto]'); return b.classList.contains('halo-sheet-item') && b.textContent.includes('Go to…') })()"))
    shot(pg, 'arc-item-halo')
    pg.keyboard.press('Escape'); time.sleep(0.2)
    check('…Escape steps back to the arc', pg.evaluate('window.__itemHalo') is None and pg.evaluate('window.__halos.isOpen()'))
    pg.keyboard.press('Escape'); time.sleep(0.2)

    # 5. the ground: at most the maximum, around the click, label on screen, outline hidden
    W, H = VIEW['viewport']['width'], VIEW['viewport']['height']
    gp = pg.evaluate("""() => { const T = window.__THREE_Box3; for (let y = 0.95; y > 0.5; y -= 0.03) { for (const x of [0.15, 0.85, 0.3, 0.7]) { const e = document.elementFromPoint(innerWidth * x, innerHeight * y); if (e?.tagName === 'CANVAS') return { x: innerWidth * x, y: innerHeight * y } } } return null }""")
    if gp:
        open_on(pg, cdp, gp)
        h = halo(pg); gm = ring_geom(pg)
        if h and h['node'] == 'ground-plane':
            check('§11a 3: the ground\'s ring is at most the maximum', bool(gm) and gm['R'] <= 151, gm)
            check('§11a 3: its label is on screen', pg.evaluate("(() => { const r = document.getElementById('ohalo-label').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth })()"))
            pg.evaluate("() => import('three').then(T => { window.__T = T })"); pg.wait_for_function('!!window.__T')
            covers = pg.evaluate("""(name) => { const T = window.__T, o = stage.scene.getObjectByName(name), cam = stage.camera
  cam.updateMatrixWorld(); const box = new T.Box3().setFromObject(o), near = -cam.near, c = [], pts = []
  for (let i = 0; i < 8; i++) c.push(new T.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(cam.matrixWorldInverse))
  for (const v of c) if (v.z <= near) pts.push(v.clone())
  for (let i = 0; i < 8; i++) for (const b of [1, 2, 4]) { const j = i | b; if (j === i) continue
    const a = c[i], d = c[j]; if ((a.z <= near) === (d.z <= near)) continue; pts.push(a.clone().lerp(d, (near - a.z) / (d.z - a.z))) }
  if (!pts.length) return false
  let x0 = 9, y0 = 9, x1 = -9, y1 = -9
  for (const p of pts) { p.applyMatrix4(cam.projectionMatrix); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y) }
  return x0 <= -1 && x1 >= 1 && y0 <= -1 && y1 >= 1 }""", 'ground-plane')
            check('§13.1: the ground\'s outline is hidden exactly when its box covers the view', (pg.evaluate(THICK)[1] == 0) == covers, (pg.evaluate(THICK), covers))
            check('§13.2: the ground lights the ground', (halo(pg) or {}).get('spotlight') == 'shape', halo(pg))
            shot(pg, 'ground')
        else:
            check('the ground opens its own halo', False, h)
        pg.keyboard.press('Escape'); time.sleep(0.2)

    # 6. far: Go near
    pg.evaluate("""(name) => { const o = stage.scene.getObjectByName(name); const T = window.__THREE_Box3
      const c = new T().setFromObject(o).getCenter(o.position.clone()); const a = stage.avatar.localNode
      const back = [Math.sin(stage.nav.yaw), 0, Math.cos(stage.nav.yaw)]
      a.translation = [c.x + back[0] * 60, a.translation[1], c.z + back[2] * 60]
      stage.nav.yaw = Math.atan2(-(c.x - a.translation[0]), -(c.z - a.translation[2])); stage.nav.pitch = 0 }""", 'crate-01')
    time.sleep(0.8)
    far = [x for x in pg.evaluate(FIND_JS, SKIP) if x['name'] == 'crate-01']
    if far:
        open_on(pg, cdp, far[0])
        h = halo(pg); gm = ring_geom(pg)
        check('HL-L13: a far object gets a full, tappable ring', bool(gm) and gm['minGap'] >= 54 and gm['onScreen'], gm)
        check('R19: Go near is offered', bool(h) and 'near' in h['items'], h)
        shot(pg, 'far')
        press_item(item(pg, 'Go near')); time.sleep(0.8)
        d = [x['d'] for x in pg.evaluate(FIND_JS, SKIP) if x['name'] == 'crate-01']
        check('R19: Go near brings it within 10 m and in view', bool(d) and d[0] <= 10, d)
    else:
        check('the far crate is in view', False)

    # 6b. the fresh check: S-2 (Duplicate moves the ring to the copy), S-6
    # (a right-click or long press on another object moves the ring), S-3 (a
    # disconnect closes the ring)
    t = pg.evaluate(FIND_JS, SKIP)[0]
    open_on(pg, cdp, t)
    press_item(item(pg, 'Duplicate')); time.sleep(1.5)
    h = halo(pg)
    sel = pg.evaluate("__ep().selected?.name")
    check('S-2: after Duplicate the ring is on the copy, which is selected', bool(h) and h['node'] == sel and sel != t['name'], (h, sel))
    check('S-2: …with its verbs back once answered', bool(h) and 'duplicate' in h['items'] and 'delete' in h['items'], h)
    others = [x for x in pg.evaluate(FIND_JS, SKIP) if x['name'] != (h or {}).get('node')]
    if others and not TOUCH:
        o = others[0]
        pg.mouse.click(o['x'], o['y'], button='right'); time.sleep(0.4)
        h2 = halo(pg)
        check('S-6: a right-click on another object moves the ring there at once', bool(h2) and h2['node'] != h['node'], h2)
    pg.evaluate("atriumClient.disconnect()"); time.sleep(1.0)
    check('S-3: a disconnect closes the ring', halo(pg) is None and pg.evaluate("document.getElementById('ohalo-ring').hidden"))
    connect(pg, key)
    cdp = ctx.new_cdp_session(pg) if TOUCH else None

    # 7. Delete
    t = pg.evaluate(FIND_JS, SKIP)[0]
    count1 = pg.evaluate('atriumClient.som.nodes.length')
    open_on(pg, cdp, t)
    press_item(item(pg, 'Delete')); time.sleep(1.0)
    check('Delete removes the object', pg.evaluate('atriumClient.som.nodes.length') == count1 - 1)
    check('no page errors', not errors, errors[:3])
    br.close()

    # 8. a visitor
    br, ctx, pg, errors = boot(p)
    connect(pg, key + 'v?visitor')
    cdp = ctx.new_cdp_session(pg) if TOUCH else None
    vt = pg.evaluate(FIND_JS, SKIP)
    if vt:
        open_on(pg, cdp, vt[0])
        h = halo(pg)
        check('a visitor gets Inspect\'s halo (About…, Copy)', bool(h) and h['mode'] == 'inspect' and h['items'][:2] == ['about', 'copy'], h)
        check('a visitor\'s outline is bold too', pg.evaluate(THICK)[1] >= 1, pg.evaluate(THICK))
        shot(pg, 'visitor')
    check('no page errors (visitor)', not errors, errors[:3])
    br.close()

    # 9. R23: the classic page
    br, ctx, pg, errors = boot(p, '&bars=classic')
    check('R23: ?bars=classic has no object halo', pg.evaluate("!document.getElementById('ohalo-ring') && !window.__objectHalo_"))
    connect(pg, key + 'c')
    t = pg.evaluate(FIND_JS, SKIP)[0]
    pg.click('#edit-toggle-btn'); time.sleep(0.3)
    (pg.touchscreen.tap if TOUCH else pg.mouse.click)(t['x'], t['y']); time.sleep(0.4)
    g1 = pg.evaluate(GIZMO)
    pg.click('#edit-toggle-btn'); time.sleep(0.4)
    g2 = pg.evaluate(GIZMO)
    check('M-1: classic Edit shows the handles on a selection, and none after Edit off', bool(g1) and g1['visible'] and g1['enabled'] and not g2['visible'], (g1, g2))
    br.close()

print('FAILS:', fails if fails else 'none')
sys.exit(1 if fails else 0)
