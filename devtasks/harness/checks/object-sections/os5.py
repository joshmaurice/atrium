# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
#
# object-sections browser checks for Animation (PREBRIEF-object-sections.md OS-L4),
# on server.mjs:
#   HARNESS_ROOT=/tmp/ah python3 devtasks/harness/checks/object-sections/os5.py [phone|landscape|desktop]
# Play, Stop, Loop and Choose clip… on an animated model's ring; what changes while
# the group is open; a refusal; one clip; no clips; the panel and the server agree.
import os
_os1 = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'os1.py')
exec(compile(open(_os1).read().split('\nwith sync_playwright()')[0], _os1, 'exec'))

FOX, CESIUM, BOX = A + '/khronos/Fox.glb', A + '/khronos/CesiumMan.glb', A + '/khronos/BoxAnimated.glb'
VALUE = "(n) => atriumClient.som.getNodeByName(n)?.extras?.atrium?.animation ?? null"
STATE = "(n) => __anim().modelAnimations.status(n)"
SUBS = """(() => [...document.querySelectorAll('.ohalo-sub .ohalo-sub-item')].map(e => ({ id: e.dataset.id, pressed: e.getAttribute('aria-pressed'), off: e.getAttribute('aria-disabled'), title: e.title, label: e.getAttribute('aria-label'), cut: (() => { const t = e.querySelector('.ohalo-label-text'); return t.scrollWidth > t.clientWidth })() })))()"""
LIST = """(() => { const c = document.querySelector('.ohalo-choices'); if (!c) return null; const r = c.getBoundingClientRect()
  return { x: r.left, y: r.top, r: r.right, b: r.bottom, labels: [...c.querySelectorAll('.ohalo-choice-name')].map(e => e.textContent), now: [...c.querySelectorAll('[aria-current]')].map(e => e.textContent), note: c.querySelector('.ohalo-card-note')?.textContent ?? '' } })()"""
ROW = "(() => { const g = (i) => document.getElementById(i); return { clip: g('ep-anim-clip').value, loop: g('ep-anim-loop').checked, play: !g('ep-anim-play').disabled, stop: !g('ep-anim-stop').disabled } })()"
# the colour an element is drawn in, with the finger or the mouse still where it tapped
LIT_BG, GREY = 'rgb(91, 33, 182)', 'rgb(58, 58, 58)'
BG = "(s) => getComputedStyle(document.querySelector(s)).backgroundColor"
LOOP = '.ohalo-sub [data-id="loop"]'
# hold the animation sends: refuse them, or let them go late
HOLD = """() => { const P = WebSocket.prototype, send = P.send; window.__held = 0
  P.send = function (d) { const h = window.__hold; let m = null; try { m = JSON.parse(d) } catch {}
    if (h && m?.type === 'send' && m.field === 'extras.atrium.animation') { window.__held++
      if (h.mode === 'reject') { setTimeout(() => this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ type: 'error', seq: m.seq, code: 'INVALID_VALUE', message: 'stubbed: animation refused' }) })), h.ms); return }
      setTimeout(() => send.call(this, d), h.ms); return }
    return send.call(this, d) } }"""

ALL = ['play', 'stop', 'loop', 'choose-clip']
def ids(pg): return [s['id'] for s in pg.evaluate(SUBS)]
def usable(pg): return [s['id'] for s in pg.evaluate(SUBS) if not s['off']]
def wait_ids(pg, want, label, timeout=6000):
    try:
        pg.wait_for_function("(w) => [...document.querySelectorAll('.ohalo-sub .ohalo-sub-item:not([aria-disabled])')].map(e => e.dataset.id).join() === w", arg=','.join(want), timeout=timeout)
    except Exception: pass
    check(label, usable(pg) == want, pg.evaluate(SUBS))
def sub_of(pg, id_): return next((s for s in pg.evaluate(SUBS) if s['id'] == id_), None)
def open_anim(pg):
    press_item(item(pg, 'Animation')); time.sleep(0.4)
def add_model(pg, name, url, scale):
    """A model in front of the camera, the others out of the way."""
    pg.evaluate("""([name, url, s]) => { const cam = stage.camera, v = cam.position.clone(); cam.getWorldPosition(v); const d = v.clone(); cam.getWorldDirection(d); d.y = 0; d.normalize()
      for (const n of atriumClient.som.nodes) if (n.name.startsWith('crate') || n.name.startsWith('model-')) atriumClient.removeNode(n.name)
      const me = stage.avatar.localNode.translation
      atriumClient.addNode({ name, translation: [me[0] + d.x * 3, 0, me[2] + d.z * 3], scale: [s, s, s], extras: { atrium: { model: { url } } } }) }""", [name, url, scale])
    pg.wait_for_function("(n) => __mb.status(n)?.status === 'loaded' && __anim().modelAnimations.status(n).state !== 'loading'", arg=name, timeout=60000); time.sleep(0.6)
    return pg.evaluate("""(n) => { const o = stage.scene.getObjectByName(n); o.updateWorldMatrix(true, true); const c = new __THREE_Box3().setFromObject(o).getCenter(o.position.clone()).project(stage.camera), b = document.getElementById('viewport').getBoundingClientRect()
      return { name: n, x: b.left + (c.x + 1) / 2 * b.width, y: b.top + (1 - c.y) / 2 * b.height } }""", name)
def open_model(pg, cdp, t):
    pg.evaluate("window.__objectHalo_.close()")
    open_on(pg, cdp, t)
    if (halo(pg) or {}).get('node') != t['name']:   # a thin model: the press went past it
        pg.evaluate("(n) => window.__objectHalo_.openOn(atriumClient.som.getNodeByName(n))", t['name']); time.sleep(0.4)

with sync_playwright() as p:
    br, ctx, pg, errors = boot(p)
    key = f'os{random.randint(0, 1 << 30)}'
    connect(pg, key); pg.evaluate(HOLD)
    cdp = ctx.new_cdp_session(pg) if TOUCH else None
    t = add_model(pg, 'model-fox', FOX, 0.015)
    fox = t['name']

    # 1. the ring and the group
    open_model(pg, cdp, t)
    h = halo(pg)
    check('OS-L4: a model with clips has Animation, after Hide', bool(h) and 'animation' in h['items'] and h['items'].index('animation') == h['items'].index('hide') + 1, h)
    check('the ring is on the view, its items apart', (lambda g: g['onScreen'] and g['minGap'] >= g['w'] - 1)(ring_geom(pg)), ring_geom(pg))
    check('its icon is a drawing', bool(pg.evaluate(DRAWN, '#ohalo-ring [data-id="animation"]')))
    shot(pg, 'anim-ring')
    open_anim(pg)
    check('four items, always', ids(pg) == ALL, pg.evaluate(SUBS))
    check('stopped: Play, Loop, Choose clip', usable(pg) == ['play', 'loop', 'choose-clip'], pg.evaluate(SUBS))
    check('its items are on the view', inside_view(pg.evaluate(SUB)), pg.evaluate(SUB))
    check('all its icons are drawings', all(pg.evaluate(DRAWN, f'.ohalo-sub [data-id="{i}"]') for i in ids(pg)))
    check('no label is cut short', not any(s['cut'] for s in pg.evaluate(SUBS)), pg.evaluate(SUBS))
    check('Loop is off', sub_of(pg, 'loop')['pressed'] == 'false')
    shot(pg, 'anim-open')

    # 2. Loop, then a clip, both while stopped: nothing is sent, the group stays
    press_item(sub_item(pg, 'loop')); time.sleep(0.3)
    check('Loop: on, the group still open, nothing sent', sub_of(pg, 'loop')['pressed'] == 'true' and pg.evaluate(VALUE, fox) is None, pg.evaluate(SUBS))
    check('and it is lit at once, before anything else is tapped', pg.evaluate(BG, LOOP) == LIT_BG, pg.evaluate(BG, LOOP))
    press_item(sub_item(pg, 'loop')); time.sleep(0.3)
    off = pg.evaluate(BG, LOOP)
    check('Loop: off again, and not lit, nor the page\'s grey', sub_of(pg, 'loop')['pressed'] == 'false' and off not in (LIT_BG, GREY), off)
    press_item(sub_item(pg, 'loop')); time.sleep(0.3)
    press_item(sub_item(pg, 'choose-clip')); time.sleep(0.4)
    l = pg.evaluate(LIST)
    clips = pg.evaluate(STATE, fox)['clips']
    check('Choose clip: the model\'s clips, the first marked', bool(l) and l['labels'] == clips and len(clips) == 3 and l['now'] == clips[:1], l)
    check('the list is on the view', bool(l) and l['x'] >= 0 and l['y'] >= 0 and l['r'] <= VIEW['viewport']['width'] and l['b'] <= VIEW['viewport']['height'], l)
    if not TOUCH: pg.mouse.move(*[l[k] + d for k, d in (('x', 60), ('y', 60))]); time.sleep(0.2)
    check('the current clip is lit, the mouse on it or not', pg.evaluate(BG, '.ohalo-choice[aria-current]') == LIT_BG, pg.evaluate(BG, '.ohalo-choice[aria-current]'))
    shot(pg, 'clips')
    press_item(pg.locator('.ohalo-choice', has_text=clips[1]).first); time.sleep(0.4)
    check('a choice goes back to Animation, with nothing sent', usable(pg) == ['play', 'loop', 'choose-clip'] and pg.evaluate(VALUE, fox) is None, pg.evaluate(SUBS))
    check('Play says which clip', sub_of(pg, 'play')['title'] == f'Play {clips[1]}', sub_of(pg, 'play'))

    # 3. Play: what was chosen, over and over; Play becomes Stop in place
    press_item(sub_item(pg, 'play'))
    wait_ids(pg, ['stop', 'loop', 'choose-clip'], 'Play: it becomes Stop, the group still open')
    v = pg.evaluate(VALUE, fox)
    check('it plays the chosen clip, looping', bool(v) and v['clip'] == clips[1] and v['loop'] is True and v['playing'] is True, v)
    check('the panel says the same', pg.evaluate(ROW) == {'clip': clips[1], 'loop': True, 'play': False, 'stop': True}, pg.evaluate(ROW))
    a0 = pg.evaluate("(n) => __anim().modelAnimations.actionFor(n).time", fox); time.sleep(0.4)
    check('and it moves', pg.evaluate("(n) => __anim().modelAnimations.actionFor(n).time", fox) != a0)
    c0 = pg.evaluate(SUB); time.sleep(0.8); c1 = pg.evaluate(SUB)
    check('its items stand still while it plays', all(abs(a['x'] - b['x']) < 2 and abs(a['y'] - b['y']) < 2 for a, b in zip(c0, c1)), (c0, c1))
    shot(pg, 'playing')

    # 4. another clip while playing: at once
    press_item(sub_item(pg, 'choose-clip')); time.sleep(0.3)
    check('the list marks the clip that plays', pg.evaluate(LIST)['now'] == [clips[1]], pg.evaluate(LIST))
    started = v['startedAt']
    press_item(pg.locator('.ohalo-choice', has_text=clips[1]).first); time.sleep(0.5)
    check('the clip it already plays: not started over', pg.evaluate(VALUE, fox)['startedAt'] == started)
    press_item(sub_item(pg, 'choose-clip')); time.sleep(0.3)
    press_item(pg.locator('.ohalo-choice', has_text=clips[2]).first)
    pg.wait_for_function("([n, c]) => atriumClient.som.getNodeByName(n).extras.atrium.animation?.clip === c", arg=[fox, clips[2]], timeout=6000)
    wait_ids(pg, ['stop', 'loop', 'choose-clip'], 'another one plays at once')

    # 5. Loop off while playing: it plays once more and ends; then both are there,
    # and nothing moved (Duet's S-1)
    was_at = pg.evaluate(SUB)
    press_item(sub_item(pg, 'loop'))
    wait_ids(pg, ['play', 'stop', 'loop', 'choose-clip'], 'a clip that has ended: Play and Stop, without closing the group', 15000)
    now_at = pg.evaluate(SUB)
    check('no item moved when the clip ended', len(was_at) == len(now_at) == 4 and all(abs(a['x'] - b['x']) < 1 and abs(a['y'] - b['y']) < 1 for a, b in zip(was_at, now_at)), (was_at, now_at))
    check('Loop is off', sub_of(pg, 'loop')['pressed'] == 'false')
    check('Play again says so', sub_of(pg, 'play')['title'].endswith('again'), sub_of(pg, 'play'))
    check('four items, on the view and apart', inside_view(pg.evaluate(SUB)) and min(((a['x'] - b['x']) ** 2 + (a['y'] - b['y']) ** 2) ** .5 for i, a in enumerate(pg.evaluate(SUB)) for b in pg.evaluate(SUB)[i + 1:]) >= 53, pg.evaluate(SUB))
    shot(pg, 'ended')
    press_item(sub_item(pg, 'stop'))
    wait_ids(pg, ['play', 'loop', 'choose-clip'], 'Stop: back to Play')
    check('the value is gone', pg.evaluate(VALUE, fox) is None)
    # the operator on DEV, 2026-12-15: Play after a Stop played another clip
    def play_is(clip, label):
        check(f'{label}: Play says the same clip', sub_of(pg, 'play')['title'] == f'Play {clip}', sub_of(pg, 'play'))
        press_item(sub_item(pg, 'play')); wait_ids(pg, ['stop', 'loop', 'choose-clip'], f'{label}: it plays')
        check(f'{label}: the same clip', (pg.evaluate(VALUE, fox) or {}).get('clip') == clip and pg.evaluate(ROW)['clip'] == clip, pg.evaluate(VALUE, fox))
        press_item(sub_item(pg, 'stop')); wait_ids(pg, ['play', 'loop', 'choose-clip'], f'{label}: stopped')
    press_item(sub_item(pg, 'loop')); time.sleep(0.3)
    play_is(clips[2], 'Stop, then Play')
    play_is(clips[2], 'and again')
    press_item(sub_item(pg, 'choose-clip')); time.sleep(0.3)
    press_item(pg.locator('.ohalo-choice', has_text=clips[1]).first); time.sleep(0.4)
    play_is(clips[1], 'another choice')
    open_model(pg, cdp, t); open_anim(pg)
    play_is(clips[1], 'the ring closed and opened')
    pg.evaluate("document.getElementById('ep-anim-play').click()"); time.sleep(0.6)
    check('the panel\'s own Play too', (pg.evaluate(VALUE, fox) or {}).get('clip') == clips[1], pg.evaluate(VALUE, fox))
    pg.evaluate("document.getElementById('ep-anim-stop').click()"); wait_ids(pg, ['play', 'loop', 'choose-clip'], 'and its Stop')

    # 6. a slow answer: dimmed, and a second tap sends nothing
    pg.evaluate("window.__hold = { mode: 'delay', ms: 1200 }; window.__held = 0")
    press_item(sub_item(pg, 'play')); time.sleep(0.25)
    check('while the answer is out, every item is dimmed and none is gone', [s['off'] for s in pg.evaluate(SUBS)] == ['true'] * 4, pg.evaluate(SUBS))
    shot(pg, 'waiting')
    sub_item(pg, 'play').dispatch_event('click'); time.sleep(0.1)
    check('a second tap sends nothing', pg.evaluate('window.__held') == 1)
    wait_ids(pg, ['stop', 'loop', 'choose-clip'], 'then Stop')
    # 7. a refusal: said over the view, and the items come back
    pg.evaluate("window.__hold = { mode: 'reject', ms: 150 }")
    press_item(sub_item(pg, 'stop')); time.sleep(0.8)
    m = pg.evaluate("(() => { const e = document.getElementById('halo-message'), r = e.getBoundingClientRect(); return { text: e.textContent, x: r.left, r: r.right, y: r.top } })()")
    check('a refusal says why, on the view', 'refused' in m['text'] and m['x'] >= 0 and m['r'] <= VIEW['viewport']['width'] and m['y'] >= 0, m)
    shot(pg, 'refused-anim')
    wait_ids(pg, ['stop', 'loop', 'choose-clip'], 'and Stop is there to try again')
    pg.evaluate("window.__hold = null")

    # 8. someone else stops it while the group is open, and while only the ring is
    br2, ctx2, pg2, errors2 = boot(p); connect(pg2, key)
    pg2.evaluate("(n) => atriumClient.setModelAnimation(n, null)", fox)
    wait_ids(pg, ['play', 'loop', 'choose-clip'], 'stopped by another owner: the open group follows')
    # Duet's S-2: a clip picked here, not sent, gives way to the one they play
    press_item(sub_item(pg, 'choose-clip')); time.sleep(0.3)
    press_item(pg.locator('.ohalo-choice', has_text=clips[2]).first); time.sleep(0.3)
    pg2.evaluate("([n, c]) => atriumClient.setModelAnimation(n, { clip: c, playing: true, loop: false, speed: 1, startedAt: 0 })", [fox, clips[0]])
    wait_ids(pg, ['stop', 'loop', 'choose-clip'], 'another owner plays another clip')
    check('the ring says theirs', sub_of(pg, 'choose-clip')['title'].endswith(f'Now: {clips[0]}'), sub_of(pg, 'choose-clip'))
    press_item(sub_item(pg, 'loop')); time.sleep(0.6)
    v = pg.evaluate(VALUE, fox)
    check('and Loop keeps their clip', bool(v) and v['clip'] == clips[0] and v['loop'] is True, v)
    pg2.evaluate("(n) => atriumClient.setModelAnimation(n, null)", fox)
    wait_ids(pg, ['play', 'loop', 'choose-clip'], 'and stop it again')
    tap_outside(pg, cdp)
    check('a tap outside steps back to the ring', pg.evaluate(ITEMH) is None and bool(halo(pg)) and halo(pg)['node'] == fox, halo(pg))
    pg2.evaluate("([n, c]) => atriumClient.setModelAnimation(n, { clip: c, playing: true, loop: true, speed: 1, startedAt: 0 })", [fox, clips[0]]); time.sleep(1.2)
    open_anim(pg)
    check('started by another owner with the group closed: it opens with Stop', usable(pg) == ['stop', 'loop', 'choose-clip'] and sub_of(pg, 'loop')['pressed'] == 'true', pg.evaluate(SUBS))
    pg.keyboard.press('Escape'); time.sleep(0.2); pg.keyboard.press('Escape'); time.sleep(0.2)
    check('Escape twice closes it all', halo(pg) is None)
    check('no page errors (the other owner)', not errors2, errors2)
    br2.close()

    # 9. the keyboard: the focus stays where it was when an item can't be used
    if not TOUCH:
        open_model(pg, cdp, t); open_anim(pg)
        pg.evaluate("document.querySelector('.ohalo-sub [data-id=\"stop\"]').focus()"); pg.keyboard.press('Enter')
        wait_ids(pg, ['play', 'loop', 'choose-clip'], 'Enter stops it')
        check('the focus is still on Stop', pg.evaluate("document.activeElement?.dataset.id") == 'stop', pg.evaluate("document.activeElement?.outerHTML.slice(0, 80)"))

    # 9b. Edit turned off with the group open: all of it goes (Duet's N-1)
    open_model(pg, cdp, t); open_anim(pg)
    check('Animation is open', ids(pg) == ALL, pg.evaluate(SUBS))
    pg.evaluate("document.getElementById('edit-toggle-btn').click()"); time.sleep(0.6)
    check('Edit off: the whole halo closes', halo(pg) is None and ids(pg) == [], halo(pg))
    pg.evaluate("document.getElementById('edit-toggle-btn').click()"); time.sleep(0.4)

    # 10. one clip: no list; the model goes while the group is open
    t = add_model(pg, 'model-man', CESIUM, 1)
    open_model(pg, cdp, t); open_anim(pg)
    check('one clip: Play and Loop only', usable(pg) == ['play', 'loop'], pg.evaluate(SUBS))
    shot(pg, 'one-clip')
    pg.evaluate("atriumClient.removeNode('model-man')"); time.sleep(0.6)
    check('the model is deleted meanwhile: the halo closes', halo(pg) is None and pg.evaluate(SUBS) == [], halo(pg))
    check('no page errors', not errors, errors)

    # 11. a model whose parts move (no skin): its box moves, the open group doesn't
    t = add_model(pg, 'model-box', BOX, 0.5)
    open_model(pg, cdp, t); open_anim(pg)
    press_item(sub_item(pg, 'loop')); time.sleep(0.2); press_item(sub_item(pg, 'play'))
    wait_ids(pg, ['stop', 'loop'], 'a model with moving parts plays')
    at, box = [], []
    for _ in range(30):
        at.append(pg.evaluate(SUB)[0]); time.sleep(0.1)
        box.append(pg.evaluate("(n) => { const b = new __THREE_Box3().setFromObject(stage.scene.getObjectByName(n)); return b.max.y - b.min.y }", 'model-box'))
    check('its box changes size', max(box) - min(box) > 0.05, (min(box), max(box)))
    check('and Animation\'s items stay put', max(abs(s[k] - at[0][k]) for s in at for k in 'xy') < 1, (at[0], at[-1]))

    # 12. a visitor
    t = add_model(pg, 'model-fox-2', FOX, 0.015)
    br3, ctx3, pg3, errors3 = boot(p); connect(pg3, key + '?visitor')
    pg3.wait_for_function("(n) => __mb.status(n)?.status === 'loaded'", arg='model-fox-2', timeout=60000)
    pg3.evaluate("(n) => window.__objectHalo_.openOn(atriumClient.som.getNodeByName(n))", 'model-fox-2'); time.sleep(0.5)
    h = halo(pg3)
    check('a visitor has no Animation', bool(h) and h['mode'] == 'inspect' and not {'animation', 'play', 'stop'} & set(h['items']), h)
    check('no page errors (visitor)', not errors3, errors3)
    br3.close(); br.close()

print('ALL PASS' if not fails else f'{len(fails)} FAIL: {fails}')
sys.exit(1 if fails else 0)
