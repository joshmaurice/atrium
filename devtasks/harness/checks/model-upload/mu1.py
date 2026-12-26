# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
#
# model-upload, part 1 (PREBRIEF-model-upload.md §7), on the REAL server behind authserver.mjs:
#   HOOKS=1 HARNESS_ROOT=/tmp/ah node devtasks/harness/checks/signin-sync/authserver.mjs   (in the background)
#   HARNESS_ROOT=/tmp/ah python3 devtasks/harness/checks/model-upload/mu1.py [phone|landscape|desktop]
# Choose a .glb, Check, Add; nothing sent before Add and nothing downloaded after; Cancel midway;
# refusals; a reload; a guest in the same public world.
import os, sys, time, random
from playwright.sync_api import sync_playwright

ROOT = os.environ.get('HARNESS_ROOT', '/tmp/atrium-harness')
A = 'https://127.0.0.1:8443'
SIZE = sys.argv[1] if len(sys.argv) > 1 else 'desktop'
SHOTS = f'{ROOT}/shots/model-upload'; os.makedirs(SHOTS, exist_ok=True)
VIEW = {
    'phone': dict(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True),
    'landscape': dict(viewport={'width': 844, 'height': 390}, device_scale_factor=2, is_mobile=True, has_touch=True),
    'desktop': dict(viewport={'width': 1280, 'height': 800}, device_scale_factor=1),
}[SIZE]
TOUCH = SIZE != 'desktop'
FOX = f'{ROOT}/khronos/Fox.glb'; MAN = f'{ROOT}/khronos/CesiumMan.glb'
USER = f'mu{random.randint(0, 1 << 30)}'; PW = 'correct-horse-battery-9'
WORLD = f'wss://127.0.0.1:8443/worlds/{USER}/shed'
fails = []; n = [0]

def check(label, ok, seen=''):
    print(f"  {'PASS' if ok else 'FAIL'}  [{SIZE}] {label}" + ('' if ok else f'   (saw: {seen})'))
    if not ok: fails.append(label)
def shot(pg, name):
    n[0] += 1; pg.screenshot(path=f'{SHOTS}/{SIZE}-{n[0]:02d}-{name}.png')
def press(pg, sel): (pg.tap if TOUCH else pg.click)(sel); time.sleep(0.45)

CARD = """(() => { const c = document.getElementById('add-card'); if (!c || c.hidden) return null
  const r = c.getBoundingClientRect(), t = (id) => { const e = document.getElementById(id); return e && e.offsetWidth ? e.textContent : null }
  return { inView: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, wide: [...c.querySelectorAll('*')].filter(e => e.offsetWidth && e.getBoundingClientRect().right > r.right + 1).map(e => e.id),
    file: t('model-file-name'), status: t('model-status'), error: t('model-form-error'), note: t('model-privacy'), choose: !document.getElementById('model-file-btn').disabled, chooseSeen: !!t('model-file-btn'), checkSeen: !!t('model-check-btn'),
    native: document.getElementById('model-file-input').offsetWidth > 0, nameLines: (() => { const e = document.getElementById('model-file-name'); return e.offsetWidth ? Math.round(e.offsetHeight / 14) : 0 })(),
    save: !document.getElementById('model-save-btn').disabled, url: document.getElementById('model-url-input').value } })()"""
MODELS = "atriumClient.som.nodes.filter(n => n.extras?.atrium?.model).map(n => ({ name: n.name, ...n.extras.atrium.model }))"
READY = "() => { const i = [...window.__mb.instances.values()]; return i.length > 0 && i.every(r => r.status?.status === 'ready' || r.wrapper?.parent) }"

def tab(ctx):
    pg = ctx.new_page(); pg.errs = []; pg.reqs = []
    pg.on('pageerror', lambda e: pg.errs.append(str(e)))
    pg.on('request', lambda r: '/api/models' in r.url and pg.reqs.append((r.method, r.url.split('/api/')[1].split('?')[0])))
    pg.goto(A + '/apps/client/local.html?connect=manual')
    pg.wait_for_function('window.atriumClient && window.__halos && window.__mb', timeout=30000); time.sleep(0.8)
    return pg
def enter(pg):
    press(pg, '#halo-gear'); press(pg, '#halo-arc .halo-item[data-id="goto"]')
    pg.fill('#wsUrl', WORLD); press(pg, '#connectBtn')
    pg.wait_for_function('atriumClient.connected && atriumClient.som', timeout=15000); time.sleep(1)
def open_card(pg):
    press(pg, '#halo-planet'); press(pg, '#halo-arc .halo-item[data-id="add-group"]'); press(pg, '.ohalo-sub .ohalo-sub-item[data-id="add-model"]')
def choose(pg, path, label='Loaded'):
    with pg.expect_file_chooser() as fc: (pg.tap if TOUCH else pg.click)('#model-file-btn')
    fc.value.set_files(path)
    try: pg.wait_for_function("(l) => (document.getElementById('model-status').textContent + document.getElementById('model-form-error').textContent).includes(l)", arg=label, timeout=15000)
    except Exception: pass
    time.sleep(0.3)

with sync_playwright() as p:
    br = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    ctx = br.new_context(ignore_https_errors=True, **VIEW)
    sp = ctx.new_page(); sp.goto(A + '/apps/client/local.html?connect=manual')
    made = sp.evaluate("""async ([u, pw]) => { const j = { method: 'POST', headers: { 'content-type': 'application/json' } }
      await fetch('/api/auth/register', { ...j, body: JSON.stringify({ username: u, password: pw }) })
      const w = await (await fetch('/api/worlds', { ...j, body: JSON.stringify({ slug: 'shed', name: 'Shed' }) })).json()
      return (await fetch('/api/worlds/' + w.id, { ...j, method: 'PUT', body: JSON.stringify({ visibility: 'public' }) })).status }""", [USER, PW])
    check('set up: an account with a public world', made == 200, made); sp.close()

    pg = tab(ctx); enter(pg)
    press(pg, '#halo-planet'); press(pg, '#halo-arc .halo-item[data-id="edit"]')
    open_card(pg); c = pg.evaluate(CARD)
    check('the card has the address and Choose a file, and fits', bool(c) and c['choose'] and c['chooseSeen'] and c['inView'] and not c['wide'], c)
    shot(pg, 'card')

    choose(pg, FOX); c = pg.evaluate(CARD)
    check('a file is checked at once, and named', c['file'] == 'Fox.glb' and 'Loaded' in (c['status'] or '') and c['save'] and not c['checkSeen'], c)
    check('the note is about files; the card still fits', 'may share' in c['note'] and c['inView'] and not c['wide'], c)
    check('its name on one line, and only our button', c['nameLines'] == 1 and not c['native'], c)
    check('nothing was sent or fetched yet', pg.reqs == [], pg.reqs)
    shot(pg, 'checked')
    pg.fill('#model-url-input', 'https://example.com/a.glb'); c = pg.evaluate(CARD)
    check('typing an address drops the file', c['file'] is None and not c['save'] and c['checkSeen'], c)
    choose(pg, FOX); c = pg.evaluate(CARD)
    check('the same file again, and the address goes', c['file'] == 'Fox.glb' and c['url'] == '' and c['save'], c)

    press(pg, '#model-save-btn')
    pg.wait_for_function(f'({MODELS}).length === 1', timeout=10000); time.sleep(1.2)
    m = pg.evaluate(MODELS)[0]
    check('added: named after the file, at its own address, pinned', m['name'] == 'Fox' and m['url'] == f"/api/models/{m['sha256']}.glb", m)
    check('sent once, and not downloaded again', [r for r in pg.reqs if r[0] == 'POST'] == [('POST', 'models')] and not [r for r in pg.reqs if r[1].endswith('.glb')], pg.reqs)
    check('it shows', pg.evaluate(READY)); check('and the card is gone', pg.evaluate(CARD) is None)
    shot(pg, 'added')

    # the same file a second time: not sent again
    pg.evaluate('window.__objectHalo_.close()'); pg.reqs.clear(); open_card(pg); choose(pg, FOX); press(pg, '#model-save-btn')
    pg.wait_for_function(f'({MODELS}).length === 2', timeout=10000); time.sleep(0.6)
    check('the same file again adds a second object and sends nothing', not [r for r in pg.reqs if r[0] == 'POST'], pg.reqs)

    # refusals
    pg.evaluate('window.__objectHalo_.close()'); open_card(pg)
    bad = f'{ROOT}/bad.zip'; open(bad, 'wb').write(b'PK\x03\x04nothing')
    choose(pg, bad, 'zip'); c = pg.evaluate(CARD)
    check('a broken zip is refused in words', 'damaged' in (c['error'] or '') and not c['save'] and c['inView'] and not c['status'], c); shot(pg, 'zip')
    big = f'{ROOT}/big.glb'; open(big, 'wb').write(b'glTF' + bytes(101 * 1024 * 1024))
    choose(pg, big, 'MB'); c = pg.evaluate(CARD)
    check('one too big to open is refused with its size', '101.0 MB' in (c['error'] or ''), c)

    # Cancel while it is on its way
    held = []; pg.route('**/api/models?*', lambda r: held.append(r))
    choose(pg, MAN); press(pg, '#model-save-btn'); c = pg.evaluate(CARD)
    check('on its way: progress, and no second Add', 'Uploading' in (c['status'] or '') and not c['save'] and not c['choose'], c); shot(pg, 'uploading')
    press(pg, '#model-form-cancel'); time.sleep(0.5)
    check('Cancel closes the card and adds nothing', pg.evaluate(CARD) is None and len(pg.evaluate(MODELS)) == 2)
    held[0].abort(); pg.unroute('**/api/models?*')
    open_card(pg); choose(pg, MAN); press(pg, '#model-save-btn')
    pg.wait_for_function(f'({MODELS}).length === 3', timeout=10000)
    check('and it can be tried again', True)
    # the sum of it, as the server tells it
    mine = pg.evaluate("fetch('/api/models').then(r => r.json())")
    check('the account has two files', sorted(f['name'] for f in mine['files']) == ['CesiumMan.glb', 'Fox.glb'], mine)
    time.sleep(1)

    # a guest, on a page of their own
    gc = br.new_context(ignore_https_errors=True, **VIEW); g = tab(gc); enter(g)
    try: g.wait_for_function(READY, timeout=15000); ok = True
    except Exception: ok = False
    check('a guest sees them, downloaded from this server', ok and len({r[1] for r in g.reqs}) == 2, g.reqs); shot(g, 'guest')

    pg.reload(); pg.wait_for_function('window.atriumClient && window.__mb', timeout=30000); time.sleep(1.5)
    print('    after the reload:', pg.evaluate('({ on: atriumClient.connected, url: atriumClient.wsUrl })'))
    if pg.evaluate('atriumClient.wsUrl') != WORLD or not pg.evaluate('atriumClient.connected'): enter(pg)
    try: pg.wait_for_function(READY, timeout=15000); ok = True
    except Exception: ok = False
    check('after a reload they are still there', ok and len(pg.evaluate(MODELS)) == 3, pg.evaluate(MODELS))
    check('no page errors', not pg.errs and not g.errs, (pg.errs, g.errs))
    br.close()
print(f'\n{SIZE}: {len(fails)} failed'); sys.exit(1 if fails else 0)
