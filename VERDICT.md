BON AVEC RÉSERVES

# Audit de la PR 4042 : migration `demandes_appel_reel` (lot 1, schéma seul)

- **Tête relue** : `0bd633195dc3007bcb799225b6a894dd5dc3e08e` (attendue `0bd63319`, conforme), branche `claude/lot1-migration-appel-reel`, deux commits au-dessus de `main` (`2761394abe`, `0bd633195d`). PR ouverte, en brouillon, non modifiée par cet audit.
- **Fichiers** : `prisma/migrations/20261218100000_demandes_appel_reel/{migration,rollback}.sql`, `prisma/schema.prisma`, `src/lib/rgpd-dossier-client.ts`, `src/lib/rgpd-erase.ts`, `tests/unit/ci/demandes-appel-reel-migration-additive.spec.ts`.
- **Date de l'audit** : 2026-12-18.

## Verdict en bref

Le schéma est **sûr à appliquer** : la migration est additive, elle se rejoue sans erreur, Prisma et le SQL concordent exactement, et aucun lecteur existant n'est gêné, quel que soit le sens de décalage entre l'app et le worker. Les deux index partiels font ce qu'on attend d'eux, à une limite près, qui vient de leur nature : une option **échue** ne libère la place que lorsque le code fait passer `appel_etat` à un autre état. **Le double envoi du journal n'est pas empêché par la base.** C'est la réserve principale : à trancher avant la fusion, parce que la corriger après la fusion demanderait une seconde migration.

## Constats

### R1 : double envoi du journal non empêché par la base (gravité : moyenne, à trancher avant fusion)

- `prisma/migrations/20261218100000_demandes_appel_reel/migration.sql:4-14` ; `prisma/schema.prisma:20702` (modèle `TeamMemberDemandeAppel`).
- Seule contrainte unique du journal : `team_member_demande_appels_remplace_une_fois` sur `remplace_id`. Elle empêche de **corriger deux fois** la même ligne (essai E9), mais pas d'**envoyer deux fois** la même déclaration. Essai E8 : deux insertions identiques (même demande, même nature, même `fait_at`, même moyen) donnent 2 lignes.
- Conséquence pour la règle future : un double clic ou une nouvelle tentative réseau produit deux « essais sans réponse ». Le décompte des prolongations (au plus deux) peut alors être consommé deux fois plus vite, ou une attribution déclarée deux fois.
- **Correctif précis, à placer dans CETTE migration** (une seule migration par mise en ligne, et la table est encore vide) : une colonne `cle_envoi UUID` (nullable, ou NOT NULL puisque la table est neuve et vide), générée par le formulaire, avec `CREATE UNIQUE INDEX IF NOT EXISTS "team_member_demande_appels_cle_envoi" ON "team_member_demande_appels"("demande_id","cle_envoi") WHERE "cle_envoi" IS NOT NULL;`. Côté Prisma : `cleEnvoi String? @map("cle_envoi") @db.Uuid` et un `@@unique([demandeId, cleEnvoi])` (cette forme non partielle suffit et Prisma sait la déclarer, puisque les NULL ne se heurtent pas). Mettre ensuite à jour le compte d'instructions du test (`toHaveLength(18)`, « six index »).
- **Alternative sans changer le schéma**, acceptable si elle est écrite dans le lot de l'écrivain : verrouiller la ligne de la demande (`SELECT … FOR UPDATE`) dans la même transaction que l'insertion, et refuser une déclaration identique dans une fenêtre courte. Cette garantie dépend du code, pas de la base.

### R2 : une option échue occupe la place jusqu'à son changement d'état (gravité : moyenne, contrat à écrire pour le lot suivant)

- `migration.sql:27-28` ; `schema.prisma:20594`.
- Prédicat exact : `WHERE "appel_etat" IN ('option','essai')`. Il ne lit pas `appel_jusqu_at`, et ne peut pas le lire : `now()` n'est pas immutable et Postgres l'interdit dans le prédicat d'un index. Essai E2 : une option dont `appel_jusqu_at` est passé, mais dont l'état vaut encore `option`, **bloque** une nouvelle option sur le même SIRET. Essai E3 : dès que l'état passe à une autre valeur (`echue`, `liberee`…), la place est libre.
- Ce comportement est juste, mais **la libération dépend entièrement du code**. Le lot de l'écrivain doit contenir l'une de ces deux réponses : (a) au moment de poser une option, faire dans la même transaction un `UPDATE … SET appel_etat='echue' WHERE siret=$1 AND appel_etat IN ('option','essai') AND appel_jusqu_at < now()`, puis l'insertion ou la mise à jour ; (b) un balayage périodique, que l'index `team_member_demandes_appel_etat_appel_jusqu_at_idx` (`migration.sql:26`) sert déjà. Sans l'une ou l'autre, une option abandonnée bloque l'établissement indéfiniment.
- **Correctif** : ajouter à la doc du champ `appelEtat` (`schema.prisma:20563`) une phrase du type « une option échue garde la place tant que `appel_etat` n'a pas quitté `option`/`essai` : le code doit la libérer avant d'en poser une autre ». Le reste peut attendre le lot de l'écrivain.

### R3 : valeurs du prédicat non fermées en base (gravité : faible, choix assumé)

- `migration.sql:2` (« aucun CHECK ») ; `schema.prisma:20564`.
- Essai E4 : `appel_etat = 'Option'` échappe à l'unicité. Le choix « liste tenue par le code » est cohérent avec le reste du dépôt et il est annoncé. Mais pour **cette** colonne, une faute de saisie suffit à rendre l'unicité muette.
- **Correctif conseillé** (à décider, la règle « aucun CHECK » vient d'un choix explicite) : sinon, une constante unique dans le code (`APPEL_ETATS_OCCUPANT = ['option','essai']`) partagée par l'écrivain et par un test qui compare le prédicat de la migration à cette constante.
- Même famille, sans enjeu d'unicité : `appel_prolongations` accepte 7 (E11) alors que la règle est « au plus deux » ; `remplace_id` peut pointer sur sa propre ligne ou sur une ligne absente (E10) ; `demande_id` peut désigner une demande inexistante (E12, aucune clé étrangère, ce qui est la convention du dépôt).

### R4 : le retour arrière est gardé par un commentaire, pas par le SQL (gravité : faible)

- `rollback.sql:2-5`.
- Essai E14 : `rollback.sql` exécuté avec un journal **non vide** passe sans erreur et met la table de côté. La garde « si l'une rend plus de 0, NE PAS l'exécuter » n'est qu'un texte à lire.
- **Correctif** : en tête de transaction, un bloc `DO $$ BEGIN IF EXISTS (SELECT 1 FROM "team_member_demande_appels") OR EXISTS (SELECT 1 FROM "team_member_demandes" WHERE "appel_etat" IS NOT NULL) THEN RAISE EXCEPTION 'retour arrière interdit : journal ou options vivants'; END IF; END $$;`. Ajuster ensuite la liste exacte attendue par le test (`spec.ts`, « le rollback met de côté… »).
- Le chemin principal (`SET SCHEMA "retrait"`) est sain : la table part avec sa clé primaire et ses trois index, aucune colonne n'est supprimée, et une remigration recrée une table propre dans `public` (essai E15).

### R5 : la variante RENAME du retour arrière est incomplète (gravité : faible)

- `rollback.sql:13`.
- La ligne « Repli sans droit CREATE : RENAME en *_retiree » ne renomme que la table. Essai E16 : après ce seul `RENAME`, rejouer `migration.sql` **échoue** (`relation "team_member_demande_appels_pkey" already exists`), et les trois `CREATE INDEX IF NOT EXISTS` sont sautés en silence, faute de table. La table neuve ne se crée pas.
- **Correctif** : écrire la liste complète, comme dans `20261216230000_demandes_garde/rollback.sql` : `ALTER INDEX` de `team_member_demande_appels_pkey`, `…_demande_id_declare_at_idx`, `…_controle_declare_at_idx` et `…_remplace_une_fois` vers `*_retiree`.

### R6 : documentation des colonnes (gravité : faible)

- `schema.prisma:20560-20562`.
- `appelJusquAt`, `appelProlongations` et `appelContactId` n'ont pas de commentaire. Il faudrait préciser : `appelContactId` = id de la ligne du journal qui fonde l'attribution (sans clé étrangère) ; `appelProlongations` vide = 0, plafond 2 tenu par le code ; `appelJusquAt` = fin de l'option ou de l'essai en cours.

## Points vérifiés conformes

- **Additivité** : une table neuve, 11 colonnes nullables sans défaut, 6 index, aucun DROP, aucune clé étrangère, aucune énumération. La création de l'index unique ne peut pas échouer sur les données existantes : `appel_etat` vaut NULL partout. La table est petite, donc le verrou de `CREATE INDEX` (sans `CONCURRENTLY`) est bref.
- **Concordance Prisma / SQL** : `prisma migrate diff` (base après migration → `schema.prisma` de la PR) ne rend **aucune** différence sur les tables touchées. Les seuls écarts portent sur les colonnes `vector`, et ils viennent du banc d'essai (sans pgvector). Les noms d'index Prisma par défaut (`…_appel_etat_appel_jusqu_at_idx`, `apporteur_affectations_forcees_demande_id_idx`) correspondent au SQL. Prisma ne propose pas de supprimer les deux index partiels.
- **Unicité par établissement** : E1 (deux options actives sur le même SIRET) est refusé. E5 (même SIREN, autre SIRET) est autorisé, ce qui est conforme : le verrou par SIREN viendra par le code. E6 (deux options sans SIRET) est autorisé, comme annoncé. E7 (déplacer le SIRET d'une option vers un SIRET déjà en option) est refusé. E13 : la recherche « SIRET en option » utilise l'index partiel.
- **Lecteurs existants de `team_member_demandes`** : toutes les lectures repérées passent par un `select` explicite, sauf `prisma.teamMemberDemande.update` (`src/server/actions/equipe/demandes.ts:94`, action d'administration côté app, exécutée après la migration posée par l'entrypoint de l'app). Les chemins du worker (`garde`, `reprise`, `alertes-reprise`, `relances`) utilisent tous un `select`. Aucune requête brute sur cette table. **Rétrocompatibilité dans les deux sens** : un ancien client ignore les colonnes neuves ; un nouveau worker en avance sur la migration ne lit aucune colonne absente.
- **RGPD** : le modèle est classé `dossier-client`, et l'exclusion d'export comme l'exception d'effacement sont déclarées jusqu'au lot 8. La condition « avant le premier écrivain » est écrite dans les deux motifs.
- **Une seule migration**, horodatée après `20261216230000_demandes_garde`.
- **Colonnes manquantes** : hors R1, aucune ne s'impose pour la règle décrite. Le titulaire de l'option est déjà porté par `member_id`/`apporteur_id`, la date de prise par `appel_pris_at`, les essais sans réponse se comptent dans le journal, et l'attribution est désignée par `appel_contact_id`.

## Essais réellement joués

Banc d'essai : PostgreSQL 16.15 local, Prisma 5.22.0.

1. Base créée depuis le `schema.prisma` de `origin/main` (`prisma migrate diff --from-empty`). Colonnes `vector` remplacées par `bytea`, faute de pgvector sur le banc.
2. `migration.sql` de la PR appliqué : 1 CREATE TABLE, 11 ALTER TABLE, 6 CREATE INDEX, sans erreur. **Rejeu** : uniquement des NOTICE « already exists, skipping ».
3. `prisma migrate diff` de la base vers le schéma de la PR : aucune différence hors `vector` (artefact du banc).
4. Essais E1 à E13 décrits plus haut (insertions et mises à jour SQL directes).
5. E14 : `rollback.sql` exécuté avec un journal non vide. Il passe, et la table se retrouve dans le schéma `retrait`.
6. E15 : remigration après E14. Une table neuve est créée dans `public`, et l'ancienne garde ses index dans `retrait`.
7. E16 : sur une base neuve, variante `RENAME` (table seule) puis remigration. Échec sur la clé primaire.
8. CI de la tête lue par l'API REST : `Gate D · Prisma migrate deploy (DB fresh)` = success, `Portée de la PR` = success. `Gate A · couverture` et `Gate B · per-PR` sont rouges **par construction**, la PR étant en brouillon. `Gate A · per-commit` était en cours au moment de l'audit.

## Non vérifié

- Le test `tests/unit/ci/demandes-appel-reel-migration-additive.spec.ts` n'a pas été lancé localement (dépendances non installées) ; `Gate A · per-commit` était en cours.
- Comportement réel avec pgvector et sur la base de production : non testé. Le banc a été construit depuis `schema.prisma`, pas depuis l'historique des migrations. Gate D couvre l'historique.
- Concurrence réelle de deux transactions qui posent une option sur le même SIRET (le refus vient de l'index unique et ne dépend pas de l'isolation, mais aucun essai à deux sessions n'a été fait).
- Écrivain, balayage et verrou par SIREN : absents de cette PR par définition.
