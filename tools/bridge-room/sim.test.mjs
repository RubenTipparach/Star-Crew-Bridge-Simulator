// The bridge room simulation's tests, headless, and two simulated crews. Run: node --test tools/bridge-room/sim.test.mjs
// The crews measure what the design rests on: a crew that passes on what its consoles show beats one that does not.
// Both press the same controls at the same pace. Print the numbers with: node tools/bridge-room/sim.test.mjs --report
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const T = createRequire(import.meta.url)('../../docs/mockups/lib/bridge-room-sim.js');
const at = p => JSON.parse(readFileSync(new URL('../../data/bridge-room/' + p, import.meta.url)));
const R = at('rules.json'), ship = at('ship.json');
R.section = Object.fromEntries(ship.rooms.map(r => [r.id, r.section]));
R.at = Object.fromEntries(ship.rooms.map(r => [r.id, [0, 1].map(i => r.poly.reduce((a, p) => a + p[i], 0) / r.poly.length)]));
const does = (s, st, k, v) => assert.equal(T.apply(R, s, st, { k, v }), '', `${st} ${k} ${JSON.stringify(v)}`);
const game = (seed = 1) => { const s = T.newGame(R, seed); does(s, 'helm', 'start', true); return s; };
const run = (s, sec) => { for (let i = 0; i < Math.round(sec / R.step_s); i++) T.step(R, s); return s; };
/** A quiet sky: the raider far off and helpless, so one thing can be watched. */
const calm = s => { s.foe.stun = 1e6; s.foe.p = [0, 0, -1000]; s.foe.v = [0, 0, 0]; s.rocks = []; return s; };

/** What a crew does each second. know: what each station has been told, as a person would hold it; it goes stale. */
function crew(s, talk, know) {
  const go = (st, k, v) => T.apply(R, s, st, { k, v }), V = T.view(R, s), sec = Math.round(s.t);
  // engineering
  if (s.heat > 8) go('engineering', 'vent', true); else if (s.heat < 4) go('engineering', 'vent', false);
  go('engineering', 'output', s.heat > 7 ? 1 : 3);
  const want = { life: 1, sensors: 2, weapons: 3, shields: 2, engines: 1, transporter: 0 };
  for (const k of ['life', 'weapons', 'sensors', 'shields', 'engines']) if (s.power[k] < want[k]) go('engineering', 'power', { sys: k, n: s.power[k] + 1 });
  // sensors turn one knob one notch a second, by eye
  if (s.set.freq !== s.freq) go('sensors', 'freq', s.set.freq + Math.sign(s.freq - s.set.freq)); else if (s.set.phase !== s.phase) go('sensors', 'phase', s.set.phase + Math.sign(s.phase - s.set.phase));
  if (s.foe.hull <= R.raider.surrender_hull) go('sensors', 'hail', true);
  // telling someone takes about 4 s; the silent crew's weapons officer tries a frequency now and then
  if (talk) {
    if (V.tuned && know.f !== s.freq) { know.f = s.freq; know.at = sec + 4; }
    if (sec >= know.at && know.f >= 0) go('weapons', 'wfreq', know.f);
    if (V.showBands && !s.solved) { if (know.e !== s.epoch) { know.e = s.epoch; know.b = sec + 12; } if (sec >= know.b) { s.bands.forEach((n, i) => go('science', 'drum', { i, n })); go('science', 'solve', true); } }
    if (s.solved) go('weapons', 'aim', T.AIMS.indexOf(s.weak));
  } else if (sec % 15 === 0) go('weapons', 'wfreq', (s.set.wfreq + 3) % 8);
  // helm keeps the nose on the raider; the silent helm flies its own course and looks up every 20 s
  const d = V.local;
  if (talk || sec % 20 < 5) go('helm', 'steer', [Math.max(-1, Math.min(1, d[2] > 0 ? Math.sign(d[0]) || 1 : d[0] * 2.5)), Math.max(-1, Math.min(1, d[1] * 2.5))]); else go('helm', 'steer', [0.15, 0]);
  go('helm', 'throttle', V.range > 900 ? 3 : 1);
  for (const b of ['fore', 'port', 'stbd']) if (s.beam[b] > 0.95) go('weapons', 'fire', b);
  go('weapons', 'torpedo', true);
  // shields go to the side called out, or stay even
  if (talk) { for (const k of T.SIDES) if (k !== V.side) go('shields', k, 0); go('shields', V.side, Math.min(R.shield_max, V.pool)); } else for (const k of T.SIDES) go('shields', k, 1);
  // teams: both crews see their own board
  for (const t of ['r1', 'r2', 'r3']) {
    const u = s.teams[t]; if (u.go < 1 || s.bench && s.bench.room === u.room) continue;
    const taken = ['r1', 'r2', 'r3'].filter(o => o !== t).map(o => s.teams[o].room), job = [...Object.keys(s.fires), ...Object.keys(s.damage)].sort().find(k => !taken.includes(k) && !s.boarders[k]);
    if (u.stress >= 3) go('repair', 'team', { team: t, room: 'medical' }); else if (u.room === 'medical' && u.stress > 0.5) continue; else go('repair', 'team', { team: t, room: job || { r1: 'warpcore', r2: 'torpedo', r3: 'environment' }[t] });
  }
  const b = Object.keys(s.boarders).sort()[0]; for (const t of ['s1', 's2']) go('security', 'team', { team: t, room: s.teams[t].stress >= 3 ? 'medical' : b || (t === 's1' ? 'armory' : 'psych') });
  if (!s.bench) { const k = Object.keys(s.damage).sort().find(k => T.apply(R, s, 'repair', { k: 'bench', v: k }) === ''); if (k) know.fix = sec + 28; } else if (sec >= know.fix) go('repair', 'fixed', s.bench.room);
}
function mission(seed, talk) { const s = game(seed), know = { f: -1, at: 0, e: 0, b: 0, fix: 0 }; while (!s.over) { crew(s, talk, know); run(s, 1); } return s; }
function compare(n) { const out = {}; for (const talk of [true, false]) { const a = Array.from({ length: n }, (_, i) => mission(1000 + i, talk)), avg = f => +(a.reduce((x, s) => x + f(s), 0) / n).toFixed(2); out[talk ? 'talking' : 'silent'] = { won: avg(s => s.over === 'won'), lost: avg(s => s.over === 'lost'), slipped: avg(s => s.over === 'draw'), minutes: avg(s => s.t / 60), hull: avg(s => s.hull) }; } return out; }

if (process.argv.includes('--try')) { for (const [k, v] of Object.entries(JSON.parse(process.argv[process.argv.indexOf('--try') + 1]))) { const p = k.split('.'), o = p.length > 1 ? p.slice(0, -1).reduce((a, x) => a[x], R) : R; o[p[p.length - 1]] = v; } }
if (process.argv.includes('--report')) console.log(JSON.stringify(compare(200), null, 1)); else {
  test('nothing moves until the mission is started, and pausing stops it', () => { const s = T.newGame(R, 3); run(s, 5); assert.equal(s.t, 0); does(s, 'sensors', 'start', true); run(s, 5); assert.equal(s.t, 5); does(s, 'sensors', 'start', false); run(s, 5); assert.equal(s.t, 5); });
  test('the same seed and the same timed commands end in the same state', () => { assert.deepEqual(mission(5, true), mission(5, true)); });
  test('steering, rolling and thrusters move the ship on its own axes', () => {
    const s = calm(game()); does(s, 'helm', 'steer', [1, 0]); run(s, 2); assert.ok(T.rot(s.ship.q, [0, 0, -1])[0] > 0.3, 'stick right turns the nose to starboard');
    does(s, 'helm', 'steer', [0, 1]); run(s, 2); assert.ok(T.rot(s.ship.q, [0, 0, -1])[1] > 0.3, 'stick up lifts the nose');
    const q = calm(game()); does(q, 'helm', 'roll', 4); run(q, 1); assert.ok(T.rot(q.ship.q, [1, 0, 0])[1] < -0.3, 'rolling right drops the starboard side');
    const u = calm(game()); does(u, 'helm', 'throttle', 0); does(u, 'helm', 'thrust', [0, 1]); run(u, 3); assert.ok(u.ship.p[1] > 10 && Math.abs(u.ship.p[2]) < 5, 'thrusters lift the ship without moving it ahead');
  });
  test('the raider lies to starboard after the ship turns to port', () => { const s = calm(game()); assert.equal(T.sideOf(s.ship, s.foe), 'fore'); s.ship.q = [0, Math.SQRT1_2, 0, Math.SQRT1_2]; assert.equal(T.sideOf(s.ship, s.foe), 'stbd'); });
  test('a beam does what the dial promised', () => { const s = calm(game()); s.beam.fore = 1; s.set.wfreq = s.freq; const d = T.view(R, s).banks.fore.damage, h = s.foe.hull; does(s, 'weapons', 'fire', 'fore'); assert.ok(Math.abs(h - s.foe.hull - d) < 1e-9); });
  test('the right frequency hits much harder', () => { const s = calm(game()); s.beam.fore = 1; s.set.wfreq = s.freq; const a = T.shot(R, s, 'fore').damage; s.set.wfreq = (s.freq + 1) % 8; assert.ok(a > 2 * T.shot(R, s, 'fore').damage); });
  test('a beam that does not bear is refused and keeps its charge', () => { const s = calm(game()); s.beam.port = 1; assert.notEqual(T.apply(R, s, 'weapons', { k: 'fire', v: 'port' }), ''); assert.equal(s.beam.port, 1); });
  test('a rock between the ships stops both sides\' fire', () => { const s = calm(game()); s.rocks = [{ p: [0, 0, -500], r: 80 }]; assert.equal(T.shot(R, s, 'fore').damage, 0); });
  test('a shield soaks the side it is on, and an open window drops them all', () => {
    const hit = side => { const s = calm(game()); s.foe.p = [0, 0, -600]; s.foe.q = [0, 1, 0, 0]; s.foe.stun = 0; s.foe.load = 0.99; s.power.shields = 2; for (const k of T.SIDES) { s.set[k] = 0; s.shield[k] = 0; } s.set[side] = 4; s.shield[side] = 4; s.set.throttle = 0; const h = s.hull; run(s, 0.3); return h - s.hull; };
    assert.ok(hit('fore') < hit('aft') - 2, 'charge on the facing side soaks, charge elsewhere does not');
    const s = calm(game()); does(s, 'shields', 'window', true); run(s, 2); assert.ok(T.SIDES.every(k => s.shield[k] === 0));
  });
  test('a torpedo flies to the raider and hurts it', () => { const s = calm(game()), h = s.foe.hull; does(s, 'weapons', 'torpedo', true); assert.equal(s.foe.hull, h); run(s, 5); assert.equal(s.foe.hull, h - R.torpedo_damage); });
  test('helm chooses what the main screen shows, and nobody else can', () => { const s = game(); does(s, 'helm', 'cam', 'target'); does(s, 'helm', 'zoom', 2); assert.equal(s.set.cam, 'target'); assert.notEqual(T.apply(R, s, 'sensors', { k: 'cam', v: 'aft' }), ''); assert.equal(s.set.cam, 'target'); });
  test('a station works only its own controls, and bad values change nothing', () => {
    const s = game(), before = JSON.stringify(s);
    for (const [st, k, v] of [['helm', 'freq', 2], ['sensors', 'steer', [1, 1]], ['helm', 'steer', [NaN, 1]], ['helm', 'steer', 'x'], ['weapons', 'wfreq', 9], ['shields', 'power', { sys: 'life', n: 0 }], ['engineering', 'power', { sys: 'life', n: 9 }], ['engineering', 'power', null], ['security', 'team', { team: 'r1', room: 'bridge' }], ['science', 'nonsense', 1]]) assert.notEqual(T.apply(R, s, st, { k, v }), '', `${st} ${k}`);
    assert.equal(JSON.stringify(s), before);
  });
  test('teams take time to walk, longer through a locked section', () => { const walk = lock => { const s = calm(game()); if (lock) does(s, 'security', 'lock', 'fore'); does(s, 'repair', 'team', { team: 'r1', room: 'torpedo' }); let n = 0; while (s.teams.r1.go < 1 && n < 999) { run(s, 0.1); n++; } return n / 10; }; assert.ok(walk(false) > 8 && walk(false) < 25, String(walk(false))); assert.ok(walk(true) > 1.8 * walk(false)); });
  test('a repair needs a team in the room, and running out of time strains it', () => {
    const s = calm(game()); s.damage.warpcore = 1; assert.notEqual(T.apply(R, s, 'repair', { k: 'bench', v: 'kitchen' }), ''); does(s, 'repair', 'bench', 'warpcore'); run(s, R.bench_s + 1); assert.equal(s.bench, null); assert.ok(s.damage.warpcore && s.teams.r1.stress >= 1);
    does(s, 'repair', 'bench', 'warpcore'); does(s, 'repair', 'fixed', 'warpcore'); assert.ok(!s.damage.warpcore);
  });
  test('beaming over needs power, a security team, a window and range, and stops the raider', () => {
    const s = calm(game()); s.foe.stun = 0; s.foe.hull = 30; s.power.weapons = 0; s.power.transporter = 2; s.teams.s1 = { room: 'transporter', from: 'transporter', go: 1, stress: 0 }; does(s, 'security', 'party', true); run(s, 4); assert.equal(s.foe.stun <= 0, true); does(s, 'shields', 'window', true); run(s, 3.3); assert.ok(s.foe.stun > 10);
  });
  test('a mission always ends', () => { for (let i = 0; i < 5; i++) assert.ok(['won', 'lost', 'draw'].includes(mission(i, false).over)); });
  test('a crew that talks wins far more often than one that does not', () => { const r = compare(60); assert.ok(r.talking.won >= 0.6 && r.talking.won <= 0.97 && r.talking.won - r.silent.won >= 0.3, JSON.stringify(r)); });
}
