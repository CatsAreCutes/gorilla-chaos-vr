/* Gorilla Chaos multiplayer client. Uses the same-origin Render WebSocket service. */
export class Multiplayer {
  constructor() {
    this.socket = null;
    this.self = null;
    this.room = null;
    this.hostId = null;
    this.players = new Map();
    this.listeners = new Map();
    this.connected = false;
    this.lastStateAt = 0;
    this.queue = [];
    this.desiredRoom = null;
    this.desiredName = 'Player';
    this.reconnectTimer = null;
  }
  on(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
    return () => this.listeners.get(type)?.delete(fn);
  }
  emit(type, data) {
    for (const fn of this.listeners.get(type) || []) {
      try { fn(data); } catch (e) { console.error('[Multiplayer]', e); }
    }
  }
  connect() {
    if (this.socket && (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)) return;
    const scheme = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(scheme + '//' + location.host);
    this.socket = ws;
    ws.addEventListener('open', () => {
      this.connected = true;
      if (this.desiredRoom) ws.send(JSON.stringify({ type:'join', code:this.desiredRoom, name:this.desiredName }));
      for (const msg of this.queue.splice(0)) ws.send(JSON.stringify(msg));
      this.emit('connected');
    });
    ws.addEventListener('message', e => {
      let msg; try { msg = JSON.parse(e.data); } catch { return; }
      if (msg.type === 'joined') {
        this.self = msg.self; this.room = msg.room; this.hostId = msg.hostId;
        this.desiredRoom = msg.self?.room || null;
        this.players.clear();
        for (const p of msg.players || []) if (p.id !== this.self.id) this.players.set(p.id, p);
      } else if (msg.type === 'player-joined') {
        if (msg.player && msg.player.id !== this.self?.id) this.players.set(msg.player.id, msg.player);
      } else if (msg.type === 'player-left') {
        this.players.delete(msg.playerId);
      } else if (msg.type === 'player-state') {
        const old = this.players.get(msg.playerId) || { id:msg.playerId, name:msg.name };
        old.name = msg.name || old.name; old.state = msg.state; this.players.set(msg.playerId, old);
      } else if (msg.type === 'host-changed') this.hostId = msg.hostId;
      else if (msg.type === 'room-updated') this.room = msg.room;
      else if (msg.type === 'left') { this.self = null; this.room = null; this.hostId = null; this.players.clear(); }
      this.emit(msg.type, msg);
    });
    ws.addEventListener('close', () => {
      this.connected = false; this.emit('disconnected');
      if (this.socket === ws) this.socket = null;
      if (!this.reconnectTimer) this.reconnectTimer = setTimeout(() => { this.reconnectTimer = null; this.connect(); }, 2500);
    });
    ws.addEventListener('error', () => this.emit('connection-error'));
  }
  send(type, data = {}) {
    const msg = { type, ...data };
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(msg));
    else if (!this.socket || this.socket.readyState === WebSocket.CONNECTING) this.queue.push(msg);
  }
  list() { this.send('list'); }
  create(visibility = 'public', name = 'Player', capacity = 8) { this.desiredRoom = null; this.desiredName = name; this.send('create', { visibility, name, capacity }); }
  join(code, name = 'Player') { this.desiredRoom = String(code || '').trim().toUpperCase(); this.desiredName = name; this.send('join', { code:this.desiredRoom, name }); }
  leave() { this.desiredRoom = null; this.send('leave'); }
  setMode(mode) { if (this.self?.id === this.hostId) this.send('mode', { mode }); }
  event(event, data) { this.send('event', { event, data }); }
  state(state, force = false) {
    const now = performance.now();
    if (!force && now - this.lastStateAt < 50) return;
    this.lastStateAt = now; this.send('state', { state });
  }
}
