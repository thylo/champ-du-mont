<script>
  import { store, newSale, saveSale } from './db.svelte.js'
  import { euros, parseCents, total } from './payment.js'

  const articles = $derived(store.articles.filter((a) => a.active))
  const categories = $derived([...new Set(articles.map((a) => a.category))])

  let customAmount = $state('')
  let message = $state('')
  let busy = $state(false)

  function addToCart(label, price) {
    message = ''
    const line = store.cart.find((l) => l.label === label && l.price === price)
    if (line) line.quantity++
    else store.cart.push({ label, price, quantity: 1 })
  }

  function removeFromCart(line) {
    if (--line.quantity === 0) store.cart.splice(store.cart.indexOf(line), 1)
  }

  function addCustomAmount(e) {
    e.preventDefault()
    const price = parseCents(customAmount)
    if (!price) return (message = 'Montant invalide.')
    addToCart('Montant libre', price)
    customAmount = ''
  }

  async function pay(method) {
    busy = true
    try {
      const sale = await newSale(store.cart, method)
      if (method === 'transfer') {
        store.pendingSale = sale
        location.hash = '#/payment'
      } else {
        await saveSale(sale)
        store.cart = []
        message = `Vente en liquide enregistrée : ${euros(sale.total)}.`
      }
    } catch (err) {
      message = `Vente non enregistrée : ${err.message}`
    } finally {
      busy = false
    }
  }
</script>

{#each categories as category}
  <h2>{category}</h2>
  <ul class="c-articles">
    {#each articles.filter((a) => a.category === category) as article (article._id)}
      <li><button onclick={() => addToCart(article.label, article.price)}>{article.label} · {euros(article.price)}</button></li>
    {/each}
  </ul>
{:else}
  <p>Aucun article. Le catalogue arrive à la première synchronisation.</p>
{/each}

<form class="o-row" onsubmit={addCustomAmount}>
  <input inputmode="decimal" placeholder="Montant libre, ex. 4,50" bind:value={customAmount} />
  <button>Ajouter</button>
</form>

<h2>Panier</h2>
{#if store.cart.length}
  <table>
    <tbody>
      {#each store.cart as line}
        <tr>
          <td>{line.quantity} × {line.label}</td>
          <td class="u-text-right">{euros(line.price * line.quantity)}</td>
          <td class="u-text-right"><button onclick={() => removeFromCart(line)}>Retirer</button></td>
        </tr>
      {/each}
    </tbody>
  </table>
{:else}
  <p>Vide.</p>
{/if}

<p class="c-total">Total : {euros(total(store.cart))}</p>
{#if message}<p>{message}</p>{/if}

<p class="o-row">
  <button class="c-primary" disabled={busy || !store.cart.length} onclick={() => pay('transfer')}>Payer par virement</button>
  <button disabled={busy || !store.cart.length} onclick={() => pay('cash')}>Payé en liquide</button>
</p>
