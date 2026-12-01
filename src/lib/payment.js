// Pure logic: amounts in cents, Belgian structured communication, EPC QR code.

const env = import.meta.env

/** Transfer beneficiary, set at build time (.env). */
export const beneficiary = {
  name: env.VITE_BENEFICIARY ?? '',
  iban: (env.VITE_IBAN ?? '').replace(/\s/g, '').toUpperCase(),
  referenceField: env.VITE_REFERENCE_FIELD ?? 'structured',
}

/** Labels shown to users for each payment method. */
export const METHOD_LABELS = { transfer: 'virement', cash: 'liquide' }

export const sum = (items, value) => items.reduce((acc, item) => acc + value(item), 0)
export const total = (lines) => sum(lines, (line) => line.price * line.quantity)
export const summary = (lines) => lines.map((line) => `${line.quantity}× ${line.label}`).join(', ')

const currency = new Intl.NumberFormat('fr-BE', { style: 'currency', currency: 'EUR' })
export const euros = (cents) => currency.format(cents / 100)

/** "12,5" → 1250. null when the input is not an amount. */
export function parseCents(input) {
  const match = String(input).trim().replace(',', '.').match(/^(\d+)(?:\.(\d{1,2}))?$/)
  return match ? Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')) : null
}

/** Cents → "3,50", for editing in a form. */
export const formatCents = (cents) => (cents / 100).toFixed(2).replace('.', ',')

/** Structured communication: device (3 digits) + counter (7) + modulo 97 check digits (97 when 0). */
export function structuredReference(device, counter) {
  const base = String(device).padStart(3, '0') + String(counter).padStart(7, '0')
  if (base.length !== 10) throw new Error(`Device ${device} or counter ${counter} out of range`)
  return base + String(Number(base) % 97 || 97).padStart(2, '0')
}

/** "010806817183" → "+++010/8068/17183+++" */
export const formatReference = (id) => `+++${id.slice(0, 3)}/${id.slice(3, 7)}/${id.slice(7)}+++`

/** EPC QR code payload (version 002, no BIC). */
export function epc(cents, id, { name, iban, referenceField } = beneficiary) {
  const reference = referenceField === 'free' ? ['', formatReference(id)] : [id]
  return ['BCD', '002', '1', 'SCT', '', name, iban, `EUR${(cents / 100).toFixed(2)}`, '', ...reference].join('\n')
}
