/* Drive the bridge-room mockup as a bridge crew does: several screens at once, real pointer and key events, then what the
 * simulation holds. First across separate browsers through lan.mjs (as phones and a TV would be), then between windows of
 * one browser from the file itself; then every bench finished from its card, and nothing spilling sideways on a phone.
 * Run: node tools/bridge-room/play_check.cjs */
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const { spawn } = require('child_process');
const assert = require('assert/strict');
(async () => {
  const PORT = 8391, lan = spawn('node', [path.join(__dirname, 'lan.mjs'), PORT], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => lan.kill()); process.on('SIGTERM', () => process.exit(1));
  process.on('unhandledRejection', e => { console.error(e); process.exit(1); });
  await new Promise(r => lan.stdout.once('data', r));
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errs = [], ok = n => console.log('ok', n);
  const cache = path.resolve(__dirname, '../mockups/.cache');
  const open1 = async (ctx, url, size = { width: 1000, height: 640 }) => { const c = ctx || await b.newContext(), p = await c.newPage(); p.setDefaultTimeout(12000); await p.setViewportSize(size); p.on('pageerror', e => errs.push(e.message)); await p.route('https://cdn.jsdelivr.net/npm/**', r => { const f = path.join(cache, r.request().url().split('/npm/')[1]); return fs.existsSync(f) ? r.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(f) }) : r.continue(); }); await p.goto(url); await p.waitForFunction(() => window.MOCKUP_READY); return p; };
  const at = (p, l) => p.locator(`#console .hit[aria-label^="${l}"]`), st = (p, f) => p.evaluate(f), until = (p, f, a) => p.waitForFunction(f, a, { timeout: 15000 });
  const net = `http://localhost:${PORT}/#`;

  // a TV, a main screen and four stations, each its own browser
  const tv = await open1(null, net + 'tv', { width: 1280, height: 720 }); await until(tv, () => BRIDGE_ROOM.link.host);
  const [main, helm, sensors, weapons, repair] = await Promise.all(['main', 'helm', 'sensors', 'weapons', 'repair'].map(s => open1(null, net + s, s === 'main' ? { width: 480, height: 270 } : undefined)));
  await until(tv, () => BRIDGE_ROOM.link.screens().length === 5); ok('six screens on a network find each other, and the TV hosts');
  await tv.click('#go'); await until(helm, () => BRIDGE_ROOM.state.running && BRIDGE_ROOM.state.t > .5); ok('the TV starts the mission and it runs on every screen');
  await at(helm, 'Outside').click(); await until(main, () => document.getElementById('camName').textContent === 'Outside'); ok('helm changes what the main screen shows');
  await until(main, () => document.querySelector('#main3d canvas') && BRIDGE_ROOM.link.screens().length === 5);

  const r = await at(helm, 'Steer: arrow keys').boundingBox(), cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  await helm.mouse.move(cx, cy); await helm.mouse.down(); await helm.mouse.move(cx + r.width, cy, { steps: 4 }); await until(tv, () => BRIDGE_ROOM.state.set.x > .95);
  await until(tv, () => Math.abs(BRIDGE_ROOM.state.ship.q[1]) > .05); await helm.mouse.up(); await until(tv, () => BRIDGE_ROOM.state.set.x === 0); ok('the stick turns the ship and springs back');
  await helm.keyboard.press('w'); await until(tv, () => BRIDGE_ROOM.state.set.throttle > 1); ok('W opens the throttle');

  const want = await st(sensors, () => [BRIDGE_ROOM.state.freq, BRIDGE_ROOM.state.phase]);
  for (const [n, v] of [['Frequency', want[0]], ['Phase', want[1]]]) { await at(sensors, n).focus(); for (let i = 0; i < 8; i++) await sensors.keyboard.press('ArrowLeft'); for (let i = 0; i < v; i++) await sensors.keyboard.press('ArrowRight'); }
  await until(weapons, () => BridgeSim.view(BRIDGE_ROOM.R, BRIDGE_ROOM.state).tuned); ok('Sensors tunes, and every screen knows');
  await at(weapons, 'Call Sensors').click(); await sensors.locator('.half', { hasText: 'What is the shield frequency?' }).waitFor(); await at(sensors, 'Answer the call').click(); await until(weapons, () => !Object.keys(BRIDGE_ROOM.state.calls.sensors || {}).length); ok('a call reaches the other console and Answer clears it');

  await st(tv, () => { const s = BRIDGE_ROOM.state; s.damage = { torpedo: 1 }; s.fires = {}; s.boarders = {}; s.hull = 20; s.foe.stun = 60; });
  await until(repair, () => BRIDGE_ROOM.state.damage.torpedo); await repair.locator('.hit[data-job=torpedo]').click(); await until(repair, () => BridgeSim.crewIn(BRIDGE_ROOM.state, 'torpedo', 'repair').length > 0);
  await repair.locator('.hit[aria-label^="Start repair"]').click(); await repair.waitForSelector('.listen'); assert.equal(await repair.locator('.card').count(), 0);
  await sensors.click('#holdCard'); const marks = (await sensors.locator('.card svg text').allTextContents()).filter(t => /^\d+$/.test(t)).map(Number);
  await repair.locator('.bench [data-k=crank]').focus(); let h = 0;
  for (const m of marks) { for (; h < m; h++) await repair.keyboard.press('ArrowUp'); await repair.locator('.bench [data-k=lock]').click(); await repair.locator('.bench [data-k=crank]').focus(); }
  await until(tv, () => !BRIDGE_ROOM.state.damage.torpedo); ok('the card opens on another screen, and following it mends the room');

  const before = await st(helm, () => BRIDGE_ROOM.state.t); await tv.close();
  await until(helm, t => BRIDGE_ROOM.state.t > t + 1, before); const hosts = await Promise.all([main, helm, sensors, weapons, repair].map(p => st(p, () => BRIDGE_ROOM.link.host))); assert.equal(hosts.filter(Boolean).length, 1); ok('when the host closes, one other screen carries the mission on');
  for (const p of [main, helm, sensors, weapons, repair]) await p.context().close();

  // two windows of one browser, straight from the file
  const file = 'file://' + path.resolve(__dirname, '../../docs/mockups/bridge-room.html'), ctx = await b.newContext(), one = await open1(ctx, file + '#tv'); await until(one, () => BRIDGE_ROOM.link.host);
  const two = await open1(ctx, file + '#engineering'); await until(one, () => BRIDGE_ROOM.link.screens().includes('engineering')); await until(two, () => BRIDGE_ROOM.link.screens().includes('tv')); await two.waitForTimeout(300);
  await at(two, 'Engines: 2 power').click(); await until(one, () => BRIDGE_ROOM.state.power.engines === 2); ok('two windows of one browser share a bridge'); await ctx.close();

  // one device alone
  const page = await open1(null, file, { width: 1280, height: 780 }), S = f => page.evaluate(f), go = id => page.click(`nav [data-go=${id}]`);
  await until(page, () => BRIDGE_ROOM.link.host); await page.click('#go'); await until(page, () => BRIDGE_ROOM.state.t > .3); await go('weapons'); assert.ok(await page.isVisible('#tv') && await page.isVisible('#main3d') && await page.isVisible('#console')); ok('one screen can show the whole bridge'); await page.click('#go');

  // the other benches, each finished from what its card says (the two with only a picture are searched)
  await go('screens'); await page.click('#screens [data-go=benches]');
  const open = async id => { await page.click(`[data-try=${id}]`); };
  const done = async id => { assert.ok(await S(() => BRIDGE_ROOM.game.won()), id); ok(id + ' bench can be finished'); await page.click('#fix [data-close]'); };
  await open('patch');
  { const t = await page.locator('.card svg text').allTextContents(), c = await page.locator('.bench svg').boundingBox(), z = c.width / 640;
    for (let i = 0; i < 5; i++) { const j = +t[i * 2 + 1] - 1; await page.mouse.move(c.x + (88 + i * 116) * z, c.y + 120 * z); await page.mouse.down(); await page.mouse.move(c.x + (88 + j * 116) * z, c.y + 440 * z, { steps: 4 }); await page.mouse.up(); } }
  await done('patch');
  await open('bolts');
  { const t = (await page.locator('.card svg text').allTextContents()).map(Number); for (let n = 1; n <= 6; n++) for (let i = 0; i < 3; i++) await page.locator(`.bench [data-k=b${t.indexOf(n)}]`).click(); }
  await done('bolts');
  await open('fuse');
  { const rows = await page.locator('.card svg g').evaluateAll(gs => gs.map(g => ({ p: [...g.querySelectorAll('circle')].map(c => c.getAttribute('fill') !== 'none'), t: [...g.querySelectorAll('text')].map(x => x.textContent) })));
    for (let n = 0; n < 2; n++) { const lit = await page.locator('.bench svg > circle').evaluateAll(c => c.filter((_, i) => i % 2 === 0).slice(0, 4).map(x => x.getAttribute('fill') === '#ffc23a')); const row = rows.find(q => q.p.join() === lit.join()); await page.locator(`.bench [data-k=f${+row.t[0].slice(5) - 1}]`).click(); await page.locator(`.bench [aria-label="${row.t[1]} spare"]`).click(); } }
  await done('fuse');
  for (const [id, n, key] of [['valves', 9, 'w'], ['tune', 8, 'k']]) {
    await open(id);
    const found = await page.evaluate(([n, key]) => { const g = BRIDGE_ROOM.game, at = [0, 0, 0], set = (i, v) => { while (at[i] < v) { g.key(key + i, 1); at[i]++; } while (at[i] > v) { g.key(key + i, -1); at[i]--; } }; for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) for (let c = 0; c < n; c++) { set(0, a); set(1, b); set(2, c); if (g.won()) return true; } return false; }, [n, key]);
    assert.ok(found); await done(id);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  for (const id of ['screens', 'helm', 'engineering', 'repair']) { await go(id); assert.ok(await S(() => document.documentElement.scrollWidth <= innerWidth && document.getElementById('main').scrollWidth <= document.getElementById('main').clientWidth), id + ' spills sideways'); }
  ok('nothing spills sideways on a 390 px phone');
  assert.deepEqual(errs, []); await b.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
