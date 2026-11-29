VERDICT A CORRIGER sha=043c6ca6 (AUDIT) : src/services/interrupteurs-ecriture.ts:23-27 — la fonction `lire` affiche encore éteint par défaut (`lireParametre(cle, false) === true`) alors que les trois mémoires sont désormais ALLUMÉES par défaut : aligner l'affichage des 3 clés `ecriture.memoire*` sur les services (`lireParametre(cle, true) !== false`, `adaptations_reseaux.actif` inchangé), corriger l'en-tête l.2, et remplacer tests/reglages-interrupteurs-ecriture.test.ts:63 (qui verrouille aujourd'hui l'écart) par « base vide : les trois mémoires s'affichent allumées, comme les services les lisent ».

# Audit ALLUMER-PAYANTS-c-v1 — tête 043c6ca6

Tête vérifiée : `043c6ca6445103fe4518f59eefead03687f4e9a3` (pas de « TÊTE CHANGÉE »). Deux commits sur `origin/master`
(920d4e81, 043c6ca6). Aucune fiche fournie : diff jugé seul.

## Le défaut bloquant

Base vide (état réel tant que Will n'a rien écrit) :

- les services `memoireCentraleAllumee`, `memoireTableauAllumee`, `memoireCasConcretAllumee` rendent `true` : les trois
  mémoires tournent ;
- la page Réglages (`src/app/(studio)/reglages/page.tsx:162` puis `:430`) lit `lireInterrupteursEcriture()`, qui rend
  `false` pour les trois : **l'interrupteur montre « éteint » une fonction allumée**.

Conséquences : Will ne voit pas qu'un réglage qui modifie les prompts payés (bloc mémoire ajouté à la partie variable)
est actif ; pour l'éteindre depuis la console, il doit cliquer « allumer » puis « éteindre » (l'interrupteur part de
« éteint »). Le test `tests/reglages-interrupteurs-ecriture.test.ts:63` a été réécrit pour **verrouiller** cet écart
(« l'affichage des 4 interrupteurs reste éteint ; les trois mémoires sont allumées ») au lieu de le refuser.
Preuve (sonde M4 ci-dessous) : aligner l'affichage sur les services rougit précisément ce test.

## Ce qui est prouvé et conforme

- **Périmètre** : 12 fichiers, +136/−32. Code : 3 lignes de lecture de réglage + commentaires
  (`memoire-centrale.ts`, `memoire-cas-concret.ts`, `tableau-scripts/memoire.ts`). Aucun fichier sous `.github/**`,
  `deploiement/**`, `outils/gardes/**`, ni `scripts/echecs-connus.json`. Aucun secret.
- **Hors nom de branche (mineur, tests seulement)** : `tests/usine/inventaire/divers.test.ts` (4 clés
  `epingles.articlesAuto*`) et `facecam-animee.test.ts` (`facecamAnimee.ameliorerPrise`) ajoutent à l'inventaire des
  clés sans rapport avec les mémoires. L'inventaire passe déjà sur `origin/master` sans elles (18 fichiers, 363 tests
  verts) : à sortir dans une PR à part, ou à justifier dans le corps de PR.
- **Argent** : la mémoire n'appelle aucun fournisseur (test `fetch` interdit). Le bloc est borné
  (`CARACTERES_BLOC_MAX`, fenêtres `FENETRE_VERSIONS_MEMOIRE` / `TIRAGES_COMMUNS_MAX`). Le pire coût calculé AVANT
  l'appel inclut la mémoire : chaîne courte `boucle-generation.ts:706` (`optionsPireCas(..., memoireCentraleAllumee())`),
  tableau `tableau-creation.ts:1542`, cas concret `montage-cas-concret/ecriture.ts:1090` (`coutEstimeUsd` sur l'entrée
  qui porte le bloc, réservation + plafond propre `ccecr` avant chaque appel, au plus 2 appels). La ressemblance reste
  une alerte, jamais une relance payée.
- **Données** : rien n'est supprimé ni exposé ; seuls des textes de scripts déjà produits sont mémorisés (fenêtre de 60).
- **Défaut sûr** : une lecture qui échoue rend `false` (éteint) dans les trois services, testé.
- **Gardes de test** : aucune affaiblie hormis l'écart ci-dessus ; les tests « coupé : rien n'est injecté » écrivent
  désormais `false` explicitement, ce qui garde leur promesse.

## Commandes lancées

- `npx vitest run` sur les 6 fichiers de test touchés + `tests/usine/` : **24 fichiers, 460 verts, 2 ignorés**.
- `npx tsc --noEmit -p .` (tas 12 Go ; OOM à 4 Go) : 162 erreurs sur la branche, **les 162 mêmes sur `origin/master`**
  (`remotion` absent sous `docs/…/prototypes`) : **aucune erreur neuve**.

## Mutations (code du Studio restauré après chacune, `git status` propre)

| #          | Mutation                                                    | Résultat                                                                               |
| ---------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| M1         | `memoire-centrale.ts` : `!== false` → `=== true`            | **rouge** : 15 échecs (allumer-payants-c-v1, memoire-centrale-service, inventaire)     |
| M2         | `tableau-scripts/memoire.ts` : `catch { return true }`      | **rouge** : 2 échecs (« lecture qui échoue : éteint », « réglage illisible : coupé »)  |
| M3         | `memoire-cas-concret.ts` : `!== false` → `!= null`          | **rouge** : 16 échecs (« `false` écrit : éteint », round-trip, inventaire)             |
| M4 (sonde) | `interrupteurs-ecriture.ts` : affichage aligné sur services | rouge sur `reglages-interrupteurs-ecriture.test.ts:63` : **le test protège le défaut** |

Les trois mutations attendues rougissent : les nouveaux comportements des services sont testés, avec des noms qui disent
la promesse. Seul l'affichage console reste faux.
