# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
#
# halos-2 SKETCH checks (the throwaway ?halo-proto, PREBRIEF-halos-2.md), on
# server.mjs (every socket the owner):
#   HARNESS_ROOT=/tmp/ah python3 devtasks/harness/checks/halos-2/p1.py [phone|landscape|desktop]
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

with sync_playwright() as p:
    br = p.chromium.launch()
    ctx = br.new_context(ignore_https_errors=True, **VIEW)
    pg = ctx.new_page()
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    key = f'sp{random.randint(0, 1 << 30)}'   # space.gltf: a crate and a lamp on open ground
    pg.goto(f'{A}/apps/client/local.html?connect=manual&halo-proto')
    pg.wait_for_function('window.atriumClient && window.stage && window.__objectHaloProto', timeout=30000)
    pg.evaluate("(u) => { const i = document.getElementById('wsUrl'); i.value = u; document.getElementById('connectBtn').click() }", f'wss://127.0.0.1:8443/w/{key}')
    pg.wait_for_function('window.atriumClient.connected && window.atriumClient.som && stage.avatar.localNode', timeout=30000)
    time.sleep(1.2)
    pg.evaluate("() => import('three').then(T => { window.__THREE_Box3 = T.Box3 })")
    pg.wait_for_function('!!window.__THREE_Box3')
    cdp = ctx.new_cdp_session(pg) if TOUCH else None
    # The harness's world server has no account service, so the sign-in notice
    # always shows "…anonymous" (H1 §11), and on a phone it sits over the crate.
    pg.add_style_tag(content='#auth-notice { display: none !important; }')

    gear = pg.evaluate("document.getElementById('halo-gear')?.innerHTML.includes('ohaloFront')")
    check('the main halo icon is the figure in a ring', gear)
    pg.screenshot(path=f'{SHOTS}/{SIZE}-00-corner.png', clip=(lambda b: {'x': b['x'] - 20, 'y': b['y'] - 20, 'width': b['width'] + 40, 'height': b['height'] + 40})(pg.locator('#halo-icons').bounding_box()))

    targets = pg.evaluate(FIND_JS, SKIP)
    check('an object is in view to aim at', bool(targets), targets)
    if not targets:
        print('no targets'); sys.exit(1)
    t = targets[0]
    print(f"   target {t['name']} at {t['d']:.1f} m, ({t['x']:.0f}, {t['y']:.0f})")

    # 1. opening
    open_on(pg, cdp, t)
    h = halo(pg)
    check('right-click / long press opens the object halo', bool(h) and h['node'] == t['name'], h)
    check('opening selects with Edit on (HL-L14 (a))', pg.evaluate("window.__ep().modes.edit && window.__ep().selected?.name") == t['name'])
    g = ring_geom(pg)
    check('the items are 54 px and do not overlap', bool(g) and abs(g['w'] - 54) < 2 and g['minGap'] >= 54, g)
    check('the ring is on screen', bool(g) and g['onScreen'], g)
    check('the opens-something mark is on Details only', pg.evaluate("[...document.querySelectorAll('#ohalo-ring .ohalo-opens')].map(e => e.parentElement.textContent)") == ['☰Details…'])
    print('   items:', h and h['items'])
    shot(pg, 'open')

    # 2. closing: a tap on the view closes and selects nothing else
    sel_before = pg.evaluate("window.__ep().selected?.name")
    if TOUCH: pg.touchscreen.tap(20, VIEW['viewport']['height'] // 2)
    else: pg.mouse.click(20, VIEW['viewport']['height'] // 2)
    time.sleep(0.3)
    check('a tap on the view closes it', halo(pg) is None)
    check('…and that tap changes nothing else', pg.evaluate("window.__ep().selected?.name") == sel_before)

    if not TOUCH:
        # 3. a right-drag still looks, and opens nothing
        yaw0 = pg.evaluate('stage.nav.yaw')
        pg.mouse.move(t['x'], t['y']); pg.mouse.down(button='right')
        for k in range(1, 9): pg.mouse.move(t['x'] + 10 * k, t['y'])
        pg.mouse.up(button='right'); time.sleep(0.3)
        check('a right-drag looks and opens no halo', halo(pg) is None and pg.evaluate('stage.nav.yaw') != yaw0)
        open_on(pg, cdp, t)
        pg.keyboard.press('Escape'); time.sleep(0.2)
        check('Escape closes it', halo(pg) is None)
    else:
        # 3. a short tap opens nothing; a moved finger opens nothing
        cdp_press(pg, cdp, t['x'], t['y'], 0.15); time.sleep(0.6)
        check('a short tap opens no halo', halo(pg) is None)
        yaw0 = pg.evaluate('stage.nav.yaw')
        # away from the selected object: on it, a moved finger drags its handle
        W, H = VIEW['viewport']['width'], VIEW['viewport']['height']
        cdp_press(pg, cdp, W * 0.5, H * 0.3, 0.8, move=40); time.sleep(0.3)
        check('a press that moves is a look, not a halo', halo(pg) is None and pg.evaluate('stage.nav.yaw') != yaw0, (halo(pg), pg.evaluate('stage.nav.yaw'), yaw0))

    if TOUCH:
        # 3b. a long press on the selected object's handle opens its halo
        targets = pg.evaluate(FIND_JS, SKIP); t = targets[0]
        sel = pg.evaluate("window.__ep().selected?.name")
        on = [x for x in targets if x['name'] == sel]
        if on:
            cdp_press(pg, cdp, on[0]['x'], on[0]['y'], 0.75); time.sleep(0.35)
            h = halo(pg)
            check('a long press on the selected object (its handle) opens its halo', bool(h) and h['node'] == sel, h)
            check('…with all its verbs once the finger is up', bool(h) and 'Duplicate' in h['items'] and 'Delete' in h['items'], h)
            pg.keyboard.press('Escape'); time.sleep(0.2)
            check('Escape closes it', halo(pg) is None, halo(pg))

    # 4. a verb: Duplicate adds an object and the ring stays
    count0 = pg.evaluate('atriumClient.som.nodes.length')
    targets = pg.evaluate(FIND_JS, SKIP); t = targets[0]
    open_on(pg, cdp, t)
    dup = pg.locator('#ohalo-ring .ohalo-item', has_text='Duplicate')
    (dup.tap if TOUCH else dup.click)(); time.sleep(1.0)
    check('Duplicate from the ring adds an object', pg.evaluate('atriumClient.som.nodes.length') == count0 + 1)
    check('…and the ring is still open', halo(pg) is not None)
    pg.keyboard.press('Escape'); time.sleep(0.2)

    # 5. far away: the ring keeps its minimum, Go near is offered and brings it in reach
    pg.evaluate("""(name) => { const o = stage.scene.getObjectByName(name); const T = window.__THREE_Box3
      const c = new T().setFromObject(o).getCenter(o.position.clone()); const a = stage.avatar.localNode
      const back = [Math.sin(stage.nav.yaw), 0, Math.cos(stage.nav.yaw)]
      a.translation = [c.x + back[0] * 60, a.translation[1], c.z + back[2] * 60]
      stage.nav.yaw = Math.atan2(-(c.x - a.translation[0]), -(c.z - a.translation[2])); stage.nav.pitch = 0 }""", t['name'])
    time.sleep(0.8)
    far = [x for x in pg.evaluate(FIND_JS, SKIP) if x['name'] == t['name']]
    check('the object is now far (about 60 m)', bool(far) and far[0]['d'] > 50, far)
    if far:
        open_on(pg, cdp, far[0])
        h = halo(pg); g = ring_geom(pg)
        check('a far object still gets a full, tappable ring', bool(h) and bool(g) and g['minGap'] >= 54 and g['onScreen'], (h, g))
        check('Go near is offered', bool(h) and 'Go near' in h['items'], h)
        shot(pg, 'far')
        gn = pg.locator('#ohalo-ring .ohalo-item', has_text='Go near')
        (gn.tap if TOUCH else gn.click)(); time.sleep(0.8)
        d = [x['d'] for x in pg.evaluate(FIND_JS, SKIP) if x['name'] == t['name']]
        check('Go near brings it within reach and in view', bool(d) and d[0] <= 10, d)
        shot(pg, 'after-go-near')

    # 6. Delete from the ring
    targets = pg.evaluate(FIND_JS, SKIP); t = targets[0]
    count1 = pg.evaluate('atriumClient.som.nodes.length')
    open_on(pg, cdp, t)
    de = pg.locator('#ohalo-ring .ohalo-item', has_text='Delete')
    if de.count():
        (de.tap if TOUCH else de.click)(); time.sleep(1.0)
        check('Delete from the ring removes the object', pg.evaluate('atriumClient.som.nodes.length') == count1 - 1)
    else:
        check('Delete is offered', False, halo(pg))
    check('no page errors', not errors, errors[:3])
    br.close()

    # 8. a visitor gets Inspect's halo: About… and Copy
    br = p.chromium.launch()
    ctx = br.new_context(ignore_https_errors=True, **VIEW)
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(f'{A}/apps/client/local.html?connect=manual&halo-proto')
    pg.wait_for_function('window.atriumClient && window.stage && window.__objectHaloProto', timeout=30000)
    pg.evaluate("(u) => { const i = document.getElementById('wsUrl'); i.value = u; document.getElementById('connectBtn').click() }", f'wss://127.0.0.1:8443/w/{key}v?visitor')
    pg.wait_for_function('window.atriumClient.connected && window.atriumClient.som && stage.avatar.localNode', timeout=30000)
    time.sleep(1.2)
    pg.add_style_tag(content='#auth-notice { display: none !important; }')
    pg.evaluate("() => import('three').then(T => { window.__THREE_Box3 = T.Box3 })")
    pg.wait_for_function('!!window.__THREE_Box3')
    cdp = ctx.new_cdp_session(pg) if TOUCH else None
    vt = pg.evaluate(FIND_JS, SKIP)
    if vt:
        open_on(pg, cdp, vt[0])
        h = halo(pg)
        check('a visitor gets Inspect\'s halo (About…, Copy)', bool(h) and h['mode'] == 'inspect' and h['items'][:2] == ['About', 'Copy'], h)
        shot(pg, 'visitor')
    else:
        check('a visitor: an object in view', False)
    check('no page errors (visitor)', not errors, errors[:3])
    br.close()

    # 7. without ?halo-proto: the page is H1's
    br = p.chromium.launch()
    ctx = br.new_context(ignore_https_errors=True, **VIEW)
    pg = ctx.new_page()
    pg.goto(f'{A}/apps/client/local.html?connect=manual')
    pg.wait_for_function('window.atriumClient && window.stage', timeout=30000)
    check('without ?halo-proto: no ring, the gear as before', pg.evaluate("!document.getElementById('ohalo-ring') && !window.__objectHaloProto && !document.getElementById('halo-gear').innerHTML.includes('ohaloFront')"))
    br.close()

print('FAILS:', fails if fails else 'none')
sys.exit(1 if fails else 0)
