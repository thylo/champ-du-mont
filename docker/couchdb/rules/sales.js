function (doc, oldDoc, userCtx) {
  var roles = userCtx.roles;
  if (roles.indexOf('_admin') !== -1) return;
  // Managers may erase the sales history (never devices: their numbers would be reused)
  if (doc._deleted && roles.indexOf('manager') !== -1 && /^\d{12}$/.test(doc._id)) return;
  if (oldDoc || doc._deleted) throw({ forbidden: 'Une vente ne peut pas être modifiée.' });

  var id = doc._id;
  if (/^device:\d{3}$/.test(id)) return;
  if (!/^\d{12}$/.test(id) || (Number(id.slice(0, 10)) % 97 || 97) !== Number(id.slice(10))) {
    throw({ forbidden: 'Communication structurée invalide.' });
  }
  if (doc.method !== 'transfer' && doc.method !== 'cash') throw({ forbidden: 'Mode de paiement invalide.' });
  if (!(doc.total > 0) || doc.total % 1 !== 0) throw({ forbidden: 'Montant invalide (centimes > 0).' });
}
