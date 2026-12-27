# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
#
# What Duet’s fresh check found or left untried (S-1, S-2, N-1, N-2, N-4, Undo outside Edit).
# edit-mode (PREBRIEF-edit-auto-off.md), on the REAL server behind authserver.mjs with HOOKS=1, as halo-small/hs1.py:
#   HARNESS_ROOT=/tmp/ah python3 devtasks/harness/checks/edit-mode/em2.py [phone|desktop]
import json, os, sys, time, random
from playwright.sync_api import sync_playwright

ROOT = os.environ.get('HARNESS_ROOT', '/tmp/atrium-harness')
A = 'https://127.0.0.1:8443'; W = 'wss://127.0.0.1:8443'
SIZE = sys.argv[1] if len(sys.argv) > 1 else 'desktop'
SHOTS = f'{ROOT}/shots/edit-mode-2'; os.makedirs(SHOTS, exist_ok=True)
VIEW = {'phone': dict(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True),
        'desktop': dict(viewport={'width': 1280, 'height': 800}, device_scale_factor=1)}[SIZE]
TOUCH = SIZE != 'desktop'
USER = f'en{random.randint(0, 1 << 30)}'; HOME = f'{W}/worlds/{USER}/home'
fails = []; n = [0]
def check(label, ok, seen=''):
    print(f"  {'PASS' if ok else 'FAIL'}  [{SIZE}] {label}" + ('' if ok else f'   (saw: {seen})'), flush=True)
    if not ok: fails.append(label)
EDIT = "document.getElementById('edit-toggle-btn').classList.contains('active')"
SEL = "window.__ep().selected?.name ?? null"
HINTS = "[...document.querySelectorAll('.halo-hint')].filter(e => e.offsetWidth).length"
WHERE = """(name) => { const o = stage.scene.getObjectByName(name); stage.scene.updateMatrixWorld(true); const p = o.position.clone(); o.getWorldPosition(p); p.project(stage.camera)
  const b = document.getElementById('viewport').getBoundingClientRect(); return { x: b.left + (p.x + 1) / 2 * b.width, y: b.top + (1 - p.y) / 2 * b.height } }"""

def lit(t, v): return {'type': t, 'value': v if isinstance(v, list) else [v]}
# a graph that writes as soon as it loads: the one Turn on asks about
GRAPH = {'asset': {'version': '2.0'}, 'nodes': [{'name': 'door'}], 'extensions': {'KHR_interactivity': {'graph': 0, 'graphs': [{
    'types': [{'signature': s} for s in ('bool', 'int', 'float', 'float3', 'float4', 'ref', 'float2')],
    'declarations': [{'op': 'event/onStart'}, {'op': 'pointer/set'}],
    'nodes': [{'declaration': 0, 'flows': {'out': {'node': 1, 'socket': 'in'}}},
              {'declaration': 1, 'configuration': {'pointer': {'value': ['/nodes/0/extensions/KHR_node_visibility/visible']}, 'type': {'value': [0]}}, 'values': {'value': lit(0, True)}}]}]}}}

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

    def add():
        arc('add-group'); press('.ohalo-sub .ohalo-sub-item[data-id="add-shape"]'); press('.ohalo-choice >> nth=0'); time.sleep(1.3)
        name = pg.evaluate(SEL); pg.evaluate('window.__objectHalo_.close()'); tap(*SKY); tap(*SKY); return name
    def undo(k='#ep-undo'): press(k); time.sleep(0.9)
    msg = lambda: pg.evaluate("document.getElementById('halo-message').textContent")
    vis = lambda n: pg.evaluate('(n) => atriumClient.som.getNodeByName(n)?.visible !== false', n)

    a = add()
    pg.evaluate("""(a) => { const n = atriumClient.som.getNodeByName(a), t = n.translation, m = stage.camera.matrixWorld.elements
      n.translation = [t[0] - m[0] * 0.9, 0.6, t[2] - m[2] * 0.9]; window.__two = [t[0] + m[0] * 0.9, 0.6, t[2] + m[2] * 0.9] }""", a); time.sleep(0.6)
    b = add(); check('(set up) two shapes, Edit off', bool(a and b and a != b) and not edit(), (a, b))
    pg.evaluate("""async (b) => { const m = await import('@atrium/behaviors/templates'); const n = atriumClient.som.getNodeByName(b); n.translation = window.__two
      const own = n.extras.atrium.objectId; atriumClient.sendField(b, 'extras.atrium.behavior', m.templateGraph('select-visibility', { target: own, action: 'hide' }, { ownId: own })) }""", b); time.sleep(1.2)

    # S-2 — a double-click on the other
    def double(name):
        q = pg.evaluate(WHERE, name)
        if TOUCH: pg.touchscreen.tap(q['x'], q['y']); time.sleep(0.12); pg.touchscreen.tap(q['x'], q['y'])
        else: pg.mouse.click(q['x'], q['y']); time.sleep(0.12); pg.mouse.down(click_count=2); pg.mouse.up(click_count=2)
        time.sleep(1.2)
    hold(a); item('move'); check('the hint is about the one object', 'one object' in pg.evaluate("document.body.innerText")); shot('hint')
    double(b); check('S-2 a double-click on the other ends Edit and runs nothing', not edit() and vis(b), (edit(), vis(b)))
    if not vis(b): pg.evaluate("(b) => atriumClient.sendField(b, 'visible', true)", b); time.sleep(1.2)
    hold(a); double(b); check('and through the open ring', not edit() and vis(b), (edit(), vis(b)))
    if not vis(b): pg.evaluate("(b) => atriumClient.sendField(b, 'visible', true)", b); time.sleep(1.2)
    tap_on(b); time.sleep(1); check('a click of its own runs it', not vis(b))
    pg.evaluate("(b) => atriumClient.sendField(b, 'visible', true)", b); time.sleep(1.2)

    # N-4
    hold(a); pg.evaluate('window.__objectHalo_.close()'); press('#halo-planet')
    check('N-4 the item says Keep editing', pg.get_attribute('#halo-arc .halo-item[data-id="edit"]', 'aria-label') == 'Keep editing', pg.get_attribute('#halo-arc .halo-item[data-id="edit"]', 'aria-label')); shot('keep')
    pg.keyboard.press('Escape'); pg.keyboard.press('Escape'); time.sleep(0.5); tap(*SKY)

    # Undo outside Edit: a delete, a rename, a group
    hold(b); pg.evaluate('window.__objectHalo_.close()'); pg.keyboard.press('Delete'); time.sleep(1.2)
    check('a delete: Edit off', b not in names() and not edit(), (names(), edit())); undo()
    check('Undo outside Edit brings it back, behaviour and all', b in names() and not edit() and pg.evaluate(SEL) is None and pg.evaluate('(b) => !!atriumClient.som.getNodeByName(b)?.extras?.atrium?.behavior', b), (names(), edit(), msg()))
    undo('#ep-redo'); check('Redo takes it away', b not in names(), (names(), msg())); undo(); check('and Undo again', b in names(), (names(), msg()))
    for what, act in (('rename', 'rename'), ('group', 'group')):
        before = names(); hold(a)
        if act == 'rename': pg.evaluate("() => { const f = document.getElementById('ep-name'); f.value = 'Renamed'; f.dispatchEvent(new Event('change')) }")
        else: item(act)
        time.sleep(1.3); mid = names(); pg.evaluate('window.__objectHalo_.close()')
        for _ in range(3):
            if edit(): tap(*SKY)
        check(f'(set up) a {what}, then Edit off', sorted(mid) != sorted(before) and not edit(), (mid, edit()))
        undo(); check(f'Undo outside Edit takes the {what} back', sorted(names()) == sorted(before) and not edit(), (names(), msg()))
        undo('#ep-redo'); check(f'Redo does the {what} again', sorted(names()) == sorted(mid) and not edit(), (names(), msg())); undo()

    # S-1 — an import saving in stages, left with Escape
    pg.evaluate("""(b) => { const P = WebSocket.prototype, send = P.send; window.__ids = 0; P.send = function (d) { let m = null; try { m = JSON.parse(d) } catch {}
      if (m?.type === 'send' && /objectId/.test(m.field ?? '')) { window.__ids++; setTimeout(() => send.call(this, d), 2500); return } return send.call(this, d) } }""", b)
    pg.evaluate("""() => { const f = atriumClient.addNode; atriumClient.addNode = function (d, o) { if (d.extras?.atrium) delete d.extras.atrium.objectId; atriumClient.addNode = f; return f.call(this, d, o) } }""")
    c = add(); check('(set up) one without an id', pg.evaluate('(c) => !atriumClient.som.getNodeByName(c).extras?.atrium?.objectId', c), c)
    pg.evaluate("(c) => { const n = atriumClient.som.getNodeByName(c), t = n.translation; n.translation = [t[0], 2.3, t[2]] }", c); time.sleep(0.6)
    hold(c); item('behavior-import'); time.sleep(0.5)
    pg.set_input_files('#ep-import-file', {'name': 'door.gltf', 'mimeType': 'model/gltf+json', 'buffer': json.dumps(GRAPH).encode()}); time.sleep(0.6)
    pg.select_option('#ep-import-mapping select', index=1); time.sleep(0.3); press('#ep-import-save')
    check('(set up) saving, its id first', pg.evaluate('window.__ids') == 1, pg.evaluate("[window.__ids, document.getElementById('ep-import-status').textContent]"))
    for _ in range(3):
        if pg.evaluate(SEL): pg.keyboard.press('Escape'); time.sleep(0.25)
    check('Escape lets go of it', pg.evaluate(SEL) is None, pg.evaluate(SEL)); tap(*SKY); print('     a tap meanwhile says:', msg()); time.sleep(4)
    check('S-1 the whole import is saved', pg.evaluate('(c) => !!atriumClient.som.getNodeByName(c)?.extras?.atrium?.behavior', c), msg())
    check('and then Edit goes off', not edit())

    # N-1, N-2 — a sky whose picture fails
    pg.route('**/*', lambda r: r.abort() if r.request.resource_type in ('image', 'fetch', 'xhr') and '/library/' in r.request.url and r.request.url.split('?')[0].endswith(('.jpg', '.png', '.webp', '.hdr', '.ktx2')) else r.continue_())
    arc('sky'); time.sleep(0.4); k = pg.locator('.ohalo-choice:not([aria-current])')
    if k.count():
        (k.last.tap if TOUCH else k.last.click)(); time.sleep(2.5)
        check('a sky that fails says so with Edit off', bool(msg()) and not edit(), msg()); print('     it says:', msg()); shot('sky-failed'); time.sleep(6.5)
        pg.evaluate("window.__halos.close?.()"); arc('sky') if not pg.locator('.ohalo-choice').count() else None; time.sleep(0.4)
        again = pg.locator('.ohalo-choice', has_text='again')
        if again.count(): (again.first.tap if TOUCH else again.first.click)(); time.sleep(2.5); check('N-2 the same failure again is said again', bool(msg()), msg())
        else: check('N-2 try again is offered', False, pg.locator('.ohalo-choice').all_text_contents()[:6])
    else: print('    (no skies on this server)')
    check('no page errors', not errs, errs)
    br.close()
print(f'\n{SIZE}: {len(fails)} failed'); sys.exit(1 if fails else 0)
