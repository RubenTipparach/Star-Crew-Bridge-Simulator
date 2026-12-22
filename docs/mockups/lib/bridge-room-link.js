/* Star Crew bridge room: how the screens of one bridge talk to each other.
 *
 * Owns who hosts and what is sent, and no rule and no picture. One screen is the host: it alone runs the simulation. The
 * others send it commands and draw the state it sends, ten times a second. The carrier underneath only passes messages to
 * every other screen: a BroadcastChannel between windows of one browser, or tools/bridge-room/lan.mjs across devices on
 * one network. A WebRTC carrier takes the same two calls (openspec/changes/bridge-room-network).
 */
(function () {
  'use strict';
  const id = Math.random().toString(36).slice(2, 10); // names this window only; nothing in the simulation reads it
  function carrier(got) {
    if (window.BRIDGE_LAN) {
      const es = new EventSource('/events?id=' + id); es.onmessage = e => got(JSON.parse(e.data));
      let line = Promise.resolve(); // one request at a time, so messages keep their order
      return m => { const b = JSON.stringify(m); line = line.then(() => fetch('/send?id=' + id, { method: 'POST', body: b, keepalive: b.length < 6e4 })).catch(() => {}); };
    }
    try { const c = new BroadcastChannel('star-crew-bridge-room'); c.onmessage = e => got(e.data); return m => c.postMessage(m); } catch (e) { return () => {}; }
  }
  /** on: { state(s), command(from, cmd) -> refusal text, refused(why), get() -> state, screen() -> this screen's name, change() } */
  window.BridgeLink = function (on) {
    let host = false, heard = 0, hostId = '', lastSent = 0, lastHere = 0; const seen = {}, born = performance.now();
    const send = carrier(m => {
      if (!m || m.id === id) return; const now = performance.now();
      if (m.t === 'bye') { delete seen[m.id]; if (m.id === hostId) heard = -1e9; return on.change(); }
      const fresh = !seen[m.id] || seen[m.id].screen !== m.screen; seen[m.id] = { at: now, screen: m.screen };
      if (m.t === 'state') {
        if (host && id < m.id) return; // two hosts met: the lower name keeps the bridge
        host = false; heard = now; hostId = m.id; on.state(m.s);
      } else if (m.t === 'cmd' && host) { const why = on.command(m.from, m.cmd); if (why) post({ t: 'no', to: m.id, why }); } else if (m.t === 'no' && m.to === id) on.refused(m.why); else if (m.t === 'hello' && host) post({ t: 'state', s: on.get() });
      if (fresh) on.change();
    });
    const post = o => send(Object.assign({ id, screen: on.screen() }, o));
    post({ t: 'hello' }); addEventListener('pagehide', () => post({ t: 'bye' }));
    return {
      get host() { return host; },
      /** What the other screens are showing. */
      screens: () => Object.values(seen).map(x => x.screen),
      /** Called about twenty times a second: keeps the roles right and the state flowing. */
      tick() {
        const now = performance.now();
        for (const k in seen) if (now - seen[k].at > 6000) { delete seen[k]; on.change(); }
        // nobody is hosting: take over with the last state seen. The wait differs by window so one goes first
        if (!host && now - Math.max(heard, born) > (heard ? 2500 : 500) + parseInt(id.slice(0, 2), 36) % 600) { host = true; on.change(); }
        if (host && Object.keys(seen).length && now - lastSent >= 95) { lastSent = now; post({ t: 'state', s: on.get() }); }
        if (now - lastHere > 1500) { lastHere = now; post({ t: 'here' }); }
      },
      command(from, cmd) { post({ t: 'cmd', from, cmd }); },
    };
  };
})();
