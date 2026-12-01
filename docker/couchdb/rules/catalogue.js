function (doc, oldDoc, userCtx) {
  var roles = userCtx.roles;
  if (roles.indexOf('_admin') === -1 && roles.indexOf('manager') === -1) {
    throw({ forbidden: 'Le catalogue est réservé à la gestion.' });
  }
}
