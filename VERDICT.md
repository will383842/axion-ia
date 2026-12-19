BON AVEC RÉSERVES

# Relecture données et mise en ligne — PR #4042 (tête relue : 06e62b1f2d1b1e1295eeaede72c8e5c79415401d)

Base : main 701d84751e. Postgres 16.15 jetable, `team_member_demandes` à 1 000 000 de lignes (un tiers sans siret, 2 % en régime `garde`), `apporteur_affectations_forcees` à 200 000 lignes. Les deux tables sont reconstruites à la main depuis `schema.prisma` de main (pas les 430 migrations). `prisma` n'est pas installé dans cette session : `prisma migrate diff` n'a pas été lancé.

## Constats

### R1 (réserve) — même préfixe d'horodatage que deux PR ouvertes
`20261218100000` est aussi pris par #4046 (`contacts_collaborateurs_preaudit`) et #4050 (`emails_manuels_projet`). Prisma ordonne par nom complet, donc l'ordre est stable : contacts… < demandes_appel_reel < emails…. J'ai lu le SQL des deux autres et de #4056 et #4062 : aucun ne touche `team_member_demandes`, `apporteur_affectations_forcees` ni `team_member_demande_appels`. Il n'y a donc pas de conflit logique, seulement une coïncidence. Suggestion : décaler à `20261218100100` pour que l'ordre ne tienne pas à l'alphabet.

### R2 (réserve) — verrou exclusif tenu pendant toute la migration
Toutes les instructions sont dans une seule transaction (Prisma). Relevé de `pg_locks` avant COMMIT : `AccessExclusiveLock` sur `team_member_demandes`, pris par le premier ALTER TABLE et gardé jusqu'au COMMIT. Les lectures et les écritures sont donc bloquées pendant les trois CREATE INDEX non CONCURRENTLY.
- Durée mesurée sur 1 M de lignes : index partiel sur siret 56 ms, index (appel_etat, appel_jusqu_at) 66 ms, index `demande_id` sur `apporteur_affectations_forcees` (200 k lignes) 15 ms. Total ≈ 0,3 s.
- Les 11 `ADD COLUMN` nullables sans défaut coûtent chacun moins de 0,15 ms : pas de réécriture de table.
- Acceptable à cette volumétrie. Il faut surveiller `lock_timeout` si le trafic est fort au moment du déploiement.

### R3 (réserve, code et non base) — l'index partiel ne protège que ce que le code écrit
- `appel_etat` est un VARCHAR libre. `'Option'` (casse différente) ou un siret de 13 chiffres (le CHAR(14) le complète par un espace) passent l'index. Le code doit normaliser avant d'écrire.
- Une option échue garde la place tant que `appel_etat` reste `option` ou `essai`. C'est documenté dans le schéma.
- Les lignes sans siret ne sont pas couvertes : voulu et noté dans la migration.

### R4 (information) — le retour arrière est sûr mais ne se rejoue pas à volonté
- Le garde refuse si le journal est non vide (essai : 5 lignes, refus avec message clair) ou si une demande a `appel_etat` ou `regime = 'appel_v4'`.
- Journal vide : la table passe dans le schéma `retrait`. Un second rollback est un no-op avec NOTICE.
- Si on rejoue ensuite `migration.sql` (c'est son `IF NOT EXISTS` qui le permet), une nouvelle table `public.team_member_demande_appels` coexiste avec `retrait.…`. Un nouveau rollback s'y heurterait, ce que le fichier signale.
- Le retour arrière sans droit de propriétaire n'a pas été validé : mon essai avec un rôle limité n'était pas concluant (je n'avais changé le propriétaire que d'une table).

## Vérifié sans problème
- **Migration sur données** : réussie, sans perte. Rejouée deux fois de suite, elle est idempotente (NOTICE `already exists`).
- **Ancien code (main) sur le nouveau schéma** : INSERT, UPDATE et SELECT sur `team_member_demandes`, et INSERT sur `apporteur_affectations_forcees`, passent. Les 11 colonnes sont nullables et sans défaut.
- **Unicité partielle par siret** :
  - Une deuxième option, ou un essai sur un siret déjà en option, est refusé.
  - Deux lignes à siret NULL en `option` / `essai` sont acceptées.
  - Plusieurs lignes `termine` ou `NULL` sur le même siret sont acceptées.
- **Envois simultanés** :
  - 6 insertions parallèles avec la même `cle_envoi` : 1 ligne créée, 5 refus par `…demande_id_cle_envoi_key`.
  - 3 insertions avec `cle_envoi` NULL : toutes acceptées.
  - 3 remplacements parallèles du même `remplace_id` : 1 seul passe.
  - 4 options simultanées sur un même siret : 1 seule passe.
- **Concordance** : les 11 colonnes et les noms `@map` de `schema.prisma` correspondent à `migration.sql`. L'index `@@unique(map:…)` et les deux `@@index` sont déclarés. Les deux index partiels sont notés en commentaire du schéma.
- **RGPD** : les entrées dans `EXCLUSIONS_EXPORT_DOSSIER` et `EXCEPTIONS_EFFACEMENT_DOSSIER` sont présentes pour la nouvelle table.

## Verdict
Rien de bloquant pour la fusion : migration additive, courte, sans perte, compatible avec main dans les deux sens, protections d'unicité correctes sous concurrence. Réserves R1 (décaler l'horodatage) et R2 (verrou de ≈ 0,3 s à confirmer à la charge réelle).
