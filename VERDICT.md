BON AVEC RÉSERVES

# PR #4042 — contre-relecture finale (relecteur Opus)

- **Tête relue** : `06e62b1f2d1b1e1295eeaede72c8e5c79415401d` (« fix(db): cle d'envoi unique, rollback garde, concordance migration/schema »), branche `claude/lot1-migration-appel-reel`, base `701d84751e` (aucune migration nouvelle sur `main` depuis).
- **Date** : 2026-12-19. Relecture seule : la PR n'a pas été modifiée, ni passée « prête », ni fusionnée.
- **Banc d'essai** : PostgreSQL 16.15 jetable (+ pgvector), les 430 migrations de `main` appliquées par `prisma migrate deploy` (5.22.0), puis celle de la PR.

**En bref** : aucun constat bloquant, aucun important. Quatre constats mineurs, à reprendre dans un lot suivant ou avant le premier écrivain du journal (lot 8). La migration est additive, rejouable et sans risque pour les deux conteneurs en ligne. Le retour arrière refuse bien de partir quand des données existent.

## Ce qui a été vérifié, avec preuve

| Contrôle | Résultat |
| --- | --- |
| `migrate deploy` sur la base de `main` | appliquée ; second `deploy` : « No pending migrations » |
| Rejeu du SQL brut sur la base déjà migrée | 19 instructions, toutes « already exists, skipping », aucune erreur |
| Concordance schéma Prisma / SQL | `prisma migrate diff` base → schéma : **209 lignes avant ET après la PR, identiques** (dérive préexistante, sans rapport). Base `main` → base migrée : exactement 11 colonnes, 1 table de 21 colonnes, 5 index ordinaires et les 2 index partiels |
| Double envoi `(demande_id, cle_envoi)` | 2ᵉ insertion refusée (violation d'unicité) ; même clé sur une autre demande acceptée ; deux `cle_envoi` NULL acceptées |
| Double envoi **concurrent** (deux transactions, la 1ʳᵉ dort 2 s avant COMMIT) | la 2ᵉ attend, puis est refusée ; **1 ligne** au final |
| Client Prisma neuf | `create` rejoué → `P2002` ; `upsert` par `demandeId_cleEnvoi` → rend la ligne existante |
| `remplace_une_fois` | 2ᵉ remplacement du même `remplace_id` refusé |
| `une_option_par_siret` | `option` puis `essai` sur le même SIRET → refusé ; `libere` sur ce SIRET, autre SIRET, deux lignes sans SIRET → acceptés |
| Rollback, journal non vide | refusé (`RAISE EXCEPTION`, 6 lignes) ; table et index intacts |
| Rollback, journal vide mais `appel_etat` posé | refusé |
| Rollback, `regime = 'appel_v4'` | refusé |
| Rollback sans `ON_ERROR_STOP` (psql par défaut) | la transaction avorte, `COMMIT` devient `ROLLBACK` ; rien ne bouge |
| Rollback, tout vide | 3 index retirés, table déplacée dans `retrait`, **les 11 colonnes restent** |
| Rollback rejoué une 2ᵉ fois | sans effet ni erreur (voir mineur 3) |
| Verrous | `AccessExclusiveLock` + `ShareLock` sur `team_member_demandes`, `ShareLock` sur `apporteur_affectations_forcees`, gardés jusqu'à la fin de la migration (transaction implicite). Mesuré avec **100 000 demandes et 20 000 affectations : 0,09 s** |
| Ancien code sur nouveau schéma | insertion sans les colonnes neuves acceptée (colonnes nullables, sans défaut) ; le client Prisma liste toujours ses colonnes, il ignore donc les nouvelles |
| Code neuf sur ancien schéma (fenêtre app/worker, dans les deux sens) | une lecture de **ligne entière** casse (`P2022`), une lecture avec `select` passe. Recensement de tout `src` (hors tests) : **aucun** appel `teamMemberDemande.find*/create/update/upsert/delete` sans `select`/`include`. Les chemins du worker (`garde`, `reprise`, `alertes-reprise`, `relances`) n'utilisent que `select` et `updateMany`. La nouvelle table n'a aucun écrivain |
| RGPD | modèle `TeamMemberDemandeAppel` annoté `dossier-client`, ajouté à `EXCLUSIONS_EXPORT_DOSSIER` et `EXCEPTIONS_EFFACEMENT_DOSSIER` avec l'engagement « lot 8 avant le premier écrivain » ; `les-tables-du-dossier-client-suivent-la-personne` vert (38/38 avec le test de la PR) ; 58 fichiers de tests RGPD et schéma : 515/515 verts (client Prisma généré) |
| Forme | Prettier 3.9.6 vert sur les 4 fichiers TS ; les blocs ajoutés au schéma sont au format `prisma format` (l'écart signalé par `prisma format --check` existe déjà sur `main`) |
| CI sur la tête | Gate A per-commit vert, Gate D (migrate deploy sur base neuve) vert ; les deux verdicts sont rouges parce que la PR est en brouillon (attendu) |

## Le test de concordance rougit-il par mutation ?

**Oui pour ce qu’il promet sur les colonnes et les index partiels : 13 mutations sur 13 détectées.** Chaque mutation a été posée seule, puis annulée.

| Mutation | Résultat |
| --- | --- |
| schéma `siretOrigine` VarChar(12) → (14) | rouge |
| SQL `moyen` VARCHAR(20) → (30) | rouge |
| SQL `nature` sans NOT NULL | rouge |
| schéma `note` String? → String | rouge |
| schéma `@map("cle_envoi")` → `cle_envoie` | rouge (2 tests) |
| schéma `appelProlongations` sans `@db.SmallInt` | rouge |
| SQL `appel_contact_id` UUID → TEXT | rouge (2 tests) |
| schéma : champ ajouté au journal | rouge |
| schéma `faitAt` → `DateTime?` | rouge |
| SQL index `cle_envoi` rendu non unique | rouge |
| SQL `suite_at` TIMESTAMPTZ → TIMESTAMP | rouge |
| schéma `c2EnvoyeAt` Timestamptz(3) → (6) | rouge |
| SQL index partiel `IN ('option')` seul | rouge |

Angles morts : voir mineur 1.

## Constats

### Bloquant

Aucun.

### Important

Aucun.

### Mineur

1. **Le test de concordance ne compare ni les index ordinaires, ni les défauts, ni la clé primaire.** Mutations restées **vertes** : ordre des colonnes de `@@index([appelEtat, appelJusquAt])` inversé dans le schéma ; index SQL `(controle, declare_at)` réduit à `(controle)` ; `@default(now())` retiré de `declareAt` ; `@@index([demandeId])` retiré d'`ApporteurAffectationForcee` ; clé primaire SQL remplacée par un `UNIQUE`. Le dépôt n'a pas de garde de dérive `migrate diff` en CI : ces écarts passeraient. L'état actuel est juste (preuve : `migrate diff` ci-dessus). Le commentaire du test (« le test rougit si l'un des deux bouge seul ») va donc plus loin que ce qu'il vérifie. Correction : comparer aussi la liste des index (colonnes, ordre, unicité) et le défaut de `declare_at`, ou l'écrire dans le commentaire.
2. **L'annotation RGPD de `TeamMemberDemande` ne nomme pas deux des onze colonnes neuves.** Elle décrit « codes et dates seulement », mais `appel_contact_id` (identifiant d'un contact, donc une donnée pseudonymisée qui désigne une personne) et `campagne_exclue_par` (identifiant d'administrateur) n'y figurent pas. Aucun écrivain aujourd'hui, donc aucune donnée exposée. À compléter avant le premier écrivain, et à rattacher au traitement d'effacement si `appel_contact_id` doit suivre la personne.
3. **Le commentaire final du rollback est inexact.** Il dit qu'un second passage « se heurte à ce qui est déjà dans retrait ». Mesuré : le second passage ne fait rien et ne rend pas d'erreur, puisque la table n'est plus dans `public`. Le conflit n'arrive que si la table a été recréée dans `public` entre-temps (par exemple après avoir effacé la ligne de `_prisma_migrations` et relancé `migrate deploy`). À reformuler.
4. **Le chiffrement de `personne_jointe`, `note` et `controle_motif` n'est tenu que par le code.** Ces colonnes sont `TEXT` et rien dans la base n'impose le chiffrement. Ce n'est pas un défaut de cette PR (aucun écrivain), mais le lot 8 doit livrer un test qui refuse une écriture en clair, en plus de l'export et de la neutralisation qu'il promet.

### Observations sans action

- Le verrou `ACCESS EXCLUSIVE` sur `team_member_demandes` est tenu pendant toute la migration (deux index compris), sans `lock_timeout`. La durée mesurée est négligeable. Ajouter un `lock_timeout` ferait échouer la migration sous charge, et l'entrypoint démarre l'app même si la migration échoue : il vaut mieux ne pas l'ajouter.
- Si la migration échouait quand même (entrypoint en « best-effort »), le code actuel resterait sûr, faute de lecture de ligne entière (voir le recensement). Un futur `findUnique` sans `select` sur `TeamMemberDemande` perdrait cette protection : à garder en tête dans les lots suivants.
- L'index partiel `une_option_par_siret` garde la place d'une option échue tant que `appel_etat` n'a pas changé (c'est écrit dans le schéma). Le code du lot qui pose les options doit libérer l'ancienne dans la même transaction.
- Prisma ne voit pas les deux index partiels : il ne propose pas de les retirer (vérifié par `migrate diff`).
