# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
#
# halos-2 §13 browser checks (PREBRIEF-halos-2.md §13.1, §13.2), on server.mjs:
#   HARNESS_ROOT=/tmp/ah python3 devtasks/harness/checks/halos-2/s13.py [phone|landscape|desktop]
# The outline stays on a medium object near you; the object's own shape is the
# spotlight (bright inside, dimmed outside, its whole shape through something
# in front); the ground lights the ground. Screenshots to $HARNESS_ROOT/shots/halos-2/.
import io, os, sys, time, random
from PIL import Image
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
DPR = VIEW['device_scale_factor']
fails = []

def check(label, ok, seen=''):
    print(f"  {'PASS' if ok else 'FAIL'}  [{SIZE}] {label}" + ('' if ok else f'   (saw: {seen})'))
    if not ok: fails.append(label)

THICK = "(() => { let vis = 0; stage.scene.traverse(c => { if (c.name === '__selection-outline' && c.visible) vis++ }); return vis })()"
HALO = 'window.__objectHalo'
# §13.1 — the box clipped at the near plane, then projected (as object-halo.js does)
COVERS_JS = """(name) => { const T = window.__T, o = stage.scene.getObjectByName(name), cam = stage.camera
  cam.updateMatrixWorld(); const box = new T.Box3().setFromObject(o), near = -cam.near, c = [], pts = []
  for (let i = 0; i < 8; i++) c.push(new T.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(cam.matrixWorldInverse))
  for (const v of c) if (v.z <= near) pts.push(v.clone())
  for (let i = 0; i < 8; i++) for (const b of [1, 2, 4]) { const j = i | b; if (j === i) continue
    const a = c[i], d = c[j]; if ((a.z <= near) === (d.z <= near)) continue; pts.push(a.clone().lerp(d, (near - a.z) / (d.z - a.z))) }
  if (!pts.length) return false
  let x0 = 9, y0 = 9, x1 = -9, y1 = -9
  for (const p of pts) { p.applyMatrix4(cam.projectionMatrix); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y) }
  return x0 <= -1 && x1 >= 1 && y0 <= -1 && y1 >= 1 }"""

# The on-screen box and centre of a named object, and of every visible mesh's centre.
BOX_JS = """(name) => {
  const T = window.__T, cam = stage.camera, o = stage.scene.getObjectByName(name); if (!o) return null
  o.updateWorldMatrix(true, true)
  const box = new T.Box3().setFromObject(o), b = document.getElementById('viewport').getBoundingClientRect()
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9
  for (let i = 0; i < 8; i++) { const v = new T.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(cam)
    const x = b.left + (v.x + 1) / 2 * b.width, y = b.top + (1 - v.y) / 2 * b.height; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
  const c = box.getCenter(new T.Vector3()), p = c.clone().project(cam)
  return { x0, y0, x1, y1, cx: b.left + (p.x + 1) / 2 * b.width, cy: b.top + (1 - p.y) / 2 * b.height, c: [c.x, c.y, c.z], r: box.getBoundingSphere(new T.Sphere()).radius }
}"""

def snap(pg):
    return Image.open(io.BytesIO(pg.screenshot())).convert('RGB')

def lum(img, x, y, k=3):
    s = n = 0
    for dx in range(-k, k + 1):
        for dy in range(-k, k + 1):
            r, g, b = img.getpixel((int(x * DPR) + dx, int(y * DPR) + dy)); s += 0.2126 * r + 0.7152 * g + 0.0722 * b; n += 1
    return s / n

def cdp_press(cdp, x, y, hold):
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y, 'id': 1}]})
    time.sleep(hold)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})

def open_on(pg, cdp, x, y):
    if TOUCH: cdp_press(cdp, x, y, 0.75)
    else: pg.mouse.move(x, y); pg.mouse.down(button='right'); pg.mouse.up(button='right')
    time.sleep(0.4)

def stand(pg, at, yaw_to):
    """Put the avatar at `at` (x, z), facing the point `yaw_to` (x, y, z), level."""
    pg.evaluate("""([at, to]) => { const a = stage.avatar.localNode
      a.translation = [at[0], a.translation[1], at[1]]
      stage.nav.yaw = Math.atan2(-(to[0] - at[0]), -(to[2] - at[1])); stage.nav.pitch = -0.15 }""", [at, yaw_to])
    time.sleep(0.5)

with sync_playwright() as p:
    br = p.chromium.launch()
    ctx = br.new_context(ignore_https_errors=True, **VIEW)
    pg = ctx.new_page()
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(f'{A}/apps/client/local.html?connect=manual')
    pg.wait_for_function('window.atriumClient && window.stage', timeout=30000)
    key = f'sp{random.randint(0, 1 << 30)}'   # space.gltf: a crate and a lamp on open ground
    pg.evaluate("(u) => { const i = document.getElementById('wsUrl'); i.value = u; document.getElementById('connectBtn').click() }", f'wss://127.0.0.1:8443/w/{key}')
    pg.wait_for_function('window.atriumClient.connected && window.atriumClient.som && stage.avatar.localNode', timeout=30000)
    time.sleep(1.2)
    pg.add_style_tag(content='#auth-notice { display: none !important; }')
    pg.evaluate("() => import('three').then(T => { window.__T = T })")
    pg.wait_for_function('!!window.__T')
    cdp = ctx.new_cdp_session(pg) if TOUCH else None
    W, H = VIEW['viewport']['width'], VIEW['viewport']['height']

    check('§13.2: the renderer has a stencil buffer', pg.evaluate('!!stage.renderer.getContext().getContextAttributes().stencil'))
    names = pg.evaluate("atriumClient.som.nodes.filter(n => n && !/^(User-|avatar-)/.test(n.name) && !n.parent?.name).map(n => n.name)")
    print('   objects:', names)
    crate = next((n for n in names if 'crate' in n.lower()), None) or next(n for n in names if n not in ('ground-plane',))
    lamp = next((n for n in names if n == 'lamp-stand' or 'lamp' in n.lower()), None)

    # 1. a medium object near you: its box is several hundred px, not the whole view.
    #    The crate is made 3 m tall on this page only (its three.js object).
    pg.evaluate("(n) => { const o = stage.scene.getObjectByName(n); o.scale.multiplyScalar(6); o.position.y += 1.25 }", crate)
    time.sleep(0.2)
    b0 = pg.evaluate(BOX_JS, crate)
    for dist in (6.0, 7.5, 5.0, 9.0, 4.0, 11.0):
        stand(pg, [b0['c'][0], b0['c'][2] + dist], b0['c'])
        b = pg.evaluate(BOX_JS, crate)
        w = b['x1'] - b['x0']
        if b['x0'] > 0 and b['y0'] > 0 and b['x1'] < W and b['y1'] < H and w > 240: break
    w = b['x1'] - b['x0']; h = b['y1'] - b['y0']
    print(f"   {crate}: on screen {w:.0f} × {h:.0f} px")
    before = snap(pg)
    open_on(pg, cdp, b['cx'], b['cy'])
    hl = pg.evaluate(HALO)
    check(f'the halo opens on {crate}', bool(hl) and hl['node'] == crate, hl)
    time.sleep(0.3)
    check('§13.1: a medium object near you keeps its outline after the release', pg.evaluate(THICK) >= 1, pg.evaluate(THICK))
    check('§13.2: the spotlight is the object\'s shape', bool(hl) and pg.evaluate(HALO + '.spotlight') == 'shape', pg.evaluate(HALO))
    check('§13.2: the scrim draws no circle', pg.evaluate("getComputedStyle(document.getElementById('ohalo-scrim')).backgroundImage") == 'none',
          pg.evaluate("getComputedStyle(document.getElementById('ohalo-scrim')).backgroundImage")[:60])
    after = snap(pg)
    after.save(f'{SHOTS}/{SIZE}-s13-01-medium.png')
    # inside: the object's centre; outside: a canvas point clear of the box and the ring
    inside = (lum(after, b['cx'], b['cy']) + 1) / (lum(before, b['cx'], b['cy']) + 1)
    pts = pg.evaluate("""([x0, y0, x1, y1]) => { const out = []
      for (const fy of [0.08, 0.15, 0.85, 0.92]) for (const fx of [0.06, 0.94, 0.2, 0.8]) {
        const x = innerWidth * fx, y = innerHeight * fy
        if (x > x0 - 20 && x < x1 + 20 && y > y0 - 20 && y < y1 + 20) continue
        const e = document.elementFromPoint(x, y); if (e?.id === 'ohalo-scrim') out.push([x, y]) }
      return out }""", [b['x0'], b['y0'], b['x1'], b['y1']])
    ratios = sorted(((lum(after, x, y) + 1) / (lum(before, x, y) + 1)) for x, y in pts if lum(before, x, y) > 12)
    outside = ratios[len(ratios) // 2] if ratios else None
    print(f'   brightness after/before: inside {inside:.2f}, outside {outside and round(outside, 2)} ({len(ratios)} points)')
    check('§13.2: the object stays bright', inside > 0.9, inside)
    check('§13.2: the view outside is dimmed (about 45 %)', outside is not None and 0.4 < outside < 0.7, outside)
    check('§13.2: the page\'s other layers are dimmed by CSS', pg.evaluate("getComputedStyle(document.getElementById('hud')).filter") == 'brightness(0.55)',
          pg.evaluate("getComputedStyle(document.getElementById('hud')).filter"))

    # 2. an item's halo keeps the spotlight (R27)
    loc = pg.locator('#ohalo-ring .ohalo-item').first
    bb = loc.bounding_box()
    if TOUCH: cdp_press(cdp, bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2, 0.75)
    else: pg.mouse.click(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2, button='right')
    time.sleep(0.4)
    check('§13.2: under an item\'s halo the object stays lit', bool(pg.evaluate('window.__itemHalo')) and pg.evaluate(HALO + '?.spotlight') == 'shape')
    pg.keyboard.press('Escape'); time.sleep(0.2)
    pg.keyboard.press('Escape'); time.sleep(0.3)
    check('closed: no spotlight left behind', pg.evaluate(HALO) is None
          and not pg.evaluate("document.getElementById('viewport').classList.contains('ohalo-shape-on')")
          and pg.evaluate("getComputedStyle(document.getElementById('hud')).filter") == 'none')

    # 3. the whole shape, through something in front: the lamp moved (on this page only) before the crate
    if lamp:
        bc = pg.evaluate(BOX_JS, crate)
        pg.evaluate("""([name, c]) => { const o = stage.scene.getObjectByName(name), T = window.__T, cam = stage.camera.getWorldPosition(new T.Vector3())
          const t = new T.Vector3(...c).lerp(cam, 0.45); const w = o.getWorldPosition(new T.Vector3()); o.position.add(t.sub(w)); o.position.y = o.position.y - (o.getWorldPosition(new T.Vector3()).y - 0) }""", [lamp, bc['c']])
        time.sleep(0.3)
        bl = pg.evaluate(BOX_JS, lamp)
        before = snap(pg)
        # open on a part of the crate the lamp doesn't cover
        cands = [(bc['x0'] + f * (bc['x1'] - bc['x0']), bc['y0'] + g * (bc['y1'] - bc['y0'])) for f in (0.15, 0.85, 0.3, 0.7) for g in (0.5, 0.3, 0.7)]
        print(f"   crate box x {bc['x0']:.0f}–{bc['x1']:.0f}, lamp box x {bl['x0']:.0f}–{bl['x1']:.0f}")
        pg.evaluate("(n) => window.__objectHalo_.openOn(atriumClient.som.getNodeByName(n), null)", crate)
        time.sleep(0.4)
        hl = pg.evaluate(HALO)
        after = snap(pg)
        after.save(f'{SHOTS}/{SIZE}-s13-02-through.png')
        # a point on the lamp, inside the crate's box: lit in the crate's shape
        lx, ly = (bl['cx'], max(bl['y0'], bc['y0']) + 0.5 * (min(bl['y1'], bc['y1']) - max(bl['y0'], bc['y0'])))
        r = (lum(after, lx, ly) + 1) / (lum(before, lx, ly) + 1)
        print(f'   halo on {hl and hl["node"]}; the lamp before the crate at ({lx:.0f}, {ly:.0f}): after/before {r:.2f}')
        check('§13.2: where something stands in front, the whole shape is still lit', bool(hl) and hl['node'] == crate and r > 0.9, (hl and hl['node'], r))
        pg.keyboard.press('Escape'); time.sleep(0.3)

    # 4. the ground: it lights up, and its outline is hidden (its box covers the view)
    stand(pg, [0, 1.5], [0, 0, -6])
    gp = pg.evaluate("""() => { for (let y = 0.95; y > 0.5; y -= 0.03) for (const x of [0.15, 0.85, 0.3, 0.7]) { const e = document.elementFromPoint(innerWidth * x, innerHeight * y); if (e?.tagName === 'CANVAS') return [innerWidth * x, innerHeight * y] } return null }""")
    if gp:
        open_on(pg, cdp, *gp)
        hl = pg.evaluate(HALO)
        if hl and hl['node'] == 'ground-plane':
            check('§13.2: the ground lights the ground', hl.get('spotlight') == 'shape', hl)
            covers = pg.evaluate(COVERS_JS, 'ground-plane')
            print(f"   the ground's box covers the view: {covers}")
            check('§13.1: the ground\'s outline is hidden exactly when its box covers the view', (pg.evaluate(THICK) == 0) == covers, (pg.evaluate(THICK), covers))
            snap(pg).save(f'{SHOTS}/{SIZE}-s13-03-ground.png')
        else:
            check('the ground opens its own halo', False, hl)
        pg.keyboard.press('Escape'); time.sleep(0.2)

    # 5. N-1 (the fresh check of §13): a wall beside you that runs behind you
    #    keeps its outline (it doesn't cover the view)
    pg.evaluate("""(n) => { const o = stage.scene.getObjectByName(n); o.scale.set(0.5, 8, 120); o.position.set(3, 1, 0) }""", crate)
    stand(pg, [0, 0], [0, 0, -10])
    pg.evaluate("(n) => window.__objectHalo_.openOn(atriumClient.som.getNodeByName(n), null)", crate)
    time.sleep(0.4)
    if pg.evaluate(HALO):
        covers = pg.evaluate(COVERS_JS, crate)
        check('N-1: a wall beside you, running behind you, keeps its outline', not covers and pg.evaluate(THICK) >= 1, (covers, pg.evaluate(THICK)))
        snap(pg).save(f'{SHOTS}/{SIZE}-s13-04-wall.png')
    else:
        check('the wall\'s halo opens', False, pg.evaluate(HALO))
    pg.keyboard.press('Escape'); time.sleep(0.2)

    check('no page errors', not errors, errors[:3])
    br.close()

print(f"\n{SIZE}: {'ALL PASS' if not fails else f'{len(fails)} FAIL: ' + '; '.join(fails)}")
