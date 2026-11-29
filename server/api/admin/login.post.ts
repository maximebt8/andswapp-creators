// Connexion au tableau de bord : le mot de passe (secret ADMIN_PASSWORD) ouvre une session de 30 jours.
// Plus de 10 essais ratés en 15 minutes : on bloque un quart d'heure.
export default defineEventHandler(async (event) => {
  const { env } = cloudflare(event)
  const body = await readJson(event)
  if (!env.ADMIN_PASSWORD || !env.ADMIN_KEY) throw createError({ statusCode: 503, statusMessage: 'Connexion pas encore réglée.' })
  const since = new Date(Date.now() - 15 * 60e3).toISOString()
  const fails = await env.DB.prepare("SELECT COUNT(*) AS n FROM events WHERE name = 'admin_login_failed' AND ts > ?1").bind(since).first<{ n: number }>()
  if ((fails?.n ?? 0) >= 10) throw createError({ statusCode: 429, statusMessage: 'Trop d\'essais. Réessaie dans 15 minutes.' })
  if (!(await sameSecret(String(body.password ?? ''), env.ADMIN_PASSWORD))) {
    await logEvent(env.DB, 'admin_login_failed', {})
    throw createError({ statusCode: 401, statusMessage: 'Mot de passe incorrect.' })
  }
  await openAdminSession(event)
  await logEvent(env.DB, 'admin_login', {})
  return { ok: true }
})
