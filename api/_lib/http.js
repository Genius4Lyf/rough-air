const crypto = require('crypto');
const db = require('./db');
const sha = s => crypto.createHash('sha256').update(s).digest('hex');

class Refuse extends Error { constructor(status, code, message) { super(message); this.status = status; this.code = code; } }

// Wraps a handler: JSON in and out, clear errors, nothing internal leaks to the player.
const handle = methods => async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (!db.configured()) throw new Refuse(503, 'offline', 'The world board is not switched on yet.');
    const f = methods[req.method];
    if (!f) throw new Refuse(405, 'method', 'Not allowed.');
    let body = req.body;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch { throw new Refuse(400, 'json', 'That request could not be read.'); } }
    const out = await f(req, res, body && typeof body === 'object' ? body : {});
    res.status(200).json(out);
  } catch (e) {
    if (e instanceof Refuse) return res.status(e.status).json({ error: e.code, message: e.message });
    console.error(e);
    res.status(500).json({ error: 'server', message: 'Something went wrong on our side. Try again in a moment.' });
  }
};

// A licence code is the only credential. Only its hash is stored.
const ABC = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const newKey = () => { let s = ''; while (s.length < 20) { const b = crypto.randomBytes(1)[0]; if (b < 248) s += ABC[b % 31]; } return s.match(/.{5}/g).join('-'); };
const cleanKey = k => String(k || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
const keyHash = k => sha('rough-air:' + cleanKey(k));

async function pilot(req, must = true) {
  const k = cleanKey((req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
  const [p] = k.length === 20 ? await db.query('select id, name, save from pilots where key_hash = $1', [keyHash(k)]) : [];
  if (!p && must) throw new Refuse(401, 'signin', 'That licence code is not recognised.');
  return p || null;
}

const visitor = req => sha('v:' + String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim()).slice(0, 24);

module.exports = { handle, Refuse, newKey, keyHash, pilot, visitor, sha };
