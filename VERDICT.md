# Relecture de la PR 4179

- Tête relue : `11e5a4a42e977ddd5acec52fb42d0b85f0aa246a` (branche `claude/appel-rattrapage`, base `claude/appel-emetteurs`).
- Verdict : **BON AVEC RÉSERVES**. Rien de bloquant. Deux réserves de fond sont à traiter avant l'allumage de l'interrupteur, ou dans un lot suivant.

## Constats, du plus grave au moins grave

### 1. Moyenne : le coût du passage n'est pas borné par ce qui reste à faire

`src/server/equipe/demandes/rattrapage-emails-appel.ts:276-299`

- **Scénario.** Chaque passage (toutes les 5 minutes) relit jusqu'à 100 demandes par gabarit sur 2 jours. Chacune ouvre une transaction Serializable avec verrou, puis fait de 4 à 7 lectures. Les demandes saines, dont l'e-mail est bien parti, sont relues à chaque passage pendant 2 jours. Cela fait jusqu'à 300 transactions toutes les 5 minutes pour ne rien décider.
- **Effet de bord.** Le tri est « le plus récent d'abord » avec `take: 100`. Au-delà de 100 demandes saines plus récentes, un e-mail réellement perdu est masqué : il n'est jamais examiné.
- **Correctif proposé.** Avant la transaction, lire en un seul lot les lignes `EmailLog` et `EmailOutbox` des `jobId` candidats, et ne transactionner que les absents. Ou bien un `NOT EXISTS` dans la requête des candidats. Ajouter une borne de durée au passage.
- **Index.** Je n'ai pas vérifié si un index couvre `regime` + colonne de réservation.

### 2. Moyenne à faible : un abandon peut ne jamais être signalé

`src/server/queue/workers/apporteur-crons-worker.ts` (boucle `t.echecs.slice(0, 3)`) et `rattrapage-emails-appel.ts:245-248, 300-308`

- **Scénario.** La trace d'abandon est écrite une seule fois dans la transaction. Le signalement, lui, n'est transmis que pour les 3 premières erreurs du passage. Si 3 échecs ordinaires précèdent un abandon, la demande est marquée « abandon déjà tracé ». Aucun passage suivant ne le resignalera : le signalement unique est perdu.
- **Correctif proposé.** Transmettre tous les abandons, avec leur propre plafond. Ne plafonner que les échecs ordinaires. Ou écrire la trace d'abandon seulement après le signalement.

### 3. Faible : le critère « interrupteur éteint = ligne absente » repose sur le régime de la ligne

`src/server/equipe/demandes/qui-appelle-ligne.ts:28, 83` et `console.ts` (`lireQuiAppelle`)

- La ligne « qui appelle » dépend de `regime === "appel_v4"` et non de l'interrupteur `equipe.garde_demandes`. Si l'interrupteur est éteint après la création de demandes déjà au régime d'appel, la ligne continue de s'afficher. Je n'ai pas vérifié où le régime est posé : s'il ne l'est que lorsque l'interrupteur est allumé, c'est acceptable.
- Correctif proposé : relire l'interrupteur dans `lireQuiAppelleDeLaDemande` et dans la fiche, ou préciser le choix dans le commentaire d'en-tête.

### 4. Faible : le rattrapage retarde les passages suivants

`apporteur-crons-worker.ts` : le rattrapage est placé avant le « régime garde » (rappel une heure avant, bascule). Ce n'est pas une erreur : tout est dans un `try/catch` propre, et l'échéance passe avant. Mais un rattrapage long retarde les alertes. Lié au constat 1.

## Points demandés : ce que j'ai tenté de réfuter

1. **Jamais deux fois le même e-mail : tient.**
   - Le `jobId` est stable et identique à celui des émetteurs (`jobIdCoordonnees`, `jobIdDelaiFini`, `jobIdClientEssai`, avec `jobIdSansDeuxPoints`).
   - Le journal est vérifié par `jobId` et gabarit. Seule une ligne close par `MOTIF_MISE_EN_FILE` compte comme absente. Un job échoué chez le worker a une ligne `failed` avec un autre motif, donc il compte comme présent et `retirerEnvoiEchoue` n'est pas atteint.
   - La corbeille de validation est vérifiée.
   - Deux passages simultanés : verrou en première requête, Serializable avec relance, `maintenant` pris dans la fonction relancée, lectures toutes faites avec `tx`. Le second voit l'essai du premier et s'arrête (espacement de 10 minutes).
   - La file garde un job terminé 7 jours, soit plus que la fenêtre de 2 jours.
   - Pas de doublon constaté. Le test Postgres n'a pas été joué (voir plus bas).
2. **Trois rattrapages au plus, comptés en base : tient.** Comptage dans `team_member_events`. L'essai est écrit avant la mise en file. Au 4e constat, une trace d'abandon unique, mais voir le constat 2 pour le signalement.
3. **`motifRetenueAppel` extraite : tient.** Module pur partagé. Les tests de relecture au départ passent. Je n'ai pas comparé règle par règle l'ancien code et le nouveau : la comparaison se fait par les tests, pas par une lecture ligne à ligne.
4. **Interrupteur : tient pour le rattrapage** (`passerRattrapageEmailsAppel`, première ligne). Voir le constat 3 pour la ligne « qui appelle ». Dans le doute, la lecture rend « à vérifier dans la fiche » (`A_VERIFIER`), y compris sur erreur de lecture.
5. **Requêtes bornées : partiellement.** Bornées par `LOT` et par la fenêtre, mais pas minimales (constat 1).
6. **Une erreur du rattrapage n'empêche ni l'échéance ni les alertes : tient.** Import et appel dans un `try/catch` qui signale le nom de l'erreur seulement, placés après l'échéance et sa réparation. Les erreurs sont neutres (nom seulement).
7. **`ajouterJoursOuvresDemandes` : tient.**
   - Comparaison de l'ancien et du nouveau calcul, instants pris toutes les 3 heures du 01/01/2025 au 31/12/2027, ajouts de 1, 2, 5 et 7 jours (35 008 cas, changements d'heure inclus). 624 écarts, tous autour d'un lundi de Pentecôte, ce qui est voulu : lundi de Pentecôte travaillé. Aucun écart hors Pentecôte.
   - Les 24 et 31 décembre après-midi ne changent pas ce calcul, comme avant. La fermeture dès midi relève des calculs en heures ouvrées.
   - `src/lib/jours-ouvres.ts` est inchangé (aucune différence dans le diff).
   - `calendly`, `AGENTS.md` : inchangés.

## Autres vérifications

- Aucun `.delete(`, `.deleteMany(` ni `DELETE FROM` ajouté dans `src/` (hors tests).
- Aucune migration, file, tâche planifiée ni dépendance nouvelle dans le diff.
- Aucun montant, secret ni donnée réelle relevés.

## Contrôles réellement joués

- `pnpm install --frozen-lockfile`, `pnpm prisma generate` : réussis.
- `vitest run` sur `src/lib/equipe`, `qui-appelle-ligne.spec.ts`, `copie-interne-qui-appelle.spec.ts`, `ajouter-jours-ouvres-demandes.spec.ts` et les specs `motif-retenue` / `relecture-au-depart` : **95 fichiers, 1452 tests passés**.
- Comparaison des jours ouvrés décrite ci-dessus : jouée avec un script à part (hors dépôt).

## Contrôles NON joués

- `rattrapage-emails-appel-postgres.spec.ts` : il demande une base Postgres, non montée ici. Les garanties d'unicité sous deux passages simultanés sont donc relues, pas exécutées.
- `tsc`, `eslint`, `prettier`, `tests/unit/ci` en entier, et les autres tests listés par les consignes.
- Pas de retrait d'une garde pour voir un test rougir.
