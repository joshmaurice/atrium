# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
#
# object-sections browser checks for Add to (PREBRIEF-object-sections.md OS-D6),
# on server.mjs:
#   HARNESS_ROOT=/tmp/ah python3 devtasks/harness/checks/object-sections/os3.py [phone|landscape|desktop]
# Putting an object in a group that is there, taking it out, the list itself,
# Undo, and what a visitor sees.
import os
_os1 = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'os1.py')
exec(compile(open(_os1).read().split('\nwith sync_playwright()')[0], _os1, 'exec'))

PARENT = "(n) => atriumClient.som.getNodeByName(n)?.parent?.name ?? null"
WORLD = "(n) => { const o = stage.scene.getObjectByName(n); o.updateWorldMatrix(true, false); return o.matrixWorld.toArray() }"
UNDO = "document.getElementById('ep-undo').title"
LIST = """(() => { const c = document.querySelector('.ohalo-choices'); if (!c) return null; const r = c.getBoundingClientRect(), l = c.querySelector('.ohalo-choices-list')
  return { x: r.left, y: r.top, r: r.right, b: r.bottom, labels: [...c.querySelectorAll('.ohalo-choice-name')].map(e => e.textContent), kids: [...c.querySelectorAll('.ohalo-choice-name')].reduce((n, e) => n + e.children.length, 0), out: [...c.querySelectorAll('.ohalo-choice-out')].map(e => e.textContent),
    heights: [...c.querySelectorAll('.ohalo-choice')].map(e => e.getBoundingClientRect().height), scrolls: !!l && l.scrollHeight > l.clientHeight + 1, note: c.querySelector('.ohalo-card-note')?.textContent ?? '' } })()"""
TOP = 'No group (top level)'

def same(a, b): return all(abs(x - y) < 1e-5 for x, y in zip(a, b))
def open_list(pg):
    press_item(item(pg, 'Grouping')); time.sleep(0.4)
    press_item(sub_item(pg, 'add-to')); time.sleep(0.35)
    return pg.evaluate(LIST)
def pick(pg, label):
    press_item(pg.locator('.ohalo-choice', has_text=label).first)
def add(pg, d):
    pg.evaluate("(d) => { atriumClient.addNode(d) }", d); pg.wait_for_function("(n) => !!atriumClient.som.getNodeByName(n)", arg=d['name'], timeout=8000)

with sync_playwright() as p:
    br, ctx, pg, errors = boot(p)
    key = f'os{random.randint(0, 1 << 30)}'
    connect(pg, key)
    cdp = ctx.new_cdp_session(pg) if TOUCH else None
    t = next(x for x in pg.evaluate(FIND_JS, SKIP) if x['name'].startswith('crate'))
    crate = t['name']
    W0 = pg.evaluate(WORLD, crate)

    # 1. a world with a group: a plain object gets Grouping, with Add to
    open_on(pg, cdp, t)
    check('OS-D6: with a group in the world, Grouping is on a plain object', 'grouping' in halo(pg)['items'], halo(pg))
    press_item(item(pg, 'Grouping')); time.sleep(0.4)
    ih = pg.evaluate(ITEMH)
    check('it holds Group and Add to', ih['items'] == ['group', 'add-to'], ih)
    check('OS3: Add to is a drawing', (pg.evaluate(DRAWN, '.ohalo-sub [data-id="add-to"]') or {}).get('rects') == 2)
    shot(pg, 'grouping')
    press_item(sub_item(pg, 'add-to')); time.sleep(0.35)
    l = pg.evaluate(LIST)
    check('a tap opens the list: the lamp, and no way out (it is in no group)', bool(l) and l['labels'] == ['lamp-01'], l)
    shot(pg, 'list')
    pg.keyboard.press('Escape'); time.sleep(0.3)
    check('Escape steps back to Grouping, nothing moved', pg.evaluate(LIST) is None and pg.evaluate(ITEMH)['label'] == 'Grouping' and pg.evaluate(PARENT, crate) is None, pg.evaluate(ITEMH))
    press_item(sub_item(pg, 'add-to')); time.sleep(0.35)
    tap_outside(pg, cdp)
    check('so does a tap outside', pg.evaluate(LIST) is None and bool(pg.evaluate(ITEMH)) and pg.evaluate(ITEMH)['label'] == 'Grouping', pg.evaluate(ITEMH))

    # 2. into the lamp: it stays where it is, one Undo step, the ring stays on it
    u0 = pg.evaluate(UNDO)
    press_item(sub_item(pg, 'add-to')); time.sleep(0.35); pick(pg, 'lamp-01')
    pg.wait_for_function("(n) => atriumClient.som.getNodeByName(n)?.parent?.name === 'lamp-01'", arg=crate, timeout=8000); time.sleep(0.7)
    check('OS-D6: it is in the group, and has not moved in the world', same(pg.evaluate(WORLD, crate), W0), pg.evaluate(WORLD, crate))
    check('the server agrees', pg.evaluate("""async ([k, n]) => { const d = await (await fetch('/__doc?key=' + k)).json(); const nodes = (d.doc ?? d.json ?? d).nodes; const i = nodes.findIndex(x => x.name === n); return nodes.find(x => (x.children || []).includes(i))?.name }""", [key, crate]) == 'lamp-01')
    h = halo(pg)
    check('the ring stays on it', bool(h) and h['node'] == crate, h)
    check('one Undo step', pg.evaluate(UNDO) != u0, pg.evaluate(UNDO))

    # 3. and out again
    l = open_list(pg)
    check('in a group, the list has the way out, and not the group it is in', bool(l) and l['labels'] == [TOP] and l['out'] == [TOP], l)
    check('Grouping has Go out now', 'go-out' in pg.evaluate("[...document.querySelectorAll('.ohalo-sub .ohalo-sub-item')].map(e => e.dataset.id)"))
    pick(pg, TOP)
    pg.wait_for_function("(n) => { const x = atriumClient.som.getNodeByName(n); return x && !x.parent }", arg=crate, timeout=8000); time.sleep(0.5)
    check('OS-D6: out at the top level, where it was', same(pg.evaluate(WORLD, crate), W0))
    for want in ('lamp-01', None):
        pg.evaluate("document.getElementById('ep-undo').click()"); time.sleep(0.8)
        check(f'Undo: back in {want or "no group"}', pg.evaluate(PARENT, crate) == want and same(pg.evaluate(WORLD, crate), W0), pg.evaluate(PARENT, crate))

    # 4. a hidden group, and one that goes while the list is open
    add(pg, {'name': 'gone-soon', 'translation': [0, 0, 0]})
    pg.evaluate("atriumClient.som.getNodeByName('lamp-01').visible = false"); time.sleep(0.5)
    pg.evaluate("window.__objectHalo_.close()"); time.sleep(0.2)   # an item of the open ring can lie over the crate
    open_on(pg, cdp, t)
    l = open_list(pg)
    check('a hidden group is not offered; an empty one is', bool(l) and l['labels'] == ['gone-soon'], l)
    pg.evaluate("atriumClient.removeNode('gone-soon')"); time.sleep(0.6)
    pick(pg, 'gone-soon'); time.sleep(0.6)
    check('a group that went meanwhile: nothing moves, nothing breaks', pg.evaluate(PARENT, crate) is None and not errors, errors)
    msg = pg.evaluate("(() => { const e = document.getElementById('halo-message'), r = e.getBoundingClientRect(); return { text: e.textContent, x: r.left, r: r.right, y: r.top, b: r.bottom, top: document.elementsFromPoint(r.left + 5, r.top + 5).length } })()")
    check('S-2: and it says so, on the view', 'gone' in msg['text'] and msg['x'] >= 0 and msg['r'] <= VIEW['viewport']['width'] and msg['y'] >= 0, msg)
    shot(pg, 'refused')
    pg.evaluate("atriumClient.som.getNodeByName('lamp-01').visible = true"); time.sleep(0.5)

    # 5. many groups, long names, and a name that looks like markup
    names = ['<img src=x> group', 'a-very-long-group-name-that-does-not-fit-on-one-line-of-the-list-at-all'] + [f'set-{i:02d}' for i in range(14)]
    for n_ in names: add(pg, {'name': n_, 'translation': [0, 0, 0]})
    pg.evaluate("window.__objectHalo_.close()"); time.sleep(0.2)
    open_on(pg, cdp, t)
    l = open_list(pg)
    vw, vh = VIEW['viewport']['width'], VIEW['viewport']['height']
    check('many groups: all listed, scrolling, the card on the view', bool(l) and len(l['labels']) == 17 and l['scrolls'] and l['x'] >= 0 and l['y'] >= 0 and l['r'] <= vw and l['b'] <= vh, l)
    check('names are text, never markup', names[0] in l['labels'] and l['kids'] == 0, l)
    check('every choice is a finger tall', min(l['heights']) >= 39.5, l['heights'])
    shot(pg, 'many')
    pick(pg, 'set-13')
    pg.wait_for_function("(n) => atriumClient.som.getNodeByName(n)?.parent?.name === 'set-13'", arg=crate, timeout=8000)
    check('one far down the list works', True)
    check('no page errors', not errors, errors)

    # 6. a visitor
    br2, ctx2, pg2, errors2 = boot(p)
    connect(pg2, key + '?visitor')
    cdp2 = ctx2.new_cdp_session(pg2) if TOUCH else None
    open_on(pg2, cdp2, pg2.evaluate(FIND_JS, SKIP)[0])
    check('a visitor never has Add to', bool(halo(pg2)) and pg2.locator('[data-id="add-to"]').count() == 0 and 'add-to' not in halo(pg2)['items'], halo(pg2))
    check('no page errors (visitor)', not errors2, errors2)
    br2.close(); br.close()

print('ALL PASS' if not fails else f'{len(fails)} FAIL: {fails}')
sys.exit(1 if fails else 0)
