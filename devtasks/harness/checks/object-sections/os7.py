# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
#
# object-sections browser checks for Destination (PREBRIEF-object-sections.md OS-L5),
# on server.mjs:
#   HARNESS_ROOT=/tmp/ah python3 devtasks/harness/checks/object-sections/os7.py [phone|landscape|desktop]
# The item, on a teleporter only; the card: the world list, the address box, a bad
# address, a slow answer, a refusal, another owner, Undo and Redo, a phone's
# keyboard, a world on another server, a visitor. Claude Duet's findings (§25): the same
# world written other ways, Enter, the focus, copies while a Save is out, the card after
# the view has moved; and Undo with an add, a delete, a rename and a duplicate around it.
import json, os
_os1 = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'os1.py')
exec(compile(open(_os1).read().split('\nwith sync_playwright()')[0], _os1, 'exec'))

LEAF = 'extras.atrium.teleporter.destination'
DEST = "(n) => atriumClient.som.getNodeByName(n)?.extras?.atrium?.teleporter?.destination ?? null"
ONE, TWO = '/worlds/tester/one', '/worlds/tester/two'
CARD = """(() => { const c = document.getElementById('destination-card'); if (!c || c.hidden) return null
  const r = c.getBoundingClientRect(), q = (s) => c.querySelector(s)
  return { x: r.left, y: r.top, r: r.right, b: r.bottom, title: q('.dc-title').textContent, now: q('.dc-now').textContent, world: q('#dc-world').value, worldOff: q('#dc-world').disabled,
    options: [...q('#dc-world').options].map(o => o.textContent), address: q('#dc-address').value, error: q('.dc-error').textContent, save: q('.primary').textContent, saveOff: q('.primary').disabled,
    focus: document.activeElement?.id || document.activeElement?.className || '', wide: [...c.querySelectorAll('*')].filter(e => e.offsetWidth && e.tagName !== 'OPTION' && e.getBoundingClientRect().right > r.right).length, scrolls: c.scrollHeight > c.clientHeight + 1,
    under: ['hud', 'touch-stick', 'halo-cluster'].filter(id => { const h = document.getElementById(id)?.getBoundingClientRect(); return h && h.width && h.height && Math.min(h.right, r.right) - Math.max(h.left, r.left) > 1 && Math.min(h.bottom, r.bottom) - Math.max(h.top, r.top) > 1 }) } })()"""
MSG = "document.getElementById('halo-message').textContent"
LABELS = "[...document.querySelectorAll('.pad-label')].map(e => e.textContent)"
UNDO = "(() => { const u = __lib().undo; return { undo: u.undoLabels, redo: u.redoLabels, busy: u.inFlight() } })()"
HOLD = """() => { const P = WebSocket.prototype, send = P.send; window.__held = 0
  P.send = function (d) { const h = window.__hold; let m = null; try { m = JSON.parse(d) } catch {}
    if (h && m?.type === 'send' && m.field === 'extras.atrium.teleporter.destination') { window.__held++
      if (h.mode === 'reject') { setTimeout(() => this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ type: 'error', seq: m.seq, code: 'INVALID_VALUE', message: 'stubbed: destination refused' }) })), h.ms); return }
      (h.queue ??= []).push(() => send.call(this, d)); return }
    return send.call(this, d) } }"""
RELEASE = "(() => { const q = window.__hold?.queue ?? []; window.__hold = null; q.forEach((f) => f()) })()"

def boot7(p, origin=A):
    br = p.chromium.launch()
    ctx = br.new_context(ignore_https_errors=True, **VIEW)
    ctx.route('**/api/auth/me', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps({'id': 'u1', 'username': 'tester', 'displayName': 'Tester'})))
    pg = ctx.new_page(); errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(f'{origin}/apps/client/local.html?connect=manual')
    pg.wait_for_function('window.atriumClient && window.stage && window.__lib', timeout=30000)
    time.sleep(0.6)
    return br, ctx, pg, errors

def wait(pg, js, label, arg=None, timeout=6000):
    try: pg.wait_for_function(js, arg=arg, timeout=timeout); check(label, True)
    except Exception: check(label, False, pg.evaluate(CARD))
def ring_on(pg, name):
    pg.evaluate("(n) => window.__objectHalo_.openOn(atriumClient.som.getNodeByName(n))", name); time.sleep(0.45)
def open_card(pg, name):
    ring_on(pg, name); press_item(item(pg, 'Goes to')); time.sleep(0.5)
def card_item(pg, sel): return pg.locator('#destination-card ' + sel)
def on_view(c): return bool(c) and c['x'] >= -0.5 and c['y'] >= -0.5 and c['r'] <= VIEW['viewport']['width'] + 0.5 and c['b'] <= VIEW['viewport']['height'] + 0.5
def key_or_chip(pg, what):
    if TOUCH: pg.evaluate(f"document.getElementById('ep-{what}').click()")
    else: pg.evaluate('document.activeElement?.blur()'); pg.keyboard.press('Control+z' if what == 'undo' else 'Control+y')

with sync_playwright() as p:
    br, ctx, pg, errors = boot7(p)
    key = f'os{random.randint(0, 1 << 30)}'
    connect(pg, key); pg.evaluate(HOLD)
    cdp = ctx.new_cdp_session(pg) if TOUCH else None
    crate = pg.evaluate(FIND_JS, SKIP)[0]['name']
    # a pad in front, as the Edit panel's Teleporter adds one
    pg.evaluate("""async () => { const { buildTeleporterDescriptor } = await import('@atrium/renderer-three'); const a = stage.avatar.localNode.translation
      const T = await import('three'); const f = new T.Vector3(); stage.camera.getWorldDirection(f)
      atriumClient.addNode(buildTeleporterDescriptor({ name: 'Pad', position: [a[0] + f.x * 3, 0, a[2] + f.z * 3], destination: '/' })) }""")
    pg.wait_for_function("atriumClient.som.getNodeByName('Pad')"); time.sleep(0.5)

    # 1. the item
    ring_on(pg, crate)
    check('OS-L5: no Destination on a plain object', 'destination' not in halo(pg)['items'], halo(pg))
    n_plain = len(halo(pg)['items'])
    pg.evaluate("window.__objectHalo_.close()"); time.sleep(0.2)
    t = next((o for o in pg.evaluate(FIND_JS, SKIP) if o['name'] == 'Pad'), None)
    if t: open_on(pg, cdp, t)
    if (halo(pg) or {}).get('node') != 'Pad': ring_on(pg, 'Pad')
    h = halo(pg)
    check('on a teleporter, after Behaviour', h['items'].index('destination') == h['items'].index('behavior') + 1 and len(h['items']) == n_plain + 1, h)
    check('the ring is on the view, its items apart', (lambda g: g['onScreen'] and g['minGap'] >= g['w'] - 1)(ring_geom(pg)), ring_geom(pg))
    check('its icon is a drawing', bool(pg.evaluate(DRAWN, '#ohalo-ring [data-id="destination"]')))
    check('its name is not cut short', pg.evaluate("(() => { const t = document.querySelector('#ohalo-ring [data-id=\"destination\"] .ohalo-label-text'); return t.scrollWidth <= t.clientWidth && t.scrollHeight <= t.clientHeight + 1 })()"), pg.evaluate("(() => { const t = document.querySelector('#ohalo-ring [data-id=\"destination\"] .ohalo-label-text'); return [t.textContent, t.scrollWidth, t.clientWidth] })()"))
    check('it says where it goes', 'Commons' in pg.evaluate("document.querySelector('#ohalo-ring [data-id=\"destination\"]').title"))
    shot(pg, 'dest-ring')

    # 2. the card
    press_item(item(pg, 'Goes to')); time.sleep(0.6)
    c = pg.evaluate(CARD)
    check('the card opens, the ring gone, the Edit panel still out of sight', bool(c) and halo(pg) is None and pg.evaluate("getComputedStyle(document.getElementById('edit-panel')).visibility") == 'hidden', c)
    check('filled with where it goes now', c['now'] == 'Now: Commons' and c['address'] == '/' and c['world'] == '/' and c['saveOff'], c)
    check('your worlds are in the list', c['options'] == ['Choose a world', 'The commons', 'World One', 'World Two (private)'], c)
    check('the list has the focus, not the box', c['focus'] == 'dc-world', c)
    check('on the view, nothing past its edge, clear of the controls', on_view(c) and c['wide'] == 0 and c['under'] == [], c)
    check('all of it shows', not c['scrolls'], c)
    shot(pg, 'dest-card')

    # 3. a world from the list: one write, the label on the pad, one Undo step
    pg.select_option('#dc-world', ONE)
    c = pg.evaluate(CARD)
    check('a world goes into the box; Save can be used', c['address'] == ONE and not c['saveOff'], c)
    before = pg.evaluate(UNDO)['undo']
    press_item(card_item(pg, '.primary'))
    wait(pg, "(v) => atriumClient.som.getNodeByName('Pad').extras.atrium.teleporter.destination === v", 'saved', ONE)
    time.sleep(0.3)
    check('the card is gone', pg.evaluate(CARD) is None, pg.evaluate(CARD))
    check('the server has it', ONE in pg.evaluate("(k) => fetch('/__doc?key=' + k).then(r => r.text())", key))
    check('the pad\'s label says so', any('tester / one' in x for x in pg.evaluate(LABELS)), pg.evaluate(LABELS))
    check('one Undo step', pg.evaluate(UNDO)['undo'] == before + ['Destination of “Pad”'], pg.evaluate(UNDO))
    key_or_chip(pg, 'undo'); wait(pg, "() => atriumClient.som.getNodeByName('Pad').extras.atrium.teleporter.destination === '/'", 'Undo puts it back')
    time.sleep(0.3)
    check('the label too', any('Commons' in x for x in pg.evaluate(LABELS)), pg.evaluate(LABELS))
    key_or_chip(pg, 'redo'); wait(pg, "(v) => atriumClient.som.getNodeByName('Pad').extras.atrium.teleporter.destination === v", 'Redo', ONE)
    time.sleep(0.3)
    check('no message', pg.evaluate(MSG) == '', pg.evaluate(MSG))

    # 4. the address box: a bad one, then one typed and Enter
    open_card(pg, 'Pad')
    c = pg.evaluate(CARD)
    check('it opens with the new one, shown in the list', c['now'] == 'Now: tester / one' and c['world'] == ONE, c)
    pg.fill('#dc-address', 'https://example.com/'); pg.press('#dc-address', 'Enter'); time.sleep(0.2)
    c = pg.evaluate(CARD)
    check('not a world\'s address: it says so, the list shows none, nothing sent', 'isn’t a world’s address' in c['error'] and c['world'] == '' and pg.evaluate(DEST, 'Pad') == ONE, c)
    check('still on the view with the reason in it', on_view(c), c)
    shot(pg, 'dest-bad')
    pg.fill('#dc-address', 'wss://127.0.0.1:8443/worlds/tester/two'); time.sleep(0.1)
    c = pg.evaluate(CARD)
    check('the same world by its full address is found in the list; the reason is gone', c['world'] == TWO and c['error'] == '', c)
    pg.fill('#dc-address', '/worlds/tester/two/'); check('N-1: with a slash at the end too', pg.evaluate(CARD)['world'] == TWO, pg.evaluate(CARD))
    pg.fill('#dc-address', 'wss://me:secret@127.0.0.1:8443/worlds/tester/two'); pg.press('#dc-address', 'Enter'); time.sleep(0.2)
    check('N-2: no password in an address', pg.evaluate(CARD)['error'] != '' and pg.evaluate(DEST, 'Pad') == ONE, pg.evaluate(CARD))
    pg.fill('#dc-address', 'wss://127.0.0.1:8443/worlds/tester/two')
    pg.press('#dc-address', 'Enter')
    wait(pg, "() => atriumClient.som.getNodeByName('Pad').extras.atrium.teleporter.destination === 'wss://127.0.0.1:8443/worlds/tester/two'", 'Enter saves what was typed')
    time.sleep(0.3)
    check('N-4: the focus is back on the view', pg.evaluate("document.activeElement?.tagName") == 'CANVAS', pg.evaluate("document.activeElement?.outerHTML?.slice(0, 80)"))
    open_card(pg, 'Pad'); steps = len(pg.evaluate(UNDO)['undo']); pg.press('#dc-address', 'Enter'); time.sleep(0.3)
    check('N-5: Enter with nothing changed closes it, nothing sent', pg.evaluate(CARD) is None and len(pg.evaluate(UNDO)['undo']) == steps)

    # 5. a slow answer
    time.sleep(0.3); open_card(pg, 'Pad'); pg.select_option('#dc-world', '/')
    pg.evaluate("window.__hold = { mode: 'gate' }; window.__held = 0")
    press_item(card_item(pg, '.primary')); time.sleep(0.3)
    c = pg.evaluate(CARD)
    check('while the answer is out: Saving…, and no second Save', c['save'] == 'Saving…' and c['saveOff'] and c['worldOff'], c)
    check('and Undo waits', pg.evaluate("document.getElementById('ep-undo').disabled"))
    shot(pg, 'dest-saving')
    ring_on(pg, crate); check('another object: the card is gone', pg.evaluate(CARD) is None)
    ring_on(pg, 'Pad')
    check('S-1: no Duplicate, Copy or Delete until the answer', not {'duplicate', 'copy', 'delete'} & set(halo(pg)['items']) and pg.evaluate("['ep-duplicate', 'ep-copy', 'ep-delete'].every(i => document.getElementById(i).disabled)"), halo(pg))
    check('back, the answer still out: Goes to is dimmed', item(pg, 'Goes to').get_attribute('aria-disabled') == 'true')
    item(pg, 'Goes to').dispatch_event('click'); time.sleep(0.2)
    check('and opens nothing', pg.evaluate(CARD) is None and pg.evaluate('window.__held') == 1)
    pg.evaluate(RELEASE)
    wait(pg, "() => !document.querySelector('#ohalo-ring [data-id=\"destination\"][aria-disabled]')", 'answered: it can be used again')
    time.sleep(0.3)
    check('S-1: and they are back', {'duplicate', 'copy', 'delete'} <= set(halo(pg)['items']), halo(pg))
    check('the late answer counts', pg.evaluate(DEST, 'Pad') == '/' and pg.evaluate(UNDO)['undo'][-1] == 'Destination of “Pad”', pg.evaluate(UNDO))

    # 6. refusals: in the card; over the view once it has closed; an Undo's
    press_item(item(pg, 'Goes to')); time.sleep(0.5); pg.select_option('#dc-world', ONE)
    steps = len(pg.evaluate(UNDO)['undo'])
    pg.evaluate("window.__hold = { mode: 'reject', ms: 150 }")
    press_item(card_item(pg, '.primary')); time.sleep(0.6)
    c = pg.evaluate(CARD)
    check('refused: the reason in the card, what was picked still there', bool(c) and 'destination refused' in c['error'] and c['address'] == ONE and not c['saveOff'], c)
    check('nothing changed, no Undo step', pg.evaluate(DEST, 'Pad') == '/' and len(pg.evaluate(UNDO)['undo']) == steps)
    shot(pg, 'dest-refused')
    pg.evaluate("window.__hold = { mode: 'reject', ms: 900 }")
    press_item(card_item(pg, '.primary')); time.sleep(0.2); ring_on(pg, crate); time.sleep(1)
    check('refused after the card closed: said over the view', '“Pad”' in pg.evaluate(MSG) and 'refused' in pg.evaluate(MSG), pg.evaluate(MSG))
    pg.evaluate("window.__objectHalo_.close()")
    key_or_chip(pg, 'undo'); time.sleep(1.3)
    check('an Undo refused: said, and Undo isn\'t stuck', 'Couldn’t undo' in pg.evaluate(MSG) and not pg.evaluate(UNDO)['busy'], (pg.evaluate(MSG), pg.evaluate(UNDO)))
    pg.evaluate("window.__hold = null")

    # 7. another owner, while it is open
    br2, ctx2, pg2, errors2 = boot7(p); connect(pg2, key)
    put = lambda v: pg2.evaluate("([f, v]) => atriumClient.sendField('Pad', f, v)", [LEAF, v])
    open_card(pg, 'Pad'); put(TWO)
    wait(pg, "() => document.querySelector('.dc-now').textContent === 'Now: tester / two'", 'another owner\'s change shows')
    c = pg.evaluate(CARD)
    check('and the box follows it', c['address'] == TWO and c['world'] == TWO and c['saveOff'], c)
    pg.fill('#dc-address', ONE); put('/')
    wait(pg, "() => document.querySelector('.dc-now').textContent === 'Now: Commons'", 'again, with something typed')
    check('what was typed stays', pg.evaluate(CARD)['address'] == ONE)
    pg.evaluate("window.__hold = { mode: 'gate' }")
    press_item(card_item(pg, '.primary')); time.sleep(0.2); put(TWO); time.sleep(0.5); pg.evaluate(RELEASE)
    wait(pg, "(v) => atriumClient.som.getNodeByName('Pad').extras.atrium.teleporter.destination === v", 'both at once: the last one the server took', ONE)
    time.sleep(0.3)
    check('the other owner has it too', pg2.evaluate(DEST, 'Pad') == ONE)
    key_or_chip(pg, 'undo'); wait(pg, "(v) => atriumClient.som.getNodeByName('Pad').extras.atrium.teleporter.destination === v", 'Undo puts back what it replaced: the other owner\'s', TWO)
    time.sleep(0.3); key_or_chip(pg, 'redo'); time.sleep(0.6); put('/'); time.sleep(0.5); key_or_chip(pg, 'undo'); time.sleep(0.5)
    check('changed elsewhere since: not undone, and it says so', pg.evaluate(DEST, 'Pad') == '/' and 'changed elsewhere' in pg.evaluate(MSG), pg.evaluate(MSG))
    open_card(pg, 'Pad'); pg2.evaluate("atriumClient.removeNode('Pad')")
    wait(pg, "() => document.getElementById('destination-card').hidden", 'the teleporter deleted by another owner: the card goes')
    key_or_chip(pg, 'undo'); time.sleep(0.4)
    check('no page errors (the other owner)', not errors2, errors2)
    br2.close()

    # 8. keys, and the ways out
    pg.evaluate("""async () => { const { buildTeleporterDescriptor } = await import('@atrium/renderer-three'); const c = atriumClient.som.getNodeByName(%s).translation
      atriumClient.addNode(buildTeleporterDescriptor({ name: 'Pad 2', position: [c[0], 0, c[2] + 2], destination: '/' })) }""" % json.dumps(crate))
    pg.wait_for_function("atriumClient.som.getNodeByName('Pad 2')"); time.sleep(0.4)
    open_card(pg, 'Pad 2')
    pg.evaluate("document.querySelector('#destination-card .dc-close').focus()")
    pg.keyboard.press('Delete'); time.sleep(0.4)
    check('Delete on one of its buttons deletes nothing', pg.evaluate("!!atriumClient.som.getNodeByName('Pad 2')") and pg.evaluate(CARD) is not None)
    pg.keyboard.press('Escape'); time.sleep(0.2)
    check('Escape closes it, and only it', pg.evaluate(CARD) is None and pg.evaluate("__ep().selected?.name") == 'Pad 2' and pg.evaluate('__ep().modes.edit'))
    open_card(pg, 'Pad 2'); pg.evaluate('document.activeElement?.blur()'); pg.keyboard.press('Escape'); time.sleep(0.2)
    check('with the focus elsewhere too', pg.evaluate(CARD) is None and pg.evaluate("__ep().selected?.name") == 'Pad 2')
    for sel, name in (('.dc-close', '✕'), ('.dc-buttons button:last-child', 'Cancel')):
        open_card(pg, 'Pad 2'); pg.fill('#dc-address', ONE); press_item(card_item(pg, sel)); time.sleep(0.2)
        check(f'{name} closes it, nothing saved', pg.evaluate(CARD) is None and pg.evaluate(DEST, 'Pad 2') == '/')
    open_card(pg, 'Pad 2'); check('opened again: what was typed is gone', pg.evaluate(CARD)['address'] == '/')
    ring_on(pg, 'Pad 2'); press_item(item(pg, 'Arrange')); time.sleep(0.4); press_item(sub_item(pg, 'move')); time.sleep(0.4)
    check('Move: the number box, and no card', pg.evaluate(CARD) is None and pg.evaluate("!document.getElementById('number-box').hidden"))
    open_card(pg, 'Pad 2')
    check('Goes to: the card, and no number box', pg.evaluate(CARD) is not None and pg.evaluate("document.getElementById('number-box').hidden"))

    # 8b. Undo with other steps around it, on the real server (Duet's questions 3 and 4)
    sel = lambda n: (ring_on(pg, n), pg.evaluate("window.__objectHalo_.close()"), time.sleep(0.15))
    click = lambda i: (pg.evaluate(f"document.getElementById('{i}').click()"), time.sleep(0.5))
    save = lambda n, v: (open_card(pg, n), pg.fill('#dc-address', v), pg.press('#dc-address', 'Enter'), time.sleep(0.5))
    back = lambda k=1: [click('ep-undo') for _ in range(k)]
    again = lambda k=1: [click('ep-redo') for _ in range(k)]
    d2 = lambda n='Pad 2': pg.evaluate(DEST, n)
    pg.evaluate("window.__objectHalo_.close()")
    save('Pad 2', ONE); save('Pad 2', TWO)
    back(2); a = d2(); again(2)
    check('two changes: Undo twice, Redo twice', a == '/' and d2() == TWO, (a, d2()))
    click('ep-delete'); gone = d2(); back(); a = d2(); back(); b = d2(); back(); c = d2()
    check('change, delete: each Undo in its turn, on the one brought back', [gone, a, b, c] == [None, TWO, ONE, '/'], [gone, a, b, c])
    again(3); check('Redo all of it', d2() is None); back(); sel('Pad 2')
    def rename(to): pg.evaluate("(v) => { const f = document.getElementById('ep-name'); f.value = v; f.dispatchEvent(new Event('change')) }", to); time.sleep(0.5)
    rename('Door'); check('renamed', d2('Door') == TWO)
    back(2); a = d2(); again(2)
    check('change, rename: Undo both, Redo both', a == ONE and d2('Door') == TWO and d2() is None, (a, d2('Door'), d2()))
    sel('Door'); click('ep-duplicate')
    twin = pg.evaluate('__ep().selected?.name')
    check('a duplicate has the new one', twin != 'Door' and d2(twin) == TWO, twin)
    save(twin, '/'); check('changing it leaves the first alone', d2('Door') == TWO and d2(twin) == '/')
    back(2); check('Undo its change and then itself', d2(twin) is None and d2('Door') == TWO)
    again(2); check('Redo both', d2(twin) == '/')
    back(2)
    # a delete and a rename sent while a Save is out, by the page's own client: the server's order holds
    open_card(pg, 'Door'); pg.evaluate("window.__hold = { mode: 'gate' }"); pg.fill('#dc-address', ONE); pg.press('#dc-address', 'Enter'); time.sleep(0.2)
    sel(crate); sel('Door'); click('ep-duplicate'); click('ep-delete')
    check('S-1: pressed all the same, they do nothing while it is out', pg.evaluate("atriumClient.som.nodes.filter(n => n.extras?.atrium?.teleporter).length") == 1 and d2('Door') == TWO)
    pg.evaluate(RELEASE); time.sleep(0.5)
    check('then it is saved', d2('Door') == ONE)
    check('no message through all of it', pg.evaluate(MSG) == '', pg.evaluate(MSG))
    rename('Pad 2')

    # 8c. N-3: the view moved under the card; once it is at rest the card is clear of the teleporter
    open_card(pg, 'Pad 2')
    OVER = """() => { const r = document.getElementById('destination-card').getBoundingClientRect(), b = document.getElementById('viewport').getBoundingClientRect()
      const o = __ep().selectedObj, p = o.getWorldPosition(o.position.clone()).project(stage.camera), x = b.left + (p.x + 1) / 2 * b.width, y = b.top + (1 - p.y) / 2 * b.height
      return { over: x > r.left && x < r.right && y > r.top && y < r.bottom, x, y, card: [r.left, r.top, r.right, r.bottom], on: p.z < 1 && x > b.left && x < b.right && y > b.top && y < b.bottom } }"""
    # move the teleporter's place on the view to the middle of the card, by turning its own position
    pg.evaluate("""() => { const r = document.getElementById('destination-card').getBoundingClientRect(), b = document.getElementById('viewport').getBoundingClientRect(), cam = stage.camera
      const v = cam.position.clone(); v.set(((r.left + r.right) / 2 - b.left) / b.width * 2 - 1, 1 - ((r.top + r.bottom) / 2 - b.top) / b.height * 2, 0.5).unproject(cam)
      const e = cam.getWorldPosition(cam.position.clone()); v.sub(e).normalize().multiplyScalar(5).add(e); window.__spot = [v.x, v.y, v.z]
      const n = __ep().selected; n.translation = window.__spot }"""); time.sleep(0.3)
    o1 = pg.evaluate(OVER)
    pg.evaluate("() => { const a = stage.avatar.localNode, t = a.translation; a.translation = [t[0] + 0.05, t[1], t[2]] }"); time.sleep(1.2)
    o2 = pg.evaluate(OVER); c = pg.evaluate(CARD)
    check('N-3: once the view is at rest the card is clear of it again', o1['over'] and not o2['over'] and on_view(c) and c['under'] == [], (o1, o2, c))
    shot(pg, 'dest-clear')

    # 9. a phone's keyboard (a smaller visual viewport), and a page turned
    if TOUCH:
        h_ = 420 if SIZE == 'phone' else 190
        pg.focus('#dc-address')
        pg.evaluate("(h) => { Object.defineProperty(visualViewport, 'height', { value: h, configurable: true }); visualViewport.dispatchEvent(new Event('resize')) }", h_); time.sleep(0.3)
        c = pg.evaluate(CARD)
        check('a keyboard up: the card is above it', c['y'] >= 0 and c['b'] <= h_ + 0.5, (c, h_))
        inside = "(s) => { const c = document.getElementById('destination-card').getBoundingClientRect(), r = document.querySelector(s).getBoundingClientRect(); return r.top >= c.top && r.bottom <= c.bottom }"
        check('the box being typed in is all in it', pg.evaluate(inside, '#dc-address'))
        shot(pg, 'dest-keyboard')
        pg.fill('#dc-address', 'nowhere'); pg.press('#dc-address', 'Enter'); time.sleep(0.3)
        check('and a reason can be read there', pg.evaluate(inside, '.dc-error') and pg.evaluate(CARD)['error'] != '', pg.evaluate(CARD))
        pg.evaluate("() => { delete visualViewport.height; visualViewport.dispatchEvent(new Event('resize')) }")
    # Edit on by itself has no Done (edit-mode EM8): keep it first
    pg.evaluate("() => { if (!__ep().modes.edit) return; const d = document.getElementById('halo-done'); if (d.hidden) document.getElementById('edit-toggle-btn').click(); d.click() }"); time.sleep(0.3)
    check('Edit off: the card goes', pg.evaluate(CARD) is None)
    check('no page errors', not errors, errors)

    # 10. a visitor
    br3, ctx3, pg3, errors3 = boot(p); connect(pg3, key + '?visitor')
    ring_on(pg3, 'Pad 2')
    h = halo(pg3)
    check('a visitor has no Destination', bool(h) and h['mode'] == 'inspect' and 'destination' not in h['items'], h)
    check('no page errors (visitor)', not errors3, errors3)
    br3.close(); br.close()

    # 11. a world on another server: an address only
    br4, ctx4, pg4, errors4 = boot7(p, 'https://127.0.0.1:8444'); connect(pg4, key)
    open_card(pg4, 'Pad 2')
    c = pg4.evaluate(CARD)
    check('on another server: an address only', bool(c) and c['worldOff'] and 'another server' in c['options'][0] and len(c['options']) == 1 and on_view(c), c)
    pg4.fill('#dc-address', 'wss://127.0.0.1:8444/worlds/a/b'); press_item(card_item(pg4, '.primary'))
    wait(pg4, "() => atriumClient.som.getNodeByName('Pad 2').extras.atrium.teleporter.destination === 'wss://127.0.0.1:8444/worlds/a/b'", 'and it saves')
    check('no page errors (another server)', not errors4, errors4)
    br4.close()

print('ALL PASS' if not fails else f'{len(fails)} FAIL: {fails}')
sys.exit(1 if fails else 0)
