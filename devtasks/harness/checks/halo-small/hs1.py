# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
#
# halo-small (PREBRIEF-halo-small.md), on the REAL server behind authserver.mjs:
#   HOOKS=1 HARNESS_ROOT=/tmp/ah node devtasks/harness/checks/signin-sync/authserver.mjs   (in the background)
#   HARNESS_ROOT=/tmp/ah python3 devtasks/harness/checks/halo-small/hs1.py [phone|small|landscape|desktop]
import os, sys, time, random
from playwright.sync_api import sync_playwright

ROOT = os.environ.get('HARNESS_ROOT', '/tmp/atrium-harness')
A = 'https://127.0.0.1:8443'; W = 'wss://127.0.0.1:8443'
SIZE = sys.argv[1] if len(sys.argv) > 1 else 'desktop'
SHOTS = f'{ROOT}/shots/halo-small'; os.makedirs(SHOTS, exist_ok=True)
VIEW = {
    'phone': dict(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True),
    'small': dict(viewport={'width': 360, 'height': 640}, device_scale_factor=2, is_mobile=True, has_touch=True),
    'landscape': dict(viewport={'width': 800, 'height': 360}, device_scale_factor=2, is_mobile=True, has_touch=True),
    'desktop': dict(viewport={'width': 1280, 'height': 800}, device_scale_factor=1),
}[SIZE]
TOUCH = SIZE != 'desktop'
USER = f'hs{random.randint(0, 1 << 30)}'
fails = []; n = [0]
def check(label, ok, seen=''):
    print(f"  {'PASS' if ok else 'FAIL'}  [{SIZE}] {label}" + ('' if ok else f'   (saw: {seen})'))
    if not ok: fails.append(label)
def shot(pg, name): n[0] += 1; pg.screenshot(path=f'{SHOTS}/{SIZE}-{n[0]:02d}-{name}.png')
def press(pg, sel): (pg.tap if TOUCH else pg.click)(sel); time.sleep(0.5)
def DOT(pg): return pg.get_attribute('#halo-planet .halo-badge', 'data-state')
def arc(pg, i): press(pg, f'#halo-arc .halo-item[data-id="{i}"]')
def at(pg, url): pg.wait_for_function('(u) => atriumClient.connected && atriumClient.som && atriumClient.wsUrl.replace(/\\/$/, "") === u', arg=url, timeout=15000); time.sleep(1)
ARC = "[...document.querySelectorAll('#halo-arc .halo-item')].map(b => b.dataset.id)"
# every one on screen, and none over another
FITS = """(sel) => { const round = sel.startsWith("#halo-arc"); const r = [...document.querySelectorAll(sel)].filter(e => e.offsetWidth).map(e => e.getBoundingClientRect())
  const out = r.filter(b => b.left < 0 || b.top < 0 || b.right > innerWidth || b.bottom > innerHeight).length
  let over = 0; r.forEach((a, i) => r.slice(i + 1).forEach(b => { if (round ? Math.hypot((a.left + a.right - b.left - b.right) / 2, (a.top + a.bottom - b.top - b.bottom) / 2) < (a.width + b.width) / 2 - 1
      : a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) over++ }))
  return { count: r.length, out, over } }"""
HINTS = "[...document.querySelectorAll('.halo-hint')].filter(e => e.offsetWidth).map(e => e.textContent)"
EDIT = "document.getElementById('edit-toggle-btn').classList.contains('active')"

with sync_playwright() as p:
    br = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    ctx = br.new_context(ignore_https_errors=True, permissions=['clipboard-read', 'clipboard-write'], **VIEW)
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    def ready(q=''):
        pg.goto(A + '/apps/client/local.html' + q); pg.wait_for_function('window.atriumClient && window.__halos', timeout=30000)

    # a visitor without an account
    ready(); at(pg, W)
    check('a guest in the commons: no bubbles', pg.evaluate(HINTS) == [], pg.evaluate(HINTS))
    press(pg, '#halo-gear'); check('Commons in a guest’s halo, dimmed there', pg.evaluate(ARC)[-1] == 'commons' and pg.is_disabled('.halo-item[data-id="commons"]'), pg.evaluate(ARC))
    check('and it says why', pg.get_attribute('.halo-item[data-id="commons"]', 'title') == 'You are in the commons')
    pg.keyboard.press('Escape')
    pg.evaluate("""async (u) => { const j = { method: 'POST', headers: { 'content-type': 'application/json' } }
      await fetch('/api/auth/register', { ...j, body: JSON.stringify({ username: u, password: 'correct-horse-battery-9' }) })
      const w = await (await fetch('/api/worlds', { ...j, body: JSON.stringify({ slug: 'shed', name: 'Shed' }) })).json()
      await fetch('/api/worlds/' + w.id, { ...j, method: 'PUT', body: JSON.stringify({ visibility: 'public' }) }) }""", USER)
    HOME = f'{W}/worlds/{USER}/home'

    # D — a new account's home
    pg.close(); pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))   # a new tab remembers no world
    ready(); at(pg, HOME)
    if TOUCH: pg.touchscreen.tap(200, 200); time.sleep(0.5)
    check('an empty home: two bubbles', sorted(pg.evaluate(HINTS)) == ['Add something from here', 'Visit the commons from here'], pg.evaluate(HINTS))
    f = pg.evaluate(FITS, '.halo-hint, #touch-fp, #touch-stick, #halo-gear, #hud'); check('on screen, over nothing', f['out'] == 0 and f['over'] == 0, f)
    shot(pg, 'home')

    # B — the address
    before = pg.evaluate('location.href'); press(pg, '#hud-address-row .copy-address-btn')
    check('the top left copies the whole address, and says so', pg.evaluate('navigator.clipboard.readText()') == HOME and pg.text_content('#hud .copy-address-said') == 'Copied')
    check('the press went nowhere else', not pg.evaluate('!!document.pointerLockElement'))
    shot(pg, 'copied'); time.sleep(2); check('and stops saying it', pg.text_content('#hud .copy-address-said') == '')
    pg.evaluate('navigator.clipboard.writeText("x")')
    press(pg, '#halo-hint-world'); check('a tap on the bubble opens the planet; the bubbles go', pg.evaluate(ARC)[0] == 'here' and pg.evaluate(HINTS) == [], pg.evaluate(ARC))
    # A — Add and Sky before Edit
    check('Add and Sky are there with Edit off', 'add-group' in pg.evaluate(ARC) and 'sky' in pg.evaluate(ARC) and not pg.evaluate(EDIT), pg.evaluate(ARC))
    time.sleep(0.4); f = pg.evaluate(FITS, '#halo-arc .halo-item, .halo-icon'); check('the planet’s halo fits', f['out'] == 0 and f['over'] == 0, f); shot(pg, 'planet')
    arc(pg, 'here'); press(pg, '#halo-sheet .copy-address-btn')
    check('the card copies it too', pg.evaluate('navigator.clipboard.readText()') == HOME and pg.text_content('#halo-sheet .copy-address-said') == 'Copied')
    b = pg.evaluate("""(() => { const s = document.getElementById('halo-sheet').getBoundingClientRect(), t = document.querySelector('#halo-sheet .copy-address-said').getBoundingClientRect(); return t.left >= s.left && t.right <= s.right && t.bottom <= s.bottom && t.width > 20 })()""")
    check('“Copied” fits the card', b); shot(pg, 'card')
    check('and its text can be selected', pg.evaluate("getComputedStyle(document.getElementById('halo-world-address')).userSelect") == 'text')
    pg.evaluate("navigator.clipboard.writeText = () => Promise.reject(new Error('no')); document.execCommand = () => false")
    press(pg, '#halo-sheet .copy-address-btn'); check('a refusal is said', 'allow' in pg.text_content('#halo-sheet .copy-address-said'), pg.text_content('#halo-sheet .copy-address-said')); shot(pg, 'refused')
    pg.keyboard.press('Escape'); time.sleep(0.3)
    check('closed: the bubbles are back', len(pg.evaluate(HINTS)) == 2)

    # S-1 — someone else in the empty home: the same account in another browser
    c2 = br.new_context(ignore_https_errors=True, **VIEW); c2.add_cookies(ctx.cookies()); g2 = c2.new_page()
    g2.goto(A + '/apps/client/local.html'); g2.wait_for_function('window.atriumClient && window.__halos', timeout=30000); at(g2, HOME); time.sleep(1)
    check('someone arrives: the bubbles stay', len(pg.evaluate(HINTS)) == 2 and 'Peers: 1' in pg.text_content('#hud'), (pg.evaluate(HINTS), pg.text_content('#hud')))
    c2.close(); time.sleep(1.5); check('and leaves: they stay', len(pg.evaluate(HINTS)) == 2, pg.evaluate(HINTS))

    # A — looking at a list and leaving changes nothing; choosing turns Edit on
    press(pg, '#halo-planet'); arc(pg, 'sky'); check('Sky’s list opens', pg.locator('.ohalo-choice').count() >= 1); shot(pg, 'sky')
    pg.keyboard.press('Escape'); pg.keyboard.press('Escape'); time.sleep(0.3)
    check('leaving it leaves Edit off', not pg.evaluate(EDIT))
    if not pg.evaluate(ARC): press(pg, '#halo-planet')
    arc(pg, 'add-group'); press(pg, '.ohalo-sub .ohalo-sub-item[data-id="add-shape"]')
    press(pg, '.ohalo-choice >> nth=0'); time.sleep(1.5)
    names = pg.evaluate("atriumClient.som.nodes.map(n => n.name)")
    check('a shape is added in one go, and Edit is on', len([x for x in names if not x.startswith('avatar-')]) == 2 and pg.evaluate(EDIT), (names, pg.evaluate(EDIT)))
    shot(pg, 'added'); pg.evaluate('window.__objectHalo_?.close()'); time.sleep(0.4)
    check('no Done: Edit came on by itself (edit-mode EM8)', not pg.is_visible('#halo-done')); pg.keyboard.press('Escape'); time.sleep(0.4); check('Escape ends it; no bubbles now', not pg.evaluate(EDIT) and pg.evaluate(HINTS) == [], pg.evaluate(HINTS))
    press(pg, '#halo-planet'); arc(pg, 'edit'); check('Edit still turns on by itself, with its message', pg.evaluate(EDIT) and 'To add something' in pg.text_content('#halo-message')); press(pg, '#halo-done')
    press(pg, '#halo-planet'); arc(pg, 'add-group'); press(pg, '.ohalo-sub .ohalo-sub-item[data-id="add-teleporter"]')
    check('Teleporter… opens its card with Edit off before', pg.evaluate(EDIT) and pg.locator('text=New teleporter').count() > 0); shot(pg, 'teleporter')
    pg.keyboard.press('Escape'); time.sleep(0.4)
    if pg.is_visible('#halo-done'): press(pg, '#halo-done')
    press(pg, '#halo-planet'); arc(pg, 'sky'); k = pg.locator('.ohalo-choice:not([aria-current])')
    if k.count():
        (k.first.tap if TOUCH else k.first.click)(); time.sleep(1.5)
        check('a sky is set, and Edit stays off (edit-mode EM6)', not pg.evaluate(EDIT) and bool(pg.evaluate("atriumClient.som.extras.atrium.background?.texture")))
    else: print('    (no skies on this server)')

    # C — to the commons, and home
    press(pg, '#halo-gear'); time.sleep(0.4); f = pg.evaluate(FITS, '#halo-arc .halo-item, .halo-icon')
    check('the six fit', len(pg.evaluate(ARC)) == 6 and f['out'] == 0 and f['over'] == 0, (pg.evaluate(ARC), f)); shot(pg, 'you')
    arc(pg, 'commons'); at(pg, W); check('Commons goes there', True)
    check('no Add where you can’t edit', 'add-group' not in (press(pg, '#halo-planet') or pg.evaluate(ARC)), pg.evaluate(ARC)); pg.keyboard.press('Escape')
    press(pg, '#halo-gear'); check('dimmed there', pg.is_disabled('.halo-item[data-id="commons"]')); arc(pg, 'home'); at(pg, HOME); check('and Home goes back', True)
    # a guest elsewhere
    g = br.new_context(ignore_https_errors=True, **VIEW).new_page(); g.on('pageerror', lambda e: errs.append(str(e)))
    g.add_init_script("{ const W = WebSocket; window.WebSocket = class extends W { constructor(u, p) { super(window.__down ? 'wss://127.0.0.1:9' : u, p) } } }")
    g.goto(A + '/apps/client/local.html?connect=manual'); g.wait_for_function('window.atriumClient && window.__halos', timeout=30000); time.sleep(0.5)
    check('nothing to copy when not in a world', not g.is_visible('.copy-address-btn'))
    press(g, '#halo-gear'); arc(g, 'goto'); g.fill('#wsUrl', f'{W}/worlds/{USER}/shed'); press(g, '#connectBtn'); at(g, f'{W}/worlds/{USER}/shed')
    press(g, '#halo-gear'); arc(g, 'commons'); at(g, W); check('a guest gets back from another world too', True)
    # N-3 — the commons can't be reached
    press(g, '#halo-gear'); arc(g, 'goto'); g.fill('#wsUrl', f'{W}/worlds/{USER}/shed'); press(g, '#connectBtn'); at(g, f'{W}/worlds/{USER}/shed')
    g.evaluate('window.__down = true')
    if not g.evaluate(ARC): press(g, '#halo-gear')
    arc(g, 'commons'); time.sleep(3)
    check('a failed Commons says so, to a guest too, with the red dot', g.is_visible('text=Load failed') and DOT(g) == 'error', DOT(g)); shot(g, 'failed')
    check('no page errors', not errs, errs)
    br.close()
print(f'\n{SIZE}: {len(fails)} failed'); sys.exit(1 if fails else 0)
