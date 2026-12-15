# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
#
# object-sections step 2 browser checks (PREBRIEF-object-sections.md OS-D5,
# OS-L7, OS-L8), on server.mjs:
#   HARNESS_ROOT=/tmp/ah python3 devtasks/harness/checks/object-sections/os2.py [phone|landscape|desktop]
# The number box: where it opens, live numbers, typing, Snap, World / Local, Keep
# proportions, the close button; and the centre cube of the Scale handles.
import os
# os1.py's helpers (everything above its run)
_os1 = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'os1.py')
exec(compile(open(_os1).read().split('\nwith sync_playwright()')[0], _os1, 'exec'))

BOX = """(() => { const e = document.getElementById('number-box'); if (!e || e.hidden) return null; const r = e.getBoundingClientRect()
  return { mode: e.dataset.mode, x: r.left, y: r.top, w: r.width, h: r.height, v: [...e.querySelectorAll('.nb-axis input')].map(i => i.value),
    snap: e.querySelector('.nb-snap span').textContent, on: e.querySelector('.nb-snap input').checked,
    keep: e.querySelector('.nb-keep').getClientRects().length > 0, axes: e.querySelector('.nb-axes').getClientRects().length > 0, /* as drawn */ error: e.querySelector('.nb-error').textContent,
    disabled: e.querySelector('.nb-axis input').disabled } })()"""
NODE = "(f) => { const n = __ep().selected; return n && [...n[f]] }"
RECT = "(id) => { const e = document.getElementById(id); if (!e || e.hidden) return null; const r = e.getBoundingClientRect(); return r.width ? { x: r.left, y: r.top, w: r.width, h: r.height } : null }"
CENTRE = """() => { const o = __ep().selectedObj, b = document.getElementById('viewport').getBoundingClientRect(); stage.camera.updateMatrixWorld(); o.updateWorldMatrix(true, false)
  const p = o.getWorldPosition(o.position.clone()).project(stage.camera); return { x: b.left + (p.x + 1) / 2 * b.width, y: b.top + (1 - p.y) / 2 * b.height } }"""

def apart(a, b): return a['x'] + a['w'] <= b['x'] + 1 or b['x'] + b['w'] <= a['x'] + 1 or a['y'] + a['h'] <= b['y'] + 1 or b['y'] + b['h'] <= a['y'] + 1
def close_to(a, b, eps=1e-3): return bool(a) and len(a) == len(b) and all(abs(x - y) < eps for x, y in zip(a, b))
def field(pg, i): return pg.locator('#number-box .nb-axis input').nth(i)
def type_in(pg, i, text):
    f = field(pg, i); press_item(f); f.fill(text); f.press('Enter'); time.sleep(0.4)

def choose(pg, cdp, t, id_):
    open_on(pg, cdp, t); press_item(item(pg, 'Arrange')); time.sleep(0.4)
    press_item(sub_item(pg, id_)); time.sleep(0.5)

def drag(pg, cdp, x, y, dx, dy, steps=12):
    if TOUCH:
        steps = 5   # past the touch slop at once: a finger that dawdles there is a long press (R15)
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y, 'id': 1}]})
        for k in range(1, steps + 1):
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x + dx * k / steps, 'y': y + dy * k / steps, 'id': 1}]}); time.sleep(0.03)
        mid = pg.evaluate(BOX)
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    else:
        pg.mouse.move(x, y); time.sleep(0.1); pg.mouse.down()
        for k in range(1, steps + 1): pg.mouse.move(x + dx * k / steps, y + dy * k / steps); time.sleep(0.03)
        mid = pg.evaluate(BOX)
        pg.mouse.up()
    time.sleep(0.5)
    return mid

def set_check(pg, cls, on):
    b = pg.locator(f'#number-box {cls} input')
    if b.is_checked() != on: press_item(b)
    time.sleep(0.2)

with sync_playwright() as p:
    br, ctx, pg, errors = boot(p)
    key = f'os{random.randint(0, 1 << 30)}'
    connect(pg, key)
    cdp = ctx.new_cdp_session(pg) if TOUCH else None
    t = pg.evaluate(FIND_JS, SKIP)[0]

    # 1. Move opens it; clear of everything
    check('no box before a mode is chosen', pg.evaluate(BOX) is None)
    open_on(pg, cdp, t)
    check('a ring alone opens no box', pg.evaluate(BOX) is None)
    press_item(item(pg, 'Arrange')); time.sleep(0.4); press_item(sub_item(pg, 'move')); time.sleep(0.5)
    b = pg.evaluate(BOX)
    check('OS-D5: Move opens the box', bool(b) and b['mode'] == 'translate' and b['snap'] == 'Snap to 0.25 m' and b['axes'] and not b['keep'], b)
    start = pg.evaluate(NODE, 'translation')
    check('it shows the object\'s position', close_to([float(v) for v in b['v']], start), (b['v'], start))
    W, H = VIEW['viewport']['width'], VIEW['viewport']['height']
    check('OS-L7: on the view', b['x'] >= 0 and b['y'] >= 0 and b['x'] + b['w'] <= W and b['y'] + b['h'] <= H, b)
    for id_ in ['hud', 'touch-stick', 'touch-fp', 'halo-cluster']:
        r = pg.evaluate(RECT, id_)
        if r: check(f'OS-L7: clear of #{id_}', apart(b, r), (b, r))
    c = pg.evaluate(CENTRE)
    check('OS-L7: clear of the object', apart(b, {'x': c['x'] - 20, 'y': c['y'] - 20, 'w': 40, 'h': 40}), (b, c))
    shot(pg, 'move')

    # 2. typing moves it, as one Undo step
    type_in(pg, 1, '1.5')
    now = pg.evaluate(NODE, 'translation')
    check('OS6: typing Y moves the object, that axis alone', close_to(now, [start[0], 1.5, start[2]]), now)
    check('the Edit panel agrees', pg.evaluate("document.querySelector('#ep-fields input[data-field=translation][data-i=\"1\"]').value") == '1.5')
    pg.evaluate("document.getElementById('ep-undo').click()"); time.sleep(0.5)
    check('OS6: one Undo takes it back, and the box follows', close_to(pg.evaluate(NODE, 'translation'), start) and close_to([float(v) for v in pg.evaluate(BOX)['v']], start), pg.evaluate(BOX))
    type_in(pg, 0, 'abc')
    check('not a number: the old one comes back', close_to([float(v) for v in pg.evaluate(BOX)['v']], start), pg.evaluate(BOX))
    f = field(pg, 0); press_item(f); f.fill('9'); f.press('Escape'); time.sleep(0.2)
    check('Escape in a field drops it and keeps the selection', pg.evaluate(BOX) is not None and close_to(pg.evaluate(NODE, 'translation'), start), pg.evaluate(BOX))

    # 3. the switches are the panel's
    set_check(pg, '.nb-snap', True)
    check('OS-L7: Snap drives the handles', pg.evaluate("[__ep().gizmo.translationSnap, document.getElementById('ep-snap-grid').checked]") == [0.25, True])
    press_item(pg.locator('#number-box .nb-axes button', has_text='Local')); time.sleep(0.2)
    check('OS-L7: Local', pg.evaluate("[__ep().gizmo.space, document.getElementById('ep-space').textContent, document.querySelector('#number-box .nb-axes [aria-pressed=true]').textContent]") == ['local', 'Local', 'Local'])
    press_item(pg.locator('#number-box .nb-axes button', has_text='World')); time.sleep(0.2)
    check('and back to World', pg.evaluate("__ep().gizmo.space") == 'world')

    # 4. the close button, and the next choice opens it again
    press_item(pg.locator('#number-box .nb-close')); time.sleep(0.3)
    g = pg.evaluate(GIZMO)
    check('OS-D5: the close button closes it; the handles stay', pg.evaluate(BOX) is None and g['visible'] and g['enabled'], g)
    t = pg.evaluate(FIND_JS, SKIP)[0]
    choose(pg, cdp, t, 'rotate')
    b = pg.evaluate(BOX)
    check('Rotate opens it again, in degrees', bool(b) and b['mode'] == 'rotate' and b['snap'] == 'Snap to 15°' and not b['on'], b)
    type_in(pg, 1, '30')
    check('typing 30 turns it 30°', close_to(pg.evaluate(NODE, 'rotation'), [0, 0.2588190451, 0, 0.9659258263]), pg.evaluate(NODE, 'rotation'))
    shot(pg, 'rotate')

    # 5. Scale by numbers
    choose(pg, cdp, t, 'scale')
    b = pg.evaluate(BOX)
    check('Scale: Keep proportions is there, and World / Local is not', bool(b) and b['keep'] and not b['axes'] and b['snap'] == 'Snap to 0.1', b)
    set_check(pg, '.nb-keep', False)
    type_in(pg, 1, '0.5')
    check('proportions off: that axis alone', close_to(pg.evaluate(NODE, 'scale'), [1, 0.5, 1]), pg.evaluate(NODE, 'scale'))
    set_check(pg, '.nb-keep', True)
    type_in(pg, 0, '1.2')
    check('OS-L7: proportions kept: all three by one ratio', close_to(pg.evaluate(NODE, 'scale'), [1.2, 0.6, 1.2]), pg.evaluate(NODE, 'scale'))
    shot(pg, 'scale')

    # 6. the centre cube, pressed at its very middle
    def ratio(s): return s[1] / s[0]
    c = pg.evaluate(CENTRE)
    mid = drag(pg, cdp, c['x'], c['y'], 60, 0)
    s = pg.evaluate(NODE, 'scale')
    check('OS-L8: a drag from the middle of the cube grows all three', 1.5 < s[0] < 1.9 and abs(ratio(s) - 0.5) < 1e-6 and abs(s[2] - s[0]) < 1e-6, s)
    check('OS-L7: the numbers followed the drag', bool(mid) and float(mid['v'][0]) > 1.4, mid)
    c = pg.evaluate(CENTRE)
    drag(pg, cdp, c['x'], c['y'], -60, 0)
    s = pg.evaluate(NODE, 'scale')
    check('OS-L8: and the other way shrinks them', 1.05 < s[0] < 1.35 and abs(ratio(s) - 0.5) < 1e-6, s)
    set_check(pg, '.nb-snap', True)
    c = pg.evaluate(CENTRE)
    drag(pg, cdp, c['x'], c['y'], 50, 0)
    s = pg.evaluate(NODE, 'scale')
    check('OS-L8: snapped, the largest is on a step and the proportions are kept', abs(s[0] * 10 - round(s[0] * 10)) < 1e-6 and abs(ratio(s) - 0.5) < 1e-6, s)
    c = pg.evaluate(CENTRE)
    edge = 10 if SIZE != 'landscape' else 5
    hits = pg.evaluate("""([c, e]) => { const g = __ep().gizmo, b = document.querySelector('#viewport canvas').getBoundingClientRect(); const out = []
      for (const [dx, dy] of [[0,0],[e,0],[-e,0],[0,e],[0,-e]]) { g.pointerHover({ x: (c.x + dx - b.left) / b.width * 2 - 1, y: -((c.y + dy - b.top) / b.height * 2 - 1), button: -1 }); out.push(g.axis) } g.axis = null; return out }""", [c, edge])
    check(f'OS-L8: the cube is taken {edge} px off its middle too', hits == ['XYZ'] * 5, hits)
    shot(pg, 'cube')
    n0 = pg.evaluate("document.getElementById('ep-undo').title")
    check('a cube drag is one Undo step', 'cale' in n0, n0)

    # 7. a number half typed when the halo moves to another object stays with its own
    others = [x for x in pg.evaluate(FIND_JS, SKIP) if x['name'] != t['name']]
    b = pg.evaluate(BOX)
    others = [x for x in others if apart(b, {'x': x['x'], 'y': x['y'], 'w': 1, 'h': 1})]
    if others:
        o = others[0]; was = pg.evaluate("(n) => [...atriumClient.som.getNodeByName(n).scale]", o['name'])
        f = field(pg, 0); press_item(f); f.fill('2')
        open_on(pg, cdp, o); time.sleep(0.4)
        got = pg.evaluate("(n) => [...atriumClient.som.getNodeByName(n).scale]", o['name'])
        check('the other object is untouched', pg.evaluate(SEL) != t['name'] and close_to(got, was), (pg.evaluate(SEL), was, got))
        check('its own object got the number', abs(pg.evaluate("(n) => atriumClient.som.getNodeByName(n).scale[0]", t['name']) - 2) < 1e-6)
        check('the box is away while a ring is open', pg.evaluate(BOX) is None)
        tap_outside(pg, cdp)
    else: print('  (no second object in view: check 7 skipped)')

    # 8. Details has the same numbers: the box steps aside; Edit off ends it
    t = [x for x in pg.evaluate(FIND_JS, SKIP)][0]
    choose(pg, cdp, t, 'move')
    check('the box is back', pg.evaluate(BOX) is not None)
    open_on(pg, cdp, t); press_item(item(pg, 'Details')); time.sleep(0.5)
    check('OS-L7: not beside the Edit panel', pg.evaluate(BOX) is None and pg.evaluate("getComputedStyle(document.getElementById('edit-panel')).visibility") == 'visible')
    pg.evaluate("document.getElementById('edit-toggle-btn').click()"); time.sleep(0.4)
    check('Edit off: no box', pg.evaluate(BOX) is None)
    check('no page errors', not errors, errors)
    br.close()

print('ALL PASS' if not fails else f'{len(fails)} FAIL: {fails}')
sys.exit(1 if fails else 0)
