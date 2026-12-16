> ⚠️ **MIGRATION PRISMA (additive, idempotente)** : `20261202090000_refus_reecriture` crée UNE table neuve `refus_reecriture` (`CREATE TABLE/INDEX IF NOT EXISTS`). Aucune clé étrangère, aucune colonne ajoutée ailleurs, aucun DROP. Les lecteurs tolèrent la table absente (P2021), donc app et worker restent compatibles pendant la fenêtre de mise en ligne.

# Console : « Refusés à valider » (réécritures d'articles)

## Ce que fait la PR

- Quand une réécriture est refusée, on garde **texte avant, texte après, raison** :
  - `maj-articles` : contrôle de contenu, doctrine-check, ou refus à l'écriture (porte qualité, conformité, faits, verrou ; `enregistrer` ne dit pas lequel, la raison l'indique en clair) ;
  - file des cas : contrôle des démarches concrètes, ou refus à l'écriture.
- La liste s'affiche dans la page console **existante** « Équipe éditoriale » (section « Refusés à valider », même style, `<details>` repliés : pas de JS en plus, pas de nouvelle page, pas de page de comptage).
- **Valider** : publie le nouveau texte par `ecrireCorpsJournalise` (l'ancien corps reste au journal SEO, `decidePar` = l'administrateur). Refus sans rien écrire si le texte publié a changé depuis le refus ou si le verrou de 28 jours s'applique.
- **Rejeter** : garde l'ancien texte, la file ne retente plus.
- Actions serveur : `requireAdminWriteRateLimited`, id validé en UUID, décision réservée atomiquement (deux clics n'écrivent qu'une fois).

## Points à connaître

- Un article qui a une ligne (à valider, validée ou rejetée) **ne revient plus dans la file**. Avant, un refus pouvait être retenté jusqu'à 3 fois ; désormais le premier refus consigné arrête les essais en attendant un humain. À dire si ce n'est pas voulu.
- Valider publie un texte que les contrôles ont refusé : c'est la décision humaine voulue, elle contourne la porte qualité par construction.
- La consignation est facultative et sans effet sur le résultat de la file (une panne est avalée).
- **Aucun drapeau modifié** : `MAJ_ARTICLES_ACTIVE` et `CAS_REECRITURE_ACTIVE` restent éteints par défaut ; éteintes, les files sortent avant toute lecture (inchangé).
- Annotation `rgpd: technique` posée sur le modèle (garde `les-tables-du-dossier-client-suivent-la-personne`).
- Web Vitals : section serveur-rendue, pas de dépendance ajoutée ; pas de mesure faite.
- Après fusion : la migration passe par l'entrypoint de l'app ; vérifier `migrate status` (cf. AGENTS.md).

## Vérifications

- `pnpm vitest run` : fichiers `quality/__tests__/file-*`, `refus-reecriture*`, et 9 gardes `tests/unit/ci` liées aux migrations : verts.
- `pnpm typecheck` (avec `NODE_OPTIONS=--max-old-space-size=8192`, le tas par défaut saturait) : vert. `eslint` : 0 erreur ; Prettier appliqué.
- Pas de changement de branche avec lockfile différent : `pnpm-lock.yaml` inchangé.
