# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
#
# pictures-notes: Claude Duet's findings (REVIEW-pictures-notes-duet.md), in a browser. As nt1.py, whose helpers it uses:
#   HARNESS_ROOT=/tmp/ah python3 devtasks/harness/checks/pictures-notes/nt2.py [phone|desktop]
# M-2: 3,000 notes, against 3,000 bare cards. S-2: the connection goes with Add on its way. S-4: W held, in the classic page.
# S-6: no icon for a picture that isn't there. N-3, N-6, N-9.
import os
_nt1 = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'nt1.py')
exec(compile(open(_nt1).read().split('\nwith sync_playwright() as p:')[0].replace('os.path.abspath(__file__)', '_nt1'), _nt1, 'exec'))
SHOTS = f'{ROOT}/shots/notes2'; os.makedirs(SHOTS, exist_ok=True)
CARDS = """async ([n, notes]) => { const m = await import('/apps/client/src/note.js'), som = atriumClient.som
  for (let i = 0; i < n; i++) { const d = m.buildNoteDescriptor({ name: (notes ? 'Many ' : 'Bare ') + i, position: [(i % 60) * 2 - 60, 0, 40 + Math.floor(i / 60) * 2], rotation: [0, 0, 0, 1], text: 'Note ' + i, letters: 'normal' }); if (!notes) delete d.extras; som.ingestNode(d) } }"""
BUSY = """async () => { const t = []; let was = performance.now(); for (let i = 0; i < 90; i++) { await new Promise(requestAnimationFrame); const now = performance.now(); t.push(now - was); was = now }
  t.shift(); t.sort((a, b) => a - b); return { middle: Math.round(t[45]), slowest6: Math.round(t[83]), all: Math.round(t.reduce((a, b) => a + b, 0)) } }"""
away = lambda pg: pg.evaluate("(() => { const a = __ep().avatar.localNode; a.translation = [0, a.translation[1], 0]; __ep().nav.yaw = 0; __ep().nav.pitch = 0 })()")   # the cards are behind you: what is measured isn't the drawing of them

with sync_playwright() as p:
    br = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    ctx = br.new_context(ignore_https_errors=True, **VIEW); sp = ctx.new_page(); sp.goto(A + '/apps/client/local.html?connect=manual')
    sp.evaluate("""async ([u, pw]) => { const j = { method: 'POST', headers: { 'content-type': 'application/json' } }
      await fetch('/api/auth/register', { ...j, body: JSON.stringify({ username: u, password: pw }) }); await fetch('/api/worlds', { ...j, body: JSON.stringify({ slug: 'shed', name: 'shed' }) }) }""", [USER, PW]); sp.close()
    pg = tab(ctx); enter(pg); away(pg); time.sleep(1); empty = pg.evaluate(BUSY)
    if 'fast' not in sys.argv:
        pg.evaluate(CARDS, [3000, False]); time.sleep(6); bare = pg.evaluate(BUSY); enter(pg); away(pg); pg.evaluate(CARDS, [3000, True]); time.sleep(6); many = pg.evaluate(BUSY)
        print('     empty', empty, '| 3,000 bare cards', bare, '| 3,000 notes', many)
        check('M-2: 3,000 notes cost little more than 3,000 bare cards', many['all'] < bare['all'] * 1.6 + 400, (bare, many))
        pg.close(); pg = tab(ctx); enter(pg)
    if 'only' in sys.argv: br.close(); sys.exit()

    # S-2: Add goes out and the connection goes at once, so no answer is heard; then it goes before Add gets out at all
    def lost(pg, sent):
        n = pg.evaluate("""(sent) => { const ws = atriumClient._ws; let gone = 0; atriumClient.on('disconnected', () => { window.__gone = true }); window.__gone = false
          if (!sent) ws.send = () => {}; document.querySelector('#note-card .primary').click(); const says = document.querySelector('#note-card .primary').textContent; ws.close(); return says }""", sent)
        pg.wait_for_function('window.__gone', timeout=15000); time.sleep(1); pg.evaluate('window.__objectHalo_.close()')
        if not pg.evaluate('atriumClient.connected'):
            try: pg.wait_for_function('atriumClient.connected && atriumClient.som', timeout=8000)
            except Exception: enter(pg)
        time.sleep(1.5); return n
    open_note(pg); write(pg, 'Did this arrive?'); w = lost(pg, True); there = [n['text'] for n in notes(pg)]; edit = pg.evaluate('__ep().modes.edit')
    open_note(pg); c = pg.evaluate(NCARD); check('S-2: it had arrived: not offered again', w == 'Adding…' and not edit and there == ['Did this arrive?'] and c['text'] == '' and c['says'] == '', (w, edit, there, c)); press(pg, '#note-card .dc-close')
    open_note(pg); write(pg, 'This one won’t'); lost(pg, False); open_note(pg); c = pg.evaluate(NCARD)
    check('and what never left is there to add', c['text'] == 'This one won’t' and c['says'] != '' and len(notes(pg)) == 1, c); add_note(pg); check('once', len(notes(pg)) == 2, notes(pg))

    # N-3: deleted in another tab while its words are being changed
    name = notes(pg)[0]['name']; ring(pg, name); item(pg, 'note'); item(pg, 'edit-note'); write(pg, 'Changed, not saved'); two = tab(ctx); enter(two); two.evaluate("(n) => atriumClient.removeNode(n)", name); time.sleep(1.2); two.close()
    said = pg.evaluate("document.body.innerText"); check('N-3: the note is gone, and it says so', pg.evaluate(NCARD) is None and 'gone from the world' in said, name); shot(pg, 'gone')
    done_editing(pg); open_note(pg); c = pg.evaluate(NCARD); check('its words are there for a new one', c['text'] == 'Changed, not saved', c); press(pg, '#note-card .dc-buttons button:last-child'); done_editing(pg)

    # N-6, N-9: a reload with a note open; Ctrl+A
    left = notes(pg)[-1]['name']; put(pg, left, 0); done_editing(pg); face(pg, left); tap(pg, left); check('it opens', bool(pg.evaluate(READ))); shot(pg, 'large')
    pg.keyboard.press('Control+a'); check('N-9: Ctrl+A takes the note’s words and no more', pg.evaluate('getSelection().toString()').strip() == 'This one won’t', pg.evaluate('getSelection().toString()'))
    n0 = pg.evaluate('history.length'); pg.reload(); pg.wait_for_function('window.atriumClient && window.__mb', timeout=30000); time.sleep(1.5)
    check('N-6: after a reload the step it left is taken back', not pg.evaluate('history.state?.atriumLargeView') and 'local.html' in pg.url, (n0, pg.evaluate('history.state')))
    enter(pg); face(pg, left); tap(pg, left); u = pg.url; pg.go_back(); time.sleep(0.5); check('and Back closes one opened now', pg.evaluate(READ) is None and pg.url == u and pg.evaluate('atriumClient.connected'))

    # S-6: a picture whose file isn't there
    pg.evaluate("""() => { const h = 'a'.repeat(64); atriumClient.addNode({ name: 'Lost', translation: [6, 1.2, -8], extras: { atrium: { objectId: crypto.randomUUID(), model: { url: '/api/models/' + h + '.glb', sha256: h, bounds: [1.5, 1, 0.1] }, picture: { opens: true } } } }) }"""); time.sleep(3)
    face(pg, 'Lost'); m = pg.evaluate(MARK, 'Lost'); check('S-6: no icon over a picture that isn’t there', m == [] and pg.evaluate("__mb.status('Lost')?.status") == 'failed', (m, pg.evaluate("__mb.status('Lost')"))); errs = list(pg.errs); pg.close()

    # S-4: the classic page, W held as a note opens
    if not TOUCH:
        cl = ctx.new_page(); cl.goto(A + '/apps/client/local.html?bars=classic&connect=manual'); cl.wait_for_function('window.atriumClient && window.__mb', timeout=30000); cl.fill('#wsUrl', WORLD); cl.click('#connectBtn'); cl.wait_for_function('atriumClient.connected && atriumClient.som && __ep().avatar.localNode', timeout=15000); time.sleep(1.5)
        big = "[...document.querySelectorAll('#viewport canvas')].sort((a, b) => b.clientWidth - a.clientWidth)[0]"   # the first one here isn't the world's
        face(cl, left); s = cl.evaluate(SPOT.replace("document.querySelector('#viewport canvas')", big), left); cl.evaluate(big + '.focus()'); cl.keyboard.down('w'); time.sleep(0.05); cl.mouse.click(s['x'], s['y']); time.sleep(0.5); up = bool(cl.evaluate(READ)); cl.keyboard.up('w'); time.sleep(0.4)
        at = "__ep().avatar.localNode.translation.map(v => Math.round(v * 100) / 100)"; a = cl.evaluate(at); time.sleep(1); b = cl.evaluate(at); check('S-4: the classic page: W let go behind the large view stops you', up and a == b, (up, a, b)); cl.close()
    check('no page errors', not errs, errs); br.close()
print(f"{SIZE}: {'ALL PASS' if not fails else 'FAILED: ' + '; '.join(fails)}")
