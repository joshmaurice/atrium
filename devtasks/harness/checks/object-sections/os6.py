# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
#
# object-sections browser checks for Behaviour (PREBRIEF-object-sections.md OS-L3),
# on server.mjs:
#   HARNESS_ROOT=/tmp/ah python3 devtasks/harness/checks/object-sections/os6.py [phone|landscape|desktop]
# Add…, Settings… and Import… (Behaviour's own card, §30; Import… asks for the file at
# once); Turn off and Turn on; Remove, which asks first; a slow answer, a refusal,
# another owner, a custom graph's question, a visitor, the keyboard, the classic page.
import json, os
_os1 = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'os1.py')
exec(compile(open(_os1).read().split('\nwith sync_playwright()')[0], _os1, 'exec'))

VALUE = "(n) => atriumClient.som.getNodeByName(n)?.extras?.atrium?.behavior ?? null"
SUBS = """(() => [...document.querySelectorAll('.ohalo-sub .ohalo-sub-item')].map(e => ({ id: e.dataset.id, off: e.getAttribute('aria-disabled'), title: e.title, text: e.querySelector('.ohalo-label-text').textContent, cut: (() => { const t = e.querySelector('.ohalo-label-text'); return t.scrollWidth > t.clientWidth })() })))()"""
CARD = """(() => { const c = document.querySelector('.ohalo-choices'); if (!c) return null; const r = c.getBoundingClientRect()
  return { x: r.left, y: r.top, r: r.right, b: r.bottom, title: c.querySelector('.ohalo-choices-title').textContent, labels: [...c.querySelectorAll('.ohalo-choice-name')].map(e => e.textContent), note: c.querySelector('.ohalo-card-note')?.textContent ?? '' } })()"""
# Behaviour's card: what it shows, where it is, and what has the focus
PANEL = """(() => { const c = document.getElementById('behavior-card'), r = c.getBoundingClientRect(), p = getComputedStyle(document.getElementById('edit-panel'))
  const seen = (id) => { const e = document.getElementById(id); return !!e && e.offsetWidth > 0 }, hit = (e) => { const q = e?.getBoundingClientRect(); return !!q && q.width > 0 && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top }
  return { shown: !c.hidden, view: c.dataset.view, title: document.getElementById('bc-title').textContent, focus: document.activeElement?.id ?? '', inView: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
    corner: hit(document.getElementById('halo-cluster')), old: p.display !== 'none' && p.visibility === 'visible', picker: seen('ep-behavior-template'), importer: seen('ep-import-panel'), remove: seen('ep-behavior-remove'), onOff: seen('ep-behavior-enabled'),
    status: document.getElementById('ep-behavior-status').textContent, enabled: document.getElementById('ep-behavior-enabled').textContent, template: document.getElementById('ep-behavior-template').value } })()"""
WIDE = "(() => { const p = document.getElementById('behavior-card'), r = p.getBoundingClientRect(); return [...p.querySelectorAll('*')].filter(e => e.offsetWidth && e.tagName !== 'OPTION' && e.getBoundingClientRect().right > r.right).map(e => e.id || e.tagName) })()"
FITS = WIDE + '.length === 0'
MSG = "(() => { const e = document.getElementById('halo-message'), r = e.getBoundingClientRect(); return { text: e.textContent, x: r.left, r: r.right, y: r.top } })()"
# hold this page's behaviour sends: refuse them, or let them go late
HOLD = """() => { const P = WebSocket.prototype, send = P.send; window.__held = 0
  P.send = function (d) { const h = window.__hold; let m = null; try { m = JSON.parse(d) } catch {}
    if (h && m?.type === 'send' && m.field === 'extras.atrium.behavior') { window.__held++
      if (h.mode === 'reject') { setTimeout(() => this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ type: 'error', seq: m.seq, code: 'INVALID_VALUE', message: 'stubbed: behaviour refused' }) })), h.ms); return }
      if (h.mode === 'gate') { (h.queue ??= []).push(() => send.call(this, d)); return }   // until the check lets go
      setTimeout(() => send.call(this, d), h.ms); return }
    return send.call(this, d) } }"""
# the write that gives an object its id, half a second late
HOLD_IDS = """() => { const P = WebSocket.prototype, send = P.send; P.send = function (d) { let m = null; try { m = JSON.parse(d) } catch {}
    if (m?.type === 'send' && /objectId/.test(m.field ?? '')) { setTimeout(() => send.call(this, d), 500); return } return send.call(this, d) } }"""
ON = ['behavior-off', 'behavior-settings', 'behavior-import', 'behavior-remove']
OFF = ['behavior-on'] + ON[1:]
NONE = ['behavior-add', 'behavior-import']

def ids(pg): return [s['id'] for s in pg.evaluate(SUBS)]
def wait_ids(pg, want, label, timeout=6000):
    try:
        pg.wait_for_function("(w) => [...document.querySelectorAll('.ohalo-sub .ohalo-sub-item:not([aria-disabled])')].map(e => e.dataset.id).join() === w", arg=','.join(want), timeout=timeout)
    except Exception: pass
    check(label, [s['id'] for s in pg.evaluate(SUBS) if not s['off']] == want, pg.evaluate(SUBS))
def open_beh(pg):
    press_item(item(pg, 'Behaviour')); time.sleep(0.4)
def open_ring(pg, cdp, t):
    pg.evaluate("window.__objectHalo_.close()")
    # the panel may be over it: the halo's own way in then
    if pg.evaluate("([x, y]) => document.elementFromPoint(x, y)?.tagName", [t['x'], t['y']]) == 'CANVAS': open_on(pg, cdp, t)
    if (halo(pg) or {}).get('node') != t['name']:
        pg.evaluate("(n) => window.__objectHalo_.openOn(atriumClient.som.getNodeByName(n))", t['name']); time.sleep(0.4)
def at_card(label, s, view):
    focus = {'settings': 'ep-behavior-template', 'import': 'ep-import-file'}[view]
    check(label, s['shown'] and s['view'] == view and s['picker'] == (view == 'settings') and s['importer'] == (view == 'import') and s['focus'] == focus, s)
    check('  and not the Edit panel; on the view, clear of the corner', not s['old'] and s['inView'] and not s['corner'], s)

def lit(t, v): return {'type': t, 'value': v if isinstance(v, list) else [v]}
# a graph that writes as soon as it loads: the one Turn on asks about
GRAPH = {'asset': {'version': '2.0'}, 'nodes': [{'name': 'door'}], 'extensions': {'KHR_interactivity': {'graph': 0, 'graphs': [{
    'types': [{'signature': s} for s in ('bool', 'int', 'float', 'float3', 'float4', 'ref', 'float2')],
    'declarations': [{'op': 'event/onStart'}, {'op': 'pointer/set'}],
    'nodes': [{'declaration': 0, 'flows': {'out': {'node': 1, 'socket': 'in'}}},
              {'declaration': 1, 'configuration': {'pointer': {'value': ['/nodes/0/extensions/KHR_node_visibility/visible']}, 'type': {'value': [0]}}, 'values': {'value': lit(0, True)}}]}]}}}

with sync_playwright() as p:
    br, ctx, pg, errors = boot(p)
    asked = []
    answer = [True]
    def on_dialog(d):
        asked.append(d.message); (d.accept if answer[0] else d.dismiss)()
    pg.on('dialog', on_dialog)
    key = f'os{random.randint(0, 1 << 30)}'
    connect(pg, key); pg.evaluate(HOLD)
    cdp = ctx.new_cdp_session(pg) if TOUCH else None
    t = pg.evaluate(FIND_JS, SKIP)[0]
    crate = t['name']

    # 1. none yet: Add… and Import…
    open_ring(pg, cdp, t)
    h = halo(pg)
    check('OS-L3: Behaviour is on a plain object\'s ring, after Hide', bool(h) and 'behavior' in h['items'] and h['items'].index('behavior') == h['items'].index('hide') + 1, h)
    check('the ring is on the view, its items apart', (lambda g: g['onScreen'] and g['minGap'] >= g['w'] - 1)(ring_geom(pg)), ring_geom(pg))
    check('its icon is a drawing', bool(pg.evaluate(DRAWN, '#ohalo-ring [data-id="behavior"]')))
    check('its name is not cut short', pg.evaluate("(() => { const t = document.querySelector('#ohalo-ring [data-id=\"behavior\"] .ohalo-label-text'); return t.scrollWidth <= t.clientWidth })()"))
    shot(pg, 'beh-ring')
    open_beh(pg)
    check('with none: Add and Import', ids(pg) == NONE, pg.evaluate(SUBS))
    check('on the view', inside_view(pg.evaluate(SUB)), pg.evaluate(SUB))
    shot(pg, 'beh-none')

    # 2. Add…: the panel, at the section; a template saved there
    press_item(sub_item(pg, 'behavior-add')); time.sleep(0.5)
    s = pg.evaluate(PANEL)
    at_card('Add: Behaviour\'s card, the picker focused', s, 'settings')
    check('nothing saved: nothing is said to run, and there is no Enabled', s['status'] == '' and not s['onOff'], s)
    check('Add: the halo is closed', halo(pg) is None)
    check('what is in it fits, Import a graph too', pg.evaluate(FITS), pg.evaluate(WIDE))
    shot(pg, 'beh-add-panel')
    pg.select_option('#ep-behavior-template', 'select-visibility'); time.sleep(0.2)
    check('and with a template\'s settings', pg.evaluate(FITS), pg.evaluate(WIDE))
    shot(pg, 'beh-template')
    press_item(pg.locator('#ep-behavior-save'))
    pg.wait_for_function("(n) => !!atriumClient.som.getNodeByName(n).extras.atrium.behavior", arg=crate, timeout=8000); time.sleep(0.4)
    saved = pg.evaluate(VALUE, crate)
    s = pg.evaluate(PANEL)
    check('saved: the card stays, and says it runs', s['shown'] and s['onOff'] and s['status'] == 'Running' and s['inView'] and not s['corner'], s)
    check('Remove is on the ring only', not s['remove'])
    shot(pg, 'beh-card-saved')
    pg.evaluate("window.__hold = { mode: 'reject', ms: 150 }")
    press_item(pg.locator('#ep-behavior-enabled')); time.sleep(0.8)
    s = pg.evaluate(PANEL)
    check('a refusal shows in the card, not over the view too', 'refused' in s['status'] and s['enabled'] == 'Enabled' and pg.evaluate(MSG)['text'] == '', (s, pg.evaluate(MSG)))
    check('and is scrolled into sight', pg.evaluate("(() => { const e = document.getElementById('ep-behavior-status').getBoundingClientRect(), c = document.getElementById('behavior-card').getBoundingClientRect(); return e.top >= c.top && e.bottom <= c.bottom })()"))
    pg.evaluate("window.__hold = { mode: 'reject', ms: 900 }")
    press_item(pg.locator('#ep-behavior-save')); time.sleep(0.1)
    pg.evaluate("document.querySelector('#behavior-card .dc-close').click()"); time.sleep(0.2)
    check('closing says nothing by itself', pg.evaluate(MSG)['text'] == '', pg.evaluate(MSG)); time.sleep(1.2)
    check('closed before the refusal came: it is said over the view', not pg.evaluate(PANEL)['shown'] and 'refused' in pg.evaluate(MSG)['text'], pg.evaluate(MSG))
    pg.evaluate("window.__hold = null")

    # 3. the ring with one
    open_ring(pg, cdp, t); open_beh(pg)
    check('with one that is on: Turn off, Settings, Import, Remove', ids(pg) == ON, pg.evaluate(SUBS))
    check('the words', [x['text'] for x in pg.evaluate(SUBS)] == ['Turn off', 'Settings…', 'Import…', 'Remove…'], pg.evaluate(SUBS))
    check('no label is cut short', not any(x['cut'] for x in pg.evaluate(SUBS)), pg.evaluate(SUBS))
    check('all its icons are drawings', all(pg.evaluate(DRAWN, f'.ohalo-sub [data-id="{i}"]') for i in ids(pg)))
    check('on the view', inside_view(pg.evaluate(SUB)), pg.evaluate(SUB))
    check('it says what it does, and that it is on', pg.evaluate("document.querySelector('#ohalo-ring [data-id=\"behavior\"]').title") == 'On select: show or hide (on)')
    shot(pg, 'beh-on')

    # 4. Turn off, Turn on: in place, the same value but for `enabled`
    was = pg.evaluate(SUB)
    press_item(sub_item(pg, 'behavior-off'))
    wait_ids(pg, OFF, 'Turn off: it becomes Turn on, the group still open')
    now = pg.evaluate(SUB)
    check('and nothing moved', all(abs(a['x'] - b['x']) < 1 and abs(a['y'] - b['y']) < 1 for a, b in zip(was, now)), (was, now))
    check('only `enabled` changed', pg.evaluate(VALUE, crate) == {**saved, 'enabled': False}, pg.evaluate(VALUE, crate))
    check('the panel says the same', pg.evaluate(PANEL)['enabled'] == 'Disabled', pg.evaluate(PANEL))
    shot(pg, 'beh-off')
    press_item(sub_item(pg, 'behavior-on'))
    wait_ids(pg, ON, 'Turn on again')
    check('a template never asks', asked == [], asked)

    # 5. a slow answer, then a refusal
    pg.evaluate("window.__hold = { mode: 'delay', ms: 1200 }; window.__held = 0")
    press_item(sub_item(pg, 'behavior-off')); time.sleep(0.25)
    check('while the answer is out: all dimmed, none gone, nothing claimed yet', ids(pg) == ON and all(x['off'] == 'true' for x in pg.evaluate(SUBS)), pg.evaluate(SUBS))
    shot(pg, 'beh-waiting')
    sub_item(pg, 'behavior-off').dispatch_event('click'); time.sleep(0.1)
    check('a second tap sends nothing', pg.evaluate('window.__held') == 1)
    wait_ids(pg, OFF, 'then Turn on')
    pg.evaluate("window.__hold = { mode: 'reject', ms: 150 }")
    press_item(sub_item(pg, 'behavior-on')); time.sleep(0.8)
    m = pg.evaluate(MSG)
    check('a refusal says why, on the view', 'refused' in m['text'] and m['x'] >= 0 and m['r'] <= VIEW['viewport']['width'] and m['y'] >= 0, m)
    wait_ids(pg, OFF, 'it is still off')
    check('in the panel too', pg.evaluate(PANEL)['enabled'] == 'Disabled', pg.evaluate(PANEL))
    shot(pg, 'beh-refused')
    pg.evaluate("window.__hold = null")
    press_item(sub_item(pg, 'behavior-on')); wait_ids(pg, ON, 'and it can be tried again')
    check('the message goes with the new try', pg.evaluate(MSG)['text'] == '')

    # 5b. Duet's S-1: another object and back while a write is out
    GO = "(n) => window.__objectHalo_.openOn(atriumClient.som.getNodeByName(n))"
    pg.evaluate("window.__hold = { mode: 'gate' }; window.__held = 0")
    press_item(sub_item(pg, 'behavior-off')); time.sleep(0.2)
    pg.evaluate(GO, 'lamp-01'); time.sleep(0.3); open_beh(pg)
    check('another object meanwhile: its own items can be used', [x['id'] for x in pg.evaluate(SUBS) if not x['off']] == NONE, pg.evaluate(SUBS))
    pg.evaluate(GO, crate); time.sleep(0.3); open_beh(pg)
    check('back, the answer still out: all dimmed, in the panel too', all(x['off'] == 'true' for x in pg.evaluate(SUBS)) and pg.evaluate("document.getElementById('ep-behavior-enabled').disabled"), pg.evaluate(SUBS))
    sub_item(pg, 'behavior-off').dispatch_event('click'); time.sleep(0.2)
    pg.evaluate("window.__hold.queue.forEach((f) => f())")
    wait_ids(pg, OFF, 'then it is off')
    check('one write in all', pg.evaluate('window.__held') == 1, pg.evaluate('window.__held'))
    pg.evaluate("window.__hold = null")
    press_item(sub_item(pg, 'behavior-on')); wait_ids(pg, ON, 'and on again')

    # 6. Settings…: the card, from what is saved; a pick left behind; it goes with its object
    press_item(sub_item(pg, 'behavior-settings')); time.sleep(0.5)
    s = pg.evaluate(PANEL)
    at_card('Settings: the card', s, 'settings')
    check('with this behaviour in it', s['template'] == 'select-visibility', s)
    pg.select_option('#ep-behavior-template', 'None'); time.sleep(0.2)
    check('"None" picked: it says where Remove is', 'Remove…' in pg.evaluate(PANEL)['status'], pg.evaluate(PANEL))
    open_ring(pg, cdp, t)
    check('a ring: the card goes', not pg.evaluate(PANEL)['shown'])
    open_beh(pg)
    check('the ring says what is saved', ids(pg) == ON, pg.evaluate(SUBS))
    press_item(sub_item(pg, 'behavior-off')); wait_ids(pg, OFF, 'and turns it off')
    check('it is still the same behaviour', pg.evaluate(VALUE, crate) == {**saved, 'enabled': False})
    press_item(sub_item(pg, 'behavior-settings')); time.sleep(0.5)
    check('Settings again: what is saved, not the pick left behind', pg.evaluate(PANEL)['template'] == 'select-visibility', pg.evaluate(PANEL))
    pg.keyboard.press('Delete'); time.sleep(0.3)
    check('Delete in the card doesn\'t delete the object', pg.evaluate("(n) => !!atriumClient.som.getNodeByName(n)", crate))
    pg.keyboard.press('Escape'); time.sleep(0.2)
    check('Escape closes it, the object still selected, the focus on the view', not pg.evaluate(PANEL)['shown'] and pg.evaluate("__ep().selected?.name") == crate and pg.evaluate("document.activeElement?.tagName") == 'CANVAS', pg.evaluate("document.activeElement?.tagName"))
    open_ring(pg, cdp, t); open_beh(pg); press_item(sub_item(pg, 'behavior-settings')); time.sleep(0.4)
    pg.evaluate(GO, 'lamp-01'); time.sleep(0.3)
    check('another object: the card goes', not pg.evaluate(PANEL)['shown'])
    pg.evaluate("window.__objectHalo_.close()"); open_ring(pg, cdp, t)
    open_beh(pg); press_item(sub_item(pg, 'behavior-settings')); time.sleep(0.4)
    check('the card says which tab runs behaviours (§33)', pg.evaluate("document.getElementById('ep-host-status').offsetWidth > 0 && document.getElementById('ep-host-status').textContent") == 'Script host: this tab (behaviours run here)', pg.evaluate("document.getElementById('ep-host-status').textContent"))
    open_ring(pg, cdp, t); open_beh(pg)

    # 7. another owner
    br2, ctx2, pg2, errors2 = boot(p); connect(pg2, key)
    pg2.evaluate("([n, v]) => atriumClient.sendField(n, 'extras.atrium.behavior', v)", [crate, saved])
    wait_ids(pg, ON, 'turned on by another owner: the open group follows')
    press_item(sub_item(pg, 'behavior-remove')); time.sleep(0.4)
    c = pg.evaluate(CARD)
    check('Remove asks first, and says Undo can\'t help', bool(c) and c['title'] == 'Remove its behaviour?' and c['labels'] == ['Remove it'] and 'Undo' in c['note'] and pg.evaluate(VALUE, crate) == saved, c)
    check('the question is on the view', bool(c) and c['x'] >= 0 and c['y'] >= 0 and c['r'] <= VIEW['viewport']['width'] and c['b'] <= VIEW['viewport']['height'], c)
    shot(pg, 'beh-remove')
    pg2.evaluate("([n, v]) => atriumClient.sendField(n, 'extras.atrium.behavior', { ...v, enabled: false })", [crate, saved]); time.sleep(0.6)
    press_item(pg.locator('.ohalo-choice').first); time.sleep(0.5)
    check('changed while it asked: not removed, and it says so', pg.evaluate(VALUE, crate) is not None and 'just changed' in pg.evaluate(MSG)['text'], pg.evaluate(MSG))
    wait_ids(pg, OFF, 'and the group shows it as it is')
    press_item(sub_item(pg, 'behavior-remove')); time.sleep(0.4)
    pg.keyboard.press('Escape'); time.sleep(0.3)
    check('Escape answers no', ids(pg) == OFF and pg.evaluate(VALUE, crate) is not None)
    press_item(sub_item(pg, 'behavior-remove')); time.sleep(0.4)
    press_item(pg.locator('.ohalo-choice').first)
    wait_ids(pg, NONE, 'Remove it: back to Add and Import')
    check('it is gone, for the other owner too', pg.evaluate(VALUE, crate) is None and pg2.evaluate(VALUE, crate) is None)
    check('no page errors (the other owner)', not errors2, errors2)
    br2.close()

    # 8. Import…: the file chooser at once; its work is kept; a custom graph
    FILE = {'name': 'door.gltf', 'mimeType': 'model/gltf+json', 'buffer': json.dumps(GRAPH).encode()}
    asks = []
    pg.on('filechooser', lambda f: asks.append(f))
    with pg.expect_file_chooser(timeout=4000) as fc: press_item(sub_item(pg, 'behavior-import'))
    check('Import: the file chooser opens at once', bool(fc.value)); time.sleep(0.3)
    s = pg.evaluate(PANEL)
    at_card('with the importer behind it, alone in the card', s, 'import')
    check('the importer fits too', pg.evaluate(FITS), pg.evaluate(WIDE))
    shot(pg, 'beh-import')
    press_item(pg.locator('#ep-import-close')); time.sleep(0.3)
    check('Cancel, straight from the ring: the card goes', not pg.evaluate(PANEL)['shown'])
    open_ring(pg, cdp, t); open_beh(pg); press_item(sub_item(pg, 'behavior-add')); time.sleep(0.4)
    with pg.expect_file_chooser(timeout=4000) as fc: press_item(pg.locator('#ep-import-open'))
    time.sleep(0.2); check('the card\'s own button does the same', pg.evaluate(PANEL)['view'] == 'import')
    press_item(pg.locator('#ep-import-close')); time.sleep(0.3)
    at_card('Cancel there: back to the settings', pg.evaluate(PANEL), 'settings')
    with pg.expect_file_chooser(timeout=4000) as fc: press_item(pg.locator('#ep-import-open'))
    fc.value.set_files(FILE); time.sleep(0.5)
    target = pg.evaluate("(n) => atriumClient.som.getNodeByName(n).extras.atrium.objectId ?? 'name:' + n", crate)
    pg.select_option('#ep-import-mapping select', target); time.sleep(0.3)
    s = pg.evaluate(PANEL)
    check('mapped: it fits, on the view, clear of the corner', pg.evaluate(FITS) and s['inView'] and not s['corner'], (s, pg.evaluate(WIDE)))
    shot(pg, 'beh-mapped')
    before = len(asks)
    open_ring(pg, cdp, t); open_beh(pg); press_item(sub_item(pg, 'behavior-add')); time.sleep(0.4)
    at_card('Add with a graph half mapped: the settings', pg.evaluate(PANEL), 'settings')
    open_ring(pg, cdp, t); open_beh(pg); press_item(sub_item(pg, 'behavior-import')); time.sleep(0.5)
    check('Import again: what was mapped is still there, and no chooser over it', len(asks) == before and pg.evaluate("document.querySelector('#ep-import-mapping select')?.value") == target and not pg.evaluate("document.getElementById('ep-import-save').disabled"), (len(asks), before, pg.evaluate("document.getElementById('ep-import-status').textContent")))
    pg.evaluate("window.__hold = { mode: 'reject', ms: 150 }")
    press_item(pg.locator('#ep-import-save')); time.sleep(0.8)
    check('a refused graph says so in the card, and can be saved again', 'refused' in pg.evaluate("document.getElementById('ep-import-status').textContent") and pg.evaluate(PANEL)['view'] == 'import' and pg.evaluate(MSG)['text'] == '', pg.evaluate(PANEL))
    pg.evaluate("window.__hold = null")
    press_item(pg.locator('#ep-import-save'))
    pg.wait_for_function("(n) => !!atriumClient.som.getNodeByName(n).extras.atrium.behavior", arg=crate, timeout=8000); time.sleep(0.5)
    s = pg.evaluate(PANEL)
    at_card('saved: the settings, with the graph', s, 'settings')
    check('called Custom graph', s['template'] == 'Custom graph' and s['onOff'], s)
    shot(pg, 'beh-graph-saved')
    # Claude Duet's N-7 and N-8 (§35): the last file isn't offered again; a Save left too soon is said
    other = next(x['name'] for x in pg.evaluate(FIND_JS, SKIP) if x['name'] != crate) if len(pg.evaluate(FIND_JS, SKIP)) > 1 else 'lamp-01'
    pg.evaluate("(n) => window.__objectHalo_.openOn(atriumClient.som.getNodeByName(n))", other); time.sleep(0.4); open_beh(pg)
    with pg.expect_file_chooser(timeout=4000) as fc: press_item(sub_item(pg, 'behavior-import'))
    time.sleep(0.3); st = pg.evaluate("({ said: document.getElementById('ep-import-status').textContent, name: document.getElementById('ep-import-file-name').textContent, rows: document.querySelectorAll('#ep-import-mapping select').length })")
    check('N-7: Import… on another object, cancelled: not the earlier file', st['name'] == '' and st['rows'] == 0 and 'Choose a graph file' in st['said'], st)
    press_item(pg.locator('#ep-import-close')); time.sleep(0.3)
    pg.evaluate("atriumClient.addNode({ name: 'fresh', translation: [0, 0.2, -2], extras: { atrium: {} } })"); time.sleep(0.5)
    pg.evaluate(HOLD_IDS)
    pg.evaluate("(n) => window.__objectHalo_.openOn(atriumClient.som.getNodeByName(n))", 'fresh'); time.sleep(0.4); open_beh(pg); press_item(sub_item(pg, 'behavior-add')); time.sleep(0.3)
    pg.select_option('#ep-behavior-template', 'select-visibility'); press_item(pg.locator('#ep-behavior-save')); time.sleep(0.1)
    pg.evaluate(GO, crate); time.sleep(0.9)
    check('N-8: a Save left for another object before its last write is said', 'wasn’t saved' in pg.evaluate(MSG)['text'] and 'fresh' in pg.evaluate(MSG)['text'] and pg.evaluate(VALUE, 'fresh') is None, (pg.evaluate(MSG), pg.evaluate(VALUE, 'fresh')))
    pg.evaluate("atriumClient.removeNode('fresh')"); time.sleep(0.3)
    open_ring(pg, cdp, t); open_beh(pg)
    on = pg.evaluate(VALUE, crate).get('enabled') is not False
    check('a custom graph: the same four', ids(pg) == (ON if on else OFF), pg.evaluate(SUBS))
    check('called what the panel calls it', pg.evaluate("document.querySelector('#ohalo-ring [data-id=\"behavior\"]').title").startswith('Custom graph'))
    if on: press_item(sub_item(pg, 'behavior-off')); wait_ids(pg, OFF, 'a custom graph turns off')
    answer[0] = False
    press_item(sub_item(pg, 'behavior-on')); time.sleep(0.6)
    check('Turn on asks, as the panel does; "no" leaves it off', len(asked) == 1 and pg.evaluate(VALUE, crate)['enabled'] is False and ids(pg) == OFF, (asked, pg.evaluate(SUBS)))
    check('and the view says so (Duet\'s N-4)', pg.evaluate(MSG)['text'] == 'Left off.', pg.evaluate(MSG))
    answer[0] = True
    press_item(sub_item(pg, 'behavior-on')); wait_ids(pg, ON, '"yes" turns it on')
    check('and the message is gone', pg.evaluate(MSG)['text'] == '', pg.evaluate(MSG))

    # 9. the keyboard: the focus goes from Turn off to Turn on
    if not TOUCH:
        pg.evaluate("document.querySelector('.ohalo-sub [data-id=\"behavior-off\"]').focus()"); pg.keyboard.press('Enter')
        wait_ids(pg, OFF, 'Enter turns it off')
        check('the focus is on Turn on', pg.evaluate("document.activeElement?.dataset.id") == 'behavior-on', pg.evaluate("document.activeElement?.outerHTML.slice(0, 80)"))
    check('no page errors', not errors, errors)

    # 10. a visitor
    br3, ctx3, pg3, errors3 = boot(p); connect(pg3, key + '?visitor')
    pg3.evaluate("(n) => window.__objectHalo_.openOn(atriumClient.som.getNodeByName(n))", crate); time.sleep(0.5)
    h = halo(pg3)
    check('a visitor has no Behaviour', bool(h) and h['mode'] == 'inspect' and not any(i.startswith('behavior') for i in h['items']), h)
    check('no page errors (visitor)', not errors3, errors3)
    br3.close(); br.close()

    # 11. the classic page: the section stays in the panel
    br4, ctx4, pg4, errors4 = boot(p, '&bars=classic'); connect(pg4, key)
    r = pg4.evaluate("(() => ({ inPanel: ['ep-behavior-row', 'ep-import-panel', 'ep-behavior-log'].every(i => !!document.getElementById(i).closest('#edit-panel')), card: !!document.getElementById('behavior-card'), button: document.getElementById('ep-host-status').closest('#edit-panel') ? 0 : 1 }))()")
    check('the classic page: in the panel, the host line too, no card', r == {'inPanel': True, 'card': False, 'button': 0}, r)
    pg4.evaluate("document.getElementById('edit-toggle-btn').click()"); time.sleep(0.3)
    c = next(x for x in pg4.evaluate(FIND_JS, SKIP) if x['name'] == crate)
    (pg4.touchscreen.tap if TOUCH else pg4.mouse.click)(c['x'], c['y']); time.sleep(0.5)
    check('its Behaviour section is there', pg4.evaluate("document.getElementById('ep-behavior-template').value") == 'Custom graph')
    pg4.evaluate("document.getElementById('ep-import-open').click()")
    pg4.set_input_files('#ep-import-file', FILE); time.sleep(0.4)
    pg4.select_option('#ep-import-mapping select', target); time.sleep(0.2)
    pg4.evaluate("document.getElementById('ep-import-save').click()"); time.sleep(0.8)
    r = pg4.evaluate("(() => ({ open: document.getElementById('ep-import-panel').style.display !== 'none', said: document.getElementById('ep-import-status').textContent, close: document.getElementById('ep-import-close').textContent }))()")
    check('and its importer works as before', r['open'] and r['said'].startswith('Saved') and r['close'] == 'Close', r)
    check('no page errors (classic)', not errors4, errors4)
    br4.close()

print('ALL PASS' if not fails else f'{len(fails)} FAIL: {fails}')
sys.exit(1 if fails else 0)
