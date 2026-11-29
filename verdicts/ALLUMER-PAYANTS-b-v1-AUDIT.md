VERDICT A CORRIGER sha=a80d240a (AUDIT) : tests/retouche-chat/allumer-lecteur-chat-v20k.test.ts:68, tests/retouche-chat/conformite-generateur.test.ts (« 2. a un interrupteur éteint par défaut ») et tests/retouche-chat/demo-allumee-v21r.test.ts (« a) … les 5 autres : absent → éteint ») passent sur master et ROUGISSENT sur la branche : les aligner sur « facecam-animee allumée par défaut » ; puis rebaser sur origin/master (ff930202) et retirer de la branche les ajouts d'inventaire de tests/usine/inventaire/divers.test.ts et facecam-animee.test.ts (déjà sur master, CONFLIT de fusion sur divers.test.ts)

# Audit argent · sécurité · données — studio-axion-ia-public, branche `video/ALLUMER-PAYANTS-b-v1`

- Tête vérifiée : `a80d240a1b088834e79d84a70ab4a98c8db08e96` (pas de « TÊTE CHANGÉE »).
- Base de fusion : `9682844e` ; `origin/master` = `ff930202` (P-12A-INTERRUPTEUR-RETOUCHE-v1, #1888), un commit devant.
- Dépendances : `pnpm install --frozen-lockfile` (magasin local, le magasin partagé est en lecture seule).
- Aucune fiche fournie : le diff est jugé seul.

## 1. Le diff (11 fichiers, +159 / −23)

Code (2 fichiers) :

- `src/services/retouche-chat/generateurs.ts` : `RETOUCHE_ALLUMEE_PAR_DEFAUT` passe de `["demo-facecam"]` à
  `["facecam-animee", "demo-facecam"]`. Le chat de retouche de la face caméra animée est donc allumé quand le réglage est absent ;
  `false` écrit, toute autre valeur écrite et une lecture en échec donnent « éteint ».
- `src/components/retouche-chat/RetoucheChatGenerateur.tsx` : la valeur par défaut de `retoucheChat.coller` passe de `false` à `true`.
  La lecture en échec donne toujours « éteint » (`.catch(() => false)`).

Tests (9 fichiers) : un nouveau fichier `tests/retouche-chat/allumer-payants-b-v1.test.ts`, 5 tests existants mis à jour, et
2 fichiers d'inventaire (`divers`, `facecam-animee`) qui n'ont aucun rapport avec le nom de la branche (voir § 4).

Rien n'est touché dans `.github/**`, `deploiement/**`, `outils/gardes/**` ni `scripts/echecs-connus.json`. Aucun secret, aucune
donnée de personne supprimée ou exposée, aucune garde de test affaiblie dans les fichiers modifiés (les gardes changées suivent
le nouveau défaut, et les cas `false`, `"true"`, `1`, `{}` et « lecture qui lève » restent vérifiés).

## 2. Argent : chaque chemin payant a-t-il un plafond écrit et un refus AVANT l'appel ?

Oui. Allumer le chat de la face caméra animée ouvre un seul chemin payant : la lecture de la demande par Claude
(`retoucheChat.facecamAnimeeLecteur`, déjà allumée par défaut par ALLUMER-LECTEUR-CHAT-v20k). Ce chemin n'est pas modifié par la
branche, et il est borné ainsi :

- un plafond écrit par vidéo de 0,25 $ (`PLAFOND_LECTURE_CHAT_USD`, `src/services/retouche-chat/appel-claude-chat.ts:15`) ;
- 3 lectures au plus par vidéo (`lecturesRestantes`, `plafond-lectures.ts`) ;
- une barrière dure avant l'appel : `appelSousBarriere` + `sousPlafond` (`lecteur-studio.ts`). Un refus, ou une exception pendant
  la vérification, rejette la demande sans appeler Claude ;
- le budget du mois (`budget-usine`) au-dessus.

« Appliquer » sur la face caméra animée passe par la retouche gratuite (`retoucheParPlan`, G12-09b-b), et « coller des
opérations » n'appelle aucun service payant.

Mutation de contrôle sur l'argent : avec `permis = true` à la place de `permis = (await verifier(requete)) === true` dans
`appelSousBarriere`, **5 tests rougissent** (`plafond-lectures`, `lecteur-studio`, `allumer-lecteur-chat-v20k`…).
Après restauration, le dépôt est revenu propre.

## 3. Tests lancés

- Fichiers touchés : `npx vitest run` sur `tests/facecam-animee/retouche-gratuite-reglage.test.ts`,
  `tests/retouche-chat/{allumer-payants-b-v1,coller-operations,generateurs,reglages-eteints-filet}.test.ts` et
  `tests/usine/interrupteurs-inventaire.test.ts` (qui importe les 3 fichiers `inventaire/*`). Résultat : **102/102 verts**.
- `npx tsc --noEmit -p .` (avec `--max-old-space-size=8192`, sinon le processus manque de mémoire) : **162 erreurs sur la branche,
  162 sur master, listes identiques** (surtout `remotion` absent dans `docs/**/prototypes`). Aucune erreur nouvelle.
- **Dossiers voisins** (`tests/retouche-chat`, `tests/facecam-animee`, `tests/usine`, `tests/demo-facecam`), lancés sur la branche
  et sur master :
  - master : 19 échecs, 2 796 réussis ;
  - branche : **22 échecs**, 2 801 réussis.

  Les 3 échecs nouveaux viennent directement du changement de défaut :
  1. `tests/retouche-chat/allumer-lecteur-chat-v20k.test.ts:67-70` — « (e) … absent → éteint (sauf la démo) » : la liste contient
     encore `facecam-animee`.
  2. `tests/retouche-chat/conformite-generateur.test.ts` — « facecam-animee > 2. a un interrupteur éteint par défaut (sauf la
     démo, allumée) ».
  3. `tests/retouche-chat/demo-allumee-v21r.test.ts` — « a) … les 5 autres : absent → éteint ».

  La branche casse donc des promesses écrites ailleurs sans les mettre à jour. **C'est bloquant.**

## 4. Périmètre et fusion

- Le commit `a80d240a` (« essai 2 ») ajoute à `tests/usine/inventaire/divers.test.ts` l'entrée `epingles.articlesAuto` et ses
  3 mémoires, et à `tests/usine/inventaire/facecam-animee.test.ts` l'entrée `facecamAnimee.ameliorerPrise`. Ces ajouts n'ont aucun
  rapport avec ALLUMER-PAYANTS. Master les contient déjà (ff930202), sous une forme différente :
  `epingles.articlesAuto.compteur` y est classé `"valeur"`, alors que la branche le classe `"memoire"`.
- `git merge-tree origin/master a80d240a` signale un **CONFLIT dans `tests/usine/inventaire/divers.test.ts`**.
- À faire : rebaser sur `origin/master`, puis retirer ces deux ajouts (master fait foi).

## 5. Mutations (les miennes, appliquées puis annulées une par une sur la branche)

| #           | Mutation                                                               | Résultat                                    |
| ----------- | ---------------------------------------------------------------------- | ------------------------------------------- |
| M1          | `RETOUCHE_ALLUMEE_PAR_DEFAUT` remis à `["demo-facecam"]`               | **5 rouges** / 102                          |
| M2          | `lireParametre("retoucheChat.coller", true)` → `false`                 | **3 rouges**                                |
| M3          | `.catch(() => false)` → `.catch(() => true)` sur `retoucheChat.coller` | **1 rouge** (« lecture qui lève → éteint ») |
| M4          | `retoucheChatActif` : `=== true` → `!== false`                         | **22 rouges**                               |
| M5 (argent) | `appelSousBarriere` toujours permis                                    | **5 rouges**                                |

Toutes les mutations ont rougi.

## 6. Des noms de tests qui annoncent plus que ce qu'ils vérifient (à corriger dans la même passe)

- `allumer-payants-b-v1.test.ts` — « la clé est celle du générateur, et elle est dans la liste des allumés par défaut » : le test ne
  vérifie que la clé. Ajouter `expect(RETOUCHE_ALLUMEE_PAR_DEFAUT).toContain("facecam-animee")`, ou renommer le test.
- `allumer-payants-b-v1.test.ts` — « aucun appel réel ni réseau : les doubles suffisent » : le test n'exécute rien, et `fetchEspion`
  est remis à zéro dans `beforeEach`. Il est donc vert par construction. Faire l'appel dans le test, ou le supprimer (les autres
  tests vérifient déjà `fetchEspion`).

## Ce qu'il faut faire pour obtenir OK

1. Rebaser sur `origin/master` et retirer les ajouts d'inventaire `divers` et `facecam-animee` (§ 4).
2. Mettre à jour les 3 tests du § 3 pour qu'ils attendent « facecam-animee allumée par défaut ».
3. Corriger les 2 noms de tests du § 6.
4. Relancer les dossiers voisins : ils doivent revenir aux 19 échecs connus de master, pas un de plus.
