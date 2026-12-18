BON AVEC RÉSERVES

# Verdict PR 4042 — angle sécurité et données personnelles

**Tête relue** : `0bd633195dc3007bcb799225b6a894dd5dc3e08e` (branche `claude/lot1-migration-appel-reel`), conforme à l'attendue. PR non modifiée.

## Ce qui est bon
- Schéma seul : aucun code de `src/` ne lit ni n'écrit les nouvelles colonnes ni le modèle `TeamMemberDemandeAppel` (grep sur `src` et `scripts` : seuls `rgpd-erase.ts` et `rgpd-dossier-client.ts` citent le modèle).
- Aucune clé étrangère, aucun `ON DELETE`, aucun CASCADE (`migration.sql`, `CREATE TABLE`) : aucun effacement en cascade de données de personnes. Revers : une ligne du journal survit à la suppression de sa demande (orphelin voulu, « sans clé étrangère » comme les tables voisines).
- Les 11 colonnes ajoutées à `team_member_demandes` sont des codes, dates et identifiants techniques (`campagne_exclue_par` et `saisi_par` : identifiant d'admin, pas un nom), toutes `VARCHAR` bornés, `SMALLINT`, `UUID` ou `TIMESTAMPTZ`. Pas de donnée personnelle directe. L'annotation `/// rgpd: technique` du modèle est mise à jour (`schema.prisma`, ligne du commentaire de `TeamMemberDemande`).
- Table neuve `team_member_demande_appels` : les trois colonnes à risque (`personne_jointe`, `note`, `controle_motif`) sont annotées « Chiffré(e) » et classées `rgpd: dossier-client`. Les autres sont des codes fermés bornés.
- Déclarations : `src/lib/rgpd-dossier-client.ts:123-127` (exclusion d'export) et `src/lib/rgpd-erase.ts:2680-2685` (exception d'effacement). Les deux motifs sont honnêtes : table vide, aucun écrivain, neutralisation et export promis « au lot 8, avant le premier écrivain ».
- Aucun `findMany`/`findFirst`/`findUnique` sans `select` sur `team_member_demandes` ni `apporteur_affectations_forcees` dans `src` (hors tests ; `garde.ts:229` a son `select` plus bas). L'export client `export-client.ts:29` a un `select` explicite : les nouvelles colonnes n'y sortent pas. Le modèle neuf n'est lu nulle part.

## Constats
1. **RÉSERVE (moyenne) — l'exception n'est gardée par aucun test tant que la table n'a pas d'écrivain.** Le test `tests/unit/ci/les-tables-du-dossier-client-suivent-la-personne.spec.ts` (« une exception "sans écrivain" n'a pas d'écrivain », ~l.185-215) ne repère que les motifs contenant la chaîne « sans écrivain », avec `TABLES_SANS_ECRIVAIN = []`. Les motifs ajoutés disent « aucun écrivain avant le lot 8 » (`rgpd-erase.ts:2684`) : ils ne sont pas vus. Un futur `prisma.teamMemberDemandeAppel.create` passerait donc au vert sans export ni neutralisation, alors que la promesse écrite est « avant le premier écrivain ». Même lacune sur les exceptions voisines `TeamMemberSuivi` et `ApporteurIndisponibilite` : ce n'est pas propre à cette PR, mais ici la table porte trois champs libres chiffrés. Correction : ajouter `{ modele: "TeamMemberDemandeAppel", table: "team_member_demande_appels", relations: [] }` à `TABLES_SANS_ECRIVAIN` et écrire « sans écrivain » dans le motif d'effacement. Ou garder un test dédié dans `demandes-appel-reel-migration-additive.spec.ts`. Ce dernier ne vérifie aujourd'hui que le SQL et le schéma.
2. **RÉSERVE (faible) — champs libres non bornés.** `personne_jointe`, `note`, `controle_motif` sont des `TEXT` sans limite (`migration.sql`, `CREATE TABLE`). Le chiffrement et la longueur maximale dépendront entièrement du futur écrivain ; rien dans le schéma ni dans un test ne les impose encore. À poser dans le lot 8 (garde de longueur avant chiffrement, test que l'écrivain passe par `chiffrerParole`).
3. **Note** — `rollback.sql` déplace la table vers un schéma `retrait` au lieu de la supprimer : les données personnelles chiffrées resteraient hors du périmètre de l'export et de l'effacement. Le garde-fou est écrit (compter les lignes avant). Acceptable, à suivre si un retour arrière arrive un jour.

## Tests réellement lancés (`npx vitest run`, tête 0bd63319, `pnpm install --frozen-lockfile --ignore-scripts` avant)
- `demandes-appel-reel-migration-additive.spec.ts` : 8 verts
- `les-tables-du-dossier-client-suivent-la-personne.spec.ts` : 27 verts
- `le-circuit-ne-chiffre-qu-avec-chiffrer-parole.spec.ts` : 4 verts
- `aucun-outil-mcp-ne-lit-le-dossier-client.spec.ts` : 4 verts
- `team-page-posts-migration-additive.spec.ts` : 8 verts
Total 51 / 51.

## Non vérifié
- `prisma validate` / `migrate` sur une base réelle, et l'effet des deux index uniques partiels sur des données existantes (doublons de SIRET en `option`/`essai` : colonne neuve, donc vide, mais non testé).
- Les suites RGPD plus larges (purge, export complet), non lancées ; `tsc` et ESLint non lancés.
- Que l'écrivain du lot 8 chiffre bien : il n'existe pas.
- La CI de la PR.
