# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
#
# object-sections browser checks for Claude Duet's findings
# (REVIEW-object-sections-duet.md), on server.mjs:
#   HARNESS_ROOT=/tmp/ah python3 devtasks/harness/checks/object-sections/os4.py [phone|landscape|desktop]
# Small and mirrored scales, with Undo; refusals that can be seen; the number box
# with a phone's keyboard open; a card after a turn; Tab under an open card.
import os
_os2 = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'os2.py')
__file__ = _os2
exec(compile(open(_os2).read().split('\nwith sync_playwright()')[0], _os2, 'exec'))

MSG = "document.getElementById('halo-message').textContent"
def set_scale(pg, name, s):
    pg.evaluate("([n, s]) => { atriumClient.som.getNodeByName(n).scale = s; document.querySelector('#number-box .nb-axis input').dispatchEvent(new Event('blur')) }   // a write of our own: the box reads it again", [name, s]); time.sleep(0.5)
def undo(pg): pg.evaluate("document.getElementById('ep-undo').click()"); time.sleep(0.6)

with sync_playwright() as p:
    br, ctx, pg, errors = boot(p)
    connect(pg, f'os{random.randint(0, 1 << 30)}')
    cdp = ctx.new_cdp_session(pg) if TOUCH else None
    t = next(x for x in pg.evaluate(FIND_JS, SKIP) if x['name'].startswith('crate'))
    choose(pg, cdp, t, 'scale')

    # S-1. small and mirrored scales
    small = [0.001, 0.001, 0.001]
    set_scale(pg, t['name'], small)
    check('S-1: a small scale is shown, not rounded away', pg.evaluate(BOX)['v'] == ['0.001'] * 3, pg.evaluate(BOX))
    type_in(pg, 0, '0.002')
    check('S-1: typing 0.002 gives 0.002', close_to(pg.evaluate(NODE, 'scale'), [0.002] * 3, 1e-9), pg.evaluate(NODE, 'scale'))
    undo(pg)
    check('S-1: Undo gives 0.001 back', close_to(pg.evaluate(NODE, 'scale'), small, 1e-12), pg.evaluate(NODE, 'scale'))
    c = pg.evaluate(CENTRE)
    drag(pg, cdp, c['x'], c['y'], 40, 0)
    s = pg.evaluate(NODE, 'scale')
    check('S-1: the cube grows a small object a little, not ten times', 0.00105 < s[0] < 0.0014, s)
    undo(pg)
    check('S-1: and Undo gives 0.001 back', close_to(pg.evaluate(NODE, 'scale'), small, 1e-12), pg.evaluate(NODE, 'scale'))
    set_scale(pg, t['name'], [-1, 1, 1])
    set_check(pg, '.nb-keep', False)
    type_in(pg, 1, '0.5')
    check('a mirrored object stays mirrored', close_to(pg.evaluate(NODE, 'scale'), [-1, 0.5, 1]), pg.evaluate(NODE, 'scale'))
    set_scale(pg, t['name'], [1, 1, 1])
    type_in(pg, 0, '0')
    b = pg.evaluate(BOX)
    check('too small a number says how far it went', close_to(pg.evaluate(NODE, 'scale'), [0.01, 1, 1]) and 'smallest' in b['error'], b)
    type_in(pg, 0, '1,000')
    check('N-13: not a number says so, and changes nothing', 'number' in pg.evaluate(BOX)['error'] and close_to(pg.evaluate(NODE, 'scale'), [0.01, 1, 1]), pg.evaluate(BOX))
    type_in(pg, 0, '1,5')
    b = pg.evaluate(BOX)
    check('N-13: a decimal comma is taken, and the message goes', close_to(pg.evaluate(NODE, 'scale'), [1.5, 1, 1]) and b['error'] == '', b)
    type_in(pg, 0, '1')
    check('N-12: a screen reader is told of the box', 'Scale' in pg.evaluate("document.querySelector('.nb-say').textContent"))
    if TOUCH:
        hs = pg.evaluate("[...document.querySelectorAll('#number-box .nb-axis input')].map(e => e.getBoundingClientRect().height)")
        check('N-12: the fields are a finger tall', min(hs) >= 39.5, hs)

    # S-3. a phone's keyboard: the visual viewport shrinks under a focused field
    W, H = VIEW['viewport']['width'], VIEW['viewport']['height']
    left = 170 if H < 500 else 400
    pg.evaluate("document.getElementById('number-box').style.top = '%dpx'" % (H - 150))
    f = field(pg, 0); press_item(f)
    pg.evaluate("""(h) => { const v = window.visualViewport; window.__vh = h; Object.defineProperty(v, 'height', { configurable: true, get: () => window.__vh }); v.dispatchEvent(new Event('resize')) }""", left); time.sleep(0.3)
    b = pg.evaluate(BOX)
    ok = pg.evaluate("document.activeElement === document.querySelector('#number-box .nb-axis input')")
    check('S-3: with the keyboard open the box is in what is left, the field still focused', b['y'] >= 0 and b['y'] + b['h'] <= left + 1 and ok, (b, left, ok))
    shot(pg, 'keyboard')
    f.press('Escape')
    pg.evaluate("(h) => { window.__vh = h; delete window.visualViewport.height; window.visualViewport.dispatchEvent(new Event('resize')) }", H); time.sleep(0.3)

    # S-3. walking: once the camera is at rest the box is clear of the object again
    pg.evaluate("""() => { const b = document.getElementById('viewport').getBoundingClientRect(), box = document.getElementById('number-box').getBoundingClientRect(), o = __ep().selectedObj
      window.__before = [box.left, box.top]; const c = stage.camera; c.updateMatrixWorld()
      const p = o.getWorldPosition(o.position.clone()).project(c); p.x = ((box.left + box.width / 2 - b.left) / b.width) * 2 - 1; p.y = 1 - ((box.top + box.height / 2 - b.top) / b.height) * 2
      const n = __ep().selected, w = p.unproject(c); atriumClient.som.getNodeByName(n.name).translation = [w.x, w.y, w.z] }"""); time.sleep(0.4)
    c = pg.evaluate(CENTRE); b = pg.evaluate(BOX)
    inside = not apart(b, {'x': c['x'] - 2, 'y': c['y'] - 2, 'w': 4, 'h': 4})
    pg.evaluate("window.dispatchEvent(new Event('resize'))"); time.sleep(0.4)
    c = pg.evaluate(CENTRE); b2 = pg.evaluate(BOX)
    check('S-3: an object that came under the box: the box moves off it', inside and apart(b2, {'x': c['x'] - 10, 'y': c['y'] - 10, 'w': 20, 'h': 20}), (inside, b, b2, c))

    # S-2. a refusal from the ring can be seen
    pg.evaluate("(n) => { atriumClient.som.getNodeByName(n).translation = [%s] }" % ','.join(['0', '0.5', '0']), t['name']); time.sleep(0.4)
    t = next(x for x in pg.evaluate(FIND_JS, SKIP) if x['name'] == t['name'])
    open_on(pg, cdp, t)
    press_item(item(pg, 'Grouping')); time.sleep(0.4)
    inert = pg.evaluate("[document.getElementById('ohalo-ring').inert, !!document.activeElement.closest('.ohalo-sub')]")
    check('N-10: the ring under an open group is out of reach, the focus in the group', inert == [True, True], inert)
    press_item(sub_item(pg, 'add-to')); time.sleep(0.35)
    if SIZE != 'desktop':
        pg.set_viewport_size({'width': H, 'height': W}); time.sleep(0.6)
        r = pg.evaluate("(() => { const r = document.querySelector('.ohalo-choices')?.getBoundingClientRect(); return r && [r.left, r.top, r.right, r.bottom] })()")
        check('N-10: a turned phone: the list is on the view', bool(r) and r[0] >= 0 and r[1] >= 0 and r[2] <= H and r[3] <= W, r)
        pg.set_viewport_size({'width': W, 'height': H}); time.sleep(0.6)
    pg.evaluate("atriumClient.som.getNodeByName('lamp-01').visible = false"); time.sleep(0.4)
    press_item(pg.locator('.ohalo-choice').first); time.sleep(0.4)
    check('S-2: a group hidden meanwhile: the reason shows', 'can’t go there' in pg.evaluate(MSG), pg.evaluate(MSG))
    check('N-10: the ring is in reach again', pg.evaluate("document.getElementById('ohalo-ring').inert") is False)
    time.sleep(6.2)
    check('S-2: and goes after a few seconds', pg.evaluate(MSG) == '')
    check('no page errors', not errors, errors)
    br.close()

print('ALL PASS' if not fails else f'{len(fails)} FAIL: {fails}')
sys.exit(1 if fails else 0)
