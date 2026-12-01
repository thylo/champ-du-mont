import { expect, test } from 'vitest'
import { convertArticle, convertDevice, convertSale } from './migration.js'

test('convertArticle keeps id and revision', () => {
  const legacy = { _id: 'article:1', _rev: '1-a', libelle: 'Vin chaud', categorie: 'Boissons', prix: 350, actif: true, maj: '2026-11-30' }
  expect(convertArticle(legacy)).toEqual({
    _id: 'article:1', _rev: '1-a', label: 'Vin chaud', category: 'Boissons', price: 350, active: true, updatedAt: '2026-11-30',
  })
})

test('convertSale drops the revision and translates the method', () => {
  const legacy = {
    _id: '010806817183', _rev: '1-a', appareil: 'Bar gauche', mode: 'virement', total: 700,
    lignes: [{ libelle: 'Vin chaud', prix: 350, qte: 2 }], creeLe: '2026-11-30T18:00:00Z',
  }
  expect(convertSale(legacy)).toEqual({
    _id: '010806817183', device: 'Bar gauche', method: 'transfer', total: 700,
    lines: [{ label: 'Vin chaud', price: 350, quantity: 2 }], createdAt: '2026-11-30T18:00:00Z',
  })
  expect(convertSale({ ...legacy, mode: 'liquide' }).method).toBe('cash')
})

test('convertDevice renames the id prefix', () => {
  expect(convertDevice({ _id: 'appareil:007', _rev: '1-a', nom: 'Bar', creeLe: '2026-11-01' })).toEqual({
    _id: 'device:007', name: 'Bar', createdAt: '2026-11-01',
  })
})
