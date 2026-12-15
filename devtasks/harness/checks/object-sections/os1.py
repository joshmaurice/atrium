# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
#
# object-sections browser checks (PREBRIEF-object-sections.md), on server.mjs:
#   HARNESS_ROOT=/tmp/ah python3 devtasks/harness/checks/object-sections/os1.py [phone|landscape|desktop]
# Step 1: Group alone on a plain object's ring; Grouping on a group's and a
# part's; Go in and Go out, their drawings, and the same in Inspect.
import os, sys, time, random
from playwright.sync_api import sync_playwright

ROOT = os.environ.get('HARNESS_ROOT', '/tmp/atrium-harness')
A = 'https://127.0.0.1:8443'
SIZE = sys.argv[1] if len(sys.argv) > 1 else 'desktop'
SHOTS = f'{ROOT}/shots/object-sections'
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


SUB = "(() => [...document.querySelectorAll('.ohalo-sub .ohalo-sub-item')].map(e => { const r = e.getBoundingClientRect(); return { id: e.dataset.id, x: r.left + r.width/2, y: r.top + r.height/2, w: r.width, op: getComputedStyle(e).opacity } }))()"
LIT = "(() => { const e = document.querySelector('.ohalo-sub .ohalo-lit'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2, marks: e.querySelectorAll('.ohalo-mark circle').length } })()"
RING_C = "(() => { const it = [...document.querySelectorAll('#ohalo-ring .ohalo-item')].map(e => { const r = e.getBoundingClientRect(); return [r.left + r.width/2, r.top + r.height/2] }); return it.length ? [it.reduce((s,p)=>s+p[0],0)/it.length, it.reduce((s,p)=>s+p[1],0)/it.length] : null })()"
ITEMH = 'window.__itemHalo'

def tap_outside(pg, cdp):
    x, y = (VIEW['viewport']['width'] - 12, VIEW['viewport']['height'] - 12)
    if TOUCH: cdp_press(pg, cdp, x, y, 0.05)
    else: pg.mouse.click(x, y)
    time.sleep(0.3)

def sub_item(pg, id_):
    return pg.locator(f'.ohalo-sub .ohalo-sub-item[data-id="{id_}"]')


SEL = "(() => { const h = window.__objectHalo; return h && h.node })()"
DRAWN = "(sel) => { const e = document.querySelector(sel + ' .ohalo-drawing'); if (!e) return null; const r = e.getBoundingClientRect(); return { w: r.width, h: r.height, rects: e.querySelectorAll('rect').length, d: e.querySelector('path')?.getAttribute('d') ?? '', stroke: getComputedStyle(e).stroke } }"

def inside_view(pts):
    w, h = VIEW['viewport']['width'], VIEW['viewport']['height']
    return all(s['x'] - s['w'] / 2 >= -0.5 and s['y'] - s['w'] / 2 >= -0.5 and s['x'] + s['w'] / 2 <= w + 0.5 and s['y'] + s['w'] / 2 <= h + 0.5 for s in pts)

def open_grouping(pg):
    press_item(item(pg, 'Grouping')); time.sleep(0.4)
    return pg.evaluate(ITEMH)

with sync_playwright() as p:
    br, ctx, pg, errors = boot(p)
    key = f'os{random.randint(0, 1 << 30)}'
    connect(pg, key)
    cdp = ctx.new_cdp_session(pg) if TOUCH else None
    # OS-D6: the world's own group goes first, or Add to would join Group (os3.py)
    pg.evaluate("atriumClient.removeNode('lamp-01')"); pg.wait_for_function("!atriumClient.som.getNodeByName('lamp-01')")
    t = pg.evaluate(FIND_JS, SKIP)[0]
    crate = t['name']

    # 1. a plain object: Group itself, no group around it (OS-L2)
    open_on(pg, cdp, t)
    h = halo(pg)
    check('OS-L2: a plain object has Group on the ring, not Grouping', bool(h) and 'group' in h['items'] and 'grouping' not in h['items'], h and h['items'])
    check('OS-L2: that Group carries no group mark', item(pg, 'Group').locator('.ohalo-mark').count() == 0)
    shot(pg, 'plain')

    # 2. Group runs; the ring moves to the new group, now with Grouping
    press_item(item(pg, 'Group'))
    pg.wait_for_function("(n) => window.__objectHalo && window.__objectHalo.node !== n && window.__objectHalo.items.includes('grouping')", arg=crate, timeout=8000)
    time.sleep(0.4)
    grp = pg.evaluate(SEL)
    g = item(pg, 'Grouping')
    check('OS1: a group has Grouping, marked', g.locator('.ohalo-mark circle').count() == 8)
    d = pg.evaluate(DRAWN, '#ohalo-ring [data-id="grouping"]')
    check('OS3: its icon is a drawing, shown', bool(d) and d['rects'] == 5 and d['w'] > 10, d)
    shot(pg, 'group-ring')
    ih = open_grouping(pg)
    check('OS1: it opens to Group, Ungroup and Go in', bool(ih) and ih['items'] == ['group', 'ungroup', 'go-in'], ih)
    check('its items are on the view', inside_view(pg.evaluate(SUB)), pg.evaluate(SUB))
    shot(pg, 'grouping-open')

    # 3. Go in selects the part, and the ring is the part's
    press_item(sub_item(pg, 'go-in')); time.sleep(0.5)
    check('OS2: Go in moves the ring to the part', pg.evaluate(SEL) == crate, (pg.evaluate(SEL), crate))
    ih = open_grouping(pg)
    check('OS1: a part has Group, Add to and Go out', bool(ih) and ih['items'] == ['group', 'add-to', 'go-out'], ih)
    d = pg.evaluate(DRAWN, '.ohalo-sub [data-id="go-out"]')
    check('OS3: Go out is a drawing, its arrow outward', bool(d) and d['rects'] == 2 and d['d'].startswith('M10.2 10.2L4.2 4.2'), d)
    shot(pg, 'part-open')

    # 4. Go out selects the group again; nothing in the world changed on the way
    n0 = pg.evaluate("document.getElementById('ep-undo').title")
    press_item(sub_item(pg, 'go-out')); time.sleep(0.5)
    check('OS2: Go out moves the ring back to the group', pg.evaluate(SEL) == grp, (pg.evaluate(SEL), grp))
    check('OS2: going in and out is no edit', pg.evaluate("document.getElementById('ep-undo').title") == n0)

    # 5. all five: a group inside a group
    open_grouping(pg); press_item(sub_item(pg, 'group'))
    pg.wait_for_function("(n) => window.__objectHalo && window.__objectHalo.node !== n", arg=grp, timeout=8000); time.sleep(0.5)
    outer = pg.evaluate(SEL)
    open_grouping(pg); press_item(sub_item(pg, 'go-in')); time.sleep(0.5)
    check('Go in goes one level only', pg.evaluate(SEL) == grp, (pg.evaluate(SEL), grp))
    ih = open_grouping(pg)
    check('OS1: a group in a group has all five', bool(ih) and ih['items'] == ['group', 'add-to', 'ungroup', 'go-in', 'go-out'], ih)
    sub = pg.evaluate(SUB)
    check('all five are on the view', inside_view(sub), (ih, sub))
    gap = min(((a['x'] - b['x']) ** 2 + (a['y'] - b['y']) ** 2) ** .5 for i, a in enumerate(sub) for b in sub[i + 1:])
    check('and they do not overlap', gap >= sub[0]['w'] - 1, gap)
    shot(pg, 'all-five')

    # 6. Ungroup from inside Grouping
    press_item(sub_item(pg, 'ungroup')); time.sleep(1.2)
    check('Ungroup takes the inner group apart', pg.evaluate("(n) => !atriumClient.som.getNodeByName(n)", grp))
    check('the outer group is still there', pg.evaluate("(n) => !!atriumClient.som.getNodeByName(n)", outer))
    check('no page errors', not errors, errors)

    # 7. a visitor in the same world, where the crate is in the outer group: Inspect
    br2, ctx2, pg2, errors2 = boot(p)
    connect(pg2, key + '?visitor')
    cdp2 = ctx2.new_cdp_session(pg2) if TOUCH else None
    near = [x for x in pg2.evaluate(FIND_JS, SKIP) if x['name'] in (outer, crate)]
    check('the visitor sees the group', bool(near), near)
    if near:
        open_on(pg2, cdp2, near[0])
        h = halo(pg2)
        check('OS1: in Inspect a lone Go in is on the ring itself', bool(h) and h['mode'] == 'inspect' and 'go-in' in h['items'] and 'grouping' not in h['items'], h)
        press_item(item(pg2, 'Go in')); time.sleep(0.5)
        h = halo(pg2)
        check('OS2: a visitor goes in, then has Go out, and nothing that edits', bool(h) and h['node'] == crate and 'go-out' in h['items'] and not set(h['items']) & {'group', 'ungroup', 'grouping', 'delete'}, h)
        shot(pg2, 'visitor-part')
        press_item(item(pg2, 'Go out')); time.sleep(0.5)
        check('OS2: and back out', pg2.evaluate(SEL) == outer, (pg2.evaluate(SEL), outer))
    check('no page errors (visitor)', not errors2, errors2)
    br2.close()
    br.close()

print('ALL PASS' if not fails else f'{len(fails)} FAIL: {fails}')
sys.exit(1 if fails else 0)
