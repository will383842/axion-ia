VERDICT A CORRIGER sha=0dbcb85b (AUDIT) : src/services/tableau-creation.ts:1389 (+ voixDejaPayee l.1227) — drapeau allumé, une voix déjà payée SANS prononciations est annoncée « réutilisée » (0 €, aucun accord demandé) mais le moteur la relit et la paie (texte substitué ⇒ autre empreinte de voix) ; ne réutiliser que si la voix payée a été lue avec les mêmes prononciations, sinon « relue » + prix, et un test qui le prouve.

## Tête et périmètre

- Dépôt `will383842/studio-axion-ia-public`, branche `video/S2-16-c-v20l` : tête `0dbcb85b1062f0e5aa0497af60a645bd7a5dcb2c` (attendue, pas de TÊTE CHANGÉE).
- Diff `origin/master...origin/video/S2-16-c-v20l` : 5 fichiers, +330 / −7.
  - `src/moteurs/montage-tableau/index.ts` (+2/−1) : passe `commande.prononciations` à la voix si `entrees.tableau.prononciations === true` exact et que les outils n'en fournissent pas déjà.
  - `src/services/tableau-creation.ts` (+22/−6) : réglage `tableau.prononciations` (éteint, seul `true` allume, lecture en échec = éteint) lu UNE fois avant le prix ; prix calculé avec les prononciations actives de la distribution réécrite ; drapeau figé dans les entrées ; relecture des entrées juste avant écriture (plus d'écrasement d'une écriture concurrente).
  - `tests/tableau/prononciations-branchees-v20l.test.ts` (+299, neuf).
  - `tests/usine/inventaire/tableau.test.ts` : constante `tableau.prononciations` (éteint) recensée.
  - `tests/usine/inventaire/divers.test.ts` : exemption `services/epingles/inserer-epingle.ts:PREFIXE_PLAN_INSERTION + s.cle` — hors du sujet de la branche, mais **répare un rouge hérité de master** : remis à la version de master, `tests/usine/interrupteurs-inventaire.test.ts` rougit (« appel à clé non résolue … ni en table ni exclu »). Master tête `de1568f7` porte toujours l'appel sans l'exemption. Acceptable.
- Aucun fichier sous `.github/**`, `deploiement/**`, `outils/gardes/**`, ni `scripts/echecs-connus.json`. Aucun secret, aucune donnée de personne supprimée ni exposée. Aucune garde de test affaiblie (les deux compteurs d'inventaire montent de 1 avec l'entrée correspondante).

## Ce qui a été lancé

- `pnpm install --frozen-lockfile` (magasin local `--store-dir`, `--ignore-scripts` : le magasin partagé est en lecture seule).
- `npx vitest run tests/usine/inventaire tests/tableau/prononciations-branchees-v20l.test.ts tests/usine/inventaire/divers.test.ts tests/usine/inventaire/tableau.test.ts` : **13 fichiers, 300 tests verts**. `tests/usine/interrupteurs-inventaire.test.ts` : **24/24 verts**.
- `npx tsc --noEmit -p .` (tas 10 Go) : 157 erreurs, **aucune dans les fichiers touchés** ; toutes environnementales (module `remotion` absent sous `docs/**`, `RouteContext`/`LayoutProps` sans `next typegen`, `studio-rendu/**`). Pas de comparaison chiffrée avec master (second tsc non relancé), mais aucune erreur ne pointe un fichier du diff.

## Mutations (toutes rougissent)

| #   | Mutation                                                                               | Test qui rougit                                                                                     |
| --- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| M1  | moteur : `?.prononciations === true &&` → `?.prononciations &&` (drapeau « vrai-ish ») | (d) drapeau autre que true exact                                                                    |
| M2  | prix : liste de prononciations toujours vide (`false ? … : []`)                        | « prix au lancement = montant réservé par le moteur » + « prix annoncé = montant réclamé … portée » |
| M3  | écriture : `...aJour.entrees` (lu avant le prix) au lieu de `...fraiche.entrees`       | « une écriture des entrées pendant le dépôt de la fiche n'est pas perdue »                          |
| M4  | prix : contexte de portée `{}` au lieu de la distribution réécrite                     | « prix annoncé = montant réclamé … portée (distribution réécrite) »                                 |

Chaque comportement ajouté a un test au nom qui dit la promesse (drapeau absent/vrai/faux/« true »/1, base vide, outils prioritaires, retouche d'un tableau ancien, réglage absent / exact / en échec, écriture concurrente, prix = réserve, portée).

## Le défaut (argent) — prouvé

**Chemin payant sans prix annoncé.** `fabriquerVideoTableau` calcule `dejaPayee = voixDejaPayee(...)` ; `voixDejaPayee` (l.1227) ne compare que `empreinteTexteDit(fiche, sorties, mot)` — **le texte écrit, pas les prononciations**. Si une fabrication arrêtée de la vidéo a payé sa voix réglage éteint (ou avec une autre base de prononciation), puis que l'on relance réglage allumé :

1. le service rend `reutilisee` ⇒ `montant = 0` ⇒ **aucun accord demandé** ; il écrit `voixPayee` ET `prononciations: true` dans les entrées ;
2. le moteur calcule `cleVoix = empreinte("voix", texteVoixTableau(fiche, prononciations), …)` (`fabriquer.ts` ~l.913) : texte substitué ⇒ empreinte différente de celle du journal repris ⇒ **la voix est relue et payée** ; `tableau-branchements.ts:142` réserve avec `accord = e.centimes` (l'estimation elle-même), donc rien ne rapproche cette dépense du prix confirmé (0 €). Le plafond de crédits reste, mais le prix annoncé ≠ montant réclamé : c'est exactement la promesse que la branche dit tenir (« le prix annoncé porte sur le texte que le moteur paiera »).

Preuve, test jetable (non versionné, supprimé ensuite) sur le banc du moteur de la branche (`tests/tableau/moteur/doubles`), même fiche « question d'abonné », base `devis → deu vi` : fabrication 1 sans drapeau (terminée, voix payée), puis reprise avec `voixPayee` = la voix de la fabrication 1 :

- sans drapeau : `lecturesNeuves=0`, `lignesPayees=[]` (la reprise marche) ;
- **avec drapeau true : `lecturesNeuves=1`, `lignesPayees=[Voix, 325 caractères, 6 centimes, "reel"]`**.

Côté service, `voixDejaPayee` ne lit aucune prononciation (lecture du code, l.1219-1231) : il annonce donc 0 € dans ce cas.

## À faire

1. `src/services/tableau-creation.ts` (`voixDejaPayee`, l.1219-1231, et son appel l.1389) : quand le réglage est allumé, ne rendre `reutilisee` que si la voix payée a été lue avec **les mêmes prononciations actives** (même liste, même portée) que celles que la commande portera — par exemple comparer le drapeau `prononciations` et `version.commande.prononciations` de la fabrication reprise avec `prononciationsActives(liste, portée de la distribution réécrite)` ; sinon rendre `relue` ⇒ prix + accord. (Inversement, réglage éteint et voix reprise lue avec une base : même règle.)
2. Test au nom explicite, dans `tests/tableau/prononciations-branchees-v20l.test.ts` : « voix payée sans prononciations, relance réglage allumé avec une base qui touche le texte : prix demandé (pas 0 €) ». Il doit rougir sur la version actuelle.
3. Optionnel mais souhaitable : les tests de prix recomputent `estimerFabrication` eux-mêmes ; un test qui capture la réservation réelle du moteur (`verifierEtReserver`) fermerait le contrat de bout en bout.

Aucun code du Studio n'a été modifié (clone jetable, test de preuve supprimé, `git status` propre).
