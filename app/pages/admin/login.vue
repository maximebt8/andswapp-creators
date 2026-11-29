<script setup>
// Connexion au tableau de bord : un mot de passe, puis 30 jours sans le redemander sur ce navigateur.
useHead({ title: 'Créateurs · connexion' })
const route = useRoute()
const password = ref('')
const busy = ref(false)
const msg = ref('')
const submit = async () => {
  if (busy.value || !password.value) return
  busy.value = true
  msg.value = ''
  try {
    await $fetch('/api/admin/login', { method: 'POST', body: { password: password.value } })
    const next = String(route.query.next || '')
    await navigateTo(next.startsWith('/admin') ? next : '/admin', { replace: true })
  } catch (e) {
    msg.value = e?.data?.statusMessage || e?.statusMessage || 'Raté, réessaie.'
    busy.value = false
  }
}
</script>

<template>
  <div class="min-h-dvh bg-base-200">
    <SwappHeader subtitle="Créateurs · tableau de bord" to="/admin" />
    <main class="mx-auto max-w-sm px-5 py-10">
      <form class="card-soft space-y-4" method="post" action="/admin/login" @submit.prevent="submit">
        <h1 class="text-xl font-bold text-green-dark">Connexion</h1>
        <input type="text" name="username" value="max" autocomplete="username" class="hidden" readonly />
        <label class="block">
          <span class="label-soft">Mot de passe</span>
          <input v-model="password" type="password" name="password" autocomplete="current-password" required autofocus class="input input-bordered mt-1 w-full" />
        </label>
        <p v-if="msg" class="rounded-xl bg-orange-50 px-4 py-2 text-[14px] text-orange-900">{{ msg }}</p>
        <button type="submit" class="btn-swapp w-full px-4 py-2" :disabled="busy">{{ busy ? 'Un instant…' : 'Entre' }}</button>
      </form>
    </main>
  </div>
</template>
