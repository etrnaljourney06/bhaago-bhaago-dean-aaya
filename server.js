const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');

// Security: set ADMIN_PASSWORD and SESSION_SECRET in your hosting environment!
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Dean@2026';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const MAX_MEMBERS_DEFAULT = 500;
const DEFAULT_GROUP_CODE = 'DEAN26';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json; charset=utf-8'
};

const DEFAULT_LAT = Number(process.env.CAMPUS_LAT) || 23.318385;
const DEFAULT_LNG = Number(process.env.CAMPUS_LNG) || 77.413232;

function defaultZones() {
  return [
    { id: 'main-gate', emoji: '🚧', name: 'Main Gate', nameHi: 'मेन गेट', risk: 'medium', color: '#7cc6fe', lat: 23.317522, lng: 77.412196, radius: 27 },
    { id: 'ground', emoji: '🏏', name: 'Central Ground', nameHi: 'सेंट्रल ग्राउंड', risk: 'low', color: '#7ee2a0', lat: 23.318829, lng: 77.414303, radius: 57 },
    { id: 'canteen', emoji: '☕', name: 'Chai Canteen', nameHi: 'चाय कैंटीन', risk: 'low', color: '#ffe07d', lat: 23.318344, lng: 77.413796, radius: 25 },
    { id: 'admin', emoji: '🏛️', name: 'Main Building Gate', nameHi: 'मेन बिल्डिंग गेट', risk: 'high', color: '#ff9e9e', lat: 23.318952, lng: 77.413402, radius: 37 },
    { id: 'court', emoji: '🏀', name: 'Basketball Court', nameHi: 'बास्केटबॉल कोर्ट', risk: 'low', color: '#ffadcb', lat: 23.319558, lng: 77.414002, radius: 37 },
    { id: 'hostel', emoji: '🌳', name: 'Hostel Lane', nameHi: 'हॉस्टल लेन', risk: 'low', color: '#9ae8d8', lat: 23.319559, lng: 77.415603, radius: 43 },
    { id: 'zone-vfnuj', emoji: '🛕', name: 'Temple Area', nameHi: 'मंदिर एरिया', risk: 'low', color: '#9ae8d8', lat: 23.318156, lng: 77.413208, radius: 29 },
    { id: 'zone-vrp1a', emoji: '🎭', name: 'Auditorium', nameHi: 'ऑडिटोरियम', risk: 'low', color: '#7ee2a0', lat: 23.319587, lng: 77.413112, radius: 31 }
  ];
}

function ensureMemberStats(m) {
  if (typeof m.alertsSent !== 'number') m.alertsSent = 0;
  if (typeof m.confirmsGiven !== 'number') m.confirmsGiven = 0;
  if (typeof m.clearsGiven !== 'number') m.clearsGiven = 0;
  if (typeof m.points !== 'number') m.points = m.alertsSent * 25 + m.confirmsGiven * 10 + m.clearsGiven * 10;
  return m;
}

function createInitialStore() {
  const now = Date.now();
  return {
    primaryGroupCode: DEFAULT_GROUP_CODE,
    groups: {
      [DEFAULT_GROUP_CODE]: {
        code: DEFAULT_GROUP_CODE,
        name: 'Official College Radar',
        collegeName: 'My College Campus',
        createdAt: now,
        alertTtlMinutes: 3,
        maxMembers: MAX_MEMBERS_DEFAULT,
        campusCenter: { lat: DEFAULT_LAT, lng: DEFAULT_LNG, calibrated: true },
        zones: defaultZones(DEFAULT_LAT, DEFAULT_LNG),
        announcement: null,
        feedbacks: [],
        members: [],
        alerts: [],
        messages: [
          {
            id: 'msg-welcome-1',
            type: 'system',
            senderName: 'Bhaago Bhaago Dean Aaya',
            avatar: 'dean',
            text: 'Real-time campus radar live hai! Sirf asli students yahan dikhenge — Dean dikhe toh turant PING karo! 🚨',
            timestamp: now
          }
        ]
      }
    }
  };
}

function loadStore() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && parsed.groups) {
        if (!parsed.primaryGroupCode) parsed.primaryGroupCode = Object.keys(parsed.groups)[0] || DEFAULT_GROUP_CODE;
        for (const g of Object.values(parsed.groups)) {
          if (!g.maxMembers) g.maxMembers = MAX_MEMBERS_DEFAULT;
          if (!Array.isArray(g.feedbacks)) g.feedbacks = [];
          // Auto-purge any legacy fake/bot spies so only real students remain!
          g.members = (g.members || []).filter((m) => !m.isBot && !String(m.id || '').startsWith('bot-'));
          g.members.forEach(ensureMemberStats);
        }
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Could not read store.json, starting fresh:', err.message);
  }
  const fresh = createInitialStore();
  saveStoreNow(fresh);
  return fresh;
}

let store = loadStore();
let saveTimer = null;

function saveStoreNow(data = store) {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = STORE_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data), 'utf8');
    fs.renameSync(tmp, STORE_FILE);
  } catch (err) {
    console.warn('Failed saving store.json:', err.message);
  }
}

function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    saveStoreNow();
  }, 500);
}

// ---------- Admin Auth (HMAC signed token + timingSafeEqual) ----------
function signToken(payloadObj) {
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const obj = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!obj || obj.role !== 'admin' || Date.now() > obj.exp) return null;
    return obj;
  } catch {
    return null;
  }
}

function parseCookies(req) {
  const out = {};
  const header = req.headers.cookie || '';
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  });
  return out;
}

function getAdminSession(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) {
    const s = verifyToken(auth.slice(7).trim());
    if (s) return s;
  }
  const cookies = parseCookies(req);
  return verifyToken(cookies.bbda_admin);
}

function safePasswordMatch(input) {
  const a = crypto.createHash('sha256').update(String(input || '')).digest();
  const b = crypto.createHash('sha256').update(String(ADMIN_PASSWORD)).digest();
  return crypto.timingSafeEqual(a, b);
}

// ---------- Simple Rate Limiter (protects 500-user room from spam) ----------
const rateBuckets = new Map();
function allowRate(key, limit, windowMs) {
  const now = Date.now();
  let bucket = rateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    bucket = { count: 0, resetAt: now + windowMs };
    rateBuckets.set(key, bucket);
  }
  if (bucket.count >= limit) return false;
  bucket.count += 1;
  return true;
}

setInterval(() => {
  const now = Date.now();
  for (const [k, v] of rateBuckets.entries()) {
    if (now > v.resetAt) rateBuckets.delete(k);
  }
}, 60 * 1000).unref();

// ---------- SSE Connection Pool (optimized for 500+ concurrent phones!) ----------
const sseClients = new Map();

function totalSseConnections() {
  let total = 0;
  for (const set of sseClients.values()) total += set.size;
  return total;
}

function broadcast(code, eventName, payload) {
  const clients = sseClients.get(code);
  if (!clients || clients.size === 0) return;
  const chunk = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of clients) {
    try {
      res.write(chunk);
    } catch {
      clients.delete(res);
    }
  }
}

function hashPin(pin) {
  return crypto.createHash('sha256').update(`bbda:${String(pin || '').trim()}`).digest('hex');
}

function publicMember(m) {
  if (!m) return m;
  // NEVER expose login username or pinHash to other students!
  const { pinHash, username, ...safe } = m;
  return safe;
}

function publicGroup(g) {
  if (!g) return g;
  return {
    ...g,
    members: (g.members || []).map(publicMember)
  };
}

function pruneExpiredAlerts(group) {
  const now = Date.now();
  let changed = false;
  for (const alert of group.alerts) {
    if (alert.status === 'active' && alert.expiresAt <= now) {
      alert.status = 'expired';
      alert.clearedAt = now;
      // If NOBODY else confirmed this alert before expiry -> penalty (-15 coins, can go negative!)
      if (!alert.verified && !alert.penaltyApplied && alert.reporterId) {
        alert.penaltyApplied = true;
        const rep = group.members.find((m) => m.id === alert.reporterId);
        if (rep) {
          ensureMemberStats(rep);
          rep.points -= 15;
          group.messages.push({
            id: 'msg-' + crypto.randomUUID().slice(0, 8),
            type: 'system',
            senderName: 'Bhaago Bhaago Dean Aaya',
            avatar: 'dean',
            text: `⚠️ Unverified alert expired (${alert.zoneName}) — ${rep.name} got -15 coins!`,
            timestamp: now
          });
        }
      }
      changed = true;
    }
  }
  if (group.alerts.length > 60) {
    group.alerts = group.alerts.slice(0, 60);
    changed = true;
  }
  if (group.messages.length > 120) {
    group.messages = group.messages.slice(-120);
    changed = true;
  }
  return changed;
}

function sanitizeCode(raw) {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
}

function sanitizeText(raw, maxLen = 140) {
  return String(raw || '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function generateGroupCode() {
  const words = ['DEAN', 'CHILL', 'BUNK', 'CHAI', 'RUN', 'GANG'];
  const word = words[Math.floor(Math.random() * words.length)];
  const num = Math.floor(10 + Math.random() * 89);
  const code = `${word}${num}`;
  if (store.groups[code]) return code + crypto.randomInt(1, 9);
  return code;
}

function sendJson(res, status, data, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders
  });
  res.end(JSON.stringify(data));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 300 * 1024) {
        reject(new Error('Body too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function getLanAddresses() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) ips.push(net.address);
    }
  }
  return ips;
}

function serveStatic(req, res, pathname) {
  let relPath = pathname === '/' ? '/index.html' : pathname;
  if (pathname === '/admin' || pathname === '/admin/') relPath = '/admin.html';
  try {
    relPath = decodeURIComponent(relPath);
  } catch {
    res.writeHead(400);
    return res.end('Bad Request');
  }
  const safePath = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '');
  let fullPath = path.join(PUBLIC_DIR, safePath);
  if (!fullPath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    fullPath = path.join(PUBLIC_DIR, 'index.html');
  }
  const ext = path.extname(fullPath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  const noCache = ext === '.html' || ext === '.js' || ext === '.css' || path.basename(fullPath) === 'sw.js';
  res.writeHead(200, {
    'Content-Type': mime,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': noCache ? 'no-cache, no-store, must-revalidate' : 'public, max-age=86400'
  });
  fs.createReadStream(fullPath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;
  const clientIp = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'ip').toString().split(',')[0].trim();

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  // Friendly shareable invite link: /join/DEAN26
  const joinMatch = pathname.match(/^\/join\/([A-Za-z0-9_-]+)\/?$/);
  if (joinMatch && req.method === 'GET') {
    const code = sanitizeCode(joinMatch[1]);
    res.writeHead(302, { Location: `/?group=${encodeURIComponent(code)}` });
    return res.end();
  }

  if (pathname.startsWith('/api/')) {
    try {
      if (pathname === '/api/health' && req.method === 'GET') {
        return sendJson(res, 200, {
          ok: true,
          app: 'Bhaago Bhaago Dean Aaya',
          liveClients: totalSseConnections(),
          primaryGroup: store.primaryGroupCode,
          time: Date.now()
        });
      }

      if (pathname === '/api/info' && req.method === 'GET') {
        const ips = getLanAddresses();
        return sendJson(res, 200, {
          ok: true,
          port: PORT,
          primaryGroup: store.primaryGroupCode,
          lanUrls: ips.map((ip) => `http://${ip}:${PORT}`),
          groupsCount: Object.keys(store.groups).length,
          liveClients: totalSseConnections()
        });
      }

      // ---------- ADMIN AUTH ROUTES ----------
      if (pathname === '/api/admin/login' && req.method === 'POST') {
        if (!allowRate(`admin-login:${clientIp}`, 10, 60000)) {
          return sendJson(res, 429, { error: 'Too many login attempts. Wait 1 minute.' });
        }
        const body = await readJsonBody(req);
        if (!safePasswordMatch(body.password)) {
          return sendJson(res, 401, { error: 'Wrong admin password!' });
        }
        const token = signToken({ role: 'admin', exp: Date.now() + SESSION_TTL_MS });
        const secureFlag = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
        return sendJson(
          res,
          200,
          { ok: true, token, expiresInMs: SESSION_TTL_MS },
          { 'Set-Cookie': `bbda_admin=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_MS / 1000}${secureFlag}` }
        );
      }

      if (pathname === '/api/admin/logout' && req.method === 'POST') {
        return sendJson(
          res,
          200,
          { ok: true },
          { 'Set-Cookie': 'bbda_admin=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' }
        );
      }

      if (pathname === '/api/admin/session' && req.method === 'GET') {
        const sess = getAdminSession(req);
        return sendJson(res, 200, { authenticated: Boolean(sess) });
      }

      // All other /api/admin/* require authenticated admin session!
      if (pathname.startsWith('/api/admin/')) {
        const sess = getAdminSession(req);
        if (!sess) return sendJson(res, 401, { error: 'Admin login required' });

        if (pathname === '/api/admin/overview' && req.method === 'GET') {
          const groups = Object.values(store.groups).map((g) => {
            pruneExpiredAlerts(g);
            return {
              ...g,
              liveClients: sseClients.get(g.code)?.size || 0,
              activeAlertsCount: (g.alerts || []).filter((a) => a.status === 'active').length
            };
          });
          return sendJson(res, 200, {
            ok: true,
            primaryGroupCode: store.primaryGroupCode,
            totalLiveClients: totalSseConnections(),
            uptimeSec: Math.round(process.uptime()),
            memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
            groups
          });
        }

        const adminGroupMatch = pathname.match(/^\/api\/admin\/groups\/([A-Za-z0-9_-]+)(.*)$/);
        if (adminGroupMatch) {
          const code = sanitizeCode(adminGroupMatch[1]);
          const rest = adminGroupMatch[2] || '';
          const group = store.groups[code];
          if (!group) return sendJson(res, 404, { error: 'Group not found' });

          // PUT /api/admin/groups/:code/config (full zone CRUD + GPS calibration!)
          if (rest === '/config' && req.method === 'PUT') {
            const body = await readJsonBody(req);
            if (body.collegeName) group.collegeName = sanitizeText(body.collegeName, 60);
            if (body.name) group.name = sanitizeText(body.name, 48);
            if (body.alertTtlMinutes) group.alertTtlMinutes = Math.max(2, Math.min(12, Number(body.alertTtlMinutes)));
            if (body.maxMembers) group.maxMembers = Math.max(20, Math.min(2000, Number(body.maxMembers)));
            if (body.campusCenter && Number.isFinite(Number(body.campusCenter.lat)) && Number.isFinite(Number(body.campusCenter.lng))) {
              group.campusCenter = {
                lat: Number(body.campusCenter.lat),
                lng: Number(body.campusCenter.lng),
                calibrated: Boolean(body.campusCenter.calibrated)
              };
            }
            if (Array.isArray(body.zones) && body.zones.length > 0 && body.zones.length <= 20) {
              group.zones = body.zones.map((z, idx) => {
                const rawId = sanitizeText(z.id || `zone-${idx + 1}`, 24).toLowerCase().replace(/[^a-z0-9-]/g, '-');
                return {
                  id: rawId || `zone-${idx + 1}`,
                  name: sanitizeText(z.name || `Zone ${idx + 1}`, 32),
                  nameHi: sanitizeText(z.nameHi || z.name || `ज़ोन ${idx + 1}`, 32),
                  emoji: sanitizeText(z.emoji || '📍', 8),
                  color: sanitizeText(z.color || '#7EE2A0', 12),
                  risk: ['low', 'medium', 'high'].includes(z.risk) ? z.risk : 'low',
                  dLat: Number.isFinite(Number(z.dLat)) ? Number(z.dLat) : 0,
                  dLng: Number.isFinite(Number(z.dLng)) ? Number(z.dLng) : 0,
                  lat: Number.isFinite(Number(z.lat)) ? Number(Number(z.lat).toFixed(6)) : group.campusCenter.lat,
                  lng: Number.isFinite(Number(z.lng)) ? Number(Number(z.lng).toFixed(6)) : group.campusCenter.lng,
                  radius: Math.max(15, Math.min(400, Number(z.radius) || 55))
                };
              });
            }
            saveStoreNow();
            broadcast(code, 'group_update', { group, reason: 'zones_updated' });
            return sendJson(res, 200, { ok: true, group });
          }

          // GET /api/admin/groups/:code/feedback
          if (rest === '/feedback' && req.method === 'GET') {
            return sendJson(res, 200, { ok: true, feedbacks: group.feedbacks || [] });
          }

          // DELETE /api/admin/groups/:code/feedback/:fbId
          const delFbMatch = rest.match(/^\/feedback\/([A-Za-z0-9_-]+)$/);
          if (delFbMatch && req.method === 'DELETE') {
            const fbId = delFbMatch[1];
            group.feedbacks = (group.feedbacks || []).filter((f) => f.id !== fbId);
            saveStoreNow();
            return sendJson(res, 200, { ok: true, feedbacks: group.feedbacks });
          }

          // POST /api/admin/groups/:code/announce (live banner to all 500 phones!)
          if (rest === '/announce' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const text = sanitizeText(body.text, 200);
            if (!text) {
              group.announcement = null;
            } else {
              group.announcement = { text, timestamp: Date.now() };
              group.messages.push({
                id: 'msg-' + crypto.randomUUID().slice(0, 8),
                type: 'system',
                senderName: '👑 ADMIN NOTICE',
                avatar: 'dean',
                text,
                timestamp: Date.now()
              });
            }
            scheduleSave();
            broadcast(code, 'announcement', { announcement: group.announcement, group });
            return sendJson(res, 200, { ok: true, announcement: group.announcement });
          }

          // POST /api/admin/groups/:code/clear-alerts
          if (rest === '/clear-alerts' && req.method === 'POST') {
            const now = Date.now();
            (group.alerts || []).forEach((a) => {
              if (a.status === 'active') {
                a.status = 'cleared';
                a.clearedAt = now;
                a.clearedBy = 'Admin';
              }
            });
            group.messages.push({
              id: 'msg-' + crypto.randomUUID().slice(0, 8),
              type: 'safe',
              senderName: '👑 ADMIN',
              avatar: 'dean',
              text: '✅ Admin ne saare active alerts clear kar diye. Campus ALL SAFE!',
              timestamp: now
            });
            scheduleSave();
            broadcast(code, 'group_update', { group, reason: 'admin_cleared_alerts' });
            return sendJson(res, 200, { ok: true, group });
          }

          // POST /api/admin/groups/:code/reset-scoreboard
          if (rest === '/reset-scoreboard' && req.method === 'POST') {
            (group.members || []).forEach((m) => {
              m.alertsSent = 0;
              m.confirmsGiven = 0;
              m.clearsGiven = 0;
              m.points = 0;
            });
            scheduleSave();
            broadcast(code, 'group_update', { group, reason: 'scoreboard_reset' });
            return sendJson(res, 200, { ok: true, group });
          }

          // DELETE /api/admin/groups/:code/members/:memberId
          const delMemberMatch = rest.match(/^\/members\/([A-Za-z0-9_-]+)$/);
          if (delMemberMatch && req.method === 'DELETE') {
            const memberId = delMemberMatch[1];
            const before = group.members.length;
            group.members = group.members.filter((m) => m.id !== memberId);
            scheduleSave();
            broadcast(code, 'group_update', { group, reason: 'member_removed' });
            return sendJson(res, 200, { ok: true, removed: before - group.members.length, group });
          }

          // POST /api/admin/groups/:code/rotate-code
          if (rest === '/rotate-code' && req.method === 'POST') {
            const newCode = generateGroupCode();
            delete store.groups[code];
            group.code = newCode;
            store.groups[newCode] = group;
            if (store.primaryGroupCode === code) store.primaryGroupCode = newCode;
            scheduleSave();
            return sendJson(res, 200, { ok: true, newCode, group });
          }
        }
        return sendJson(res, 404, { error: 'Admin route not found' });
      }

      // ---------- PUBLIC STUDENT / USER ROUTES ----------
      if (pathname === '/api/groups' && req.method === 'POST') {
        if (!allowRate(`create-group:${clientIp}`, 5, 60000)) {
          return sendJson(res, 429, { error: 'Rate limit reached' });
        }
        const body = await readJsonBody(req);
        const code = sanitizeCode(body.code) || generateGroupCode();
        if (store.groups[code]) {
          return sendJson(res, 200, { group: store.groups[code], existed: true });
        }
        const now = Date.now();
        const centerLat = Number.isFinite(Number(body.lat)) ? Number(body.lat) : 28.6139;
        const centerLng = Number.isFinite(Number(body.lng)) ? Number(body.lng) : 77.2090;
        const group = {
          code,
          name: sanitizeText(body.name || 'College Squad', 40),
          collegeName: sanitizeText(body.collegeName || 'My College Campus', 50),
          createdAt: now,
          alertTtlMinutes: 3,
          maxMembers: MAX_MEMBERS_DEFAULT,
          campusCenter: { lat: centerLat, lng: centerLng, calibrated: Boolean(body.lat && body.lng) },
          zones: defaultZones(centerLat, centerLng),
          announcement: null,
          members: [],
          alerts: [],
          messages: [
            {
              id: 'msg-' + crypto.randomUUID().slice(0, 8),
              type: 'system',
              senderName: 'Bhaago Bhaago Dean Aaya',
              avatar: 'dean',
              text: `${sanitizeText(body.name || 'College Squad', 40)} ready! Link share karo aur squad bulao 🎉`,
              timestamp: now
            }
          ]
        };
        store.groups[code] = group;
        scheduleSave();
        return sendJson(res, 201, { group, existed: false });
      }

      const gMatch = pathname.match(/^\/api\/groups\/([A-Za-z0-9_-]+)(.*)$/);
      if (gMatch) {
        const code = sanitizeCode(gMatch[1]);
        const rest = gMatch[2] || '';
        const group = store.groups[code];

        if (!group) return sendJson(res, 404, { error: 'Group not found', code });
        if (pruneExpiredAlerts(group)) scheduleSave();
        (group.members || []).forEach(ensureMemberStats);

        if (rest === '' && req.method === 'GET') {
          return sendJson(res, 200, { group: publicGroup(group), serverTime: Date.now() });
        }

        // Efficient SSE stream for 500+ concurrent phones
        if (rest === '/events' && req.method === 'GET') {
          res.writeHead(200, {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive',
            'X-Accel-Buffering': 'no'
          });
          res.write(`event: snapshot\ndata: ${JSON.stringify({ group: publicGroup(group), serverTime: Date.now() })}\n\n`);
          if (!sseClients.has(code)) sseClients.set(code, new Set());
          const set = sseClients.get(code);
          set.add(res);
          const keepAlive = setInterval(() => {
            try {
              res.write(`: ping\n\n`);
            } catch {
              clearInterval(keepAlive);
              set.delete(res);
            }
          }, 25000);
          req.on('close', () => {
            clearInterval(keepAlive);
            set.delete(res);
          });
          return;
        }

        // POST /api/groups/:code/auth (Personal Student Login / Register with private username + 4-digit PIN!)
        if (rest === '/auth' && req.method === 'POST') {
          if (!allowRate(`auth:${clientIp}`, 20, 60000)) {
            return sendJson(res, 429, { error: 'Too many attempts. Wait 1 minute.' });
          }
          const body = await readJsonBody(req);
          const rawUser = String(body.username || '').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20);
          const pin = String(body.pin || '').replace(/[^0-9]/g, '').slice(0, 8);
          const alias = sanitizeText(body.name || '', 24) || 'SecretSpy';
          const avatar = sanitizeText(body.avatar || 'chai', 20);
          const validZone = group.zones.some((z) => z.id === body.zoneId)
            ? body.zoneId
            : group.zones[0].id;

          if (rawUser.length < 3) return sendJson(res, 400, { error: 'Username min 3 characters (letters/numbers).' });
          if (pin.length < 4) return sendJson(res, 400, { error: 'PIN min 4 digits required.' });

          const pinHash = hashPin(pin);
          const now = Date.now();
          let existing = group.members.find((m) => m.username === rawUser);

          if (existing) {
            if (existing.pinHash && existing.pinHash !== pinHash) {
              return sendJson(res, 401, { error: 'Wrong PIN for this username!' });
            }
            existing.pinHash = pinHash;
            existing.lastSeen = now;
            existing.online = true;
            if (body.zoneId && group.zones.some((z) => z.id === body.zoneId)) existing.zoneId = body.zoneId;
            ensureMemberStats(existing);
            saveStoreNow();
            broadcast(code, 'member_delta', { member: publicMember(existing) });
            return sendJson(res, 200, { member: publicMember(existing), group: publicGroup(group), isNew: false });
          }

          if (group.members.length >= (group.maxMembers || MAX_MEMBERS_DEFAULT)) {
            return sendJson(res, 403, { error: `Group full! Max ${group.maxMembers || MAX_MEMBERS_DEFAULT} students.` });
          }

          const created = ensureMemberStats({
            id: 'm-' + crypto.randomUUID().slice(0, 8),
            username: rawUser,
            pinHash,
            name: alias,
            avatar,
            zoneId: validZone,
            lastSeen: now,
            online: true,
            isBot: false,
            alertsSent: 0,
            confirmsGiven: 0,
            clearsGiven: 0,
            points: 0
          });
          group.members.push(created);
          const joinMsg = {
            id: 'msg-' + crypto.randomUUID().slice(0, 8),
            type: 'system',
            senderName: 'Bhaago Bhaago Dean Aaya',
            avatar,
            zoneId: validZone,
            text: `${created.name} joined the campus radar! 👀`,
            timestamp: now
          };
          group.messages.push(joinMsg);
          saveStoreNow();
          broadcast(code, 'member_delta', { member: publicMember(created), isNew: true });
          broadcast(code, 'message_delta', { message: joinMsg });
          return sendJson(res, 201, { member: publicMember(created), group: publicGroup(group), isNew: true });
        }

        // POST /api/groups/:code/member/:memberId/profile (Rename secret alias / change avatar anytime!)
        const mProfMatch = rest.match(/^\/member\/([A-Za-z0-9_-]+)\/profile$/);
        if (mProfMatch && req.method === 'POST') {
          const memberId = mProfMatch[1];
          const body = await readJsonBody(req);
          const member = group.members.find((m) => m.id === memberId);
          if (!member) return sendJson(res, 404, { error: 'Member not found' });
          const newAlias = sanitizeText(body.name || member.name, 24);
          if (newAlias.length < 2) return sendJson(res, 400, { error: 'Alias min 2 chars' });
          member.name = newAlias;
          if (body.avatar) member.avatar = sanitizeText(body.avatar, 20);
          member.lastSeen = Date.now();
          saveStoreNow();
          broadcast(code, 'member_delta', { member: publicMember(member) });
          return sendJson(res, 200, { member: publicMember(member) });
        }

        if (rest === '/join' && req.method === 'POST') {
          const body = await readJsonBody(req);
          const memberId = sanitizeText(body.memberId || crypto.randomUUID(), 48);
          const name = sanitizeText(body.name || 'Namuna', 24) || 'Namuna';
          const avatar = sanitizeText(body.avatar || 'chai', 20);
          const validZone = group.zones.some((z) => z.id === body.zoneId)
            ? body.zoneId
            : group.zones[1]?.id || group.zones[0].id;
          const now = Date.now();
          let existing = group.members.find((m) => m.id === memberId);
          const isNew = !existing;
          if (!existing && group.members.length >= (group.maxMembers || MAX_MEMBERS_DEFAULT)) {
            return sendJson(res, 403, { error: `Group full! Max ${group.maxMembers || MAX_MEMBERS_DEFAULT} students reached.` });
          }
          if (existing) {
            existing.name = name;
            existing.avatar = avatar;
            existing.zoneId = validZone;
            existing.lastSeen = now;
            existing.online = true;
            ensureMemberStats(existing);
          } else {
            existing = ensureMemberStats({
              id: memberId,
              name,
              avatar,
              zoneId: validZone,
              lastSeen: now,
              online: true,
              isBot: false,
              alertsSent: 0,
              confirmsGiven: 0,
              clearsGiven: 0,
              points: 0
            });
            group.members.push(existing);
            const joinMsg = {
              id: 'msg-' + crypto.randomUUID().slice(0, 8),
              type: 'system',
              senderName: 'Bhaago Bhaago Dean Aaya',
              avatar,
              zoneId: validZone,
              text: `${name} joined the campus radar! 👀`,
              timestamp: now
            };
            group.messages.push(joinMsg);
            broadcast(code, 'message_delta', { message: joinMsg });
          }
          scheduleSave();
          // Efficient delta broadcast for 500+ users!
          broadcast(code, 'member_delta', { member: publicMember(existing), isNew });
          return sendJson(res, 200, { member: publicMember(existing), group: publicGroup(group) });
        }

        const mZoneMatch = rest.match(/^\/member\/([A-Za-z0-9_-]+)\/zone$/);
        if (mZoneMatch && req.method === 'POST') {
          const memberId = mZoneMatch[1];
          const body = await readJsonBody(req);
          const member = group.members.find((m) => m.id === memberId);
          if (!member) return sendJson(res, 404, { error: 'Member not found' });
          const zone = group.zones.find((z) => z.id === body.zoneId);
          if (!zone) return sendJson(res, 400, { error: 'Invalid zone' });
          member.zoneId = zone.id;
          member.lastSeen = Date.now();
          member.online = true;
          if (Number.isFinite(Number(body.lat)) && Number.isFinite(Number(body.lng))) {
            member.gps = { lat: Number(body.lat), lng: Number(body.lng), accuracy: Number(body.accuracy) || null };
          }
          scheduleSave();
          // Lightweight delta update instead of sending 500 members!
          broadcast(code, 'member_delta', { member });
          return sendJson(res, 200, { member });
        }

        if (rest === '/alerts' && req.method === 'POST') {
          const body = await readJsonBody(req);
          const rateKey = `alert:${body.reporterId || clientIp}`;
          if (!allowRate(rateKey, 3, 15000)) {
            return sendJson(res, 429, { error: 'Thoda ruk bhai! 5 second baad alert bhejo.' });
          }
          const zone = group.zones.find((z) => z.id === body.zoneId);
          if (!zone) return sendJson(res, 400, { error: 'Invalid zoneId' });
          const now = Date.now();
          const ttlMin = Math.max(2, Math.min(12, Number(group.alertTtlMinutes) || 3));
          const reporterId = sanitizeText(body.reporterId || '', 48);
          if (reporterId) {
            const existingActive = (group.alerts || []).find(
              (a) => a.status === 'active' && a.reporterId === reporterId
            );
            if (existingActive) {
              return sendJson(res, 429, {
                error: `Ek time pe sirf 1 alert! Pehle tumhara "${existingActive.zoneName}" wala alert hatne/expire hone do.`,
                activeZoneName: existingActive.zoneName,
                activeAlertId: existingActive.id
              });
            }
          }
          const alert = {
            id: 'al-' + crypto.randomUUID().slice(0, 8),
            zoneId: zone.id,
            zoneName: zone.name,
            zoneNameHi: zone.nameHi,
            spotterType: sanitizeText(body.spotterType || 'dean', 20),
            headingToZoneId: group.zones.some((z) => z.id === body.headingToZoneId) ? body.headingToZoneId : null,
            note: sanitizeText(body.note || '', 120),
            mood: sanitizeText(body.mood || 'angry', 20),
            reporterId: sanitizeText(body.reporterId || '', 48),
            reporterName: sanitizeText(body.reporterName || 'SecretSpy', 24),
            reporterAvatar: sanitizeText(body.reporterAvatar || 'chai', 20),
            status: 'active',
            verified: false,
            penaltyApplied: false,
            createdAt: now,
            expiresAt: now + ttlMin * 60 * 1000,
            confirmations: 1,
            confirmedBy: body.reporterId ? [body.reporterId] : []
          };

          // ZERO instant coins on report! Coins ONLY given when another student confirms!
          const reporter = group.members.find((m) => m.id === alert.reporterId);
          if (reporter) {
            ensureMemberStats(reporter);
            reporter.lastSeen = now;
          }

          for (const prev of group.alerts) {
            if (prev.status === 'active' && prev.zoneId === alert.zoneId && prev.spotterType === alert.spotterType) {
              prev.status = 'superseded';
              prev.clearedAt = now;
            }
          }
          group.alerts.unshift(alert);

          const spotterLabel = { dean: 'DEAN', hod: 'HOD', principal: 'PRINCIPAL', proctor: 'PROCTOR' }[alert.spotterType] || 'DEAN';
          const headingZone = group.zones.find((z) => z.id === alert.headingToZoneId);
          const msg = {
            id: 'msg-' + crypto.randomUUID().slice(0, 8),
            type: 'alert',
            alertId: alert.id,
            senderId: alert.reporterId,
            senderName: alert.reporterName,
            avatar: alert.reporterAvatar,
            zoneId: alert.zoneId,
            spotterType: alert.spotterType,
            text: `🚨 ${spotterLabel} SPOTTED at ${zone.name}! Confirm karo (unverified = -15 coins!)${headingZone ? ` → Heading ${headingZone.name}` : ''}${alert.note ? ` — "${alert.note}"` : ''}`,
            timestamp: now
          };
          group.messages.push(msg);

          saveStoreNow();
          broadcast(code, 'alert_created', { alert, reporter: publicMember(reporter) || null, message: msg });
          return sendJson(res, 201, { alert, reporter: publicMember(reporter) || null, message: msg });
        }

        const confirmMatch = rest.match(/^\/alerts\/([A-Za-z0-9_-]+)\/confirm$/);
        if (confirmMatch && req.method === 'POST') {
          const alertId = confirmMatch[1];
          const body = await readJsonBody(req);
          const alert = group.alerts.find((a) => a.id === alertId);
          if (!alert) return sendJson(res, 404, { error: 'Alert not found' });
          const memberId = sanitizeText(body.memberId || '', 48);
          if (memberId && memberId === alert.reporterId) {
            return sendJson(res, 400, { error: 'Apna alert khud confirm nahi kar sakte — koi aur student confirm karega!' });
          }
          let updatedMembers = [];
          if (memberId && !alert.confirmedBy.includes(memberId)) {
            alert.confirmedBy.push(memberId);
            const confirmer = group.members.find((m) => m.id === memberId);
            if (confirmer) {
              ensureMemberStats(confirmer);
              confirmer.confirmsGiven += 1;
              confirmer.points += 10;
              updatedMembers.push(publicMember(confirmer));
            }
            const orig = group.members.find((m) => m.id === alert.reporterId);
            if (orig && orig.id !== memberId) {
              ensureMemberStats(orig);
              if (!alert.verified) {
                // FIRST real confirmation unlocks +25 coins & verified alert count for reporter!
                alert.verified = true;
                orig.alertsSent += 1;
                orig.points += 25;
                group.messages.push({
                  id: 'msg-' + crypto.randomUUID().slice(0, 8),
                  type: 'safe',
                  senderName: 'Bhaago Bhaago Dean Aaya',
                  avatar: 'dean',
                  zoneId: alert.zoneId,
                  text: `✅ VERIFIED! ${alert.zoneName} alert confirmed — ${orig.name} got +25 coins!`,
                  timestamp: Date.now()
                });
              } else {
                orig.points += 5;
              }
              updatedMembers.push(publicMember(orig));
            }
          }
          alert.confirmations = (alert.confirmations || 1) + 1;
          const capMs = Math.max(2, Math.min(12, Number(group.alertTtlMinutes) || 3)) * 60 * 1000;
          alert.expiresAt = Math.min(Date.now() + capMs, Math.max(alert.expiresAt, Date.now() + 2 * 60 * 1000));
          saveStoreNow();
          broadcast(code, 'alert_updated', { alert, updatedMembers, group: publicGroup(group) });
          return sendJson(res, 200, { alert, updatedMembers, verified: Boolean(alert.verified) });
        }

        const clearMatch = rest.match(/^\/alerts\/([A-Za-z0-9_-]+)\/clear$/);
        if (clearMatch && req.method === 'POST') {
          const alertId = clearMatch[1];
          const body = await readJsonBody(req);
          const alert = group.alerts.find((a) => a.id === alertId);
          if (!alert) return sendJson(res, 404, { error: 'Alert not found' });
          alert.status = 'cleared';
          alert.clearedAt = Date.now();
          alert.clearedBy = sanitizeText(body.memberName || 'Squad', 24);
          let cleaner = null;
          if (body.memberId && alert.verified) {
            cleaner = group.members.find((m) => m.id === body.memberId) || null;
            if (cleaner) {
              ensureMemberStats(cleaner);
              cleaner.clearsGiven += 1;
              cleaner.points += 10;
            }
          }
          const msg = {
            id: 'msg-' + crypto.randomUUID().slice(0, 8),
            type: 'safe',
            senderName: alert.clearedBy,
            avatar: sanitizeText(body.avatar || 'chai', 20),
            zoneId: alert.zoneId,
            text: `✅ All Clear! ${alert.zoneName} ab safe hai (+10 coins)`,
            timestamp: Date.now()
          };
          group.messages.push(msg);
          scheduleSave();
          broadcast(code, 'alert_cleared', { alert, cleaner, message: msg });
          return sendJson(res, 200, { alert, cleaner, message: msg });
        }

        if (rest === '/messages' && req.method === 'POST') {
          const body = await readJsonBody(req);
          if (!allowRate(`chat:${body.senderId || clientIp}`, 12, 60000)) {
            return sendJson(res, 429, { error: 'Too fast! Slow down chat.' });
          }
          const text = sanitizeText(body.text, 220);
          if (!text) return sendJson(res, 400, { error: 'Empty message' });
          const msg = {
            id: 'msg-' + crypto.randomUUID().slice(0, 8),
            type: 'chat',
            senderId: sanitizeText(body.senderId || '', 48),
            senderName: sanitizeText(body.senderName || 'Namuna', 24),
            avatar: sanitizeText(body.avatar || 'chai', 20),
            zoneId: group.zones.some((z) => z.id === body.zoneId) ? body.zoneId : null,
            text,
            reactions: {},
            timestamp: Date.now()
          };
          group.messages.push(msg);
          scheduleSave();
          broadcast(code, 'message_delta', { message: msg });
          return sendJson(res, 201, { message: msg });
        }

        const reactMatch = rest.match(/^\/messages\/([A-Za-z0-9_-]+)\/react$/);
        if (reactMatch && req.method === 'POST') {
          const msgId = reactMatch[1];
          const body = await readJsonBody(req);
          const emoji = sanitizeText(body.emoji, 8);
          const msg = group.messages.find((m) => m.id === msgId);
          if (!msg || !emoji) return sendJson(res, 404, { error: 'Message not found' });
          if (!msg.reactions) msg.reactions = {};
          msg.reactions[emoji] = (msg.reactions[emoji] || 0) + 1;
          scheduleSave();
          broadcast(code, 'message_delta', { message: msg, replace: true });
          return sendJson(res, 200, { message: msg });
        }

        // POST /api/groups/:code/feedback (Student feedback -> Admin Panel!)
        if (rest === '/feedback' && req.method === 'POST') {
          const body = await readJsonBody(req);
          if (!allowRate(`feedback:${body.senderId || clientIp}`, 5, 60000)) {
            return sendJson(res, 429, { error: 'Thoda ruk bhai! 1 minute baad feedback bhejna.' });
          }
          const text = sanitizeText(body.text, 400);
          if (!text) return sendJson(res, 400, { error: 'Please write your feedback!' });
          if (!Array.isArray(group.feedbacks)) group.feedbacks = [];
          const fb = {
            id: 'fb-' + crypto.randomUUID().slice(0, 8),
            senderName: sanitizeText(body.senderName || 'Anonymous Student', 30),
            category: sanitizeText(body.category || 'Suggestion', 24),
            rating: Math.max(1, Math.min(5, Number(body.rating) || 5)),
            text,
            zoneId: sanitizeText(body.zoneId || '', 24),
            timestamp: Date.now()
          };
          group.feedbacks.unshift(fb);
          if (group.feedbacks.length > 200) group.feedbacks = group.feedbacks.slice(0, 200);
          saveStoreNow();
          return sendJson(res, 201, { ok: true, feedback: fb });
        }

        // Zones can ONLY be edited from protected /api/admin/* endpoint!
        if (rest === '/zones' && req.method === 'PUT') {
          return sendJson(res, 403, { error: 'Admin login required to edit campus zones. Open /admin' });
        }
      }

      return sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      return sendJson(res, 400, { error: err.message || 'Bad request' });
    }
  }

  return serveStatic(req, res, pathname);
});

server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;
server.maxConnections = 1200;

server.listen(PORT, HOST, () => {
  const ips = getLanAddresses();
  console.log('\n🏃💨 Bhaago Bhaago Dean Aaya is live!');
  console.log(`   Student App: http://localhost:${PORT}/?group=${DEFAULT_GROUP_CODE}`);
  console.log(`   Admin Panel: http://localhost:${PORT}/admin`);
  console.log(`   Admin Pass:  ${process.env.ADMIN_PASSWORD ? '(from ADMIN_PASSWORD env)' : ADMIN_PASSWORD}`);
  console.log(`   Capacity:    ${MAX_MEMBERS_DEFAULT}+ concurrent students`);
  ips.forEach((ip) => console.log(`   LAN Mobile:  http://${ip}:${PORT}/?group=${DEFAULT_GROUP_CODE}`));
  console.log('');
});
