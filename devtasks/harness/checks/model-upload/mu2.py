# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
#
# model-upload, part 2 (PREBRIEF-model-upload.md §10): zips, smaller models, Your files. Runs as mu1.py does.
# The big one stands in for the operator's dog: a .gltf zip, about 476,000 points, two 2048 textures, over 30 MB.
import io, json, os, zipfile
import numpy as np
from PIL import Image
_mu1 = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'mu1.py')
exec(compile(open(_mu1).read().split('\nwith sync_playwright()')[0], _mu1, 'exec'))

def ball(path, rows, cols, side):
    """A bumpy ball as a zipped .gltf with a .bin and two PNGs, one with see-through parts."""
    v, u = np.meshgrid(np.linspace(0, 1, rows), np.linspace(0, 1, cols), indexing='ij')
    n = np.stack([np.sin(v * np.pi) * np.cos(u * 2 * np.pi), np.cos(v * np.pi), np.sin(v * np.pi) * np.sin(u * 2 * np.pi)], -1).reshape(-1, 3).astype('<f4')
    p = (n * (1 + 0.05 * np.sin(v * 40) * np.cos(u * 60)).reshape(-1, 1)).astype('<f4'); t = np.stack([u, v], -1).reshape(-1, 2).astype('<f4')
    i = (np.arange(rows - 1)[:, None] * cols + np.arange(cols - 1)).reshape(-1)
    f = np.stack([i, i + 1, i + cols, i + 1, i + cols + 1, i + cols], -1).reshape(-1).astype('<u4')
    data = [p.tobytes(), n.tobytes(), t.tobytes(), f.tobytes()]; views = []; at = 0
    for d in data: views.append({'buffer': 0, 'byteOffset': at, 'byteLength': len(d)}); at += len(d)
    N = len(p); acc = lambda k, ty, c=5126, **x: {'bufferView': k, 'componentType': c, 'count': len(f) if c == 5125 else N, 'type': ty, **x}
    y, x = np.mgrid[0:side, 0:side]
    skin = np.stack([(x // 64 + y // 64) % 2 * 200 + 30, x * 200 // side, y * 200 // side, np.where((x // 256 + y // 256) % 4 == 0, 0, 255)], -1).astype('u1')
    rough = np.random.default_rng(1).integers(90, 160, (side, side, 1), dtype='u1').repeat(3, 2)
    def png(a): b = io.BytesIO(); Image.fromarray(a).save(b, 'PNG'); return b.getvalue()
    g = {'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0}],
         'meshes': [{'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2}, 'indices': 3, 'material': 0}]}],
         'accessors': [acc(0, 'VEC3', min=p.min(0).tolist(), max=p.max(0).tolist()), acc(1, 'VEC3'), acc(2, 'VEC2'), acc(3, 'SCALAR', 5125)],
         'bufferViews': views, 'buffers': [{'uri': 'scene.bin', 'byteLength': at}],
         'materials': [{'alphaMode': 'MASK', 'pbrMetallicRoughness': {'metallicFactor': 0, 'baseColorTexture': {'index': 0}, 'metallicRoughnessTexture': {'index': 1}}}],
         'textures': [{'source': 0}, {'source': 1}], 'images': [{'uri': 'textures/skin%20one.png'}, {'uri': 'textures/rough.png'}]}
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('model/scene.gltf', json.dumps(g)); z.writestr('model/scene.bin', b''.join(data))
        z.writestr('model/textures/skin one.png', png(skin)); z.writestr('model/textures/rough.png', png(rough)); z.writestr('model/license.txt', 'free')

DOG = f'{ROOT}/Big dog.zip'; SMALL = f'{ROOT}/small.zip'
if not os.path.exists(DOG): ball(DOG, 690, 690, 2048)
if not os.path.exists(SMALL): ball(SMALL, 40, 40, 2048)
ROWS = "[...document.querySelectorAll('#model-stored .sf-row')].map(r => r.textContent)"
BUDGET = "window.__mb.textureBudget.taken / 1048576"
def settle_rows(pg, k): pg.wait_for_function("(k) => document.querySelectorAll('#model-stored .sf-row').length === k", arg=k, timeout=8000); time.sleep(0.2)

with sync_playwright() as p:
    br = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    ctx = br.new_context(ignore_https_errors=True, **VIEW)
    sp = ctx.new_page(); sp.goto(A + '/apps/client/local.html?connect=manual')
    sp.evaluate("""async ([u, pw]) => { const j = { method: 'POST', headers: { 'content-type': 'application/json' } }
      await fetch('/api/auth/register', { ...j, body: JSON.stringify({ username: u, password: pw }) })
      await fetch('/api/worlds', { ...j, body: JSON.stringify({ slug: 'shed', name: 'Shed' }) }) }""", [USER, PW]); sp.close()
    pg = tab(ctx); enter(pg)
    press(pg, '#halo-planet'); press(pg, '#halo-arc .halo-item[data-id="edit"]'); open_card(pg)

    # S-3: colour under see-through parts, through the browser's own picture maker
    import base64
    def remade(img, fmt, opts, **kw):
        b = io.BytesIO(); img.save(b, fmt, **kw)
        r = pg.evaluate("""async ([b64, type, opts]) => { const { browserPicture } = await import('/apps/client/src/model-shrink.js')
          const out = await browserPicture(Uint8Array.from(atob(b64), c => c.charCodeAt(0)), type, opts); if (!out) return null
          let s = ''; for (let i = 0; i < out.bytes.length; i += 8192) s += String.fromCharCode(...out.bytes.subarray(i, i + 8192)); return [out.mimeType, btoa(s)] }""", [base64.b64encode(b.getvalue()).decode(), f'image/{fmt.lower()}', opts])
        return r and (r[0], np.asarray(Image.open(io.BytesIO(base64.b64decode(r[1])))).astype(int))
    ga = np.zeros((2048, 2048, 4), 'u1'); ga[..., 0] = 200; ga[..., 1] = np.linspace(0, 255, 2048).astype('u1'); ga[..., 2] = 40; ga[:, 1024:, 3] = 255; ga[:512, :, 3] = 7
    want = ga.reshape(1024, 2, 1024, 2, 4).mean((1, 3))
    for fmt, kw in (('PNG', {}), ('WEBP', dict(lossless=True, exact=True))):
        got = remade(Image.fromarray(ga), fmt, {'side': 1024}, **kw)
        off = np.abs(got[1] - want).max() if got and got[1].shape == want.shape else 999
        check(f'{fmt}: made smaller, the colour under alpha 0 and 7 is kept', off <= 2, (got and got[0], off))
    check('and it is never made a JPEG', remade(Image.fromarray(ga), 'PNG', {'jpeg': True}) is None)
    solid = remade(Image.fromarray(ga[..., :3]), 'PNG', {'side': 1024})
    check('a solid one still comes out right', solid[1].shape[:2] == (1024, 1024) and np.abs(solid[1][..., :3] - want[..., :3]).max() <= 3, solid[1].shape)

    # a small zip: the box
    choose(pg, SMALL); c = pg.evaluate(CARD)
    check('a zip opens, and is checked', c['file'] == 'small.glb' and 'made smaller' in (c['status'] or '') and c['save'], c)
    box = "(() => { const r = document.getElementById('model-shrink-row'), b = document.getElementById('model-shrink-check'); return r.offsetWidth ? b.checked : null })()"
    check('the box for smaller textures shows, on; the card fits', pg.evaluate(box) is True and c['inView'] and not c['wide'], c); shot(pg, 'zip-small')
    less = pg.evaluate(BUDGET)
    press(pg, '#model-shrink-check')
    pg.wait_for_function("document.getElementById('model-status').textContent.startsWith('Loaded') && !document.getElementById('model-status').textContent.includes('smaller')", timeout=15000)
    c = pg.evaluate(CARD); check('turned off: full textures, still usable', pg.evaluate(box) is False and c['save'], c)
    print('    texture memory held, MB: smaller', round(less, 1), 'then with full ones too', round(pg.evaluate(BUDGET), 1))
    press(pg, '#model-shrink-check'); pg.wait_for_function("document.getElementById('model-status').textContent.includes('smaller')", timeout=15000)

    # the dog
    size = sum(i.file_size for i in zipfile.ZipFile(DOG).infolist()) / 1048576
    t0 = time.time(); choose(pg, DOG)
    pg.wait_for_function("/^Loaded|MB/.test(document.getElementById('model-status').textContent + document.getElementById('model-form-error').textContent)", timeout=60000)
    c = pg.evaluate(CARD); print(f"    {size:.1f} MB unpacked, {time.time() - t0:.1f} s: {c['status']}")
    check('over 25 MB: made to fit', size > 30 and c['save'] and 'made smaller' in c['status'], c); shot(pg, 'dog-checked')
    press(pg, '#model-save-btn'); pg.wait_for_function(f'({MODELS}).length === 1', timeout=30000); time.sleep(1.5)
    check('added, named after the zip, and it shows', pg.evaluate(MODELS)[0]['name'] == 'Big dog' and pg.evaluate(READY), pg.evaluate(MODELS)); shot(pg, 'dog-added')
    got = pg.evaluate("""() => { let o = null; stage.scene.getObjectByName('Big dog').traverse(x => { if (x.isMesh && x.geometry.attributes.uv) o = x }); const a = o.geometry.attributes, m = o.material
      return { points: a.position.count, pos: a.position.array.constructor.name, normal: a.normal.array.constructor.name, map: m.map.image.width, rough: m.roughnessMap.image.width } }""")
    check('its points are whole; directions packed; textures 1024', got['pos'] == 'Float32Array' and got['normal'] == 'Int8Array' and got['map'] == 1024 and got['points'] == 690 * 690, got)

    # Your files
    pg.evaluate('window.__objectHalo_.close()'); open_card(pg); press(pg, '#model-stored-btn'); settle_rows(pg, 1)
    r = pg.evaluate(ROWS); c = pg.evaluate(CARD)
    check('Your files lists it', 'Big dog.glb' in r[0] and c['inView'] and not c['wide'], (r, c)); shot(pg, 'your-files')
    pg.reqs.clear(); press(pg, '#model-stored .sf-use')
    pg.wait_for_function("document.getElementById('model-status').textContent.startsWith('Loaded')", timeout=30000)
    press(pg, '#model-save-btn'); pg.wait_for_function(f'({MODELS}).length === 2', timeout=15000); time.sleep(0.6)
    check('Use adds it again without sending it', not [q for q in pg.reqs if q[0] == 'POST'], pg.reqs)
    pg.evaluate('window.__objectHalo_.close()'); open_card(pg); press(pg, '#model-stored-btn'); settle_rows(pg, 1)
    press(pg, '#model-stored .sf-delete'); pg.wait_for_selector('#model-stored .sf-yes', timeout=8000); time.sleep(0.2)
    q = pg.text_content('#model-stored .sf-ask'); c = pg.evaluate(CARD)
    check('Delete asks, and says where it is used', 'Still used in Shed. It will be deleted from there.' in q and 'other people' in q and c['inView'] and not c['wide'], (q, c)); print('   ', q); shot(pg, 'delete-asks')
    url = pg.evaluate(MODELS)[0]['url']; others = pg.evaluate("atriumClient.som.nodes.filter(n => !n.extras?.atrium?.model).length")
    press(pg, '#model-stored .sf-no'); check('Keep keeps it', len(pg.evaluate(ROWS)) == 1)
    press(pg, '#model-stored .sf-delete'); pg.wait_for_selector('#model-stored .sf-yes', timeout=8000); press(pg, '#model-stored .sf-yes')
    pg.wait_for_function("document.getElementById('model-stored').textContent.includes('Nothing uploaded')", timeout=8000)
    check('Delete deletes it on the server', pg.evaluate("(u) => fetch(u, { cache: 'reload' }).then(r => r.status)", url) == 404)
    time.sleep(0.4)
    check('and both its objects are gone from the world, nothing else', pg.evaluate(MODELS) == [] and pg.evaluate("atriumClient.som.nodes.filter(n => !n.extras?.atrium?.model).length") == others and pg.evaluate('window.__mb.instances.size') == 0, pg.evaluate(MODELS)); shot(pg, 'deleted')
    check('still connected and editing', pg.evaluate('atriumClient.connected && __ep().modes.edit'))
    check('no page errors', not pg.errs, pg.errs)
    br.close()
print(f'\n{SIZE}: {len(fails)} failed'); sys.exit(1 if fails else 0)
