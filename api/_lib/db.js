// Database access. Tables are made on first use, so a new Neon database needs no setup.
const URL_ = () => process.env.DATABASE_URL || process.env.POSTGRES_URL;
let run, ready;

const TABLES = [
  `create table if not exists pilots (
     id serial primary key, name text not null, lname text not null unique, pass text not null,
     save jsonb, hidden boolean not null default false,
     created_at timestamptz not null default now())`,
  // way back in: a question and hashed answer, or a one-time code set by the owner
  `alter table pilots add column if not exists question int, add column if not exists answer text,
     add column if not exists reset_code text, add column if not exists reset_until timestamptz`,
  `create table if not exists sessions (
     token_hash text primary key, pilot_id int not null references pilots(id) on delete cascade,
     seen_at timestamptz not null default now())`,
  `create table if not exists flights (
     id bigserial primary key, day int not null, pilot_id int not null references pilots(id) on delete cascade,
     score int not null, fpm int not null, plane text not null, hash text not null,
     created_at timestamptz not null default now(), unique (day, hash))`,
  `create index if not exists flights_board on flights (day, score desc)`,
  `create index if not exists flights_pilot on flights (pilot_id, day)`,
  `create table if not exists hits (k text primary key, n int not null, until timestamptz not null)`,
  // Only this server, which owns the tables, may read them. With row security on and no policies,
  // nothing leaks even if Neon's public Data API is ever pointed at them.
  ...['pilots', 'flights', 'sessions', 'hits'].map(t => `alter table ${t} enable row level security`)
];

async function query(text, params = []) {
  if (!run) {
    if (globalThis.__testQuery) run = globalThis.__testQuery;
    else {
      const { neon } = require('@neondatabase/serverless');
      const sql = neon(URL_());
      run = (t, p) => sql.query(t, p);
    }
  }
  if (!ready) ready = (async () => { for (const t of TABLES) await run(t, []); })().catch(e => { ready = null; throw e; });
  await ready;
  return run(text, params);
}

// Counts an action and says whether it is still under the limit for this window.
async function under(key, max, seconds) {
  const [r] = await query(
    `insert into hits (k, n, until) values ($1, 1, now() + make_interval(secs => $2))
     on conflict (k) do update set n = case when hits.until < now() then 1 else hits.n + 1 end,
       until = case when hits.until < now() then excluded.until else hits.until end
     returning n`, [key, seconds]);
  if (Math.random() < .02) await query(`delete from hits where until < now()`);
  return r.n <= max;
}

module.exports = { query, under, configured: () => !!(URL_() || globalThis.__testQuery) };
