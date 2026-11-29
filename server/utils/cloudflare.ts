import type { H3Event } from 'h3'

// Sur Cloudflare Pages (et wrangler pages dev), Nitro expose les bindings (D1, R2, secrets) ici.
export type CloudflareEnv = { DB: D1Database; MEDIA: R2Bucket; ADMIN_KEY?: string; ADMIN_PASSWORD?: string; BREVO_API_KEY?: string; MAX_EMAIL?: string; SITE_URL?: string }
type CloudflareContext = { env: CloudflareEnv; context: { waitUntil(promise: Promise<unknown>): void } }

export function cloudflare(event: H3Event): CloudflareContext {
  return event.context.cloudflare as CloudflareContext
}

// Le tableau de bord &Swapp : un mot de passe (secret ADMIN_PASSWORD), puis une session signée dans un cookie.
// Le cookie porte « <expiration>.<signature> », jamais la clé ni le mot de passe. Changer le mot de passe coupe toutes les sessions.
// L'en-tête x-admin-key reste pour les scripts de l'agent (jamais dans une adresse).
export const ADMIN_COOKIE = 'creators_admin'
export const ADMIN_SESSION_DAYS = 30

async function sessionSig(env: CloudflareEnv, exp: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.ADMIN_KEY ?? ''), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`admin-session:${exp}:${env.ADMIN_PASSWORD ?? ''}`)))
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

// Comparaison à temps constant (les deux côtés passent par SHA-256 : même longueur).
export async function sameSecret(a: string, b: string) {
  const enc = new TextEncoder()
  const [x, y] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(a)), crypto.subtle.digest('SHA-256', enc.encode(b))])
  const u = new Uint8Array(x), v = new Uint8Array(y)
  let diff = 0
  for (let i = 0; i < u.length; i++) diff |= u[i]! ^ v[i]!
  return diff === 0
}

export async function openAdminSession(event: H3Event) {
  const { env } = cloudflare(event)
  const exp = String(Date.now() + ADMIN_SESSION_DAYS * 86400e3)
  setCookie(event, ADMIN_COOKIE, `${exp}.${await sessionSig(env, exp)}`, { httpOnly: true, sameSite: 'lax', secure: getRequestURL(event).protocol === 'https:', path: '/', maxAge: ADMIN_SESSION_DAYS * 86400 })
}

export function closeAdminSession(event: H3Event) {
  deleteCookie(event, ADMIN_COOKIE, { path: '/' })
}

export async function hasAdminKey(event: H3Event): Promise<boolean> {
  const { env } = cloudflare(event)
  if (!env.ADMIN_KEY) return false
  const header = getHeader(event, 'x-admin-key')
  if (header) return sameSecret(header, env.ADMIN_KEY)
  if (!env.ADMIN_PASSWORD) return false
  const m = /^(\d{13})\.([A-Za-z0-9_-]{43})$/.exec(getCookie(event, ADMIN_COOKIE) ?? '')
  if (!m || Number(m[1]) < Date.now()) return false
  return sameSecret(m[2]!, await sessionSig(env, m[1]!))
}

export async function requireAdmin(event: H3Event): Promise<CloudflareEnv> {
  if (!(await hasAdminKey(event))) throw createError({ statusCode: 403, statusMessage: 'forbidden' })
  return cloudflare(event).env
}

export async function readJson(event: H3Event): Promise<Record<string, any>> {
  const raw = await readRawBody(event, 'utf8')
  try {
    const parsed = JSON.parse(raw || '')
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'bad json' })
  }
}

export const now = () => new Date().toISOString()

export async function logEvent(db: D1Database, name: string, ids: { creator?: number | null; collab?: number | null }, props?: Record<string, unknown>) {
  await db.prepare('INSERT INTO events (name, creator_id, collab_id, ts, props) VALUES (?1, ?2, ?3, ?4, ?5)').bind(name, ids.creator ?? null, ids.collab ?? null, now(), props ? JSON.stringify(props) : null).run()
}
