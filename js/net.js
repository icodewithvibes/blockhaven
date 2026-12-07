// Online play over WebRTC (PeerJS). One player hosts; friends join with a 5-letter code.
// The host owns the world: it sends the seed + all block edits and relays everything.
const PREFIX = 'blockhaven-v1-';
// Out-of-date players get told so (a stale tab breaks things quietly). NET_VERSION: bump when the network messages
// change. BUILD: when the newest game file was published (set by the loader in index.html), so any update is noticed.
export const NET_VERSION = 3;
const BUILD = () => +window.BH_BUILD || 0;
const OLD_MSG = n => `${n} is on an older copy of the game. ${n === 'Your game' ? 'Reload the page' : 'They should reload the page'} (Ctrl+Shift+R), then join again.`;
const HOST_OLD = 'The game was updated after the host started this room. It still works, but for the newest version the host should reload and share the new room code.';
// Compare my copy with theirs: 'old' (theirs is older), 'new' (theirs is newer) or null (same, or can't tell).
// (A copy from before version stamps sends no b at all: that one is older.)
function age(v, b) { if (v !== NET_VERSION) return v == null || v < NET_VERSION ? 'old' : 'new'; const me = BUILD(); if (b === undefined && me) return 'old'; if (!b || !me || Math.abs(b - me) < 1000) return null; return b < me ? 'old' : 'new'; }
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function loadLib() {
  if (window.peerjs || window.Peer) return Promise.resolve();
  return new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = 'vendor/peerjs.min.js';
    s.onload = res; s.onerror = () => rej(new Error('Could not load networking library'));
    document.head.appendChild(s);
  });
}
const PeerCls = () => (window.peerjs && window.peerjs.Peer) || window.Peer;
// STUN servers let players find each other and link up directly (free, no data through anyone).
// The Metered relay ('blockhaven' credential, kept separate from other apps) is only a last resort: WebRTC always
// prefers a direct link and only routes through the relay when the two networks refuse to connect. When a link does
// go through the relay, the game sends position updates at a third of the rate (see RELAY_EVERY) to save quota.
const RELAY = { username: '1d63d7916dad4dfaf39e9ee3', credential: 'xKA7LkkpxkLABfdK' };
const PEER_OPTS = { debug: 1, config: { iceServers: [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: ['turn:global.relay.metered.ca:80', 'turn:global.relay.metered.ca:443', 'turn:global.relay.metered.ca:80?transport=tcp', 'turn:global.relay.metered.ca:443?transport=tcp'], ...RELAY },
] } };
const peerOpts = () => Promise.resolve(PEER_OPTS);
const RELAY_EVERY = 3;
// Is this connection going through the relay? (checked from the live connection stats)
async function isRelayed(conn) {
  const pc = conn && conn.peerConnection; if (!pc) return false;
  try {
    const st = await pc.getStats(); let pair = null;
    st.forEach(r => { if (r.type === 'transport' && r.selectedCandidatePairId) pair = st.get(r.selectedCandidatePairId); });
    if (!pair) st.forEach(r => { if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') pair = r; });
    if (!pair) return false;
    const l = st.get(pair.localCandidateId), rm = st.get(pair.remoteCandidateId);
    return (l && l.candidateType === 'relay') || (rm && rm.candidateType === 'relay');
  } catch { return false; }
}
function watchRelay(conn) {
  const chk = () => isRelayed(conn).then(v => { conn.relayed = v; });
  setTimeout(chk, 1500);
  const iv = setInterval(() => { if (!conn.open) clearInterval(iv); else chk(); }, 10000);
}
const NAT_MSG = "Couldn't link up with the host: one of your networks blocks direct game connections (common on school Wi-Fi). Try both on the same Wi-Fi, or a phone hotspot.";

export class Net {
  constructor(hooks) {
    this.h = hooks; this.peer = null; this.role = 'off';
    this.clients = new Map(); // host side: id -> { conn, name, skin, slim, st }
    this.hostConn = null; this.code = null; this.sendT = 0; this.timeT = 0; this.myId = 'host'; this.tick = 0;
  }
  get online() { return this.role !== 'off'; }

  async host() {
    await loadLib();
    const Peer = PeerCls();
    const opts = await peerOpts();
    for (let tries = 0; tries < 4; tries++) {
      const code = Array.from({ length: 5 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join('');
      try {
        await new Promise((res, rej) => {
          const p = new Peer(PREFIX + code, opts);
          const to = setTimeout(() => { p.destroy(); rej(new Error('Timed out reaching the matchmaking server')); }, 15000);
          p.on('open', () => { clearTimeout(to); this.peer = p; res(); });
          p.on('error', e => { clearTimeout(to); p.destroy(); rej(e); });
        });
        this.code = code; this.role = 'host'; this.myId = 'host';
        this.peer.on('connection', c => this.acceptClient(c));
        this.peer.on('error', e => console.warn('peer error', e));
        this.peer.on('disconnected', () => { try { this.peer.reconnect(); } catch { } });
        return code;
      } catch (e) {
        if (e && e.type === 'unavailable-id') continue;
        throw e;
      }
    }
    throw new Error('Could not get a room code');
  }

  acceptClient(conn) {
    conn.on('open', () => watchRelay(conn));
    conn.on('data', m => this.onHostData(conn, m));
    conn.on('close', () => this.dropClient(conn.peer));
    conn.on('error', () => this.dropClient(conn.peer));
  }
  dropClient(id) {
    const c = this.clients.get(id); if (!c) return;
    this.clients.delete(id);
    this.h.removeRemote(id);
    this.h.chat(null, `${c.name} left the game`);
    this.broadcast({ t: 'leave', id });
  }
  broadcast(m, except) { for (const [id, c] of this.clients) if (id !== except && c.conn.open) c.conn.send(m); }
  // Position updates: everyone at full rate, except players linked through the relay, who get every RELAY_EVERY-th one.
  broadcastState(m, except) { const full = (this.tick % RELAY_EVERY) === 0; for (const [id, c] of this.clients) if (id !== except && c.conn.open && (full || !c.conn.relayed)) c.conn.send(m); }

  onHostData(conn, m) {
    const id = conn.peer;
    switch (m.t) {
      case 'hello': {
        const name = String(m.name || 'Player').slice(0, 16);
        const info = { conn, name, skin: m.skin, slim: !!m.slim, st: null };
        const w = this.h.getWorldInfo();
        const players = [{ id: 'host', ...this.h.getProfile(), st: this.h.getState() }];
        for (const [cid, c] of this.clients) players.push({ id: cid, name: c.name, skin: c.skin, slim: c.slim, st: c.st });
        const a = age(m.v, m.b);
        if (a === 'old') { this.h.chat(null, OLD_MSG(name)); if (m.v == null) conn.send({ t: 'chat', name: null, text: OLD_MSG('Your game') }); } // an old copy can't check for itself
        else if (a === 'new') this.h.chat(null, HOST_OLD);
        conn.send({ t: 'welcome', id, seed: w.seed, mode: w.mode, time: w.time, players, v: NET_VERSION, b: BUILD() });
        // Block edits for every world (Earth and each planet), so whoever flies anywhere already has them.
        for (const [d, edits] of Object.entries(w.dims || { earth: w.edits })) for (let i = 0; i < edits.length; i += 4000) conn.send({ t: 'edits', d, e: edits.slice(i, i + 4000) });
        conn.send({ t: 'ready' });
        this.clients.set(id, info);
        this.h.addRemote(id, name, info.skin, info.slim);
        this.broadcast({ t: 'join', id, name, skin: info.skin, slim: info.slim }, id);
        this.h.chat(null, `${name} joined the game`); // others show it from the 'join' message
        break;
      }
      case 'state': {
        const c = this.clients.get(id); if (!c) return;
        c.st = m.s; this.h.remoteState(id, m.s);
        this.broadcastState({ t: 'state', id, s: m.s }, id);
        break;
      }
      case 'block': // m.d: which world it happened in (the host stores edits for worlds it isn't in)
        if (this.h.applyBlock(m.x, m.y, m.z, m.b, m.d)) this.broadcast({ t: 'block', x: m.x, y: m.y, z: m.z, b: m.b, d: m.d }, id);
        break;
      case 'blocks':
        if (this.applyBlocks(m)) this.broadcast({ t: 'blocks', l: m.l, d: m.d }, id);
        break;
      case 'chat': {
        const c = this.clients.get(id); if (!c) return;
        const text = String(m.text).slice(0, 200);
        this.h.chat(c.name, text);
        this.broadcast({ t: 'chat', name: c.name, text }, id);
        break;
      }
      case 'skin': {
        const c = this.clients.get(id); if (!c) return;
        c.skin = m.skin; c.slim = !!m.slim;
        this.h.remoteSkin(id, m.skin, c.slim);
        this.broadcast({ t: 'skin', id, skin: m.skin, slim: c.slim }, id);
        break;
      }
      default:
        if (this.clients.has(id) && this.h.custom(m, id)) this.broadcast({ ...m, from: id }, id);
    }
  }

  async join(code) {
    await loadLib();
    const Peer = PeerCls();
    code = code.trim().toUpperCase();
    this.peer = new Peer(await peerOpts());
    await new Promise((res, rej) => {
      let linking = false;
      const to = setTimeout(() => rej(new Error(linking ? NAT_MSG : 'Timed out reaching the matchmaking server. Check your internet and try again.')), 25000);
      this.peer.on('error', e => { clearTimeout(to); rej(new Error(e.type === 'peer-unavailable' ? 'No game found with that code.' : (e.message || 'Connection error'))); });
      this.peer.on('open', () => {
        // 'binary' splits big messages (world edits, skins) into chunks; 'json' silently dropped anything over ~16 KB.
        linking = true;
        const conn = this.peer.connect(PREFIX + code, { reliable: true, serialization: 'binary' });
        const watchIce = () => { const pc = conn.peerConnection; if (!pc) return setTimeout(watchIce, 200);
          pc.addEventListener('iceconnectionstatechange', () => { if (pc.iceConnectionState === 'failed' && this.role !== 'client') { clearTimeout(to); rej(new Error(NAT_MSG)); } }); };
        watchIce();
        conn.on('open', () => {
          clearTimeout(to);
          this.hostConn = conn; this.role = 'client'; this.code = code; this.myId = this.peer.id; watchRelay(conn);
          conn.send({ t: 'hello', ...this.h.getProfile(), v: NET_VERSION, b: BUILD() });
          res();
        });
        conn.on('data', m => this.onClientData(m));
        conn.on('close', () => { if (this.role === 'client') { this.role = 'off'; this.h.onDisconnect('The host closed the game.'); } });
        conn.on('error', () => { });
      });
    });
  }

  onClientData(m) {
    switch (m.t) {
      case 'welcome': { this.h.onWelcome(m); const a = age(m.v, m.b); if (a) setTimeout(() => { this.h.chat(null, a === 'new' ? OLD_MSG('Your game') : HOST_OLD); if (a === 'new' && this.h.outdated) this.h.outdated(); }, 4000); break; }
      case 'edits': this.h.onEdits(m.e, m.d || 'earth'); break;
      case 'ready': this.h.onReady(); break;
      case 'join': this.h.addRemote(m.id, m.name, m.skin, m.slim); this.h.chat(null, `${m.name} joined the game`); break;
      case 'leave': this.h.removeRemote(m.id); break;
      case 'state': this.h.remoteState(m.id, m.s); break;
      case 'block': this.h.applyBlock(m.x, m.y, m.z, m.b, m.d); break;
      case 'blocks': this.applyBlocks(m); break;
      case 'chat': this.h.chat(m.name, m.text); break;
      case 'skin': this.h.remoteSkin(m.id, m.skin, m.slim); break;
      case 'time': this.h.setTime(m.v); break;
      default: this.h.custom(m, m.from || 'host');
    }
  }

  // Block edits are queued and sent once a frame: one or two go as single 'block' messages, a blast's
  // hundreds go as one compact 'blocks' message [x, y, z, b, ...] instead of a message per block.
  sendBlock(x, y, z, b) {
    if (!this.online) return;
    const d = this.h.dim();
    if (this.blockQ && this.blockQ.d !== d) this.flushBlocks();
    if (!this.blockQ) this.blockQ = { d, l: [] };
    this.blockQ.l.push(x, y, z, b);
    if (this.blockQ.l.length >= 1600) this.flushBlocks();
  }
  flushBlocks() {
    const q = this.blockQ; this.blockQ = null;
    if (!q || !q.l.length) return;
    const send = m => { if (this.role === 'host') this.broadcast(m); else if (this.role === 'client' && this.hostConn.open) this.hostConn.send(m); };
    if (q.l.length <= 8) { for (let i = 0; i < q.l.length; i += 4) send({ t: 'block', x: q.l[i], y: q.l[i + 1], z: q.l[i + 2], b: q.l[i + 3], d: q.d }); }
    else send({ t: 'blocks', l: q.l, d: q.d });
  }
  // Apply a 'blocks' batch; returns true if any of it was valid (so the host passes it on).
  applyBlocks(m) {
    const l = Array.isArray(m.l) ? m.l : null; if (!l || l.length > 1600 * 4) return false;
    let ok = false;
    for (let i = 0; i + 3 < l.length; i += 4) if (this.h.applyBlock(l[i], l[i + 1], l[i + 2], l[i + 3], m.d, i >= 48)) ok = true; // break puffs for the first dozen only
    return ok;
  }
  sendChat(text) {
    if (this.role === 'host') this.broadcast({ t: 'chat', name: this.h.getProfile().name, text });
    else if (this.role === 'client') this.hostConn.send({ t: 'chat', text });
  }
  sendSkin() {
    const p = this.h.getProfile();
    if (this.role === 'host') this.broadcast({ t: 'skin', id: 'host', skin: p.skin, slim: p.slim });
    else if (this.role === 'client') this.hostConn.send({ t: 'skin', skin: p.skin, slim: p.slim });
  }

  update(dt) {
    if (!this.online) return;
    this.flushBlocks();
    this.sendT += dt; this.timeT += dt;
    if (this.sendT >= 1 / 20) {
      this.sendT = 0; this.tick = (this.tick || 0) + 1;
      const s = this.h.getState();
      if (this.role === 'host') this.broadcastState({ t: 'state', id: 'host', s });
      else if (this.hostConn && this.hostConn.open && (!this.hostConn.relayed || this.tick % RELAY_EVERY === 0)) this.hostConn.send({ t: 'state', s });
    }
    if (this.role === 'host' && this.timeT > 3) { this.timeT = 0; this.broadcast({ t: 'time', v: this.h.getWorldTime() }); }
  }

  // Every message says which world (wd) its sender is in; receivers ignore world-local ones from other worlds.
  sendCustom(m) {
    if (!m.wd) m = { ...m, wd: this.h.dim() };
    if (this.role === 'host') this.broadcast({ ...m, from: 'host' });
    else if (this.role === 'client' && this.hostConn && this.hostConn.open) this.hostConn.send(m);
  }
  sendTo(id, m) { const c = this.clients.get(id); if (c && c.conn.open) c.conn.send(m); }

  playerCount() { return this.role === 'host' ? this.clients.size + 1 : 0; }

  close() {
    this.role = 'off';
    try { if (this.hostConn) this.hostConn.close(); } catch { }
    for (const c of this.clients.values()) try { c.conn.close(); } catch { }
    this.clients.clear(); this.hostConn = null;
    if (this.peer) { try { this.peer.destroy(); } catch { } this.peer = null; }
    this.code = null;
  }
}
