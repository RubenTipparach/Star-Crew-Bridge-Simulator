/* Star Crew bridge room: the page. It owns what is drawn and touched, and no rule.
 *
 * One page is every screen of the bridge: a station's console, the ship schematic for the TV, the main screen helm
 * manages, and all of it at once for trying it alone. Every control sends one command (BridgeSim.apply) and every
 * readout comes from BridgeSim.view; whether the simulation runs here or in another window is BridgeLink's business.
 * The still art is one Blender plate per half console; needles, pointers, sticks, chips, lamps, text and screens are laid
 * over it from the same data/bridge-room/consoles.json the plates were modelled from.
 */
(function () {
  'use strict';
  const $ = i => document.getElementById(i), T = JSON.parse($('bridge-room').textContent), IMG = T.images, Rl = window.BridgeSim, R = T.rules;
  const ST = T.consoles.stations, W = T.consoles.half_w_px, H = T.consoles.half_h_px, by = Object.fromEntries(ST.map(s => [s.id, s]));
  const NAME = Object.fromEntries(T.ship.rooms.map(r => [r.id, r.name]));
  R.section = Object.fromEntries(T.ship.rooms.map(r => [r.id, r.section]));
  R.at = Object.fromEntries(T.ship.rooms.map(r => [r.id, [0, 1].map(i => r.poly.reduce((a, p) => a + p[i], 0) / r.poly.length)]));
  const POWER = { helm: 'engines', sensors: 'sensors', weapons: 'weapons', shields: 'shields', science: 'sensors', security: 'transporter', repair: 'life' };
  const CHIP = { engines: 'helm', sensors: 'sensors', weapons: 'weapons', shields: 'shields', transporter: 'security', life: 'repair' };
  const SHORT = { helm: 'He', sensors: 'Se', weapons: 'We', engineering: 'En', shields: 'Sh', science: 'Sc', security: 'Gd', repair: 'Rp' };
  const NEED = { 'weapons>sensors': 'What is the shield frequency?', 'weapons>science': 'Where is the weak point?', 'weapons>helm': 'Point us at the raider', 'sensors>helm': 'Put it on the main screen', 'science>helm': 'Put it on the main screen', 'security>helm': 'Get us within 1200 m', 'weapons>repair': 'Load a torpedo', 'shields>sensors': 'Which side will it fire on?', 'science>sensors': 'Read me the three bands', 'helm>sensors': 'What will the raider do?', 'security>shields': 'Open a shield window', 'security>engineering': 'Transporter needs 2 power', 'engineering>repair': 'Send a team to the core', 'repair>security': 'Clear that room for my team', 'sensors>engineering': 'I need more power', 'helm>engineering': 'I need more power', 'weapons>engineering': 'I need more power', 'shields>engineering': 'I need more power', 'science>engineering': 'Sensors need 2 power', 'shields>helm': 'Turn our strong side to it', 'weapons>shields': 'Is the window open?', 'repair>engineering': 'Keep life support powered' };
  const SEC = { fore: 'Fore', mid: 'Middle', aft: 'Aft' }, SIDE = { fore: 'ahead', aft: 'astern', port: 'to port', stbd: 'to starboard' };
  let S, V, view = '', team = { security: 's1', repair: 'r1' }, job = '', upd = [], drag = null, sound = true, bench = null, link = null, screen3d = null, solo = 'helm';
  const seedNow = () => (Date.now() ^ (performance.now() * 1000)) >>> 0;

  // ---- small helpers
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const tx = (x, y, s, size = 24, fill = '#efe4c8', anchor = 'middle', extra = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" font-weight="700" ${extra}>${esc(s)}</text>`;
  const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.substr(i, 2), 16) * (1 - t) + parseInt(b.substr(i, 2), 16) * t).toString(16).padStart(2, '0')).join('');
  const toast = m => { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2600); };
  let ac; function click(f = 1) { if (!sound) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); const n = ac.sampleRate * .03 | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); let r = 9871; for (let i = 0; i < n; i++) { r = Math.imul(r ^ (r >>> 13), 1597334677) + i; d[i] = ((r >>> 0) / 2147483648 - 1) * Math.exp(-i / n * 9); } const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; s.playbackRate.value = f; g.gain.value = .22; s.connect(g).connect(ac.destination); s.start(); } catch (e) { sound = false; } }
  // commands that only set a control are also applied here at once, so a knob never waits for the network; the host's state follows
  const HERE = new Set(['steer', 'thrust', 'cam', 'drum', 'power', 'throttle', 'roll', 'zoom', 'freq', 'phase', 'wfreq', 'aim', 'fore', 'port', 'stbd', 'aft', 'output', 'jam', 'hail', 'vent', 'window', 'party', 'lock']);
  const refused = why => toast(why);
  function send(from, k, v, quiet) {
    const cmd = { k, v }; let why = '';
    if (!link || link.host) { why = Rl.apply(R, S, from, cmd); if (why && !quiet) refused(why); } else { if (HERE.has(k)) Rl.apply(R, S, from, cmd); link.command(from, cmd); }
    if (!why && k !== 'steer' && k !== 'thrust') click(k === 'power' ? .7 : 1.2); refresh(); return !why;
  }
  const chip = (x, y, r, col) => `<g><circle cx="${x + 2}" cy="${y + 4}" r="${r}" fill="#000" opacity=".45"/><circle cx="${x}" cy="${y}" r="${r}" fill="${col}"/><circle cx="${x}" cy="${y}" r="${r * .86}" fill="none" stroke="#fff4d8" stroke-width="${r * .22}" stroke-dasharray="${r * .5} ${r * .4}"/><circle cx="${x}" cy="${y}" r="${r * .58}" fill="${mix(col, '#ffffff', .22)}"/><path d="M${x - r * .16} ${y - r * .36}L${x + r * .22} ${y - r * .36}L${x + r * .04} ${y - r * .04}H${x + r * .26}L${x - r * .14} ${y + r * .42}L${x - r * .02} ${y + r * .08}H${x - r * .26}Z" fill="#fff8e0"/></g>`;
  /** A crew team's marker: a disc in its station's colour with the team's number, and a ring that fills as strain grows. */
  const mark = (x, y, r, col, n, strain) => `<circle cx="${x}" cy="${y + r * .16}" r="${r * 1.1}" fill="#000" opacity=".5"/><circle cx="${x}" cy="${y}" r="${r}" fill="${col}" stroke="#fff6df" stroke-width="${r * .16}"/>${strain > .15 ? `<circle cx="${x}" cy="${y}" r="${r * 1.22}" fill="none" stroke="${strain >= 3 ? '#ff5a40' : '#ffd23a'}" stroke-width="${r * .2}" pathLength="3" stroke-dasharray="${strain} 3" transform="rotate(-90 ${x} ${y})"/>` : ''}<text x="${x}" y="${y + r * .42}" font-size="${r * 1.2}" font-weight="700" text-anchor="middle" fill="#fff">${n}</text>`;

  // ---- the ship schematic: one drawing for the TV, security, repairs. The picture is laid once, the marks live over it
  const boardImg = (w, h) => `<image href="${IMG['ship/board']}" width="${w}" height="${h}" preserveAspectRatio="none"/>`;
  const HALL = .487; // the corridor's height on the board picture: teams walk out to it, along it and in again
  function where(u) {
    const a = T.board.rooms[u.from].centre, b = T.board.rooms[u.room].centre; if (u.go >= 1) return b;
    const legs = [a, [a[0], HALL], [b[0], HALL], b], l = legs.slice(1).map((p, i) => Math.abs(p[0] - legs[i][0]) * 2 + Math.abs(p[1] - legs[i][1])); let d = u.go * (l[0] + l[1] + l[2]);
    for (let i = 0; i < 3; i++) { if (d <= l[i]) { const k = l[i] ? d / l[i] : 0; return [0, 1].map(j => legs[i][j] + (legs[i + 1][j] - legs[i][j]) * k); } d -= l[i]; } return b;
  }
  function board(w, h, sel, big) {
    const X = v => v * w, Y = v => v * h, k = w / 2400; let g = '';
    for (const id in T.board.rooms) {
      const b = T.board.rooms[id], pts = b.outline.map(p => X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join(' '), cx = X(b.centre[0]), cy = Y(b.centre[1]);
      if (S.locks[R.section[id]]) g += `<polygon points="${pts}" fill="#6b4a80" fill-opacity=".28" stroke="#c79aec" stroke-width="${7 * k}" stroke-dasharray="${26 * k} ${14 * k}"/>`;
      if (S.damage[id]) g += `<polygon points="${pts}" fill="#a01810" fill-opacity=".45" stroke="#ff5a40" stroke-width="${9 * k}"/><path transform="translate(${cx - 58 * k} ${cy - 34 * k}) scale(${1.4 * k})" d="M0 -34L10 -12L34 -14L16 4L28 28L4 16L-14 34L-12 8L-36 0L-12 -10Z" fill="#ff8a4a" stroke="#2a0c06" stroke-width="4"/>`;
      if (S.fires[id]) g += `<path class="flame" transform="translate(${cx + 58 * k} ${cy - 44 * k}) scale(${1.7 * k})" d="M0 34C-26 30 -26 4 -10 -10C-10 2 -2 2 0 -6C2 -20 -6 -26 -2 -38C18 -28 28 -4 24 12C22 28 12 34 0 34Z" fill="#ffb02a" stroke="#7a1c08" stroke-width="5"/>`;
      if (S.work[id] > .02) g += `<path d="M${cx - 50 * k} ${cy + 78 * k}h${100 * k}" stroke="#000a" stroke-width="${14 * k}" stroke-linecap="round"/><path d="M${cx - 50 * k} ${cy + 78 * k}h${100 * k * S.work[id]}" stroke="#8fd68a" stroke-width="${10 * k}" stroke-linecap="round"/>`;
      g += `<polygon class="hit" tabindex="0" role="button" aria-label="${NAME[id]}" data-room="${id}" points="${pts}" ${sel === id ? 'style="fill:#ffd98a22;stroke:#ffd98a;stroke-width:' + 8 * k + '"' : ''}/>`;
      if (big) { // names big enough to read across a room; a long one takes two lines
        const n = NAME[id].split(' '), l = NAME[id].length > 11 && n.length > 1 ? [n[0], n.slice(1).join(' ')] : [NAME[id]], low = Y(Math.max(...b.outline.map(p => p[1]))) - 14; l.forEach((x, i) => { g += `<text class="name" x="${cx}" y="${low - (l.length - 1 - i) * 36}" font-size="38" font-weight="700" text-anchor="middle" fill="#fff6df" stroke="#0d1119" stroke-width="9" paint-order="stroke" pointer-events="none">${x}</text>`; });
      }
    }
    for (const id in S.boarders) { const c = T.board.rooms[id].centre; for (let i = 0; i < Math.ceil(S.boarders[id].n); i++) g += `<path pointer-events="none" transform="translate(${X(c[0]) + (i * 62 - 34) * k} ${Y(c[1]) + 34 * k}) scale(${1.25 * k})" d="M0 -30L26 0L0 30L-26 0Z" fill="#141210" stroke="#ff5a40" stroke-width="6"/><path pointer-events="none" transform="translate(${X(c[0]) + (i * 62 - 34) * k} ${Y(c[1]) + 34 * k}) scale(${1.25 * k})" d="M0 -14V4M0 12V13" stroke="#ff8a70" stroke-width="7" stroke-linecap="round"/>`; }
    const n = {};
    for (const t in S.teams) { const u = S.teams[t], p = where(u), still = u.go >= 1, i = still ? n[u.room] = (n[u.room] || 0) + 1 : 1; g += `<g style="pointer-events:none">${mark(X(p[0]) + (still ? (i * 62 - 62) * k : 0), Y(p[1]) + (still && S.boarders[u.room] ? -40 * k : 4 * k), (big ? 27 : 33) * k, by[Rl.TEAMS[t]].accent, t[1], u.stress)}</g>`; }
    return g;
  }

  // ---- glyphs for the raider's hull bands: Sensors sees the shape, Science's library has its number
  const GLYPH = ['<circle r="20" fill="none" stroke-width="7"/>', '<path d="M0 24V-2M0 -2L-18 -24M0 -2L18 -24" fill="none" stroke-width="7"/>', '<path d="M0 -26L7 -8L26 -8L11 4L17 24L0 12L-17 24L-11 4L-26 -8L-7 -8Z" stroke-width="3" fill="none"/>', '<path d="M-26 0C-18 -26 -8 -26 0 0S18 26 26 0" fill="none" stroke-width="7"/>', '<path d="M-22 -14H22M-22 0H22M-22 14H22" fill="none" stroke-width="7"/>'];
  const glyph = (n, x, y, col, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})" stroke="${col}" stroke-linecap="round" stroke-linejoin="round">${GLYPH[(n * 2 + S.epoch) % 5]}</g>`;
  const PH = { sensors: '#8dffc4', science: '#c8f08a', weapons: '#ffb08a', engineering: '#ffd07a', shields: '#a8dcff', helm: '#9cc8ff', security: '#d8b4ff', repair: '#ffc08a' };
  const wave = (n, ph, w, y, amp, col, extra = '') => { let d = ''; for (let i = 0; i <= 120; i++) d += (i ? 'L' : 'M') + (i / 120 * w).toFixed(1) + ' ' + (y - Math.sin(i / 120 * Math.PI * (3 + n) + ph * Math.PI / 4) * amp).toFixed(1); return `<path d="${d}" fill="none" stroke="${col}" ${extra}/>`; };
  const grid = (w, h, col) => { let d = ''; for (let i = 1; i < 8; i++) d += `M${w * i / 8} 0V${h}`; for (let i = 1; i < 5; i++) d += `M0 ${h * i / 5}H${w}`; return `<path d="${d}" stroke="${col}" stroke-opacity=".16" stroke-width="1.5"/>`; };
  const facts = rows => rows.map((r, i) => { const y = 46 + i * 62; return tx(24, y, r[0], 22, r[2] ? '#7d8f88' : '#a9c8ba', 'start') + (r[2] ? tx(560, y, r[2], 22, '#e8a05a', 'end') : typeof r[1] === 'string' && r[1][0] === '<' ? r[1] : tx(560, y, r[1], 28, '#d8ffe8', 'end')) + `<path d="M24 ${y + 18}H560" stroke="#fff" stroke-opacity=".1"/>`; }).join('');

  const SCREEN = {
    chart(V, w, h) { // the space round the ship, seen from above its own deck: a dot, and a stem to how high it lies
      const c = PH.helm, cx = 196, cy = h / 2, r = 142, far = 2000, at = p => { const d = Rl.rot(Rl.inv(S.ship.q), Rl.sub(p, S.ship.p)), l = Rl.len(d), k = Math.min(1, l / far) ** .7 * r / (l || 1); return [cx + d[0] * k, cy + d[2] * k * .8, d[1] * k * .8]; };
      let g = [500, 1000, 2000].map(m => `<ellipse cx="${cx}" cy="${cy}" rx="${(m / far) ** .7 * r}" ry="${(m / far) ** .7 * r * .8}" fill="none" stroke="${c}" stroke-opacity=".35" stroke-width="2"/>`).join('') + `<path d="M${cx} ${cy}L${cx - 100} ${cy - 88}M${cx} ${cy}L${cx + 100} ${cy - 88}" stroke="${c}" stroke-opacity=".35" stroke-width="2"/>`;
      for (const q of S.rocks) if (Rl.len(Rl.sub(q.p, S.ship.p)) < far) { const [x, y] = at(q.p); g += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(4 + q.r / 22).toFixed(1)}" fill="#6a7486"/>`; }
      const [x, y, up] = at(S.foe.p); g += `<path d="M${x} ${y}V${y - up}" stroke="#ff8a70" stroke-width="3"/><ellipse cx="${x}" cy="${y}" rx="8" ry="4" fill="none" stroke="#ff8a70" stroke-width="2"/><circle cx="${x}" cy="${y - up}" r="9" fill="#ff5a40" stroke="#fff" stroke-width="2.5"/><path d="M${cx} ${cy - 16}L${cx + 9} ${cy + 11}H${cx - 9}Z" fill="#efe4c8"/>`;
      const n = Rl.rot(S.ship.q, [0, 0, -1]), head = Math.round((Math.atan2(n[0], -n[2]) * 180 / Math.PI + 360) % 360), pitch = Math.round(Math.asin(Math.max(-1, Math.min(1, n[1]))) * 180 / Math.PI), rx = Rl.rot(S.ship.q, [1, 0, 0]), ry = Rl.rot(S.ship.q, [0, 1, 0]), roll = Math.round(Math.atan2(-rx[1], ry[1]) * 180 / Math.PI);
      const row = (i, a, b) => tx(372, 52 + i * 44, a, 23, '#8fa3bd', 'start') + tx(w - 26, 52 + i * 44, b, 27, '#e4efff', 'end');
      return g + row(0, 'Raider', SIDE[V.side]) + row(1, 'Range', Math.round(V.range / 10) * 10 + ' m') + row(2, 'Heading', String(head).padStart(3, '0') + '\u00b0') + row(3, 'Pitch', pitch + '\u00b0') + row(4, 'Roll', roll + '\u00b0') + tx(372, 290, S.ship.q.map(v => v.toFixed(2)).join('  '), 18, '#7388a6', 'start');
    },
    scope(V, w, h) {
      const c = PH.sensors; if (!S.power.sensors) return grid(w, h, c) + tx(w / 2, h / 2, 'No power to sensors', 32, '#e8a05a');
      return grid(w, h, c) + wave(S.freq, S.phase, w, h / 2, 104, '#ff9a5a', 'stroke-width="13" stroke-opacity=".5"') + `<g style="filter:drop-shadow(0 0 6px ${c})">${wave(S.set.freq, S.set.phase, w, h / 2, 104, c, 'stroke-width="5"')}</g>` + tx(24, 40, V.tuned ? 'Locked on' : 'Lay the green trace on the orange', 24, V.tuned ? '#d8ffe8' : c, 'start');
    },
    intercept(V, w) {
      const no = 'Tune the scope', more = 'Needs 2 free power';
      return facts([['Shield frequency', String(S.freq + 1), V.tuned ? '' : no], ['It is', Rl.INTENTS[S.intent].text, V.tuned ? (V.showIntent ? '' : 'Needs 1 free power') : no], ['Raider is', SIDE[V.side] + ', guns ' + Math.round(S.foe.load * 100) + '%', V.tuned ? '' : no], ['Hull bands', S.bands.map((n, i) => glyph(n, 384 + i * 76, 222, '#d8ffe8', .95)).join(''), V.tuned ? (V.showBands ? '' : more) : no]]) + `<rect width="${w}" height="0"/>`;
    },
    target(V, w, h) {
      const cx = 186, cy = h / 2, r = 150, c = PH.weapons, sec = (a, b, on) => { const p = d => `${cx + Math.cos(d * Math.PI / 180) * r} ${cy + Math.sin(d * Math.PI / 180) * r}`; return `<path d="M${cx} ${cy}L${p(a)}A${r} ${r} 0 0 1 ${p(b)}Z" fill="${c}" fill-opacity="${on ? .36 : .07}" stroke="${c}" stroke-width="2"/>`; };
      const B = V.banks, k = Math.min(1, V.range / 2000) * r, bx = cx + V.local[0] * k, b = cy + V.local[2] * k, any = V.best && B[V.best], line = !V.best ? 'Nothing bears' : !any.inRange ? 'Out of range' : !any.clear ? 'Rock in the way' : 'Bears ' + { fore: 'ahead', port: 'to port', stbd: 'to starboard' }[V.best];
      const st = (i, a, v, col) => tx(366, 128 + i * 42, a, 23, '#c99a88', 'start') + tx(w - 26, 128 + i * 42, v, 27, col || '#ffe0d0', 'end');
      return sec(-142, -38, B.fore.bear) + sec(-52, 52, B.stbd.bear) + sec(128, 232, B.port.bear) + `<circle cx="${cx}" cy="${cy}" r="${r * R.beam_range_m / 2000}" fill="none" stroke="${c}" stroke-opacity=".5" stroke-dasharray="6 7" stroke-width="2"/><path d="M${cx} ${cy - 20}L${cx + 11} ${cy + 13}H${cx - 11}Z" fill="#efe4c8"/><circle cx="${bx}" cy="${b}" r="14" fill="#ff5a40" stroke="#fff" stroke-width="3"/>`
        + tx(366, 62, line, 29, any && any.damage ? '#d8ffe8' : '#e8a05a', 'start') + st(0, 'Raider hull', Math.ceil(S.foe.hull)) + st(1, 'Its guns', Math.round(100 - S.foe.guns / 2.6 * 100) + '%') + st(2, 'Its engines', Math.round(100 - S.foe.engines * 100) + '%') + st(3, 'Torpedoes', S.loaded) + (S.foe.stun > 0 ? tx(366, 314, 'It cannot act: ' + Math.ceil(S.foe.stun) + ' s', 24, '#d8ffe8', 'start') : '');
    },
    core(V, w, h) {
      const g = (S.output + 1) / 5, hot = S.heat / R.heat_max, col = mix('#4fd0ff', '#ff5a2a', Math.min(1, hot * hot)); let s = '';
      for (let i = 0; i < 5; i++) s += `<rect x="${w / 2 - 62}" y="${22 + i * 46}" width="124" height="34" rx="15" fill="${col}" opacity="${i >= 4 - S.output ? .95 : .14}" ${i >= 4 - S.output ? `style="filter:drop-shadow(0 0 ${8 + 14 * g}px ${col})"` : ''}/>`;
      return s + tx(w / 2, 290, `${V.supply} power`, 34, '#ffe9b8') + tx(w / 2, 318, S.damage.warpcore ? 'Core damaged: 2 less' : S.set.vent ? 'Venting: 2 less' : Rl.works(S, 'warpcore') ? 'Team boost: 2 more' : '', 21, '#e8a05a');
    },
    facings(V, w, h) {
      const cx = w / 2, cy = h / 2 - 10, e = S.set, arc = (a, k) => { let s = ''; for (let i = 0; i < R.shield_max; i++) { const r = 168 + i * 21, p = d => `${cx + Math.cos(d * Math.PI / 180) * r} ${cy + Math.sin(d * Math.PI / 180) * r}`, d = `M${p(a - 41)}A${r} ${r} 0 0 1 ${p(a + 41)}`, on = Math.max(0, Math.min(1, S.shield[k] - i)); s += `<path d="${d}" fill="none" stroke="${PH.shields}" stroke-width="13" opacity="${(.09 + .86 * on).toFixed(2)}"/>${!e.window && i < e[k] ? `<path d="${d}" fill="none" stroke="#fff" stroke-width="2" opacity=".55"/>` : ''}`; } return s; };
      return arc(-90, 'fore') + arc(0, 'stbd') + arc(90, 'aft') + arc(180, 'port') + tx(cx, h - 20, e.window ? 'Window open: no shields' : 'Ask Sensors which side it is on', 26, e.window ? '#ff9a7a' : PH.shields);
    },
    spectrum(V, w, h) {
      const c = PH.science, e = S.set.drums; let s = grid(w, h, c);
      for (let i = 0; i < 3; i++) { const x = 100 + i * 194; s += `<rect x="${x - 72}" y="34" width="144" height="216" rx="14" fill="${c}" fill-opacity=".08" stroke="${c}" stroke-width="3"/>` + glyph(e[i], x, 118, '#f0ffd8', 2) + tx(x, 226, String(e[i] + 1), 42, c); }
      return s + tx(w / 2, 298, V.solved ? 'Solved' : 'Dial in the bands Sensors reads out', 25, V.solved ? '#f0ffd8' : c);
    },
    library(V, w) {
      const c = PH.science; let s = tx(24, 42, V.solved ? 'Weak point found' : 'Known hull bands', 28, '#f0ffd8', 'start');
      if (V.solved) return s + tx(w / 2, 170, { guns: 'Its guns', engines: 'Its engines', shields: 'Its shields' }[S.weak], 66, '#fff') + tx(w / 2, 236, 'Tell Weapons where to aim', 28, c) + tx(w / 2, 280, `Every beam there does ${R.weak_bonus} more`, 24, c);
      for (let n = 0; n < 5; n++) { const x = 70 + n * 111; s += `<rect x="${x - 48}" y="76" width="96" height="156" rx="12" fill="${c}" fill-opacity=".1" stroke="${c}" stroke-width="2"/>` + glyph(n, x, 128, '#f0ffd8', 1.15) + tx(x, 212, String(n + 1), 38, c); }
      return s + tx(w / 2, 286, S.bandIn < 15 ? `Bands shift in ${Math.ceil(S.bandIn)} s` : 'Right bands show on the dial', 24, c) + tx(w / 2, 322, S.power.sensors < 2 ? 'Sensors need 2 power first' : V.tuned ? '' : 'Sensors must tune in first', 24, '#e8a05a');
    },
    deck(V, w, h, st) {
      const t = team[st], u = S.teams[t], r = R.rooms[u.room], bad = S.damage[u.room] || S.fires[u.room] || S.boarders[u.room];
      return board(w, w / 2, u.room) + tx(24, w / 2 + 42, `Team ${t[1]}: ${NAME[u.room]}`, 30, '#fff4d8', 'start') + tx(24, w / 2 + 78, u.stress >= 3 ? 'Shaken: send them to Medical' : u.go < 1 ? 'On their way' : S.boarders[u.room] ? 'Boarders in this room' : S.fires[u.room] ? 'This room is burning' : S.damage[u.room] ? 'This room is broken' : r.action || 'Standing by', 23, bad || u.stress >= 3 ? '#ff9a7a' : PH[st], 'start') + tx(24, w / 2 + 114, 'Tap a room to send them', 23, '#a99f88', 'start');
    },
    watch(V, w) {
      const b = Object.keys(S.boarders); let s = tx(24, 42, b.length ? 'Boarders aboard' : 'No boarders aboard', 28, '#f4e8ff', 'start');
      b.slice(0, 3).forEach((k, i) => { s += tx(24, 90 + i * 40, NAME[k], 26, PH.security, 'start') + tx(w - 24, 90 + i * 40, `${Math.ceil(S.boarders[k].n)} left${S.locks[R.section[k]] ? ', locked in' : ''}`, 26, S.locks[R.section[k]] ? '#8fd68a' : '#ff9a7a', 'end'); });
      const ok = (x, y, on, t) => `<circle cx="${x}" cy="${y - 8}" r="11" fill="${on ? '#8fd68a' : '#4a3a55'}"/>` + tx(x + 22, y, t, 22, on ? '#f4e8ff' : '#a99f88', 'start'), P = V.party;
      return s + tx(24, 196, P.wait ? `Transporter cooling: ${P.wait} s` : S.party > 0 ? 'Beaming over' : 'To beam over', 22, S.party > 0 ? '#8fd68a' : '#a99f88', 'start') + ok(36, 230, P.power, '2 power') + ok(290, 230, P.team, 'Team on the pad') + ok(36, 260, P.window, 'Shield window') + ok(290, 260, P.range, `Within ${R.party_range_m} m`);
    },
    jobs(V, w) {
      const js = Object.keys(S.damage).concat(Object.keys(S.fires).filter(k => !S.damage[k])); if (!js.includes(job)) job = js[0] || '';
      if (!js.length) return tx(w / 2, 170, 'Nothing is broken', 34, '#fff4d8') + tx(w / 2, 214, 'Put teams where they help the crew', 25, PH.repair);
      return js.slice(0, 5).map((k, i) => { const here = Rl.crewIn(S, k, 'repair').length > 0, y = 10 + i * 71; return `<rect x="12" y="${y}" width="${w - 24}" height="62" rx="12" fill="${PH.repair}" fill-opacity="${k === job ? .26 : .07}" stroke="${PH.repair}" stroke-width="${k === job ? 3 : 1}"/>` + tx(32, y + 40, NAME[k], 27, '#fff4d8', 'start') + tx(w - 32, y + 40, S.fires[k] && !S.damage[k] ? 'Burning' : here ? 'Team there' : 'Nobody there', 23, here && !S.fires[k] ? '#8fd68a' : '#ff9a7a', 'end') + `<rect class="hit" tabindex="0" role="button" aria-label="${NAME[k]}" data-job="${k}" x="12" y="${y}" width="${w - 24}" height="62"/>`; }).join('');
    },
  };
  const GAUGE = { range: V => V.range / 1000, bite: V => V.best ? V.banks[V.best].share * 100 : 0, speed: V => V.speed, signal: V => V.signal, heat: () => S.heat, pool: V => V.poolLeft, match: V => V.showBands ? V.bandsRight : 0, threat: () => Object.values(S.boarders).reduce((a, b) => a + Math.ceil(b.n), 0), hull: () => S.hull };
  // key: [station flag or handler, top line, second line, lit colour]
  const flag = (k, a, b, col) => ({ on: () => S.set[k], text: () => [a, S.set[k] && b[1] || b[0]], tap: st => send(st, k, !S.set[k]), col });
  const bank = (id, a) => ({ fill: () => S.beam[id], on: () => V.banks[id].damage > 0 && S.beam[id] > .95, text: () => [a, S.beam[id] >= .95 ? V.banks[id].bear ? 'fire' : 'does not bear' : `${Math.round(S.beam[id] * 100)}% charged`], tap: st => send(st, 'fire', id), col: '#ff6a4a' });
  const cam = (id, a, b) => ({ on: () => S.set.cam === id, text: () => [a, b], tap: st => send(st, 'cam', id), col: LIT });
  const LIT = '#ffcf70'; // a chosen key glows warm, whatever the station
  const tk = (t, st) => ({ on: () => team[st] === t, text: () => ['Team ' + t[1], S.teams[t].stress ? S.teams[t].stress >= 3 ? 'shaken' : S.teams[t].stress > 1.5 ? 'strained' : 'uneasy' : 'calm'], tap: () => { team[st] = t; click(); refresh(); }, col: LIT });
  const lk = (s) => ({ on: () => S.locks[s], text: () => [SEC[s], S.locks[s] ? 'locked' : 'open'], tap: st => send(st, 'lock', s), col: '#b08ae0' });
  const KEY = {
    cam_fore: cam('fore', 'Ahead', 'main screen'), cam_port: cam('port', 'Port', 'main screen'), cam_stbd: cam('stbd', 'Starboard', 'main screen'), cam_aft: cam('aft', 'Astern', 'main screen'), cam_target: cam('target', 'Raider', 'follows it'), cam_out: cam('out', 'Outside', 'our own ship'),
    jam: flag('jam', 'Jam its guns', ['uses 1 sensor power', 'jamming'], '#5ae0a8'), hail: flag('hail', 'Hail the raider', [`gives up at hull ${R.raider.surrender_hull}`, 'channel open'], '#5ae0a8'),
    fire_port: bank('port', 'Port'), fire_fore: bank('fore', 'Fore'), fire_stbd: bank('stbd', 'Starboard'), torpedo: { on: () => S.loaded > 0 && V.local[2] < -Math.cos(R.torpedo_cone_deg * Math.PI / 180) && V.range <= R.torpedo_range_m, text: () => ['Fire torpedo', S.loaded ? `${S.loaded} loaded, fires ahead` : 'none loaded: ask Repair'], tap: st => send(st, 'torpedo', true), col: '#ff6a4a' },
    vent: flag('vent', 'Vent heat', ['cools fast, -2 power', 'venting'], '#ffb03a'), window: flag('window', 'Shield window', ['opens for a beam', 'shields down'], '#ff9a5a'), solve: { on: () => S.solved, text: () => ['Solve', S.solved ? 'weak point found' : 'when all 3 match'], tap: st => send(st, 'solve', true), col: '#a8e05a' },
    party: flag('party', 'Beam party over', ['stops the raider', 'on the pad'], '#c79aec'), team_s1: tk('s1', 'security'), team_s2: tk('s2', 'security'), team_r1: tk('r1', 'repair'), team_r2: tk('r2', 'repair'), team_r3: tk('r3', 'repair'), lock_fore: lk('fore'), lock_mid: lk('mid'), lock_aft: lk('aft'),
    work: { on: () => can(), text: () => ['Start repair', can() ? NAME[job] : job ? 'send a team first' : 'nothing broken'], tap: () => can() ? send('repair', 'bench', job) : toast(job ? 'Send a repair team there first' : 'Nothing is broken'), col: '#ff9a4a' },
  };
  const can = () => !!job && !!S.damage[job] && !S.boarders[job] && !S.fires[job] && Rl.crewIn(S, job, 'repair').length > 0;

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
      const o = E('g', { 'clip-path': `url(#${cid})` }), c = E('g', { transform: `translate(${it.x} ${it.y})` }), still = E('g', { transform: `translate(${it.x} ${it.y})` }); let was = '';
      if (it.id === 'deck') still.innerHTML = boardImg(it.w, it.w / 2); if (it.id === 'facings') still.innerHTML = `<image href="${IMG['ship/board']}" x="${it.w / 2 - 160}" y="${it.h / 2 - 90}" width="320" height="160" transform="rotate(-90 ${it.w / 2} ${it.h / 2 - 10})"/>`;
      o.append(still, c); g.append(o);
      layer(`<path d="M${it.x + 22} ${it.y + 3}H${it.x + it.w - 22}" stroke="#fff" stroke-opacity=".12" stroke-width="3" stroke-linecap="round" pointer-events="none"/>`);
      upd.push(V => { const f = document.activeElement, k = f && c.contains(f) && (f.dataset.room || f.dataset.job); const now = SCREEN[it.id](V, it.w, it.h, st); if (now === was) return; was = now; c.innerHTML = now; if (k) { const n = c.querySelector(`[data-room="${k}"],[data-job="${k}"]`); if (n) n.focus(); } });
    } else if (it.t === 'gauge') {
      const val = layer(''), n = E('g', { class: 'needle' }); val.setAttribute('pointer-events', 'none');
      n.innerHTML = `<path d="M${it.x - 18} ${it.y - 4}L${it.x + it.r * .8} ${it.y}L${it.x - 18} ${it.y + 4}Z" fill="#b3261c" stroke="#5a0f0a" stroke-width=".8" style="filter:drop-shadow(2px 4px 1px #0007)"/>`; g.append(n);
      layer(`<circle cx="${it.x}" cy="${it.y}" r="${it.r * .13}" fill="#1d1a16"/><circle cx="${it.x - 2}" cy="${it.y - 3}" r="${it.r * .045}" fill="#fff" opacity=".6"/><path d="M${it.x - it.r * .66} ${it.y - it.r * .42}A${it.r * .8} ${it.r * .8} 0 0 1 ${it.x + it.r * .2} ${it.y - it.r * .76}" stroke="#fff" stroke-opacity=".35" stroke-width="7" fill="none" stroke-linecap="round" pointer-events="none"/>`);
      upd.push(V => { const v = GAUGE[it.id](V); turnTo(n, it, 150 + 240 * Math.max(0, Math.min(1, v / it.max))); val.innerHTML = tx(it.x, it.y + it.r * .47, it.label, Math.min(21, it.r * 2.1 / it.label.length * 1.55), '#3a3226') + tx(it.x, it.y + it.r * .82, (it.id === 'range' ? v.toFixed(1) : Math.round(v)) + (it.id === 'bite' || it.id === 'signal' ? '%' : it.id === 'speed' ? ' m/s' : ''), 27, '#1d1a16'); });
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
        l.innerHTML = (on ? `<rect x="${it.x + 7}" y="${it.y + 7}" width="${it.w - 14}" height="${it.h - 14}" rx="11" fill="${K.col}" opacity=".78" style="filter:drop-shadow(0 0 12px ${K.col})"/>` : K.fill && K.fill() > .02 ? `<rect x="${it.x + 14}" y="${it.y + it.h - 20}" width="${((it.w - 28) * K.fill()).toFixed(1)}" height="7" rx="3.5" fill="#c4452f"/>` : '') + tx(cx, cy - (K.fill ? 7 : 1), a, fit(a), '#1d1a16') + tx(cx, cy + (K.fill ? 17 : 25), b, sub, on ? '#1d1a16' : '#5a4f3c'); h.setAttribute('aria-pressed', !!on); h.setAttribute('aria-label', a + ', ' + b); });
    } else if (it.t === 'stick') { // a sprung stick: it goes back to the middle when let go. Up is nose up, or up
      const R0 = it.r * .62, live = layer(''), h = E('circle', { class: 'hit', tabindex: 0, role: 'application', 'aria-label': `${it.label}: arrow keys`, cx: it.x, cy: it.y, r: it.r }); g.append(h);
      layer(tx(it.x, it.y + it.r + 50, it.label, 24, '#fff4d8')).setAttribute('pointer-events', 'none');
      const put = (x, y) => { const l = Math.max(1, Math.hypot(x, y)); send(st, it.id, [x / l, y / l], 1); };
      h.addEventListener('pointerdown', e => { e.preventDefault(); h.focus({ preventScroll: true }); const f = q => put((q.x - it.x) / R0, -(q.y - it.y) / R0); drags[e.pointerId] = { svg: h.ownerSVGElement, f, end: () => put(0, 0) }; f(pt(h.ownerSVGElement, e)); });
      upd.push(() => { const e = S.set, x = it.id === 'steer' ? e.x : e.sx, y = it.id === 'steer' ? e.y : e.sy, bx = it.x + x * R0, b = it.y - y * R0, r = it.r * .36; live.innerHTML = `<path d="M${it.x} ${it.y}L${bx} ${b}" stroke="#8d887c" stroke-width="${it.r * .2}" stroke-linecap="round"/><path d="M${it.x} ${it.y}L${bx} ${b}" stroke="#d8d2c2" stroke-width="${it.r * .06}" stroke-linecap="round"/><ellipse cx="${bx + 8}" cy="${b + 15}" rx="${r}" ry="${r * .95}" fill="#000" opacity=".4"/><circle cx="${bx}" cy="${b}" r="${r}" fill="url(#ball)"/><ellipse cx="${bx - r * .3}" cy="${b - r * .42}" rx="${r * .3}" ry="${r * .2}" fill="#fff" opacity=".65"/>`; });
    } else if (it.t === 'sockets') {
      const l = layer(it.rows_label.map((t, r) => tx(28, it.y + r * it.dy + 9, t, 28, '#fff4d8', 'start')).join('')), c = layer('');
      if (it.id === 'power') Rl.SYSTEMS.forEach((sys, r) => { for (let i = 0; i < 4; i++) { const h = E('circle', { class: 'hit', tabindex: 0, role: 'button', 'aria-label': `${it.rows_label[r]}: ${i + 1} power`, cx: it.x + i * it.dx, cy: it.y + r * it.dy, r: 45 }); g.append(h); press(h, () => send(st, 'power', { sys, n: S.power[sys] === i + 1 ? i : i + 1 })); } });
      else layer(tx(320, 594, 'Power in reserve', 24, '#fff4d8')); void l;
      upd.push(V => { c.innerHTML = it.id === 'power' ? Rl.SYSTEMS.map((sys, r) => [...Array(S.power[sys]).keys()].map(i => chip(it.x + i * it.dx, it.y + r * it.dy, it.r * .92, by[CHIP[sys]].accent)).join('')).join('') : [...Array(Math.max(0, Math.min(10, V.reserve))).keys()].map(i => chip(it.x + i * it.dx, it.y, it.r * .9, '#c79a52')).join(''); });
    }
  }
  const step = (e, f) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (d) { e.preventDefault(); f(d); } };
  const pt = (svg, e) => { const b = svg.getBoundingClientRect(), v = svg.viewBox.baseVal; return { x: (e.clientX - b.left) / b.width * v.width, y: (e.clientY - b.top) / b.height * v.height }; };
  const drags = {}; // one drag for each finger, so a stick and the throttle move together
  function grab(h, f) { h.addEventListener('pointerdown', e => { e.preventDefault(); h.focus({ preventScroll: true }); drags[e.pointerId] = { svg: h.ownerSVGElement, f }; f(pt(h.ownerSVGElement, e)); }); }
  function press(h, f) { h.addEventListener('click', f); h.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f(); } }); }
  addEventListener('pointermove', e => { const d = drags[e.pointerId]; if (d) d.f(pt(d.svg, e)); });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { const d = drags[e.pointerId]; delete drags[e.pointerId]; if (d && d.end) d.end(); });

  function mount(st) {
    const root = $('console'), s = by[st]; root.textContent = ''; upd = [];
    for (const side of ['left', 'right']) {
      const d = document.createElement('div'); d.className = 'half'; d.style.backgroundImage = `url(${IMG[`consoles/${st}_${side}`]})`;
      const svg = E('svg', { viewBox: `0 0 ${W} ${H}` }); svg.innerHTML = '<defs><linearGradient id="bake" x2="0" y2="1"><stop stop-color="#4a423c"/><stop offset=".5" stop-color="#231e1b"/><stop offset="1" stop-color="#100d0c"/></linearGradient><radialGradient id="ball" cx=".36" cy=".3" r=".8"><stop stop-color="#d8493a"/><stop offset=".55" stop-color="#94231a"/><stop offset="1" stop-color="#3a0a07"/></radialGradient></defs>'; d.append(svg); root.append(d);
      if (side === 'left') {
        const l = E('g', {}); svg.append(l);
        upd.push(() => { const from = Object.keys(S.calls[st] || {})[0], n = S.power[POWER[st]] || 0; const msg = from ? NEED[`${from}>${st}`] || 'A word, please' : ''; l.innerHTML = (from ? tx(46, 50, by[from].name + ' asks', 19, '#ffd23a', 'start') + tx(46, 71, msg, Math.min(21, 700 / msg.length), '#fff', 'start') : tx(46, 63, s.full, 27, '#efe4c8', 'start')) + (POWER[st] ? [...Array(n).keys()].map(i => chip(432 + 54 * i, 54, 18, by[CHIP[POWER[st]]].accent)).join('') : ''); });
        const h = E('rect', { class: 'hit', x: 28, y: 26, width: 364, height: 56, 'aria-label': 'Clear the call' }); svg.append(h); press(h, () => { const f = Object.keys(S.calls[st] || {})[0]; if (f) send(st, 'answer', f); });
      } else {
        ST.filter(o => o.id !== st).forEach((o, i) => {
          const x = 50 + 62 * i, c = E('g', {}); svg.append(c); const h = E('circle', { class: 'hit', tabindex: 0, role: 'button', 'aria-label': `Call ${o.name}`, cx: x, cy: 54, r: 31 }); svg.append(h); press(h, () => { if ((S.calls[st] || {})[o.id]) return send(st, 'answer', o.id); send(st, 'call', o.id); if ((S.calls[o.id] || {})[st]) toast(`${o.name}: ${NEED[`${st}>${o.id}`] || 'a word, please'}`); });
          upd.push(() => { const asks = (S.calls[st] || {})[o.id], sent = (S.calls[o.id] || {})[st], lit = asks || sent; c.innerHTML = `<g class="jewel${asks ? ' on' : ''}"><circle cx="${x}" cy="54" r="18" fill="${lit ? mix(o.accent, '#ffffff', .45) : mix(o.accent, '#000000', .35)}" ${lit ? `style="filter:drop-shadow(0 0 9px ${mix(o.accent, '#ffffff', .5)})"` : ''}/><circle cx="${x - 5}" cy="47" r="5" fill="#fff" opacity="${lit ? .8 : .25}"/></g>` + tx(x, 61, SHORT[o.id], 18, lit ? '#1d1a16' : '#fff4d8'); });
        });
        const c = E('g', {}), h = E('rect', { class: 'hit', tabindex: 0, role: 'button', 'aria-label': 'Answer the call', x: 478, y: 22, width: 138, height: 64 }); svg.append(c, h); press(h, () => { const f = Object.keys(S.calls[st] || {})[0]; if (f) send(st, 'answer', f); else toast('Nobody is calling'); });
        upd.push(() => { const on = Object.keys(S.calls[st] || {}).length; c.innerHTML = (on ? '<rect class="jewel on" x="488" y="32" width="118" height="44" rx="9" fill="#ffd23a" opacity=".85"/>' : '') + tx(547, 62, 'Answer', 24, on ? '#1d1a16' : '#8a7f68'); });
      }
      s[side].forEach(it => part(svg, it, st));
    }
    root.onpointerdown = e => { const d = e.target.dataset || {}; if (d.room) send(st, 'team', { team: team[st], room: d.room }); if (d.job) { job = d.job; click(); refresh(); } };
    root.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset && (e.target.dataset.room || e.target.dataset.job)) { e.preventDefault(); root.onpointerdown(e); } };
    fitConsole();
  }
  function fitConsole() {
    const m = $('console'), w = m.clientWidth, h = m.clientHeight, wide = w > h * 1.05, s = wide ? Math.min((w - 12) / (W * 2), (h - 8) / H) : (w - 12) / W;
    m.style.gridTemplateColumns = `repeat(${wide ? 2 : 1},${W * s}px)`; m.querySelectorAll('.half').forEach(d => { d.style.width = W * s + 'px'; d.style.height = H * s + 'px'; });
  }
  addEventListener('resize', fitConsole);

  // ---- the TV: the ship, its shields, and what is going wrong. Only our own ship: what the raider is up to is Sensors' to tell
  const clockText = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  let tvBuilt = false;
  function tv() {
    if (!tvBuilt) { tvBuilt = true; $('ship').innerHTML = `<svg viewBox="-70 20 2540 1160" role="group" aria-label="Ship schematic">${boardImg(2400, 1200)}<g id="shields"></g><g id="marks"></g></svg>`; }
    const bar = (k, d) => { let g = ''; for (let i = 0; i < R.shield_max; i++) { const on = Math.max(0, Math.min(1, S.shield[k] - i)); g += `<path d="${d(i * 24)}" fill="none" stroke="#8ccfff" stroke-width="15" stroke-linecap="round" opacity="${(.08 + .85 * on).toFixed(2)}"/>`; } return g; };
    set($('shields'), bar('port', o => `M420 ${190 - o}H1500`) + bar('stbd', o => `M420 ${1035 + o}H1500`) + bar('aft', o => `M${62 - o} 330V880`) + bar('fore', o => `M${2345 + o} 440Q${2385 + o} 590 ${2345 + o} 740`));
    set($('marks'), board(2400, 1200, '', true));
    const low = S.hull < R.hull_max * .35;
    set($('bars'), [['Hull', S.hull, R.hull_max, low ? '#ff5a40' : '#e6cf96'], ['Core heat', S.heat, R.heat_max, S.heat > 7 ? '#ff5a40' : '#f0953a'], ['Power', V.used, V.supply, '#8ccfff']].map(b => `<div class="bar"><span>${b[0]}</span><u style="--k:${b[3]}"><b style="width:${Math.min(100, b[1] / b[2] * 100).toFixed(1)}%"></b></u><span>${Math.ceil(b[1])}</span></div>`).join(''));
    const there = link ? link.screens() : [];
    set($('seats'), ST.map(s => `<span class="seat${there.includes(s.id) ? ' here' : ''}" style="--c:${s.accent}">${s.name}</span>`).join(''));
    $('clock').textContent = clockText(V.left); $('go').textContent = S.over ? 'New mission' : S.running ? 'Pause' : S.t ? 'Carry on' : 'Start the mission';
    set($('log'), S.log.length ? S.log.slice(0, 7).map(l => `<li class="${l.tone}" style="--c:${by[l.who].accent}">${l.room ? NAME[l.room] + ': ' : ''}${esc(l.text)}</li>`).join('') : '<li style="--c:#c79a52">A raider is closing on us. Take your stations.</li>');
    document.body.classList.toggle('alarm', low && S.running);
  }
  const set = (e, html) => { if (e._was !== html) { e._was = html; e.innerHTML = html; } };

  // ---- the main screen: the 3D picture is bridge-room-view.js; this lays the marks over it
  let starting = null;
  function startView() { if (!starting) starting = window.BridgeView($('main3d'), T.ship.hull_m).then(v => { screen3d = v; v.push(S); }, () => { $('camName').textContent = 'The picture needs three.js from the internet'; }); }
  function frame() {
    requestAnimationFrame(frame); if ($('main3d').hidden || !screen3d) return; const p = screen3d.draw(); if (!p) return;
    const w = $('main3d').clientWidth, h = $('main3d').clientHeight, m = 26, off = p.behind || Math.abs(p.x) > 1 || Math.abs(p.y) > 1; let x = p.x, y = p.y; if (off) { const l = Math.max(Math.abs(x), Math.abs(y), .001); x /= l; y /= l; }
    const px = Math.max(m, Math.min(w - m, (x + 1) / 2 * w)), py = Math.max(m, Math.min(h - m, (1 - y) / 2 * h)), r = Math.max(18, Math.min(h * .42, p.r)), a = Math.atan2(-y * h, x * w) * 180 / Math.PI, k = r * .4, far = V.range >= 1000 ? (V.range / 1000).toFixed(1) + ' km' : Math.round(V.range / 10) * 10 + ' m';
    $('marks3d').innerHTML = (!p.seen ? '' : off ? `<path transform="translate(${px} ${py}) rotate(${a})" d="M14 0L-10 -12L-4 0L-10 12Z" fill="#ff7a5a"/>` : `<path d="M${px - r} ${py - r + k}V${py - r}H${px - r + k}M${px + r - k} ${py - r}H${px + r}V${py - r + k}M${px + r} ${py + r - k}V${py + r}H${px + r - k}M${px - r + k} ${py + r}H${px - r}V${py + r - k}" fill="none" stroke="#ff7a5a" stroke-width="2.5"/><text x="${px}" y="${py + r + 24 > h - 6 ? py - r - 10 : py + r + 24}" text-anchor="middle">Raider ${far}</text>`)
      + (S.set.cam === 'fore' ? `<path d="M${w / 2 - 16} ${h / 2}h10m12 0h10M${w / 2} ${h / 2 - 16}v10m0 12v10" stroke="#efe4c8" stroke-opacity=".7" stroke-width="2"/>` : '');
    $('hurt').style.opacity = (p.red * .8).toFixed(2);
  }
  const CAMS = { fore: 'Ahead', port: 'Port', stbd: 'Starboard', aft: 'Astern', target: 'Raider', out: 'Outside' };
  function mainText() {
    $('camName').textContent = CAMS[S.set.cam] + (S.set.zoom ? `, ${[1, 2, 4][S.set.zoom]}x` : '');
    set($('banner'), S.over ? `<b>${{ won: 'The raider is beaten', lost: 'The ship is lost', draw: 'The raider slipped away' }[S.over]}</b>` : !S.running ? `<b>${S.t ? 'Paused' : 'Take your stations'}</b>` : '');
  }

  // ---- which screen this is
  function refresh() {
    V = Rl.view(R, S); const st = view === 'bridge' ? solo : view;
    if (by[st]) upd.forEach(f => f(V)); if (!$('tv').hidden) tv(); if (!$('main3d').hidden) mainText();
    for (const b of $('nav').children) { const s = b.dataset.go; b.classList.toggle('called', !!(S.calls[s] && Object.keys(S.calls[s]).length)); }
    benchWatch();
  }
  function go(v, push) {
    const all = innerWidth >= 900 && innerHeight >= 560;
    view = ['screens', 'tv', 'main', 'benches'].includes(v) || by[v] || v === 'bridge' && all ? v : all ? 'bridge' : 'screens'; const st = view === 'bridge' ? solo : view;
    document.body.dataset.view = view; $('tv').hidden = !(view === 'tv' || view === 'bridge'); $('main3d').hidden = !(view === 'main' || view === 'bridge'); $('console').hidden = !by[st]; $('gallery').hidden = view !== 'benches'; $('screens').hidden = view !== 'screens';
    for (const b of $('nav').children) b.setAttribute('aria-current', b.dataset.go === view || view === 'bridge' && b.dataset.go === solo ? 'page' : 'false');
    if (!$('main3d').hidden) startView(); if (by[st]) mount(st); refresh(); fitConsole(); if (push) location.hash = view;
  }
  $('nav').innerHTML = [['bridge', 'Whole bridge', '#8a6a3a'], ['screens', 'Screens', '#5f6470'], ...ST.map(s => [s.id, s.name, s.accent])].map(b => `<button data-go="${b[0]}" style="--c:${b[2]}"><i></i>${b[1]}</button>`).join('');
  $('screens').querySelector('.grid').innerHTML = [['tv', 'Ship schematic', 'For the TV everyone can see', IMG['ship/board'], '#8a6a3a'], ['main', 'Main screen', 'The view out, managed by Helm', '', '#2a3550'], ...ST.map(s => [s.id, s.full, '', IMG[`consoles/${s.id}_right`], s.accent]), ['benches', 'Practice repairs', 'Six benches, two people each', IMG['repairs/valves'], '#5f7468']].map(c => `<button data-go="${c[0]}" style="--c:${c[4]}"><div style="${c[3] ? `background-image:url(${c[3]})` : 'background:radial-gradient(circle at 70% 35%,#ffe2b0 0 3%,#3a4a78 8%,#0a0e1a 45%)'}"></div><b>${c[1]}</b>${c[2] ? `<span>${c[2]}</span>` : ''}</button>`).join('');
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-go]'); if (!b) return; const v = b.dataset.go; if (view === 'bridge' && by[v]) { solo = v; go('bridge'); } else go(v, 1); });
  addEventListener('hashchange', () => { const h = location.hash.slice(1); if (h !== view) go(h); });
  $('ship').onclick = e => { const r = e.target.dataset.room; if (r) roomCard(r); }; $('ship').onkeydown = e => { if (e.key === 'Enter' && e.target.dataset.room) roomCard(e.target.dataset.room); };
  $('go').onclick = () => { click(.5); if (S.over) return fresh(); send('helm', 'start', !S.running); };
  $('sound').onclick = e => { sound = !sound; e.target.textContent = sound ? 'Sound on' : 'Sound off'; };
  $('full').onclick = () => { const d = document; if (d.fullscreenElement) d.exitFullscreen(); else if (d.documentElement.requestFullscreen) d.documentElement.requestFullscreen().catch(() => toast('Full screen is not allowed here')); };
  function fresh() { if (link && !link.host) return link.command('helm', { k: 'fresh' }); S = Rl.newGame(R, seedNow()); job = ''; if (screen3d) screen3d.push(S); refresh(); }
  function roomCard(r) {
    const d = $('room'), who = Object.keys(S.teams).filter(t => S.teams[t].room === r && S.teams[t].go >= 1).map(t => `${by[Rl.TEAMS[t]].name} team ${t[1]}`), g = T.repairs.games[R.rooms[r].game];
    d.innerHTML = `<header><h2>${NAME[r]}</h2><button class="plain" data-close>Close</button></header><img alt="${NAME[r]}, seen from above" src="${IMG['ship/' + r]}"><div><p>${r === 'bridge' ? 'Where the eight stations sit.' : 'With a team here: ' + R.rooms[r].action.charAt(0).toLowerCase() + R.rooms[r].action.slice(1) + '.'}</p><p class="note">${who.length ? who.join(', ') + ' here.' : 'Nobody is here.'} ${S.damage[r] ? 'Broken: needs the ' + g.name.toLowerCase() + '.' : S.fires[r] ? 'On fire.' : `If it breaks: ${g.name.toLowerCase()}.`}</p></div>`;
    d.showModal();
  }
  for (const d of [$('room'), $('fix')]) d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });

  // ---- flying by keys and by gamepad, on the helm's own screen
  const held = {}, FLY = { ArrowLeft: ['steer', 0, -1], ArrowRight: ['steer', 0, 1], ArrowUp: ['steer', 1, 1], ArrowDown: ['steer', 1, -1], a: ['thrust', 0, -1], d: ['thrust', 0, 1], r: ['thrust', 1, 1], f: ['thrust', 1, -1] };
  const flying = () => (view === 'helm' || view === 'bridge' && solo === 'helm') && !$('fix').open && !$('room').open;
  function fly() { for (const k of ['steer', 'thrust']) { const v = [0, 0]; for (const h in held) if (FLY[h][0] === k) v[FLY[h][1]] += FLY[h][2]; send('helm', k, v, 1); } }
  addEventListener('keydown', e => {
    if (!flying() || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.length === 1 ? e.key.toLowerCase() : e.key, on = document.activeElement, slider = on && on.getAttribute && on.getAttribute('role') === 'slider';
    if (FLY[k] && !(slider && k.startsWith('Arrow'))) { e.preventDefault(); if (!held[k]) { held[k] = 1; fly(); } }
    if (e.repeat) return; if (k === 'w' || k === 's') send('helm', 'throttle', Math.max(0, Math.min(4, S.set.throttle + (k === 'w' ? 1 : -1)))); if (k === 'q' || k === 'e') send('helm', 'roll', Math.max(0, Math.min(4, S.set.roll + (k === 'e' ? 1 : -1))));
  });
  addEventListener('keyup', e => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (held[k]) { delete held[k]; fly(); } });
  addEventListener('blur', () => { if (Object.keys(held).length) { for (const k in held) delete held[k]; fly(); } });
  let padWas = '';
  function pad() { const p = flying() && navigator.getGamepads && [...navigator.getGamepads()].find(Boolean); if (!p) return; const z = v => Math.abs(v || 0) < .15 ? 0 : Math.round(v * 20) / 20, a = [z(p.axes[0]), -z(p.axes[1]), z(p.axes[2]), -z(p.axes[3])], now = a.join(); if (now === padWas) return; padWas = now; send('helm', 'steer', a.slice(0, 2), 1); send('helm', 'thrust', a.slice(2), 1); }

  // ---- a repair bench, and the partner's card. Every screen builds both from the seed in the state, so the card can be elsewhere
  const rnds = seed => () => { seed = (seed + 0x9e3779b9) >>> 0; let z = seed; z = Math.imul(z ^ (z >>> 16), 0x21f0aaad); z = Math.imul(z ^ (z >>> 15), 0x735a2d97); return ((z ^ (z >>> 15)) >>> 0) / 4294967296; };
  const cardHtml = (g, m) => `<div class="card"><p><b>Partner's card</b></p><p>${g.partner}</p><svg viewBox="0 0 640 520">${m.card()}</svg></div>`;
  /** Is somebody else on another screen, so that the card can go to them? */
  const partners = () => !!link && link.screens().some(s => by[s] && s !== 'repair');
  function fix(id, room, seed) {
    const g = T.repairs.games[id], d = $('fix'), m = window.BridgeRepairs.make(id, rnds(seed)), away = room && partners(); let slips = 0, done = false;
    d.innerHTML = `<header><h2>${g.name}${room ? ': ' + NAME[room] : ''}</h2><div class="sand" aria-hidden="true"><b></b></div><span id="left"></span><button class="plain" data-close>Leave</button></header><div class="pair${away ? ' alone' : ''}"><div><p>${g.how}</p><div class="bench" style="background-image:url(${IMG['repairs/' + id]})"><svg viewBox="0 0 640 560"></svg></div></div>${away ? '<p class="listen">Your partner has the card on their screen. Talk to them.</p>' : cardHtml(g, m)}</div>`;
    const svg = d.querySelector('.bench svg'), b = bench = { room, seed, m, left: T.repairs.time_s, total: T.repairs.time_s };
    b.show = () => { if (room && S.bench) { b.left = S.bench.left; b.total = S.bench.total; } d.querySelector('.sand b').style.width = Math.max(0, b.left / b.total * 100) + '%'; $('left').textContent = Math.max(0, Math.ceil(b.left)) + ' s'; if (!room && b.left <= 0 && !done) { done = true; toast('Out of time'); shut(); } };
    const shut = () => setTimeout(() => { if (bench === b && d.open) d.close(); }, 1300);
    const draw = () => {
      const f = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.k; svg.innerHTML = m.bench(); if (f) { const n = svg.querySelector(`[data-k="${f}"]`); if (n) n.focus({ preventScroll: true }); }
      while (m.slips() > slips) { slips++; if (room) send('repair', 'slip', 1, 1); else b.left -= 5; toast('Wrong one: 5 s lost'); }
      if (!done && m.won()) { done = b.done = true; click(.4); toast(room ? `${NAME[room]} is working again` : 'Fixed'); if (room) send('repair', 'fixed', room); shut(); }
    };
    svg.onpointerdown = e => { if (done) return; e.preventDefault(); m.down(pt(svg, e)); click(); draw(); drags[e.pointerId] = { svg, f: p => { b.at = p; m.move(p); draw(); }, end: () => { m.up(b.at || { x: -99, y: -99 }); draw(); } }; b.at = pt(svg, e); };
    svg.onkeydown = e => { const k = e.target.dataset.k; if (!k || done) return; const f = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (f) { e.preventDefault(); m.key(k, f); draw(); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); m.key(k, 0); if (id === 'patch') { const c = e.target; m.down({ x: +c.getAttribute('cx'), y: +c.getAttribute('cy') }); } draw(); } };
    b.show(); if (!d.open) d.showModal(); draw();
  }
  $('fix').addEventListener('close', () => { const b = bench; bench = null; if (b && b.room && !b.done && !b.card && S.bench && S.bench.seed === b.seed) send('repair', 'leave', 1, 1); });
  /** The other half of a repair: the card, on a screen that is not Repair's. */
  function holdCard() { if (!S.bench) return; const room = S.bench.room, id = R.rooms[room].game, g = T.repairs.games[id], m = window.BridgeRepairs.make(id, rnds(S.bench.seed)), d = $('fix'); bench = { room, seed: S.bench.seed, card: true, show() {} }; d.innerHTML = `<header><h2>${g.name}: ${NAME[room]}</h2><button class="plain" data-close>Close</button></header><div class="pair alone">${cardHtml(g, m)}</div>`; d.showModal(); }
  $('holdCard').onclick = holdCard;
  function benchWatch() {
    const st = view === 'bridge' ? solo : view, b = S.bench;
    if (bench && bench.room && !bench.done && (!b || b.seed !== bench.seed)) { bench.done = true; if (!bench.card) toast('The repair stopped'); $('fix').close(); }
    if (b && st === 'repair' && !bench) fix(R.rooms[b.room].game, b.room, b.seed);
    $('holdCard').hidden = !(b && by[st] && st !== 'repair' && !bench && view !== 'bridge'); if (b) $('holdCard').textContent = `Hold Repair's card: ${NAME[b.room]}, ${Math.max(0, Math.ceil(b.left))} s`;
    if (bench) bench.show();
  }
  $('gallery').querySelector('.grid').innerHTML = Object.entries(T.repairs.games).map(([k, g]) => `<button data-try="${k}"><div style="background-image:url(${IMG['repairs/' + k]})"></div><b>${g.name}</b><span>${Object.keys(R.rooms).filter(r => R.rooms[r].game === k).map(r => NAME[r]).join(', ')}</span></button>`).join('');
  $('gallery').onclick = e => { const b = e.target.closest('[data-try]'); if (b) fix(b.dataset.try, '', seedNow()); };

  // named screenshots: each sets the page to a state worth looking at (tools/mockups/shoot.mjs)
  function demo() {
    if ($('fix').open) $('fix').close(); if ($('room').open) $('room').close(); S = Rl.newGame(R, 77); const a = (s, k, v) => Rl.apply(R, S, s, { k, v }); a('helm', 'start', true); a('engineering', 'output', 3); a('engineering', 'power', { sys: 'sensors', n: 2 }); a('engineering', 'power', { sys: 'weapons', n: 2 }); a('helm', 'throttle', 3); a('repair', 'team', { team: 'r3', room: 'kitchen' });
    for (let i = 0; i < 70; i++) Rl.step(R, S); S.ship.p = [0, 0, 0]; S.ship.q = [0, 0, 0, 1]; S.foe.p = [96, 34, -430]; S.foe.q = [0.1, 0.93, 0.12, 0.33]; S.foe.hull = 71; S.hull = 13; S.beam = { fore: 1, port: .62, stbd: .8 }; S.shield = { fore: 1.4, port: 1, stbd: .6, aft: 0 };
    a('sensors', 'freq', S.freq); a('sensors', 'phase', S.phase); a('weapons', 'wfreq', S.freq); a('weapons', 'call', 'sensors'); S.damage = { torpedo: 1, medical: 1 }; S.fires = { kitchen: .4 }; S.boarders = { armory: { n: 2, t: 0 } }; S.teams.r2.go = 1; S.log = [{ tone: 'bad', who: 'security', text: 'Boarders aboard', room: 'armory' }, { tone: 'bad', who: 'repair', text: 'Hit and burning', room: 'kitchen' }, { tone: 'good', who: 'weapons', text: 'Beam hit for 2.6', room: '' }]; S.running = false; S.t = 95; job = 'torpedo';
  }
  const shotOf = (name, v, f) => ({ name, setup: async () => { demo(); if (f) f(); if (v === 'bridge') solo = 'helm'; go(v); if (starting) { await starting; if (screen3d) { screen3d.push(S); screen3d.push(S); } } } });
  window.MOCKUP_SHOTS = [shotOf('bridge', 'bridge'), shotOf('tv', 'tv'), shotOf('main', 'main'), shotOf('main-target', 'main', () => { S.set.cam = 'target'; }), shotOf('main-outside', 'main', () => { S.set.cam = 'out'; }), ...ST.map(s => shotOf(s.id, s.id)), shotOf('screens', 'screens'), ...Object.keys(T.repairs.games).map(k => ({ name: 'bench-' + k, setup: () => { demo(); go('benches'); fix(k, '', 7); } })), { name: 'room', setup: () => { demo(); go('tv'); roomCard('warpcore'); } }];
  window.BRIDGE_ROOM = { get state() { return S; }, set state(s) { S = s; refresh(); }, get game() { return bench && bench.m; }, get link() { return link; }, fix, refresh, demo, go, R, info: () => screen3d && { triangles: screen3d.renderer.info.render.triangles, calls: screen3d.renderer.info.render.calls } };

  function boot(d) {
    S = d && d.v === 2 ? d : Rl.newGame(R, seedNow()); go(location.hash.slice(1));
    link = window.BridgeLink({ get: () => S, screen: () => view === 'bridge' ? 'bridge' : view, state: s => { S = s; if (screen3d && !$('main3d').hidden) screen3d.push(S); refresh(); }, command: (from, cmd) => { if (cmd && cmd.k === 'fresh') { if (S.over) fresh(); return ''; } const why = Rl.apply(R, S, from, cmd); refresh(); return why; }, refused, change: refresh });
    let was = performance.now(), owed = 0, drawn = 0;
    setInterval(() => { // the host steps the world by the clock; every screen redraws ten times a second
      const now = performance.now(), dt = Math.min(2, (now - was) / 1000); was = now; link.tick(); pad();
      if (bench && !bench.room && !bench.done) { bench.left -= dt; bench.show(); }
      if (!link.host) return; let moved = false;
      if (S.running) { owed += dt; while (owed >= R.step_s) { Rl.step(R, S); owed -= R.step_s; moved = true; } } else owed = 0;
      if (moved && screen3d && !$('main3d').hidden) screen3d.push(S); if (moved || now - drawn > 500) { drawn = now; refresh(); }
    }, 50);
    requestAnimationFrame(frame); const ready = () => { window.MOCKUP_READY = true; }; if (starting) starting.then(() => { window.MOCKUP_SCENE = screen3d && screen3d.scene; ready(); }); else ready();
  }
  boot(null);
})();
