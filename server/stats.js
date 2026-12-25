// SQLite stores the latest cumulative snapshot for each run. All times are UTC milliseconds.
export const day = 86400000
export const causes = [
  'Ram by police',
  'Traffic collision',
  'Flying debris',
  'Clipped a wall',
  'Smashed storefront',
  'Police mortar',
  'Lockdown sealed',
  'Iron Crown destroyed',
  '',
]
const fields = ['rev', 'elapsed', 'car', 'level', 'coins', 'kills', 'vaults', 'reach', 'ballast', 'tangles']
const limits = [100000, 86400000, 4, 1000, 1000000, 1000000, 2, 3, 3, 1000000]
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/
export function valid(p) {
  return Boolean(
    p &&
    typeof p === 'object' &&
    [p.id, p.player].every((x) => typeof x === 'string' && uuid.test(x)) &&
    ['classic', 'lockdown'].includes(p.mode) &&
    ['x', 'other'].includes(p.source) &&
    ['driving', 'paused', 'lost', 'won', 'retry', 'left'].includes(p.state) &&
    causes.includes(p.cause) &&
    p.rev > 0 &&
    fields.every((key, i) => Number.isSafeInteger(p[key]) && p[key] >= 0 && p[key] <= limits[i]),
  )
}
export function init(q) {
  q(`CREATE TABLE IF NOT EXISTS runs(
    id TEXT PRIMARY KEY, player TEXT NOT NULL, visit TEXT NOT NULL, first INTEGER NOT NULL,
    started INTEGER NOT NULL, seen INTEGER NOT NULL, mode TEXT, source TEXT,
    state TEXT, cause TEXT, rev INTEGER, elapsed INTEGER, car INTEGER, level INTEGER,
    coins INTEGER, kills INTEGER, vaults INTEGER, reach INTEGER, ballast INTEGER, tangles INTEGER)`)
  q('CREATE INDEX IF NOT EXISTS by_player ON runs(player,seen DESC)')
  q('CREATE INDEX IF NOT EXISTS by_time ON runs(started)')
  q('CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, expires INTEGER)')
}
export function prune(q, now) {
  q('DELETE FROM runs WHERE started < ?', (Math.floor(now / day) - 29) * day)
  q('DELETE FROM sessions WHERE expires <= ?', now)
}
export function record(q, p, now) {
  const [old] = q('SELECT player,rev,state,elapsed FROM runs WHERE id=?', p.id)
  if (old) {
    if (old.player !== p.player || p.rev <= old.rev || p.elapsed < old.elapsed) return
    if (['won', 'retry', 'left'].includes(old.state) || (old.state === 'lost' && p.state !== 'retry')) return
    q(
      `UPDATE runs SET seen=?,state=?,cause=?,rev=?,elapsed=?,level=?,coins=?,kills=?,
      vaults=?,reach=?,ballast=?,tangles=? WHERE id=?`,
      now,
      p.state,
      p.cause,
      p.rev,
      p.elapsed,
      p.level,
      p.coins,
      p.kills,
      p.vaults,
      p.reach,
      p.ballast,
      p.tangles,
      p.id,
    )
    return
  }
  const [last] = q('SELECT visit,seen FROM runs WHERE player=? ORDER BY seen DESC LIMIT 1', p.player)
  const visit = last && now - last.seen < 1800000 ? last.visit : p.id
  q(
    'INSERT INTO runs VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    p.id,
    p.player,
    visit,
    last ? 0 : 1,
    now,
    now,
    p.mode,
    p.source,
    p.state,
    p.cause,
    ...fields.map((k) => p[k]),
  )
}
export function report(q, period, now) {
  const today = Math.floor(now / day) * day,
    since = today - (period - 1) * day
  const [counts] = q(
    `SELECT count(*) runs, count(DISTINCT player) players, sum(first) fresh,
    sum(kills) kills, sum(coins) coins, sum(tangles) tangles, sum(state='won') wins,
    sum(state IN ('lost','retry')) losses, sum(state='retry') retries,
    sum(mode='lockdown') lockdown, sum(mode='lockdown' AND level>=2) leveled,
    sum(mode='lockdown' AND vaults>0) tow, sum(reach>0) longer, sum(ballast>0) heavier,
    sum(vaults=2) twin, sum(tangles>0) tangled, sum(source='x') xRuns,
    count(DISTINCT CASE WHEN source='x' THEN player END) xPlayers
    FROM runs WHERE started>=?`,
    since,
  )
  const [live] = q(
    "SELECT count(DISTINCT player) live FROM runs WHERE seen>? AND state='driving'",
    now - 60000,
  )
  const [sessions] = q(
    `WITH visits AS (
    SELECT visit, count(*) n, sum(elapsed) t FROM runs WHERE started>=?
    GROUP BY visit HAVING max(id=visit)=1
  ), ordered AS (SELECT t,n,row_number() OVER(ORDER BY t) i,count(*) OVER() total FROM visits)
    SELECT count(*) sessions, sum(n) attempts, sum(t) duration, avg(t) mean,
    avg(CASE WHEN i IN ((total+1)/2,(total+2)/2) THEN t END) median,
    sum(n=1) one, sum(n BETWEEN 2 AND 4) few, sum(n BETWEEN 5 AND 9) many, sum(n>=10) ten
    FROM ordered`,
    since,
  )
  const cohorts = q(
    `WITH fresh AS (
    SELECT player,(started / 86400000)*86400000 d FROM runs WHERE first=1 AND started>=?
  ) SELECT d, count(*) n, sum(EXISTS(SELECT 1 FROM runs r WHERE r.player=f.player
    AND r.id=r.visit AND r.started>=f.d+86400000 AND r.started<f.d+172800000)) back
    FROM fresh f GROUP BY d ORDER BY d DESC`,
    period === 1 ? today - day : since,
  )
  const daily = q(
    `SELECT (started / 86400000)*86400000 d,count(*) runs,count(distinct player) players,
    sum(state='won') wins, sum(source='x') xRuns FROM runs WHERE started>=? GROUP BY d ORDER BY d`,
    since,
  )
  const cars = q(
    "SELECT car,count(*) runs,sum(kills) kills,sum(state='won') wins FROM runs WHERE started>=? GROUP BY car ORDER BY runs DESC",
    since,
  )
  const crashes = q(
    `SELECT cause, min(10,elapsed/30000) bucket, count(*) n FROM runs
    WHERE started>=? AND state IN ('lost','retry') GROUP BY cause,bucket`,
    since,
  )
  return {
    now,
    period,
    since,
    today,
    cohorts,
    daily,
    cars,
    crashes,
    totals: Object.fromEntries(
      Object.entries({ ...counts, ...live, ...sessions }).map(([k, v]) => [k, v ?? 0]),
    ),
  }
}
