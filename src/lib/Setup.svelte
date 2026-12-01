<script>
  import { setUpDevice } from './db.svelte.js'

  let error = $state('')
  let busy = $state(false)

  // Values read from the form on submit: reliable even with browser autofill
  async function submit(e) {
    e.preventDefault()
    const fields = new FormData(e.currentTarget)
    busy = true
    error = ''
    try {
      await setUpDevice(fields.get('name').trim(), fields.get('password'))
    } catch (err) {
      error = err.message
    }
    busy = false
  }
</script>

<h1>Installer ce téléphone</h1>
<p>À faire une seule fois, avant le marché, avec du réseau.</p>

<form onsubmit={submit}>
  <label>Nom de l'appareil
    <input name="name" required autocomplete="off" placeholder="Bar gauche, Téléphone de Marie…" />
  </label>
  <label>Mot de passe bénévole
    <input name="password" type="password" required autocomplete="current-password" />
  </label>
  {#if error}<p class="c-error">{error}</p>{/if}
  <button class="c-primary" disabled={busy}>Installer</button>
</form>
