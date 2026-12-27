# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
#
# halos-1 browser checks (devtasks/PREBRIEF-halos.md §9), against
# ../signin-sync/authserver.mjs (the REAL server, accounts and worlds):
#   HARNESS_ROOT=/tmp/ah python3 devtasks/harness/checks/halos-1/h1.py [phone|landscape|desktop]
#
# A guest and then alice, in one tab: every §4 control reached from its halo,
# R2's closing tap, R7's left-out items, the chips (R10, R11, Done), Home, the
# Public switch and Delete in the world halo, and the classic layout (R12).
# Then the operator's DEV notes: a guest starts in the commons, Connect works
# while connected, the address in the HUD, Create from a name, and a world's
# Public or Private changed elsewhere showing here.
# Prints PASS/FAIL per check, saves screenshots to $HARNESS_ROOT/shots/halos-1/,
# and exits 1 on any FAIL.
import os, sys, time, json
from playwright.sync_api import sync_playwright

ROOT = os.environ.get('HARNESS_ROOT', '/tmp/atrium-harness')
VISJS = "() => { for (const v of ['hidden', 'visible']) { Object.defineProperty(document, 'visibilityState', { value: v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) } }"
A = 'https://127.0.0.1:8443'
PW = 'correct-horse-battery-9'
SIZE = sys.argv[1] if len(sys.argv) > 1 else 'phone'
SHOTS = f'{ROOT}/shots/halos-1'
os.makedirs(SHOTS, exist_ok=True)
VIEW = {
    'phone': dict(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True),
    'landscape': dict(viewport={'width': 844, 'height': 390}, device_scale_factor=2, is_mobile=True, has_touch=True),
    'desktop': dict(viewport={'width': 1280, 'height': 800}, device_scale_factor=1),
}[SIZE]
TOUCH = SIZE != 'desktop'
fails = []
n = [0]

def check(label, ok, seen=''):
    print(f"  {'PASS' if ok else 'FAIL'}  [{SIZE}] {label}" + ('' if ok else f'   (saw: {seen})'))
    if not ok: fails.append(label)

def shot(pg, name):
    n[0] += 1
    pg.screenshot(path=f'{SHOTS}/{SIZE}-{n[0]:02d}-{name}.png')

def press(pg, sel):
    (pg.tap if TOUCH else pg.click)(sel)

def items(pg):
    return pg.evaluate("[...document.querySelectorAll('#halo-arc .halo-item')].map(b => b.dataset.id + (b.disabled ? '(off)' : ''))")

def shown(pg, sel):
    return pg.evaluate("(s) => { const e = document.querySelector(s); return !!e && !e.hidden && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0 }", sel)

def open_halo(pg, which):
    press(pg, '#halo-gear' if which == 'you' else '#halo-planet'); time.sleep(0.35)

def open_sheet(pg, which, item):
    open_halo(pg, which); press(pg, f'#halo-arc .halo-item[data-id="{item}"]'); time.sleep(0.25)

def wait(pg, js, timeout=12000):
    pg.wait_for_function(js, timeout=timeout)

with sync_playwright() as p:
    br = p.chromium.launch(args=['--ignore-certificate-errors'])

    # ── setup: alice, with a public world "garden" ───────────────────────────
    setup = br.new_context(ignore_https_errors=True)
    sp = setup.new_page(); sp.goto(A + '/apps/client/local.html?bars=classic&connect=manual'); sp.wait_for_function('window.atriumClient', timeout=30000)
    world = sp.evaluate("""async (pw) => {
      const j = (r) => r.json().catch(() => ({}))
      await fetch('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'alice', password: pw }) })
      await fetch('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'alice', password: pw }) })
      let w = await j(await fetch('/api/worlds', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ slug: 'garden', name: 'Garden' }) }))
      if (!w.id) { const all = await j(await fetch('/api/worlds')); w = (all.worlds ?? all).find((x) => x.slug === 'garden') }
      await fetch('/api/worlds/' + w.id, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ visibility: 'public' }) })
      await fetch('/api/auth/logout', { method: 'POST' })
      return w
    }""", PW)
    setup.close()
    print('setup: garden', world.get('id'))
    GARDEN = 'wss://127.0.0.1:8443/worlds/alice/garden'

    ctx = br.new_context(ignore_https_errors=True, **VIEW)
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('dialog', lambda d: d.accept())
    # ?connect=manual: this tab starts as a guest who isn't in a world yet (§0 has the default start)
    pg.goto(A + '/apps/client/local.html?connect=manual'); pg.wait_for_function('window.atriumClient && window.__halos', timeout=30000); time.sleep(1)
    check('?connect=manual: a guest stays out of any world', not pg.evaluate('window.atriumClient.connected'))

    # ── 0. a guest starts in the commons (the operator at DEV) ──────────────
    gc = br.new_context(ignore_https_errors=True, **VIEW)
    gp = gc.new_page(); gerrs = []
    gp.on('pageerror', lambda e: gerrs.append(str(e)))
    gp.goto(A + '/apps/client/local.html'); gp.wait_for_function('window.__halos', timeout=30000)
    try:
        wait(gp, 'window.atriumClient.connected && window.atriumClient.som', 15000); time.sleep(1.0); started = True
    except Exception:
        started = False
    url0 = gp.evaluate('window.atriumClient.wsUrl')
    check('a guest lands in the commons when the page loads, no Connect needed', started and url0 == 'wss://127.0.0.1:8443/', url0)
    check("the planet's dot is green at once", gp.evaluate("document.querySelector('.halo-badge').dataset.state") == 'connected')
    hud0 = gp.text_content('#hud-address')
    check("the HUD shows the world's address under its name", hud0 == 'wss://127.0.0.1:8443/' and shown(gp, '#hud-address'), hud0)
    shot(gp, 'guest-start')
    check('no page errors (the guest start)', not gerrs, gerrs)
    gc.close()

    # ── 1. the layout ────────────────────────────────────────────────────────
    st = pg.evaluate("""() => ({ html: document.documentElement.className,
      toolbar: getComputedStyle(document.querySelector('.toolbar')).display,
      subbar: getComputedStyle(document.getElementById('subbar')).display,
      vpTop: Math.round(document.getElementById('viewport').getBoundingClientRect().top),
      gear: document.getElementById('halo-gear').getBoundingClientRect().toJSON(),
      W: innerWidth, H: innerHeight })""")
    check('the bars are gone, the view fills the page (R8)', st['toolbar'] == 'none' and st['subbar'] == 'none' and st['vpTop'] == 0, st)
    g = st['gear']
    check('the gear is in the bottom-right corner (HL-L2)', g['right'] > st['W'] - 80 and g['bottom'] > st['H'] - 80, g)
    shot(pg, 'start')

    # ── 2. a guest's halos (R7) ──────────────────────────────────────────────
    open_halo(pg, 'you')
    check("a guest's halo: Sign in, Go to, View, Commons; no My worlds, no Home", items(pg) == ['account', 'goto', 'view', 'commons'], items(pg))
    shot(pg, 'guest-gear')
    pg.keyboard.press('Escape'); time.sleep(0.2)
    check('Escape closes the halo', not shown(pg, '#halo-arc'))
    open_halo(pg, 'world')
    check('not in a world: the planet holds This world only', items(pg) == ['here'], items(pg))
    check("the planet's dot is off", pg.evaluate("document.querySelector('.halo-badge').dataset.state") == 'off')
    press(pg, '#halo-scrim'); time.sleep(0.2)
    check('a tap on the view closes it (R2)', not shown(pg, '#halo-arc'))

    # ── 3. Go to: connect from the sheet ─────────────────────────────────────
    open_sheet(pg, 'you', 'goto')
    check('Go to holds the World address and Connect', shown(pg, '#wsUrl') and shown(pg, '#connectBtn'))
    pg.fill('#wsUrl', GARDEN); shot(pg, 'goto')
    press(pg, '#connectBtn')
    wait(pg, 'window.atriumClient.connected && window.atriumClient.som'); time.sleep(1.2)
    check('Connect closes the halo, so the world is in view', not shown(pg, '#halo-sheet'))
    check("the planet's dot is green", pg.evaluate("document.querySelector('.halo-badge').dataset.state") == 'connected')
    check('the HUD shows its address', pg.text_content('#hud-address') == GARDEN, pg.text_content('#hud-address'))
    open_halo(pg, 'world')
    check("a guest in alice's public world: This world, Inspect", items(pg) == ['here', 'edit'] and pg.text_content('#halo-arc .halo-item[data-id="edit"] .halo-label') == 'Inspect', items(pg))
    press(pg, '#halo-arc .halo-item[data-id="here"]'); time.sleep(0.2)
    check('This world names the world and its address', 'garden' in pg.text_content('#halo-world-address'), pg.text_content('#halo-world-address'))
    check('a guest gets no Rename (not her world)', not shown(pg, '#halo-rename'))
    shot(pg, 'this-world')
    check('the sheet has no tabs (the operator at DEV)', pg.evaluate("document.querySelectorAll('#halo-sheet .halo-tab').length") == 0)
    press(pg, '#halo-planet'); time.sleep(0.35)
    check('the icon again, from a sheet, goes back to the halo', shown(pg, '#halo-arc') and not shown(pg, '#halo-sheet'), items(pg))
    press(pg, '#halo-arc .halo-item[data-id="edit"]'); time.sleep(0.6)
    check('Inspect turns on in one tap from the world halo', shown(pg, '#inspect-panel') and not pg.evaluate('window.__halos.isOpen()'))
    check('Done shows while Inspect is on (no Escape key on a phone)', shown(pg, '#halo-done'))
    shot(pg, 'inspect')
    press(pg, '#halo-done'); time.sleep(0.5)
    check('Done turns Inspect off and hides itself', not shown(pg, '#inspect-panel') and not shown(pg, '#halo-done'))

    # ── 4. sign in from the Account sheet: the same world, signed in (SF-1) ──
    open_sheet(pg, 'you', 'account')
    pg.fill('#auth-username', 'alice'); pg.fill('#auth-password', PW)
    if pg.text_content('#auth-submit-btn') != 'Login': press(pg, '#auth-toggle-btn')
    press(pg, '#auth-submit-btn')
    wait(pg, "getComputedStyle(document.getElementById('auth-logged-in')).display !== 'none'")
    wait(pg, "window.atriumClient.connected && window.atriumClient.signedIn === true && (window.atriumClient._wsUrl || '').includes('/garden')", 15000); time.sleep(1.5)
    pg.keyboard.press('Escape'); time.sleep(0.2)
    open_halo(pg, 'you')
    check("alice's halo: Account, My worlds, Go to, View, Home, Commons", items(pg) == ['account', 'worlds', 'goto', 'view', 'home', 'commons'], items(pg))
    pg.keyboard.press('Escape'); time.sleep(0.2)
    open_halo(pg, 'world')
    it = items(pg)
    check('in her own saved world: This world, Edit, Add, Sky, Public', it == ['here', 'edit', 'add-group', 'sky', 'visibility'], it)
    shot(pg, 'alice-planet')
    press(pg, '#halo-arc .halo-item[data-id="visibility"]'); time.sleep(0.3)
    check('the Public switch and Delete are in the world halo, with the note (K9)',
          pg.evaluate("!!document.querySelector('#wb-world-actions .wb-vis-toggle input') && !!document.querySelector('#wb-world-actions button.danger') && document.getElementById('wb-world-actions').closest('.halo-section').contains(document.getElementById('wb-visibility-note'))"))
    shot(pg, 'public-sheet')
    pg.keyboard.press('Escape'); time.sleep(0.2)
    open_sheet(pg, 'you', 'worlds')
    check('My worlds holds the drop-down, showing garden, and no switch or Delete',
          pg.evaluate("(() => { const s = document.getElementById('wb-select'); return !!s && s.selectedOptions[0]?.textContent.startsWith('Garden') && !document.querySelector('#wb-list .wb-vis-toggle') && !document.querySelector('#wb-list button.danger') })()"))
    shot(pg, 'my-worlds')
    pg.keyboard.press('Escape'); time.sleep(0.2)

    # renaming her world from This world (the operator at DEV)
    def rename(page, new):
        open_sheet(page, 'world', 'here')
        page.fill('#halo-rename-input', new); press(page, '#halo-rename-btn')
        wait(page, "['Renamed.'].includes(document.getElementById('halo-rename-msg').textContent) || /Couldn/.test(document.getElementById('halo-rename-msg').textContent)", 15000)
        return page.text_content('#halo-rename-msg')
    open_sheet(pg, 'world', 'here')
    check('in her own world, This world offers Rename, starting from the name it has', shown(pg, '#halo-rename') and pg.input_value('#halo-rename-input') == 'Garden', pg.input_value('#halo-rename-input'))
    pg.keyboard.press('Escape'); time.sleep(0.2)
    msg = rename(pg, 'Rose Garden'); time.sleep(0.8)
    shot(pg, 'renamed')
    names = pg.evaluate("fetch('/api/worlds').then(r => r.json()).then(a => (a.worlds ?? a).find(w => w.slug === 'garden').name)")
    hud = pg.text_content('#hud-world')
    opt = pg.evaluate("document.getElementById('wb-select').selectedOptions[0]?.textContent || ''")
    check('Rename: the HUD, My worlds and the saved list all say Rose Garden; the address stays', msg == 'Renamed.' and hud == 'World: Rose Garden' and names == 'Rose Garden' and opt.startswith('Rose Garden') and pg.evaluate('window.atriumClient.wsUrl').endswith('/alice/garden'), (msg, hud, names, opt))
    pg.keyboard.press('Escape'); time.sleep(0.2)
    msg = rename(pg, 'Garden'); time.sleep(0.8)
    check('and back to Garden', msg == 'Renamed.' and pg.text_content('#hud-world') == 'World: Garden', (msg, pg.text_content('#hud-world')))
    pg.keyboard.press('Escape'); time.sleep(0.2)

    # the switch from the world halo: private, then public again
    open_sheet(pg, 'world', 'visibility')
    pg.click('#wb-world-actions .wb-vis-toggle input'); time.sleep(1.2)
    vis = pg.evaluate("fetch('/api/worlds').then(r => r.json()).then(a => (a.worlds ?? a).find(w => w.slug === 'garden').visibility)")
    check('the switch in the world halo sets the world private', vis == 'private', vis)
    press(pg, '#halo-planet'); time.sleep(0.35)
    lbl = pg.text_content('#halo-arc .halo-item[data-id="visibility"] .halo-label').rstrip('…')   # halos-2 R20 adds '…' to an item that opens something
    check('back on the halo, the item follows it (Private)', lbl == 'Private', lbl)
    press(pg, '#halo-planet'); time.sleep(0.3)
    check('the icon again, on the halo, closes it', not pg.evaluate('window.__halos.isOpen()'))
    open_sheet(pg, 'world', 'visibility')
    pg.click('#wb-world-actions .wb-vis-toggle input'); time.sleep(1.2)
    pg.keyboard.press('Escape'); time.sleep(0.2)

    # ── 5. Edit, the chips, the clipboard ────────────────────────────────────
    open_halo(pg, 'world')
    press(pg, '#halo-arc .halo-item[data-id="edit"]'); time.sleep(0.8)
    check('Edit turns on in one tap from the world halo', shown(pg, '#edit-panel'))
    open_halo(pg, 'world')
    check('the Edit item shows that Edit is on', pg.evaluate("document.querySelector('#halo-arc .halo-item[data-id=\"edit\"]').getAttribute('aria-pressed')") == 'true')
    pg.keyboard.press('Escape'); time.sleep(0.2)
    check('Undo, Redo and Done show while Edit is on (R11)', shown(pg, '#ep-undo') and shown(pg, '#ep-redo') and shown(pg, '#halo-done'))
    before = pg.evaluate("window.atriumClient.som.nodes.length")
    pg.evaluate("(q) => document.querySelector(q).click()", '#ep-palette button[data-kind="cube"]'); time.sleep(1.2)
    after_add = pg.evaluate("window.atriumClient.som.nodes.length")
    check('a cube added from the panel', after_add == before + 1, (before, after_add))
    check('Undo is enabled after it', not pg.evaluate("document.getElementById('ep-undo').disabled"))
    press(pg, '#ep-undo'); time.sleep(1.2)
    check('Undo from its chip removes it', pg.evaluate("window.atriumClient.som.nodes.length") == before)
    press(pg, '#ep-redo'); time.sleep(1.2)
    check('Redo from its chip puts it back', pg.evaluate("window.atriumClient.som.nodes.length") == before + 1)
    # select the newest node through the app's own selection path, then Copy
    box = pg.locator('#viewport canvas').bounding_box()
    for dx, dy in [(0, 0.12), (0, 0.18), (0, 0.06), (0.05, 0.12), (-0.05, 0.12), (0, 0.25)]:
        pg.mouse.click(box['x'] + box['width'] * (0.5 + dx), box['y'] + box['height'] * (0.5 + dy)); time.sleep(0.4)
        if shown(pg, '#ep-fields'): break
    if shown(pg, '#ep-fields'):
        pg.evaluate("(q) => document.querySelector(q).click()", '#ep-copy'); time.sleep(0.4)
        name = pg.evaluate("document.getElementById('ep-name').value")
        check('the clipboard chip shows what was copied (R10)', shown(pg, '#halo-clip') and pg.text_content('#halo-clip .halo-chip-text') == name, (name, pg.text_content('#halo-clip')))
        n1 = pg.evaluate("window.atriumClient.som.nodes.length")
        press(pg, '#halo-clip'); time.sleep(1.2)
        n2 = pg.evaluate("window.atriumClient.som.nodes.length")
        check('a tap on it pastes', n2 == n1 + 1, (n1, n2))
    else:
        check('an object could be selected to copy', False, 'no selection')
    shot(pg, 'edit-chips')
    press(pg, '#halo-done'); time.sleep(0.6)
    check('Done turns Edit off and hides; Undo and Redo stay (edit-mode EM5)', not shown(pg, '#edit-panel') and shown(pg, '#ep-undo') and shown(pg, '#ep-redo') and not shown(pg, '#halo-done'))
    check('the clipboard chip stays (it survives Edit off)', shown(pg, '#halo-clip'))
    n3 = pg.evaluate("window.atriumClient.som.nodes.length"); press(pg, '#halo-clip'); time.sleep(1.2)
    check('out of Edit, a tap pastes too (edit-mode EM7)', pg.evaluate("window.atriumClient.som.nodes.length") == n3 + 1 and shown(pg, '#edit-panel'))
    check('and no Done: that Edit ends by itself (edit-mode EM8)', not shown(pg, '#halo-done'))
    for _ in range(3):
        if shown(pg, '#edit-panel'): pg.keyboard.press('Escape'); time.sleep(0.4)
    check('Escape ends it', not shown(pg, '#edit-panel'))

    # ── 6. Home (HL-L10) ─────────────────────────────────────────────────────
    open_halo(pg, 'you')
    press(pg, '#halo-arc .halo-item[data-id="home"]')
    wait(pg, "window.atriumClient.connected && (window.atriumClient._wsUrl || '').endsWith('/alice/home')", 15000); time.sleep(1.2)
    check('Home goes to her home world', True)
    open_halo(pg, 'you')
    check('Home is off while she is home', 'home(off)' in items(pg), items(pg))
    pg.keyboard.press('Escape'); time.sleep(0.2)

    # ── 6b. Connect while connected; Disconnect apart (the operator at DEV) ─
    pg.evaluate("window.__disc = 0; window.atriumClient.on('disconnected', () => window.__disc++)")
    open_sheet(pg, 'you', 'goto')
    check('while connected, Go to has Connect and a Disconnect beside it', pg.text_content('#connectBtn') == 'Connect' and shown(pg, '#disconnectBtn'), pg.text_content('#connectBtn'))
    shot(pg, 'goto-connected')
    pg.fill('#wsUrl', GARDEN); press(pg, '#connectBtn')
    wait(pg, "window.atriumClient.connected && (window.atriumClient._wsUrl || '').endsWith('/alice/garden') && window.atriumClient.som", 15000); time.sleep(1.0)
    check('Connect from a connected world goes straight to the new address (no Disconnect)', pg.evaluate('window.__disc') == 0, pg.evaluate('window.__disc'))
    check('and closes the halo', not pg.evaluate('window.__halos.isOpen()'))
    check('the HUD follows (garden)', pg.text_content('#hud-address') == GARDEN, pg.text_content('#hud-address'))
    open_sheet(pg, 'you', 'goto')
    press(pg, '#connectBtn'); time.sleep(0.8)
    check('Connect to the address you are already in does nothing', pg.evaluate('window.__disc') == 0 and pg.evaluate('window.atriumClient.connected'))
    open_sheet(pg, 'you', 'goto')
    press(pg, '#disconnectBtn')
    wait(pg, '!window.atriumClient.connected'); time.sleep(0.5)
    check('Disconnect leaves the Go to sheet open for the next address', shown(pg, '#halo-sheet') and shown(pg, '#wsUrl'))
    check('Disconnect hides once you are out; the HUD address goes', not shown(pg, '#disconnectBtn') and (pg.text_content('#hud-address') or '') == '')
    pg.keyboard.press('Escape'); time.sleep(0.2)
    open_halo(pg, 'you'); press(pg, '#halo-arc .halo-item[data-id="home"]')
    wait(pg, "window.atriumClient.connected && (window.atriumClient._wsUrl || '').endsWith('/alice/home')", 15000); time.sleep(1.0)

    # ── 7. Delete from the world halo (small-fixes R13): back home ───────────
    open_sheet(pg, 'you', 'worlds')
    pg.fill('#wb-name', 'Spare Room')
    slug = pg.evaluate("document.getElementById('wb-slug').value")
    check('Create: the address fills from the name (the operator at DEV)', slug == 'spare-room', slug)
    shot(pg, 'create-from-name')
    press(pg, '#wb-create-btn'); time.sleep(1.2)
    pg.select_option('#wb-select', label=pg.evaluate("[...document.getElementById('wb-select').options].find(o => o.textContent.startsWith('Spare Room')).textContent"))
    wait(pg, "window.atriumClient.connected && (window.atriumClient._wsUrl || '').endsWith('/alice/spare-room')", 15000); time.sleep(1.2)
    check('choosing a world in My worlds opens it and closes the halo', not shown(pg, '#halo-sheet'))
    open_sheet(pg, 'world', 'visibility')
    pg.click('#wb-world-actions button.danger')
    wait(pg, "window.atriumClient.connected && (window.atriumClient._wsUrl || '').endsWith('/alice/home')", 15000); time.sleep(1.0)
    check('Delete in the world halo deletes the world you are in and takes you home', True)

    # ── 8. the sign-in notice is never inside a halo (I4) ────────────────────
    check('the sign-in notice lives beside the icons', pg.evaluate("document.getElementById('halo-notices').contains(document.getElementById('auth-notice'))"))
    check('no page errors', not errs, errs)
    shot(pg, 'end')
    ctx.close()

    # ── 9. the classic layout (R12) ──────────────────────────────────────────
    cc = br.new_context(ignore_https_errors=True, **VIEW)
    cp = cc.new_page(); cerrs = []
    cp.on('pageerror', lambda e: cerrs.append(str(e)))
    cp.goto(A + '/apps/client/local.html?bars=classic&connect=manual'); cp.wait_for_function('window.atriumClient', timeout=30000); time.sleep(1)
    c = cp.evaluate("""() => ({ html: document.documentElement.className, halos: !!window.__halos,
      cluster: !!document.getElementById('halo-cluster'), toolbar: getComputedStyle(document.querySelector('.toolbar')).display,
      undoText: document.getElementById('ep-undo').textContent })""")
    check('?bars=classic is the old page: the bars, no halos, Undo still reads Undo', c == {'html': '', 'halos': False, 'cluster': False, 'toolbar': 'flex', 'undoText': 'Undo'}, c)
    check('no page errors (classic)', not cerrs, cerrs)
    cc.close()

    # ── 10. mouse lock ([M]) and the halos (the fresh check's M1) ────────────
    if SIZE == 'desktop':
        mc = br.new_context(ignore_https_errors=True, **VIEW)
        mp = mc.new_page(); merrs = []
        mp.on('pageerror', lambda e: merrs.append(str(e)))
        mp.goto(A + '/apps/client/local.html'); mp.wait_for_function('window.__halos', timeout=30000); time.sleep(1)
        lock = lambda: mp.evaluate("document.pointerLockElement ? (document.pointerLockElement.id || document.pointerLockElement.tagName) : null")
        mp.evaluate("document.querySelector('#viewport canvas').focus()"); mp.keyboard.press('KeyM'); time.sleep(0.2)
        b = mp.locator('#viewport canvas').bounding_box()
        mp.mouse.click(b['x'] + b['width'] * 0.5, b['y'] + b['height'] * 0.4); time.sleep(0.4)
        check('with mouse lock on, a click on the view still takes the lock', lock() == 'viewport', lock())
        seen = []
        for step, sel in [('the gear', '#halo-gear'), ('an arc item', '#halo-arc .halo-item[data-id="goto"]'),
                          ('the World address', '#wsUrl'), ('the scrim', '#halo-scrim')]:
            mp.evaluate('document.exitPointerLock()'); time.sleep(0.3)
            mp.click(sel); time.sleep(0.35)
            seen.append((step, lock()))
        check('with mouse lock on, a click on the halos never takes it', all(l is None for _, l in seen), seen)
        check('no page errors (mouse lock)', not merrs, merrs)
        mc.close()

    # ── 12. the outside review's findings (M3, S2, S4) ───────────────────────
    rc = br.new_context(ignore_https_errors=True, **VIEW)
    rp = rc.new_page(); rerrs = []
    rp.on('pageerror', lambda e: rerrs.append(str(e)))
    rp.goto(A + '/apps/client/local.html'); rp.wait_for_function('window.__halos', timeout=30000); time.sleep(0.8)
    rp.evaluate("""async (pw) => { await fetch('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'alice', password: pw }) }) }""", PW)
    rp.reload(); rp.wait_for_function('window.__halos && window.atriumClient.connected && window.atriumClient.som', timeout=30000); time.sleep(1.2)
    # M3: a failed Logout while the Account sheet is open shows its notice there
    rp.route('**/api/auth/logout', lambda route: route.fulfill(status=500, body='{}'))
    open_sheet(rp, 'you', 'account')
    press(rp, '#auth-logout-btn'); time.sleep(1.0)
    note_ = rp.text_content('#auth-notice') or ''
    check('M3: a failed Logout in the Account sheet shows its notice there, and she stays signed in',
          shown(rp, '#auth-notice') and note_.strip() != '' and shown(rp, '#auth-logged-in'), (note_, shown(rp, '#auth-notice')))
    rp.unroute('**/api/auth/logout')
    rp.keyboard.press('Escape'); time.sleep(0.2)
    rp.evaluate("document.getElementById('auth-notice').textContent = ''")
    # M3: a notice that arrives while another sheet is open closes the halo
    open_sheet(rp, 'you', 'goto')
    rp.evaluate("document.getElementById('auth-notice').textContent = 'You signed out in another tab.'"); time.sleep(0.3)
    check('M3: a notice arriving while another sheet is open closes the halo, so it is read', not rp.evaluate('window.__halos.isOpen()') and shown(rp, '#auth-notice'))
    rp.evaluate("document.getElementById('auth-notice').textContent = ''")
    # S2: a title change updates the arc's buttons in place
    open_halo(rp, 'world')
    rp.evaluate("document.querySelector('#halo-arc .halo-item[data-id=\"here\"]').__mark = 1")
    rp.evaluate("document.getElementById('hud-world').textContent = 'World: Renamed'; window.__halos.refresh()")
    same = rp.evaluate("(() => { const b = document.querySelector('#halo-arc .halo-item[data-id=\"here\"]'); return [b.__mark === 1, b.title] })()")
    check('S2: a changed title updates the arc button in place (no rebuild under a press)', same == [True, 'Renamed'], same)
    rp.keyboard.press('Escape'); time.sleep(0.2)
    # S4: a key held when a halo opens is let go when released
    rp.evaluate("document.querySelector('#viewport canvas').focus()")
    rp.keyboard.down('KeyW'); time.sleep(0.2)
    held = rp.evaluate("window.stage.nav._keys.has('KeyW')")
    rp.click('#halo-gear'); time.sleep(0.3)
    rp.keyboard.up('KeyW'); time.sleep(0.2)
    check('S4: W held when the gear opened is let go on release', held and not rp.evaluate("window.stage.nav._keys.has('KeyW')"), held)
    rp.keyboard.press('Escape'); time.sleep(0.2)
    # the operator at DEV: Public or Private changed elsewhere shows here
    open_sheet(rp, 'you', 'worlds')
    rp.select_option('#wb-select', label=rp.evaluate("[...document.getElementById('wb-select').options].find(o => o.textContent.startsWith('Garden')).textContent"))
    wait(rp, "window.atriumClient.connected && (window.atriumClient._wsUrl || '').endsWith('/alice/garden') && window.atriumClient.som", 15000); time.sleep(1.0)
    # a visitor in the world sees a rename at once
    vc = br.new_context(ignore_https_errors=True, **VIEW)
    vp = vc.new_page(); vp.goto(A + '/apps/client/local.html?connect=manual'); vp.wait_for_function('window.__halos', timeout=30000)
    vp.evaluate("(u) => { document.getElementById('wsUrl').value = u; document.getElementById('connectBtn').click() }", GARDEN)
    wait(vp, 'window.atriumClient.connected && window.atriumClient.som', 15000); time.sleep(1.0)
    open_sheet(rp, 'world', 'here'); rp.fill('#halo-rename-input', 'Night Garden'); press(rp, '#halo-rename-btn')
    wait(rp, "document.getElementById('halo-rename-msg').textContent === 'Renamed.'", 15000); time.sleep(1.0)
    vh = vp.text_content('#hud-world')
    check("a visitor's HUD follows the owner's rename at once", vh == 'World: Night Garden', vh)
    rp.fill('#halo-rename-input', 'Garden'); press(rp, '#halo-rename-btn')
    wait(rp, "document.getElementById('halo-rename-msg').textContent === 'Renamed.'", 15000); time.sleep(0.5)
    rp.keyboard.press('Escape'); time.sleep(0.2)
    vc.close()
    setvis = "async (v) => { const a = await (await fetch('/api/worlds')).json(); const w = (a.worlds ?? a).find(x => x.slug === 'garden'); await fetch('/api/worlds/' + w.id, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ visibility: v }) }) }"
    rp.evaluate(setvis, 'private'); time.sleep(0.3)   # as another device would
    open_halo(rp, 'world'); press(rp, '#halo-arc .halo-item[data-id="visibility"]'); time.sleep(1.0)
    sw = rp.evaluate("document.querySelector('#wb-world-actions .wb-vis-toggle input').checked")
    check('a world made private elsewhere shows Private when Public and Delete opens', sw is False, sw)
    rp.keyboard.press('Escape'); time.sleep(0.2)
    rp.evaluate(setvis, 'public'); time.sleep(0.3)
    rp.evaluate(VISJS); time.sleep(1.2)
    open_halo(rp, 'world')
    lbl = rp.text_content('#halo-arc .halo-item[data-id="visibility"] .halo-label').rstrip('…')   # halos-2 R20 adds '…' to an item that opens something
    check('and made public again, shows Public when the page comes back into view', lbl == 'Public', lbl)
    rp.keyboard.press('Escape')
    check('no page errors (the review checks)', not rerrs, rerrs)
    rc.close()

    # ── 11. Chrome's "desktop site" mode on a phone (the fresh check's S4) ───
    if SIZE == 'phone':
        import re
        dc = br.new_context(ignore_https_errors=True, viewport={'width': 390, 'height': 760}, device_scale_factor=2, is_mobile=True, has_touch=True)
        dc.route(re.compile(r'.*/apps/client/local\.html.*'), lambda route: (lambda r: route.fulfill(response=r, body=re.sub(r'<meta name="viewport"[^>]*>', '', r.text())))(route.fetch()))
        dp = dc.new_page(); derrs = []
        dp.on('pageerror', lambda e: derrs.append(str(e)))
        dp.goto(A + '/apps/client/local.html'); dp.wait_for_function('window.__halos', timeout=30000); time.sleep(1.5)
        sc = dp.evaluate('visualViewport.scale')
        gw = dp.evaluate("document.getElementById('halo-gear').getBoundingClientRect().width") * sc
        dp.tap('#halo-gear'); time.sleep(0.4)
        iw = dp.evaluate("document.querySelector('#halo-arc .halo-item').getBoundingClientRect().width") * sc
        check(f'desktop-site (page zoom {sc:.2f}): the gear and the items are at least 44 screen px (R4)', gw >= 44 and iw >= 44, (round(gw, 1), round(iw, 1)))
        dp.tap('#halo-arc .halo-item[data-id="goto"]'); time.sleep(0.3)
        sr = dp.evaluate("(() => { const r = document.getElementById('halo-sheet').getBoundingClientRect(); return [r.left, r.right, r.top, r.bottom] })()")
        vv = dp.evaluate('[visualViewport.offsetLeft, visualViewport.width, visualViewport.offsetTop, visualViewport.height]')
        on_screen = sr[0] >= vv[0] - 1 and sr[1] <= vv[0] + vv[1] + 1 and sr[2] >= vv[2] - 1 and sr[3] <= vv[2] + vv[3] + 1
        check('desktop-site: the sheet fits on the screen', on_screen, (sr, vv))
        dp.screenshot(path=f'{SHOTS}/{SIZE}-desktopsite.png')
        check('no page errors (desktop-site)', not derrs, derrs)
        dc.close()
    br.close()

print(f'[{SIZE}] {"ALL PASS" if not fails else str(len(fails)) + " FAIL"}')
sys.exit(1 if fails else 0)
