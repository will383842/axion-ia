BON

# PR #4042 — relecture exactitude (tête relue : 06e62b1f2d1b1e1295eeaede72c8e5c79415401d)

Verdict : **BON**. Aucun constat bloquant ; deux remarques mineures (non bloquantes) en fin de fichier. PR non modifiée, non fusionnée, restée en brouillon.

## Preuves (rejoué sur Postgres 16 jetable, base vide, aucune donnée réelle)

1. **Types, longueurs, nullité, défauts** : base d'amont = DDL des deux tables tel que `main` les déclare (`prisma migrate diff --from-empty`), puis `migration.sql` ; face à elle, le DDL tiré de `schema.prisma` (tête) dans une seconde base. `information_schema.columns` des trois tables (`team_member_demandes`, `team_member_demande_appels`, `apporteur_affectations_forcees`) : **diff vide** (type, longueur, nullité, défaut).
2. **Index** : `pg_indexes` comparé de même. Seuls écarts : `team_member_demande_appels_remplace_une_fois` et `team_member_demandes_une_option_par_siret`, les deux index uniques PARTIELS que Prisma ne sait pas déclarer — annoncés dans la migration, le schéma et la description. Noms (`..._demande_id_declare_at_idx`, `..._controle_declare_at_idx`, `..._demande_id_cle_envoi_key`, `team_member_demandes_appel_etat_appel_jusqu_at_idx`, `apporteur_affectations_forcees_demande_id_idx`) identiques côté SQL et Prisma.
3. **Rejeu** : migration appliquée deux fois, sans erreur (NOTICE « already exists »).
4. **Double envoi** : même `(demande_id, cle_envoi)` refusé ; deux lignes à `cle_envoi` NULL acceptées.
5. **rollback.sql** : refusé avec une ligne au journal (3 lignes) ; refusé avec `appel_etat = 'option'` ; refusé avec `regime = 'appel_v4'` ; à vide accepté, table dans `retrait`, les 11 colonnes restent. Second rollback à vide : sans erreur (NOTICE). Migration rejouée puis rollback : collision `relation ... already exists in schema "retrait"` — exactement ce que décrivent la description et le pied de fichier.
6. `prisma validate` : valide (tête). `prisma generate` : OK. `tsc --noEmit` (12 Go) : code de sortie 0 (une première passe a avorté par manque de mémoire Node, sans lien avec la PR ; rejouée avec `--max-old-space-size`).
7. Vitest : `demandes-appel-reel-migration-additive.spec.ts` (11) et `les-tables-du-dossier-client-suivent-la-personne.spec.ts` (27) : 38/38 verts.
8. **Description** : 21 colonnes du journal (compté), 11 colonnes sur `team_member_demandes` (compté), 5 index sur le journal/les demandes + 1 sur `apporteur_affectations_forcees`, garde du rollback, variante RENAME (pkey + 4 index) : conformes au code.

## Constats (classés)

- **Mineur 1 (non bloquant)** — la description annonce « Vitest … 4 fichiers, 45 tests » ; je n'ai retrouvé que 2 fichiers modifiés/ajoutés par la PR (38 tests). Les deux autres fichiers ne sont pas identifiables dans le diff : chiffre non reproduit, sans incidence sur le code.
- **Mineur 2 (non bloquant)** — les mutations « rouge par mutation » (`VARCHAR(16)`→`(17)`, etc.) et le rejeu de la variante RENAME (6 instructions) ne sont pas rejoués ici ; la concordance elle-même est, elle, vérifiée par le point 1 indépendamment du test.
- Limite commune à la PR et à cette relecture : la base complète (extension `vector`) n'est pas rejouée ; seules les deux tables d'amont le sont.
