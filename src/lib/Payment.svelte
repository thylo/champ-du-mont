<script>
  import { renderSVG } from 'uqr'
  import { store, saveSale } from './db.svelte.js'
  import { beneficiary, epc, euros, formatReference } from './payment.js'

  const sale = store.pendingSale
  if (!sale) location.hash = '#/checkout'

  let busy = $state(false)
  let error = $state('')

  async function confirmPaid() {
    busy = true
    try {
      await saveSale(sale)
      store.cart = []
      close()
    } catch (err) {
      // Do not cancel: the customer may already have paid with this reference
      error = `Vente non enregistrée : ${err.message}. Réessayez.`
    } finally {
      busy = false
    }
  }

  function close() {
    store.pendingSale = null
    location.hash = '#/checkout'
  }
</script>

{#if sale}
  <p class="c-total">{euros(sale.total)}</p>
  <div class="c-qr">{@html renderSVG(epc(sale.total, sale._id), { ecc: 'M', border: 2 })}</div>
  <p><strong>Scannez avec l'app de votre banque</strong>, pas avec l'appareil photo.</p>
  <p>
    Bénéficiaire : {beneficiary.name}<br />
    IBAN : {beneficiary.iban}<br />
    Communication : {formatReference(sale._id)}
  </p>
  {#if error}<p class="c-error">{error}</p>{/if}
  <p class="o-row">
    <button class="c-primary" disabled={busy} onclick={confirmPaid}>Le client a payé</button>
    <button onclick={close}>Annuler</button>
  </p>
{/if}
