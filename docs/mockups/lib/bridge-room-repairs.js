/* Star Crew bridge-room: the six repair games (openspec/changes/bridge-room-repairs).
 *
 * Owns what each bench asks for, how a hand works it, and what the partner's card says. A game never shows the player
 * at the bench what the card holds: that split is the point. Art is assets/bridge-room/repairs (Blender); positions come
 * from data/bridge-room/repairs.json. make(id, rnd) returns { bench(), card(), down, move, up, key, won() }, where bench()
 * and card() return SVG for a 640 x 560 view.
 */
(function (root) {
  'use strict';
  const T = JSON.parse(document.getElementById('bridge-room').textContent), IMG = T.images, G = T.repairs.games;
  const CABLE = ['#d8483a', '#e2b13a', '#3f86d6', '#efe4c8', '#5fae5a'];
  const text = (x, y, s, size = 24, fill = '#efe4c8', extra = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="middle" font-weight="700" ${extra}>${s}</text>`;
  const sprite = (n, x, y, size, rot = 0) => `<image href="${IMG['repairs/' + n]}" x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}" transform="rotate(${rot} ${x} ${y})"/>`;
  const near = (p, x, y, r) => Math.hypot(p.x - x, p.y - y) < r;
  const ang = (p, c) => Math.atan2(p.y - c.y, p.x - c.x) * 180 / Math.PI;
  const turnBy = (a, b) => ((b - a + 540) % 360) - 180;
  const needle = (it, v, max) => { const a = 150 + 240 * Math.max(0, Math.min(1, v / max)); return `<g class="needle" style="transform-origin:${it.x}px ${it.y}px;transform:rotate(${a}deg)"><path d="M${it.x - 14} ${it.y - 4}L${it.x + it.r * .8} ${it.y}L${it.x - 14} ${it.y + 4}Z" fill="#b3261c"/></g><circle cx="${it.x}" cy="${it.y}" r="11" fill="#1d1a16"/>`; };
  const shuffle = (n, rnd) => { const a = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const hit = (id, x, y, r, label) => `<circle class="hit" tabindex="0" role="button" aria-label="${label}" data-k="${id}" cx="${x}" cy="${y}" r="${r}"/>`;

  const make = {
    patch(rnd) {
      const [a, b] = G.patch.items, want = shuffle(5, rnd), top = i => ({ x: a.x + i * a.dx, y: a.y }), bot = i => ({ x: b.x + i * b.dx, y: b.y });
      const got = Array(5).fill(-1); let hold = -1, at = null;
      const cord = (i, p, q) => { const sag = Math.abs(q.y - p.y) * .35; return `<path d="M${p.x} ${p.y}C${p.x} ${p.y + sag + 60} ${q.x} ${q.y - sag + 40} ${q.x} ${q.y}" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="17" transform="translate(6 9)"/><path d="M${p.x} ${p.y}C${p.x} ${p.y + sag + 60} ${q.x} ${q.y - sag + 40} ${q.x} ${q.y}" fill="none" stroke="${CABLE[i]}" stroke-width="13" stroke-linecap="round"/>` + sprite('plug', p.x, p.y, 76) + sprite('plug', q.x, q.y, 76); };
      const put = j => { const w = got.indexOf(j); if (w >= 0) got[w] = -1; got[hold] = j; hold = -1; at = null; };
      return {
        bench: () => [0, 1, 2, 3, 4].map(i => text(top(i).x, 66, 'ABCDE'[i]) + text(bot(i).x, 514, i + 1)).join('') + (hold >= 0 ? `<circle cx="${top(hold).x}" cy="${top(hold).y}" r="40" fill="none" stroke="#ffd98a" stroke-width="4"/>` : '')
          + got.map((j, i) => j >= 0 ? cord(i, top(i), bot(j)) : '').join('') + (hold >= 0 && at ? cord(hold, top(hold), at) : '')
          + [0, 1, 2, 3, 4].map(i => hit('t' + i, top(i).x, top(i).y, 46, 'Top socket ' + 'ABCDE'[i]) + hit('b' + i, bot(i).x, bot(i).y, 46, 'Bottom socket ' + (i + 1))).join(''),
        card: () => want.map((j, i) => `<g transform="translate(${60 + i * 116} 200)"><rect x="-44" y="-70" width="88" height="210" rx="12" fill="${CABLE[i]}" stroke="#2a241b" stroke-width="3"/>${text(0, -20, 'ABCDE'[i], 46, i === 1 || i === 3 ? '#2a241b' : '#fff')}<path d="M0 0V60M-14 44L0 62L14 44" fill="none" stroke="${i === 1 || i === 3 ? '#2a241b' : '#fff'}" stroke-width="6"/>${text(0, 118, j + 1, 46, i === 1 || i === 3 ? '#2a241b' : '#fff')}</g>`).join(''),
        down(p) { for (let i = 0; i < 5; i++) { if (near(p, top(i).x, top(i).y, 50)) { hold = i; got[i] = -1; at = null; return; } if (hold >= 0 && near(p, bot(i).x, bot(i).y, 50)) { put(i); return; } } },
        move(p) { if (hold >= 0) at = p; }, up(p) { if (hold < 0 || !at) return; for (let i = 0; i < 5; i++) if (near(p, bot(i).x, bot(i).y, 60)) { put(i); return; } if (!near(p, top(hold).x, top(hold).y, 60)) hold = -1; at = null; },
        won: () => want.every((j, i) => got[i] === j),
      };
    },
    valves(rnd) {
      const gs = G.valves.items.slice(0, 3), hubs = G.valves.items.slice(3), read = w => w.map((v, i) => Math.max(0, Math.min(10, v * 1.25 - w[(i + 2) % 3] * .5)));
      let sol, want; do { sol = [0, 0, 0].map(() => 2 + Math.floor(rnd() * 7)); want = read(sol); } while (want.some(v => v < 1 || v > 9.5));
      const w = [0, 0, 0]; let on = -1, last = 0, acc = 0;
      const turn = (i, d) => { w[i] = Math.max(0, Math.min(8, w[i] + d)); };
      return {
        bench: () => { const r = read(w); return gs.map((g, i) => needle(g, r[i], 10) + text(g.x, g.y + 52, 'ABC'[i], 24, '#1d1a16')).join('') + hubs.map((h, i) => sprite('wheel', h.x, h.y, 200, w[i] * 60 + (on === i ? acc : 0)) + text(h.x, 536, 'Wheel ' + 'ABC'[i], 22) + hit('w' + i, h.x, h.y, 98, 'Wheel ' + 'ABC'[i])).join(''); },
        card: () => want.map((v, i) => { const x = 110 + i * 210, a = d => (150 + 240 * d / 10) * Math.PI / 180, p = (d, r) => `${x + Math.cos(a(d)) * r} ${200 + Math.sin(a(d)) * r}`; const lo = Math.max(0, v - .6), hi = Math.min(10, v + .6); return `<circle cx="${x}" cy="200" r="92" fill="#fbf5e2" stroke="#2a241b" stroke-width="4"/>` + [...Array(11).keys()].map(k => `<path d="M${p(k, 66)}L${p(k, 78)}" stroke="#2a241b" stroke-width="3"/>`).join('') + `<path d="M${p(lo, 72)}A72 72 0 0 1 ${p(hi, 72)}" fill="none" stroke="#2f8f4a" stroke-width="16"/><path d="M${x} 200L${p(v, 66)}" stroke="#b3261c" stroke-width="6"/>` + text(x, 260, 'ABC'[i], 30, '#2a241b') + text(x, 340, v.toFixed(1).replace('.0', ''), 40, '#2a241b'); }).join(''),
        down(p) { on = hubs.findIndex(h => near(p, h.x, h.y, 104)); acc = 0; if (on >= 0) last = ang(p, hubs[on]); },
        move(p) { if (on < 0) return; const a = ang(p, hubs[on]); acc += turnBy(last, a); last = a; while (Math.abs(acc) >= 60) { const d = Math.sign(acc); turn(on, d); acc -= d * 60; } if ((w[on] === 0 && acc < 0) || (w[on] === 8 && acc > 0)) acc = 0; }, up() { on = -1; acc = 0; },
        key(k, d) { turn(+k[1], d); },
        won: () => on < 0 && read(w).every((v, i) => Math.abs(v - want[i]) < .3),
      };
    },
    fuse(rnd) {
      const [L, r1, r2, sp] = G.fuse.items, cols = ['red', 'yellow', 'blue', 'white'], slot = i => { const r = i < 4 ? r1 : r2; return { x: r.x + (i % 4) * r.dx, y: r.y }; };
      const pats = shuffle(15, rnd).slice(0, 6).map(n => n + 1), rows = pats.map((p, i) => ({ p, f: 0, c: Math.floor(rnd() * 4) })), fs = shuffle(8, rnd); rows.forEach((r, i) => { r.f = fs[i]; });
      const todo = shuffle(6, rnd).slice(0, 2), fitted = [...Array(8)].map(() => cols[Math.floor(rnd() * 4)]); let step = 0, out = -1, err = 0;
      const lamp = (x, y, on, s = 1) => `<circle cx="${x}" cy="${y}" r="${23 * s}" fill="${on ? '#ffc23a' : '#3a2f1c'}" ${on ? 'style="filter:drop-shadow(0 0 10px #ffb020)"' : ''}/><circle cx="${x - 7 * s}" cy="${y - 8 * s}" r="${6 * s}" fill="#fff" opacity="${on ? .7 : .15}"/>`;
      const act = k => { const row = rows[todo[step]]; if (!row) return; const n = +k.slice(1); if (k[0] === 'f') { if (out < 0) { if (n === row.f) out = n; else err++; } } else if (out >= 0) { if (n === row.c) { fitted[out] = cols[n]; out = -1; step++; } else err++; } };
      return {
        bench: () => { const row = rows[todo[step]]; return [0, 1, 2, 3].map(i => lamp(L.x + i * L.dx, L.y, row && row.p >> i & 1)).join('') + text(320, 150, step > 1 ? 'All clear' : `Fault ${step + 1} of 2`, 24) + fitted.map((c, i) => (i === out ? '' : sprite('fuse_' + c, slot(i).x, slot(i).y, 108)) + text(slot(i).x - 62, slot(i).y + 8, i + 1, 22) + hit('f' + i, slot(i).x, slot(i).y, 44, 'Fuse ' + (i + 1))).join('') + text(320, 402, 'Spares', 24) + cols.map((c, i) => sprite('fuse_' + c, sp.x + i * sp.dx, sp.y, 108) + hit('s' + i, sp.x + i * sp.dx, sp.y, 44, c + ' spare')).join(''); },
        card: () => rows.map((r, k) => `<g transform="translate(40 ${40 + k * 76})"><rect width="560" height="66" rx="10" fill="#fbf5e2" stroke="#2a241b" stroke-width="2"/>${[0, 1, 2, 3].map(i => `<circle cx="${40 + i * 46}" cy="33" r="16" fill="${r.p >> i & 1 ? '#f0a820' : 'none'}" stroke="#2a241b" stroke-width="3"/>`).join('')}${text(310, 43, 'Fuse ' + (r.f + 1), 28, '#2a241b')}${text(460, 43, cols[r.c], 28, '#2a241b')}</g>`).join(''),
        down(p) { for (let i = 0; i < 8; i++) if (near(p, slot(i).x, slot(i).y, 50)) return act('f' + i); for (let i = 0; i < 4; i++) if (near(p, sp.x + i * sp.dx, sp.y, 50)) return act('s' + i); },
        key(k, d) { if (d === 0) act(k); }, slips: () => err, won: () => step > 1,
      };
    },
    crank(rnd) {
      const [well, hub, lock] = G.crank.items, marks = [12, 40, 68].map(b => b + Math.floor(rnd() * 20)); let h = 0, step = 0, on = false, last = 0, a = 0, err = 0;
      const y = v => well.y + well.h - 34 - v * 3.88, wind = d => { h = Math.max(0, Math.min(100, h + d)); a = h * 36; }, tryLock = () => { if (Math.abs(h - marks[step]) <= 3) step++; else err++; };
      return {
        bench: () => [...Array(21).keys()].map(k => `<path d="M${well.x + well.w - (k % 2 ? 20 : 34)} ${y(k * 5)}H${well.x + well.w - 6}" stroke="#ffc46a" stroke-width="3"/>${k % 2 ? '' : text(well.x + well.w + 30, y(k * 5) + 8, k * 5, 22)}`).join('') + `<g transform="translate(${well.x + 52} ${y(h)})"><path d="M-26 0C-26 -10 -14 -30 0 -36C14 -30 26 -10 26 0V${well.y + well.h - y(h) - 14}H-26Z" fill="#c8c2b2"/><path d="M-26 0C-26 -10 -14 -30 0 -36C14 -30 26 -10 26 0Z" fill="#b3261c"/><path d="M-26 0H100" stroke="#ff6a4a" stroke-width="3"/></g>` + sprite('crankarm', hub.x, hub.y, 300, a) + text(lock.x + lock.w / 2, lock.y + 52, step > 2 ? 'Locked home' : `Lock ${step + 1} of 3`, 28, '#2a241b') + `<rect class="hit" tabindex="0" role="button" aria-label="Lock here" data-k="lock" x="${lock.x}" y="${lock.y}" width="${lock.w}" height="${lock.h}" rx="14"/>` + hit('crank', hub.x, hub.y, 140, 'Crank'),
        card: () => marks.map((m, i) => `<g transform="translate(${120 + i * 200} 220)"><circle r="84" fill="#fbf5e2" stroke="#2a241b" stroke-width="4"/>${text(0, 26, m, 78, '#2a241b')}${text(0, 130, ['First', 'Then', 'Last'][i], 32, '#2a241b')}</g>`).join('') + text(320, 440, 'Within 3 either way is good enough', 26, '#2a241b'),
        down(p) { if (p.y > lock.y && p.x > lock.x) { if (step < 3) tryLock(); return; } if (near(p, hub.x, hub.y, 160)) { on = true; last = ang(p, hub); } },
        move(p) { if (!on) return; const b = ang(p, hub); wind(turnBy(last, b) / 36); last = b; }, up() { on = false; },
        key(k, d) { if (k === 'lock') { if (d === 0) tryLock(); } else wind(d); }, slips: () => err, won: () => step > 2,
      };
    },
    tune(rnd) {
      const [well, ...ks] = G.tune.items, want = [1, 2, 3].map(() => Math.floor(rnd() * 8)); const v = [0, 0, 0]; let on = -1;
      const wave = (q, x0, yc, w, amp, col) => { let d = ''; for (let i = 0; i <= 160; i++) { const t = i / 160, yy = yc - Math.sin(t * Math.PI * 2 * (q[0] + 1) + q[2] * Math.PI / 4) * amp * (q[1] + 1) / 8; d += (i ? 'L' : 'M') + (x0 + t * w).toFixed(1) + ' ' + yy.toFixed(1); } return `<path d="${d}" fill="none" stroke="${col}" stroke-width="5" stroke-linejoin="round"/>`; };
      const set = (i, p) => { let a = (ang(p, ks[i]) - 150 + 720) % 360; if (a > 300) a = 0; v[i] = Math.max(0, Math.min(7, Math.round(a / 240 * 7))); };
      return {
        bench: () => [1, 2, 3].map(k => `<path d="M${well.x + 10} ${well.y + k * well.h / 4}H${well.x + well.w - 10}M${well.x + k * well.w / 4} ${well.y + 10}V${well.y + well.h - 10}" stroke="#1f5a3c" stroke-width="2"/>`).join('') + `<g style="filter:drop-shadow(0 0 7px #5dff9a)">${wave(v, well.x + 14, well.y + well.h / 2, well.w - 28, 104, '#a6ffc4')}</g>` + ks.map((k, i) => { const a = 150 + 240 * v[i] / 7, r = k.r * .72; return `<path class="point" style="transform-origin:${k.x}px ${k.y}px;transform:rotate(${a}deg)" d="M${k.x + r * .3} ${k.y}H${k.x + r * .72}" stroke="#efe4c8" stroke-width="7" stroke-linecap="round"/>` + text(k.x, k.y + 112, ['Peaks', 'Height', 'Start'][i], 24) + hit('k' + i, k.x, k.y, 84, ['Peaks', 'Height', 'Start'][i]); }).join(''),
        card: () => `<rect x="30" y="70" width="580" height="300" rx="12" fill="#fbf5e2" stroke="#2a241b" stroke-width="4"/><path d="M30 220H610M175 70V370M320 70V370M465 70V370" stroke="#c9bb95" stroke-width="2"/>${wave(want, 44, 220, 552, 120, '#b3261c')}`,
        down(p) { on = ks.findIndex(k => near(p, k.x, k.y, 100)); if (on >= 0) set(on, p); }, move(p) { if (on >= 0) set(on, p); }, up() { on = -1; },
        key(k, d) { const i = +k[1]; v[i] = Math.max(0, Math.min(7, v[i] + d)); }, won: () => on < 0 && want.every((x, i) => x === v[i]),
      };
    },
    bolts(rnd) {
      const pts = G.bolts.items[1].pts, order = shuffle(6, rnd), pull = Array(6).fill(0); let step = 0, err = 0;
      const act = i => { if (i === order[step]) { if (++pull[i] === 3) step++; } else if (pull[i] < 3) { err++; pull.fill(0); step = 0; } };
      return {
        bench: () => text(320, 288, `${step} of 6 tight`, 30, '#1d1a16') + pts.map(([x, y], i) => sprite('bolt', x, y, 90, -120 + pull[i] * 40) + (pull[i] === 3 ? `<circle cx="${x}" cy="${y}" r="47" fill="none" stroke="#8fd68a" stroke-width="6"/>` : pull[i] ? `<circle cx="${x}" cy="${y}" r="47" fill="none" stroke="#ffd98a" stroke-width="6" pathLength="3" stroke-dasharray="${pull[i]} 3" transform="rotate(-90 ${x} ${y})"/>` : '') + hit('b' + i, x, y, 48, 'Bolt ' + (i + 1))).join(''),
        card: () => `<rect x="110" y="84" width="420" height="392" rx="34" fill="#fbf5e2" stroke="#2a241b" stroke-width="4"/>` + pts.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="40" fill="#c4622a"/>${text(x, y + 15, order.indexOf(i) + 1, 44, '#fff')}`).join(''),
        down(p) { pts.forEach(([x, y], i) => { if (near(p, x, y, 50)) act(i); }); }, key(k, d) { if (d === 0) act(+k[1]); }, slips: () => err, won: () => step === 6,
      };
    },
  };
  root.BridgeRepairs = { make: (id, rnd) => Object.assign({ move() {}, up() {}, key() {}, slips: () => 0 }, make[id](rnd)) };
})(window);
