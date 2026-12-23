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

// Signing in gives the browser a random token. Only its hash is stored here.
const newToken = () => crypto.randomBytes(32).toString('base64url');
async function pilot(req, must = true) {
  const t = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const [p] = /^[\w-]{43}$/.test(t) ? await db.query(
    `select p.id, p.name, p.save, s.token_hash from sessions s join pilots p on p.id = s.pilot_id
     where s.token_hash = $1 and s.seen_at > now() - interval '180 days'`, [sha(t)]) : [];
  if (!p && must) throw new Refuse(401, 'signin', 'Please sign in again.');
  return p || null;
}

const visitor = req => sha('v:' + String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim()).slice(0, 24);

module.exports = { handle, Refuse, newToken, pilot, visitor, sha };
