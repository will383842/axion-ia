VERDICT A CORRIGER sha=4d397c46 (AUDIT) : src/services/tableau-creation.ts:1390 — le prix de la voix demandé à Will est calculé avec une liste de prononciations VIDE (`estimerFabrication(r.fiche, TARIF, [], …)`) alors que, drapeau allumé, le moteur paie le texte prononciations substituées (sonde : 10 c annoncés et accordés, 13 c réservés, 323 → 431 caractères) ; lire le réglage UNE fois avant le prix, calculer le prix avec `prononciationsActives(...)` quand il vaut `true`, réutiliser cette même valeur ligne 1427, et ajouter un test « prix au lancement = montant réservé par le moteur, drapeau true ».

Tête vérifiée : `origin/video/S2-16-c-v20l` = `4d397c464dab47c83a00e9fd527d96e2833ff171` (inchangée).

## Périmètre du diff (`origin/master...origin/video/S2-16-c-v20l`)

4 fichiers, +209 / −2 :

- `src/moteurs/montage-tableau/index.ts` (+2/−1) : le moteur passe `commande.prononciations` aux outils seulement si `entrees.tableau.prononciations === true`, si la liste n'est pas vide et si les outils n'en fournissent pas déjà une.
- `src/services/tableau-creation.ts` (+4) : constante `PARAM_PRONONCIATIONS_TABLEAU = "tableau.prononciations"` ; au lancement, le drapeau `prononciations: true` est figé dans les entrées si le réglage vaut `true` exact (lecture en échec = éteint).
- `tests/tableau/prononciations-branchees-v20l.test.ts` (+200, nouveau).
- `tests/usine/inventaire/tableau.test.ts` (+2/−1) : l'interrupteur est inscrit « éteint » dans l'inventaire, compte de constantes 4 → 5.

Petit, cohérent avec le nom de la branche. Ne touche ni `.github/**`, ni `deploiement/**`, ni `outils/gardes/**`, ni `scripts/echecs-connus.json`. Aucun secret, aucune donnée de personne supprimée ou exposée (des données en mémoire seulement, des doubles, 0 €). Aucune garde de test affaiblie : l'inventaire gagne une entrée, il n'en perd aucune.

## Ce qui a été lancé

- `npx vitest run tests/tableau/prononciations-branchees-v20l.test.ts tests/usine/inventaire` : 13 fichiers, 297 tests, tous verts.
- `npx vitest run tests/usine/interrupteurs-inventaire.test.ts` (le consommateur de l'inventaire) : vert.
- `npx tsc --noEmit -p .` (avec `--max-old-space-size=10000`, sinon OOM à 4 Go) : 154 erreurs sur la branche, **154 sur `origin/master`**. Après retrait des numéros de ligne, les deux listes sont identiques ; seul l'ordre des membres d'unions diffère dans deux messages (`alerte-guillemets`, `parcours-varies`). Aucune erreur dans les fichiers touchés : **aucune erreur neuve**.
- Installation : `pnpm install --frozen-lockfile` en échec sur le magasin pnpm en lecture seule, relancé avec `--store-dir` dans un dossier temporaire : OK, lockfile inchangé.

## Mutations à moi (code local, annulé après chaque essai, rien poussé sur le Studio)

| #   | Mutation                                                                                | Résultat                                                          |
| --- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| M1  | moteur : `…prononciations === true &&` → `…prononciations &&` (une valeur vraie suffit) | **ROUGE** : (d) `"true"`, `1` allument la base                    |
| M2  | création : retrait du `.catch(() => false)` sur la lecture du réglage                   | **ROUGE** : (h) lecture en échec + inventaire « défaut constaté » |
| M3  | moteur : retrait de `!reste.prononciations &&` (la commande écrase la liste des outils) | **ROUGE** : (i)                                                   |

Chaque comportement ajouté a un test dont le nom dit la promesse : (a) drapeau absent = master, (b) drapeau true : la voix lit la prononciation et les sous-titres gardent la graphie, (c) base vide, (d) valeur autre que `true` exact, (e) retouche d'un tableau ancien, (f) réglage absent, (g) `true` exact contre `"true"`, `1`, `false`, (h) lecture en échec, (i) la liste des outils l'emporte.

## Le défaut : l'argent (chemin payant de la voix)

**Plafond écrit, refus avant l'appel : oui, mais pas contre le prix accordé.** La voix passe par `avantLecture → budget.verifierEtReserver(estimation)` (`src/moteurs/montage-tableau/fabriquer.ts:929`), relié dans `src/services/tableau-branchements.ts:137-142` à `verifierEtReserverSelonOrigine(…, e.centimes, …)`. Le budget du mois, les crédits du fournisseur et le plafond de l'Usine refusent donc bien AVANT l'appel. Mais l'« accord » transmis est `e.centimes`, c'est-à-dire l'estimation du moteur lui-même, pas le montant que Will a confirmé au lancement. Avant cette PR les deux chiffres étaient égaux (les deux calculés sans prononciations). La PR les sépare :

- `src/services/tableau-creation.ts:1390` : le prix demandé à Will (`accord-requis`, « La voix est payante. Confirmez pour lancer. ») = `estimerFabrication(r.fiche, TARIF, [], …)`, avec une liste **vide** ;
- `src/moteurs/montage-tableau/fabriquer.ts:901-904` : drapeau allumé, le moteur estime et réserve `texteVoixTableau(fiche, prononciations)`, c'est-à-dire le texte **avec** les prononciations substituées (alimenté par la vraie liste active, `src/services/fabrication.ts:387`).

**Sonde (test local temporaire, supprimé) :** fiche `ficheQuestionAbonne`, tarif 0,03 c/caractère, une prononciation longue pour « devis » :
`drapeau absent → réservé 10 c (323 car.)` ; `drapeau true → réservé 13 c (431 car.)` ; `prix calculé au lancement → 10 c`. Will confirme 10 c, la voix en engage 13 et aucun contrôle ne compare les deux. Les autres moteurs comptent déjà le texte réellement lu dans le devis (`src/moteurs/montage-tutoriel-outil/index.ts:388` : « le devis couvre toutes les lectures permises »).

**Même cause, second effet (lu dans le code, pas sondé) :** `voixDejaPayee` (`tableau-creation.ts:1218-1229`) déclare une voix déjà payée « reutilisee », donc **0 €** et aucun accord demandé, sur une empreinte du texte dit **sans** prononciations. Or, drapeau allumé, la clé de voix du moteur (`fabriquer.ts:914`, `empreinte("voix", texte, …)` avec `texte` substitué) change. La voix reprise ne correspond plus, elle est relue et payée, alors que Will a vu 0 €.

Le réglage est éteint par défaut : rien ne bouge en production tant que personne ne l'allume. Mais le PR livre précisément l'interrupteur, et l'allumer ouvre l'écart tout de suite.

## À faire (dans cette PR, avant fusion)

1. `src/services/tableau-creation.ts` : lire `PARAM_PRONONCIATIONS_TABLEAU` **une seule fois, avant le calcul du prix** (aujourd'hui il est lu ligne 1427, APRÈS l'accord : un changement du réglage entre le prix et le lancement sépare aussi les deux chiffres), puis réutiliser cette valeur pour figer le drapeau.
2. Ligne 1390 (et les prix affichés lignes 492 et 552) : drapeau vrai ⇒ `estimerFabrication(r.fiche, TARIF, prononciationsActives(liste, { voixId, personnageId }), …)`, avec la même liste et le même contexte que `services/fabrication.ts:387`.
3. `voixDejaPayee` : drapeau vrai ⇒ ne déclarer « reutilisee » que si la voix payée a été lue avec les mêmes prononciations, sinon « relue » (prix demandé).
4. Tests, dont le nom dit la promesse : « drapeau true : le prix demandé au lancement égale le montant réservé par le moteur » et « drapeau true : une voix payée sans prononciations n'est pas annoncée à 0 € ». Vérifier que la mutation « liste vide dans le prix » les fait rougir.

## Hors périmètre

Aucune fiche fournie (dépôt des plans privé) : diff jugé seul. Studio en lecture seule, rien n'y a été poussé ni modifié.
