# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
#
# object-sections browser checks for Details off the ring (PREBRIEF-object-sections.md
# §33), on server.mjs:
#   HARNESS_ROOT=/tmp/ah python3 devtasks/harness/checks/object-sections/os9.py [phone|landscape|desktop]
# No Edit panel and no Details; a tap on a ring's name: what is known of the object, and
# Rename… in a card; Paste's notes; a model that can't be shown; a pad where visitors
# arrive; lights and cameras from the planet's halo; Inspect and the classic page unchanged.
import base64, json, os, sys, urllib.request
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
from h import A, _ctx
_os8 = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'os8.py')
exec(compile(open(_os8).read().split("\nctl(catalog='small')")[0], _os8, 'exec'))   # its helpers, and os1's and os7's

ABOUT = """(() => { const c = document.querySelector('.ohalo-card'); if (!c) return null; const r = c.getBoundingClientRect()
  return { note: c.querySelector('.ohalo-card-note')?.textContent ?? '', about: [...c.querySelectorAll('.ohalo-card-about > *')].map(e => e.textContent), rename: !!c.querySelector('[data-id=rename]'),
    wide: [...c.querySelectorAll('*')].filter(e => e.getBoundingClientRect().right > r.right + 1).length, inView: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight } })()"""
RC = """(() => { const c = document.getElementById('rename-card'); if (!c || c.hidden) return null; const r = c.getBoundingClientRect(), h = document.getElementById('halo-cluster').getBoundingClientRect()
  return { y: r.top, b: r.bottom, value: document.getElementById('rc-name').value, error: c.querySelector('.dc-error').textContent, save: c.querySelector('.primary').textContent, off: c.querySelector('.primary').disabled, focus: document.activeElement?.id,
    inView: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, corner: h.left < r.right && h.right > r.left && h.top < r.bottom && h.bottom > r.top } })()"""
SAID = "(() => { const e = document.getElementById('halo-message'); return { text: e.textContent, note: e.classList.contains('halo-note-message') } })()"
HAS = "(n) => !!atriumClient.som.getNodeByName(n)"
RENAMES = """() => { const P = WebSocket.prototype, send = P.send
  P.send = function (d) { const h = window.__names; let m = null; try { m = JSON.parse(d) } catch {}
    if (h && m?.type === 'send' && m.field === 'name') { setTimeout(() => this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ type: 'error', seq: m.seq, code: 'INVALID_VALUE', message: 'stubbed: name refused' }) })), h.ms); return }
    return send.call(this, d) } }"""

def label_card(pg):
    press_item(pg.locator('#ohalo-label')); time.sleep(0.4); return pg.evaluate(ABOUT)
def ring_open(pg, name):
    pg.evaluate("(n) => { window.__objectHalo_.close(); window.__objectHalo_.openOn(atriumClient.som.getNodeByName(n)) }", name); time.sleep(0.45)
def rename_card(pg, name):
    ring_open(pg, name); label_card(pg); press_item(pg.locator('.ohalo-card [data-id=rename]')); time.sleep(0.4); return pg.evaluate(RC)
def there(pg, name, label):
    try: pg.wait_for_function(HAS, arg=name, timeout=6000); check(label, True)
    except Exception: check(label, False, pg.evaluate(NAMES))
    time.sleep(0.3)
def lights_world(key):
    F = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', '..', 'tests', 'fixtures')
    d = json.load(open(os.path.join(F, 'space-lights.gltf')))
    for b in d['buffers']: b['uri'] = 'data:application/octet-stream;base64,' + base64.b64encode(open(os.path.join(F, b['uri']), 'rb').read()).decode()
    d['cameras'] = [{'type': 'perspective', 'perspective': {'yfov': 1, 'znear': 0.1}}]
    d['nodes'].append({'name': 'Cam', 'translation': [0, 2, 3], 'camera': 0}); d['scenes'][0]['nodes'].append(len(d['nodes']) - 1)
    urllib.request.urlopen(urllib.request.Request(f'{A}/__put?key={key}&kind=file', data=json.dumps(d).encode(), method='POST', headers={'content-type': 'model/gltf+json'}), context=_ctx).read()

with sync_playwright() as p:
    br, ctx, pg, errors = boot(p)
    key = f'os{random.randint(0, 1 << 30)}'
    connect(pg, key); pg.evaluate(RENAMES)
    cdp = ctx.new_cdp_session(pg) if TOUCH else None

    # 1. Edit on: no panel; the hint says how; the ring has no Details
    planet(pg); press_item(arc_item(pg, 'edit')); time.sleep(0.5); planet(pg)
    check('no lights here: the planet has no such item', 'unseen' not in [i['id'] for i in pg.evaluate(ARC)], pg.evaluate(ARC))
    pg.evaluate('window.__halos.close()')
    check('Edit on: no Edit panel', pg.evaluate('__ep().modes.edit') and not pg.evaluate(PANEL))
    m = pg.evaluate(SAID); check('how to begin is said over the view', m['note'] and m['text'].startswith('Hold an object' if TOUCH else 'Right-click an object') and 'planet' in m['text'], m)
    hint = pg.evaluate("document.getElementById('hud-hint').textContent")
    check('the hint says how to change an object', 'an object to change it' in hint, hint)
    shot(pg, 'edit-on')
    for _ in range(2): pg.evaluate("document.getElementById('edit-toggle-btn').click()"); time.sleep(0.2)
    check('only the first time', pg.evaluate('__ep().modes.edit') and pg.evaluate(SAID)['text'] == '', pg.evaluate(SAID))
    t = pg.evaluate(FIND_JS, SKIP)[0]; crate = t['name']
    open_on(pg, cdp, t)
    h = halo(pg); check('the ring, without Details', bool(h) and h['node'] == crate and 'details' not in h['items'], h)

    # 2. a tap on the name: its card
    a = label_card(pg); shot(pg, 'name-card')
    check('a tap on the name opens its card, with Rename…', bool(a) and a['rename'] and a['inView'] and a['wide'] == 0, a)
    check('nothing more to say of a plain object', a and a['about'] == [], a)
    pg.keyboard.press('Escape'); time.sleep(0.25)
    check('Escape: back to the ring', pg.evaluate(ABOUT) is None and (halo(pg) or {}).get('node') == crate)
    label_card(pg); press_item(pg.locator('.ohalo-card [data-id=rename]')); time.sleep(0.4)
    c = pg.evaluate(RC); shot(pg, 'rename')
    check('Rename…: a card, the name in it, ready to type; the ring gone, no panel', bool(c) and c['value'] == crate and c['focus'] == 'rc-name' and c['off'] and c['inView'] and not c['corner'] and halo(pg) is None and not pg.evaluate(PANEL), c)
    pg.keyboard.type('Boîte 1'); check('typing replaces it', pg.evaluate(RC)['value'] == 'Boîte 1' and not pg.evaluate(RC)['off'], pg.evaluate(RC))
    pg.keyboard.press('Enter'); there(pg, 'Boîte 1', 'Enter renames it')
    check('the card goes, it is still selected, the focus on the view', pg.evaluate(RC) is None and pg.evaluate(SELN) == 'Boîte 1' and pg.evaluate('document.activeElement?.tagName') == 'CANVAS')
    pg.evaluate("document.getElementById('ep-undo').click()"); there(pg, crate, 'Undo brings the old name back')

    # 3. what can't be: the page's own check, a refusal, closed before it came
    rename_card(pg, crate); pg.fill('#rc-name', 'ground-plane'); press_item(pg.locator('#rename-card .primary')); time.sleep(0.5)
    c = pg.evaluate(RC); check('a name already here: said in the card, what was typed kept', bool(c) and c['error'] != '' and c['value'] == 'ground-plane' and pg.evaluate(SAID)['text'] == '' and c['inView'], (c, pg.evaluate(SAID)))
    shot(pg, 'rename-refused')
    pg.evaluate('window.__names = { ms: 300 }')
    pg.fill('#rc-name', 'other'); press_item(pg.locator('#rename-card .primary')); time.sleep(0.1)
    check('Renaming…, while its answer is out', pg.evaluate(RC)['save'] == 'Renaming…', pg.evaluate(RC)); time.sleep(0.6)
    check('refused by the server: in the card', 'name refused' in pg.evaluate(RC)['error'] and pg.evaluate(SAID)['text'] == '', pg.evaluate(RC))
    pg.evaluate('window.__names = { ms: 900 }'); press_item(pg.locator('#rename-card .primary')); time.sleep(0.1)
    press_item(pg.locator('#rename-card .dc-close')); time.sleep(0.2); check('✕ closes it', pg.evaluate(RC) is None); time.sleep(1.1)
    check('closed before the refusal: said over the view', 'name refused' in pg.evaluate(SAID)['text'] and not pg.evaluate(SAID)['note'], pg.evaluate(SAID))
    pg.evaluate('window.__names = null')
    rename_card(pg, crate); pg.evaluate("window.__objectHalo_.openOn(atriumClient.som.getNodeByName('lamp-01'))"); time.sleep(0.4)
    check('another ring: the card goes', pg.evaluate(RC) is None)
    # Claude Duet's S-1 and N-3 (§35): Escape with the focus outside the card; a corner's halo
    ring_open(pg, 'lamp-shade'); label_card(pg); press_item(pg.locator('.ohalo-card [data-id=rename]')); time.sleep(0.3)
    pg.evaluate("document.activeElement.blur()"); pg.keyboard.press('Escape'); time.sleep(0.3)
    check('S-1: Escape outside the Rename card only closes it', pg.evaluate(RC) is None and pg.evaluate(SELN) == 'lamp-shade', pg.evaluate(SELN))
    pg.evaluate("window.__objectHalo_.openOn(atriumClient.som.getNodeByName('lamp-shade'))"); time.sleep(0.4)
    press_item(item(pg, 'Behaviour')); time.sleep(0.3); press_item(sub_item(pg, 'behavior-add')); time.sleep(0.4)
    BC = "!document.getElementById('behavior-card').hidden"; was = pg.evaluate(BC)
    pg.evaluate("document.activeElement.blur()"); pg.keyboard.press('Escape'); time.sleep(0.3)
    check('S-1: and Behaviour’s', was and not pg.evaluate(BC) and pg.evaluate(SELN) == 'lamp-shade', (was, pg.evaluate(SELN)))
    pg.evaluate("document.activeElement.blur()"); pg.keyboard.press('Escape'); time.sleep(0.3)
    check('with none open Escape goes up, as before', pg.evaluate(SELN) == 'lamp-01', pg.evaluate(SELN))
    rename_card(pg, crate); planet(pg); check('N-3: the planet’s halo: the card goes', pg.evaluate(RC) is None and pg.evaluate(ARC) is not None); pg.evaluate('window.__halos.close()')
    if TOUCH:
        rename_card(pg, crate); hh = 420 if SIZE == 'phone' else 190
        pg.evaluate("(h) => { Object.defineProperty(visualViewport, 'height', { value: h, configurable: true }); visualViewport.dispatchEvent(new Event('resize')) }", hh); time.sleep(0.3)
        c = pg.evaluate(RC); check('a keyboard up: the card is above it', c['y'] >= 0 and c['b'] <= hh + 0.5, (c, hh)); shot(pg, 'rename-keyboard')
        pg.evaluate("() => { delete visualViewport.height; visualViewport.dispatchEvent(new Event('resize')) }"); pg.keyboard.press('Escape')

    # 4. what is known of it: the group it is in, a credit, a model, a pad
    ring_open(pg, 'lamp-shade'); a = label_card(pg); check('a part: the group it is in', bool(a) and a['about'] == ['In lamp-01'], a)
    pg.evaluate("atriumClient.addNode({ name: 'ghost', translation: [0.6, 0.5, -1.2], extras: { atrium: { model: { url: '/models/none-' + 'x'.repeat(90) + '.glb' } } } })"); there(pg, 'ghost', '(a model that isn’t there)')
    pg.evaluate("__ep().select ? __ep().select(atriumClient.som.getNodeByName('ghost')) : 0"); ring_open(pg, 'ghost'); time.sleep(1.2)
    a = label_card(pg); check('a model: its address, and why it isn’t shown', bool(a) and len(a['about']) == 1 and a['about'][0].startswith('Model: /models/none-') and 'follows the URL' in a['about'][0] and 'loading' not in a['about'][0] and a['wide'] == 0 and a['inView'], a)
    shot(pg, 'model-about')
    pg.evaluate("window.__objectHalo_.close()")
    out = []; pg.route('**/models/slow.glb', lambda r: out.append(r))   # answered below, once it is selected
    pg.evaluate("atriumClient.addNode({ name: 'slow', translation: [-1, 0.5, -1], extras: { atrium: { model: { url: '/models/slow.glb' } } } })"); there(pg, 'slow', '(a model that is slow to fail)')
    ring_open(pg, 'slow'); pg.evaluate('window.__objectHalo_.close()')
    check('(still loading)', len(out) == 1 and pg.evaluate(SAID)['text'] == '', (len(out), pg.evaluate(SAID)))
    for r in out: r.fulfill(status=404, body='')
    pg.wait_for_timeout(700)
    check('it fails while it is selected: said over the view', 'couldn’t be shown' in pg.evaluate(SAID)['text'], pg.evaluate(SAID))
    pg.evaluate("atriumClient.addNode({ name: 'pad', translation: [0.3, 0, 0.3], extras: { atrium: { teleporter: { destination: '/' } } } })"); there(pg, 'pad', '(a pad where visitors arrive)')
    ring_open(pg, 'pad'); a = label_card(pg); check('a pad there: it says so', bool(a) and any('spawn point' in x for x in a['about']), a)
    pg.keyboard.press('Escape'); time.sleep(0.2); press_item(item(pg, 'Arrange')); time.sleep(0.3); press_item(sub_item(pg, 'move')); time.sleep(0.4)
    note = pg.evaluate("document.querySelector('#number-box .nb-note').textContent"); check('and so does Move’s box', 'spawn point' in note, note); shot(pg, 'pad-move')
    x = pg.locator('#number-box input[type=text]').nth(0); x.fill('9'); x.press('Enter'); time.sleep(0.6)
    note = pg.evaluate("document.querySelector('#number-box .nb-note').textContent"); check('moved away: not any more', note == '', note)

    # 5. Paste: a group's note, over the view
    ring_open(pg, 'lamp-01'); press_item(item(pg, 'Copy')); time.sleep(0.4); pg.evaluate('window.__objectHalo_.close()')
    pg.evaluate("document.getElementById('ep-paste').click()"); time.sleep(0.9)
    m = pg.evaluate(SAID); check('Paste says what came with it, not as a refusal', 'Pasted' in m['text'] and m['note'], m); shot(pg, 'paste-note')
    ring_open(pg, crate); check('N-5: and it stays while you go on', 'Pasted' in pg.evaluate(SAID)['text'], pg.evaluate(SAID)); pg.evaluate('window.__objectHalo_.close()')
    check('no page errors', not errors, errors); br.close()

    # 6. lights and cameras
    key2 = f'flt{random.randint(0, 1 << 30)}'; lights_world(key2)
    br, ctx, pg, errors = boot(p); connect(pg, key2); cdp = ctx.new_cdp_session(pg) if TOUCH else None
    planet(pg); check('not editing: no Lights', 'unseen' not in [i['id'] for i in pg.evaluate(ARC)])
    press_item(arc_item(pg, 'edit')); time.sleep(0.4); planet(pg)
    arc = pg.evaluate(ARC); check('Lights… in the planet’s halo, its items apart', [i['label'] for i in arc if i['id'] == 'unseen'] == ['Lights…'] and apart(arc), arc)
    shot(pg, 'planet-lights')
    press_item(arc_item(pg, 'unseen')); time.sleep(0.4)
    l = pg.evaluate(LIST); check('the lights and the camera, by name', bool(l) and l['names'] == ['Cam', 'LampGlow', 'Sun'], l); shot(pg, 'lights-list')
    pick(pg, 'LampGlow'); ring_for(pg, 'LampGlow', 'one chosen: selected, its ring open')
    h = halo(pg); check('it can be moved and deleted', bool(h) and {'arrange', 'delete'} <= set(h['items']) and ring_geom(pg)['onScreen'], h); shot(pg, 'light-ring')
    a = label_card(pg); check('why it can’t be renamed', bool(a) and not a['rename'] and 'light' in ' '.join(a['about']), a)
    asked = []; pg.on('dialog', lambda d: (asked.append(d.message), d.accept()))
    pg.keyboard.press('Escape'); time.sleep(0.2); press_item(item(pg, 'Delete')); time.sleep(0.9)
    check('Delete works on it, and asks first: Undo can’t bring a light back', len(asked) == 1 and not pg.evaluate(HAS, 'LampGlow'), (asked, pg.evaluate(SAID)))
    planet(pg); press_item(arc_item(pg, 'unseen')); time.sleep(0.4)
    l = pg.evaluate(LIST); check('and the list follows', bool(l) and l['names'] == ['Cam', 'Sun'], l)
    for n_ in ('Cam', 'Sun'):
        pg.evaluate(f"atriumClient.removeNode('{n_}')"); time.sleep(0.4)
    pg.keyboard.press('Escape'); pg.evaluate('window.__halos.close()'); time.sleep(0.2); planet(pg)
    check('with none left, no such item', 'unseen' not in [i['id'] for i in pg.evaluate(ARC)], pg.evaluate(ARC))
    check('no page errors (lights)', not errors, errors); br.close()

    # 7. a visitor: Inspect's About as before, no pencil, no Rename
    br, ctx, pg, errors = boot(p); connect(pg, key + '?visitor')
    if pg.evaluate("!!__ep && document.getElementById('inspect-toggle-btn').style.display !== 'none'"):
        ring_open(pg, 'crate-01')
        if halo(pg):
            check('a visitor: About is on the ring', 'about' in halo(pg)['items'], halo(pg))
            check('no pencil on the name', '✎' not in pg.evaluate("getComputedStyle(document.getElementById('ohalo-label'), '::before').content"))
            a = label_card(pg); check('its card has no Rename, and nothing of ours', bool(a) and not a['rename'] and a['about'] == [], a)
            pg.keyboard.press('Escape'); time.sleep(0.2); press_item(item(pg, 'About')); time.sleep(0.4)
            check('About… opens Inspect’s panel', pg.evaluate("(() => { const s = getComputedStyle(document.getElementById('inspect-panel')); return s.display !== 'none' && s.visibility === 'visible' })()") and not pg.evaluate(PANEL))
        else: check('a visitor can open a ring', False)
    check('no page errors (visitor)', not errors, errors); br.close()

    # 8. the classic page
    br, ctx, pg, errors = boot(p, extra='&bars=classic'); connect(pg, key)
    pg.evaluate("document.getElementById('edit-toggle-btn').click()"); time.sleep(0.4)
    check('the classic page keeps its Edit panel', pg.evaluate(PANEL) and 'an object to change it' not in pg.evaluate("document.getElementById('hud-hint').textContent"))
    t = [x for x in pg.evaluate(FIND_JS, SKIP) if x['name'] == crate][0]; (pg.touchscreen.tap if TOUCH else pg.mouse.click)(t['x'], t['y']); time.sleep(0.4)
    pg.evaluate("(v) => { const f = document.getElementById('ep-name'); f.value = v; f.dispatchEvent(new Event('change')) }", 'classic-name'); there(pg, 'classic-name', 'and its Name box renames')
    check('no page errors (classic)', not errors, errors); br.close()

print('ALL PASS' if not fails else f'{len(fails)} FAIL: {fails}')
sys.exit(1 if fails else 0)
