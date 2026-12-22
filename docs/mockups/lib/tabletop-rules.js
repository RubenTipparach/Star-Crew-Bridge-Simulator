/* Star Crew tabletop: the rules, with no page, no clock and no network in them.
 *
 * Owns every rule of the tabletop game (openspec/changes/tabletop-game). A console only sends commands to apply(); the
 * host resolves the round with resolve(). State is plain JSON and randomness is a seeded generator held in it, so a
 * game replays exactly from its seed and commands, on any device. Whatever a console previews comes from the same
 * function that resolves it (view()).
 *
 * Space is a hex map in axial coordinates. Headings and bearings are 0-5, sixty degrees apart, clockwise on screen.
 */
(function (root) {
  'use strict';
  const DIRS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
  const SIDES = ['fore', 'stbd', 'stbd', 'aft', 'port', 'port'];
  const SYSTEMS = ['engines', 'sensors', 'weapons', 'shields', 'transporter', 'life'];
  const STATIONS = ['helm', 'sensors', 'weapons', 'engineering', 'shields', 'science', 'security', 'repair'];
  const AIMS = ['hull', 'guns', 'engines', 'shields'];
  const TEAMS = { r1: 'repair', r2: 'repair', r3: 'repair', s1: 'security', s2: 'security' };
  const INTENTS = [
    { id: 'press', text: 'Closing head on', turn: 0, speed: 2, dice: 1 },
    { id: 'flank', text: 'Circling to our flank', turn: 1, speed: 2, dice: 0 },
    { id: 'hold', text: 'Holding to aim', turn: 0, speed: 0, dice: 2 },
    { id: 'board', text: 'Sending boarders', turn: 0, speed: 1, dice: -1 },
  ];
  const RADIUS = 5;

  /** SplitMix32, held in the state so a replay draws the same numbers. Returns [0, 1). */
  function rnd(s) {
    s.rng = (s.rng + 0x9e3779b9) >>> 0;
    let z = s.rng;
    z = Math.imul(z ^ (z >>> 16), 0x21f0aaad) >>> 0;
    z = Math.imul(z ^ (z >>> 15), 0x735a2d97) >>> 0;
    return ((z ^ (z >>> 15)) >>> 0) / 4294967296;
  }
  const pick = (s, a) => a[Math.floor(rnd(s) * a.length)];
  const dist = (a, b) => { const q = a.q - b.q, r = a.r - b.r; return (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2; };
  const inside = p => dist(p, { q: 0, r: 0 }) <= RADIUS;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /** The bearing (0-5) from a to b, the nearest of the six directions. */
  function bearing(a, b) {
    const q = b.q - a.q, r = b.r - a.r;
    const x = 1.5 * q, y = Math.sqrt(3) * (r + q / 2);
    const base = Math.atan2(Math.sqrt(3) / 2, 1.5);
    return ((Math.round((Math.atan2(y, x) - base) / (Math.PI / 3)) % 6) + 6) % 6;
  }
  /** Which side of ship a faces b. */
  const sideOf = (a, b) => SIDES[(bearing(a, b) - a.dir + 6) % 6];
  function step(s, ship, other, n) {
    for (let i = 0; i < n; i++) {
      const d = DIRS[ship.dir], to = { q: ship.q + d[0], r: ship.r + d[1] };
      if (!inside(to) || (to.q === other.q && to.r === other.r)) break;
      ship.q = to.q; ship.r = to.r;
    }
  }

  function newGame(R, seed) {
    const s = {
      v: 1, round: 1, over: '', rng: seed >>> 0, hull: R.hull_max, heat: 3, rerolls: 0, boost: 0, loaded: 0, extraTime: 0,
      ship: { q: -3, r: 1, dir: 0 }, foe: { q: 3, r: -1, dir: 3, hull: R.raider.hull, guns: 0, engines: 0, stunned: 0, shieldsDown: 0 },
      freq: 0, phase: 0, bands: [0, 0, 0], weak: '', intent: 0,
      power: { engines: 1, sensors: 1, weapons: 1, shields: 2, transporter: 0, life: 1 }, output: 2,
      set: {}, ready: {}, calls: {}, damage: {}, fires: {}, boarders: {}, locks: {},
      teams: { r1: { room: 'warpcore', stress: 0 }, r2: { room: 'kitchen', stress: 0 }, r3: { room: 'environment', stress: 0 }, s1: { room: 'armory', stress: 0 }, s2: { room: 'bridge', stress: 0 } },
      log: [], dice: null,
    };
    s.set = { turn: 0, throttle: 1, evade: false, freq: 0, phase: 0, jam: false, hail: false, bank: 'fore', torpedo: false, wfreq: 0, aim: 0, vent: false, fore: 2, port: 1, stbd: 1, aft: 0, window: false, drums: [0, 0, 0], solve: false, party: false };
    deal(R, s);
    return s;
  }

  /** Deal the round's hidden cards: the raider's intent, its shield frequency, the scope's phase, its hull bands. */
  function deal(R, s) {
    s.intent = Math.floor(rnd(s) * INTENTS.length);
    s.freq = Math.floor(rnd(s) * 8);
    s.phase = Math.floor(rnd(s) * 8);
    s.bands = [0, 1, 2].map(() => Math.floor(rnd(s) * 5));
    s.weak = pick(s, AIMS.slice(1));
    s.moved = {};
  }

  const supply = (R, s) => Math.max(2, R.output_chips[s.output] + s.boost - (s.damage.warpcore ? 2 : 0));
  const used = s => SYSTEMS.reduce((n, k) => n + s.power[k], 0);

  /** Everything the consoles may show, worked out by the rules that will resolve it. */
  function view(R, s) {
    const e = s.set, tuned = s.power.sensors > 0 && e.freq === s.freq && e.phase === s.phase;
    const err = Math.abs(e.freq - s.freq) + Math.abs(e.phase - s.phase);
    const jamLeft = s.power.sensors - (e.jam ? 1 : 0);
    const solved = e.solve && tuned && jamLeft >= 2 && e.drums.every((d, i) => d === s.bands[i]);
    const range = dist(s.ship, s.foe), side = sideOf(s.ship, s.foe);
    const pool = s.power.shields * R.shield_charge_per_chip;
    return {
      supply: supply(R, s), used: used(s), reserve: supply(R, s) - used(s), tuned,
      signal: s.power.sensors ? Math.max(4, 100 - err * 14) : 0,
      showFreq: tuned, showBands: tuned && jamLeft >= 2, showIntent: tuned && jamLeft >= 1, solved,
      bandsRight: e.drums.filter((d, i) => d === s.bands[i]).length,
      range, side, foeSide: sideOf(s.foe, s.ship), pool, poolLeft: pool - e.fore - e.port - e.stbd - e.aft,
      maxSpeed: Math.min(3, s.power.engines), shot: shot(R, s, range, side),
    };
  }

  /** The beam shot as it stands: how many dice and which faces hit. The gauge and the roll both read this. */
  function shot(R, s, range, side) {
    const e = s.set, bear = side === e.bank;
    let dice = bear && range <= R.beam_range_hexes ? s.power.weapons : 0;
    const gun = e.bank === 'port' ? 'turret_p' : e.bank === 'stbd' ? 'turret_s' : '';
    if (dice && gun && works(s, gun)) dice++;
    let faces = R.hit_faces_base + (e.wfreq === s.freq || s.foe.shieldsDown ? R.freq_match_faces : R.freq_miss_faces);
    if (range > R.far_range_hexes) faces += R.far_faces;
    return { dice: Math.min(6, dice), faces: clamp(faces, 1, 5), bear };
  }
  /** A room's action happens when a team is in it, it is not broken, on fire or boarded, and the team is not shaken. */
  function works(s, room) {
    return !s.damage[room] && !s.fires[room] && !s.boarders[room] && Object.keys(TEAMS).some(t => s.teams[t].room === room && s.teams[t].stress < 3);
  }

  /** Take one command from a station. Returns '' when done, or the reason it was refused (and nothing changed). */
  function apply(R, s, from, cmd) {
    if (s.over) return 'The mission is over';
    const e = s.set, own = (st) => from === st ? '' : 'Not your station';
    const num = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
    const { k, v } = cmd;
    if (!STATIONS.includes(from)) return 'No such station';
    if (k === 'ready') { s.ready[from] = !!v; return ''; }
    if (k === 'call') { if (!STATIONS.includes(v) || v === from) return 'Call another station'; s.calls[v] = s.calls[v] || {}; if (s.calls[v][from]) delete s.calls[v][from]; else s.calls[v][from] = 1; return ''; }
    if (k === 'answer') { if (s.calls[from]) delete s.calls[from][v]; return ''; }
    const table = {
      turn: ['helm', -1, 1], throttle: ['helm', 0, 3], freq: ['sensors', 0, 7], phase: ['sensors', 0, 7], wfreq: ['weapons', 0, 7], aim: ['weapons', 0, 3],
      fore: ['shields', 0, R.shield_max], port: ['shields', 0, R.shield_max], stbd: ['shields', 0, R.shield_max], aft: ['shields', 0, R.shield_max], output: ['engineering', 0, 4],
    };
    const flags = { evade: 'helm', jam: 'sensors', hail: 'sensors', torpedo: 'weapons', vent: 'engineering', window: 'shields', solve: 'science', party: 'security' };
    if (table[k]) {
      const [st, a, b] = table[k];
      if (own(st)) return own(st);
      if (!num(v, a, b)) return 'Out of range';
      if (k === 'output') {
        s.output = v;
        for (const p of ['transporter', 'life', 'engines', 'sensors', 'shields', 'weapons']) while (used(s) > supply(R, s) && s.power[p] > 0) s.power[p]--;
        fitShields(R, s); return '';
      }
      if (['fore', 'port', 'stbd', 'aft'].includes(k)) {
        const others = e.fore + e.port + e.stbd + e.aft - e[k];
        e[k] = Math.min(v, Math.max(0, s.power.shields * R.shield_charge_per_chip - others));
        return e[k] < v ? 'No charge left' : '';
      }
      e[k] = v; return '';
    }
    if (flags[k]) {
      if (own(flags[k])) return own(flags[k]);
      if (k === 'torpedo' && v && !s.loaded) return 'No torpedo loaded';
      if (k === 'jam' && v && !s.power.sensors) return 'Sensors have no power';
      if (k === 'party' && v && s.power.transporter < 2) return 'Transporter needs 2 power';
      if (k === 'party' && v && !works(s, 'transporter')) return 'Send a security team to the transporter';
      if (k === 'solve' && v && !view(R, Object.assign({}, s, { set: Object.assign({}, e, { solve: true }) })).solved) return 'The bands do not match';
      e[k] = !!v; return '';
    }
    if (k === 'bank') { if (own('weapons')) return own('weapons'); if (!['fore', 'port', 'stbd'].includes(v)) return 'No such bank'; e.bank = v; return ''; }
    if (k === 'drum') { if (own('science')) return own('science'); if (!num(v.i, 0, 2) || !num(v.n, 0, 4)) return 'Out of range'; e.drums[v.i] = v.n; e.solve = false; return ''; }
    if (k === 'power') {
      if (own('engineering')) return own('engineering');
      if (!SYSTEMS.includes(v.sys) || !num(v.n, 0, 4)) return 'Out of range';
      if (used(s) - s.power[v.sys] + v.n > supply(R, s)) return 'No power left in reserve';
      s.power[v.sys] = v.n; fitShields(R, s); if (s.power.transporter < 2) e.party = false; if (!s.power.sensors) e.jam = false; return '';
    }
    if (k === 'lock') { if (own('security')) return own('security'); if (!['fore', 'mid', 'aft'].includes(v)) return 'No such section'; s.locks[v] = !s.locks[v]; return ''; }
    if (k === 'team') {
      const t = s.teams[v.team];
      if (!t || TEAMS[v.team] !== from) return 'Not your team';
      if (!R.rooms[v.room]) return 'No such room';
      if (t.stress >= R.stress_max) return 'That team is shaken: it needs help first';
      if (s.moved[v.team]) { t.room = s.moved[v.team]; delete s.moved[v.team]; }
      if (t.room === v.room) return '';
      s.moved[v.team] = t.room; t.room = v.room; return '';
    }
    if (k === 'fixed') {
      if (own('repair')) return own('repair');
      if (!s.damage[v] || !Object.keys(TEAMS).some(t => TEAMS[t] === 'repair' && s.teams[t].room === v)) return 'Send a repair team there first';
      delete s.damage[v]; s.extraTime = 0; say(s, 'good', 'repair', 'Working again', v); return '';
    }
    if (k === 'fumbled') {
      if (own('repair')) return own('repair');
      const t = Object.keys(TEAMS).find(t => TEAMS[t] === 'repair' && s.teams[t].room === v);
      if (!t) return 'No repair team there';
      s.teams[t].stress = Math.min(R.stress_max, s.teams[t].stress + 1); s.extraTime = 0; return '';
    }
    return 'Unknown command';
  }
  /** Where the helm's setting would put the ship: the chart's ghost and the move itself are the same steps. */
  function ghost(R, s) {
    const g = { q: s.ship.q, r: s.ship.r, dir: (s.ship.dir + s.set.turn + 6) % 6 };
    step(s, g, s.foe, Math.min(s.set.throttle, s.power.engines, 3));
    return g;
  }
  function fitShields(R, s) {
    const e = s.set;
    for (const k of ['aft', 'port', 'stbd', 'fore']) while (e.fore + e.port + e.stbd + e.aft > s.power.shields * R.shield_charge_per_chip && e[k] > 0) e[k]--;
  }
  const say = (s, tone, who, text, room) => s.log.push({ tone, who, text, room: room || '' });
  function roll(s, n, faces, reroll) {
    const d = [];
    for (let i = 0; i < n; i++) d.push(1 + Math.floor(rnd(s) * 6));
    if (reroll && s.rerolls && d.some(x => x > faces)) { s.rerolls--; for (let i = 0; i < n; i++) if (d[i] > faces) d[i] = 1 + Math.floor(rnd(s) * 6); }
    return { dice: d, faces, hits: d.filter(x => x <= faces).length };
  }

  /** Play the round out in a fixed order: rooms, helm, raider moves, our fire, theirs, boarders, heat. */
  function resolve(R, s) {
    if (s.over) return s;
    const e = s.set, V = view(R, s), foe = s.foe, intent = INTENTS[s.intent];
    s.log = []; s.dice = null; s.boost = 0;
    let decoy = 0, armed = 0;
    if (works(s, 'warpcore')) { s.boost = 2; s.heat++; say(s, 'good', 'engineering', 'Warp core boosted: 2 more power next round', 'warpcore'); }
    if (works(s, 'torpedo') && s.loaded < 2) { s.loaded++; say(s, 'good', 'weapons', 'Torpedo loaded', 'torpedo'); }
    if (works(s, 'airlock') && s.hull < R.hull_max) { s.hull++; say(s, 'good', 'repair', 'Spacewalk patched 1 hull', 'airlock'); }
    if (works(s, 'shuttle')) { decoy = 1; say(s, 'good', 'helm', 'Shuttle flies as a decoy', 'shuttle'); }
    if (works(s, 'armory')) armed = 1;
    if (works(s, 'recreation') && s.rerolls < 2) { s.rerolls++; say(s, 'good', 'weapons', 'Steam blown off: 1 reroll banked', 'recreation'); }
    if (works(s, 'holodeck')) { s.extraTime = 15; say(s, 'good', 'repair', 'Repair rehearsed: 15 s more on the next one', 'holodeck'); }
    const ids = Object.keys(TEAMS), calm = (t, n) => { s.teams[t].stress = Math.max(0, s.teams[t].stress - n); };
    if (works(s, 'kitchen')) { ids.forEach(t => calm(t, 1)); say(s, 'good', 'repair', 'Hot meal: every team drops 1 stress', 'kitchen'); }
    // medical and the psych ward take in shaken teams too: that is what they are for
    for (const t of ids) if (s.teams[t].room === 'medical' && !s.damage.medical && !s.fires.medical) calm(t, 2);
    if (!s.damage.psych && !s.fires.psych && ids.some(t => s.teams[t].room === 'psych')) calm(ids.slice().sort((a, b) => s.teams[b].stress - s.teams[a].stress || (a < b ? -1 : 1))[0], 2);
    if (works(s, 'environment')) { const f = Object.keys(s.fires).sort()[0]; if (f) { delete s.fires[f]; say(s, 'good', 'engineering', 'Fire put out', f); } }

    // helm, then the raider
    Object.assign(s.ship, ghost(R, s));
    if (!foe.stunned) {
      const to = bearing(foe, s.ship), d = (to - foe.dir + 6) % 6;
      foe.dir = (foe.dir + (d === 0 ? 0 : d <= 3 ? 1 : 5)) % 6;
      if (intent.id === 'flank') foe.dir = (foe.dir + (rnd(s) < 0.5 ? 1 : 5)) % 6;
      if (dist(foe, s.ship) > 1) step(s, foe, s.ship, Math.max(0, Math.min(intent.speed, R.raider.speed - foe.engines)));
    }
    const range = dist(s.ship, foe), side = sideOf(s.ship, foe);

    // our fire
    const sh = shot(R, s, range, side);
    if (sh.dice) {
      const r = roll(s, sh.dice, sh.faces, true), crit = V.solved && e.aim === AIMS.indexOf(s.weak) && r.hits > 0;
      foe.hull -= r.hits + (crit ? 2 : 0);
      s.dice = { ours: r };
      say(s, r.hits ? 'good' : 'dim', 'weapons', `Beams: ${r.hits} hit${r.hits === 1 ? '' : 's'}${crit ? ', and 2 more on the weak point' : ''}`);
      if (r.hits >= 2 && e.aim === 1) { foe.guns = Math.min(3, foe.guns + 1); say(s, 'good', 'weapons', 'Raider lost a gun'); }
      if (r.hits >= 2 && e.aim === 2) { foe.engines = Math.min(2, foe.engines + 1); say(s, 'good', 'weapons', 'Raider slowed'); }
      foe.shieldsDown = r.hits >= 2 && e.aim === 3 ? 1 : 0;
    } else { foe.shieldsDown = 0; if (s.power.weapons) say(s, 'dim', 'weapons', side === e.bank ? 'Out of beam range' : `The ${e.bank === 'stbd' ? 'starboard' : e.bank} beams did not bear`); }
    if (e.torpedo && s.loaded) {
      s.loaded--;
      if (side === 'fore' && range <= R.torpedo_range_hexes) { foe.hull -= R.torpedo_damage; say(s, 'good', 'weapons', `Torpedo hit for ${R.torpedo_damage}`); } else say(s, 'dim', 'weapons', 'Torpedo missed: it only fires ahead');
    }
    if (e.party && s.power.transporter >= 2 && works(s, 'transporter')) {
      if (!e.window) say(s, 'bad', 'security', 'Beam blocked: our own shields were up');
      else { foe.stunned = 2; say(s, 'good', 'security', 'Boarding party aboard: the raider cannot act', 'transporter'); }
    }
    foe.hull = Math.max(0, foe.hull);
    if (e.hail && foe.hull > 0 && foe.hull <= R.raider.surrender_hull && V.tuned) { s.over = 'won'; say(s, 'good', 'sensors', 'The raider answers the hail and surrenders'); }
    if (foe.hull <= 0) { s.over = 'won'; say(s, 'good', 'weapons', 'The raider breaks up'); }

    // the raider's fire, one shield side soaking it
    if (!s.over && !foe.stunned) {
      const n = Math.max(1, R.raider.dice + intent.dice - foe.guns - decoy - (e.evade && s.power.engines >= 2 ? 1 : 0) - (e.jam && s.power.sensors ? 1 : 0));
      const r = roll(s, n, clamp(R.raider.hit_faces - (range > R.far_range_hexes ? 1 : 0), 1, 5)), up = e.window ? 0 : e[side], through = Math.max(0, r.hits - up);
      s.dice = Object.assign(s.dice || {}, { theirs: r });
      say(s, through ? 'bad' : 'good', 'shields', `Raider fire on our ${side === 'stbd' ? 'starboard' : side}: ${r.hits} hit${r.hits === 1 ? '' : 's'}, ${Math.min(up, r.hits)} soaked`);
      s.hull -= through;
      for (let i = 0; i < through; i++) if (rnd(s) < 0.7) hurt(R, s, side);
      if (intent.id === 'board' && range <= 3 && (up === 0 || through)) {
        const open = Object.keys(R.rooms).filter(k => R.rooms[k].side === side && !s.boarders[k]);
        if (open.length) { const k = pick(s, open); s.boarders[k] = 2; say(s, 'bad', 'security', 'Boarders aboard', k); }
      }
    } else if (foe.stunned) foe.stunned--;

    // boarders: a security team fights, a locked section holds them
    for (const k of Object.keys(s.boarders).sort()) {
      const squad = ids.filter(t => TEAMS[t] === 'security' && s.teams[t].room === k && s.teams[t].stress < 3);
      if (squad.length) {
        const r = roll(s, squad.length * 2 + armed, 3);
        s.boarders[k] -= r.hits; squad.forEach(t => { s.teams[t].stress = Math.min(3, s.teams[t].stress + 1); });
        if (s.boarders[k] <= 0) { delete s.boarders[k]; say(s, 'good', 'security', 'Boarders repelled', k); }
      } else if (!s.locks[(R.section || {})[k]]) { s.damage[k] = 1; s.hull--; say(s, 'bad', 'security', 'Boarders wreck the room', k); }
    }
    // fire, heat, strain
    for (const k of Object.keys(s.fires).sort()) { if (!s.damage[k]) { s.damage[k] = 1; say(s, 'bad', 'repair', 'Fire breaks the room', k); } }
    for (const t of ids) if (s.fires[s.teams[t].room]) s.teams[t].stress = Math.min(3, s.teams[t].stress + 1);
    if (!s.power.life || s.damage.environment) { ids.forEach(t => { s.teams[t].stress = Math.min(3, s.teams[t].stress + 1); }); say(s, 'bad', 'engineering', 'Air is going stale: every team gains 1 stress', 'environment'); }
    s.heat = Math.max(0, s.heat + R.output_heat[s.output] - (e.vent ? R.vent_heat : 0));
    if (e.vent) { s.boost -= 2; say(s, 'dim', 'engineering', 'Heat vented: 2 less power next round'); }
    if (s.heat >= R.heat_max) { s.heat = R.heat_max - 3; s.hull -= 2; s.damage.warpcore = 1; say(s, 'bad', 'engineering', 'Core overheats: 2 hull lost', 'warpcore'); }
    s.hull = Math.max(0, s.hull);
    if (!s.over && s.hull <= 0) { s.over = 'lost'; say(s, 'bad', 'helm', 'The ship is lost'); }
    if (!s.over && s.round >= R.rounds_max) { s.over = 'draw'; say(s, 'dim', 'sensors', 'The raider slips away'); }
    if (s.over) return s;
    s.round++; s.ready = {}; s.calls = {};
    Object.assign(e, { evade: false, hail: false, torpedo: false, vent: false, window: false, solve: false, party: false, turn: 0 });
    deal(R, s);
    for (const p of ['transporter', 'life', 'engines', 'sensors', 'shields', 'weapons']) while (used(s) > supply(R, s) && s.power[p] > 0) s.power[p]--;
    fitShields(R, s);
    if (!s.power.sensors) e.jam = false;
    return s;
  }
  function hurt(R, s, side) {
    const all = Object.keys(R.rooms).filter(k => R.rooms[k].side === side), ok = all.filter(k => !s.damage[k]);
    const k = pick(s, ok.length ? ok : all);
    s.damage[k] = 1;
    if (rnd(s) < 0.35) s.fires[k] = 1;
    say(s, 'bad', 'repair', s.fires[k] ? 'Hit and burning' : 'Knocked out', k);
    for (const t of Object.keys(TEAMS)) if (s.teams[t].room === k) s.teams[t].stress = Math.min(3, s.teams[t].stress + 1);
  }

  const api = { newGame, apply, ghost, resolve, view, dist, bearing, sideOf, supply, works, DIRS, SYSTEMS, STATIONS, AIMS, TEAMS, INTENTS, RADIUS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TabletopRules = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
