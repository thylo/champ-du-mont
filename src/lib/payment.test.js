import { expect, test } from 'vitest'
import { epc, euros, formatCents, formatReference, parseCents, structuredReference, total } from './payment.js'

test('structuredReference: real structured communications', () => {
  expect(formatReference(structuredReference(10, 8068171))).toBe('+++010/8068/17183+++')
  expect(formatReference(structuredReference(90, 9337554))).toBe('+++090/9337/55493+++')
})

test('structuredReference: remainder 0 → check digits 97', () => {
  expect(structuredReference(0, 97)).toBe('000000009797')
})

test('structuredReference: rejects a counter that is too large', () => {
  expect(() => structuredReference(1, 10_000_000)).toThrow()
})

test('parseCents: free input', () => {
  expect(parseCents('12,5')).toBe(1250)
  expect(parseCents(' 3 ')).toBe(300)
  expect(parseCents('0.05')).toBe(5)
  expect(parseCents('1,234')).toBe(null)
  expect(parseCents('abc')).toBe(null)
})

test('formatCents', () => {
  expect(formatCents(350)).toBe('3,50')
})

test('euros and total', () => {
  expect(euros(1250)).toMatch(/^12,50\s€$/)
  expect(total([{ price: 300, quantity: 2 }, { price: 150, quantity: 1 }])).toBe(750)
})

const beneficiary = { name: 'Champ du Mont', iban: 'BE68539007547034' }

test('epc: reference in the structured field', () => {
  expect(epc(1250, '010806817183', { ...beneficiary, referenceField: 'structured' })).toBe(
    'BCD\n002\n1\nSCT\n\nChamp du Mont\nBE68539007547034\nEUR12.50\n\n010806817183',
  )
})

test('epc: reference in the free text field', () => {
  expect(epc(500, '010806817183', { ...beneficiary, referenceField: 'free' })).toBe(
    'BCD\n002\n1\nSCT\n\nChamp du Mont\nBE68539007547034\nEUR5.00\n\n\n+++010/8068/17183+++',
  )
})
