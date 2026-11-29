// Déconnexion : le cookie de session disparaît.
export default defineEventHandler((event) => {
  closeAdminSession(event)
  return { ok: true }
})
