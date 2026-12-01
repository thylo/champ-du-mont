import PouchDB from 'pouchdb-browser'
import { migrateDevice } from './migration.js'
import { structuredReference, total } from './payment.js'

/** Local databases (IndexedDB): the checkout works without network. */
export const catalogue = new PouchDB('catalogue')
export const sales = new PouchDB('sales')

export const store = $state({
  device: undefined, // undefined: loading · null: phone not set up yet
  articles: [],
  syncStatus: 'Hors ligne',
  cart: [],
  pendingSale: null, // transfer sale waiting for payment
  rejectedCount: 0, // sales rejected by the server (never sent again)
  passwordRejected: false, // the volunteer password changed on the server
  startError: '',
})

// Never send cookies: CouchDB prefers a session cookie (e.g. Fauxton) over basic auth
const withoutCookies = { credentials: 'omit' }

/** CouchDB database, through the same-origin /db proxy. */
export const remote = (name, username, password) =>
  new PouchDB(`${location.origin}/db/${name}`, {
    skip_setup: true,
    auth: { username, password },
    fetch: (url, options) => PouchDB.fetch(url, { ...options, ...withoutCookies }),
  })

/** Checks a password: the user must have the role of the same name. */
export async function checkPassword(username, password) {
  // UTF-8 encoding like PouchDB and CouchDB (otherwise accented characters fail)
  const token = btoa(unescape(encodeURIComponent(`${username}:${password}`)))
  let session
  try {
    const response = await fetch('/db/_session', { ...withoutCookies, headers: { Authorization: `Basic ${token}` } })
    session = await response.json()
  } catch {
    throw new Error('Serveur injoignable : vérifiez le réseau.')
  }
  if (!session.userCtx?.roles.includes(username)) throw new Error('Mot de passe incorrect.')
}

export async function listArticles(db) {
  const { rows } = await db.allDocs({ include_docs: true, startkey: 'article:', endkey: 'article:￿' })
  return rows
    .map((row) => row.doc)
    .sort((a, b) => a.category.localeCompare(b.category) || a.label.localeCompare(b.label))
}

/** Number following the highest device already set up. */
async function nextDeviceNumber(db) {
  const { rows } = await db.allDocs({ startkey: 'device:￿', endkey: 'device:', descending: true, limit: 1 })
  return rows.length ? Number(rows[0].id.slice('device:'.length)) + 1 : 1
}

/**
 * Registers the device on the server under the first free number (the first 3 digits of
 * structured communications). A number already taken is rejected (409): try the next one.
 */
export async function setUpDevice(name, password) {
  await checkPassword('volunteer', password)
  const db = remote('sales', 'volunteer', password)
  let number = await nextDeviceNumber(db)
  for (;;) {
    try {
      await db.put({ _id: `device:${String(number).padStart(3, '0')}`, name, createdAt: new Date().toISOString() })
      break
    } catch (err) {
      if (err.status !== 409) throw err
      number++
    }
  }
  await sales.put({ _id: '_local/device', number, name, password })
  await start()
}

export async function start() {
  try {
    await migrateDevice(sales, remote, (name) => new PouchDB(name))
  } catch (err) {
    store.startError = `Mise à jour des données impossible (${err.message}). Connectez le téléphone au réseau puis relancez l'app.`
    return
  }
  const device = await sales.get('_local/device').catch(() => null)
  store.device = device && { number: device.number, name: device.name }
  if (!device) return

  // Ask the browser never to evict sales that have not been sent yet
  navigator.storage?.persist?.()

  const load = async () => (store.articles = await listArticles(catalogue))
  load()
  catalogue.changes({ since: 'now', live: true }).on('change', load)

  sync(device.password)
}

let replications = []

function sync(password) {
  replications.forEach((replication) => replication.cancel())
  const options = { live: true, retry: true }
  replications = [
    catalogue.replicate.from(remote('catalogue', 'volunteer', password), options),
    sales.replicate.to(remote('sales', 'volunteer', password), options),
  ]
  store.passwordRejected = false
  replications.forEach(track)
}

/** After the volunteer password changed on the server. */
export async function changePassword(password) {
  await checkPassword('volunteer', password)
  await sales.put({ ...(await sales.get('_local/device')), password })
  sync(password)
}

const time = () => new Date().toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' })

function track(replication) {
  const unauthorized = (err) => {
    if (err?.status === 401) store.passwordRejected = true
    return err
  }
  replication
    .on('active', () => (store.syncStatus = 'Synchronisation…'))
    .on('paused', (err) => (store.syncStatus = unauthorized(err) ? 'Hors ligne' : `Synchronisé à ${time()}`))
    .on('denied', () => store.rejectedCount++)
    .on('error', (err) => (store.syncStatus = `Erreur : ${unauthorized(err).message}`))
}

// Sales are created one at a time so a double tap never gets the same number twice
let queue = Promise.resolve()

async function nextCounter() {
  const counter = await sales.get('_local/counter').catch(() => ({ _id: '_local/counter', value: 0 }))
  counter.value++
  await sales.put(counter)
  return counter.value
}

/** Prepares a sale with a unique structured communication. It is not saved yet. */
export async function newSale(lines, method) {
  queue = queue.catch(() => {}).then(nextCounter)
  const counter = await queue
  return {
    _id: structuredReference(store.device.number, counter),
    device: store.device.name,
    method,
    total: total(lines),
    lines: $state.snapshot(lines),
    createdAt: new Date().toISOString(),
  }
}

export const saveSale = (sale) => sales.put($state.snapshot(sale))
