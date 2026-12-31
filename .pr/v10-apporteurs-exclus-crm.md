# Apporteurs à ne pas démarcher : leur SIREN part au CRM

Le CRM ne doit jamais démarcher un apporteur d'affaires. Le worker envoie désormais au CRM le SIREN de tous les apporteurs, par le canal « ne pas démarcher » qui existe déjà. Rien n'est allumé par cette PR.

## Ce qui change

- Nouveau réglage `CRM_SYNC_RESEAU_APPORTEURS_EXCLUS_ENABLED`, éteint par défaut. Il ne dépend que de `CRM_SYNC_ENABLED` : il est indépendant de `CRM_SYNC_RESEAU_ENABLED` et de `CRM_SYNC_RESEAU_ABSTENTION_ENABLED`. Il est au registre de la console (« Apporteurs à ne pas démarcher : envoi au CRM », envois, worker) et dans `.env.example`.
- Lecture de tous les apporteurs, quel que soit leur statut, par pages de 500, avec trois colonnes seulement. Sont écartés les dossiers d'essai et les fiches effacées. Un SIREN à 9 chiffres donne une ligne sans `fin_le`. Un même SIREN deux fois donne une ligne.
- Un seul corps commun avec les abstentions existantes. Pour une même clé, la ligne sans fin l'emporte sur une fin et sur une levée.
- Les deux réglages éteints : aucune lecture, aucun appel. Ancien réglage seul : corps identique à l'actuel. Nouveau réglage seul : seules les lignes d'apporteurs partent.
- Empreinte Redis, lots, délais, signature et gestion des refus : inchangés. Un 422 sur un lot ne fait pas perdre les autres. Une lecture en échec n'envoie rien.
- Le worker n'a pas de sortie anticipée : seul le drapeau maître le garde. `balayerTransmissionsReseau` garde ses conditions.
- Journal du worker, en nombres seulement, à chaque envoi : lus, lignes envoyées, sans SIREN, SIREN mal formé, essais écartés, effacés écartés, « recues » du CRM. Lus = envoyées + sans SIREN + mal formé + essais + effacés. Aucun SIREN ni identifiant n'y figure.
- Interface de la console : une ligne d'« autres réglages » peut porter un risque et un conteneur.

## Joué

- Essais unitaires neufs (`reseau-apporteurs-exclus.spec.ts`), vus rouges avant le code, puis verts : statuts, essai et effacé, SIREN absent ou mal formé, doublon, priorité de la ligne sans fin, quatre combinaisons, lecture en échec, 422, comptage.
- Tous les essais de `src/server/crm-sync` et de la console des interrupteurs, et les essais `tests/unit/ci` qui citent `CRM_SYNC_`, `env.ts` ou le registre. Les gardes statiques « le dossier client ne part pas au CRM » ont été mises à jour pour la nouvelle lecture (trois colonnes).
- Typecheck complet (vert, avec 13 Go de mémoire pour `tsc`), Prettier et ESLint sur les fichiers touchés.

## Non joué, à savoir

- **Essai PostgreSQL** (`tests/integration/apporteurs/crm-apporteurs-exclus-postgres.spec.ts`) : écrit, mais pas lancé, car aucune base n'était disponible ici.
- **Un essai CI reste rouge** : `coolify-drapeaux-apporteurs-reglages-2.spec.ts` exige que chaque réglage du registre soit lisible par `.github/workflows/coolify-lire-drapeaux.yml`. La consigne interdit de toucher à `.github/`. Il faut un lot à part : ajouter le réglage à `coolify-lire-drapeaux.yml` et à `coolify-drapeau.yml` (worker seulement, comme son voisin).
- Pas de lien avec `pnpm-lock.yaml` : aucune dépendance changée.
