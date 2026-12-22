/* Star Crew tabletop: the page. It owns what is drawn and touched, and no rule.
 *
 * Every control sends one command to TabletopRules.apply() and every readout comes from TabletopRules.view(), the same
 * two calls a networked client makes to its host, so this page can become a client without changing a console. The still
 * art is one Blender plate per half console; this file lays needles, pointers, handles, chips, lamps, text and screens
 * over it, placed from the same data/tabletop/consoles.json the plates were modelled from.
 */
(function () {
  'use strict';
  const $ = i => document.getElementById(i), T = JSON.parse($('tabletop').textContent), IMG = T.images, Rl = window.TabletopRules, R = T.rules;
  const ST = T.consoles.stations, W = T.consoles.half_w_px, H = T.consoles.half_h_px, by = Object.fromEntries(ST.map(s => [s.id, s]));
  const NAME = Object.fromEntries(T.ship.rooms.map(r => [r.id, r.name]));
  R.section = Object.fromEntries(T.ship.rooms.map(r => [r.id, r.section]));
  const POWER = { helm: 'engines', sensors: 'sensors', weapons: 'weapons', shields: 'shields', science: 'sensors', security: 'transporter', repair: 'life' };
  const CHIP = { engines: 'helm', sensors: 'sensors', weapons: 'weapons', shields: 'shields', transporter: 'security', life: 'repair' };
  const SHORT = { helm: 'He', sensors: 'Se', weapons: 'We', engineering: 'En', shields: 'Sh', science: 'Sc', security: 'Gd', repair: 'Rp' };
  const NEED = { 'weapons>sensors': 'What is the shield frequency?', 'weapons>science': 'Where is the weak point?', 'weapons>helm': 'Turn us so a bank bears', 'weapons>repair': 'Load a torpedo', 'shields>sensors': 'Which side will it fire on?', 'science>sensors': 'Read me the three bands', 'helm>sensors': 'What will the raider do?', 'security>shields': 'Open a shield window', 'security>engineering': 'Transporter needs 2 power', 'engineering>repair': 'Send a team to the core', 'repair>security': 'Clear that room for my team', 'sensors>engineering': 'I need more power', 'helm>engineering': 'I need more power', 'weapons>engineering': 'I need more power', 'shields>engineering': 'I need more power', 'science>engineering': 'Sensors need 2 power', 'shields>helm': 'Which way are you turning?', 'weapons>shields': 'Is the window open?', 'repair>engineering': 'Keep life support powered' };
  const SEC = { fore: 'Fore', mid: 'Middle', aft: 'Aft' }, SIDE = { fore: 'ahead', aft: 'astern', port: 'to port', stbd: 'to starboard' };
  let S, view = 'table', team = { security: 's1', repair: 'r1' }, job = '', upd = [], drag = null, sound = true, clock = 0, last = null;
  const seedNow = () => (Date.now() ^ (performance.now() * 1000)) >>> 0;

  // ---- small helpers
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const tx = (x, y, s, size = 24, fill = '#efe4c8', anchor = 'middle', extra = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" font-weight="700" ${extra}>${esc(s)}</text>`;
  const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.substr(i, 2), 16) * (1 - t) + parseInt(b.substr(i, 2), 16) * t).toString(16).padStart(2, '0')).join('');
  const toast = m => { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2600); };
  let ac; function click(f = 1) { if (!sound) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); const n = ac.sampleRate * .03 | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); let r = 9871; for (let i = 0; i < n; i++) { r = Math.imul(r ^ (r >>> 13), 1597334677) + i; d[i] = ((r >>> 0) / 2147483648 - 1) * Math.exp(-i / n * 9); } const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; s.playbackRate.value = f; g.gain.value = .22; s.connect(g).connect(ac.destination); s.start(); } catch (e) { sound = false; } }
  function send(from, k, v, quiet) { const why = Rl.apply(R, S, from, { k, v }); if (why) { if (!quiet) toast(why); } else click(k === 'power' ? .7 : 1.2); refresh(); return !why; }
  const chip = (x, y, r, col) => `<g><circle cx="${x + 2}" cy="${y + 4}" r="${r}" fill="#000" opacity=".45"/><circle cx="${x}" cy="${y}" r="${r}" fill="${col}"/><circle cx="${x}" cy="${y}" r="${r * .86}" fill="none" stroke="#fff4d8" stroke-width="${r * .22}" stroke-dasharray="${r * .5} ${r * .4}"/><circle cx="${x}" cy="${y}" r="${r * .58}" fill="${mix(col, '#ffffff', .22)}"/><path d="M${x - r * .16} ${y - r * .36}L${x + r * .22} ${y - r * .36}L${x + r * .04} ${y - r * .04}H${x + r * .26}L${x - r * .14} ${y + r * .42}L${x - r * .02} ${y + r * .08}H${x - r * .26}Z" fill="#fff8e0"/></g>`;
  const pawn = (x, y, s, col, n) => `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cx="4" cy="7" rx="30" ry="12" fill="#000" opacity=".5"/><path d="M-26 4C-26 -14 -12 -16 -10 -34A17 17 0 1 1 10 -34C12 -16 26 -14 26 4A26 10 0 0 1 -26 4Z" fill="${col}" stroke="#120e0a" stroke-width="3"/><path d="M-17 2C-16 -12 -5 -18 -5 -36A10 10 0 0 1 -9 -52" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="5" stroke-linecap="round"/><text y="0" font-size="24" font-weight="700" text-anchor="middle" fill="#fff">${n}</text></g>`;

  // ---- the space map, one drawing for the table and the helm
  const hx = (q, r, s) => [1.5 * q * s, Math.sqrt(3) * (r + q / 2) * s];
  const hull = (x, y, dir, s, fill, foe) => `<g transform="translate(${x} ${y}) rotate(${30 + dir * 60}) scale(${s})">${foe ? '<path d="M26 0L4 -9L-12 -26L-22 -24L-14 -7L-20 0L-14 7L-22 24L-12 26L4 9Z"' : '<path d="M28 0L16 -9L-10 -13L-24 -9V9L-10 13L16 9Z"'} fill="${fill}" stroke="#120e0a" stroke-width="2.5"/><circle cx="${foe ? 6 : 12}" r="4" fill="#fff8d8"/></g>`;
  function space(w, h, o) {
    const s = Math.min(w / (1.5 * 10 + 2.2), h / (Math.sqrt(3) * 11.2)), cx = w / 2, cy = h / 2; let g = '';
    const V = Rl.view(R, S), P = (q, r) => { const [x, y] = hx(q, r, s); return [cx + x, cy + y]; }, me = { q: 0, r: 0 };
    for (let q = -5; q <= 5; q++) for (let r = -5; r <= 5; r++) if (Rl.dist({ q, r }, me) <= 5) {
      const [x, y] = P(q, r), pts = [0, 1, 2, 3, 4, 5].map(i => (x + Math.cos(i * Math.PI / 3) * s * .95).toFixed(1) + ',' + (y + Math.sin(i * Math.PI / 3) * s * .95).toFixed(1)).join(' ');
      const same = q === S.ship.q && r === S.ship.r, arc = !same && o.arc && Rl.sideOf(S.ship, { q, r }) === o.arc && Rl.dist(S.ship, { q, r }) <= R.beam_range_hexes;
      g += `<polygon points="${pts}" fill="${arc ? '#4a2520' : '#121a28'}" stroke="#2c3d58" stroke-width="1.5"/>`;
    }
    if (o.ghost) { const e = Rl.ghost(R, S), [x, y] = P(e.q, e.r), [x0, y0] = P(S.ship.q, S.ship.r); g += `<path d="M${x0} ${y0}L${x} ${y}" stroke="#8fc0f4" stroke-width="4" stroke-dasharray="9 8"/><g opacity=".6">${hull(x, y, e.dir, s / 34, '#8fc0f4')}</g>`; }
    const [a, b] = P(S.ship.q, S.ship.r), [c, d] = P(S.foe.q, S.foe.r); void V;
    return g + hull(a, b, S.ship.dir, s / 30, '#efe4c8') + hull(c, d, S.foe.dir, s / 30, '#d8483a', 1);
  }

  // ---- the ship board, one drawing for the table, security and repairs
  function board(w, h, sel, rooms) {
    const X = v => v * w, Y = v => v * h, k = w / 2400; let g = `<image href="${IMG['ship/board']}" width="${w}" height="${h}" preserveAspectRatio="none"/>`;
    for (const id in T.board.rooms) {
      const b = T.board.rooms[id], pts = b.outline.map(p => X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join(' '), [cx, cy] = [X(b.centre[0]), Y(b.centre[1])];
      if (S.locks[R.section[id]]) g += `<polygon points="${pts}" fill="#6b4a80" fill-opacity=".28" stroke="#c79aec" stroke-width="${7 * k}" stroke-dasharray="${26 * k} ${14 * k}"/>`;
      if (S.damage[id]) g += `<polygon points="${pts}" fill="#a01810" fill-opacity=".42" stroke="#ff5a40" stroke-width="${9 * k}"/><path transform="translate(${cx - 62 * k} ${cy - 30 * k}) scale(${1.5 * k})" d="M0 -34L10 -12L34 -14L16 4L28 28L4 16L-14 34L-12 8L-36 0L-12 -10Z" fill="#ff8a4a" stroke="#2a0c06" stroke-width="4"/>`;
      if (S.fires[id]) g += `<path transform="translate(${cx + 62 * k} ${cy - 40 * k}) scale(${1.7 * k})" d="M0 34C-26 30 -26 4 -10 -10C-10 2 -2 2 0 -6C2 -20 -6 -26 -2 -38C18 -28 28 -4 24 12C22 28 12 34 0 34Z" fill="#ffb02a" stroke="#7a1c08" stroke-width="5"/>`;
      if (rooms) g += `<polygon class="hit" tabindex="0" role="button" aria-label="${NAME[id]}" data-room="${id}" points="${pts}" ${sel === id ? 'style="fill:#ffd98a22;stroke:#ffd98a;stroke-width:' + 8 * k + '"' : ''}/>`;
    }
    const seen = {};
    for (const t in S.teams) { const u = S.teams[t], n = seen[u.room] = (seen[u.room] || 0) + 1, c = T.board.rooms[u.room].centre; g += `<g style="pointer-events:none">${pawn(X(c[0]) + (n * 62 - 70) * k, Y(c[1]) + 30 * k, 1.35 * k, by[Rl.TEAMS[t]].enamel, t[1])}${[0, 1, 2].slice(0, u.stress).map(i => `<circle cx="${X(c[0]) + (n * 62 - 90 + i * 20) * k}" cy="${Y(c[1]) + 56 * k}" r="${8 * k}" fill="#ffd23a" stroke="#2a1c06" stroke-width="${2.5 * k}"/>`).join('')}</g>`; }
    for (const id in S.boarders) for (let i = 0; i < S.boarders[id]; i++) { const c = T.board.rooms[id].centre; g += `<g style="pointer-events:none">${pawn(X(c[0]) + (i * 58 - 78) * k, Y(c[1]) + 112 * k, 1.15 * k, '#1c1a18', '!')}</g>`; }
    return g;
  }

  // ---- glyphs for the raider's hull bands: Sensors sees the shape, Science's library has its number
  const GLYPH = ['<circle r="20" fill="none" stroke-width="7"/>', '<path d="M0 24V-2M0 -2L-18 -24M0 -2L18 -24" fill="none" stroke-width="7"/>', '<path d="M0 -26L7 -8L26 -8L11 4L17 24L0 12L-17 24L-11 4L-26 -8L-7 -8Z" stroke-width="3" fill="none"/>', '<path d="M-26 0C-18 -26 -8 -26 0 0S18 26 26 0" fill="none" stroke-width="7"/>', '<path d="M-22 -14H22M-22 0H22M-22 14H22" fill="none" stroke-width="7"/>'];
  const glyph = (n, x, y, col, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})" stroke="${col}" stroke-linecap="round" stroke-linejoin="round">${GLYPH[(n * 2 + S.round) % 5]}</g>`;
  const PH = { sensors: '#8dffc4', science: '#c8f08a', weapons: '#ffb08a', engineering: '#ffd07a', shields: '#a8dcff', helm: '#9cc8ff', security: '#d8b4ff', repair: '#ffc08a' };
  const wave = (n, ph, w, y, amp, col, extra = '') => { let d = ''; for (let i = 0; i <= 120; i++) d += (i ? 'L' : 'M') + (i / 120 * w).toFixed(1) + ' ' + (y - Math.sin(i / 120 * Math.PI * (3 + n) + ph * Math.PI / 4) * amp).toFixed(1); return `<path d="${d}" fill="none" stroke="${col}" ${extra}/>`; };
  const grid = (w, h, col) => { let d = ''; for (let i = 1; i < 8; i++) d += `M${w * i / 8} 0V${h}`; for (let i = 1; i < 5; i++) d += `M0 ${h * i / 5}H${w}`; return `<path d="${d}" stroke="${col}" stroke-opacity=".16" stroke-width="1.5"/>`; };
  const facts = rows => rows.map((r, i) => { const y = 46 + i * 62; return tx(24, y, r[0], 22, r[2] ? '#7d8f88' : '#a9c8ba', 'start') + (r[2] ? tx(560, y, r[2], 22, '#e8a05a', 'end') : typeof r[1] === 'string' && r[1][0] === '<' ? r[1] : tx(560, y, r[1], 28, '#d8ffe8', 'end')) + `<path d="M24 ${y + 18}H560" stroke="#fff" stroke-opacity=".1"/>`; }).join('');

  const SCREEN = {
    chart: (V, w, h) => space(w, h - 60, { ghost: 1 }) + tx(24, h - 24, `Raider ${SIDE[V.side]}, ${V.range} away`, 26, PH.helm, 'start') + tx(w - 24, h - 24, `Top speed ${V.maxSpeed}`, 26, PH.helm, 'end'),
    scope(V, w, h) {
      const c = PH.sensors; if (!S.power.sensors) return grid(w, h, c) + tx(w / 2, h / 2, 'No power to sensors', 32, '#e8a05a');
      return grid(w, h, c) + wave(S.freq, S.phase, w, h / 2, 104, '#ff9a5a', 'stroke-width="13" stroke-opacity=".5"') + `<g style="filter:drop-shadow(0 0 6px ${c})">${wave(S.set.freq, S.set.phase, w, h / 2, 104, c, 'stroke-width="5"')}</g>` + tx(24, 40, V.tuned ? 'Locked on' : 'Lay the green trace on the orange', 24, V.tuned ? '#d8ffe8' : c, 'start');
    },
    intercept(V, w) {
      const no = 'Tune the scope', more = 'Needs 2 free power';
      return facts([['Shield frequency', String(S.freq + 1), V.tuned ? '' : no], ['Next move', Rl.INTENTS[S.intent].text, V.tuned ? (V.showIntent ? '' : 'Needs 1 free power') : no], ['Raider is', SIDE[V.side] + ', ' + V.range + ' away', V.tuned ? '' : no], ['Hull bands', S.bands.map((n, i) => glyph(n, 384 + i * 76, 222, '#d8ffe8', .95)).join(''), V.tuned ? (V.showBands ? '' : more) : no]]) + `<rect width="${w}" height="0"/>`;
    },
    target(V, w, h) {
      const cx = 200, cy = h / 2, r = 156, c = PH.weapons, sec = (a, b, on) => { const p = d => `${cx + Math.cos(d * Math.PI / 180) * r} ${cy + Math.sin(d * Math.PI / 180) * r}`; return `<path d="M${cx} ${cy}L${p(a)}A${r} ${r} 0 0 1 ${p(b)}Z" fill="${c}" fill-opacity="${on ? .34 : .07}" stroke="${c}" stroke-width="2"/>`; };
      const e = S.set.bank, rel = (Rl.bearing(S.ship, S.foe) - S.ship.dir) * 60 - 90, d = Math.min(1, V.range / 8) * r, bx = cx + Math.cos(rel * Math.PI / 180) * d, b = cy + Math.sin(rel * Math.PI / 180) * d;
      return sec(-120, -60, e === 'fore') + sec(-60, 60, e === 'stbd') + sec(120, 240, e === 'port') + sec(60, 120, 0) + `<circle cx="${cx}" cy="${cy}" r="${r * R.beam_range_hexes / 8}" fill="none" stroke="${c}" stroke-opacity=".5" stroke-dasharray="6 7" stroke-width="2"/>` + hull(cx, cy, 4, 1, '#efe4c8').replace('rotate(270)', 'rotate(-90)') + `<circle cx="${bx}" cy="${b}" r="15" fill="#ff5a40" stroke="#fff" stroke-width="3"/>`
        + tx(384, 66, V.shot.bear ? 'Bank bears' : 'Does not bear', 30, V.shot.bear ? '#d8ffe8' : '#e8a05a', 'start') + tx(384, 108, `Range ${V.range} of ${R.beam_range_hexes}`, 24, c, 'start') + tx(384, 168, `Raider hull ${S.foe.hull}`, 24, c, 'start') + tx(384, 204, `Guns lost ${S.foe.guns}`, 24, c, 'start') + tx(384, 262, `Torpedoes ${S.loaded}`, 24, c, 'start') + tx(384, 298, 'Helm moves first', 22, '#a98a78', 'start');
    },
    core(V, w, h) {
      const g = (S.output + 1) / 5, hot = S.heat / R.heat_max, col = mix('#4fd0ff', '#ff5a2a', Math.min(1, hot * hot)); let s = '';
      for (let i = 0; i < 5; i++) s += `<rect x="${w / 2 - 62}" y="${22 + i * 46}" width="124" height="34" rx="15" fill="${col}" opacity="${i >= 4 - S.output ? .95 : .14}" ${i >= 4 - S.output ? `style="filter:drop-shadow(0 0 ${8 + 14 * g}px ${col})"` : ''}/>`;
      return s + tx(w / 2, 290, `${V.supply} power`, 34, '#ffe9b8') + tx(w / 2, 318, S.damage.warpcore ? 'Core damaged: 2 less' : S.boost ? `Boost ${S.boost > 0 ? '+' : ''}${S.boost}` : '', 21, '#e8a05a');
    },
    facings(V, w, h) {
      const cx = w / 2, cy = h / 2 - 10, e = S.set, arc = (a, k) => { let s = ''; for (let i = 0; i < R.shield_max; i++) { const r = 168 + i * 21, p = d => `${cx + Math.cos(d * Math.PI / 180) * r} ${cy + Math.sin(d * Math.PI / 180) * r}`; s += `<path d="M${p(a - 41)}A${r} ${r} 0 0 1 ${p(a + 41)}" fill="none" stroke="${PH.shields}" stroke-width="13" opacity="${!e.window && i < e[k] ? .95 : .1}"/>`; } return s; };
      return arc(-90, 'fore') + arc(0, 'stbd') + arc(90, 'aft') + arc(180, 'port') + `<image href="${IMG['ship/board']}" x="${cx - 160}" y="${cy - 80}" width="320" height="160" transform="rotate(-90 ${cx} ${cy})"/>` + tx(cx, h - 20, e.window ? 'Window open: no shields' : 'Ask Sensors where it will be', 26, e.window ? '#ff9a7a' : PH.shields);
    },
    spectrum(V, w, h) {
      const c = PH.science, e = S.set.drums; let s = grid(w, h, c);
      for (let i = 0; i < 3; i++) { const x = 100 + i * 194; s += `<rect x="${x - 72}" y="34" width="144" height="216" rx="14" fill="${c}" fill-opacity=".08" stroke="${c}" stroke-width="3"/>` + glyph(e[i], x, 118, '#f0ffd8', 2) + tx(x, 226, String(e[i] + 1), 42, c); }
      return s + tx(w / 2, 298, V.solved ? 'Solved' : 'Dial in the bands Sensors reads out', 25, V.solved ? '#f0ffd8' : c);
    },
    library(V, w) {
      const c = PH.science; let s = tx(24, 42, V.solved ? 'Weak point found' : 'Known hull bands', 28, '#f0ffd8', 'start');
      if (V.solved) return s + tx(w / 2, 170, { guns: 'Its guns', engines: 'Its engines', shields: 'Its shields' }[S.weak], 66, '#fff') + tx(w / 2, 236, 'Tell Weapons where to aim', 28, c) + tx(w / 2, 280, 'Any beam hit there does 2 more', 24, c);
      for (let n = 0; n < 5; n++) { const x = 70 + n * 111; s += `<rect x="${x - 48}" y="76" width="96" height="156" rx="12" fill="${c}" fill-opacity=".1" stroke="${c}" stroke-width="2"/>` + glyph(n, x, 128, '#f0ffd8', 1.15) + tx(x, 212, String(n + 1), 38, c); }
      return s + tx(w / 2, 286, 'Right bands show on the dial', 24, c) + tx(w / 2, 322, S.power.sensors < 2 ? 'Sensors need 2 power first' : V.tuned ? '' : 'Sensors must tune in first', 24, '#e8a05a');
    },
    deck(V, w, h, st) {
      const t = team[st], u = S.teams[t], r = R.rooms[u.room];
      return board(w, w / 2, u.room, 1) + tx(24, w / 2 + 42, `Team ${t[1]}: ${NAME[u.room]}`, 30, '#fff4d8', 'start') + tx(24, w / 2 + 78, S.damage[u.room] ? 'This room is broken' : S.fires[u.room] ? 'This room is burning' : r.action || 'Standing by', 23, S.damage[u.room] || S.fires[u.room] ? '#ff9a7a' : PH[st], 'start') + tx(24, w / 2 + 114, u.stress >= 3 ? 'Shaken: must recover' : S.moved[t] ? 'Moving this round. Tap a room to change' : 'Tap a room to send them', 23, '#a99f88', 'start');
    },
    watch(V, w) {
      const b = Object.keys(S.boarders); let s = tx(24, 42, b.length ? 'Boarders aboard' : 'No boarders aboard', 28, '#f4e8ff', 'start');
      b.slice(0, 3).forEach((k, i) => { s += tx(24, 90 + i * 40, NAME[k], 26, PH.security, 'start') + tx(w - 24, 90 + i * 40, `${S.boarders[k]} left${S.locks[R.section[k]] ? ', locked in' : ''}`, 26, S.locks[R.section[k]] ? '#8fd68a' : '#ff9a7a', 'end'); });
      const ok = (x, y, on, t) => `<circle cx="${x}" cy="${y - 8}" r="11" fill="${on ? '#8fd68a' : '#4a3a55'}"/>` + tx(x + 22, y, t, 22, on ? '#f4e8ff' : '#a99f88', 'start');
      return s + tx(24, 206, 'To beam over', 22, '#a99f88', 'start') + ok(36, 246, S.power.transporter >= 2, '2 power') + ok(166, 246, Rl.works(S, 'transporter'), 'Team on the pad') + ok(384, 246, S.set.window, 'Shield window');
    },
    jobs(V, w) {
      const js = Object.keys(S.damage).concat(Object.keys(S.fires).filter(k => !S.damage[k])); if (!js.includes(job)) job = js[0] || '';
      if (!js.length) return tx(w / 2, 170, 'Nothing is broken', 34, '#fff4d8') + tx(w / 2, 214, 'Put teams where they help the crew', 25, PH.repair);
      return js.slice(0, 5).map((k, i) => { const here = Object.keys(S.teams).some(t => t[0] === 'r' && S.teams[t].room === k), y = 10 + i * 71; return `<rect x="12" y="${y}" width="${w - 24}" height="62" rx="12" fill="${PH.repair}" fill-opacity="${k === job ? .26 : .07}" stroke="${PH.repair}" stroke-width="${k === job ? 3 : 1}"/>` + tx(32, y + 40, NAME[k], 27, '#fff4d8', 'start') + tx(w - 32, y + 40, S.fires[k] && !S.damage[k] ? 'Burning' : here ? 'Team there' : 'Nobody there', 23, here ? '#8fd68a' : '#ff9a7a', 'end') + `<rect class="hit" tabindex="0" role="button" aria-label="${NAME[k]}" data-job="${k}" x="12" y="${y}" width="${w - 24}" height="62"/>`; }).join('');
    },
  };
  const GAUGE = { range: V => V.range, speed: () => S.power.engines, signal: V => V.signal, dice: V => V.shot.dice, hit: V => V.shot.dice ? V.shot.faces / 6 * 100 : 0, heat: () => S.heat, pool: V => V.poolLeft, match: V => V.showBands ? V.bandsRight : 0, threat: () => Object.values(S.boarders).reduce((a, b) => a + b, 0), hull: () => S.hull };
  // key: [station flag or handler, top line, second line, lit colour]
  const flag = (k, a, b, col) => ({ on: () => S.set[k], text: () => [a, S.set[k] && b[1] || b[0]], tap: st => send(st, k, !S.set[k]), col });
  const bank = (id, a) => ({ on: () => S.set.bank === id, text: () => [a, 'beams'], tap: st => send(st, 'bank', id), col: '#ff6a4a' });
  const tk = (t, st) => ({ on: () => team[st] === t, text: () => ['Team ' + t[1], S.teams[t].stress ? `stress ${S.teams[t].stress}` : 'calm'], tap: () => { team[st] = t; click(); refresh(); }, col: by[st].enamel });
  const lk = (s) => ({ on: () => S.locks[s], text: () => [SEC[s], S.locks[s] ? 'locked' : 'open'], tap: st => send(st, 'lock', s), col: '#b08ae0' });
  const KEY = {
    evade: flag('evade', 'Evade', ['needs 2 power', 'weaving'], '#6ab0ff'), jam: flag('jam', 'Jam its guns', ['uses 1 sensor power', 'jamming'], '#5ae0a8'), hail: flag('hail', 'Hail the raider', [`gives up at hull ${R.raider.surrender_hull}`, 'channel open'], '#5ae0a8'),
    bank_port: bank('port', 'Port'), bank_fore: bank('fore', 'Fore'), bank_stbd: bank('stbd', 'Starboard'), torpedo: { on: () => S.set.torpedo, text: () => ['Fire torpedo', S.loaded ? `${S.loaded} loaded, fires ahead` : 'none loaded: ask Repair'], tap: st => send(st, 'torpedo', !S.set.torpedo), col: '#ff6a4a' },
    vent: flag('vent', 'Vent heat', ['-4 heat, -2 power', 'venting'], '#ffb03a'), window: flag('window', 'Shield window', ['opens for a beam', 'shields down'], '#ff9a5a'), solve: flag('solve', 'Solve', ['when all 3 match', 'weak point found'], '#a8e05a'),
    party: flag('party', 'Beam party over', ['stops the raider', 'on the pad'], '#c79aec'), team_s1: tk('s1', 'security'), team_s2: tk('s2', 'security'), team_r1: tk('r1', 'repair'), team_r2: tk('r2', 'repair'), team_r3: tk('r3', 'repair'), lock_fore: lk('fore'), lock_mid: lk('mid'), lock_aft: lk('aft'),
    work: { on: () => can(), text: () => ['Start repair', can() ? NAME[job] : job ? 'send a team first' : 'nothing broken'], tap: () => can() ? fix(R.rooms[job].game, job) : toast(job ? 'Send a repair team to that room first' : 'Nothing is broken'), col: '#ff9a4a' },
  };
  const can = () => !!job && !!S.damage[job] && !S.boarders[job] && Object.keys(S.teams).some(t => t[0] === 'r' && S.teams[t].room === job);

  // ---- building one half console
  const E = (t, a) => { const e = document.createElementNS('http://www.w3.org/2000/svg', t); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const turnTo = (e, it, a) => { e.style.transformOrigin = `${it.x}px ${it.y}px`; e.style.transform = `rotate(${a}deg)`; };
  const knobVal = (st, id) => id.startsWith('drum') ? S.set.drums[+id[4]] : id === 'turn' ? S.set.turn + 1 : S.set[id];
  const knobSet = (st, id, v) => { if (v !== knobVal(st, id)) id.startsWith('drum') ? send(st, 'drum', { i: +id[4], n: v }) : send(st, id, id === 'turn' ? v - 1 : v); };
  const slideVal = id => id === 'output' ? S.output : S.set[id];
  function part(svg, it, st) {
    const g = E('g', {}); svg.append(g);
    const layer = html => { const l = E('g', {}); l.innerHTML = html; g.append(l); return l; };
    if (it.t === 'screen') {
      const cid = `c-${st}-${it.id}`; layer(`<clipPath id="${cid}"><rect x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" rx="21"/></clipPath>`);
      const o = E('g', { 'clip-path': `url(#${cid})` }), c = E('g', { transform: `translate(${it.x} ${it.y})` }); o.append(c); g.append(o);
      layer(`<path d="M${it.x + 22} ${it.y + 3}H${it.x + it.w - 22}" stroke="#fff" stroke-opacity=".12" stroke-width="3" stroke-linecap="round" pointer-events="none"/>`);
      upd.push(V => { const f = document.activeElement, k = f && c.contains(f) && (f.dataset.room || f.dataset.job); c.innerHTML = SCREEN[it.id](V, it.w, it.h, st); if (k) { const n = c.querySelector(`[data-room="${k}"],[data-job="${k}"]`); if (n) n.focus(); } });
    } else if (it.t === 'gauge') {
      const val = layer(''), n = E('g', { class: 'needle' }); val.setAttribute('pointer-events', 'none');
      n.innerHTML = `<path d="M${it.x - 18} ${it.y - 4}L${it.x + it.r * .8} ${it.y}L${it.x - 18} ${it.y + 4}Z" fill="#b3261c" stroke="#5a0f0a" stroke-width=".8" style="filter:drop-shadow(2px 4px 1px #0007)"/>`; g.append(n);
      layer(`<circle cx="${it.x}" cy="${it.y}" r="${it.r * .13}" fill="#1d1a16"/><circle cx="${it.x - 2}" cy="${it.y - 3}" r="${it.r * .045}" fill="#fff" opacity=".6"/><path d="M${it.x - it.r * .66} ${it.y - it.r * .42}A${it.r * .8} ${it.r * .8} 0 0 1 ${it.x + it.r * .2} ${it.y - it.r * .76}" stroke="#fff" stroke-opacity=".35" stroke-width="7" fill="none" stroke-linecap="round" pointer-events="none"/>`);
      upd.push(V => { const v = GAUGE[it.id](V); turnTo(n, it, 150 + 240 * Math.max(0, Math.min(1, v / it.max))); val.innerHTML = tx(it.x, it.y + it.r * .47, it.label, Math.min(21, it.r * 2.1 / it.label.length * 1.55), '#3a3226') + tx(it.x, it.y + it.r * .84, Math.round(v) + (it.max === 100 ? '%' : ''), 27, '#1d1a16'); });
    } else if (it.t === 'knob') {
      const r = it.r * .72, n = Array.isArray(it.steps) ? it.steps.length : it.steps, p = E('path', { class: 'point', d: `M${it.x + r * .28} ${it.y}H${it.x + r * .73}`, stroke: '#efe4c8', 'stroke-width': 8, 'stroke-linecap': 'round' }); g.append(p);
      let s = ''; for (let i = 0; i < n; i++) { const a = (150 + 240 * i / (n - 1)) * Math.PI / 180, words = Array.isArray(it.steps), q = r * (words ? 1.5 : 1.62), c = Math.cos(a); s += tx(it.x + c * q, it.y + Math.sin(a) * q + 8, words ? it.steps[i] : i + 1, 22, '#efe4c8', !words || Math.abs(c) < .2 ? 'middle' : c > 0 ? 'start' : 'end'); }
      layer(s + tx(it.x, it.y + r * 1.32 + 26, it.label, 24, '#fff4d8'));
      const h = E('circle', { class: 'hit', tabindex: 0, role: 'slider', 'aria-label': it.label, 'aria-valuemin': 1, 'aria-valuemax': n, cx: it.x, cy: it.y, r: r * 1.85 }); g.append(h);
      const at = q => { let a = (Math.atan2(q.y - it.y, q.x - it.x) * 180 / Math.PI - 150 + 720) % 360; if (a > 300) a = 0; return Math.max(0, Math.min(n - 1, Math.round(a / 240 * (n - 1)))); };
      grab(h, q => knobSet(st, it.id, at(q))); h.addEventListener('keydown', e => step(e, d => knobSet(st, it.id, Math.max(0, Math.min(n - 1, knobVal(st, it.id) + d)))));
      upd.push(() => { const v = knobVal(st, it.id); turnTo(p, it, 150 + 240 * v / (n - 1)); h.setAttribute('aria-valuenow', v + 1); });
    } else if (it.t === 'slider') {
      let s = ''; for (let i = 0; i <= it.max; i++) s += tx(it.x + 56, it.y + it.h * (1 - i / it.max) + 8, it.id === 'output' ? R.output_chips[i] : i, 24);
      if (it.id === 'output') s = s.replace(/x="\d+"/g, `x="${it.x + 52}"`);
      layer(s + tx(it.x + (it.id === 'output' ? 0 : 0), it.y + it.h + 54, it.label, 24, '#fff4d8'));
      const m = layer(`<rect x="-41" y="-19" width="86" height="42" rx="13" fill="#000" opacity=".4"/><rect x="-43" y="-22" width="86" height="42" rx="13" fill="url(#bake)" stroke="#0a0807" stroke-width="2"/><path d="M-30 -1H30" stroke="#efe4c8" stroke-width="5" stroke-linecap="round"/><path d="M-34 -15H34" stroke="#fff" stroke-opacity=".3" stroke-width="3" stroke-linecap="round"/>`); m.classList.add('point');
      const h = E('rect', { class: 'hit', tabindex: 0, role: 'slider', 'aria-label': it.label, 'aria-valuemin': 0, 'aria-valuemax': it.max, x: it.x - 60, y: it.y - 30, width: 120, height: it.h + 60 }); g.append(h);
      grab(h, q => { const v = Math.max(0, Math.min(it.max, Math.round((1 - (q.y - it.y) / it.h) * it.max))); if (v !== slideVal(it.id)) send(st, it.id, v, 1); }); h.addEventListener('keydown', e => step(e, d => send(st, it.id, Math.max(0, Math.min(it.max, slideVal(it.id) + d)), 1)));
      upd.push(() => { const v = slideVal(it.id); m.style.transform = `translate(${it.x}px,${it.y + it.h * (1 - v / it.max)}px)`; h.setAttribute('aria-valuenow', v); });
    } else if (it.t === 'key') {
      const K = KEY[it.id], l = layer(''); const h = E('rect', { class: 'hit', tabindex: 0, role: 'button', x: it.x, y: it.y, width: it.w, height: it.h, rx: 14 }); g.append(h);
      press(h, () => K.tap(st));
      upd.push(() => { const on = K.on(), [a, b] = K.text(), cx = it.x + it.w / 2, cy = it.y + it.h / 2, fit = s => Math.min(28, (it.w - 28) / s.length * 2.15), sub = Math.min(21, (it.w - 26) / b.length * 2.2);
        l.innerHTML = (on ? `<rect x="${it.x + 7}" y="${it.y + 7}" width="${it.w - 14}" height="${it.h - 14}" rx="11" fill="${K.col}" opacity=".78" style="filter:drop-shadow(0 0 12px ${K.col})"/>` : '') + tx(cx, cy - 1, a, fit(a), '#1d1a16') + tx(cx, cy + 25, b, sub, on ? '#1d1a16' : '#5a4f3c'); h.setAttribute('aria-pressed', !!on); h.setAttribute('aria-label', a + ', ' + b); });
    } else if (it.t === 'sockets') {
      const l = layer(it.rows_label.map((t, r) => tx(28, it.y + r * it.dy + 9, t, 28, '#1d1608', 'start')).join('')), c = layer('');
      if (it.id === 'power') Rl.SYSTEMS.forEach((sys, r) => { for (let i = 0; i < 4; i++) { const h = E('circle', { class: 'hit', tabindex: 0, role: 'button', 'aria-label': `${it.rows_label[r]}: ${i + 1} power`, cx: it.x + i * it.dx, cy: it.y + r * it.dy, r: 45 }); g.append(h); press(h, () => send(st, 'power', { sys, n: S.power[sys] === i + 1 ? i : i + 1 })); } });
      else layer(tx(320, 594, 'Power in reserve', 24, '#1d1608')); void l;
      upd.push(V => { c.innerHTML = it.id === 'power' ? Rl.SYSTEMS.map((sys, r) => [...Array(S.power[sys]).keys()].map(i => chip(it.x + i * it.dx, it.y + r * it.dy, it.r * .92, by[CHIP[sys]].enamel)).join('')).join('') : [...Array(Math.max(0, Math.min(10, V.reserve))).keys()].map(i => chip(it.x + i * it.dx, it.y, it.r * .9, '#c79a52')).join(''); });
    }
  }
  const step = (e, f) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (d) { e.preventDefault(); f(d); } };
  const pt = (svg, e) => { const b = svg.getBoundingClientRect(), v = svg.viewBox.baseVal; return { x: (e.clientX - b.left) / b.width * v.width, y: (e.clientY - b.top) / b.height * v.height }; };
  function grab(h, f) { h.addEventListener('pointerdown', e => { e.preventDefault(); h.focus({ preventScroll: true }); drag = { svg: h.ownerSVGElement, f }; f(pt(drag.svg, e)); }); }
  function press(h, f) { h.addEventListener('click', f); h.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f(); } }); }
  addEventListener('pointermove', e => { if (drag) drag.f(pt(drag.svg, e)); }); addEventListener('pointerup', () => { drag = null; }); addEventListener('pointercancel', () => { drag = null; });

  function mount(st) {
    const root = $('console'), s = by[st]; root.textContent = ''; upd = [];
    for (const side of ['left', 'right']) {
      const d = document.createElement('div'); d.className = 'half'; d.style.backgroundImage = `url(${IMG[`consoles/${st}_${side}`]})`;
      const svg = E('svg', { viewBox: `0 0 ${W} ${H}` }); svg.innerHTML = '<defs><linearGradient id="bake" x2="0" y2="1"><stop stop-color="#4a423c"/><stop offset=".5" stop-color="#231e1b"/><stop offset="1" stop-color="#100d0c"/></linearGradient></defs>'; d.append(svg); root.append(d);
      if (side === 'left') {
        const l = E('g', {}); svg.append(l);
        upd.push(() => { const from = Object.keys(S.calls[st] || {})[0], n = S.power[POWER[st]] || 0; const msg = from ? NEED[`${from}>${st}`] || 'A word, please' : ''; l.innerHTML = (from ? tx(46, 50, by[from].name + ' asks', 19, '#ffd23a', 'start') + tx(46, 71, msg, Math.min(21, 700 / msg.length), '#fff', 'start') : tx(46, 63, s.full, 27, '#efe4c8', 'start')) + (POWER[st] ? [...Array(n).keys()].map(i => chip(432 + 54 * i, 54, 18, by[CHIP[POWER[st]]].enamel)).join('') : ''); });
        const h = E('rect', { class: 'hit', x: 28, y: 26, width: 364, height: 56, 'aria-label': 'Clear the call' }); svg.append(h); press(h, () => { const f = Object.keys(S.calls[st] || {})[0]; if (f) send(st, 'answer', f); });
      } else {
        ST.filter(o => o.id !== st).forEach((o, i) => {
          const x = 50 + 62 * i, c = E('g', {}); svg.append(c); const h = E('circle', { class: 'hit', tabindex: 0, role: 'button', 'aria-label': `Call ${o.name}`, cx: x, cy: 54, r: 31 }); svg.append(h); press(h, () => { if ((S.calls[st] || {})[o.id]) return send(st, 'answer', o.id); send(st, 'call', o.id); if ((S.calls[o.id] || {})[st]) toast(`${o.name}: ${NEED[`${st}>${o.id}`] || 'a word, please'}`); });
          upd.push(() => { const asks = (S.calls[st] || {})[o.id], sent = (S.calls[o.id] || {})[st], lit = asks || sent; c.innerHTML = `<g class="jewel${asks ? ' on' : ''}"><circle cx="${x}" cy="54" r="18" fill="${lit ? mix(o.enamel, '#ffffff', .45) : mix(o.enamel, '#000000', .35)}" ${lit ? `style="filter:drop-shadow(0 0 9px ${mix(o.enamel, '#ffffff', .5)})"` : ''}/><circle cx="${x - 5}" cy="47" r="5" fill="#fff" opacity="${lit ? .8 : .25}"/></g>` + tx(x, 61, SHORT[o.id], 18, lit ? '#1d1a16' : '#fff4d8'); });
        });
        const c = E('g', {}), h = E('rect', { class: 'hit', tabindex: 0, role: 'button', 'aria-label': 'Ready', x: 478, y: 22, width: 138, height: 64 }); svg.append(c, h); press(h, () => send(st, 'ready', !S.ready[st]));
        upd.push(() => { const on = S.ready[st]; c.innerHTML = (on ? '<rect x="488" y="32" width="118" height="44" rx="9" fill="#7ddc70" opacity=".85" style="filter:drop-shadow(0 0 10px #7ddc70)"/>' : '') + tx(547, 63, 'Ready', 27, '#1d1a16'); });
      }
      s[side].forEach(it => part(svg, it, st));
    }
    root.onclick = e => { const r = e.target.dataset && e.target.dataset.room, j = e.target.dataset && e.target.dataset.job; if (r) send(st, 'team', { team: team[st], room: r }); if (j) { job = j; click(); refresh(); } };
    root.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset && (e.target.dataset.room || e.target.dataset.job)) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); } };
    fitConsole();
  }
  function fitConsole() {
    const m = $('main'), wide = m.clientWidth > m.clientHeight * 1.05, s = wide ? Math.min((m.clientWidth - 12) / (W * 2), (m.clientHeight - 12) / H) : (m.clientWidth - 12) / W;
    $('console').style.gridTemplateColumns = `repeat(${wide ? 2 : 1},${W * s}px)`; document.querySelectorAll('.half').forEach(h => { h.style.width = W * s + 'px'; h.style.height = H * s + 'px'; });
  }
  addEventListener('resize', fitConsole);

  // ---- the shared table
  function table() {
    $('board').innerHTML = `<svg viewBox="50 110 2300 970" role="group">${board(2400, 1200, '', 1)}</svg>`;
    $('map').innerHTML = `<svg viewBox="0 0 560 480">${space(560, 480, {})}</svg>`;
    $('mapTitle').textContent = `Round ${S.round} of ${R.rounds_max}`;
    const n = ST.filter(s => S.ready[s.id]).length;
    $('seats').innerHTML = ST.map(s => `<button class="seat${S.ready[s.id] ? ' ready' : ''}" style="--c:${s.enamel}" data-go="${s.id}">${s.name}</button>`).join('');
    $('play').textContent = S.over ? 'Play again' : n === 8 ? 'All ready: play the round' : `Play the round (${n} of 8 ready)`;
    $('bars').innerHTML = [['Our hull', S.hull, R.hull_max, '#e6cf96'], ['Raider hull', S.foe.hull, R.raider.hull, '#d8483a'], ['Core heat', S.heat, R.heat_max, '#f0953a']].map(b => `<div class="bar"><span>${b[0]}</span><u style="--k:${b[3]}"><b style="width:${b[1] / b[2] * 100}%"></b></u><span>${b[1]}</span></div>`).join('');
    const dice = (d, name, col) => d ? `<span>${name}: hits on ${d.faces} or less</span><div class="dice" style="--d:${col}">${d.dice.map(v => `<span class="die${v <= d.faces ? ' hit' : ''}">${v}</span>`).join('')}</div>` : '';
    $('logTitle').textContent = { won: 'The raider is beaten', lost: 'The ship is lost', draw: 'The raider slipped away' }[S.over] || (S.log.length ? `Round ${S.round - 1}` : 'First round');
    $('dice').innerHTML = S.dice ? dice(S.dice.ours, 'Our beams', '#2f7f4a') + dice(S.dice.theirs, 'Raider fire', '#b3261c') : '';
    $('log').innerHTML = S.log.length ? S.log.map(l => `<li class="${l.tone}" style="--c:${by[l.who].enamel}">${l.room ? NAME[l.room] + ': ' : ''}${esc(l.text)}</li>`).join('') : '<li style="--c:#c79a52">A raider is closing. Take your stations, set your panels and talk to each other. The board only moves when the round is played.</li>';
  }
  function refresh() {
    const V = Rl.view(R, S); if (view === 'table') table(); else if (by[view]) upd.forEach(f => f(V));
    for (const b of $('nav').children) { const s = b.dataset.go; b.classList.toggle('ready', !!S.ready[s]); b.classList.toggle('called', !!(S.calls[s] && Object.keys(S.calls[s]).length)); }
  }
  function go(v, push) {
    view = v === 'repairs' || by[v] ? v : 'table'; $('table').hidden = view !== 'table'; $('gallery').hidden = view !== 'repairs'; $('console').hidden = !by[view];
    for (const b of $('nav').children) b.setAttribute('aria-current', b.dataset.go === view ? 'page' : 'false');
    if (by[view]) mount(view); $('main').scrollTop = 0; refresh(); if (push) location.hash = view;
  }
  $('nav').innerHTML = [['table', 'Table', '#8a6a3a'], ...ST.map(s => [s.id, s.name, s.enamel]), ['repairs', 'Benches', '#5f7468']].map(b => `<button data-go="${b[0]}" style="--c:${b[2]}"><i></i>${b[1]}</button>`).join('');
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-go]'); if (b) go(b.dataset.go, 1); });
  addEventListener('hashchange', () => { const h = location.hash.slice(1); if (h !== view) go(h); });
  $('board').onclick = e => { const r = e.target.dataset.room; if (r) roomCard(r); };
  $('board').onkeydown = e => { if (e.key === 'Enter' && e.target.dataset.room) roomCard(e.target.dataset.room); };
  $('play').onclick = () => { if (S.over) return start(seedNow()); Rl.resolve(R, S); click(.5); stopClock(); refresh(); };
  $('again').onclick = () => start(seedNow());
  $('sound').onclick = e => { sound = !sound; e.target.textContent = sound ? 'Sound on' : 'Sound off'; e.target.setAttribute('aria-pressed', sound); };
  let tick = 0; const stopClock = () => { clearInterval(tick); tick = 0; $('timer').textContent = `Start ${R.timer_s} s timer`; };
  $('timer').onclick = () => { if (tick) return stopClock(); clock = Date.now() + R.timer_s * 1000; const f = () => { const s = Math.ceil((clock - Date.now()) / 1000); if (s <= 0) { stopClock(); toast('Time. Play the round'); } else $('timer').textContent = `${s} s left`; }; f(); tick = setInterval(f, 250); };
  function roomCard(r) {
    const d = $('room'), who = Object.keys(S.teams).filter(t => S.teams[t].room === r).map(t => `${by[Rl.TEAMS[t]].name} team ${t[1]}`), g = T.repairs.games[R.rooms[r].game];
    d.innerHTML = `<header><h2>${NAME[r]}</h2><button class="plain" data-close>Close</button></header><img alt="${NAME[r]}, seen from above" src="${IMG['ship/' + r]}"><div><p>${R.rooms[r].action || 'Where the eight stations sit.'}</p><p class="note">${who.length ? who.join(', ') + ' here.' : 'Nobody is here.'} ${S.damage[r] ? 'Broken: needs the ' + g.name.toLowerCase() + '.' : S.fires[r] ? 'On fire.' : `If it breaks: ${g.name.toLowerCase()}.`}</p></div>`;
    d.showModal();
  }
  for (const d of [$('room'), $('fix')]) d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
  $('fix').addEventListener('close', () => { clearInterval(last && last.t); last = null; });

  // ---- a repair bench and the partner's card
  function fix(id, room) {
    const g = T.repairs.games[id], d = $('fix'), total = T.repairs.time_s + (room ? S.extraTime : 0); let left = total, slips = 0, seed = seedNow();
    const rnd = () => { seed = (seed + 0x9e3779b9) >>> 0; let z = seed; z = Math.imul(z ^ (z >>> 16), 0x21f0aaad); z = Math.imul(z ^ (z >>> 15), 0x735a2d97); return ((z ^ (z >>> 15)) >>> 0) / 4294967296; };
    const m = window.TabletopRepairs.make(id, rnd);
    d.innerHTML = `<header><h2>${g.name}${room ? ': ' + NAME[room] : ''}</h2><div class="sand" aria-hidden="true"><b></b></div><span id="left"></span><button class="plain" data-close>Leave</button></header><div class="pair"><div><p>${g.how}</p><div class="bench" style="background-image:url(${IMG['repairs/' + id]})"><svg viewBox="0 0 640 560"></svg></div></div><div class="card"><p><b>Partner's card</b></p><p>${g.partner}</p><svg viewBox="0 0 640 520">${m.card()}</svg></div></div>`;
    const svg = d.querySelector('.bench svg'); let done = false;
    const draw = () => { const f = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.k; svg.innerHTML = m.bench(); if (f) { const n = svg.querySelector(`[data-k="${f}"]`); if (n) n.focus({ preventScroll: true }); } if (m.slips() > slips) { left -= 5 * (m.slips() - slips); slips = m.slips(); toast('Wrong one: 5 s lost'); } if (!done && m.won()) { done = true; clearInterval(last && last.t); click(.4); toast(room ? `${NAME[room]} is working again` : 'Fixed'); if (room) Rl.apply(R, S, 'repair', { k: 'fixed', v: room }); setTimeout(() => { if (d.open && last && last.svg === svg) d.close(); refresh(); }, 1300); } };
    const show = () => { d.querySelector('.sand b').style.width = Math.max(0, left / total * 100) + '%'; $('left').textContent = Math.max(0, Math.ceil(left)) + ' s'; };
    svg.addEventListener('pointerdown', e => { if (done) return; e.preventDefault(); drag = { svg, f: p => { m.move(p); draw(); } }; m.down(pt(svg, e)); click(); draw(); const up = q => { removeEventListener('pointerup', up); m.up(pt(svg, q)); draw(); }; addEventListener('pointerup', up); });
    svg.addEventListener('keydown', e => { const k = e.target.dataset.k; if (!k || done) return; const f = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (f) { e.preventDefault(); m.key(k, f); draw(); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); m.key(k, 0); if (id === 'patch') { const c = e.target; m.down({ x: +c.getAttribute('cx'), y: +c.getAttribute('cy') }); } draw(); } });
    last = { svg, m, t: setInterval(() => { left -= .25; show(); if (left <= 0 && !done) { done = true; clearInterval(last.t); toast(room ? 'Out of time: that team gains 1 stress' : 'Out of time'); if (room) Rl.apply(R, S, 'repair', { k: 'fumbled', v: room }); setTimeout(() => { if (d.open && last && last.svg === svg) d.close(); refresh(); }, 1300); } }, 250) };
    show(); if (!d.open) d.showModal(); draw();
  }
  $('gallery').querySelector('.grid').innerHTML = Object.entries(T.repairs.games).map(([k, g]) => `<button data-try="${k}"><div style="background-image:url(${IMG['repairs/' + k]})"></div><b>${g.name}</b><span>${Object.keys(R.rooms).filter(r => R.rooms[r].game === k).map(r => NAME[r]).join(', ')}</span></button>`).join('');
  $('gallery').onclick = e => { const b = e.target.closest('[data-try]'); if (b) fix(b.dataset.try); };

  function start(seed) { S = Rl.newGame(R, seed); stopClock(); job = ''; go(view === 'table' ? 'table' : view); }
  // named screenshots: each sets the page to a state worth looking at (tools/mockups/shoot.mjs)
  const demo = () => { start(77); const a = (s, k, v) => Rl.apply(R, S, s, { k, v }); a('engineering', 'output', 3); a('engineering', 'power', { sys: 'sensors', n: 2 }); a('sensors', 'freq', S.freq); a('sensors', 'phase', S.phase); a('weapons', 'wfreq', S.freq); a('helm', 'throttle', 1); a('weapons', 'call', 'sensors'); S.damage = { torpedo: 1, medical: 1 }; S.fires = { kitchen: 1 }; S.boarders = { armory: 2 }; a('repair', 'team', { team: 'r2', room: 'torpedo' }); a('helm', 'ready', true); a('shields', 'ready', true); };
  window.MOCKUP_SHOTS = [{ name: 'table', setup: () => { demo(); go('table'); } }, ...ST.map(s => ({ name: s.id, setup: () => { demo(); go(s.id); } })), { name: 'repairs', setup: () => { demo(); go('repairs'); } }, ...Object.keys(T.repairs.games).map(k => ({ name: 'bench-' + k, setup: () => { if ($('fix').open) $('fix').close(); demo(); go('repairs'); fix(k); } })), { name: 'room', setup: () => { $('fix').close(); demo(); go('table'); roomCard('warpcore'); } }];
  window.TABLETOP = { get state() { return S; }, get game() { return last && last.m; }, fix, refresh, R };
  const boot = d => { S = d && d.v === 1 ? d : Rl.newGame(R, seedNow()); go(location.hash.slice(1) || 'table'); window.MOCKUP_READY = true; };
  const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => S); if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
})();
