<script>
  import { store, start, changePassword } from './lib/db.svelte.js'
  import Setup from './lib/Setup.svelte'
  import Checkout from './lib/Checkout.svelte'
  import Payment from './lib/Payment.svelte'
  import History from './lib/History.svelte'
  import Management from './lib/Management.svelte'

  const pages = { checkout: Checkout, payment: Payment, history: History }
  const currentRoute = () => location.hash.slice(2) || 'checkout'

  let route = $state(currentRoute())
  const Page = $derived(route === 'management' ? Management : store.device ? (pages[route] ?? Checkout) : Setup)

  const catalogueUpdatedAt = $derived(store.articles.reduce((latest, a) => (a.updatedAt > latest ? a.updatedAt : latest), ''))
  const formatDate = (iso) => new Date(iso).toLocaleString('fr-BE', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })

  let passwordError = $state('')

  async function submitPassword(e) {
    e.preventDefault()
    try {
      await changePassword(new FormData(e.currentTarget).get('password'))
      passwordError = ''
    } catch (err) {
      passwordError = err.message
    }
  }

  start()
</script>

<svelte:window onhashchange={() => (route = currentRoute())} />

<header class="c-header">
  <nav><a href="#/checkout">Caisse</a> · <a href="#/history">Historique</a> · <a href="#/management">Gestion</a></nav>
  <p class="c-header__status">
    {#if store.device}{store.device.name} · {store.syncStatus}{/if}
    {#if catalogueUpdatedAt} · Catalogue du {formatDate(catalogueUpdatedAt)}{/if}
  </p>
  {#if store.startError}<p class="c-error">{store.startError}</p>{/if}
  {#if store.rejectedCount}
    <p class="c-error">{store.rejectedCount} vente(s) refusée(s) par le serveur : prévenir la gestion, elles ne seront pas envoyées.</p>
  {/if}
  {#if store.passwordRejected}
    <p class="c-error">Le mot de passe bénévole a changé : saisissez le nouveau pour reprendre l'envoi des ventes.</p>
    <form class="o-row" onsubmit={submitPassword}>
      <input name="password" type="password" required autocomplete="current-password" />
      <button>Valider</button>
    </form>
    {#if passwordError}<p class="c-error">{passwordError}</p>{/if}
  {/if}
</header>

<main>
  {#if store.device !== undefined}<Page />{/if}
</main>
