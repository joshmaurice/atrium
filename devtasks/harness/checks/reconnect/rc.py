# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
#
# reconnect round browser checks (devtasks/PREBRIEF-reconnect.md), on server.mjs:
#   HARNESS_ROOT=/tmp/ah python3 devtasks/harness/checks/reconnect/rc.py [phone|desktop]
# Real drops on a real page: the socket closed under the page, a hidden page,
# the network off and on, a connection that only looks alive, a wake from
# sleep, a deliberate Disconnect, and a reload that resumes the world.
import os, sys, time, random
from playwright.sync_api import sync_playwright

ROOT = os.environ.get('HARNESS_ROOT', '/tmp/atrium-harness')
A = 'https://127.0.0.1:8443'
SIZE = sys.argv[1] if len(sys.argv) > 1 else 'desktop'
SHOTS = f'{ROOT}/shots/reconnect'
os.makedirs(SHOTS, exist_ok=True)
VIEW = {
    'phone': dict(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True),
    'desktop': dict(viewport={'width': 1280, 'height': 800}, device_scale_factor=1),
}[SIZE]
fails = []

def check(label, ok, seen=''):
    print(f"  {'PASS' if ok else 'FAIL'}  [{SIZE}] {label}" + ('' if ok else f'   (saw: {seen})'))
    if not ok: fails.append(label)

def wait(pg, js, timeout=10):
    end = time.time() + timeout
    while time.time() < end:
        if pg.evaluate(js): return True
        time.sleep(0.1)
    return False

CONNECTED = 'window.atriumClient.connected === true && !!stage.avatar.localNode'
STATE = 'window.__reconnect.state'
POSE = "(() => { const n = stage.avatar.localNode; return n ? { t: [...n.translation], yaw: stage.nav.yaw } : null })()"
COLOUR = "(() => { const n = stage.avatar.localNode; return n?._node?.getMesh()?.listPrimitives()[0]?.getMaterial()?.getBaseColorFactor() ?? null })()"
# a drop under the page: the socket closes without disconnect() (as a keepalive, a restart or the network would)
DROP = "() => { window.atriumClient._ws.close(4000, 'test drop') }"
HIDE = """(h) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => h ? 'hidden' : 'visible' })
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')) }"""

with sync_playwright() as p:
    br = p.chromium.launch()
    ctx = br.new_context(ignore_https_errors=True, **VIEW)
    pg = ctx.new_page()
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(f'{A}/apps/client/local.html?connect=manual')
    pg.wait_for_function('window.atriumClient && window.stage && window.__reconnect', timeout=30000)
    key = f'sp{random.randint(0, 1 << 30)}'
    W = f'wss://127.0.0.1:8443/w/{key}'
    pg.evaluate("(u) => { const i = document.getElementById('wsUrl'); i.value = u; document.getElementById('connectBtn').click() }", W)
    check('connected', wait(pg, CONNECTED, 30))
    time.sleep(1.5)
    pg.add_style_tag(content='#auth-notice { display: none !important; }')

    # stand somewhere, facing somewhere, and let the pose be saved (every 2 s)
    pg.evaluate("() => { stage.avatar.localNode.translation = [3, stage.avatar.localNode.translation[1], -4]; stage.nav.yaw = 1.0 }")
    time.sleep(2.6)
    colour0 = pg.evaluate(COLOUR)
    mem = pg.evaluate("JSON.parse(sessionStorage.getItem('atrium.reconnect'))")
    check('RC5a: the tab remembers the world and the pose', bool(mem) and mem['url'] == W and abs(mem['pose']['translation'][0] - 3) < 0.01, mem)

    # 1. a drop under the page: back in about a second, same world, same place, same colour
    pg.evaluate(DROP)
    time.sleep(0.3)
    check('RC1: a drop starts reconnecting', pg.evaluate(STATE) in ('waiting', 'trying'), pg.evaluate(STATE))
    BAR = "(() => { const b = document.getElementById('reconnect-bar'); return b.hidden ? null : b.textContent })()"
    check('RC-L5: "Reconnecting…" with Stop while it tries', pg.evaluate(BAR) == 'Reconnecting…Stop', pg.evaluate(BAR))
    pg.screenshot(path=f'{SHOTS}/{SIZE}-01-reconnecting.png')
    t0 = time.time()
    ok = wait(pg, CONNECTED + ' && window.__reconnect.state === "idle"', 10)
    check(f'RC1: back in, after {time.time() - t0:.1f} s', ok)
    check('RC1: the same world', pg.evaluate('atriumClient.wsUrl') == W, pg.evaluate('atriumClient.wsUrl'))
    time.sleep(0.5)
    pose = pg.evaluate(POSE)
    check('RC-L3: where you stood', pose and abs(pose['t'][0] - 3) < 0.05 and abs(pose['t'][2] + 4) < 0.05, pose)
    check('RC-L3: facing the same way', pose and abs(pose['yaw'] - 1.0) < 0.01, pose)
    check('RC-L4: the same colour', pg.evaluate(COLOUR) == colour0, (colour0, pg.evaluate(COLOUR)))
    check('the bar goes once back in', pg.evaluate(BAR) is None, pg.evaluate(BAR))

    # 2. hidden: no tries; back in view: at once
    pg.evaluate(HIDE, True)
    pg.evaluate(DROP)
    time.sleep(4)
    check('RC2: hidden, no tries', not pg.evaluate('atriumClient.connected') and pg.evaluate(STATE) == 'paused', pg.evaluate(STATE))
    pg.evaluate(HIDE, False)
    t0 = time.time()
    check(f'RC2: back in view, back in ({time.time() - t0:.1f} s)', wait(pg, CONNECTED, 6))

    # 3. the network off and on
    wait(pg, CONNECTED + ' && window.__reconnect.state === "idle"', 6)
    time.sleep(1)
    ctx.set_offline(True)
    time.sleep(0.5)
    if pg.evaluate('atriumClient.connected'):
        pg.evaluate(DROP)
    time.sleep(3)
    check('RC2: offline, waiting', not pg.evaluate('atriumClient.connected') and pg.evaluate(STATE) in ('paused', 'waiting', 'trying'), pg.evaluate(STATE))
    ctx.set_offline(False)
    check('RC2: online again, back in', wait(pg, CONNECTED, 8))

    # 4. a connection that only looks alive (the probe fails) on a return to view
    time.sleep(1)
    sid = pg.evaluate('atriumClient.sessionId ?? atriumClient._sessionId')
    pg.evaluate("() => { window.__realProbe = atriumClient.probe.bind(atriumClient); atriumClient.probe = () => Promise.resolve(false) }")
    pg.evaluate(HIDE, True); pg.evaluate(HIDE, False)
    ok = wait(pg, f"{CONNECTED} && (atriumClient.sessionId ?? atriumClient._sessionId) !== '{sid}'", 8)
    check('RC3: a dead-looking connection is replaced by a new one', ok)
    pg.evaluate("() => { atriumClient.probe = window.__realProbe }")
    pg.evaluate(HIDE, True); pg.evaluate(HIDE, False)
    time.sleep(1.5)
    check('RC3: a live one is left alone', pg.evaluate('atriumClient.connected') and pg.evaluate(STATE) == 'idle')

    # 5. a wake from sleep: the tick comes late
    time.sleep(1)
    sid = pg.evaluate('atriumClient.sessionId ?? atriumClient._sessionId')
    pg.evaluate("""() => { const real = Date.now; window.__realDateNow = real; let skew = 0
      Date.now = () => real() + skew; window.__sleep = (ms) => { skew += ms }
      atriumClient.probe = () => Promise.resolve(false) }""")
    pg.evaluate('window.__sleep(30000)')
    ok = wait(pg, f"{CONNECTED} && (atriumClient.sessionId ?? atriumClient._sessionId) !== '{sid}'", 8)
    check('a wake (a late tick) checks the connection', ok)
    pg.evaluate("() => { atriumClient.probe = window.__realProbe }")

    # 5b. M-2 (fresh check): a Connect elsewhere that fails is not a drop of the world you left
    pg.evaluate("() => { Date.now = window.__realDateNow }")
    time.sleep(1)
    pg.evaluate("() => { const i = document.getElementById('wsUrl'); i.value = 'wss://127.0.0.1:9/w/nowhere'; document.getElementById('connectBtn').click() }")
    time.sleep(5)
    check('M-2: a failed Connect elsewhere makes no try at the world you left',
          not pg.evaluate('atriumClient.connected') and pg.evaluate(STATE) == 'idle' and pg.evaluate(BAR) is None, (pg.evaluate(STATE), pg.evaluate(BAR)))
    pg.evaluate("(u) => { const i = document.getElementById('wsUrl'); i.value = u; document.getElementById('connectBtn').click() }", W)
    wait(pg, CONNECTED, 20)

    # 5c. N-3 (fresh check): Stop ends the tries
    time.sleep(1)
    pg.evaluate(DROP)
    time.sleep(0.15)
    bar = pg.evaluate(BAR)
    pg.click('#reconnect-bar .rc-btn')
    time.sleep(4)
    check('N-3: Stop ends the tries', bar == 'Reconnecting…Stop' and pg.evaluate(STATE) == 'idle'
          and not pg.evaluate('atriumClient.connected') and pg.evaluate(BAR) is None, (bar, pg.evaluate(STATE), pg.evaluate('atriumClient.connected')))
    pg.evaluate("(u) => { const i = document.getElementById('wsUrl'); i.value = u; document.getElementById('connectBtn').click() }", W)
    wait(pg, CONNECTED, 20)

    # 6. a deliberate Disconnect: stays off, and forgets the world
    time.sleep(1)
    pg.evaluate("() => atriumClient.disconnect()")
    time.sleep(4)
    check('RC-L2: Disconnect stays disconnected', not pg.evaluate('atriumClient.connected') and pg.evaluate(STATE) == 'idle', pg.evaluate(STATE))
    check('RC-L2: and forgets the world', pg.evaluate("sessionStorage.getItem('atrium.reconnect')") is None)

    # 7. a reload resumes the remembered world (a phone that threw the page away)
    pg.evaluate("(u) => { const i = document.getElementById('wsUrl'); i.value = u; document.getElementById('connectBtn').click() }", W)
    wait(pg, CONNECTED, 20)
    time.sleep(1)
    pg.evaluate("() => { stage.avatar.localNode.translation = [-2, stage.avatar.localNode.translation[1], 5]; stage.nav.yaw = -0.7 }")
    time.sleep(2.6)
    colour1 = pg.evaluate(COLOUR)
    pg.goto(f'{A}/apps/client/local.html')   # no ?connect=manual: the load-time start
    pg.wait_for_function('window.atriumClient && window.stage && window.__reconnect', timeout=30000)
    ok = wait(pg, CONNECTED, 20)
    check('RC5a: a reload goes back to the remembered world', ok and pg.evaluate('atriumClient.wsUrl') == W, pg.evaluate('atriumClient.wsUrl'))
    time.sleep(0.8)
    pose = pg.evaluate(POSE)
    check('RC5a: where you stood, facing the same way', pose and abs(pose['t'][0] + 2) < 0.05 and abs(pose['t'][2] - 5) < 0.05 and abs(pose['yaw'] + 0.7) < 0.01, pose)
    check('RC-L4: the same colour after a reload', pg.evaluate(COLOUR) == colour1, (colour1, pg.evaluate(COLOUR)))

    check('no page errors', not errors, errors[:3])
    br.close()

print(f"\n{SIZE}: {'ALL PASS' if not fails else f'{len(fails)} FAIL: ' + '; '.join(fails)}")
