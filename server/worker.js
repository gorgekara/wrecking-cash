import { DurableObject } from 'cloudflare:workers'
import { init, day, prune, record, report, valid } from './stats.js'
import login from './login.html'
import dashboard from './dashboard.html'
import css from './style.css'
import client from './report.txt'

const hex = (bytes) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
const digest = async (s) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
const base = '/wrecking-cash'
const lifetime = 43200
export class Pit extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    this.q = (sql, ...args) => ctx.storage.sql.exec(sql, ...args).toArray()
    init(this.q)
    ctx.blockConcurrencyWhile(async () => {
      if ((await ctx.storage.getAlarm()) === null) await this.alarm()
    })
  }
  async alarm() {
    const t = Date.now()
    prune(this.q, t)
    await this.ctx.storage.setAlarm((Math.floor(t / day) + 1) * day)
  }
  add(p) {
    record(this.q, p, Date.now())
  }
  open(hash) {
    this.q('INSERT INTO sessions VALUES(?,?)', hash, Date.now() + lifetime * 1000)
  }
  close(hash) {
    this.q('DELETE FROM sessions WHERE token=?', hash)
  }
  read(hash, period) {
    if (!this.q('SELECT 1 FROM sessions WHERE token=? AND expires>?', hash, Date.now()).length) return null
    return period ? report(this.q, period, Date.now()) : true
  }
}
const headers = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy':
    "default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; img-src 'self'; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
}
const reply = (body, status = 200, type = 'text/plain', more = {}) =>
  new Response(body, { status, headers: { ...headers, 'Content-Type': type + '; charset=utf-8', ...more } })
const redirect = (url, cookie) => reply(null, 303, 'text/plain', { Location: url, 'Set-Cookie': cookie })
const cookie = (id, age) =>
  '__Secure-wc-pit=' + id + '; HttpOnly; Secure; SameSite=Strict; Path=/wrecking-cash/; Max-Age=' + age
const tokenKey = (secret, token) => digest('session/' + secret + '/' + token)
const page = (source, status = 200) => reply(source.replace('/*STYLE*/', css), status, 'text/html')
export default {
  async fetch(req, env) {
    const u = new URL(req.url),
      post = req.method === 'POST'
    if (u.pathname === base) return Response.redirect(u.origin + base + '/' + u.search, 308)
    if (!u.pathname.startsWith(base + '/')) return fetch(req)
    const path = u.pathname.slice(base.length)
    if (
      ['GET', 'HEAD'].includes(req.method) &&
      ['/', '/cover.jpg', '/cash.svg', '/display.woff2', '/labels.woff2'].includes(path)
    ) {
      u.pathname = path
      return env.ASSETS.fetch(new Request(u, req))
    }
    const limited = async (binding) =>
      !(await binding.limit({ key: req.headers.get('CF-Connecting-IP') || 'local' })).success
    const pit = () => env.PIT.getByName('pit')
    if (
      post &&
      (req.headers.get('Origin') !== u.origin || Number(req.headers.get('Content-Length') || Infinity) > 1024)
    )
      return reply(null, 403)
    if (path === '/api/plays' && post) {
      if (req.headers.get('Content-Type') !== 'application/json') return reply(null, 415)
      if (await limited(env.PLAY_LIMIT)) return reply(null, 429)
      const p = await req.json().catch(() => null)
      if (!valid(p)) return reply(null, 400)
      p.player = await digest('browser/' + p.player)
      await pit().add(p)
      return reply(null, 204)
    }
    if (
      ![
        '/dashboard',
        '/dashboard/',
        '/dashboard/login',
        '/dashboard/exit',
        '/dashboard/app.js',
        '/api/report',
      ].includes(path)
    )
      return reply(null, 404)
    const secret = env.DASHBOARD_KEY
    if (!secret || !/^[a-zA-Z0-9_-]{43}$/.test(secret)) return reply('Dashboard unavailable', 503)
    const token = req.headers.get('Cookie')?.match(/(?:^|;\s*)__Secure-wc-pit=([a-f0-9]{64})(?:;|$)/)?.[1]
    const hash = token && (await tokenKey(secret, token))
    if (post && path === '/dashboard/login') {
      if (await limited(env.LOGIN_LIMIT)) return reply('Too many attempts. Try again in one minute.', 429)
      const input = new URLSearchParams(await req.text()).get('key')?.trim() || ''
      if (
        input.length !== 43 ||
        !crypto.subtle.timingSafeEqual(
          new TextEncoder().encode(await digest(input)),
          new TextEncoder().encode(await digest(secret)),
        )
      ) {
        return page(
          login.replace('<!--error-->', '<p role="alert">That key didn’t match. Try again.</p>'),
          401,
        )
      }
      const id = hex(crypto.getRandomValues(new Uint8Array(32)))
      await pit().open(await tokenKey(secret, id))
      return redirect(base + '/dashboard/', cookie(id, lifetime))
    }
    if (post && path === '/dashboard/exit') {
      if (hash) await pit().close(hash)
      return redirect(base + '/dashboard/', cookie('', 0))
    }
    if (req.method !== 'GET') return reply(null, 405)
    const data = path === '/api/report'
    const days = Number(u.searchParams.get('days'))
    const value = hash && (await pit().read(hash, data ? ([1, 7, 30].includes(days) ? days : 7) : 0))
    if (data) return value ? reply(JSON.stringify(value), 200, 'application/json') : reply(null, 401)
    if (path === '/dashboard/app.js') return value ? reply(client, 200, 'text/javascript') : reply(null, 401)
    return page(value ? dashboard : login)
  },
}
