#!/bin/sh
# Sauvegarde JSON des bases. Usage : ./scripts/sauvegarde.sh https://caisse.exemple.be/db admin mot-de-passe
set -eu
dossier="sauvegardes/$(date +%Y-%m-%d_%H%M)"
mkdir -p "$dossier"
# « ventes » : ancienne base, tant qu'elle n'a pas été supprimée après la migration
for base in catalogue sales ventes; do
  curl -fsS -u "$2:$3" "$1/$base/_all_docs?include_docs=true" -o "$dossier/$base.json" \
    || { echo "$base : absente"; rm -f "$dossier/$base.json"; }
done
echo "Sauvegardé dans $dossier"
