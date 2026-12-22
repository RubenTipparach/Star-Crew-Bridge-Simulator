/* Star Crew bridge room: the live simulation, with no page, no wall clock and no network in it.
 *
 * Owns every rule (openspec/changes/bridge-room-game). Consoles send commands to apply(); one host advances the world
 * with step(), always by R.step_s. State is plain JSON and randomness is a seeded generator held in it, so a mission
 * replays exactly from its seed and its timed commands. What a console shows comes from view(), which uses the same
 * functions that resolve it.
 *
 * Space is metres. A ship's nose is -z, its starboard +x and its top +y; q is its attitude as a quaternion [x,y,z,w].
 */
(function (root) {
  'use strict';
  const SYSTEMS = ['engines', 'sensors', 'weapons', 'shields', 'transporter', 'life'];
  const STATIONS = ['helm', 'sensors', 'weapons', 'engineering', 'shields', 'science', 'security', 'repair'];
  const AIMS = ['hull', 'guns', 'engines', 'shields'], SIDES = ['fore', 'port', 'stbd', 'aft'], CAMS = ['fore', 'port', 'stbd', 'aft', 'target', 'out'];
  const TEAMS = { r1: 'repair', r2: 'repair', r3: 'repair', s1: 'security', s2: 'security' }, IDS = Object.keys(TEAMS);
  const INTENTS = [
    { id: 'press', text: 'Closing in', near: 300, damage: 1, speed: 1 },
    { id: 'flank', text: 'Circling round', near: 700, damage: 0, speed: 1 },
    { id: 'hold', text: 'Holding to aim', near: 900, damage: 2, speed: 0.35 },
    { id: 'board', text: 'Sending boarders', near: 350, damage: -1, speed: 1 },
  ];
  const AXIS = { fore: [0, 0, -1], aft: [0, 0, 1], port: [-1, 0, 0], stbd: [1, 0, 0] };
  const RAD = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), cosd = d => Math.cos(d * RAD);

  // ---- vectors and quaternions
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.sqrt(dot(a, a)), unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const qnorm = q => { const l = Math.hypot(...q) || 1; return q.map(v => v / l); };
  const turn = (axis, a) => [axis[0] * Math.sin(a / 2), axis[1] * Math.sin(a / 2), axis[2] * Math.sin(a / 2), Math.cos(a / 2)];
  const rot = (q, v) => { const u = [q[0], q[1], q[2]], t = cross(u, v).map(x => x * 2); return add(add(v, t, q[3]), cross(u, t)); };
  const inv = q => [-q[0], -q[1], -q[2], q[3]];
  /** Where b is as ship a sees it: a unit vector in a's own frame. */
  const local = (a, b) => rot(inv(a.q), unit(sub(b.p, a.p)));
  /** Which of ship a's four sides b is on, from its bearing round the ship. */
  function sideOf(a, b) { const d = local(a, b); return Math.abs(d[2]) >= Math.abs(d[0]) ? (d[2] < 0 ? 'fore' : 'aft') : d[0] > 0 ? 'stbd' : 'port'; }

  /** SplitMix32, held in the state so a replay draws the same numbers. Returns [0, 1). */
  function rnd(s) {
    s.rng = (s.rng + 0x9e3779b9) >>> 0;
    let z = s.rng;
    z = Math.imul(z ^ (z >>> 16), 0x21f0aaad) >>> 0;
    z = Math.imul(z ^ (z >>> 15), 0x735a2d97) >>> 0;
    return ((z ^ (z >>> 15)) >>> 0) / 4294967296;
  }
  const pick = (s, a) => a[Math.floor(rnd(s) * a.length)], int = (s, n) => Math.floor(rnd(s) * n);

  function newGame(R, seed) {
    const team = room => ({ room, from: room, go: 1, stress: 0 });
    const s = {
      v: 2, t: 0, running: false, over: '', rng: seed >>> 0, hull: R.hull_max, heat: 3, loaded: 1, extraTime: 0, decoys: 0,
      ship: { p: [0, 0, 0], q: [0, 0, 0, 1], v: [0, 0, 0] },
      foe: { p: [260, 120, -1900], q: turn([0, 1, 0], Math.PI), v: [0, 0, 0], hull: R.raider.hull, guns: 0, engines: 0, stun: 0, down: 0, load: 0 },
      freq: 0, phase: 0, bands: [0, 0, 0], epoch: 0, weak: '', intent: 0, freqIn: R.freq_s, bandIn: R.band_s, intentIn: 6, solved: false,
      power: { engines: 1, sensors: 1, weapons: 1, shields: 2, transporter: 0, life: 1 }, output: 2, shield: { fore: 2, port: 1, stbd: 1, aft: 0 }, beam: { fore: 0.6, port: 0.6, stbd: 0.6 },
      set: { x: 0, y: 0, sx: 0, sy: 0, roll: 2, throttle: 1, cam: 'fore', zoom: 0, freq: 0, phase: 0, jam: false, hail: false, wfreq: 0, aim: 0, vent: false, fore: 2, port: 1, stbd: 1, aft: 0, window: false, drums: [0, 0, 0], party: false },
      party: 0, partyWait: 0, calls: {}, damage: {}, fires: {}, boarders: {}, locks: {}, work: {}, bench: null, shots: [], rocks: [],
      teams: { r1: team('warpcore'), r2: team('torpedo'), r3: team('environment'), s1: team('armory'), s2: team('bridge') },
      log: [], fx: [], n: 0,
    };
    for (let i = 0; s.rocks.length < R.rocks.count && i < 200; i++) {
      const p = [0, 1, 2].map(k => (rnd(s) * 2 - 1) * R.rocks.spread_m * (k === 1 ? 0.4 : 1)), r = R.rocks.radius_m[0] + rnd(s) * rnd(s) * (R.rocks.radius_m[1] - R.rocks.radius_m[0]);
      if (len(p) > 450 + r && len(sub(p, s.foe.p)) > 300 + r) s.rocks.push({ p: p.map(Math.round), r: Math.round(r) });
    }
    newFreq(R, s); newBands(R, s); s.set.freq = (s.freq + 3) % 8; s.set.phase = (s.phase + 5) % 8;
    return s;
  }
  function newFreq(R, s) { const f = s.freq; while (s.freq === f) s.freq = int(s, 8); s.phase = int(s, 8); s.freqIn = R.freq_s; }
  function newBands(R, s) { s.bands = [0, 1, 2].map(() => int(s, 5)); s.weak = pick(s, AIMS.slice(1)); s.epoch++; s.bandIn = R.band_s; s.solved = false; }

  const say = (s, tone, who, text, room) => { s.log.unshift({ t: s.t, tone, who, text, room: room || '' }); s.log.length = Math.min(s.log.length, 14); };
  /** Something for the screens to show once: numbered, so each screen plays it one time however often state arrives. */
  const fx = (s, kind, o) => { s.fx.push(Object.assign({ n: ++s.n, t: s.t, kind }, o)); if (s.fx.length > 24) s.fx.shift(); };

  const crewIn = (s, room, who) => IDS.filter(t => s.teams[t].room === room && s.teams[t].go >= 1 && s.teams[t].stress < 3 && (!who || TEAMS[t] === who));
  /** A room does its job while a team is in it and it is not broken, burning or boarded. */
  const works = (s, room) => !s.damage[room] && !s.fires[room] && !s.boarders[room] && crewIn(s, room).length > 0;
  const supply = (R, s) => Math.max(2, R.output_chips[s.output] + (works(s, 'warpcore') ? 2 : 0) - (s.damage.warpcore ? 2 : 0) - (s.set.vent ? R.vent_power : 0));
  const used = s => SYSTEMS.reduce((n, k) => n + s.power[k], 0);
  const topSpeed = (R, s) => s.power.engines * R.speed_per_chip_m_s;
  const hidden = (s, a, b) => { const d = sub(b, a), l = len(d), u = unit(d); return s.rocks.some(r => { const k = dot(sub(r.p, a), u); return k > 0 && k < l && len(sub(add(a, u, k), r.p)) < r.r; }); };

  /** One beam bank as it stands: whether it bears, and how hard it would hit now. The dial and the hit both read this. */
  function shot(R, s, bank) {
    const range = len(sub(s.foe.p, s.ship.p)), bear = dot(local(s.ship, s.foe), AXIS[bank]) > cosd(R.beam_cone_deg), clear = !hidden(s, s.ship.p, s.foe.p);
    const match = s.set.wfreq === s.freq || s.foe.down > 0, far = clamp(1.35 - range / R.beam_range_m * 0.7, 0.5, 1);
    const share = (match ? R.beam_match : R.beam_miss) * far * s.beam[bank];
    return { bear, clear, inRange: range <= R.beam_range_m, share, damage: bear && clear && range <= R.beam_range_m ? R.beam_damage * share : 0 };
  }

  /** Everything the consoles may show, worked out by the rules that act on it. */
  function view(R, s) {
    const e = s.set, on = s.power.sensors > 0, tuned = on && e.freq === s.freq && e.phase === s.phase, free = s.power.sensors - (e.jam ? 1 : 0);
    const banks = { fore: shot(R, s, 'fore'), port: shot(R, s, 'port'), stbd: shot(R, s, 'stbd') }, best = ['fore', 'port', 'stbd'].find(b => banks[b].bear) || '';
    const range = len(sub(s.foe.p, s.ship.p)), pool = s.power.shields * R.shield_charge_per_chip;
    return {
      supply: supply(R, s), used: used(s), reserve: supply(R, s) - used(s), tuned, signal: on ? Math.max(4, 100 - (Math.abs(e.freq - s.freq) + Math.abs(e.phase - s.phase)) * 14) : 0,
      showIntent: tuned && free >= 1, showBands: tuned && free >= 2, bandsRight: e.drums.filter((d, i) => d === s.bands[i]).length, solved: s.solved,
      range, side: sideOf(s.ship, s.foe), local: local(s.ship, s.foe), pool, poolLeft: pool - e.fore - e.port - e.stbd - e.aft,
      topSpeed: topSpeed(R, s), speed: len(s.ship.v), banks, best, party: partyNeeds(R, s), left: Math.max(0, R.mission_s - s.t),
    };
  }
  const partyNeeds = (R, s) => ({ power: s.power.transporter >= 2, team: works(s, 'transporter') && crewIn(s, 'transporter', 'security').length > 0, window: s.set.window, range: len(sub(s.foe.p, s.ship.p)) <= R.party_range_m, wait: Math.ceil(s.partyWait) });

  // ---- commands
  const LEVERS = { throttle: ['helm', 0, 4], roll: ['helm', 0, 4], zoom: ['helm', 0, 2], freq: ['sensors', 0, 7], phase: ['sensors', 0, 7], wfreq: ['weapons', 0, 7], aim: ['weapons', 0, 3], fore: ['shields', 0, 5], port: ['shields', 0, 5], stbd: ['shields', 0, 5], aft: ['shields', 0, 5], output: ['engineering', 0, 4] };
  const FLAGS = { jam: 'sensors', hail: 'sensors', vent: 'engineering', window: 'shields', party: 'security' };
  const OWNER = { steer: 'helm', thrust: 'helm', cam: 'helm', fire: 'weapons', torpedo: 'weapons', drum: 'science', solve: 'science', power: 'engineering', lock: 'security', bench: 'repair', fixed: 'repair', fumbled: 'repair', leave: 'repair', slip: 'repair' };
  /** Take one command from a station. Returns '' when done, or the reason it was refused (and nothing changed). */
  function apply(R, s, from, cmd) {
    const { k, v } = cmd || {}, e = s.set, num = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
    if (k === 'start') { if (!s.over) s.running = !!v; return ''; } // any screen may start or pause
    if (!STATIONS.includes(from)) return 'No such station';
    if (s.over) return 'The mission is over';
    if (k === 'call') { if (!STATIONS.includes(v) || v === from) return 'Call another station'; const c = s.calls[v] = s.calls[v] || {}; if (c[from]) delete c[from]; else c[from] = 1; return ''; }
    if (k === 'answer') { if (s.calls[from]) delete s.calls[from][v]; return ''; }
    if (OWNER[k] && OWNER[k] !== from) return 'Not your station';
    if (LEVERS[k]) {
      const [st, a, b] = LEVERS[k];
      if (st !== from) return 'Not your station';
      if (!num(v, a, b)) return 'Out of range';
      if (k === 'output') { s.output = v; fit(R, s); return ''; }
      if (SIDES.includes(k)) { const room = s.power.shields * R.shield_charge_per_chip - (e.fore + e.port + e.stbd + e.aft - e[k]); e[k] = Math.min(v, Math.max(0, room)); return e[k] < v ? 'No charge left' : ''; }
      e[k] = v; return '';
    }
    if (FLAGS[k]) {
      if (FLAGS[k] !== from) return 'Not your station';
      if (k === 'jam' && v && !s.power.sensors) return 'Sensors have no power';
      if (k === 'party' && v && s.partyWait > 0) return 'The transporter is still cooling';
      e[k] = !!v; if (k === 'vent') fit(R, s); return '';
    }
    if (k === 'steer' || k === 'thrust') { if (!Array.isArray(v) || !v.slice(0, 2).every(Number.isFinite) || v.length < 2) return 'Out of range'; const [x, y] = v.map(n => Math.round(clamp(n, -1, 1) * 100) / 100); if (k === 'steer') { e.x = x; e.y = y; } else { e.sx = x; e.sy = y; } return ''; }
    if (k === 'cam') { if (!CAMS.includes(v)) return 'No such view'; e.cam = v; return ''; }
    if (k === 'fire') return fire(R, s, v);
    if (k === 'torpedo') {
      if (!s.loaded) return 'No torpedo loaded';
      if (dot(local(s.ship, s.foe), AXIS.fore) < cosd(R.torpedo_cone_deg)) return 'Torpedoes fire ahead: ask Helm to face it';
      if (len(sub(s.foe.p, s.ship.p)) > R.torpedo_range_m) return 'Out of torpedo range';
      s.loaded--; s.shots.push({ id: ++s.n, p: s.ship.p.slice(), life: 9 }); fx(s, 'launch', {}); return '';
    }
    if (k === 'drum') { if (!v || !num(v.i, 0, 2) || !num(v.n, 0, 4)) return 'Out of range'; e.drums[v.i] = v.n; return ''; }
    if (k === 'solve') { const V = view(R, s); if (s.solved) return ''; if (!V.showBands) return 'Sensors must be tuned in, with 2 power'; if (V.bandsRight < 3) return 'The bands do not match'; s.solved = true; say(s, 'good', 'science', 'Weak point found'); return ''; }
    if (k === 'power') {
      if (!v || !SYSTEMS.includes(v.sys) || !num(v.n, 0, 4)) return 'Out of range';
      if (v.n > s.power[v.sys] && used(s) - s.power[v.sys] + v.n > supply(R, s)) return 'No power left in reserve';
      s.power[v.sys] = v.n; fit(R, s); return '';
    }
    if (k === 'lock') { if (!['fore', 'mid', 'aft'].includes(v)) return 'No such section'; s.locks[v] = !s.locks[v]; return ''; }
    if (k === 'team') {
      const t = v && s.teams[v.team];
      if (!t || TEAMS[v.team] !== from) return 'Not your team';
      if (!R.rooms[v.room]) return 'No such room';
      if (t.stress >= 3 && v.room !== 'medical' && v.room !== 'psych') return 'That team is shaken: send it to Medical or the Psych ward';
      if (t.room === v.room) return '';
      if (s.bench && s.bench.room === t.room && TEAMS[v.team] === 'repair' && crewIn(s, t.room, 'repair').length < 2) return 'That team is in the middle of a repair';
      if (t.go >= 1) { t.from = t.room; t.go = 0; } else if (v.room === t.from) { t.from = t.room; t.go = 1 - t.go; } else t.go = 0;
      t.room = v.room; return '';
    }
    if (k === 'bench') { // open a repair: every screen builds the same bench and card from the seed
      if (s.bench) return 'A repair is already under way';
      if (!s.damage[v] || s.boarders[v] || s.fires[v] || !crewIn(s, v, 'repair').length) return 'Send a repair team there first';
      s.bench = { room: v, seed: Math.floor(rnd(s) * 4294967296), left: R.bench_s + s.extraTime, total: R.bench_s + s.extraTime }; s.extraTime = 0; return '';
    }
    if (k === 'slip') { if (!s.bench) return 'No repair under way there'; s.bench.left -= 5; return ''; } // a wrong move costs time
    if (k === 'leave') { s.bench = null; return ''; }
    if (k === 'fixed') { if (!s.bench || s.bench.room !== v) return 'No repair under way there'; delete s.damage[v]; s.bench = null; say(s, 'good', 'repair', 'Working again', v); return ''; }
    if (k === 'fumbled') { if (!s.bench || s.bench.room !== v) return 'No repair under way there'; fumble(s); return ''; }
    return 'Unknown command';
  }
  function fumble(s) { const v = s.bench.room; s.bench = null; for (const t of crewIn(s, v, 'repair').slice(0, 1)) s.teams[t].stress = Math.min(3, s.teams[t].stress + 1); say(s, 'bad', 'repair', 'Repair failed: try again', v); }
  function fire(R, s, bank) {
    if (!s.beam[bank] && s.beam[bank] !== 0) return 'No such bank';
    if (!s.power.weapons) return 'Weapons have no power';
    if (s.beam[bank] < 0.35) return 'Still charging';
    const b = shot(R, s, bank), foe = s.foe;
    if (!b.bear) return 'It does not bear: ask Helm to turn';
    if (!b.inRange) return 'Out of beam range';
    const weak = s.solved && s.set.aim === AIMS.indexOf(s.weak) && b.clear;
    s.beam[bank] = 0; fx(s, 'beam', { bank, hit: b.clear, match: s.set.wfreq === s.freq });
    if (!b.clear) { say(s, 'dim', 'weapons', 'Beam stopped by a rock'); return ''; }
    const d = b.damage + (weak ? R.weak_bonus : 0);
    wound(R, s, d, `Beam hit for ${d.toFixed(1)}${weak ? ', on the weak point' : ''}`);
    if (b.share > 0.6) { // a clean hit also tells on what was aimed at
      if (s.set.aim === 1 && foe.guns < 1.2) foe.guns += 0.4;
      if (s.set.aim === 2 && foe.engines < 0.5) foe.engines += 0.17;
      if (s.set.aim === 3) foe.down = 8;
    }
    return '';
  }
  function wound(R, s, d, text) {
    s.foe.hull = Math.max(0, s.foe.hull - d); say(s, 'good', 'weapons', text);
    if (s.foe.hull <= 0) { fx(s, 'boom', { p: s.foe.p }); end(s, 'won', 'The raider breaks up'); }
  }
  function end(s, how, text) { if (s.over) return; s.over = how; s.running = false; s.bench = null; say(s, how === 'won' ? 'good' : how === 'lost' ? 'bad' : 'dim', 'helm', text); }
  /** Bring power and shield shares back inside what there is, after the supply fell. */
  function fit(R, s) {
    for (const p of ['transporter', 'life', 'engines', 'sensors', 'shields', 'weapons']) while (used(s) > supply(R, s) && s.power[p] > 0) s.power[p]--;
    const e = s.set; for (const k of ['aft', 'port', 'stbd', 'fore']) while (e.fore + e.port + e.stbd + e.aft > s.power.shields * R.shield_charge_per_chip && e[k] > 0) e[k]--;
    if (!s.power.sensors) e.jam = false;
  }

  // ---- the world, one fixed step at a time
  /** Turn craft c's nose toward a world direction, no faster than max radians. */
  function steerTo(c, dir, max) {
    const nose = rot(c.q, [0, 0, -1]), a = Math.acos(clamp(dot(nose, dir), -1, 1)); let ax = cross(nose, dir);
    if (len(ax) < 1e-6) ax = rot(c.q, [0, 1, 0]);
    if (a > 1e-4) c.q = qnorm(qmul(turn(unit(ax), Math.min(a, max)), c.q));
  }
  function step(R, s) {
    if (!s.running || s.over) return s;
    const dt = R.step_s, e = s.set, me = s.ship, foe = s.foe, near = (v, to, d) => v < to ? Math.min(to, v + d) : Math.max(to, v - d);
    s.t = Math.round((s.t + dt) * 10) / 10;
    fit(R, s);

    // helm: pitch, yaw and roll about the ship's own axes, throttle ahead, thrusters sideways and up
    const w = (R.turn_deg_s + R.turn_per_chip_deg_s * s.power.engines) * RAD * dt * (s.damage.bridge ? 0.5 : 1);
    if (e.x) me.q = qmul(me.q, turn([0, 1, 0], -e.x * w));
    if (e.y) me.q = qmul(me.q, turn([1, 0, 0], e.y * w));
    if (e.roll !== 2) me.q = qmul(me.q, turn([0, 0, 1], -(e.roll - 2) / 2 * R.roll_deg_s * RAD * dt));
    me.q = qnorm(me.q);
    const want = rot(me.q, [e.sx * R.thruster_m_s, e.sy * R.thruster_m_s, -topSpeed(R, s) * e.throttle / 4]), dv = sub(want, me.v), l = len(dv);
    me.v = add(me.v, unit(dv), Math.min(l, R.accel_m_s2 * dt)); me.p = add(me.p, me.v, dt);

    // the raider: pick an intent, fly it, shoot when its guns bear
    if ((s.intentIn -= dt) <= 0) { s.intent = int(s, INTENTS.length); s.intentIn = R.intent_s * (0.75 + rnd(s) * 0.5); }
    const it = INTENTS[s.intent], gap = sub(me.p, foe.p), range = len(gap), toMe = unit(gap);
    if (foe.stun > 0) { foe.stun -= dt; foe.v = foe.v.map(v => v * (1 - dt)); } else {
      let dir = toMe;
      if (it.id === 'flank') dir = unit(add(toMe, unit(cross(toMe, rot(me.q, [0, 1, 0]))), clamp(900 / range, 0.3, 1.2)));
      else if (range < it.near) dir = unit(add(toMe, rot(foe.q, [1, 0.3, 0]), 1.6));
      for (const r of s.rocks) { const d = sub(foe.p, r.p); if (len(d) < r.r + 160) dir = unit(add(dir, unit(d), 1.8)); }
      steerTo(foe, dir, R.raider.turn_deg_s * RAD * dt);
      const v = R.raider.speed_m_s * it.speed * (1 - foe.engines);
      foe.v = rot(foe.q, [0, 0, -(range < it.near && it.id !== 'flank' ? v * 0.5 : v)]);
    }
    foe.p = add(foe.p, foe.v, dt); foe.down = Math.max(0, foe.down - dt);
    for (const c of [me, foe]) for (const r of s.rocks) { // rocks are solid: a bump costs hull and throws the ship clear
      const d = sub(c.p, r.p), gapTo = len(d) - r.r - 14;
      if (gapTo < 0) { c.p = add(c.p, unit(d), -gapTo + 2); c.v = unit(d).map(x => x * 25); if (c === me) { s.hull -= R.rocks.bump_hull; fx(s, 'bump', {}); say(s, 'bad', 'helm', 'We struck a rock'); } }
    }
    const aimed = dot(rot(foe.q, [0, 0, -1]), toMe) > cosd(R.raider.cone_deg), inRange = range < R.raider.range_m;
    if (foe.stun <= 0) foe.load = Math.min(1, foe.load + dt / R.raider.reload_s * (it.id === 'press' ? 1.15 : 1));
    if (foe.load >= 1 && foe.stun <= 0 && aimed && inRange) { foe.load = 0; incoming(R, s, it, range); }

    // our beams and torpedoes
    for (const b of ['fore', 'port', 'stbd']) { const g = b === 'port' ? 'turret_p' : b === 'stbd' ? 'turret_s' : ''; const k = g && s.damage[g] ? 0.4 : g && works(s, g) ? 1.8 : 1; s.beam[b] = Math.min(1, s.beam[b] + s.power.weapons * R.beam_charge_per_chip_s * k * dt); }
    s.shots = s.shots.filter(m => {
      const d = sub(foe.p, m.p), go = R.torpedo_speed_m_s * dt; m.life -= dt;
      if (len(d) <= go + 20) { fx(s, 'blast', { p: foe.p }); wound(R, s, R.torpedo_damage, `Torpedo hit for ${R.torpedo_damage}`); return false; }
      m.p = add(m.p, unit(d), go);
      if (m.life <= 0 || s.rocks.some(r => len(sub(m.p, r.p)) < r.r)) { fx(s, 'blast', { p: m.p }); say(s, 'dim', 'weapons', 'Torpedo lost'); return false; }
      return true;
    });

    // shields climb to their shares; an open window drops them all
    for (const k of SIDES) s.shield[k] = e.window ? near(s.shield[k], 0, 6 * dt) : near(s.shield[k], e[k], (s.shield[k] > e[k] ? 1 : R.shield_charge_per_s * s.power.shields) * dt);

    // sensors, science and the hail
    if ((s.freqIn -= dt) <= 0) { newFreq(R, s); say(s, 'dim', 'sensors', 'The raider changed its shield frequency'); }
    if ((s.bandIn -= dt) <= 0) { newBands(R, s); }
    if (e.hail && foe.hull <= R.raider.surrender_hull && view(R, s).tuned) end(s, 'won', 'The raider answers the hail and gives up');

    // the boarding party
    s.partyWait = Math.max(0, s.partyWait - dt);
    const pn = partyNeeds(R, s);
    if (e.party && pn.power && pn.team && pn.window && pn.range) { if ((s.party += dt) >= R.party_s) { foe.stun = R.party_stun_s; e.party = false; s.party = 0; s.partyWait = R.party_wait_s; fx(s, 'beamover', {}); say(s, 'good', 'security', 'Our party is aboard: the raider cannot act', 'transporter'); } } else s.party = 0;

    // core heat
    s.heat = Math.max(0, s.heat + (R.output_heat_per_min[s.output] + (works(s, 'warpcore') ? 1 : 0)) / 60 * dt - (e.vent ? R.vent_heat_per_s * dt : 0));
    if (e.vent && s.heat <= 0) e.vent = false;
    if (s.heat >= R.heat_max) { s.heat = R.heat_max - 3; s.hull -= 2; s.damage.warpcore = 1; fx(s, 'hit', { side: 'aft', through: 2 }); say(s, 'bad', 'engineering', 'Core overheated: 2 hull lost', 'warpcore'); }

    ship(R, s, dt);
    s.hull = Math.max(0, s.hull);
    if (s.hull <= 0) end(s, 'lost', 'The ship is lost');
    if (s.t >= R.mission_s) end(s, 'draw', 'The raider slips away');
    return s;
  }
  /** One raider volley at the side that faces it: the shield there soaks what it holds. */
  function incoming(R, s, it, range) {
    if (hidden(s, s.foe.p, s.ship.p)) { fx(s, 'volley', { miss: 1 }); return say(s, 'good', 'helm', 'A rock took the shot for us'); }
    if (s.decoys) { s.decoys--; fx(s, 'volley', { miss: 1 }); return say(s, 'good', 'helm', 'It shot our decoy'); }
    const side = sideOf(s.ship, s.foe), d = Math.max(0.5, R.raider.damage + it.damage - s.foe.guns - (s.set.jam ? 1 : 0)) * (range > 1000 ? 0.75 : 1);
    const soak = Math.min(s.shield[side], d), through = d - soak;
    s.shield[side] -= soak; s.hull -= through; fx(s, 'volley', { side, soak: soak > 0 }); fx(s, 'hit', { side, through });
    say(s, through > 0.05 ? 'bad' : 'good', 'shields', `Hit ${side === 'stbd' ? 'to starboard' : side === 'port' ? 'to port' : side}: ${soak.toFixed(1)} soaked, ${through.toFixed(1)} through`);
    if (rnd(s) < through * 0.45) {
      const all = Object.keys(R.rooms).filter(k => R.rooms[k].side === side), ok = all.filter(k => !s.damage[k]), k = pick(s, ok.length ? ok : all);
      s.damage[k] = 1; if (rnd(s) < 0.35) s.fires[k] = 0.01;
      say(s, 'bad', 'repair', s.fires[k] ? 'Hit and burning' : 'Knocked out', k);
      for (const t of IDS) if (s.teams[t].room === k && s.teams[t].go >= 1) s.teams[t].stress = Math.min(3, s.teams[t].stress + 1);
    }
    if (it.id === 'board' && range < 900 && through > 0.05) { const open = Object.keys(R.rooms).filter(k => R.rooms[k].side === side && !s.boarders[k]); if (open.length) { const k = pick(s, open); s.boarders[k] = { n: 2, t: 0 }; say(s, 'bad', 'security', 'Boarders aboard', k); } }
  }
  /** Life aboard: teams walk, rooms do their jobs, fires and boarders spread their harm. */
  function ship(R, s, dt) {
    const strain = (t, d) => { s.teams[t].stress = clamp(s.teams[t].stress + d, 0, 3); }, at = R.at || {};
    const rest = works(s, 'recreation') ? 1.3 : 1;
    for (const t of IDS) {
      const u = s.teams[t]; if (u.go >= 1) continue;
      const a = at[u.from], b = at[u.room], m = a && b ? Math.max(4, Math.hypot(a[0] - b[0], a[1] - b[1])) : 12;
      u.go = Math.min(1, u.go + R.team_speed_m_s * rest * (s.locks[(R.section || {})[u.room]] && TEAMS[t] !== 'security' ? R.locked_speed_share : 1) * dt / m);
    }
    /** True each time a manned room finishes one turn of its job. */
    const done = (room, want) => { if (!want || !works(s, room)) { s.work[room] = want ? s.work[room] || 0 : 0; return false; } s.work[room] = (s.work[room] || 0) + dt / R.rooms[room].every_s; if (s.work[room] < 1) return false; s.work[room] = 0; return true; };
    if (done('torpedo', s.loaded < R.torpedo_max)) { s.loaded++; say(s, 'good', 'weapons', 'Torpedo loaded', 'torpedo'); }
    if (done('airlock', s.hull < R.hull_max)) s.hull = Math.min(R.hull_max, s.hull + 1);
    if (done('shuttle', !s.decoys)) { s.decoys = 1; say(s, 'good', 'helm', 'Decoy away', 'shuttle'); }
    if (done('holodeck', !s.extraTime)) { s.extraTime = 15; say(s, 'good', 'repair', 'Rehearsed: 15 s more on the next repair', 'holodeck'); }
    const burning = Object.keys(s.fires).sort();
    if (done('environment', burning.length > 0)) { delete s.fires[burning[0]]; say(s, 'good', 'engineering', 'Fire smothered', burning[0]); }
    if (works(s, 'kitchen')) IDS.forEach(t => strain(t, -0.02 * dt));
    for (const t of IDS) if (s.teams[t].room === 'medical' && s.teams[t].go >= 1 && !s.damage.medical && !s.fires.medical) strain(t, -0.16 * dt);
    if (!s.damage.psych && !s.fires.psych && IDS.some(t => s.teams[t].room === 'psych' && s.teams[t].go >= 1)) strain(IDS.slice().sort((a, b) => s.teams[b].stress - s.teams[a].stress || (a < b ? -1 : 1))[0], -0.12 * dt);
    if (!s.power.life || s.damage.environment) IDS.forEach(t => strain(t, R.stale_air_stress_per_s * dt));

    for (const k of Object.keys(s.fires).sort()) {
      const hands = crewIn(s, k, 'repair').length; s.fires[k] += dt / R.fire_breaks_s * (hands ? -R.fire_breaks_s / R.team_fire_s * hands : 1);
      for (const t of IDS) if (s.teams[t].room === k && s.teams[t].go >= 1) strain(t, R.strain_per_s * dt);
      if (s.fires[k] <= 0) { delete s.fires[k]; say(s, 'good', 'repair', 'Fire out', k); } else if (s.fires[k] >= 1) { s.fires[k] = 0.5; if (!s.damage[k]) { s.damage[k] = 1; say(s, 'bad', 'repair', 'Fire broke the room', k); } else s.hull -= 0.5; }
    }
    for (const k of Object.keys(s.boarders).sort()) {
      const b = s.boarders[k], squad = crewIn(s, k, 'security');
      if (squad.length) { b.n -= dt / R.boarder_fight_s * squad.length * (works(s, 'armory') ? 1.6 : 1); squad.forEach(t => strain(t, R.strain_per_s * dt)); if (b.n <= 0) { delete s.boarders[k]; say(s, 'good', 'security', 'Boarders beaten', k); } } else if (!s.locks[(R.section || {})[k]] && (b.t += dt) >= R.boarders_break_s) { b.t = 0; if (!s.damage[k]) { s.damage[k] = 1; say(s, 'bad', 'security', 'Boarders wrecked the room', k); } else { s.hull -= 1; const next = Object.keys(R.rooms).filter(r => (R.section || {})[r] === (R.section || {})[k] && !s.boarders[r]); if (next.length) { const to = pick(s, next); s.boarders[to] = b; delete s.boarders[k]; say(s, 'bad', 'security', 'Boarders moved on', to); } } }
    }
    if (s.bench) { if (s.boarders[s.bench.room] || !crewIn(s, s.bench.room, 'repair').length) { s.bench = null; } else if ((s.bench.left -= dt) <= 0) fumble(s); }
  }

  const api = { newGame, apply, step, view, shot, supply, works, crewIn, sideOf, local, rot, inv, unit, sub, add, dot, len, SYSTEMS, STATIONS, AIMS, SIDES, CAMS, TEAMS, INTENTS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.BridgeSim = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
