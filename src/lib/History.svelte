<script>
  import { sales } from './db.svelte.js'
  import { METHOD_LABELS, euros, formatReference, sum, summary } from './payment.js'

  let list = $state([])
  sales.allDocs({ include_docs: true, descending: true }).then((result) => (list = result.rows.map((row) => row.doc)))

  const totalFor = (method) => euros(sum(list.filter((sale) => sale.method === method), (sale) => sale.total))
  const formatTime = (iso) => new Date(iso).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' })
</script>

<h1>Ventes de cet appareil</h1>
<p>Virement : <strong>{totalFor('transfer')}</strong> · Liquide : <strong>{totalFor('cash')}</strong></p>

<div class="u-scroll-x">
  <table>
    <thead>
      <tr><th>Heure</th><th>Mode</th><th class="u-text-right">Montant</th><th>Articles</th><th>Communication</th></tr>
    </thead>
    <tbody>
      {#each list as sale (sale._id)}
        <tr>
          <td>{formatTime(sale.createdAt)}</td>
          <td>{METHOD_LABELS[sale.method]}</td>
          <td class="u-text-right">{euros(sale.total)}</td>
          <td>{summary(sale.lines)}</td>
          <td>{formatReference(sale._id)}</td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>
