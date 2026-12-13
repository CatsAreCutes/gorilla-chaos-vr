import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const MAX_ROOMS = 200;
const MAX_PLAYERS = 12;
const MAX_MESSAGE = 16_384;
const rooms = new Map();
const sockets = new Map();
const MODES = new Set(['lobby', 'chaos', 'snow', 'sled', 'chance']);
const MIME = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.json':'application/json; charset=utf-8',
  '.png':'image/png', '.jpg':'image/jpeg', '.svg':'image/svg+xml',
  '.webp':'image/webp', '.mp3':'audio/mpeg', '.wav':'audio/wav',
  '.txt':'text/plain; charset=utf-8'
};

function send(ws, type, data = {}) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type, ...data }));
}
function code() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[randomBytes(1)[0] % chars.length];
  return out;
}
function roomSummary(r) {
  return { code:r.code, visibility:r.visibility, mode:r.mode, players:r.players.size,
    capacity:r.capacity, inProgress:r.inProgress, openSeats:Math.max(0,r.capacity-r.players.size) };
}
function broadcast(r, type, data = {}) {
  for (const id of r.players.keys()) {
    const ws = sockets.get(id);
    if (ws) send(ws, type, data);
  }
}
function leave(ws) {
  const p = ws.player;
  if (!p) return;
  const r = rooms.get(p.room);
  sockets.delete(p.id);
  if (r) {
    r.players.delete(p.id);
    broadcast(r, 'player-left', { playerId:p.id });
    if (r.players.size === 0) rooms.delete(r.code);
    else if (r.hostId === p.id) {
      r.hostId = r.players.keys().next().value;
      broadcast(r, 'host-changed', { hostId:r.hostId });
    }
  }
  ws.player = null;
}
function join(ws, r, name) {
  if (r.players.size >= r.capacity) return send(ws, 'error', { message:'This room is full.' });
  const id = randomBytes(12).toString('hex');
  const player = { id, name:String(name || 'Player').slice(0,20), room:r.code, joinedAt:Date.now() };
  r.players.set(id, { ...player, state:null });
  if (!r.hostId) r.hostId = id;
  ws.player = player;
  sockets.set(id, ws);
  send(ws, 'joined', { self:player, room:roomSummary(r), hostId:r.hostId,
    players:[...r.players.values()].map(({id,name,state})=>({id,name,state})) });
  broadcast(r, 'player-joined', { player:{id,name:player.name,state:null} });
}
function handle(ws, msg) {
  if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;
  const p = ws.player;
  if (msg.type === 'list') {
    send(ws, 'rooms', { rooms:[...rooms.values()].filter(r=>r.visibility==='public' && r.players.size < r.capacity).map(roomSummary) });
    return;
  }
  if (msg.type === 'create') {
    if (p) return send(ws, 'error', { message:'Leave your current room first.' });
    if (rooms.size >= MAX_ROOMS) return send(ws, 'error', { message:'Room capacity reached. Try again later.' });
    const visibility = msg.visibility === 'private' ? 'private' : 'public';
    const capacity = Math.max(2, Math.min(MAX_PLAYERS, Number(msg.capacity) || 8));
    let roomCode;
    do { roomCode = code(); } while (rooms.has(roomCode));
    const r = { code:roomCode, visibility, capacity, mode:'lobby', inProgress:false, hostId:null, players:new Map(), createdAt:Date.now() };
    rooms.set(roomCode, r);
    join(ws, r, msg.name);
    return;
  }
  if (msg.type === 'join') {
    if (p) return send(ws, 'error', { message:'Leave your current room first.' });
    const roomCode = String(msg.code || '').trim().toUpperCase();
    const r = rooms.get(roomCode);
    if (!r)
      return send(ws, 'error', { message:'Room not found. Check the code and try again.' });
    return join(ws, r, msg.name);
  }
  if (msg.type === 'leave') { leave(ws); send(ws, 'left'); return; }
  if (!p) return send(ws, 'error', { message:'Join a room first.' });
  const r = rooms.get(p.room);
  if (!r) { leave(ws); return send(ws, 'error', { message:'That room no longer exists.' }); }
  if (msg.type === 'state') {
    const state = msg.state || {};
    const safe = {
      position: Array.isArray(state.position) ? state.position.slice(0,3).map(n=>Number(n)||0) : null,
      rotation: Number(state.rotation)||0,
      mode: MODES.has(state.mode) ? state.mode : r.mode,
      hands: Array.isArray(state.hands) ? state.hands.slice(0,2).map(v=>Array.isArray(v)?v.slice(0,3).map(n=>Number(n)||0):null) : []
    };
    const entry = r.players.get(p.id);
    if (entry) entry.state = safe;
    for (const [id] of r.players) if (id !== p.id) {
      const peer = sockets.get(id);
      if (peer) send(peer, 'player-state', { playerId:p.id, name:p.name, state:safe });
    }
    return;
  }
  if (msg.type === 'mode') {
    if (r.hostId !== p.id) return send(ws, 'error', { message:'Only the room host can change the game mode.' });
    if (!MODES.has(msg.mode)) return send(ws, 'error', { message:'Unknown game mode.' });
    r.mode = msg.mode;
    r.inProgress = msg.mode !== 'lobby';
    broadcast(r, 'room-updated', { room:roomSummary(r) });
    return;
  }
  if (msg.type === 'event') {
    const allowed = new Set(['snowball-update','snowman-update','arena-score','chance-round-update','emote']);
    if (!allowed.has(msg.event)) return;
    const data = JSON.stringify(msg.data ?? {});
    if (data.length > 5000) return send(ws, 'error', { message:'That update is too large.' });
    for (const [id] of r.players) if (id !== p.id) {
      const peer = sockets.get(id);
      if (peer) send(peer, 'game-event', { playerId:p.id, event:msg.event, data:JSON.parse(data) });
    }
  }
}

const server = http.createServer(async (req,res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/health') { res.writeHead(200, {'content-type':'application/json'}); return res.end(JSON.stringify({ok:true,rooms:rooms.size})); }
  let pathname = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
  const target = path.resolve(ROOT, '.' + pathname);
  if (!target.startsWith(ROOT + path.sep) && target !== path.join(ROOT,'index.html')) { res.writeHead(403); return res.end('Forbidden'); }
  try {
    const info = await stat(target);
    if (!info.isFile()) throw new Error('Not a file');
    const body = await readFile(target);
    res.writeHead(200, {'content-type':MIME[path.extname(target)] || 'application/octet-stream','cache-control':'no-cache'});
    res.end(body);
  } catch {
    res.writeHead(404, {'content-type':'text/plain; charset=utf-8'}); res.end('Not found');
  }
});
const wss = new WebSocketServer({ server, maxPayload:MAX_MESSAGE });
wss.on('connection', ws => {
  ws.on('message', raw => {
    try { handle(ws, JSON.parse(raw.toString())); }
    catch { send(ws, 'error', { message:'Invalid multiplayer message.' }); }
  });
  ws.on('close', () => leave(ws));
  ws.on('error', () => leave(ws));
});
server.listen(PORT, '0.0.0.0', () => console.log('Gorilla Chaos multiplayer server listening on ' + PORT));
