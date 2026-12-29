# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
#
# pictures-notes, part 2: notes (PREBRIEF-pictures-notes.md §6), on the REAL server, as pn1.py:
#   HARNESS_ROOT=/tmp/ah python3 devtasks/harness/checks/pictures-notes/nt1.py [phone|landscape|desktop]
# Typed, added, read large, the ways out; words kept after a stray close; more words on a bigger card; Edit note and
# Undo; Opens large; a text file; HTML as typed; a graphics restart; Duplicate; Copy to another world; a reload; a guest.
import os
_pn1 = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pn1.py')
exec(compile(open(_pn1).read().split('\nwith sync_playwright() as p:')[0].replace('os.path.abspath(__file__)', '_pn1'), _pn1, 'exec'))   # its helpers
SHOTS = f'{ROOT}/shots/notes'; os.makedirs(SHOTS, exist_ok=True)

NOTES = "atriumClient.som.nodes.filter(n => n.extras?.atrium?.note).map(n => ({ name: n.name, ...n.extras.atrium.note, at: [...n.translation] }))"
NCARD = """(() => { const c = document.getElementById('note-card'); if (c.hidden) return null
  const r = c.getBoundingClientRect(), t = (id) => document.getElementById(id), b = [...c.querySelectorAll('.dc-buttons button')]
  return { inView: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, wide: [...c.querySelectorAll('*')].filter(e => e.offsetWidth && e.getBoundingClientRect().right > r.right + 1).length, all: c.scrollHeight <= c.clientHeight + 1,
    title: t('nc-title').textContent, text: t('nc-text').value, room: t('nc-room').textContent, says: c.querySelector('.dc-now').textContent, error: c.querySelector('.dc-error').textContent, save: !b[0].disabled, saveSays: b[0].textContent, focus: document.activeElement?.id, on: c.querySelector('[aria-pressed="true"]').textContent } })()"""
READ = """(() => { const r = document.getElementById('large-view'); if (r.hidden) return null
  const w = document.getElementById('large-view-text'), b = w.getBoundingClientRect(), x = document.getElementById('large-view-close').getBoundingClientRect()
  return { shown: !w.hidden && b.width > 0, text: w.textContent, tags: w.children.length, scrolls: w.scrollHeight > w.clientHeight + 1, top: w.scrollTop, inView: b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight, over: !(x.left >= b.right || x.bottom <= b.top), size: parseFloat(getComputedStyle(w).fontSize), name: document.getElementById('large-view-name').textContent, lock: !!document.pointerLockElement } })()"""
# the sheet with the words: how much ink is in it, in lines of its own points
SHEET = """(n) => { const o = __ep().findNodeObject(n), s = o?.children.find(c => c.userData.noteWords); if (!s || !s.visible) return null
  const { data, width, height } = s.material.map.image; let ink = 0, rows = 0, was = false
  for (let y = height - 1; y >= 0; y--) { let any = false; for (let x = 0; x < width; x++) if (data[(y * width + x) * 4] < 128) { ink++; any = true } if (any && !was) rows++; was = any }
  return { width, height, ink, rows, right: (() => { let m = 0; for (let y = 0; y < height; y++) for (let x = width >> 1; x < width; x++) if (data[(y * width + x) * 4] < 128 && x > m) m = x; return m / width })() } }"""
def notes(pg, name=None): r = pg.evaluate(NOTES); return next((n for n in r if n['name'] == name), None) if name else r
def open_note(pg): pg.evaluate('window.__objectHalo_.close()'); press(pg, '#halo-planet'); press(pg, '#halo-arc .halo-item[data-id="add-group"]'); press(pg, '.ohalo-sub .ohalo-sub-item[data-id="add-note"]')
def write(pg, text): pg.fill('#nc-text', text); time.sleep(0.2)
def letters(pg, word): press(pg, f'.nc-letters button:text-is("{word}")'); press(pg, '#note-card .primary'); time.sleep(1.6)
def add_note(pg): n0 = len(notes(pg)); press(pg, '#note-card .primary'); pg.wait_for_function(f'({NOTES}).length === {n0 + 1}', timeout=8000); time.sleep(1.3); return notes(pg)[-1]
def put(pg, name, x, z=-8): pg.evaluate("([n, at]) => atriumClient.sendField(n, 'translation', at)", [name, [x, notes(pg, name)['at'][1], z]]); time.sleep(0.5)
def ink(pg, name):
    """What is on the screen where the card is: the share of dark points in its middle. 0: a bare card."""
    b = pg.evaluate("""(n) => { const o = __ep().findNodeObject(n), s = __ep().stage, c = document.querySelector('#viewport canvas').getBoundingClientRect()
      return [[-0.66, 0.42], [0.3, 0.05]].map(([x, y]) => { const p = o.localToWorld(o.position.clone().set(x, y, 0.01)).project(s.camera); return [c.left + (p.x + 1) / 2 * c.width, c.top + (1 - p.y) / 2 * c.height] }) }""", name)
    im = Image.open(io.BytesIO(pg.screenshot())).convert('L'); k = im.width / VIEW['viewport']['width']
    c = im.crop([int(v * k) for v in (min(b[0][0], b[1][0]), min(b[0][1], b[1][1]), max(b[0][0], b[1][0]), max(b[0][1], b[1][1]))]); px = list(c.tobytes())
    return round(sum(v < 175 for v in px) / max(1, len(px)), 3)
TEXT = 'Shopping for Saturday\n\nMilk, eggs, bread\n<b>not bold</b> & "quotes"\nÇa va? שלום 你好'
LONG = '\n\n'.join(f'{i}. The quick brown fox jumps over the lazy dog, and then sits down to think about what it has done.' for i in range(1, 60))
FILES = f'{ROOT}/texts'; os.makedirs(FILES, exist_ok=True)
F = {k: f'{FILES}/{k}' for k in ['Reading list.md', 'too-long.txt', 'empty.txt', 'zip.txt']}
open(F['Reading list.md'], 'wb').write('# Reading list\r\n\r\n- *Neuromancer*\r\n- Snow Crash — again\r\n'.encode()); open(F['too-long.txt'], 'w').write('a' * 12345); open(F['empty.txt'], 'w').close(); open(F['zip.txt'], 'wb').write(b'PK\x03\x04\0\0\0\0')

with sync_playwright() as p:
    br = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--enable-accelerated-2d-canvas'])
    ctx = br.new_context(ignore_https_errors=True, **VIEW)
    sp = ctx.new_page(); sp.goto(A + '/apps/client/local.html?connect=manual')
    sp.evaluate("""async ([u, pw]) => { const j = { method: 'POST', headers: { 'content-type': 'application/json' } }
      await fetch('/api/auth/register', { ...j, body: JSON.stringify({ username: u, password: pw }) })
      for (const slug of ['shed', 'barn']) { const w = await (await fetch('/api/worlds', { ...j, body: JSON.stringify({ slug, name: slug }) })).json()
        await fetch('/api/worlds/' + w.id, { ...j, method: 'PUT', body: JSON.stringify({ visibility: 'public' }) }) } }""", [USER, PW]); sp.close()
    pg = tab(ctx); enter(pg)

    # 1. the card
    press(pg, '#halo-planet'); press(pg, '#halo-arc .halo-item[data-id="add-group"]'); shot(pg, 'add'); pg.evaluate('window.__halos.close()')
    open_note(pg); c = pg.evaluate(NCARD); shot(pg, 'card')
    check('Note opens a card to type in, all in sight', c and c['title'] == 'New note' and c['focus'] == 'nc-text' and c['inView'] and not c['wide'] and not c['save'] and '10,000' in c['room'], c)
    if SIZE != 'landscape': check('with nothing to scroll for', c['all'], c)
    write(pg, 'a' * 10003); c = pg.evaluate(NCARD); check('too long: by how much, and Add waits', c['room'] == '3 characters too many' and not c['save'], c['room'])
    write(pg, TEXT); shot(pg, 'typed'); (pg.touchscreen.tap if TOUCH else pg.mouse.click)(*((20, VIEW['viewport']['height'] - 150) if SIZE == 'phone' else (420, 300) if TOUCH else (900, 650))); time.sleep(0.6)
    c = pg.evaluate(NCARD); check('a stray tap on the world doesn’t lose the words', c and c['text'] == TEXT, c)
    press(pg, '#note-card .dc-close'); check('✕ closes it', pg.evaluate(NCARD) is None); open_note(pg); c = pg.evaluate(NCARD)
    check('and they are there when it opens again', c['text'] == TEXT and 'hadn’t finished' in c['says'], c)
    new = add_note(pg); shot(pg, 'added')
    check('added: the words as typed, opens large, above the floor', new['text'] == TEXT and new['opens'] and new['letters'] == 'normal' and abs(new['at'][1] - 1.2) < 0.01 and new['name'] == 'Note', new)
    check('its ring opens on it', 'note' in pg.evaluate(ITEMS), pg.evaluate(ITEMS)); put(pg, 'Note', 0)
    b0 = pg.evaluate('window.__mb.textureBudget.taken'); check('its memory is counted', b0 == -(-720 * 480 * 16 // 3), b0)

    # 2. on its card, and large
    done_editing(pg); face(pg, 'Note'); time.sleep(0.4); shot(pg, 'facing'); s = pg.evaluate(SHEET, 'Note')
    check('the words are on it, five lines of them', s and s['ink'] > 2000 and 4 <= s['rows'] <= 8, s); check('and really drawn', ink(pg, 'Note') > 0.02, ink(pg, 'Note'))
    m = pg.evaluate(MARK, 'Note'); check('with an icon', len(m) == 1 and 12 <= m[0]['px'] <= 24, m)
    if not TOUCH:
        pg.mouse.move(m[0]['x'] + 3, m[0]['y'] + 2); time.sleep(0.3); t = pg.evaluate("document.getElementById('open-mark-tip').textContent"); check('that says what it is', 'click to read' in t, t); pg.mouse.move(200, 500)
    tap(pg, 'Note'); v = pg.evaluate(READ); shot(pg, 'large')
    check('it says whose it is', v and v['name'] == f'A note from {USER}', v and v['name'])
    check('a tap opens it: all of it, as typed, no HTML', v and v['shown'] and v['text'] == TEXT and v['tags'] == 0 and v['inView'] and v['size'] >= 16 and not v['lock'], v)
    pg.keyboard.press('Escape'); time.sleep(0.3); check('Escape closes it', pg.evaluate(READ) is None)
    tap(pg, 'Note'); url = pg.url; pg.go_back(); time.sleep(0.4); check('so does Back, staying in Atrium', pg.evaluate(READ) is None and pg.url == url and pg.evaluate('atriumClient.connected'))
    if not TOUCH:
        tap(pg, 'Note'); at = pg.evaluate("(() => { const r = document.createRange(), t = document.getElementById('large-view-text').firstChild; r.setStart(t, 0); r.setEnd(t, 8); const b = r.getBoundingClientRect(); return [b.left + 1, b.top + b.height / 2, b.right] })()")
        pg.mouse.move(at[0], at[1]); pg.mouse.down(); pg.mouse.move(at[2], at[1], steps=4); pg.mouse.up(); time.sleep(0.2); check('words can be selected with the mouse', pg.evaluate('getSelection().toString()') == 'Shopping', pg.evaluate('getSelection().toString()')); 
        pg.mouse.move(at[0], at[1]); pg.mouse.down(); pg.mouse.move(8, at[1], steps=4); pg.mouse.up(); time.sleep(0.2); check('and a selection that ends beside them doesn’t close it', bool(pg.evaluate(READ)))
        pg.mouse.click(8, 300); time.sleep(0.4); check('a click beside it does', pg.evaluate(READ) is None)

    # 3. bigger: more words. Letters: Large. Edit note, Undo
    ring(pg, 'Note'); item(pg, 'note'); shot(pg, 'ring'); item(pg, 'edit-note'); c = pg.evaluate(NCARD); shot(pg, 'edit')
    check('Edit note has its words', c and c['title'] == 'Edit note' and c['text'] == TEXT and not c['save'] and c['inView'], c)
    write(pg, LONG); press(pg, '#note-card .primary'); time.sleep(1); check('saved', notes(pg, 'Note')['text'] == LONG and pg.evaluate(NCARD) is None); time.sleep(0.8)
    s1 = pg.evaluate(SHEET, 'Note'); pg.evaluate("atriumClient.sendField('Note', 'scale', [1.6, 1.6, 1])"); time.sleep(1.8); s2 = pg.evaluate(SHEET, 'Note'); done_editing(pg); face(pg, 'Note'); shot(pg, 'bigger')
    check('a bigger card shows more words, not bigger letters', s2['ink'] > s1['ink'] * 1.5 and s2['rows'] > s1['rows'] and abs(s2['width'] / 1.6 - s1['width']) < 3, (s1, s2)); check('and its lines keep inside it', s1['right'] < 0.96 and s2['right'] < 0.97, (s1, s2))
    b1 = pg.evaluate('window.__mb.textureBudget.taken'); check('its old drawing’s memory is given back', b1 == -(-s2['width'] * s2['height'] * 16 // 3), (b1, s2))
    tap(pg, 'Note'); v = pg.evaluate(READ); shot(pg, 'large-long'); check('a long one scrolls, from its beginning, inside the screen, clear of ✕', v['scrolls'] and v['top'] == 0 and v['inView'] and not v['over'] and v['text'] == LONG, {k: v[k] for k in v if k != 'text'})
    pg.keyboard.press('PageDown'); time.sleep(0.5); check('with the keys too', pg.evaluate(READ)['top'] > 50); pg.keyboard.press('Escape'); time.sleep(0.3)
    pg.evaluate("document.getElementById('ep-undo').click()"); time.sleep(0.8); u = notes(pg, 'Note')['text']
    if u != TEXT: pg.evaluate("document.getElementById('ep-undo').click()"); time.sleep(0.8)
    check('Undo brings the words back', notes(pg, 'Note')['text'] == TEXT, notes(pg, 'Note')['text'][:40]); pg.evaluate("document.getElementById('ep-redo').click()"); time.sleep(0.8); check('and Redo', notes(pg, 'Note')['text'] == LONG); pg.evaluate("document.getElementById('ep-undo').click()"); time.sleep(0.8)
    ring(pg, 'Note'); item(pg, 'note'); item(pg, 'edit-note'); letters(pg, 'Large'); s3 = pg.evaluate(SHEET, 'Note'); done_editing(pg); face(pg, 'Note'); shot(pg, 'large-letters')
    check('Large letters', notes(pg, 'Note')['letters'] == 'large' and s3['ink'] > s['ink'] * 1.5, (s, s3))
    # the bigger two; and “…” alone where not even a line fits, until the card is enlarged
    big = {}
    for word in ['Huge', 'Giant']:
        ring(pg, 'Note'); item(pg, 'note'); item(pg, 'edit-note'); letters(pg, word); big[word] = pg.evaluate(SHEET, 'Note'); done_editing(pg); face(pg, 'Note'); shot(pg, word.lower())
        check(f'{word} letters, inside the card', notes(pg, 'Note')['letters'] == word.lower() and big[word]['rows'] >= 1 and big[word]['right'] < 0.97, big[word])
    at = notes(pg, 'Note')['at']; pg.evaluate("(at) => { atriumClient.sendField('Note', 'translation', at); atriumClient.sendField('Note', 'scale', [0.5, 0.5, 1]) }", [at[0], 2.2, at[2]]); time.sleep(1.8); dots = pg.evaluate(SHEET, 'Note'); face(pg, 'Note'); shot(pg, 'dots')
    check('too small for a line: “…” shows there are words', dots['rows'] == 1 and dots['ink'] > 200 and dots['right'] < 0.97 and (SIZE == 'landscape' or len(pg.evaluate(MARK, 'Note')) == 1), dots)   # there it looks too small for its icon
    sp = pg.evaluate(SPOT.replace('p.y += 0.3', 'p.y += 0'), 'Note'); (pg.touchscreen.tap if TOUCH else pg.mouse.click)(sp['x'], sp['y']); time.sleep(0.5); v = pg.evaluate(READ)
    check('and a tap still reads them', v and v['text'] == TEXT, v); pg.keyboard.press('Escape'); time.sleep(0.3)
    pg.evaluate("atriumClient.sendField('Note', 'scale', [4, 4, 1])"); time.sleep(1.8); s4 = pg.evaluate(SHEET, 'Note'); shot(pg, 'enlarged'); check('enlarged, the words come', s4['rows'] >= 3 and s4['ink'] > dots['ink'] * 20, s4)
    pg.evaluate("(at) => { atriumClient.sendField('Note', 'scale', [1.6, 1.6, 1]); atriumClient.sendField('Note', 'translation', at) }", at); time.sleep(1.8); face(pg, 'Note'); ring(pg, 'Note'); item(pg, 'note'); item(pg, 'edit-note'); letters(pg, 'Large'); done_editing(pg)

    # 4. Opens large; View; Edit on: a tap selects; Duplicate
    ring(pg, 'Note'); item(pg, 'note'); item(pg, 'opens-large'); time.sleep(0.4); done_editing(pg); tap(pg, 'Note')
    check('Opens large off: a tap does nothing, no icon, the words stay', pg.evaluate(READ) is None and pg.evaluate(MARK, 'Note') == [] and bool(pg.evaluate(SHEET, 'Note')) and notes(pg, 'Note')['opens'] is False)
    ring(pg, 'Note'); item(pg, 'note'); item(pg, 'view-large'); check('View still opens it, and Edit ends', bool(pg.evaluate(READ)) and not pg.evaluate('__ep().modes.edit')); pg.keyboard.press('Escape'); time.sleep(0.3)
    pg.evaluate("document.getElementById('ep-undo').click()"); time.sleep(0.6); check('Undo turns it on', notes(pg, 'Note')['opens'] is True)
    pg.evaluate("document.getElementById('edit-toggle-btn').click()"); time.sleep(0.4); tap(pg, 'Note'); check('in Edit a tap selects it', pg.evaluate(READ) is None and pg.evaluate('__ep().selected?.name') == 'Note', pg.evaluate('__ep().selected?.name'))
    pg.evaluate("document.getElementById('ep-duplicate').click()"); time.sleep(1.4); check('Duplicate has the words, and they are drawn', notes(pg)[-1]['text'] == TEXT and len(notes(pg)) == 2 and bool(pg.evaluate(SHEET, notes(pg)[-1]['name'])), notes(pg)[-1])
    pg.evaluate("document.getElementById('ep-undo').click()"); time.sleep(1.2); b2 = pg.evaluate('window.__mb.textureBudget.taken'); check('Undo takes it away, and its memory', len(notes(pg)) == 1 and b2 == b1, (b2, b1)); done_editing(pg)

    # 5. a text file
    open_card(pg); shot(pg, 'upload')
    for f, word in [('too-long.txt', '12,345'), ('empty.txt', 'no words'), ('zip.txt', 'plain text')]:
        choose(pg, F[f], word); c = pg.evaluate(CARD); check(f'{f} is refused in words', c and word in (c['error'] or '') and not c['save'] and c['inView'], c)
    pg.reqs.clear()
    with pg.expect_file_chooser() as fc: (pg.tap if TOUCH else pg.click)('#model-file-btn')
    fc.value.set_files(F['Reading list.md']); time.sleep(0.8); c = pg.evaluate(NCARD); shot(pg, 'from-file')
    check('a .md goes to the Note card, as it was typed', c and c['text'] == '# Reading list\n\n- *Neuromancer*\n- Snow Crash — again' and c['save'] and pg.evaluate(CARD) is None, c)
    new = add_note(pg); check('added, named after the file, and nothing went to the file store', new['name'] == 'Reading list' and not [r for r in pg.reqs if r[0] == 'POST'], (new, pg.reqs)); put(pg, 'Reading list', 6)

    # 6. a phone takes its graphics memory back
    done_editing(pg); face(pg, 'Reading list'); time.sleep(0.5); i0 = ink(pg, 'Reading list')
    try: br.new_browser_cdp_session().send('Browser.crashGpuProcess')
    except Exception: pass
    time.sleep(5); i1 = ink(pg, 'Reading list'); shot(pg, 'after-restart'); check('after the graphics process restarts the words are still there', i0 > 0.02 and i1 > 0.02, (i0, i1))

    # 7. to another world: Copy, then Paste there
    ring(pg, 'Reading list'); item(pg, 'copy') if 'copy' in pg.evaluate(ITEMS) else pg.evaluate("document.getElementById('ep-copy').click()"); time.sleep(0.4)
    first = WORLD; WORLD = first.replace('/shed', '/barn'); done_editing(pg); enter(pg)
    pg.evaluate("document.getElementById('edit-toggle-btn').click()"); time.sleep(0.5); pg.evaluate("document.getElementById('ep-paste').click()"); time.sleep(1.8)
    q = notes(pg); check('Copy to another world brings the note, its words drawn', len(q) == 1 and '# Reading list' in q[0]['text'] and bool(pg.evaluate(SHEET, q[0]['name'])), q); done_editing(pg); WORLD = first; enter(pg)

    # 8. a reload; two of the owner's tabs; a guest with the owner gone
    pg.reload(); pg.wait_for_function('window.atriumClient && window.__mb', timeout=30000); time.sleep(1.5)
    if pg.evaluate('atriumClient.wsUrl') != WORLD or not pg.evaluate('atriumClient.connected'): enter(pg)
    time.sleep(1.5); check('after a reload both are there, drawn', len(notes(pg)) == 2 and all(pg.evaluate(SHEET, n['name']) for n in notes(pg)), notes(pg))
    two = tab(ctx); enter(two); pg.evaluate("atriumClient.sendField('Note', 'extras.atrium.note', { text: 'From the other tab', letters: 'large', opens: true })"); time.sleep(1.5)
    check('a change shows in another tab', notes(two, 'Note')['text'] == 'From the other tab' and bool(two.evaluate(SHEET, 'Note'))); errs = pg.errs + two.errs; time.sleep(5); two.close(); pg.close()
    gc = br.new_context(ignore_https_errors=True, **VIEW); g = tab(gc); enter(g); time.sleep(1.5); g.evaluate("(() => { const a = __ep().avatar.localNode; a.translation = [30, a.translation[1], 30] })()"); face(g, 'Note'); tap(g, 'Note'); v = g.evaluate(READ); shot(g, 'guest')
    check('a guest, with the owner away, reads it, and whose it is', v and v['text'] == 'From the other tab' and v['name'] == f'A note from {USER}', v); g.keyboard.press('Escape'); time.sleep(0.4)
    ring(g, 'Note'); it = g.evaluate(ITEMS); check('and has View in its halo, not Edit note', 'view-large' in it and 'edit-note' not in it and 'note' not in it, it); g.evaluate('window.__objectHalo_.close()')
    r = g.evaluate("""() => new Promise((res) => { atriumClient.on('edit:rejected', (e) => res(e.code)); setTimeout(() => res('no answer'), 3000); try { atriumClient.sendField('Note', 'extras.atrium.note', { text: 'x', letters: 'normal', opens: true }) } catch (e) { res(e.message) } })""")
    check('a guest can’t change it', r == 'PERMISSION_DENIED', r)
    check('no page errors', not errs and not g.errs, (errs, g.errs)); br.close()
print(f"{SIZE}: {'ALL PASS' if not fails else 'FAILED: ' + '; '.join(fails)}")
