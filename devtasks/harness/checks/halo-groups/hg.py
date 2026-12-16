# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
#
# halo-groups browser checks (PREBRIEF-halo-groups.md HG1–HG7), on server.mjs:
#   HARNESS_ROOT=/tmp/ah python3 devtasks/harness/checks/halo-groups/hg.py [phone|landscape|desktop]
# Arrange on the ring with its mark; its halo, the small ring, by tap, right-click
# and long press; Escape and a tap outside stepping back; an item used from
# inside it; the keyboard; a peer's name shrinking with distance.
import os, sys, time, random
from playwright.sync_api import sync_playwright

ROOT = os.environ.get('HARNESS_ROOT', '/tmp/atrium-harness')
A = 'https://127.0.0.1:8443'
SIZE = sys.argv[1] if len(sys.argv) > 1 else 'desktop'
SHOTS = f'{ROOT}/shots/halo-groups'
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

with sync_playwright() as p:
    key = f'hg{random.randint(0, 1 << 30)}'
    br, ctx, pg, errors = boot(p)
    connect(pg, key)
    cdp = ctx.new_cdp_session(pg) if TOUCH else None
    t = pg.evaluate(FIND_JS, SKIP)[0]
    print(f"   target {t['name']} at {t['d']:.1f} m")

    # 1. the ring: Arrange in place of Move, Rotate and Scale, with its mark
    open_on(pg, cdp, t)
    h = halo(pg)
    check('the halo opens in Edit mode', bool(h) and h['mode'] == 'edit', h)
    check('HG3: Arrange first, and Move, Rotate, Scale not on the ring', bool(h) and h['items'][0] == 'arrange' and not set(['move', 'rotate', 'scale']) & set(h['items']), h and h['items'])
    a = item(pg, 'Arrange')
    check('HG4: Arrange carries the ring of circles (8)', a.locator('.ohalo-mark circle').count() == 8, a.locator('.ohalo-mark circle').count())
    # object-sections: Grouping (Group and Add to, the world has a lamp) is a pure group too, and so is Behaviour (OS-L3)
    marked = pg.evaluate("[...document.querySelectorAll('#ohalo-ring .ohalo-item')].filter(e => e.querySelector('.ohalo-mark')).map(e => e.dataset.id)")
    check('HG4: only the pure groups carry a mark', marked == ['arrange', 'grouping', 'behavior'], marked)
    check('HG1, N-1: Arrange is named as a group of 3, collapsed (no "…")', a.get_attribute('aria-label') == 'Arrange, 3 items' and a.get_attribute('aria-expanded') == 'false', (a.get_attribute('aria-label'), a.get_attribute('aria-expanded')))
    shot(pg, 'ring')

    # 2. a tap opens its halo: the small ring
    press_item(a); time.sleep(0.35)
    ih = pg.evaluate(ITEMH)
    check('HG1: a tap on Arrange opens its halo', bool(ih) and ih.get('group') and ih['items'] == ['move', 'rotate', 'scale'], ih)
    sub = pg.evaluate(SUB); lit = pg.evaluate(LIT); rc = pg.evaluate(RING_C)
    check('HG2: three items around Arrange, shown', len(sub) == 3 and all(s['op'] == '1' for s in sub), sub)
    check('HG2: the object\'s ring dims behind it', 'ohalo-under' in (pg.get_attribute('#ohalo-ring', 'class') or ''))
    check('the mark stays on the open group (the operator, ~20:12 PT)', bool(lit) and lit['marks'] == 8, lit)
    if sub and lit and rc:
        import math
        k = sub[0]['w'] / 54
        dmin = min(math.hypot(s['x'] - lit['x'], s['y'] - lit['y']) for s in sub)
        gap = min(math.hypot(sub[i]['x'] - sub[j]['x'], sub[i]['y'] - sub[j]['y']) for i in range(3) for j in range(i + 1, 3))
        out = (lit['x'] - rc[0], lit['y'] - rc[1])
        away = all((s['x'] - lit['x']) * out[0] + (s['y'] - lit['y']) * out[1] > 0 for s in sub)
        vw, vh = VIEW['viewport']['width'], VIEW['viewport']['height']
        on = all(s['x'] - s['w'] / 2 >= 0 and s['y'] - s['w'] / 2 >= 0 and s['x'] + s['w'] / 2 <= vw and s['y'] + s['w'] / 2 <= vh for s in sub)
        check(f'HG2: clear of Arrange and its mark ({dmin:.0f} px out)', dmin >= (27 + 10 + 27 - 4 - 1) * k, dmin)
        check(f'HG2: apart from one another ({gap:.0f} px)', gap >= 54 * k, gap)
        check('HG2: fanned away from the object', away, (out, sub))
        check('HG2: on screen', on, sub)
    shot(pg, 'arrange-open')

    # 3. a tap outside steps back to the ring
    tap_outside(pg, cdp)
    check('HG2: a tap outside steps back to the ring', pg.evaluate(ITEMH) is None and bool(halo(pg)) and 'ohalo-under' not in (pg.get_attribute('#ohalo-ring', 'class') or ''), (pg.evaluate(ITEMH), halo(pg)))

    # 4. a right-click or long press on Arrange: the same halo
    ctx_on(pg, cdp, item(pg, 'Arrange'))
    ih = pg.evaluate(ITEMH)
    check('HG1: a right-click / long press on Arrange opens the same halo', bool(ih) and ih.get('group') and len(pg.evaluate(SUB)) == 3, ih)

    check('N-1: the ring\'s Arrange says it is expanded while open', item(pg, 'Arrange').get_attribute('aria-expanded') == 'true')

    # 4b. the operator on DEV (2026-12-14): a long press drew text-selection handles.
    # Nothing selected after the press; the view's own text can't be selected, nor
    # can any selection start while the halo is open; the world's address and the
    # fields to type in still can.
    SEL = """() => {
      const us = (q) => { const e = document.querySelector(q); return e ? getComputedStyle(e).userSelect || getComputedStyle(e).webkitUserSelect : null }
      const starts = (q) => { const e = document.querySelector(q); if (!e) return null; const t = e.firstChild || e; const ev = new Event('selectstart', { bubbles: true, cancelable: true }); t.dispatchEvent(ev); return !ev.defaultPrevented }
      return { selected: String(getSelection()), hud: us('#hud-world'), item: us('.ohalo-sub .ohalo-item'), sublabel: us('.ohalo-sub-label'),
               address: us('#hud-address'), field: us('#ep-name'), hudStarts: starts('#hud-world'), fieldStarts: starts('#ep-name') }
    }"""
    sel = pg.evaluate(SEL)
    check('long press: no text selected, and the view\'s text, the items and the group\'s name are not selectable', sel['selected'] == '' and sel['hud'] == 'none' and sel['item'] == 'none' and sel['sublabel'] == 'none', sel)
    check('long press: no selection starts while the halo is open, but a field to type in still can', sel['hudStarts'] is False and sel['fieldStarts'] is True, sel)
    check('the world\'s address and the fields stay selectable', sel['address'] == 'text' and sel['field'] == 'text', sel)

    # 5. an item's own halo from inside the group, then Escape back level by level
    ctx_on(pg, cdp, sub_item(pg, 'scale'))
    ih = pg.evaluate(ITEMH)
    check('HG1: an item inside the group has its own halo (its card)', bool(ih) and ih['depth'] == 2 and ih['label'] == 'Scale' and 'Resize' in ih['note'], ih)
    shot(pg, 'scale-card')
    pg.keyboard.press('Escape'); time.sleep(0.25)
    ih = pg.evaluate(ITEMH)
    check('Escape: back to the group', bool(ih) and ih['depth'] == 1 and ih.get('group'), ih)
    check('N-4: what a check reads is the group\'s again (its items)', bool(ih) and ih.get('items') == ['move', 'rotate', 'scale'], ih)
    if not TOUCH:
        check('focus comes back to the item the card came from', pg.evaluate("document.activeElement?.dataset?.id") == 'scale', pg.evaluate("document.activeElement?.dataset?.id"))
    pg.keyboard.press('Escape'); time.sleep(0.25)
    check('Escape: back to the ring', pg.evaluate(ITEMH) is None and bool(halo(pg)))

    # 5b. a tap on the lit Arrange steps back (S-4)
    press_item(item(pg, 'Arrange')); time.sleep(0.35)
    press_item(pg.locator('.ohalo-sub .ohalo-lit')); time.sleep(0.3)
    check('a tap on the lit Arrange steps back to the ring', pg.evaluate(ITEMH) is None and bool(halo(pg)) and item(pg, 'Arrange').get_attribute('aria-expanded') == 'false')
    press_item(item(pg, 'Arrange')); time.sleep(0.35)
    ctx_on(pg, cdp, pg.locator('.ohalo-sub .ohalo-lit'))
    check('a right-click / long press on the lit Arrange steps back too (both buttons alike)', pg.evaluate(ITEMH) is None and bool(halo(pg)) and item(pg, 'Arrange').get_attribute('aria-expanded') == 'false', pg.evaluate(ITEMH))

    # 5c. N-2: a press on the mark, just past the button's rim, opens the group too
    bb = item(pg, 'Arrange').bounding_box()
    mx, my = bb['x'] + bb['width'] / 2 + bb['width'] / 2 + 5, bb['y'] + bb['height'] / 2
    if TOUCH: cdp_press(pg, cdp, mx, my, 0.05)
    else: pg.mouse.click(mx, my)
    time.sleep(0.35)
    check('N-2: a tap on the mark opens the group (not the scrim, which would close the halo)', bool(pg.evaluate(ITEMH)) and pg.evaluate(ITEMH).get('group') and bool(halo(pg)), (pg.evaluate(ITEMH), halo(pg)))

    # 5d. S-1: a resize (a phone turned) with the group open: it follows the ring and stays on screen
    v0 = dict(VIEW['viewport'])
    pg.set_viewport_size({'width': v0['height'], 'height': v0['width']} if TOUCH else {'width': 1000, 'height': 700})
    time.sleep(0.6)
    lit = pg.evaluate(LIT)
    rb = item(pg, 'Arrange').bounding_box()
    sub = pg.evaluate(SUB)
    vw, vh = pg.viewport_size['width'], pg.viewport_size['height']
    same = bool(lit) and abs(lit['x'] - (rb['x'] + rb['width'] / 2)) < 2 and abs(lit['y'] - (rb['y'] + rb['height'] / 2)) < 2
    on = bool(sub) and all(q['x'] - q['w'] / 2 >= 0 and q['y'] - q['w'] / 2 >= 0 and q['x'] + q['w'] / 2 <= vw and q['y'] + q['w'] / 2 <= vh for q in sub)
    check('S-1: after a resize the lit Arrange sits on the ring\'s Arrange', same, (lit, rb))
    check('S-1: and its items stay on screen', on, sub)
    shot(pg, 'after-resize')
    pg.set_viewport_size(v0); time.sleep(0.5)
    pg.keyboard.press('Escape'); time.sleep(0.2)
    pg.keyboard.press('Escape'); time.sleep(0.2)

    # 5e. M-1: an object high in the view: the small ring turns inward and every item stays on screen
    PROJ = """(n) => { const T = window.__THREE_Box3, o = stage.scene.getObjectByName(n), cam = stage.camera
      const b = document.getElementById('viewport').getBoundingClientRect(); const box = new T().setFromObject(o); const c = box.getCenter(o.position.clone()).project(cam)
      return { x: b.left + (c.x + 1) / 2 * b.width, y: b.top + (1 - c.y) / 2 * b.height, z: c.z } }"""
    high = None
    for pitch in [-0.25, -0.4, -0.55, -0.7, -0.85, -1.0]:
        pg.evaluate(f'() => {{ stage.nav.pitch = {pitch} }}'); time.sleep(0.35)
        q = pg.evaluate(PROJ, t['name'])
        if q['z'] < 1 and 40 < q['y'] < 0.22 * VIEW['viewport']['height'] and pg.evaluate(f"document.elementFromPoint({q['x']}, {q['y']})?.tagName") == 'CANVAS':
            high = q; break
    if high:
        open_on(pg, cdp, {'x': high['x'], 'y': high['y']})
        if halo(pg):
            press_item(item(pg, 'Arrange')); time.sleep(0.35)
            sub = pg.evaluate(SUB)
            vw, vh = VIEW['viewport']['width'], VIEW['viewport']['height']
            on = len(sub) == 3 and all(q['x'] - q['w'] / 2 >= 0 and q['y'] - q['w'] / 2 >= 0 and q['x'] + q['w'] / 2 <= vw and q['y'] + q['w'] / 2 <= vh for q in sub)
            print(f"   object at y {high['y']:.0f}; Arrange's items at", [(q['id'], round(q['x']), round(q['y'])) for q in sub])
            check('M-1: an object high in the view: all of Arrange\'s items on screen', on, sub)
            shot(pg, 'high-object')
            press_item(sub_item(pg, 'rotate')); time.sleep(0.4)
            check('M-1: and Rotate can be tapped', halo(pg) is None and pg.evaluate("__ep().gizmo?.mode") == 'rotate', pg.evaluate("__ep().gizmo?.mode"))
        else:
            check('M-1: the halo opens on the high object', False, halo(pg))
    else:
        print('   (no pitch put the object high enough to test M-1 here)')
    pg.evaluate('() => { stage.nav.pitch = -0.15 }'); time.sleep(0.3)
    t = pg.evaluate(FIND_JS, SKIP)[0]
    if halo(pg): pg.keyboard.press('Escape'); time.sleep(0.2)
    open_on(pg, cdp, t)

    # 6. using an item from inside the group: as from the ring (HG-L4)
    press_item(item(pg, 'Arrange')); time.sleep(0.35)
    press_item(sub_item(pg, 'rotate')); time.sleep(0.5)
    g = pg.evaluate("(() => { const g = __ep().gizmo; return g ? { mode: g.mode, visible: g.visible, enabled: g.enabled } : null })()")
    check('HG-L4: Rotate from Arrange closes the halo and shows the turning handles', halo(pg) is None and pg.evaluate(ITEMH) is None and bool(g) and g['mode'] == 'rotate' and g['visible'], (halo(pg), g))
    open_on(pg, cdp, t)
    check('HG-L4: the next halo is the object\'s ring, not Arrange\'s', bool(halo(pg)) and pg.evaluate(ITEMH) is None)

    # 7. the keyboard (HG-L7)
    if not TOUCH:
        item(pg, 'Arrange').focus()
        pg.keyboard.press('Enter'); time.sleep(0.3)
        ih = pg.evaluate(ITEMH)
        check('HG-L7: Enter on Arrange opens it, focus on its first item', bool(ih) and ih.get('group') and pg.evaluate("document.activeElement?.dataset?.id") == 'move', (ih, pg.evaluate("document.activeElement?.dataset?.id")))
        # S-2: Shift+F10 on an item inside the group opens that item's halo
        pg.keyboard.press('ArrowRight') if False else None
        sub_item(pg, 'rotate').focus()
        pg.keyboard.press('Shift+F10'); time.sleep(0.3)
        ih = pg.evaluate(ITEMH)
        check('S-2: Shift+F10 on Rotate inside Arrange opens Rotate\'s halo', bool(ih) and ih['depth'] == 2 and ih['label'] == 'Rotate', ih)
        pg.keyboard.press('Escape'); time.sleep(0.25)
        pg.keyboard.press('Escape'); time.sleep(0.25)
        check('HG-L7: Escape steps back, focus on Arrange again', pg.evaluate(ITEMH) is None and pg.evaluate("document.activeElement?.dataset?.id") == 'arrange', pg.evaluate("document.activeElement?.dataset?.id"))
    pg.keyboard.press('Escape'); time.sleep(0.25)

    # 8. HG7: another avatar's name shrinks with distance, and is hidden far off
    pg2 = ctx.new_page()
    pg2.on('pageerror', lambda e: errors.append('peer: ' + str(e)))
    pg2.goto(f'{A}/apps/client/local.html?connect=manual'); pg2.wait_for_function('window.atriumClient && window.stage', timeout=30000)
    connect(pg2, key); pg2.wait_for_function('window.atriumClient.connected && stage.avatar.localNode', timeout=30000)
    name2 = pg2.evaluate('atriumClient.displayName ?? stage.avatar.localNode.name')
    time.sleep(1.5)
    LBL = """(n) => { const d = [...document.getElementById('viewport').querySelectorAll('div')].find(e => e.textContent === n && e.style.position === 'absolute'); return d ? { t: d.style.transform, o: d.style.opacity, shown: d.style.display !== 'none' } : null }"""
    def put_peer(dist):
        me = pg.evaluate('[...stage.avatar.localNode.translation]')
        pg.evaluate('() => { stage.nav.yaw = 0; stage.nav.pitch = 0 }')
        pg2.evaluate(f"() => {{ stage.avatar.localNode.translation = [{me[0]}, {me[1]}, {me[2]} - {dist}] }}")
        time.sleep(1.6)
        return pg.evaluate(LBL, name2)
    near_ = put_peer(3); mid = put_peer(12); far = put_peer(90)
    print('   peer label at 3 / 12 / 90 m:', near_, mid, far)
    check('HG7: a peer\'s label is full size up close', bool(near_) and near_['shown'] and 'scale' not in near_['t'], near_)
    check('HG7: smaller farther off', bool(mid) and mid['shown'] and 'scale(0.' in mid['t'], mid)
    check('HG7: gone far away', bool(far) and not far['shown'], far)
    pg2.close()

    check('no page errors', not errors, errors[:3])
    br.close()

print(f"\n{SIZE}: {'ALL PASS' if not fails else f'{len(fails)} FAIL: ' + '; '.join(fails)}")
