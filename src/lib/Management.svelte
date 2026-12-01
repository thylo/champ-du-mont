<script>
  import { checkPassword, listArticles, remote } from './db.svelte.js'
  import { METHOD_LABELS, euros, formatCents, formatReference, parseCents, summary } from './payment.js'

  let dbs = $state(null)
  let articles = $state([])
  const categories = $derived([...new Set(articles.map((a) => a.category))])
  let error = $state('')
  let message = $state('')
  let erasing = $state(false)

  const emptyArticle = () => ({ label: '', category: '', price: '', active: true })
  let form = $state(emptyArticle())

  async function attempt(action) {
    error = ''
    message = ''
    try {
      await action()
    } catch (err) {
      error = err.message
    }
  }

  // The password is remembered on this device until "Se déconnecter"
  const STORAGE_KEY = 'managerPassword'

  async function open(password) {
    await checkPassword('manager', password)
    dbs = { catalogue: remote('catalogue', 'manager', password), sales: remote('sales', 'manager', password) }
    articles = await listArticles(dbs.catalogue)
    localStorage.setItem(STORAGE_KEY, password)
  }

  const logIn = (e) =>
    attempt(() => {
      e.preventDefault()
      return open(new FormData(e.currentTarget).get('password'))
    })

  function logOut() {
    localStorage.removeItem(STORAGE_KEY)
    dbs = null
    articles = []
  }

  const savedPassword = localStorage.getItem(STORAGE_KEY)
  if (savedPassword) attempt(() => open(savedPassword))

  const edit = (article) => (form = { ...article, price: formatCents(article.price) })

  const save = (e) =>
    attempt(async () => {
      e.preventDefault()
      const price = parseCents(form.price)
      if (!price) throw new Error('Prix invalide.')
      await dbs.catalogue.put({
        ...$state.snapshot(form),
        _id: form._id ?? `article:${Date.now()}`,
        price,
        updatedAt: new Date().toISOString(),
      })
      form = emptyArticle()
      articles = await listArticles(dbs.catalogue)
    })

  // Safe for past sales: each sale keeps its own copy of the label and price
  const removeArticle = () =>
    attempt(async () => {
      await dbs.catalogue.remove(form._id, form._rev)
      form = emptyArticle()
      articles = await listArticles(dbs.catalogue)
    })

  const allSales = () => dbs.sales.allDocs({ include_docs: true, startkey: '0', endkey: '9￿' })

  const exportCsv = () =>
    attempt(async () => {
      const { rows } = await allSales()
      const lines = rows.map(({ doc: sale }) => [
        formatReference(sale._id), sale.createdAt, sale.device, METHOD_LABELS[sale.method], formatCents(sale.total), summary(sale.lines),
      ])
      const csv = [['communication', 'date', 'appareil', 'mode', 'montant', 'articles'], ...lines]
        .map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';'))
        .join('\n')
      const link = document.createElement('a')
      link.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }))
      link.download = `ventes-${new Date().toISOString().slice(0, 16).replace(':', 'h')}.csv`
      link.click()
    })

  // Server only: each device keeps its local sales and its numbering
  const eraseSales = () =>
    attempt(async () => {
      erasing = true
      try {
        await deleteAllSales()
      } finally {
        erasing = false
      }
    })

  async function deleteAllSales() {
    const { rows } = await allSales()
    const results = await dbs.sales.bulkDocs(rows.map((row) => ({ _id: row.id, _rev: row.value.rev, _deleted: true })))
    const failed = results.filter((result) => result.error).length
    if (failed) throw new Error(`${failed} vente(s) n'ont pas pu être supprimées.`)
    message = `${results.length} vente(s) supprimée(s).`
  }
</script>

<h1>Gestion</h1>
{#if error}<p class="c-error">{error}</p>{/if}

{#if !dbs}
  <form class="o-row" onsubmit={logIn}>
    <input name="password" type="password" placeholder="Mot de passe gestion" required autocomplete="current-password" />
    <button>Se connecter</button>
  </form>
{:else}
  <p><button onclick={logOut}>Se déconnecter</button></p>
  <h2>Articles</h2>
  <div class="u-scroll-x">
    <table>
      <thead><tr><th>Libellé</th><th class="u-text-right">Prix</th><th>En vente</th><th></th></tr></thead>
      {#each categories as category}
        <tbody>
          <tr><th colspan="4" class="c-category">{category}</th></tr>
          {#each articles.filter((a) => a.category === category) as article (article._id)}
            <tr>
              <td>{article.label}</td>
              <td class="u-text-right">{euros(article.price)}</td>
              <td>{article.active ? 'oui' : 'non'}</td>
              <td><button onclick={() => edit(article)}>Modifier</button></td>
            </tr>
          {/each}
        </tbody>
      {/each}
    </table>
  </div>

  <h2>{form._id ? `Modifier « ${form.label} »` : 'Nouvel article'}</h2>
  <form onsubmit={save}>
    <label>Catégorie <input required list="categories" bind:value={form.category} placeholder="Boissons" /></label>
    <datalist id="categories">
      {#each categories as category}<option value={category}></option>{/each}
    </datalist>
    <label>Libellé <input required bind:value={form.label} placeholder="Vin chaud" /></label>
    <label>Prix <input required inputmode="decimal" bind:value={form.price} placeholder="3,50" /></label>
    <label><input type="checkbox" bind:checked={form.active} /> En vente (décocher en cas de rupture)</label>
    <p class="o-row">
      <button class="c-primary">Enregistrer</button>
      {#if form._id}<button type="button" onclick={() => (form = emptyArticle())}>Annuler</button>{/if}
    </p>
    {#if form._id}
      <details>
        <summary>Supprimer cet article</summary>
        <p>L'article disparaît de toutes les caisses. Les ventes déjà faites ne changent pas.</p>
        <button type="button" class="c-danger" onclick={removeArticle}>Confirmer la suppression</button>
      </details>
    {/if}
  </form>

  <h2>Ventes</h2>
  <p>Export pour le rapprochement avec l'extrait bancaire (communication structurée).</p>
  <button onclick={exportCsv}>Télécharger le CSV</button>
  <details>
    <summary>Supprimer l'historique des ventes</summary>
    <p>Toutes les ventes sont effacées du serveur, définitivement.</p>
    <button class="c-danger" disabled={erasing} onclick={eraseSales}>Confirmer la suppression</button>
  </details>
  {#if message}<p>{message}</p>{/if}
{/if}
