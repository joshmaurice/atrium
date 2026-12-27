# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
#
# edit-mode (PREBRIEF-edit-auto-off.md), on the REAL server behind authserver.mjs with HOOKS=1, as halo-small/hs1.py:
#   HARNESS_ROOT=/tmp/ah python3 devtasks/harness/checks/edit-mode/em1.py [phone|desktop]
import os, sys, time, random
from playwright.sync_api import sync_playwright

ROOT = os.environ.get('HARNESS_ROOT', '/tmp/atrium-harness')
A = 'https://127.0.0.1:8443'; W = 'wss://127.0.0.1:8443'
SIZE = sys.argv[1] if len(sys.argv) > 1 else 'desktop'
SHOTS = f'{ROOT}/shots/edit-mode'; os.makedirs(SHOTS, exist_ok=True)
VIEW = {'phone': dict(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True),
        'desktop': dict(viewport={'width': 1280, 'height': 800}, device_scale_factor=1)}[SIZE]
TOUCH = SIZE != 'desktop'
USER = f'em{random.randint(0, 1 << 30)}'; HOME = f'{W}/worlds/{USER}/home'
fails = []; n = [0]
def check(label, ok, seen=''):
    print(f"  {'PASS' if ok else 'FAIL'}  [{SIZE}] {label}" + ('' if ok else f'   (saw: {seen})'), flush=True)
    if not ok: fails.append(label)
EDIT = "document.getElementById('edit-toggle-btn').classList.contains('active')"
SEL = "window.__ep().selected?.name ?? null"
HINTS = "[...document.querySelectorAll('.halo-hint')].filter(e => e.offsetWidth).length"
WHERE = """(name) => { const o = stage.scene.getObjectByName(name); stage.scene.updateMatrixWorld(true); const p = o.position.clone(); o.getWorldPosition(p); p.project(stage.camera)
  const b = document.getElementById('viewport').getBoundingClientRect(); return { x: b.left + (p.x + 1) / 2 * b.width, y: b.top + (1 - p.y) / 2 * b.height } }"""

with sync_playwright() as p:
    br = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    ctx = br.new_context(ignore_https_errors=True, **VIEW); pg = ctx.new_page(); errs = []
    def ready():
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(A + '/apps/client/local.html'); pg.wait_for_function('window.atriumClient && window.__halos', timeout=30000)
    def shot(name): n[0] += 1; pg.screenshot(path=f'{SHOTS}/{SIZE}-{n[0]:02d}-{name}.png')
    def press(sel): (pg.tap if TOUCH else pg.click)(sel); time.sleep(0.5)
    def tap(x, y): (pg.touchscreen.tap if TOUCH else pg.mouse.click)(x, y); time.sleep(0.5)
    def tap_on(name): q = pg.evaluate(WHERE, name); tap(q['x'], q['y'])
    def hold(name):
        q = pg.evaluate(WHERE, name)
        if TOUCH:
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': q['x'], 'y': q['y'], 'id': 1}]}); time.sleep(0.9)
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        else: pg.mouse.click(q['x'], q['y'], button='right')
        time.sleep(0.8)
    def item(i):   # on the ring, or in one of its groups
        at = f'.ohalo-item[data-id="{i}"], .ohalo-sub-item[data-id="{i}"]'
        for g in range(pg.locator('#ohalo-ring .ohalo-group').count() + 1):
            if pg.locator(at).count(): return press(f':is({at}) >> nth=0')
            press(f'#ohalo-ring .ohalo-group >> nth={g}')
            if pg.locator(at).count(): return press(f':is({at}) >> nth=0')
            pg.keyboard.press('Escape'); time.sleep(0.3)
    def names(): return pg.evaluate("atriumClient.som.nodes.map(n => n.name).filter(n => !/^(User-|avatar-)/.test(n))")
    def edit(): return pg.evaluate(EDIT)
    def arc(i): pg.evaluate('window.__objectHalo_.close()'); press('#halo-planet'); press(f'#halo-arc .halo-item[data-id="{i}"]')
    SKY = (VIEW['viewport']['width'] * 0.5, VIEW['viewport']['height'] * 0.22)   # nothing there

    ready(); pg.evaluate("""async (u) => fetch('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u, password: 'correct-horse-battery-9' }) })""", USER)
    pg.close(); pg = ctx.new_page(); ready()
    pg.wait_for_function('(u) => atriumClient.connected && atriumClient.som && atriumClient.wsUrl.replace(/\\/$/, "") === u', arg=HOME, timeout=15000); time.sleep(1.5)
    cdp = ctx.new_cdp_session(pg)
    if TOUCH: pg.touchscreen.tap(200, 200); time.sleep(0.5)

    # EM6 — a sky
    arc('sky'); k = pg.locator('.ohalo-choice:not([aria-current])')
    if k.count():
        (k.first.tap if TOUCH else k.first.click)(); time.sleep(1.5)
        check('EM6 a sky: set, Edit off, the bubbles stay', pg.evaluate("!!atriumClient.som.extras.atrium.background?.texture") and not edit() and pg.evaluate(HINTS) == 2, (edit(), pg.evaluate(HINTS))); shot('sky')
    else: print('    (no skies on this server)'); pg.keyboard.press('Escape'); pg.keyboard.press('Escape'); time.sleep(0.4)

    # adding
    if not pg.evaluate("document.querySelectorAll('#halo-arc .halo-item').length"): press('#halo-planet')
    press('#halo-arc .halo-item[data-id="add-group"]'); press('.ohalo-sub .ohalo-sub-item[data-id="add-shape"]'); press('.ohalo-choice >> nth=0'); time.sleep(1.5)
    a = pg.evaluate(SEL); check('adding: Edit on, the new object held, its ring open', edit() and bool(a) and bool(pg.evaluate('window.__objectHalo')), a)
    DONE = lambda: pg.is_visible('#halo-done')
    check('EM8 no Done while Edit is on by itself; Undo and Redo are there', not DONE() and pg.is_visible('#ep-undo') and pg.is_visible('#ep-redo')); shot('auto')
    tap(*SKY); time.sleep(0.3)
    check('EM1 a tap away: Edit is off', not edit() and pg.evaluate(SEL) is None, (edit(), pg.evaluate(SEL)))
    check('EM5 Undo and Redo stay, without Done', pg.is_visible('#ep-undo') and pg.is_visible('#ep-redo') and not pg.is_visible('#halo-done')); shot('after')
    check('Undo works there', pg.is_enabled('#ep-undo'), pg.get_attribute('#ep-undo', 'title')); press('#ep-undo'); time.sleep(0.8)
    check('and takes it away, Edit still off', a not in names() and not edit(), names())
    check('the bubbles leave room for Redo', pg.evaluate(HINTS) == 0)
    pg.keyboard.press('Control+y'); time.sleep(1); check('Ctrl+Y brings it back', a in names(), names())

    # a second object with a click behaviour, and a pad underfoot
    pg.evaluate("""async (a) => { const m = await import('@atrium/behaviors/templates'); const one = atriumClient.som.getNodeByName(a), t = one.translation
      const side = [stage.camera.matrixWorld.elements[0], stage.camera.matrixWorld.elements[2]]
      one.translation = [t[0] - side[0] * 0.9, 0.6, t[2] - side[1] * 0.9]
      window.__two = [t[0] + side[0] * 0.9, 0.6, t[2] + side[1] * 0.9] }""", a)
    time.sleep(0.5); arc('add-group'); press('.ohalo-sub .ohalo-sub-item[data-id="add-shape"]'); press('.ohalo-choice >> nth=0'); time.sleep(1.5)
    b = pg.evaluate(SEL); tap(*SKY)
    pg.evaluate("""async (b) => { const m = await import('@atrium/behaviors/templates'); const n = atriumClient.som.getNodeByName(b); n.translation = window.__two
      const own = n.extras?.atrium?.objectId; const g = m.templateGraph('select-visibility', { target: own, action: 'hide' }, { ownId: own }); window.__g = g
      atriumClient.sendField(b, 'extras.atrium.behavior', g) }""", b); time.sleep(1.2)
    q = pg.evaluate(WHERE, b); hit = pg.evaluate('(q) => window.__beh().pick(q.x, q.y)', q); check('(set up) the second object answers a click', bool(hit and hit['target'] == b), (hit, pg.evaluate('JSON.stringify(window.__g)')[:300]))
    ran = lambda: pg.evaluate('(b) => atriumClient.som.getNodeByName(b).visible === false', b)   # its click hides it

    # holding, then a tap on the other
    hold(a); check('a hold: Edit on, its ring', edit() and pg.evaluate(SEL) == a, pg.evaluate(SEL))
    item('move'); check('Move: the handles, Edit on, no Done', edit() and pg.evaluate('window.__ep().gizmo.visible') and not DONE()); shot('move')
    tap_on(b); check('EM2 a tap on the other only ends Edit', not edit() and pg.evaluate(SEL) is None and not ran(), (edit(), pg.evaluate(SEL), ran()))
    tap_on(b); time.sleep(1)
    check('and the next one is a click on it', ran() and not edit(), ran())
    # shown again (a hidden object can be held only in Edit)
    pg.evaluate("(b) => { atriumClient.sendField(b, 'visible', true) }", b); time.sleep(1.2)
    check('(set up) and it is back', pg.evaluate('(b) => atriumClient.som.getNodeByName(b).visible !== false && stage.scene.getObjectByName(b).visible', b))
    hold(a); hold(b); check('a hold on the other carries on with it', edit() and pg.evaluate(SEL) == b, pg.evaluate(SEL))

    # EM4 — the button
    check('EM8 no Done before Keep editing', not DONE()); arc('edit'); check('EM4 Edit pressed while on by itself: it stays, and Done shows', edit() and DONE()); pg.keyboard.press('Escape') if pg.evaluate("!!window.__halos.isOpen()") else None; tap(*SKY); check('through a tap away', edit() and pg.evaluate(SEL) is None)
    tap_on(a); tap_on(b); check('and a tap moves from one to the other', pg.evaluate(SEL) == b and edit(), pg.evaluate(SEL)); press('#halo-done'); check('until Done', not edit())

    # EM3 — an open card
    hold(a); pg.evaluate('window.__objectHalo_.close()')
    arc('add-group'); press('.ohalo-sub .ohalo-sub-item[data-id="add-teleporter"]'); check('EM3 a card open', pg.is_visible('#destination-card'))
    tap_on(b); check('a tap in the view keeps it', edit() and pg.is_visible('#destination-card')); shot('card')
    pg.keyboard.press('Escape'); time.sleep(0.4); tap(*SKY); check('closed, a tap ends Edit', not edit())
    arc('add-group'); press('.ohalo-sub .ohalo-sub-item[data-id="add-teleporter"]'); pg.keyboard.press('Escape'); time.sleep(0.5); check('a card left with nothing added: Edit is off', not edit())

    # EM8 — an object that fills the view: its ring, then a tap beside the ring (still on the object)
    pg.evaluate("(a) => { const n = atriumClient.som.getNodeByName(a); window.__s = [...n.scale]; n.scale = [60, 60, 0.2] }", a); time.sleep(0.6)
    hold(a); check('(set up) it is under the place tapped', edit() and pg.evaluate("([x, y]) => window.__beh().pick(x, y) !== undefined", list(SKY))); shot('fills')
    tap(*SKY); check('a big object: a tap beside the ring ends Edit', not edit() and not DONE(), (edit(), DONE()))
    pg.evaluate("(a) => { atriumClient.som.getNodeByName(a).scale = window.__s }", a); time.sleep(0.6)

    # Escape, Delete, Copy and Paste
    hold(a); pg.keyboard.press('Escape'); time.sleep(0.3); check('Escape closes the ring only', edit()); pg.keyboard.press('Escape'); time.sleep(0.4); check('and again: off', not edit())
    hold(a); item('copy')
    time.sleep(0.4); tap(*SKY)
    if edit(): tap(*SKY)
    check('Copy, a tap away: the clipboard stays', not edit() and pg.is_visible('#halo-clip')); k0 = len(names()); press('#halo-clip'); time.sleep(1)
    check('EM7 Paste turns Edit on by itself', len(names()) == k0 + 1 and edit() and bool(pg.evaluate(SEL)), (names(), edit())); shot('paste')
    pg.keyboard.press('Delete'); time.sleep(1); check('Delete ends it', len(names()) == k0 and not edit(), (names(), edit()))
    check('no page errors', not errs, errs)
    br.close()
print(f'\n{SIZE}: {len(fails)} failed'); sys.exit(1 if fails else 0)
