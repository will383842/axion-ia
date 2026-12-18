BON AVEC RÉSERVES

# Relecture PR 4042 — angle EXACTITUDE

**Tête relue : `0bd633195dc3007bcb799225b6a894dd5dc3e08e`** (branche `claude/lot1-migration-appel-reel`, conforme à la tête attendue). Base de fusion : `701d84751e`, `origin/main` au moment de la relecture : `6776e5f151`.

## Conclusion
La migration est exacte : elle correspond à `schema.prisma`, elle se rejoue sans erreur et elle laisse zéro écart Prisma sur les objets concernés. Quatre réserves ci-dessous. Aucune ne bloque. La réserve 2 est la plus utile à corriger.

## Ce qui est conforme
- **Une seule migration additive** : `prisma/migrations/20261218100000_demandes_appel_reel/` (migration.sql + rollback.sql). Elle est la dernière du dossier, après `20261216230000_demandes_garde` (dernière de main). Aucun conflit d'ordre.
- **Table `team_member_demande_appels`** : 20 colonnes, types et longueurs identiques au modèle `TeamMemberDemandeAppel` (`schema.prisma:20698-20733`).
- **Onze colonnes** sur `team_member_demandes` (`migration.sql:15-25`), toutes nullables, sans défaut, qui répondent au modèle `schema.prisma:20560-20575`. Contrôlé sur Postgres : `siret_origine varchar(12)`, `c2_demande_at timestamptz(3)`, `appel_pris_at timestamptz(3)`.
- **Index unique partiel par SIRET** (`migration.sql:28`) : `UNIQUE (siret) WHERE appel_etat IN ('option','essai')`. Postgres le restitue tel quel (`appel_etat::text = ANY (ARRAY['option','essai'])`). Sur la base, `siret` est `CHAR(14)` nullable. Les lignes sans SIRET ne sont pas couvertes, et le commentaire de la migration le dit. Toutes les lignes existantes ont `appel_etat` NULL, donc la création ne peut pas échouer sur des doublons.
- **Index partiel `remplace_une_fois`** : `UNIQUE (remplace_id) WHERE remplace_id IS NOT NULL`. Prédicat correct.
- **Idempotence** : `IF NOT EXISTS` partout. Rejeu sur la même base : 2 passages sans erreur, uniquement des NOTICE « skipping ».
- **Aucune clé étrangère, aucune énumération, aucun CHECK**, aucun `DEFAULT` sauf `declare_at`.
- **Rollback prudent** (`rollback.sql`) : seuls des `DROP INDEX` et un `SET SCHEMA "retrait"`. Aucun DROP TABLE ni COLUMN, et les garde-fous sont écrits en tête. Il n'a pas été rejoué (voir « Non vérifié »).

## Constats
1. **[Mineure] Le diff dépasse « aucun code applicatif ».** Deux fichiers de `src/lib` sont modifiés : `src/lib/rgpd-dossier-client.ts` (+5, entrée dans `EXCLUSIONS_EXPORT_DOSSIER`) et `src/lib/rgpd-erase.ts` (+6, entrée dans `EXCEPTIONS_EFFACEMENT_DOSSIER`). Ce sont des registres déclaratifs. Ils ne lisent ni n'écrivent rien en base, et ils sont exigés par `tests/unit/ci/les-tables-du-dossier-client-suivent-la-personne.spec.ts`, que j'ai lancé et qui passe. Ils sont cohérents avec le « aucun code qui lise ou écrive », mais il faut les annoncer dans la description de la PR.
2. **[Mineure] Un index hors liste attendue.** `migration.sql:29` crée `apporteur_affectations_forcees_demande_id_idx` et `schema.prisma:20673` ajoute `@@index([demandeId])` sur `ApporteurAffectationForcee`. La table existe déjà (migration `20261207100000`) et `demande_id` y est nullable (`pages_collaborateurs_v1b/migration.sql:78`). La création est additive et sûre, mais elle porte sur une table qui n'est pas dans le périmètre annoncé (« journal + 11 colonnes + index partiel »). Le rollback la retire. À mentionner dans la PR ou à sortir du lot.
3. **[Réserve test] Le test ne vérifie pas la concordance migration ↔ schéma.** `tests/unit/ci/demandes-appel-reel-migration-additive.spec.ts` contrôle les types uniquement par regex générique. La ligne 62 accepte `VARCHAR(\d+)` pour les onze colonnes et le test n'impose que trois colonnes au texte exact (`:63-70`). Aucune comparaison n'est faite avec `schema.prisma` hors présence des noms (`:99-121`). Mutations jouées localement, puis annulées :
   - `siret_origine` VARCHAR(12)→(10) : détecté.
   - Prédicat de l'index partiel `('option','essai')`→`('option')` : détecté.
   - `siret`→`siren` dans l'index partiel : détecté.
   - `SMALLINT`→`INTEGER` : détecté.
   - `appel_etat` VARCHAR(16)→(17) dans la migration : **non détecté** (8/8 verts).
   - `siretOrigine` `@db.VarChar(12)`→`(14)` dans `schema.prisma` : **non détecté**.
   - `appelPrisAt` sans `@db.Timestamptz(3)` dans `schema.prisma` : **non détecté**.
   Une dérive de longueur ou de type entre schéma et migration ne ferait donc rougir aucun test. Seul `prisma migrate diff` la révélerait. Il faudrait un test qui compare chaque `@map`/`@db` du modèle à la ligne SQL correspondante.
4. **[Cosmétique] Commentaire mal placé.** `schema.prisma:20593-20594` : le bloc `/// ⚠️ Index unique PARTIEL…` est collé juste au-dessus de `@@index([appelEtat, appelJusquAt])` (`:20595`), alors qu'il décrit un autre index (celui sur `siret`). Prisma l'accepte (le diff a tourné), mais le commentaire se lit comme celui de l'index d'à côté. Mieux vaut le placer en tête de modèle, comme sur `TeamMemberDemandeAppel` (`:20700`).

## Tests réellement lancés
- Sur Postgres 16 local, j'ai appliqué dans l'ordre les 433 migrations de la branche (hors la nouvelle) à une base vide. 3 échecs, tous liés à l'extension `vector`, absente de cet environnement (`20260514020000_kb_v4_pgvector_embeddings`, `20260521130000_add_article_dedup_layers_3_4`, `20261126130000_add_article_embedding_voyage`) et sans rapport avec cette PR.
- J'ai ensuite appliqué la migration 4042 : succès. Je l'ai rejouée une seconde fois : succès sans erreur.
- `prisma@5.22.0 migrate diff --from-url <base migrée> --to-schema-datamodel prisma/schema.prisma --script` : **aucune instruction** portant sur `team_member_demandes`, `team_member_demande_appels` ni `apporteur_affectations_forcees` (grep sur ces trois noms). Des écarts subsistent sur d'autres tables : les clés étrangères DROP du dossier client, plus `vector`, hors périmètre.
  - Contrôle de sens : le même diff avec le schéma de `main` demande bien de supprimer la table et les colonnes de la PR.
- `vitest` : `demandes-appel-reel-migration-additive.spec.ts` 8/8 verts ; `les-tables-du-dossier-client-suivent-la-personne.spec.ts` et `demandes-garde*.spec.ts` verts (41 tests passés au total sur ces trois fichiers) ; 55 fichiers sur 60 verts sur l'ensemble `*migration*.spec.ts` + registres RGPD.
- Mutations (constat 3) : jouées puis annulées, l'arbre est propre.

## Non vérifié
- Le rollback n'a **pas** été rejoué (ni `SET SCHEMA "retrait"` ni les `DROP INDEX`).
- Aucune insertion de ligne ne démontre le comportement des index partiels (rejet d'un second `option`/`essai` sur un même SIRET, acceptation de plusieurs lignes sans SIRET) : seule leur définition a été lue sur Postgres.
- Cinq fichiers de test échouent chez moi faute de dépendances (`prisma generate` non lancé, `@prisma/client` généré absent) : `pages-collaborateurs-v1b-migration-additive.spec.ts`, `cibles-reseau-migration-additive.spec.ts`, `team-member-types-migration-additive.spec.ts`, `avis-ecrits-exclus-de-lexport.spec.ts` et `pilotage-seo-mesure-migration-additive.spec.ts` (un test sur le Proxy du stub Prisma). Ce sont des échecs d'environnement et non de la PR. Je n'ai pas pu comparer avec `main` : à confirmer par la CI de la PR.
- Pas de `pnpm install` complet, pas de typecheck, pas de lint, pas de build.
- L'extension `vector` est absente : les trois migrations pgvector n'ont pas tourné, donc l'application de la chaîne complète sur Postgres avec pgvector n'est pas démontrée (indépendante de cette PR).
- Rien n'a été observé de la CI de la PR.
