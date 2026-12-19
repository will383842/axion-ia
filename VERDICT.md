# Relecture de la PR #4189 (corrections du parcours de la demande d'appel)

Tête relue : `a22577e0ef284d59f510efeb3c1f771ae2bee80a` (branche `claude/parcours-corrections`).
Relu : les deux commits propres (`6bb4707ea3`, `a22577e0ef`) et leur différence utile avec main. Les PR #4177 et #4182 sont encore « ouvertes » pour l'API GitHub (pas fusionnées) : je n'ai relu d'elles que ce que ces deux commits touchent.

## Verdict : BON (code), mais pas fusionnable tel quel

Le code fait ce que la description annonce, sans défaut d'exactitude trouvé. Deux conditions hors code restent à lever avant la fusion (voir C1 et C2).

## Exactitude

- **Essai depuis une page périmée** (`src/server/equipe/demandes/appel-gestes.ts:517-523`) : le contrôle « pas avant la limite, à la minute » passe maintenant avant la comparaison d'écran. Un onglet resté ouvert reçoit « Vous pourrez noter un autre essai à partir de… », sans rien écrire. Un vrai écran en retard (heure valable) reçoit « Cette page n'était plus à jour… » (`appel-vue.ts:301`). Cohérent. OK.
- **Pause entre l'offre et la prise** : le réglage est relu avec `tx` (`appel-gestes.ts:366-372`), dans la fonction relancée, après le verrou pris en première requête par `executer` (SIREN puis demande). Aucun nouvel ordre de verrous. Une demande déjà prise sort plus haut (rejeu) et continue. Refus sans écriture. Côté carte (`construire-appel.ts:115,124`) : état « pause » seulement tant que l'heure limite n'est pas passée. Lecture en un lot, et en cas d'erreur la carte passe en pause (pas de coordonnées dans le doute). OK.
- **Date de réservation** (`lecture.ts:79-113`) : un seul lot pour toute la page, seulement la présentation de cet apporteur, réservation non échue et dans le futur ; sinon texte prudent d'avant. OK.
- **Interrupteur de la console** (`appel-equipe.ts:178-190`) : éteint par défaut et éteint si la lecture échoue. Contrôle fait : j'ai changé le repli en « allumé », le test « erreur de lecture = éteint » rougit ; remis ensuite. Aucun interrupteur allumé par la PR. OK.
- **Autres régimes** : les gestes gardent `regime: appel_v4` (`lireDemande`) et la pause de la carte n'agit que sur les états de ce régime. Aucun effet constaté sur les autres.

## Apporteur novice, mobile (captures `captures/parcours-corrections`, 390 px)

Un seul bouton plein par carte, résultat visible après chaque clic : vu sur la capture de l'essai refusé (bandeau en haut, un seul bouton « J'ai parlé au client »).

- **N1 (mineur)** `29-c-espace-essai2-refuse.png` : le délai s'affiche « dans 63 h 18 ». Pour un novice, « dans 2 jours et 15 h » se lit mieux. Le mot « essai » est aussi peu clair seul.
- **N2 (mineur)** `29-e2-espace-pause-apres-offre.png` : la carte en pause dit que l'équipe s'en occupe, mais ne dit pas jusqu'à quand l'offre aurait couru. Acceptable ; une date serait plus claire.
- **N3 (à vérifier)** `29-a-espace-contact.png` : la phrase « Cette entreprise reste à vous jusqu'au… » est cachée par la barre du bas dans la capture. Probablement un effet de capture pleine page, mais la date n'est pas visible sur l'image : je ne peux pas la confirmer.

## Constats bloquants hors code

- **C1** Cliquet de poids de la console admin dépassé de 2,09 Ko (dit dans la PR). La CI rougira. Décision de Will : relever ou réduire. Je n'ai pas pu le mesurer ici.
- **C2** Conflits avec main (essai de fusion, rien n'est poussé) : 15 fichiers, tous venus des branches de départ non fusionnées en squash. Ceux de la PR elle-même :
  - `appel/construire-appel.ts` (2 blocs : contact réservé, pause) : garder le côté PR.
  - `GestesDemande.tsx`, `BlocAppel.tsx` : garder le côté PR (`principal`).
  - `garde.ts`, `emetteurs-appel.ts`, `relecture-au-depart.ts`, `option-appel.ts`, `gestes.ts` et les tests (`carte-appel-espace`, `lecture-appel`, `gestes-branchement`, e2e 28, `monde-appel`, Postgres `appel-espace-actions`, `appel-reception`) : vient des branches de départ ; reprendre la version de main puis rejouer les ajouts de la PR.
  - Conseil : attendre la fusion de #4177 et #4182 puis fusionner main dans la branche (jamais de rebase).
- **#4186 (`claude/appel-assemblage`)** : fusion d'essai sans aucun conflit avec la tête de #4189.

## Tests lancés (résultats réels)

- `vitest` sur `src/app/apporteur/dossier/[id]/[jeton]/demandes`, `appel-equipe*.spec.ts` : 27 fichiers, 466 tests passés.
- `tests/unit/ci` en entier : 246 fichiers passés, 1 sauté ; 2257 tests passés.
- Mutation de l'interrupteur : rougit, puis remis.

## Non testé

- Tests sur vrai Postgres (essai, pause) et e2e 29 : pas de base dans cette routine.
- Mutation de la garde de pause de la prise (demande une base).
- tsc, Prettier, ESLint, build et poids des pages ; les quatre fichiers demandés (a11y, limites).
- Affichage réel sur téléphone : seulement les images de la branche de captures.
