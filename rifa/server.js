// Simple raffle server without external deps
// - Serves static files from ./public
// - Mock SMS auth via /api/signup-sms and /api/verify-sms
// - Purchase endpoint allocates unique numbers 00000..99999
// - Realtime via Server-Sent Events at /events

const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

const TOTAL_NUMBERS = 100000; // 00000..99999
const PRICE = 0.30; // R$ 0,30

// Ensure data dir exists
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

function loadStore() {
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const data = JSON.parse(raw);
    data.allocatedSet = new Set(data.allocated);
    return data;
  } catch (e) {
    return { users: {}, sessions: {}, pending: {}, allocated: [], purchases: [], allocatedSet: new Set() };
  }
}

function saveStore(store) {
  const out = { ...store, allocatedSet: undefined };
  fs.writeFileSync(STORE_PATH, JSON.stringify(out, null, 2));
}

let store = loadStore();

// SSE clients
const clients = new Set();
function broadcast(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of clients) {
    try { res.write(payload); } catch (_) {}
  }
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', d => chunks.push(d));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      try {
        if (!raw) return resolve({});
        const ct = req.headers['content-type'] || '';
        if (ct.includes('application/json')) return resolve(JSON.parse(raw));
        if (ct.includes('application/x-www-form-urlencoded')) {
          const params = new URLSearchParams(raw);
          const obj = {};
          for (const [k, v] of params.entries()) obj[k] = v;
          return resolve(obj);
        }
        resolve({ raw });
      } catch (e) { reject(e); }
    });
  });
}

function sendJSON(res, code, obj, headers={}) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(body), ...headers });
  res.end(body);
}

function sendText(res, code, text, headers={}) {
  const body = text;
  res.writeHead(code, { 'content-type': 'text/plain; charset=utf-8', 'content-length': Buffer.byteLength(body), ...headers });
  res.end(body);
}

function readCookie(req, name) {
  const c = req.headers['cookie'];
  if (!c) return null;
  const m = c.split(';').map(s => s.trim()).find(p => p.startsWith(name + '='));
  return m ? decodeURIComponent(m.split('=')[1]) : null;
}

function getSession(req) {
  const sid = readCookie(req, 'sid');
  if (!sid) return null;
  const sess = store.sessions[sid];
  if (!sess) return null;
  const user = store.users[sess.userId];
  if (!user) return null;
  return { sid, user };
}

function ensureUserByPhone(phone) {
  let existing = Object.values(store.users).find(u => u.phone === phone);
  if (existing) return existing;
  const userId = crypto.randomUUID();
  const user = { id: userId, phone, name: `Usuário ${phone}` };
  store.users[userId] = user;
  return user;
}

function formatNumber(n) {
  return n.toString().padStart(5, '0');
}

function allocateRandom(quantity) {
  const remaining = TOTAL_NUMBERS - store.allocated.length;
  if (quantity > remaining) throw new Error('Quantidade indisponível');
  const chosen = new Set();
  while (chosen.size < quantity) {
    const n = Math.floor(Math.random() * TOTAL_NUMBERS);
    if (!store.allocatedSet.has(n) && !chosen.has(n)) chosen.add(n);
  }
  const arr = Array.from(chosen);
  for (const n of arr) { store.allocated.push(n); store.allocatedSet.add(n); }
  return arr;
}

function handleEvents(req, res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
  });
  res.write(`event: hello\ndata: {"ok":true}\n\n`);
  clients.add(res);
  req.on('close', () => { clients.delete(res); });
  // Send initial stats
  res.write(`event: stats\ndata: ${JSON.stringify({ total: TOTAL_NUMBERS, sold: store.allocated.length, price: PRICE })}\n\n`);
}

function serveStatic(req, res, pathname) {
  let filePath = path.join(PUBLIC_DIR, pathname);
  if (filePath.endsWith(path.sep)) filePath = path.join(filePath, 'index.html');
  if (!filePath.startsWith(PUBLIC_DIR)) return sendText(res, 403, 'Forbidden');
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      // Fallback to index.html for SPA-ish routing
      const fallback = path.join(PUBLIC_DIR, 'index.html');
      return fs.readFile(fallback, (e2, buf) => {
        if (e2) return sendText(res, 404, 'Not found');
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end(buf);
      });
    }
    const ext = path.extname(filePath).toLowerCase();
    const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
    const ct = types[ext] || 'application/octet-stream';
    fs.readFile(filePath, (e, buf) => {
      if (e) return sendText(res, 500, 'Error');
      res.writeHead(200, { 'content-type': ct });
      res.end(buf);
    });
  });
}

async function router(req, res) {
  const { pathname, query } = url.parse(req.url, true);

  // SSE
  if (pathname === '/events' && req.method === 'GET') return handleEvents(req, res);

  // Public API
  if (pathname === '/api/stats' && req.method === 'GET') {
    return sendJSON(res, 200, { total: TOTAL_NUMBERS, sold: store.allocated.length, price: PRICE });
  }

  if (pathname === '/api/me' && req.method === 'GET') {
    const sess = getSession(req);
    if (!sess) return sendJSON(res, 200, { user: null });
    return sendJSON(res, 200, { user: sess.user });
  }

  if (pathname === '/api/my-purchases' && req.method === 'GET') {
    const sess = getSession(req);
    if (!sess) return sendJSON(res, 200, { purchases: [] });
    const list = store.purchases.filter(p => p.userId === sess.user.id).map(p => ({ ...p, numbers: p.numbers.map(formatNumber) }));
    return sendJSON(res, 200, { purchases: list });
  }

  if (pathname === '/api/signup-sms' && req.method === 'POST') {
    const body = await parseBody(req).catch(() => null);
    if (!body || !body.phone) return sendJSON(res, 400, { error: 'Telefone é obrigatório' });
    const phone = String(body.phone).replace(/\D/g, '');
    const code = ('' + Math.floor(100000 + Math.random() * 900000));
    store.pending[phone] = { code, ts: Date.now() };
    saveStore(store);
    // In dev we return the code for testing the flow easily
    return sendJSON(res, 200, { ok: true, devCode: code });
  }

  if (pathname === '/api/verify-sms' && req.method === 'POST') {
    const body = await parseBody(req).catch(() => null);
    if (!body || !body.phone || !body.code) return sendJSON(res, 400, { error: 'Telefone e código são obrigatórios' });
    const phone = String(body.phone).replace(/\D/g, '');
    const entry = store.pending[phone];
    if (!entry || entry.code !== String(body.code)) return sendJSON(res, 401, { error: 'Código inválido' });
    delete store.pending[phone];
    const user = ensureUserByPhone(phone);
    const sid = crypto.randomBytes(18).toString('base64url');
    store.sessions[sid] = { userId: user.id, ts: Date.now() };
    saveStore(store);
    const cookie = `sid=${encodeURIComponent(sid)}; Path=/; HttpOnly; Max-Age=${60*60*24*7}`;
    return sendJSON(res, 200, { ok: true, user }, { 'Set-Cookie': cookie });
  }

  if (pathname === '/api/logout' && req.method === 'POST') {
    const sid = readCookie(req, 'sid');
    if (sid) delete store.sessions[sid];
    return sendJSON(res, 200, { ok: true }, { 'Set-Cookie': 'sid=; Path=/; HttpOnly; Max-Age=0' });
  }

  if (pathname === '/api/purchase' && req.method === 'POST') {
    const sess = getSession(req);
    if (!sess) return sendJSON(res, 401, { error: 'Faça login para comprar' });
    const body = await parseBody(req).catch(() => null);
    const qty = Math.max(1, Math.min(1000, Number(body && body.quantity || 0)));
    if (!Number.isFinite(qty) || qty < 1) return sendJSON(res, 400, { error: 'Quantidade inválida' });
    try {
      const numbers = allocateRandom(qty);
      const purchase = { id: crypto.randomUUID(), userId: sess.user.id, ts: Date.now(), numbers };
      store.purchases.push(purchase);
      saveStore(store);
      const formatted = numbers.map(formatNumber);
      broadcast('purchase', { sold: store.allocated.length, purchase: { ...purchase, numbers: formatted, user: { id: sess.user.id, phone: sess.user.phone } } });
      return sendJSON(res, 200, { ok: true, numbers: formatted, price: PRICE, totalPaid: +(PRICE * qty).toFixed(2) });
    } catch (e) {
      return sendJSON(res, 409, { error: e.message || 'Indisponível' });
    }
  }

  // Static files
  if (req.method === 'GET') {
    const p = pathname === '/' ? '/index.html' : pathname;
    return serveStatic(req, res, p);
  }

  return sendText(res, 404, 'Not found');
}

const server = http.createServer((req, res) => {
  // Basic CORS for ease of local testing (same-origin by default)
  res.setHeader('X-Powered-By', 'rifa-prototipo');
  router(req, res);
});

server.listen(PORT, () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
});

