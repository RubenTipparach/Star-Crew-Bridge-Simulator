/* Drive the tabletop mockup as players do: real pointer and key events on the page, then what the rules hold.
 * Checks that consoles, calls, teams and rounds work through the screen, that every bench can be finished, and that
 * nothing spills sideways on a phone. Run: node tools/tabletop/play_check.cjs */
const { chromium } = require('playwright');
const path = require('path');
const assert = require('assert/strict');
(async () => {
  const b = await chromium.launch(), page = await b.newPage({ viewport: { width: 1280, height: 780 } }), errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, '../../docs/mockups/tabletop.html'));
  await page.waitForFunction(() => window.MOCKUP_READY);
  const S = f => page.evaluate(f), go = id => page.click(`nav [data-go=${id}]`), ok = n => console.log('ok', n);
  const hit = l => page.locator(`#console .hit[aria-label="${l}"]`);
  /** Tap a console point given in its half's own units. */
  const tap = async (half, x, y) => { const r = await page.locator('.half').nth(half).boundingBox(); await page.mouse.click(r.x + x / 640 * r.width, r.y + y / 720 * r.height); };

  await go('sensors');
  const want = await S(() => [TABLETOP.state.freq, TABLETOP.state.phase]);
  for (const [name, v] of [['Frequency', want[0]], ['Phase', want[1]]]) { await hit(name).focus(); for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowLeft'); for (let i = 0; i < v; i++) await page.keyboard.press('ArrowRight'); }
  assert.ok(await S(() => TabletopRules.view(TABLETOP.R, TABLETOP.state).tuned)); ok('the scope tunes by keyboard');

  await go('weapons');
  const a = (150 + 240 * want[0] / 7) * Math.PI / 180; await tap(1, 170 + Math.cos(a) * 92, 232 + Math.sin(a) * 92);
  assert.equal(await S(() => TABLETOP.state.set.wfreq), want[0]); ok('a knob turns to where it is tapped');
  await hit('Call Sensors').click(); await go('sensors');
  assert.match(await page.locator('.half').first().textContent(), /What is the shield frequency\?/); ok('a call arrives with its request');

  await go('helm'); const r = await page.locator('.half').nth(1).boundingBox(), k = r.width / 640;
  await page.mouse.move(r.x + 500 * k, r.y + 330 * k); await page.mouse.down(); await page.mouse.move(r.x + 500 * k, r.y + 140 * k, { steps: 5 }); await page.mouse.up();
  assert.equal(await S(() => TABLETOP.state.set.throttle), 3); ok('a slider drags');

  await go('engineering'); await hit('Engines: 2 power').click(); assert.equal(await S(() => TABLETOP.state.power.engines), 2); ok('a socket takes chips');
  await go('repair'); await hit('Torpedo launchers').click(); assert.equal(await S(() => TABLETOP.state.teams.r1.room), 'torpedo'); ok('a team goes to the room tapped');
  await go('table'); await page.click('#play'); assert.equal(await S(() => TABLETOP.state.round), 2); assert.equal(await S(() => TABLETOP.state.loaded), 1); ok('a round plays and the torpedo loads');

  // a break mended through the screen
  await S(() => { TABLETOP.state.damage.torpedo = 1; TABLETOP.state.boarders = {}; TABLETOP.refresh(); });
  await go('repair'); await page.locator('.hit[data-job=torpedo]').click(); await page.locator('.hit[aria-label^="Start repair"]').click();
  const marks = (await page.locator('.card svg text').allTextContents()).filter(t => /^\d+$/.test(t)).map(Number);
  await page.locator('.bench [data-k=crank]').focus(); let h = 0;
  for (const m of marks) { for (; h < m; h++) await page.keyboard.press('ArrowUp'); await page.locator('.bench [data-k=lock]').click(); await page.locator('.bench [data-k=crank]').focus(); }
  assert.ok(!(await S(() => TABLETOP.state.damage.torpedo))); ok('following the card mends the room'); await page.waitForSelector('#fix', { state: 'hidden' });

  // the other benches, each finished from what its card says (the two with only a picture are searched)
  await go('repairs');
  const open = async id => { await page.click(`[data-try=${id}]`); };
  const done = async id => { assert.ok(await S(() => TABLETOP.game.won()), id); ok(id + ' bench can be finished'); await page.click('#fix [data-close]'); };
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
    const found = await page.evaluate(([n, key]) => { const g = TABLETOP.game, at = [0, 0, 0], set = (i, v) => { while (at[i] < v) { g.key(key + i, 1); at[i]++; } while (at[i] > v) { g.key(key + i, -1); at[i]--; } }; for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) for (let c = 0; c < n; c++) { set(0, a); set(1, b); set(2, c); if (g.won()) return true; } return false; }, [n, key]);
    assert.ok(found); await done(id);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  for (const id of ['table', 'helm', 'engineering', 'repairs']) { await go(id); assert.ok(await S(() => document.documentElement.scrollWidth <= innerWidth && document.getElementById('main').scrollWidth <= document.getElementById('main').clientWidth), id + ' spills sideways'); }
  ok('nothing spills sideways on a 390 px phone');
  assert.deepEqual(errs, []); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
