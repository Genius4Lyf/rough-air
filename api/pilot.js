// Captains: create, sign in, save progress, delete.
const { handle, Refuse, newKey, keyHash, pilot, visitor } = require('./_lib/http');
const { query, under } = require('./_lib/db');
const { RegExpMatcher, englishDataset, englishRecommendedTransformers } = require('obscenity');
const rude = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers });

module.exports = handle({
  // sign in with a licence code
  GET: async req => {
    const p = await pilot(req);
    await query('update pilots set seen_at = now() where id = $1', [p.id]);
    return { name: p.name, save: p.save };
  },

  // create a captain
  POST: async (req, res, b) => {
    const name = String(b.name || '').trim().replace(/\s+/g, ' ');
    if (!/^[A-Za-z0-9][A-Za-z0-9 ]{1,7}$/.test(name)) throw new Refuse(400, 'name', 'Use 2 to 8 letters or numbers.');
    if (rude.hasMatch(name) || rude.hasMatch(name.replace(/ /g, ''))) throw new Refuse(400, 'name', 'Pick a different name.');
    // generous, because many phones can share one address
    if (!await under('new:' + visitor(req), 40, 3600)) throw new Refuse(429, 'slow', 'Too many new captains from this connection. Try again in an hour.');
    const key = newKey();
    const [p] = await query('insert into pilots (name, lname, key_hash) values ($1, $2, $3) on conflict (lname) do nothing returning name', [name, name.toLowerCase(), keyHash(key)]);
    if (!p) throw new Refuse(409, 'taken', `Captain ${name} is already flying. Pick another name.`);
    return { name: p.name, key };
  },

  // back up progress
  PUT: async (req, res, b) => {
    const p = await pilot(req), s = b.save;
    if (!s || typeof s !== 'object' || Array.isArray(s)) throw new Refuse(400, 'save', 'Nothing to save.');
    const j = JSON.stringify(s);
    if (j.length > 24000) throw new Refuse(413, 'save', 'That save is too large.');
    await query('update pilots set save = $2::jsonb, seen_at = now() where id = $1', [p.id, j]);
    return { ok: true };
  },

  // delete the captain and every score
  DELETE: async req => { const p = await pilot(req); await query('delete from pilots where id = $1', [p.id]); return { ok: true }; }
});
