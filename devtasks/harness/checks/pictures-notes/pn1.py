# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
#
# pictures-notes, part 1 (PREBRIEF-pictures-notes.md §6), on the REAL server:
#   HOOKS=1 HARNESS_ROOT=/tmp/ah node devtasks/harness/checks/signin-sync/authserver.mjs   (in the background)
#   HARNESS_ROOT=/tmp/ah python3 devtasks/harness/checks/pictures-notes/pn1.py [phone|landscape|desktop]
# A phone's sideways photo with a place in it; Upload, Add, a tap, the ways out, View, Opens large, Undo, a
# behaviour that wins, Duplicate, Your files, a reload, a guest with the owner away; clear PNG, HEIC, a thin one; the dimmed icon.
import io, os, struct, sys, time, random
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright
_mu1 = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'model-upload', 'mu1.py')
exec(compile(open(_mu1).read().split('\nwith sync_playwright() as p:')[0], _mu1, 'exec'))   # its helpers
SHOTS = f'{ROOT}/shots/pictures-notes'; os.makedirs(SHOTS, exist_ok=True)
FILES = f'{ROOT}/pictures'; os.makedirs(FILES, exist_ok=True)

# ── the files ───────────────────────────────────────────────────────────────
def swapped_profile():
    """A colour profile whose red is sRGB's green and the other way round: easy to see if it is ignored."""
    s15 = lambda v: struct.pack('>i', round(v * 65536)); xyz = lambda *v: b'XYZ \0\0\0\0' + b''.join(map(s15, v))
    curve = b'curv\0\0\0\0' + struct.pack('>IH', 1, 0x0233) + b'\0\0'
    text = b'text\0\0\0\0swapped\0'; desc = b'desc\0\0\0\0' + struct.pack('>I', 8) + b'swapped\0' + bytes(12 + 67)
    tags = {b'desc': desc, b'cprt': text, b'wtpt': xyz(0.9642, 1, 0.8249), b'rXYZ': xyz(0.3851, 0.7169, 0.0971), b'gXYZ': xyz(0.4361, 0.2225, 0.0139), b'bXYZ': xyz(0.1431, 0.0606, 0.7141), b'rTRC': curve, b'gTRC': curve, b'bTRC': curve}
    table, data, at = b'', b'', 128 + 4 + 12 * len(tags)
    for k, v in tags.items():
        v += bytes(-len(v) % 4); table += k + struct.pack('>II', at + len(data), len(v)); data += v
    size = at + len(data)
    head = struct.pack('>I', size) + bytes(4) + bytes([2, 0x10, 0, 0]) + b'mntrRGB XYZ ' + bytes(12) + b'acsp' + bytes(28) + s15(0.9642) + s15(1) + s15(0.8249)
    return head.ljust(128, b'\0') + struct.pack('>I', len(tags)) + table + data

def photo(path):
    """Upright it is 1500 × 2000 with a red top-left corner; saved lying down, with the note that turns it, and a place."""
    im = Image.new('RGB', (1500, 2000), (90, 130, 190)); d = ImageDraw.Draw(im)
    d.rectangle([0, 1200, 1500, 2000], fill=(70, 140, 70)); d.ellipse([500, 500, 1000, 1000], fill=(240, 210, 80)); d.rectangle([0, 0, 300, 300], fill=(220, 30, 30))
    for i in range(0, 1500, 20): d.line([i, 1200, i, 1230], fill=(255, 255, 255), width=2)
    ex = Image.Exif(); ex[0x0112] = 6; ex[0x010F] = 'SecretPhoneMaker'
    ex.get_ifd(0x8825).update({1: 'N', 2: (47.0, 36.0, 0.0), 3: 'W', 4: (122.0, 19.0, 0.0)})
    im.rotate(90, expand=True).save(path, quality=92, exif=ex)
P = {k: f'{FILES}/{k}' for k in ['IMG_2041.jpg', 'swapped.jpg', 'star.png', 'IMG_9.HEIC', 'thin.png', 'broken.jpg']}
photo(P['IMG_2041.jpg'])
assert b'SecretPhoneMaker' in open(P['IMG_2041.jpg'], 'rb').read()
Image.new('RGB', (600, 400), (230, 20, 20)).save(P['swapped.jpg'], quality=95, icc_profile=swapped_profile())
star = Image.new('RGBA', (1600, 1600), (0, 0, 0, 0)); ImageDraw.Draw(star).polygon([(800, 100), (1000, 600), (1500, 650), (1100, 1000), (1250, 1500), (800, 1200), (350, 1500), (500, 1000), (100, 650), (600, 600)], fill=(255, 160, 20, 255)); star.save(P['star.png'])
open(P['IMG_9.HEIC'], 'wb').write(b'\0\0\0\x18ftypheic' + bytes(4000))
Image.new('RGB', (6000, 12), (20, 200, 200)).save(P['thin.png'])
open(P['broken.jpg'], 'wb').write(open(P['IMG_2041.jpg'], 'rb').read()[:900])

# ── reading the page ────────────────────────────────────────────────────────
PICS = "atriumClient.som.nodes.filter(n => n.extras?.atrium?.picture).map(n => ({ name: n.name, opens: n.extras.atrium.picture.opens, url: n.extras.atrium.model.url, at: [...n.translation] }))"
LARGE = """(() => { const r = document.getElementById('large-view'); if (r.hidden) return null
  const i = document.getElementById('large-view-image'), b = i.getBoundingClientRect(), x = document.getElementById('large-view-close').getBoundingClientRect()
  return { shown: !i.hidden, w: i.naturalWidth, h: i.naturalHeight, box: [b.width, b.height].map(Math.round), inView: b.left >= 0 && b.top >= 0 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1,
    fills: Math.max(b.width / innerWidth, b.height / innerHeight), ratio: b.width / b.height, name: document.getElementById('large-view-name').textContent, said: document.getElementById('large-view-said').textContent, x: x.width >= 40 && x.right <= innerWidth && x.top >= 0, lock: !!document.pointerLockElement } })()"""
PIXELS = """async (at) => { const i = document.getElementById('large-view-image'), c = new OffscreenCanvas(i.naturalWidth, i.naturalHeight), g = c.getContext('2d'); g.drawImage(i, 0, 0)
  return at.map(([x, y]) => [...g.getImageData(Math.floor(x * (c.width - 1)), Math.floor(y * (c.height - 1)), 1, 1).data]) }"""
near = lambda a, b, t=14: all(abs(x - y) <= t for x, y in zip(a, b))
# a little above its middle: your own head hides the rest
SPOT = """(n) => { const o = __ep().findNodeObject(n), s = __ep().stage, c = document.querySelector('#viewport canvas').getBoundingClientRect()
  if (!o) return null; const p = o.getWorldPosition(o.position.clone()); p.y += 0.3; p.project(s.camera); return { x: c.left + (p.x + 1) / 2 * c.width, y: c.top + (1 - p.y) / 2 * c.height, front: p.z < 1 } }"""
MARK = """(n) => { const c = document.querySelector('#viewport canvas').getBoundingClientRect(), s = __ep().stage
  const own = __ep().findNodeObject(n), at = own.getWorldPosition(own.position.clone())   /* its own icon, not a neighbour's */
  const m = s.scene.children.filter(o => o.isSprite && o.visible && o.position.distanceTo(at) < 1.3).map(o => { const p = o.position.clone().project(s.camera), q = o.position.clone().applyMatrix4(s.camera.matrixWorldInverse)
    return { x: c.left + (p.x + 1) / 2 * c.width, y: c.top + (1 - p.y) / 2 * c.height, px: o.scale.y * c.height / (2 * Math.tan(s.camera.fov * Math.PI / 360) * -q.z), z: p.z } }).filter(m => m.z < 1 && m.x > 0 && m.x < innerWidth)
  return m }"""
ITEMS = "[...document.querySelectorAll('#ohalo-ring .ohalo-item, .ohalo-sub .ohalo-item')].map(e => e.dataset.id)"

def picture(pg, i=-1): return pg.evaluate(PICS)[i]
def tap(pg, name):
    s = pg.evaluate(SPOT, name); (pg.touchscreen.tap if TOUCH else pg.mouse.click)(s['x'], s['y']); time.sleep(0.5)
def large(pg):
    try: pg.wait_for_function("!document.getElementById('large-view').hidden && !document.getElementById('large-view-image').hidden", timeout=8000)
    except Exception: pass
    time.sleep(0.2); return pg.evaluate(LARGE)
def done_editing(pg):
    pg.evaluate("window.__objectHalo_.close()"); 
    for _ in range(2): pg.evaluate("__ep().modes.edit && document.getElementById('edit-toggle-btn').click()"); time.sleep(0.4)   # the first keeps an Edit that came on by itself
def ring(pg, name):
    pg.evaluate("(n) => { window.__objectHalo_.close(); window.__objectHalo_.openOn(atriumClient.som.getNodeByName(n)) }", name); time.sleep(0.5)
def item(pg, id): (pg.tap if TOUCH else pg.click)(f'.ohalo-item[data-id="{id}"]'); time.sleep(0.5)
def drawn(pg, name):
    """Is the icon really on the screen? The share of dark points where it should be: its disc."""
    m = pg.evaluate(MARK, name)
    if not m: return 0
    im = Image.open(io.BytesIO(pg.screenshot())).convert('RGB'); k = im.width / VIEW['viewport']['width']; r = m[0]['px'] * 0.45 * k
    c = im.crop([int(m[0]['x'] * k - r), int(m[0]['y'] * k - r), int(m[0]['x'] * k), int(m[0]['y'] * k + r)])   # its left half: the picture is behind it
    return round(sum(max(c.getpixel((x, y))) < 80 for x in range(c.width) for y in range(c.height)) / (c.width * c.height), 2)
def add(pg, path):
    pg.evaluate('window.__objectHalo_.close()'); before = len(pg.evaluate(PICS)); open_card(pg); choose(pg, path, 'Picture'); c = pg.evaluate(CARD); press(pg, '#model-save-btn')
    pg.wait_for_function(f'({PICS}).length === {before + 1}', timeout=15000); time.sleep(1)
    n = picture(pg); pg.evaluate("([n, at]) => atriumClient.sendField(n, 'translation', at)", [n['name'], [6 * before, n['at'][1], -8]]); time.sleep(0.6)   # not one behind another
    return c
def face(pg, name):
    """Stand 2.2 m in front of it, looking straight at it."""
    pg.evaluate("""(n) => { const o = atriumClient.som.getNodeByName(n), a = __ep().avatar.localNode, q = o.rotation, t = o.translation
      const yaw = 2 * Math.atan2(q[1], q[3]); a.translation = [t[0] + 2.2 * Math.sin(yaw), a.translation[1], t[2] + 2.2 * Math.cos(yaw)]; __ep().nav.yaw = yaw; __ep().nav.pitch = 0 }""", name); time.sleep(0.8)

with sync_playwright() as p:
    br = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--enable-accelerated-2d-canvas'])   # canvases on the graphics side, as on a phone
    ctx = br.new_context(ignore_https_errors=True, **VIEW)
    sp = ctx.new_page(); sp.goto(A + '/apps/client/local.html?connect=manual')
    sp.evaluate("""async ([u, pw]) => { const j = { method: 'POST', headers: { 'content-type': 'application/json' } }
      await fetch('/api/auth/register', { ...j, body: JSON.stringify({ username: u, password: pw }) })
      const w = await (await fetch('/api/worlds', { ...j, body: JSON.stringify({ slug: 'shed', name: 'Shed' }) })).json()
      await fetch('/api/worlds/' + w.id, { ...j, method: 'PUT', body: JSON.stringify({ visibility: 'public' }) }) }""", [USER, PW]); sp.close()
    pg = tab(ctx); enter(pg)
    sent = []; pg.on('request', lambda r: r.method == 'POST' and '/api/models' in r.url and sent.append(r.post_data_buffer))

    # 1. the dimmed icon
    op = "['halo-gear','halo-planet'].map(i => +getComputedStyle(document.getElementById(i)).opacity)"
    press(pg, '#halo-planet'); time.sleep(0.2); a = pg.evaluate(op); shot(pg, 'planet-open'); press(pg, '#halo-gear'); time.sleep(0.2); b = pg.evaluate(op); pg.evaluate('window.__halos.close()'); time.sleep(0.2)
    check('the other icon is dimmed, still works, and comes back', a[0] < 0.5 and a[1] == 1 and b[0] == 1 and b[1] < 0.5 and pg.evaluate(op) == [1, 1], (a, b, pg.evaluate(op)))

    # 2. the card
    press(pg, '#halo-planet'); press(pg, '#halo-arc .halo-item[data-id="add-group"]')
    check('Add says Upload', 'Upload' in pg.inner_text('.ohalo-sub [data-id="add-model"]')); shot(pg, 'add'); pg.evaluate('window.__halos.close()')
    open_card(pg); shot(pg, 'card')
    for f, word in [('IMG_9.HEIC', '.heic'), ('broken.jpg', 'picture')]:
        choose(pg, P[f], word); c = pg.evaluate(CARD); check(f'{f} is refused in words', word in (c['error'] or '') and not c['save'] and c['inView'], c)
    shot(pg, 'refused')
    choose(pg, P['IMG_2041.jpg'], 'Picture'); c = pg.evaluate(CARD); shot(pg, 'chosen')
    check('a photo: its own size, turned; the card fits', '1500 × 2000' in (c['status'] or '') and c['save'] and c['inView'] and not c['wide'] and not c['error'], c)
    pv = pg.evaluate("(() => { const c = document.getElementById('model-preview'), g = c.getContext('2d'); return { on: c.offsetWidth > 0, size: [c.width, c.height], ratio: c.offsetWidth / c.offsetHeight, corner: [...g.getImageData(20, 20, 1, 1).data] } })()")
    check('and it is shown before Add, upright', pv['on'] and pv['size'] == [768, 1024] and abs(pv['ratio'] - 0.75) < 0.02 and near(pv['corner'], (220, 30, 30, 255)), pv)
    check('nothing has been sent', sent == [])
    press(pg, '#model-save-btn'); pg.wait_for_function(f'({PICS}).length === 1', timeout=15000); time.sleep(1.2)
    pic = picture(pg); shot(pg, 'added')
    check('added: named after the file, above the floor, opens large', pic['name'] == 'IMG_2041' and pic['opens'] and abs(pic['at'][1] - 1.15) < 0.01, pic)
    check('neither the place nor the phone went with it', len(sent) == 1 and b'SecretPhoneMaker' not in sent[0] and b'Exif' not in sent[0], len(sent))
    tex = pg.evaluate('window.__mb.textureBudget.taken'); check('texture memory: the 1024 one only', tex == -(-768 * 1024 * 16 // 3), tex)

    # 3. a tap
    done_editing(pg); face(pg, 'IMG_2041'); shot(pg, 'facing')
    m = pg.evaluate(MARK, 'IMG_2041'); check('a framed-painting icon on it, big enough to see', len(m) == 1 and 12 <= m[0]["px"] <= 24, m)
    check('and it is really drawn', drawn(pg, 'IMG_2041') > 0.08, drawn(pg, 'IMG_2041')); (pg.touchscreen.tap if TOUCH else pg.mouse.click)(m[0]['x'] + m[0]['px'] * 0.3, m[0]['y']); check('a tap on its outer half opens the picture', bool(large(pg))); pg.keyboard.press('Escape'); time.sleep(0.3)
    if not TOUCH:
        TIP = "(() => { const t = document.getElementById('open-mark-tip'); return t.hidden ? null : t.textContent })()"
        pg.mouse.move(m[0]['x'] + 3, m[0]['y'] + 2); time.sleep(0.3); t = pg.evaluate(TIP); shot(pg, 'icon-hover'); pg.mouse.move(200, 500); time.sleep(0.3)
        check('the mouse over it says what it means, and away from it nothing', 'click to see it large' in (t or '') and pg.evaluate(TIP) is None, (t, pg.evaluate(TIP)))
    tap(pg, 'IMG_2041'); v = large(pg); shot(pg, 'large')
    check('a tap shows the large one, whole, filling the screen', v and v['shown'] and [v['w'], v['h']] == [1500, 2000] and v['inView'] and v['fills'] > 0.8 and abs(v['ratio'] - 0.75) < 0.01, v)
    check('its name and ✕; no mouse lock', v and v['name'] == 'IMG_2041' and v['x'] and not v['lock'], v)
    px = pg.evaluate(PIXELS, [[0.05, 0.05], [0.95, 0.05], [0.5, 0.9]]); check('upright, in its own colours', near(px[0], (220, 30, 30)) and near(px[1], (90, 130, 190)) and near(px[2], (70, 140, 70)), px)
    at = pg.evaluate('[...__ep().avatar.localNode.translation]')
    pg.keyboard.press('Escape'); time.sleep(0.4); check('Escape closes it', pg.evaluate(LARGE) is None)
    tap(pg, 'IMG_2041'); large(pg); url = pg.url; pg.go_back(); time.sleep(0.4)
    check('Back closes it, and stays in Atrium', pg.evaluate(LARGE) is None and pg.url == url and pg.evaluate('atriumClient.connected'))
    tap(pg, 'IMG_2041'); large(pg); press(pg, '#large-view-close'); check('✕ closes it', pg.evaluate(LARGE) is None)
    tap(pg, 'IMG_2041'); large(pg); (pg.touchscreen.tap if TOUCH else pg.mouse.click)(6, VIEW['viewport']['height'] - 6); time.sleep(0.4); check('so does a tap beside it', pg.evaluate(LARGE) is None)
    check('you haven’t moved', max(abs(x - y) for x, y in zip(at, pg.evaluate('[...__ep().avatar.localNode.translation]'))) < 0.01)
    if not TOUCH:
        pg.keyboard.press('m') if pg.evaluate("document.activeElement?.tagName") == 'CANVAS' else pg.evaluate("__ep().modes.togglePointerLock?.()"); time.sleep(0.2)
        locks = pg.evaluate('__ep().modes.usePointerLock'); tap(pg, 'IMG_2041'); v = large(pg)
        check('with mouse lock on, it opens and takes no lock', locks and v and v['shown'] and not v['lock'], (locks, v)); pg.keyboard.press('Escape'); time.sleep(0.3)
        pg.evaluate("__ep().modes.togglePointerLock?.()")

    # 4. from its halo; Opens large; Undo
    ring(pg, 'IMG_2041'); shot(pg, 'ring'); check('its ring has Picture', 'picture' in pg.evaluate(ITEMS), pg.evaluate(ITEMS))
    item(pg, 'picture'); shot(pg, 'ring-picture'); item(pg, 'view-large'); v = large(pg)
    check('View shows it, and the Edit a hold turned on ends', v and v['shown'] and not pg.evaluate('__ep().modes.edit'), (v, pg.evaluate('__ep().modes.edit'))); pg.keyboard.press('Escape'); time.sleep(0.4)
    ring(pg, 'IMG_2041'); item(pg, 'picture'); item(pg, 'opens-large'); time.sleep(0.4)
    pressed = pg.get_attribute('.ohalo-sub [data-id="opens-large"]', 'aria-pressed')
    check('Opens large: off, and the button says so', picture(pg)['opens'] is False and pressed == 'false', (picture(pg), pressed))
    done_editing(pg); tap(pg, 'IMG_2041'); check('then a tap does nothing, and there is no icon', pg.evaluate(LARGE) is None and pg.evaluate(MARK, 'IMG_2041') == [], pg.evaluate(MARK, 'IMG_2041'))
    pg.evaluate("document.getElementById('ep-undo').click()"); time.sleep(0.6); check('Undo turns it on again', picture(pg)['opens'] is True, picture(pg))
    tap(pg, 'IMG_2041'); v = large(pg); check('and a tap shows it', bool(v)); pg.keyboard.press('Escape'); time.sleep(0.3)

    # 5. Edit turned on by hand: a tap selects
    pg.evaluate("document.getElementById('edit-toggle-btn').click()"); time.sleep(0.4); tap(pg, 'IMG_2041')
    check('in Edit a tap selects it', pg.evaluate(LARGE) is None and pg.evaluate('__ep().selected?.name') == 'IMG_2041', pg.evaluate('__ep().selected?.name'))
    pg.evaluate("document.getElementById('ep-duplicate').click()"); time.sleep(1); ps = pg.evaluate(PICS)
    check('Duplicate makes a second picture', len(ps) == 2 and ps[1]['opens'] and ps[1]['url'] == ps[0]['url'], ps)
    pg.evaluate("document.getElementById('ep-undo').click()"); time.sleep(0.8); check('and Undo takes it away', len(pg.evaluate(PICS)) == 1)

    # 5b. his report from DEV: every icon gone after a while. Far away and back; then a phone takes its graphics memory back.
    done_editing(pg); far = "(z) => { const a = __ep().avatar.localNode; a.translation = [a.translation[0], a.translation[1], a.translation[2] + z] }"
    face(pg, 'IMG_2041'); pg.evaluate(far, 60); time.sleep(0.8); gone = pg.evaluate(MARK, 'IMG_2041'); pg.evaluate(far, -60); time.sleep(0.8)
    check('far away the icon goes; near again it is back', gone == [] and drawn(pg, 'IMG_2041') > 0.08, (gone, drawn(pg, 'IMG_2041')))
    try: br.new_browser_cdp_session().send('Browser.crashGpuProcess')
    except Exception: pass
    time.sleep(5); check('after the graphics process restarts it is still drawn', drawn(pg, 'IMG_2041') > 0.08, drawn(pg, 'IMG_2041')); shot(pg, 'after-restart')

    # 6. others: clear, thin, a colour profile, one of Your files
    add(pg, P['star.png']); done_editing(pg); face(pg, 'star'); shot(pg, 'star'); ring(pg, 'star'); item(pg, 'picture'); item(pg, 'view-large'); v = large(pg); shot(pg, 'star-large')
    px = pg.evaluate(PIXELS, [[0.02, 0.02], [0.5, 0.5]]); check('a clear picture stays clear', v['w'] == 1600 and px[0][3] == 0 and near(px[1], (255, 160, 20, 255)), (v, px)); pg.keyboard.press('Escape'); time.sleep(0.3)
    add(pg, P['swapped.jpg']); done_editing(pg); face(pg, 'swapped'); time.sleep(0.3); check('a picture added afterwards has its icon too', drawn(pg, 'swapped') > 0.08, drawn(pg, 'swapped')); tap(pg, 'swapped'); large(pg); px = pg.evaluate(PIXELS, [[0.5, 0.5]])[0]
    check('a colour profile is followed: its red is green', px[1] > 180 and px[0] < 120, px); pg.keyboard.press('Escape'); time.sleep(0.3)
    c = add(pg, P['thin.png']); check('a very thin one is taken', '6000 × 12' in c['status'], c)
    sent.clear(); pg.evaluate('window.__objectHalo_.close()'); open_card(pg); press(pg, '#model-stored-btn'); time.sleep(0.8); shot(pg, 'your-files')
    pg.locator('.sf-row', has_text='IMG_2041').locator('.sf-use').click(); pg.wait_for_function("document.getElementById('model-status').textContent.includes('Picture')", timeout=15000); time.sleep(0.3)
    n0 = len(pg.evaluate(PICS)); press(pg, '#model-save-btn'); pg.wait_for_function(f'({PICS}).length === {n0 + 1}', timeout=15000)
    check('one of Your files is a picture again, and isn’t sent again', picture(pg)['opens'] and sent == [], picture(pg)); time.sleep(0.6)
    copy = picture(pg); pg.evaluate("([n, at]) => atriumClient.sendField(n, 'translation', at)", [copy['name'], [0, copy['at'][1], 20]]); time.sleep(0.6)   # out of the way

    # 7. a behaviour wins
    pg.evaluate("""async (b) => { const m = await import('@atrium/behaviors/templates'), n = atriumClient.som.getNodeByName(b), own = n.extras.atrium.objectId
      atriumClient.sendField(b, 'extras.atrium.behavior', m.templateGraph('select-visibility', { target: own, action: 'hide' }, { ownId: own })) }""", 'swapped'); time.sleep(1.2)
    done_editing(pg); face(pg, 'swapped'); check('no icon where a tap does something else', pg.evaluate(MARK, 'swapped') == [], pg.evaluate(MARK, 'swapped')); tap(pg, 'swapped'); time.sleep(0.8)
    check('a picture that does something when tapped does that', pg.evaluate(LARGE) is None and pg.evaluate("atriumClient.som.getNodeByName('swapped').visible") is False)
    pg.evaluate("atriumClient.setNodeVisible?.('swapped', true)"); time.sleep(1.2)

    # 8. a reload, then a guest with the owner gone
    pg.reload(); pg.wait_for_function('window.atriumClient && window.__mb', timeout=30000); time.sleep(1.5)
    if pg.evaluate('atriumClient.wsUrl') != WORLD or not pg.evaluate('atriumClient.connected'): enter(pg)
    pg.wait_for_function(READY, timeout=15000); check('after a reload they are still there', len(pg.evaluate(PICS)) == n0 + 1); errs = pg.errs; time.sleep(6); pg.close()
    gc = br.new_context(ignore_https_errors=True, **VIEW); g = tab(gc); enter(g); g.wait_for_function(READY, timeout=15000)
    g.evaluate("(() => { const a = __ep().avatar.localNode; a.translation = [30, a.translation[1], 30] })()"); face(g, 'IMG_2041'); tap(g, 'IMG_2041'); v = large(g); shot(g, 'guest')
    check('a guest, with the owner away, sees it large', v and v['shown'] and v['w'] == 1500, v); g.keyboard.press('Escape'); time.sleep(0.4)
    ring(g, 'IMG_2041'); it = g.evaluate(ITEMS); shot(g, 'guest-ring'); check('and has View in its halo, not Opens large', 'view-large' in it and 'opens-large' not in it and 'picture' not in it, it)
    item(g, 'view-large'); check('which works', bool(large(g))); g.keyboard.press('Escape')
    r = g.evaluate("""() => new Promise((res) => { atriumClient.on('edit:rejected', (e) => res(e.code)); setTimeout(() => res('no answer'), 3000); try { atriumClient.sendField('IMG_2041', 'extras.atrium.picture.opens', false) } catch (e) { res(e.message) } })""")
    check('a guest can’t change it', r == 'PERMISSION_DENIED', r)
    check('no page errors', not errs and not g.errs, (errs, g.errs)); br.close()
print(f"{SIZE}: {'ALL PASS' if not fails else 'FAILED: ' + '; '.join(fails)}")
