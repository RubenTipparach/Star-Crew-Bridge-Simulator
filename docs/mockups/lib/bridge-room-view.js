/* Star Crew bridge room: the main screen, in three.js.
 *
 * Owns the picture out of the ship, and no rule: it draws the state it is given, a tenth of a second late so that moves
 * between two states are smooth. Helm chooses the view and the zoom (set.cam, set.zoom); nothing here moves the camera on
 * its own. Low poly, one sun, no textures.
 */
(function () {
  'use strict';
  /** Mulberry32: seeded scatter for stars and rock shapes. */
  const gen = a => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  window.BridgeView = async function (box, hullOutline) {
    const T = await import('three'), scene = new T.Scene(), cam = new T.PerspectiveCamera(60, 1, 1, 60000), gl = new T.WebGLRenderer({ antialias: true });
    gl.setPixelRatio(Math.min(devicePixelRatio, 2)); gl.toneMapping = T.ACESFilmicToneMapping; box.prepend(gl.domElement); scene.background = new T.Color('#05070d');
    const sunDir = new T.Vector3(0.75, 0.42, -0.35).normalize(), sun = new T.DirectionalLight('#ffe6c0', 3.2); sun.position.copy(sunDir); scene.add(sun, new T.HemisphereLight('#5a78b8', '#2a1c30', 0.9));
    const mat = (c, o) => new T.MeshStandardMaterial(Object.assign({ color: c, flatShading: true, roughness: 0.75 }, o)), glow = c => new T.MeshBasicMaterial({ color: c, toneMapped: false });
    const V = a => new T.Vector3(a[0], a[1], a[2]);
    // a soft round sprite for the sun, engines and blasts
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g2 = cv.getContext('2d'), gr = g2.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, '#fff'); gr.addColorStop(0.25, '#ffffff90'); gr.addColorStop(1, '#ffffff00'); g2.fillStyle = gr; g2.fillRect(0, 0, 128, 128); const soft = new T.CanvasTexture(cv);
    const puff = (c, size) => { const s = new T.Sprite(new T.SpriteMaterial({ map: soft, color: c, blending: T.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.setScalar(size); return s; };

    // the far sky travels with the camera: stars, a band of them, the sun and a ringed planet
    const sky = new T.Group(); scene.add(sky);
    { const r = gen(41), n = 4200, p = new Float32Array(n * 3), c = new Float32Array(n * 3), axis = new T.Vector3(0.3, 0.9, 0.25).normalize(), v = new T.Vector3(), tint = ['#cfdcff', '#ffffff', '#ffe9cc', '#ffd0a8'].map(x => new T.Color(x));
      for (let i = 0; i < n; i++) { do { v.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1); } while (v.lengthSq() > 1 || v.lengthSq() < 0.01); v.normalize(); if (i > n * 0.55) v.addScaledVector(axis, -v.dot(axis) * (0.75 + r() * 0.25)).normalize(); v.multiplyScalar(30000).toArray(p, i * 3); const b = 0.18 + 0.95 * Math.pow(r(), 5), t = tint[Math.floor(r() * 4)]; c[i * 3] = t.r * b; c[i * 3 + 1] = t.g * b; c[i * 3 + 2] = t.b * b; }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('color', new T.BufferAttribute(c, 3)); sky.add(new T.Points(g, new T.PointsMaterial({ size: 2.1, sizeAttenuation: false, vertexColors: true, depthWrite: false }))); }
    { const s = puff('#ffdca8', 9000); s.position.copy(sunDir).multiplyScalar(26000); const s2 = puff('#ffffff', 2600); s2.position.copy(s.position); sky.add(s, s2); }
    { const pl = new T.Group(), g = new T.IcosahedronGeometry(6200, 24), p = g.attributes.position, c = new Float32Array(p.count * 3), a = new T.Color(), cols = ['#22506e', '#2f6d7c', '#7c9a7a', '#c0a878', '#e8e2d0'].map(x => new T.Color(x)), v = new T.Vector3();
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const h = Math.sin(v.x * 4.1 + Math.sin(v.y * 6.3) * 1.4) + Math.sin(v.z * 5.3 + v.x * 3.1) * 0.8 + Math.sin(v.y * 12 + v.z * 9) * 0.35; a.copy(Math.abs(v.y) > 0.88 ? cols[4] : h > 1 ? cols[3] : h > 0.55 ? cols[2] : h > 0 ? cols[1] : cols[0]).toArray(c, i * 3); }
      g.setAttribute('color', new T.BufferAttribute(c, 3)); pl.add(new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })));
      const ring = new T.Mesh(new T.RingGeometry(8200, 11800, 96), new T.MeshBasicMaterial({ color: '#b8a582', transparent: true, opacity: 0.35, side: T.DoubleSide })); ring.rotation.set(1.25, 0.25, 0); pl.add(ring); pl.position.set(-9500, -3600, -20500); sky.add(pl); }

    // two ships. Ours grows out of the same outline as the ship board; the raider is a hooked hull with two prongs
    const ext = (pts, h, m, bevel = 2) => { const sh = new T.Shape(pts.map(p => new T.Vector2(p[0], p[1]))), g = new T.ExtrudeGeometry(sh, { depth: h, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1 }); g.translate(0, 0, -h / 2); g.rotateX(-Math.PI / 2); return new T.Mesh(g, m); };
    const mine = new T.Group(), flames = [];
    { const k = 1.15, o = hullOutline.map(p => [p[1] * k, p[0] * k]); // the board's nose is +x; the ship's is -z
      const hull = ext(o, 5, mat('#cfc6b0')), top = ext(o.map(p => [p[0] * 0.62, p[1] * 0.74]), 4, mat('#a8a294')), keel = ext(o.map(p => [p[0] * 0.5, p[1] * 0.8]), 4, mat('#77736a')); top.position.y = 5.5; keel.position.y = -5; mine.add(hull, top, keel);
      const strip = new T.Mesh(new T.BoxGeometry(1.6, 0.5, 26), mat('#b23a28')); strip.position.set(0, 9.7, 4); mine.add(strip);
      for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const w = new T.Mesh(new T.BoxGeometry(0.4, 0.9, 1.5), glow('#ffd890')); w.position.set(s * 8.2, 5.6, -8 + i * 2.7); mine.add(w); }
      for (const x of [-7.9, -3.2, 3.2, 7.9]) { const e = new T.Mesh(new T.CylinderGeometry(1.7, 2.1, 5, 10), mat('#3a3a3e', { metalness: 0.5 })); e.rotation.x = Math.PI / 2; e.position.set(x, 0, 25); const f = puff('#6ac8ff', 9); f.position.set(x, 0, 28.5); flames.push(f); mine.add(e, f); } }
    const foe = new T.Group();
    { const dark = mat('#5b3a3a'), red = mat('#a8352a'), gun = mat('#2c2628', { metalness: 0.4 });
      foe.add(ext([[0, 30], [7, 14], [9, -12], [5, -24], [-5, -24], [-9, -12], [-7, 14]], 6, dark, 2.5));
      for (const s of [-1, 1]) { foe.add(ext([[s * 7, -14], [s * 26, -8], [s * 30, 10], [s * 23, 34], [s * 21, 10], [s * 16, 2], [s * 7, 6]].map(p => p), 3, red, 1.2)); const b = new T.Mesh(new T.CylinderGeometry(1, 1.3, 18, 8), gun); b.rotation.x = Math.PI / 2; b.position.set(s * 23, -2.5, -22); const e = new T.Mesh(new T.CylinderGeometry(2.4, 3, 7, 8), gun); e.rotation.x = Math.PI / 2; e.position.set(s * 5, 0, 26); const f = puff('#ff7a3a', 13); f.position.set(s * 5, 0, 31); foe.add(b, e, f); }
      const eye = new T.Mesh(new T.BoxGeometry(6, 1.2, 2), glow('#ffb040')); eye.position.set(0, 4.4, -17); foe.add(eye); foe.scale.setScalar(1.5); }
    scene.add(mine, foe);
    let rocks = null, rockKey = '';
    function setRocks(list) {
      const key = list.map(r => r.p).join(); if (key === rockKey) return; rockKey = key; if (rocks) scene.remove(rocks); rocks = new T.Group(); scene.add(rocks);
      list.forEach((r, i) => { const d = gen(900 + i), g = new T.IcosahedronGeometry(1, 2), p = g.attributes.position, at = {}, v = new T.Vector3(); for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k); const q = v.toArray().map(x => x.toFixed(3)).join(); at[q] = at[q] || 0.78 + d() * 0.26; v.multiplyScalar(at[q]); p.setXYZ(k, v.x, v.y, v.z); } g.computeVertexNormals(); const m = new T.Mesh(g, mat(['#7a6f64', '#8a7a68', '#66625f'][i % 3])); m.position.copy(V(r.p)); m.scale.set(r.r, r.r * (0.7 + d() * 0.3), r.r); m.rotation.set(d() * 3, d() * 3, d() * 3); rocks.add(m); });
    }
    const torps = []; const live = []; let seenFx = -1, shake = 0, red = 0;
    const beamMesh = (a, b, color, w, secs) => { const d = b.clone().sub(a), m = new T.Mesh(new T.CylinderGeometry(w, w, 1, 6), new T.MeshBasicMaterial({ color, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })); m.scale.y = d.length(); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); scene.add(m); live.push({ m, t: 0, secs, f: (o, k) => { o.material.opacity = 1 - k; } }); };
    const blast = (p, size, secs, c) => { for (const [col, s] of [[c, size], ['#ffffff', size * 0.45]]) { const m = puff(col, 1); m.position.copy(p); scene.add(m); live.push({ m, t: 0, secs, f: (o, k) => { o.scale.setScalar(s * (0.25 + k)); o.material.opacity = 1 - k; } }); } };
    const muzzle = (o, x, y, z) => new T.Vector3(x, y, z).applyQuaternion(o.quaternion).add(o.position);
    function play(e) {
      if (e.kind === 'beam') { const x = { fore: 0, port: -11, stbd: 11 }[e.bank]; for (const y of [-7, -9]) beamMesh(muzzle(mine, x, y, e.bank === 'fore' ? -18 : 0), foe.position.clone().add(new T.Vector3(0, y + 8, 0)), e.match ? '#7affb0' : '#ffb060', 1.1, 0.5); if (e.hit) blast(foe.position, e.match ? 90 : 45, 0.6, e.match ? '#a8ffcf' : '#6a90ff'); }
      if (e.kind === 'volley') { const off = e.miss ? new T.Vector3(90, 60, 0) : new T.Vector3(); for (const s of [-1, 1]) beamMesh(muzzle(foe, s * 23, -2, -30), mine.position.clone().add(off).add(new T.Vector3(s * 6, -3, 0)), '#ff4a30', 1.3, 0.55); if (e.soak) blast(mine.position, 130, 0.5, '#6ab8ff'); }
      if (e.kind === 'hit') { shake = Math.min(1, 0.25 + e.through * 0.25); red = e.through > 0.05 ? 1 : 0.3; }
      if (e.kind === 'bump') { shake = 0.8; red = 0.6; }
      if (e.kind === 'blast') blast(V(e.p), 160, 0.9, '#ffb050');
      if (e.kind === 'boom') for (let i = 0; i < 6; i++) blast(V(e.p).add(new T.Vector3((i % 3 - 1) * 22, (i % 2) * 18, (i - 3) * 14)), 220 + i * 60, 1.2 + i * 0.4, i % 2 ? '#ff8a3a' : '#ffe0a0');
    }
    let A = null, B = null, tA = 0, tB = 0, before = performance.now(); const qa = new T.Quaternion(), qb = new T.Quaternion();
    const place = (o, a, b, k) => { o.position.copy(V(a.p)).lerp(V(b.p), k); o.quaternion.copy(qa.fromArray(a.q)).slerp(qb.fromArray(b.q), k); };
    const LOOK = { fore: [0, 0], port: [Math.PI / 2, 0], stbd: [-Math.PI / 2, 0], aft: [Math.PI, 0] }, up = new T.Vector3(0, 1, 0);
    return {
      /** A new state from the simulation. */
      push(s) { const now = performance.now(), snap = { t: s.t, ship: s.ship, foe: s.foe, shots: s.shots, over: s.over, cam: s.set.cam, zoom: s.set.zoom, rocks: s.rocks }; if (B && s.t < B.t) { seenFx = -1; A = null; } A = A ? B : snap; tA = tB; B = snap; tB = now; setRocks(s.rocks); for (const e of s.fx) if (e.n > seenFx) { if (seenFx >= 0 || s.t - e.t < 1) play(e); } seenFx = s.fx.length ? s.fx[s.fx.length - 1].n : Math.max(seenFx, 0); },
      /** Draw one frame. Returns where the raider is on the screen, for the marks laid over the picture. */
      draw() {
        const w = box.clientWidth, h = box.clientHeight, now = performance.now(), dt = Math.min(0.1, (now - before) / 1000); before = now; if (!B || !w || !h) return null;
        const c = gl.domElement; if (c._w !== w || c._h !== h) { c._w = w; c._h = h; gl.setSize(w, h, false); cam.aspect = w / h; }
        const k = Math.min(1, (now - tB) / Math.max(40, Math.min(200, tB - tA))); place(mine, A.ship, B.ship, k); place(foe, A.foe, B.foe, k); foe.visible = B.over !== 'won' || B.foe.hull > 0;
        while (torps.length < B.shots.length) { const p = puff('#a8e8ff', 34); scene.add(p); torps.push(p); }
        torps.forEach((p, i) => { p.visible = i < B.shots.length; if (p.visible) { const b = B.shots[i], a = A.shots.find(x => x.id === b.id) || b; p.position.copy(V(a.p)).lerp(V(b.p), k); } });
        const thrust = Math.hypot(...B.ship.v); flames.forEach(f => f.scale.setScalar(4 + thrust * 0.12));
        let fov = 62 / [1, 2, 4][B.zoom]; mine.visible = B.cam === 'out';
        if (B.cam === 'out') { cam.position.set(0, 34, 105).applyQuaternion(mine.quaternion).add(mine.position); cam.quaternion.copy(mine.quaternion); cam.rotateX(-0.16); } else {
          cam.position.set(0, 4, 0).applyQuaternion(mine.quaternion).add(mine.position);
          if (B.cam === 'target') { cam.up.copy(up).applyQuaternion(mine.quaternion); cam.lookAt(foe.position); fov = Math.max(3, Math.min(62, 2 * Math.atan(75 / cam.position.distanceTo(foe.position)) * 57.3 * [1.6, 1, 0.6][B.zoom])); } else { cam.quaternion.copy(mine.quaternion); cam.rotateY(LOOK[B.cam][0]); }
        }
        if (shake > 0) { shake = Math.max(0, shake - dt * 1.6); const a = shake * shake * 0.03; cam.rotateX(Math.sin(now * 0.07) * a); cam.rotateY(Math.sin(now * 0.053) * a); }
        red = Math.max(0, red - dt * 1.4); cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); sky.position.copy(cam.position);
        for (let i = live.length - 1; i >= 0; i--) { const e = live[i]; e.t += dt; if (e.t >= e.secs) { scene.remove(e.m); if (e.m.geometry && !e.m.isSprite) e.m.geometry.dispose(); e.m.material.dispose(); live.splice(i, 1); } else e.f(e.m, e.t / e.secs); }
        gl.render(scene, cam);
        const v = foe.position.clone().applyMatrix4(cam.matrixWorldInverse), behind = v.z > 0, r = 58 / Math.max(1, -v.z) / Math.tan(fov * Math.PI / 360) * h / 2; const s = foe.position.clone().project(cam);
        return { x: (behind ? -s.x : s.x), y: (behind ? -s.y : s.y), behind, r, red, seen: foe.visible };
      },
      scene, camera: cam, renderer: gl,
    };
  };
})();
