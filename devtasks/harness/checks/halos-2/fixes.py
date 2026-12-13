# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
#
# halos-2 §6, the small fixes, on server.mjs:
#   HARNESS_ROOT=/tmp/ah python3 devtasks/harness/checks/halos-2/fixes.py
# 2. a file dropped while connected leaves the world and opens the file;
# 3. a failed Connect while in a world offers Go back, which goes back.
# (1, the padlock, needs accounts: by hand at DEV, or on signin-sync/authserver.mjs.)
import os, sys, time, random
from playwright.sync_api import sync_playwright
A = 'https://127.0.0.1:8443'
fails = []
def check(label, ok, seen=''):
    print(f"  {'PASS' if ok else 'FAIL'}  {label}" + ('' if ok else f'   (saw: {seen})'))
    if not ok: fails.append(label)
with sync_playwright() as p:
    br = p.chromium.launch()
    pg = br.new_context(ignore_https_errors=True, viewport={'width': 1280, 'height': 800}).new_page()
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(f'{A}/apps/client/local.html?connect=manual')
    pg.wait_for_function('window.atriumClient && window.stage', timeout=30000)
    def connect(url):
        pg.evaluate("(u) => { const i = document.getElementById('wsUrl'); i.value = u; document.getElementById('connectBtn').click() }", url)
    first = f'wss://127.0.0.1:8443/w/sp{random.randint(0, 1 << 30)}'
    connect(first)
    pg.wait_for_function('atriumClient.connected', timeout=30000); time.sleep(1)
    # 3. a failed Connect while connected
    connect('wss://127.0.0.1:9/w/nowhere')
    try:
        pg.wait_for_function("getComputedStyle(document.getElementById('tp-fail-panel')).display !== 'none'", timeout=15000)
        shown = True
    except Exception:
        shown = False
    check('§6.3: a failed Connect while in a world shows the failure panel', shown, pg.evaluate("[atriumClient.connected, document.getElementById('overlay')?.textContent]"))
    gb = pg.evaluate("(() => { const b = document.getElementById('tp-fail-goback'); return !!b && b.style.display !== 'none' })()")
    check('§6.3: …with Go back', gb)
    if gb:
        pg.click('#tp-fail-goback')
        pg.wait_for_function('atriumClient.connected', timeout=20000); time.sleep(0.5)
        check('§6.3: Go back returns to the world', pg.evaluate('atriumClient.connected'))
    # 2a. the fresh check's S-5: a file Atrium can't open leaves no one stranded
    pg.evaluate("""() => {
      const file = new File(['hello'], 'notes.txt', { type: 'text/plain' })
      const dt = new DataTransfer(); dt.items.add(file)
      document.getElementById('viewport').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }))
    }""")
    time.sleep(1.5)
    check('S-5: a dropped .txt keeps you in the world', pg.evaluate('atriumClient.connected'))
    # 2. a drop while connected
    pg.evaluate("""async () => {
      const text = await (await fetch('/tests/fixtures/space.gltf')).text()
      const file = new File([text], 'dropped-space.gltf', { type: 'model/gltf+json' })
      const dt = new DataTransfer(); dt.items.add(file)
      document.getElementById('viewport').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }))
    }""")
    time.sleep(3)
    st = pg.evaluate("[atriumClient.connected, document.getElementById('overlay')?.textContent ?? '', atriumClient.som?.nodes?.length ?? 0]")
    check('§6.2: the drop left the world', st[0] is False, st)
    check('§6.2: …and opened the file (its objects are here)', st[2] > 0 and 'failed' not in st[1].lower(), st)
    check('no page errors', not errors, errors[:3])
    br.close()
print('FAILS:', fails if fails else 'none')
sys.exit(1 if fails else 0)
