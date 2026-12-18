BON AVEC RÉSERVES

# Verdict PR 4042 — angle données, mise en ligne, retour arrière

Tête relue : `0bd633195dc3007bcb799225b6a894dd5dc3e08e` (`claude/lot1-migration-appel-reel`), base `origin/main` 6776e5f151.
Fichiers : `migration.sql`, `rollback.sql`, `schema.prisma`, `rgpd-erase.ts`, `rgpd-dossier-client.ts`, test `tests/unit/ci/demandes-appel-reel-migration-additive.spec.ts`. Aucune donnée réelle utilisée.

## Constats

1. **MOYENNE — la garde du rollback n'est qu'un commentaire.** `rollback.sql:3-6` dit « INTERDIT dès la première ligne du journal », mais le script ne la fait pas respecter : aucun `DO`/`RAISE`, aucun test de comptage. Essai joué : une ligne dans `team_member_demande_appels`, `rollback.sql` exécuté, **sortie 0**, la table (et sa ligne) part dans le schéma `retrait`. Le test du dépôt (`…additive.spec.ts`, test « le rollback met de côté… ») fige la liste exacte des instructions et **interdit donc d'ajouter la garde** sans le modifier. Correctif : un bloc `DO $$ … RAISE EXCEPTION $$` avant les `DROP INDEX`, et adapter la liste attendue du test.
2. **MOYENNE — la garde décrite ne couvre pas « le régime `appel_v4` ».** `rollback.sql:3` parle de « la première ligne au régime appel_v4 », mais la requête fournie (`rollback.sql:6`) teste `appel_etat IS NOT NULL`. `appel_v4` n'apparaît nulle part ailleurs dans le dépôt. Une colonne `regime` existe déjà sur `team_member_demandes` (migration `demandes_garde`) : si `appel_v4` doit y être une valeur, la garde ne la regarde pas. À trancher et écrire clairement (soit `appel_etat`, soit `regime`).
3. **BASSE — le rollback n'est pas rejouable après une première mise de côté.** Deuxième `rollback.sql` après migration rejouée : `ERROR: relation "team_member_demande_appels" already exists in schema "retrait"` (`rollback.sql:11`), sortie 3. Échec propre (rien perdu, transaction annulée) mais il ne protège pas par la garde ; il faut vider/renommer `retrait.team_member_demande_appels` à la main. À documenter.
4. **BASSE — `_prisma_migrations` n'est pas touché par le rollback** (c'est dit : « Ne pas relancer migrate deploy tant que le dossier reste dans le dépôt »). Conséquence : base sans table, journal qui la dit appliquée ; un `migrate deploy` ne rejouera rien. La migration est rejouable à la main (essai 4 : recrée une table vide dans `public`, les colonnes sont gardées, `IF NOT EXISTS` partout). Cohérent avec le modèle `demandes_garde`.
5. **INFO — verrous.** `migration.sql:21-31` : onze `ADD COLUMN` nullables sans défaut = métadonnées seules, pas de réécriture de table. `migration.sql:32,34,35` : trois `CREATE INDEX` non `CONCURRENTLY` (verrou SHARE, écritures bloquées pendant la construction) sur `team_member_demandes` et `apporteur_affectations_forcees`. Prisma exécute le fichier d'un bloc, donc le verrou exclusif des `ALTER` dure jusqu'à la fin du script. Mesuré sur 50 000 lignes : chaque instruction < 20 ms. Acceptable à cette échelle ; volumétrie de production non vérifiée.
6. **INFO — index unique partiel sur lignes existantes** (`migration.sql:34`) : prédicat `appel_etat IN ('option','essai')`, colonne neuve donc NULL partout : aucune ligne existante n'est dans l'index, aucun conflit possible, même avec 33 334 lignes de même `siret` (essai joué : création OK). Il joue ensuite : 2 lignes `option` sur le même siret → `duplicate key`. Les lignes à `siret` NULL ne sont pas couvertes (voulu, dit). Noter `siret` est `CHAR(14)` : la valeur est comparée avec son remplissage, cohérent avec la colonne.
7. **INFO — compatibilité des deux images** (cf. section « deux conteneurs » d'AGENTS.md, fenêtre ~50 min dans les deux sens) :
   - Ancienne image / nouvelle base : OK. Insertion et mise à jour sans les colonnes neuves jouées sur la base migrée. La nouvelle table n'a ni clé étrangère ni énumération, ni défaut hors `declare_at`.
   - Nouvelle image / base non migrée : les lectures de `TeamMemberDemande` du code existant utilisent `select` (`relances.ts:80`, `file-rappel.ts:207`, `alertes-reprise.ts:39`), et l'unique `create` (`enregistrer.ts:176`) a `select: { id: true }` ; aucun accès au journal ni aux colonnes neuves dans cette PR (« aucun écrivain »). Le risque porte sur toute requête sans `select` (Prisma énumère alors les 11 colonnes) : lecture du code seulement, pas de passage exhaustif des 20 fichiers.
   - Les lots suivants qui écriront devront tolérer les deux sens (règle symétrique d'AGENTS.md).
8. **INFO — RGPD.** `rgpd-erase.ts:2680` et `rgpd-dossier-client.ts:123` déclarent la nouvelle table en exception, motif daté, « table vide, aucun écrivain avant le lot 8 ». Cohérent avec l'absence d'écrivain ; le lot 8 devra tenir sa promesse avant le premier écrivain. Le champ chiffré (`personne_jointe`, `note`, `controle_motif`) est en `TEXT` sans contrainte de format.

## Essais réellement joués
Postgres 16 local, 430 migrations réelles du dépôt rejouées (3 échouent seulement pour l'extension `vector`, absente du poste, sans lien avec cette PR), 50 000 lignes dans `team_member_demandes`, dont 33 334 avec `siret` identique :
1. migration : OK, 0 ligne avec `appel_etat` non nul ;
2. migration rejouée : 0 erreur ;
3. rollback, journal vide : OK, table dans `retrait`, 11 colonnes conservées, 3 index retirés ;
4. migration après rollback : OK, table neuve vide dans `public` ;
5. rollback avec une ligne au journal : refusé **uniquement** par collision de nom (constat 3) ; sans collision : **accepté, sortie 0, données déplacées** (constat 1) ;
6. index unique partiel : refus du doublon `option`/`option` ; ancienne forme d'insertion/mise à jour : OK ;
7. chronométrage des instructions : toutes < 20 ms.

## Non vérifié
- Volumétrie et charge réelles de production ; durée des verrous sous trafic concurrent (pas de session concurrente jouée).
- `prisma migrate deploy` lui-même, `prisma generate`, `next build`, Vitest (non exécutés ; test de la PR lu, pas lancé).
- Passage exhaustif de tout le code lisant `team_member_demandes` sans `select`.
- Exécution du rollback avec `retrait` dans une base où l'utilisateur n'a pas le droit `CREATE` (repli RENAME annoncé, non écrit ni joué).
- Chiffrement effectif des champs du journal (aucun écrivain dans cette PR).
