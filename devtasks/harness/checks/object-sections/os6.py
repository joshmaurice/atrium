# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
#
# object-sections browser checks for Behaviour (PREBRIEF-object-sections.md OS-L3),
# on server.mjs:
#   HARNESS_ROOT=/tmp/ah python3 devtasks/harness/checks/object-sections/os6.py [phone|landscape|desktop]
# Add…, Settings… and Import… (the panel, at its Behaviour section); Turn off and
# Turn on; Remove, which asks first; a slow answer, a refusal, another owner, a
# custom graph's question, a visitor, the keyboard.
import json, os
_os1 = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'os1.py')
exec(compile(open(_os1).read().split('\nwith sync_playwright()')[0], _os1, 'exec'))

VALUE = "(n) => atriumClient.som.getNodeByName(n)?.extras?.atrium?.behavior ?? null"
SUBS = """(() => [...document.querySelectorAll('.ohalo-sub .ohalo-sub-item')].map(e => ({ id: e.dataset.id, off: e.getAttribute('aria-disabled'), title: e.title, text: e.querySelector('.ohalo-label-text').textContent, cut: (() => { const t = e.querySelector('.ohalo-label-text'); return t.scrollWidth > t.clientWidth })() })))()"""
CARD = """(() => { const c = document.querySelector('.ohalo-choices'); if (!c) return null; const r = c.getBoundingClientRect()
  return { x: r.left, y: r.top, r: r.right, b: r.bottom, title: c.querySelector('.ohalo-choices-title').textContent, labels: [...c.querySelectorAll('.ohalo-choice-name')].map(e => e.textContent), note: c.querySelector('.ohalo-card-note')?.textContent ?? '' } })()"""
# the panel: in sight, where its Behaviour row is in it, and what has the focus
PANEL = """(() => { const p = document.getElementById('edit-panel'), r = p.getBoundingClientRect(), b = document.getElementById('ep-behavior-row').getBoundingClientRect(), s = getComputedStyle(p)
  const atEnd = p.scrollTop + p.clientHeight >= p.scrollHeight - 2
  return { shown: s.display !== 'none' && s.visibility === 'visible', from: b.top - r.top, inside: b.top >= r.top - 1 && b.bottom <= r.bottom + 1, atEnd, focus: document.activeElement?.id ?? '', importer: document.getElementById('ep-import-panel').style.display !== 'none', enabled: document.getElementById('ep-behavior-enabled').textContent, template: document.getElementById('ep-behavior-template').value } })()"""
WIDE = "(() => { const p = document.getElementById('edit-panel'), r = p.getBoundingClientRect(); return [...p.querySelectorAll('#ep-behavior-row *, #ep-behavior-params *, #ep-import-panel *')].filter(e => e.offsetWidth && e.tagName !== 'OPTION' && e.getBoundingClientRect().right > r.right).map(e => e.id || e.tagName) })()"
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
def at_section(label, s, focus):
    check(label, s['shown'] and s['inside'] and (s['from'] < 40 or s['atEnd']) and s['focus'] == focus, s)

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
    at_section('Add: the panel is there, at its Behaviour section, the picker focused', s, 'ep-behavior-template')
    check('Add: the halo is closed', halo(pg) is None)
    check('the section fits the panel, Import a graph too', pg.evaluate(FITS), pg.evaluate(WIDE))
    shot(pg, 'beh-add-panel')
    pg.select_option('#ep-behavior-template', 'select-visibility'); time.sleep(0.2)
    check('and with a template\'s settings', pg.evaluate(FITS), pg.evaluate(WIDE))
    shot(pg, 'beh-template')
    press_item(pg.locator('#ep-behavior-save'))
    pg.wait_for_function("(n) => !!atriumClient.som.getNodeByName(n).extras.atrium.behavior", arg=crate, timeout=8000); time.sleep(0.4)
    saved = pg.evaluate(VALUE, crate)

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

    # 6. Settings…: the same section, this behaviour in it; an unsaved "None" there
    press_item(sub_item(pg, 'behavior-settings')); time.sleep(0.5)
    s = pg.evaluate(PANEL)
    at_section('Settings: the panel at its Behaviour section', s, 'ep-behavior-template')
    check('with this behaviour in it', s['template'] == 'select-visibility' and not s['importer'], s)
    pg.select_option('#ep-behavior-template', 'None'); time.sleep(0.2)
    open_ring(pg, cdp, t); open_beh(pg)
    check('"None" picked and not saved: the ring says what is saved', ids(pg) == ON, pg.evaluate(SUBS))
    press_item(sub_item(pg, 'behavior-off')); wait_ids(pg, OFF, 'and turns it off')
    check('it is still the same behaviour', pg.evaluate(VALUE, crate) == {**saved, 'enabled': False})
    check('and the panel still has what was picked there (Duet\'s N-1)', pg.evaluate(PANEL)['template'] == 'None', pg.evaluate(PANEL))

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

    # 8. Import…: the importer open in the panel; its work is kept; a custom graph
    press_item(sub_item(pg, 'behavior-import')); time.sleep(0.5)
    s = pg.evaluate(PANEL)
    at_section('Import: the panel at its Behaviour section, the file button focused', s, 'ep-import-file')
    check('the importer is open', s['importer'], s)
    check('the importer fits too', pg.evaluate(FITS), pg.evaluate(WIDE))
    shot(pg, 'beh-import')
    pg.set_input_files('#ep-import-file', {'name': 'door.gltf', 'mimeType': 'model/gltf+json', 'buffer': json.dumps(GRAPH).encode()}); time.sleep(0.5)
    target = pg.evaluate("(n) => atriumClient.som.getNodeByName(n).extras.atrium.objectId ?? 'name:' + n", crate)
    pg.select_option('#ep-import-mapping select', target); time.sleep(0.3)
    open_ring(pg, cdp, t); open_beh(pg); press_item(sub_item(pg, 'behavior-import')); time.sleep(0.5)
    check('Import again: what was mapped is still there', pg.evaluate("document.querySelector('#ep-import-mapping select')?.value") == target and not pg.evaluate("document.getElementById('ep-import-save').disabled"), pg.evaluate("document.getElementById('ep-import-status').textContent"))
    press_item(pg.locator('#ep-import-save'))
    pg.wait_for_function("(n) => !!atriumClient.som.getNodeByName(n).extras.atrium.behavior", arg=crate, timeout=8000); time.sleep(0.5)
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

print('ALL PASS' if not fails else f'{len(fails)} FAIL: {fails}')
sys.exit(1 if fails else 0)
