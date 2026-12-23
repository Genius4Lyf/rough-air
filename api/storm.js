// The world board for the daily storm. Every landing is flown again here from the recorded controls,
// and the score that counts is the one worked out on this side.
const { handle, Refuse, pilot, sha } = require('./_lib/http');
const { query, under } = require('./_lib/db');
require('../sim.js');
const RA = globalThis.RA;
const TRIES = 3, HOUR = 36e5, EPOCH = Date.UTC(2026, 0, 1);
const dayAt = ms => Math.floor((ms - EPOCH) / 864e5);
// a storm is open while its date is still being lived somewhere on earth, plus an hour to finish a flight
const isOpen = n => n >= dayAt(Date.now() - 13 * HOUR) && n <= dayAt(Date.now() + 14 * HOUR);

const BEST = `select distinct on (f.pilot_id, f.day) f.pilot_id, f.day, f.score, f.fpm, f.plane, f.id
  from flights f where f.day between $1 and $2 order by f.pilot_id, f.day, f.score desc, f.id`;
const BOARD = `with best as (${BEST}), total as (
    select b.pilot_id, sum(b.score)::int score, min(b.fpm) fpm, max(b.plane) plane, count(*)::int days, max(b.id) last
    from best b join pilots p on p.id = b.pilot_id and not p.hidden group by b.pilot_id),
  ranked as (select t.*, row_number() over (order by t.score desc, t.last) rank, count(*) over () n from total t)
  select r.rank::int, r.n::int, p.name, r.score, r.fpm, r.plane, r.days, r.pilot_id = $3 me
  from ranked r join pilots p on p.id = r.pilot_id where r.rank <= 50 or r.pilot_id = $3 order by r.rank`;

async function board(from, to, me) {
  const rows = await query(BOARD, [from, to, me ? me.id : -1]);
  return { pilots: rows.length ? rows[0].n : 0, rows: rows.map(r => ({ rank: r.rank, name: r.name, score: r.score, fpm: r.fpm, plane: r.plane, days: r.days, ...(r.me ? { me: true } : {}) })) };
}

function refly(day, planeId, log) {
  const plane = RA.PLANES.find(p => p.id === planeId);
  const steps = plane && RA.unpackLog(log);
  if (!steps) throw new Refuse(400, 'log', 'That flight record could not be read.');
  const s = new RA.Sim(RA.buildLand(RA.dailyStage(RA.dayKey(day))), plane);
  for (const [n, i] of steps) for (let k = 0; k < n && !s.over; k++) { s.step(i, RA.STEP); s.events.length = 0; }
  if (s.result !== 'landed') throw new Refuse(422, 'unverified', 'The tower could not confirm that landing.');
  return s;
}

module.exports = handle({
  GET: async (req, res) => {
    const day = Number(req.query.day), span = req.query.span === 'week' ? 6 : 0;
    if (!Number.isInteger(day) || day < 0 || day > dayAt(Date.now()) + 2) throw new Refuse(400, 'day', 'No such storm.');
    const me = await pilot(req, false);
    if (!me) res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=20, stale-while-revalidate=60');
    return board(day - span, day, me);
  },

  POST: async (req, res, b) => {
    const p = await pilot(req), day = b.day;
    if (b.v !== RA.VERSION) throw new Refuse(409, 'version', 'The game has been updated. Reload the page and fly again.');
    if (!Number.isInteger(day) || !isOpen(day)) throw new Refuse(410, 'closed', 'That storm has passed.');
    if (typeof b.log !== 'string' || b.log.length < 40 || b.log.length > 200000) throw new Refuse(400, 'log', 'That flight record could not be read.');
    const hash = sha(b.log), out = async fresh => ({ fresh, ...(await board(day, day, p)) });
    const [had] = await query('select pilot_id from flights where day = $1 and hash = $2', [day, hash]);
    if (had) { if (had.pilot_id !== p.id) throw new Refuse(422, 'unverified', 'That flight belongs to another captain.'); return out(false); }
    const [c] = await query('select count(*)::int n from flights where day = $1 and pilot_id = $2', [day, p.id]);
    if (c.n >= TRIES) throw new Refuse(429, 'tries', 'You have already landed three times in this storm.');
    if (!await under(`fly:${p.id}:${day}`, 15, 172800)) throw new Refuse(429, 'slow', 'Too many flight records today.');
    const s = refly(day, b.plane, b.log);
    await query(`insert into flights (day, pilot_id, score, fpm, plane, hash)
      select $1, $2, $3, $4, $5, $6 where (select count(*) from flights where day = $1 and pilot_id = $2) < ${TRIES}
      on conflict (day, hash) do nothing`, [day, p.id, s.score, s.fpm, b.plane, hash]);
    return { verified: s.score, ...(await out(true)) };
  }
});
