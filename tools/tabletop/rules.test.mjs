// The tabletop rules' tests, headless, and two simulated crews. Run: node --test tools/tabletop/rules.test.mjs
// The crews measure the one thing the design rests on: a crew that passes on what its consoles show beats one that
// does not. Print the numbers with: node tools/tabletop/rules.test.mjs --report
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const T = createRequire(import.meta.url)('../../docs/mockups/lib/tabletop-rules.js');
const at = p => JSON.parse(readFileSync(new URL('../../data/tabletop/' + p, import.meta.url)));
const R = at('rules.json');
const ship = at('ship.json');
R.section = Object.fromEntries(ship.rooms.map(r => [r.id, r.section]));
const does = (s, st, k, v) => assert.equal(T.apply(R, s, st, { k, v }), '', `${st} ${k} ${JSON.stringify(v)}`);

/** One round of a crew. talk: each station acts on what the others can see. */
function crew(s, talk) {
  const V0 = T.view(R, s), go = (st, k, v) => T.apply(R, s, st, { k, v });
  const hot = s.heat >= 7;
  go('engineering', 'output', hot ? 1 : 3);
  if (hot) go('engineering', 'vent', true);
  for (const k of T.SYSTEMS) go('engineering', 'power', { sys: k, n: 0 });
  const want = { life: 1, sensors: 2, weapons: 3, shields: 1, engines: 1 };
  for (const k of ['life', 'sensors', 'weapons', 'shields', 'engines', 'weapons', 'shields']) go('engineering', 'power', { sys: k, n: Math.min(4, s.power[k] + (s.power[k] ? 1 : want[k])) });
  go('sensors', 'freq', s.freq); go('sensors', 'phase', s.phase); // the officer can tune by eye either way
  if (s.foe.hull <= R.raider.surrender_hull) go('sensors', 'hail', true);
  const V = T.view(R, s);
  if (talk && V.showFreq) go('weapons', 'wfreq', s.freq);
  if (talk && V.showBands) { s.bands.forEach((n, i) => go('science', 'drum', { i, n })); go('science', 'solve', true); go('weapons', 'aim', T.AIMS.indexOf(s.weak)); }
  // helm: talking, turns to keep a beam on it; alone, flies at the last place it saw
  const b = (T.bearing(s.ship, s.foe) - s.ship.dir + 6) % 6;
  go('helm', 'turn', b === 0 ? 0 : b <= 3 ? 1 : -1); go('helm', 'throttle', V.range > 3 ? 1 : 0);
  const after = T.SYSTEMS && ((b - (b === 0 ? 0 : b <= 3 ? 1 : -1)) + 6) % 6, side = ['fore', 'stbd', 'stbd', 'aft', 'port', 'port'][after];
  go('weapons', 'bank', talk && side !== 'aft' ? side : 'fore');
  if (s.loaded && (!talk || side === 'fore')) go('weapons', 'torpedo', true);
  for (const k of ['fore', 'port', 'stbd', 'aft']) go('shields', k, 0);
  const pool = T.view(R, s).pool;
  if (talk) go('shields', side, Math.min(R.shield_max, pool)); else for (const k of ['fore', 'port', 'stbd', 'aft']) go('shields', k, Math.floor(pool / 4));
  // teams: fix what is broken, else load and boost
  const jobs = Object.keys(s.damage).sort();
  for (const t of ['r1', 'r2', 'r3']) {
    const room = s.teams[t].stress >= 2 ? 'kitchen' : jobs.shift() || { r1: 'torpedo', r2: 'warpcore', r3: 'environment' }[t];
    go('repair', 'team', { team: t, room }); if (s.damage[room]) go('repair', 'fixed', room);
  }
  const bd = Object.keys(s.boarders).sort();
  go('security', 'team', { team: 's1', room: talk ? bd[0] || 'armory' : 'armory' }); go('security', 'team', { team: 's2', room: talk ? bd[1] || bd[0] || 'recreation' : 'bridge' });
  T.resolve(R, s); void V0;
}
function play(seed, talk) { const s = T.newGame(R, seed); while (!s.over) crew(s, talk); return s; }
function tally(talk, n = 1500) { const o = { won: 0, lost: 0, draw: 0, rounds: 0, hull: 0 }; for (let i = 0; i < n; i++) { const s = play(i * 7919 + 13, talk); o[s.over]++; o.rounds += s.round; o.hull += s.hull; } return { won: o.won / n, lost: o.lost / n, draw: o.draw / n, rounds: +(o.rounds / n).toFixed(1), hull: +(o.hull / n).toFixed(1) }; }

if (process.argv.includes('--report')) {
  const h = process.argv.indexOf('--raider');
  if (h > 0) Object.assign(R.raider, JSON.parse(process.argv[h + 1]));
  console.log(JSON.stringify({ talking: tally(true, 800), silent: tally(false, 800) }));
}
else {
  test('a game replays exactly from its seed', () => assert.deepEqual(play(42, true), play(42, true)));
  test('a crew that talks wins far more often than a silent one', () => {
    const a = tally(true, 600), b = tally(false, 600);
    assert.ok(a.won > 0.6 && a.won < 0.95, `talking crews won ${a.won}`); assert.ok(b.won < a.won - 0.3, `silent crews won ${b.won}`);
  });
  test('a station cannot work another station\'s controls', () => { const s = T.newGame(R, 1), b = JSON.stringify(s); assert.notEqual(T.apply(R, s, 'helm', { k: 'freq', v: 2 }), ''); assert.equal(JSON.stringify(s), b); });
  test('a bad number changes nothing', () => { const s = T.newGame(R, 1), b = JSON.stringify(s); for (const v of [NaN, -1, 99, 1.5, '2', null]) assert.notEqual(T.apply(R, s, 'sensors', { k: 'freq', v }), ''); assert.equal(JSON.stringify(s), b); });
  test('power handed out never passes what the core supplies', () => { const s = T.newGame(R, 3); does(s, 'engineering', 'output', 0); const V = T.view(R, s); assert.ok(V.used <= V.supply); assert.notEqual(T.apply(R, s, 'engineering', { k: 'power', v: { sys: 'weapons', n: 4 } }) && T.view(R, s).reserve < 0, true); });
  test('taking power from shields takes their charge too', () => { const s = T.newGame(R, 3); does(s, 'engineering', 'power', { sys: 'shields', n: 0 }); assert.equal(s.set.fore + s.set.port + s.set.stbd + s.set.aft, 0); });
  test('the sensors officer sees nothing until the scope is tuned', () => { const s = T.newGame(R, 9); s.freq = 5; assert.equal(T.view(R, s).showFreq, false); does(s, 'sensors', 'freq', 5); does(s, 'sensors', 'phase', s.phase); assert.equal(T.view(R, s).showFreq, true); });
  test('a matching beam frequency adds faces that hit', () => { const s = T.newGame(R, 9); s.freq = 5; does(s, 'weapons', 'wfreq', 5); const a = T.view(R, s).shot.faces; does(s, 'weapons', 'wfreq', 1); assert.ok(a > T.view(R, s).shot.faces); });
  test('a boarding party needs power, a team in the transporter and a shield window', () => {
    const s = T.newGame(R, 5); assert.notEqual(T.apply(R, s, 'security', { k: 'party', v: true }), '');
    does(s, 'engineering', 'power', { sys: 'weapons', n: 0 }); does(s, 'engineering', 'power', { sys: 'transporter', n: 2 }); does(s, 'security', 'team', { team: 's1', room: 'transporter' });
    does(s, 'security', 'party', true); does(s, 'shields', 'window', true); T.resolve(R, s); assert.equal(s.foe.stunned, 1);
  });
  test('a team moves once a round, and may change its mind', () => { const s = T.newGame(R, 5); does(s, 'repair', 'team', { team: 'r1', room: 'torpedo' }); does(s, 'repair', 'team', { team: 'r1', room: 'medical' }); assert.equal(s.moved.r1, 'warpcore'); does(s, 'repair', 'team', { team: 'r1', room: 'warpcore' }); assert.equal(s.moved.r1, undefined); });
  test('bearings match the six directions', () => T.DIRS.forEach((d, i) => assert.equal(T.bearing({ q: 0, r: 0 }, { q: d[0] * 2, r: d[1] * 2 }), i)));
  test('every room has a rule and every rule a room', () => assert.deepEqual(Object.keys(R.rooms).sort(), ship.rooms.map(r => r.id).sort()));
}
