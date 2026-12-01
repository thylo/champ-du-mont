// One-off migration from the original French data model.
// Delete this file (and its two calls) once the server and every phone have been migrated.

const METHODS = { virement: 'transfer', liquide: 'cash' }

export const convertArticle = ({ libelle, categorie, prix, actif, maj, ...rest }) => ({
  ...rest,
  label: libelle,
  category: categorie,
  price: prix,
  active: actif,
  updatedAt: maj,
})

// Sales and devices move to a new database: their revision is dropped
export const convertSale = ({ _rev, appareil, mode, lignes, creeLe, ...rest }) => ({
  ...rest,
  device: appareil,
  method: METHODS[mode],
  lines: lignes.map(({ libelle, prix, qte }) => ({ label: libelle, price: prix, quantity: qte })),
  createdAt: creeLe,
})

export const convertDevice = ({ _id, nom, creeLe }) => ({
  _id: _id.replace('appareil:', 'device:'),
  name: nom,
  createdAt: creeLe,
})

/** Throws when a write failed, except for conflicts (document already migrated). */
function assertSaved(results) {
  const failed = results.filter((r) => r.error && (r.name ?? r.error) !== 'conflict')
  if (failed.length) throw new Error(`Migration : ${failed.length} document(s) refusé(s) (${failed[0].reason ?? failed[0].message}).`)
}

async function putLocal(db, doc) {
  const existing = await db.get(doc._id).catch(() => null)
  return db.put(existing ? { ...doc, _rev: existing._rev } : doc)
}

/**
 * Phone: moves the local "ventes" database to "sales". Needs the network once.
 * Sales already on the server are copied with the server revision, so replication never sends them twice.
 */
export async function migrateDevice(sales, remote, openLocal) {
  if (await sales.get('_local/device').catch(() => null)) return
  const legacy = openLocal('ventes')
  const config = await legacy.get('_local/appareil').catch(() => null)
  if (!config) return

  const server = remote('sales', 'volunteer', config.motDePasse)
  const { rows } = await legacy.allDocs({ include_docs: true })
  if (rows.length) {
    const { rows: found } = await server.allDocs({ keys: rows.map((r) => r.id), include_docs: true })
    assertSaved(await sales.bulkDocs(found.filter((r) => r.doc).map((r) => r.doc), { new_edits: false }))
    // Deleted on the server (history erased): not found but marked deleted, so they stay deleted
    const unsent = rows.filter((_, i) => found[i].error === 'not_found').map((r) => convertSale(r.doc))
    assertSaved(await sales.bulkDocs(unsent))
  }

  // Keeps the device number taken on the server, even before the server itself is migrated
  const device = { _id: `device:${String(config.numero).padStart(3, '0')}`, name: config.nom, createdAt: new Date().toISOString() }
  assertSaved([await server.put(device).catch((err) => err)])

  const counter = await legacy.get('_local/compteur').catch(() => ({ valeur: 0 }))
  await putLocal(sales, { _id: '_local/counter', value: counter.valeur })
  await putLocal(sales, { _id: '_local/device', number: config.numero, name: config.nom, password: config.motDePasse })
}

/** Server: converts the catalogue in place and copies the "ventes" database into "sales". */
export async function migrateServer(catalogue, sales, legacySales) {
  if (await sales.get('_local/migrated').catch(() => null)) return

  const { rows: articles } = await catalogue.allDocs({ include_docs: true, startkey: 'article:', endkey: 'article:￿' })
  const legacyArticles = articles.map((r) => r.doc).filter((doc) => 'libelle' in doc)
  if (legacyArticles.length) assertSaved(await catalogue.bulkDocs(legacyArticles.map(convertArticle)))

  const { rows } = await legacySales
    .allDocs({ include_docs: true })
    .catch((err) => (err.status === 404 ? { rows: [] } : Promise.reject(err)))
  const docs = rows
    .filter((r) => !r.id.startsWith('_design/'))
    .map((r) => (r.id.startsWith('appareil:') ? convertDevice(r.doc) : convertSale(r.doc)))
  if (docs.length) assertSaved(await sales.bulkDocs(docs))

  await sales.put({ _id: '_local/migrated', at: new Date().toISOString() })
}
