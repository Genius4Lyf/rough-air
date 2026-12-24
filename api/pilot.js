// Captains: create an account, sign in, sign out, reset a password, save progress, delete.
const crypto = require('crypto');
const { handle, Refuse, newToken, sha, pilot, visitor } = require('./_lib/http');
const { query, under } = require('./_lib/db');
const { RegExpMatcher, englishDataset, englishRecommendedTransformers } = require('obscenity');
const rude = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers });

// Passwords are kept only as salted scrypt hashes.
const scrypt = (p, salt) => new Promise((ok, no) => crypto.scrypt(p, salt, 32, { N: 16384, r: 8, p: 1 }, (e, k) => e ? no(e) : ok(k)));
const hashPass = async p => { const salt = crypto.randomBytes(16); return salt.toString('hex') + ':' + (await scrypt(p, salt)).toString('hex'); };
const checkPass = async (p, stored) => {
  const [salt, want] = (stored || '00'.repeat(16) + ':' + '00'.repeat(32)).split(':').map(h => Buffer.from(h, 'hex'));
  return crypto.timingSafeEqual(await scrypt(p, salt), want) && !!stored;
};
const cleanName = n => String(n || '').trim().replace(/\s+/g, ' ');
const password = p => { if (typeof p !== 'string' || p.length > 200) throw new Refuse(400, 'password', 'That password can’t be used.'); return p.normalize('NFKC'); };

// the wording of the questions is in game.js (ASK); only the number is stored
const QUESTIONS = 6;
const cleanAnswer = a => typeof a === 'string' && a.length <= 200 ? a.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '') : '';
const newPass = (pass, name) => {
  if (pass.length < 6) throw new Refuse(400, 'password', 'Use at least 6 characters for your password.');
  if (pass.toLowerCase() === name.toLowerCase()) throw new Refuse(400, 'password', 'Your password can’t be your name.');
};

async function session(id) {
  const token = newToken();
  await query('insert into sessions (token_hash, pilot_id) values ($1, $2)', [sha(token), id]);
  if (Math.random() < .05) await query(`delete from sessions where seen_at < now() - interval '180 days'`);
  return token;
}
async function guard(name, req) {
  if (!await under(`in:${name}:${visitor(req)}`, 10, 900) || !await under('in:' + name, 60, 3600)) throw new Refuse(429, 'slow', 'Too many tries. Wait 15 minutes and try again.');
}

const actions = {
  async create(req, b) {
    const name = cleanName(b.name), pass = password(b.password);
    if (!/^[A-Za-z0-9][A-Za-z0-9 ]{1,7}$/.test(name)) throw new Refuse(400, 'name', 'Use 2 to 8 letters or numbers for your name.');
    if (rude.hasMatch(name) || rude.hasMatch(name.replace(/ /g, ''))) throw new Refuse(400, 'name', 'Pick a different name.');
    newPass(pass, name);
    const answer = cleanAnswer(b.answer);
    if (!Number.isInteger(b.question) || b.question < 0 || b.question >= QUESTIONS) throw new Refuse(400, 'question', 'Choose a security question.');
    if (answer.length < 3) throw new Refuse(400, 'answer', 'Your answer needs at least 3 letters or numbers.');
    if (answer === cleanAnswer(name) || answer === cleanAnswer(pass)) throw new Refuse(400, 'answer', 'Your answer can’t be your name or password.');
    // generous, because many phones can share one address
    if (!await under('new:' + visitor(req), 40, 3600)) throw new Refuse(429, 'slow', 'Too many new accounts from this connection. Try again in an hour.');
    const [p] = await query('insert into pilots (name, lname, pass, question, answer) values ($1, $2, $3, $4, $5) on conflict (lname) do nothing returning id, name', [name, name.toLowerCase(), await hashPass(pass), b.question, await hashPass(answer)]);
    if (!p) throw new Refuse(409, 'taken', `Captain ${name} is already flying. Pick another name, or sign in if that’s you.`);
    return { name: p.name, token: await session(p.id), save: null };
  },
  async signin(req, b) {
    const name = cleanName(b.name).toLowerCase().slice(0, 20), pass = password(b.password);
    await guard(name, req);
    const [p] = await query('select id, name, pass, save from pilots where lname = $1', [name]);
    if (!await checkPass(pass, p && p.pass)) throw new Refuse(403, 'wrong', 'That name and password don’t match.');
    return { name: p.name, token: await session(p.id), save: p.save };
  },
  // forgotten password, step one: which question did this captain choose?
  async question(req, b) {
    if (!await under('ask:' + visitor(req), 60, 3600)) throw new Refuse(429, 'slow', 'Too many tries. Wait an hour and try again.');
    const [p] = await query('select question from pilots where lname = $1', [cleanName(b.name).toLowerCase().slice(0, 20)]);
    if (!p) throw new Refuse(404, 'unknown', 'There’s no captain by that name.');
    return { question: p.question };
  },
  // step two: the right answer, or a one-time code from the owner, sets a new password and signs out every device
  async reset(req, b) {
    const name = cleanName(b.name).toLowerCase().slice(0, 20), pass = password(b.password);
    newPass(pass, name);
    const [p] = await query(`select id, name, answer, save, case when reset_until > now() then reset_code end code from pilots where lname = $1`, [name]);
    if (!p) throw new Refuse(404, 'unknown', 'There’s no captain by that name.');
    // Few tries, because an answer is easier to guess than a password. Codes have their own count, so
    // someone guessing answers can't stop the real captain using a code.
    const byCode = b.code === true, given = cleanAnswer(b.answer);
    if ((!byCode || p.code) && !await under((byCode ? 'code:' : 'ans:') + name, byCode ? 10 : 6, 86400)) throw new Refuse(429, 'slow', byCode ? 'Too many tries. Email us for help, or try tomorrow.' : 'Too many wrong answers today. Email us for a code, or try tomorrow.');
    const right = byCode ? !!p.code && given.length >= 6 && given === cleanAnswer(p.code) : !!given && await checkPass(given, p.answer);
    if (!right) throw new Refuse(403, 'wrong', byCode ? 'That code is wrong or has expired.' : 'That answer doesn’t match.');
    await query('update pilots set pass = $2, reset_code = null, reset_until = null where id = $1', [p.id, await hashPass(pass)]);
    await query('delete from sessions where pilot_id = $1', [p.id]);
    await query('delete from hits where k = any($1)', [['ans:' + name, 'code:' + name, 'in:' + name]]);
    return { name: p.name, token: await session(p.id), save: p.save };
  },
  async signout(req) { const p = await pilot(req, false); if (p) await query('delete from sessions where token_hash = $1', [p.token_hash]); return { ok: true }; }
};

module.exports = handle({
  POST: async (req, res, b) => {
    const f = Object.hasOwn(actions, b.action) && actions[b.action];
    if (!f) throw new Refuse(400, 'action', 'That request could not be read.');
    return f(req, b);
  },
  GET: async req => {
    const p = await pilot(req);
    await query('update sessions set seen_at = now() where token_hash = $1', [p.token_hash]);
    return { name: p.name, save: p.save };
  },
  PUT: async (req, res, b) => {
    const p = await pilot(req), s = b.save;
    if (!s || typeof s !== 'object' || Array.isArray(s)) throw new Refuse(400, 'save', 'Nothing to save.');
    const j = JSON.stringify(s);
    if (j.length > 24000) throw new Refuse(413, 'save', 'That save is too large.');
    await query('update pilots set save = $2::jsonb where id = $1', [p.id, j]);
    return { ok: true };
  },
  // needs the password again, and takes every score with it
  DELETE: async (req, res, b) => {
    const p = await pilot(req);
    await guard(p.name.toLowerCase(), req);
    const [r] = await query('select pass from pilots where id = $1', [p.id]);
    if (!await checkPass(password(b.password), r && r.pass)) throw new Refuse(403, 'wrong', 'That password is wrong.');
    await query('delete from pilots where id = $1', [p.id]);
    return { ok: true };
  }
});
