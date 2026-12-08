// Serveur du site de recettes — aucune dépendance à installer (Node 18+).
// Lancer :  node server.js (mot de passe par defaut : selmalabest)
// Seule la personne qui connaît ce mot de passe peut ajouter / modifier / supprimer des recettes.

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const UPLOADS = path.join(ROOT, 'uploads');
const DATA_FILE = path.join(ROOT, 'data', 'recipes.json');

fs.mkdirSync(UPLOADS, { recursive: true });
fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, '[]');

// ---------- Mot de passe ----------
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'selmalabest';
const salt = crypto.randomBytes(16);
const passwordHash = crypto.scryptSync(ADMIN_PASSWORD, salt, 64);
function checkPassword(input) {
  const h = crypto.scryptSync(String(input || ''), salt, 64);
  return crypto.timingSafeEqual(h, passwordHash);
}

// ---------- Sessions & anti brute-force ----------
const sessions = new Map(); // token -> expiration
const SESSION_MS = 1000 * 60 * 60 * 8;
const attempts = new Map(); // ip -> {count, until}

function parseCookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach(p => {
    const i = p.indexOf('=');
    if (i > -1) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}
function isAuthed(req) {
  const t = parseCookies(req).session;
  const exp = t && sessions.get(t);
  if (!exp) return false;
  if (exp < Date.now()) { sessions.delete(t); return false; }
  return true;
}

// ---------- Données ----------
function readRecipes() {
  try { return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch { return []; }
}
function writeRecipes(list) {
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(list, null, 2));
  fs.renameSync(tmp, DATA_FILE);
}
function slugify(s) {
  return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'recette';
}
const clean = (s, max) => String(s == null ? '' : s).trim().slice(0, max);
const cleanList = (arr, max, maxLen) =>
  (Array.isArray(arr) ? arr : []).map(x => clean(x, maxLen)).filter(Boolean).slice(0, max);

function validateRecipe(b) {
  const r = {
    title: clean(b.title, 120),
    category: clean(b.category, 40) || 'Autres',
    intro: clean(b.intro, 600),
    prepTime: Math.max(0, parseInt(b.prepTime, 10) || 0),
    cookTime: Math.max(0, parseInt(b.cookTime, 10) || 0),
    servings: Math.max(1, parseInt(b.servings, 10) || 1),
    difficulty: ['Facile', 'Moyenne', 'Avancée'].includes(b.difficulty) ? b.difficulty : 'Facile',
    ingredients: cleanList(b.ingredients, 60, 160),
    steps: cleanList(b.steps, 40, 800),
    tips: clean(b.tips, 800)
  };
  if (!r.title) return { error: 'Le titre est obligatoire.' };
  if (!r.ingredients.length) return { error: 'Ajoutez au moins un ingrédient.' };
  if (!r.steps.length) return { error: 'Ajoutez au moins une étape.' };
  return { value: r };
}

function saveImage(dataUrl) {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || '');
  if (!m) throw new Error('Image invalide (JPEG, PNG ou WebP uniquement).');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 5 * 1024 * 1024) throw new Error('Image trop lourde (5 Mo max).');
  const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
  const name = crypto.randomBytes(12).toString('hex') + '.' + ext;
  fs.writeFileSync(path.join(UPLOADS, name), buf);
  return name;
}
function deleteImage(name) {
  if (!name || !/^[a-f0-9]+\.(jpg|png|webp)$/.test(name)) return;
  fs.rm(path.join(UPLOADS, name), () => {});
}

// ---------- Utilitaires HTTP ----------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8', '.json': 'application/json',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon'
};
const SEC_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
    "font-src https://fonts.gstatic.com; script-src 'self'; frame-ancestors 'none'"
};
function send(res, status, body, headers = {}) {
  res.writeHead(status, { ...SEC_HEADERS, ...headers });
  res.end(body);
}
function json(res, status, obj, headers = {}) {
  send(res, status, JSON.stringify(obj), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
}
function readBody(req, limit = 8 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > limit) { reject(new Error('Requête trop volumineuse.')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); }
      catch { reject(new Error('JSON invalide.')); }
    });
    req.on('error', reject);
  });
}
function sameOrigin(req) {
  const o = req.headers.origin;
  return !o || new URL(o).host === req.headers.host;
}
function serveFile(res, file, cache) {
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, 'Introuvable', { 'Content-Type': 'text/plain; charset=utf-8' });
    send(res, 200, data, {
      'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': cache
    });
  });
}

// ---------- Routes ----------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = decodeURIComponent(url.pathname);
  const ip = req.socket.remoteAddress;

  try {
    // --- API ---
    if (p.startsWith('/api/')) {
      if (req.method !== 'GET' && !sameOrigin(req)) return json(res, 403, { error: 'Origine refusée.' });

      if (p === '/api/recipes' && req.method === 'GET') {
        const list = readRecipes().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        return json(res, 200, list);
      }
      let m = /^\/api\/recipes\/([a-z0-9-]+)$/.exec(p);
      if (m && req.method === 'GET') {
        const r = readRecipes().find(x => x.slug === m[1]);
        return r ? json(res, 200, r) : json(res, 404, { error: 'Recette introuvable.' });
      }
      if (p === '/api/me' && req.method === 'GET') return json(res, 200, { admin: isAuthed(req) });

      if (p === '/api/login' && req.method === 'POST') {
        const a = attempts.get(ip) || { count: 0, until: 0 };
        if (a.until > Date.now()) return json(res, 429, { error: 'Trop de tentatives. Réessayez dans quelques minutes.' });
        const body = await readBody(req, 4096);
        if (!checkPassword(body.password)) {
          a.count++;
          if (a.count >= 5) { a.until = Date.now() + 10 * 60 * 1000; a.count = 0; }
          attempts.set(ip, a);
          return json(res, 401, { error: 'Mot de passe incorrect.' });
        }
        attempts.delete(ip);
        const token = crypto.randomBytes(32).toString('hex');
        sessions.set(token, Date.now() + SESSION_MS);
        const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
        return json(res, 200, { ok: true }, {
          'Set-Cookie': `session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS / 1000}${secure}`
        });
      }
      if (p === '/api/logout' && req.method === 'POST') {
        const t = parseCookies(req).session; if (t) sessions.delete(t);
        return json(res, 200, { ok: true }, { 'Set-Cookie': 'session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });
      }

      // Routes protégées : seule l'administratrice connectée
      if ((p === '/api/recipes' && req.method === 'POST') || (m && (req.method === 'PUT' || req.method === 'DELETE'))) {
        if (!isAuthed(req)) return json(res, 401, { error: 'Connexion requise.' });
        const list = readRecipes();

        if (req.method === 'POST') {
          const body = await readBody(req);
          const v = validateRecipe(body);
          if (v.error) return json(res, 400, { error: v.error });
          let slug = slugify(v.value.title), n = 2;
          while (list.some(x => x.slug === slug)) slug = slugify(v.value.title) + '-' + n++;
          const recipe = { id: crypto.randomUUID(), slug, ...v.value, image: null, createdAt: new Date().toISOString() };
          if (body.image) recipe.image = saveImage(body.image);
          list.push(recipe); writeRecipes(list);
          return json(res, 201, recipe);
        }

        const idx = list.findIndex(x => x.slug === m[1]);
        if (idx < 0) return json(res, 404, { error: 'Recette introuvable.' });

        if (req.method === 'PUT') {
          const body = await readBody(req);
          const v = validateRecipe(body);
          if (v.error) return json(res, 400, { error: v.error });
          const old = list[idx];
          let image = old.image;
          if (body.image) { image = saveImage(body.image); deleteImage(old.image); }
          list[idx] = { ...old, ...v.value, image, updatedAt: new Date().toISOString() };
          writeRecipes(list);
          return json(res, 200, list[idx]);
        }
        if (req.method === 'DELETE') {
          deleteImage(list[idx].image);
          list.splice(idx, 1); writeRecipes(list);
          return json(res, 200, { ok: true });
        }
      }
      return json(res, 404, { error: 'Route inconnue.' });
    }

    // --- Images envoyées ---
    if (p.startsWith('/uploads/')) {
      const name = path.basename(p);
      if (!/^[a-f0-9]+\.(jpg|png|webp)$/.test(name)) return send(res, 404, 'Introuvable');
      return serveFile(res, path.join(UPLOADS, name), 'public, max-age=31536000, immutable');
    }

    // --- Pages ---
    const pages = { '/': 'index.html', '/recettes': 'recettes.html', '/recette': 'recette.html', '/a-propos': 'a-propos.html', '/admin': 'admin.html' };
    if (pages[p]) return serveFile(res, path.join(PUBLIC, pages[p]), 'no-cache');

    // --- Fichiers statiques (css/js/img) ---
    const file = path.normalize(path.join(PUBLIC, p));
    if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, 'Interdit');
    return serveFile(res, file, 'public, max-age=3600');
  } catch (e) {
    return json(res, 400, { error: e.message || 'Erreur.' });
  }
});

server.listen(PORT, () => console.log(`Site disponible sur http://localhost:${PORT}  (administration : /admin)`));
