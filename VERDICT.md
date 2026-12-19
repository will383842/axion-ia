# Relecture de la PR #4169 : moteur des gestes d'appel branché dans l'espace apporteur

- **Tête relue** : `2f9b0960` (branche `claude/appel-espace-moteur`), comparée à `origin/main`.
- **Angle** : données client, cloisonnement, exactitude, par l'exécution sur Postgres réel (Postgres 16 + pgvector, `prisma migrate deploy` sur base jetable).
- **Verdict : BON AVEC RÉSERVES.** Le branchement est sain (cloisonnement, emprunt, champs internes, double envoi, autres régimes). Une réserve à corriger avant que le premier écrivain du régime `appel_v4` n'existe (constat 1).

## Ce qui a été exécuté

| Contrôle                                                                             | Résultat                                                                                                                                                                                                                                      |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tsc --noEmit`                                                                       | vert (code 0)                                                                                                                                                                                                                                 |
| `vitest run tests/unit/ci` (en entier)                                               | 2 255 réussis, 1 en échec, 11 sautés. L'échec (`bac-a-sable-n-envoie-rien.spec.ts`, « refuse une base locale dont le nom… ») vient de `DATABASE_URL` exporté dans le bac à sable ; relancé sans cette variable : 57/57. Sans lien avec la PR. |
| Tests unitaires du dossier `demandes/`                                               | 24 fichiers, 398 réussis                                                                                                                                                                                                                      |
| `tests/integration/apporteurs/appel-espace-actions-postgres.spec.ts` (Postgres réel) | 9/9                                                                                                                                                                                                                                           |
| Scénarios ajoutés par la relecture (Postgres réel, fichier jetable non commité)      | voir constats ; journaux de la passe (stdout, stderr, erreurs Prisma) relus : aucune coordonnée du client semée n'y apparaît                                                                                                                  |
| Prettier sur les fichiers de la PR                                                   | conforme                                                                                                                                                                                                                                      |
| ESLint sur les fichiers de la PR                                                     | 0 erreur, 1 avertissement (`no-console`, `tests/e2e/apporteurs-ui/outillage/monde-appel.ts:141`, outil de test, sortie JSON de données fictives)                                                                                              |

### Mutations ciblées (4 sur 4 tuées)

| #   | Mutation                                                                                            | Tuée par                                                |
| --- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| M1  | `brancherMoteur` recopie l'entrée entière dans `noterContact` (laisse passer `auteur` / `saisiPar`) | `gestes-branchement.spec.ts`                            |
| M2  | demande neuve sans heure limite lisible rendue « offre » au lieu de « inconnu »                     | `lecture-appel.spec.ts` (1 bis)                         |
| M3  | bouton « demander le message » proposé sans regarder `capacitesGestes()`                            | `carte-appel-espace.spec.ts` (2 tests)                  |
| M4  | garde d'emprunt neutralisée dans `executer`                                                         | tests unitaires des actions + test Postgres « emprunt » |

## Vérifié et conforme

1. **Cloisonnement** : une demande d'un autre apporteur rend l'adresse générique `?refus=indisponible`, aucune écriture, aucun journal (`appel-actions.ts:126-130`, puis le moteur relit `apporteurId` sous verrou). Exécuté sur Postgres.
2. **Emprunt « voir en tant que »** : refusé avant tout appel au moteur (`appel-actions.ts:134-136`) ; la garde réelle (`acteInterditEnEmprunt`) refuse sur un dossier réel et ne permet que sur un dossier d'essai, comportement antérieur à la PR.
3. **Champs internes** : `brancherMoteur` (`gestes.ts:44-72`, tête de la PR) recopie champ par champ ; un formulaire qui porte `auteur=societe` et `saisiPar` produit sur Postgres une ligne de journal `auteur = apporteur`, `saisiPar` vide, et la prolongation est bien comptée.
4. **Coordonnées** : sur Postgres, avec une soumission chiffrée « avec coordonnées » : absentes avant la prise, présentes après, absentes à l'heure limite pile, absentes après une reprise par l'équipe (et l'essai qui suit rend `?refus=reprise_equipe`). Les champs à plat suivent la carte (`lecture.ts`).
5. **Demande neuve et heure limite** : « offre » jusqu'à `gardeJusquAt`, « trop tard » à l'heure pile (vue), et la prise à l'heure pile est refusée sans écriture.
6. **Régime** : `construireAppel` reste fermé hors `appel_v4` (`construire-appel.ts:66`) ; demandes à régime vide ou autre : aucune carte, gestes refusés sans écriture, lignes identiques avant/après (test Postgres). Aucun écrivain du régime `appel_v4` n'existe encore dans le code (`garde.ts:105`) : interrupteurs éteints et demandes actuelles, l'espace (ancien et V10) est identique à `main`, au bouton « Écrire au client » près, qui disparaît (il menait à un refus certain).
7. **Refus avec texte** : chaque code de `CODES_REFUS` a un bandeau d'alerte sur chaque carte ouverte (test ajouté), et `bandeauResultat` retombe sur un texte de réserve pour les autres états. L'égalité des types de codes moteur/contrat est vérifiée à la compilation (`gestes.ts:18-22`, tête de la PR).
8. **Double envoi** : deux envois simultanés de la même clé donnent une seule ligne de journal et une seule prolongation (`fait` + `deja`), essai comme contact (Postgres).
9. **Données personnelles** : adresses de retour limitées à `fait`/`refus`/`demande` (identifiants techniques) ; traces du moteur sans donnée du client ; exceptions avalées sans contenu.
10. **`Feuille.tsx`** : la classe ajoutée (`md:h-dvh md:max-h-dvh`) ne s'applique qu'au-dessus de 768 px. Utilisateurs de ce composant : `FeuilleEssai`, `FeuilleContact`, `FeuilleMessage`, `FeuillePhoto`, `FeuilleDeclaration` (les pages publiques `faq`, `secteurs`, `implantations` ont leur propre `Feuille`, non touchée). Effet : le panneau latéral occupe toute la hauteur au lieu de s'arrêter au contenu, ce qui est cohérent avec « panneau de 480 px à droite » ; sous 768 px, rien ne change.

## Constats

### 1. Un doublon jamais offert s'affiche « à prendre », et le bouton mène à un refus certain (à corriger)

- **Où** : `src/app/apporteur/dossier/[id]/[jeton]/demandes/appel/construire-appel.ts:97-101` ; la lecture `lecture.ts:195-228` ne lit pas `promesseClientAt`.
- **Scénario (exécuté sur Postgres)** : demande `appel_v4` de l'apporteur, sans prise, `gardeJusquAt` à venir, `promesseClientAt` vide (cas prévu par le code : `echeance-appel.ts:21` et `:225` « doublon, jamais offert au client » ; `garde-clic.ts:157` « un doublon n'a pas d'offre à prendre »). La carte rend `etat = offre`, vue `offre`, `actif = true` (bouton « Prendre »). Le clic rend `?refus=non_prenable` (`appel-gestes.ts`, prise : `if (!d.promesseClientAt) return refus("non_prenable")`), sans écriture. Le bandeau tombe sur le texte de réserve, la carte reste « à prendre » : la personne peut recliquer sans fin, et voit une offre qui ne lui a jamais été faite. Aucune donnée du client n'est exposée.
- **Correctif proposé** : lire `promesseClientAt` dans `lireDemandesPourEspace`, l'ajouter à `EntreeAppel`, et dans la branche « demande neuve » exiger une promesse client lisible (sinon `inconnu()`, texte neutre) ; ajouter le cas au test « 1 bis » de `lecture-appel.spec.ts` et au test Postgres. Le régime de garde traite déjà ce cas à part (`garde-lecture.ts:71-81`).

### 2. En-tête du moteur devenu faux (mineur, documentation)

- **Où** : `src/server/equipe/demandes/appel-gestes.ts:4` : « NON BRANCHÉ : aucune page ni action ne l'importe ».
- **Scénario** : après la PR, `gestes.ts` l'importe et les actions de l'espace l'atteignent. Un relecteur qui se fie à l'en-tête sous-estimera la portée d'un changement du moteur.
- **Correctif proposé** : remplacer la ligne par « Branché dans l'espace apporteur par `demandes/appel/gestes.ts` (prise, essai, contact) ».

### 3. Hors diff, pour information : après un contact noté, la carte ne montre plus les coordonnées

- **Où** : `construire-appel.ts:80-91` (inchangé par la PR) ; `lecture.ts` vide alors aussi les champs à plat.
- **Scénario (exécuté)** : prise, contact noté, relecture juste après puis après l'heure limite : état « contact », aucune coordonnée. La règle unique `coordonneesMasquees` (`masque-coordonnees.ts`) les autorise pourtant une fois le contact noté. Le commentaire du code dit que c'est voulu (« coordonnées jamais montrées »). Ce n'est pas une fuite, c'est l'inverse : à trancher si la règle attendue est « visibles tant que l'option court **ou** que le contact est noté ».
- **Correctif proposé** : aucun dans cette PR ; décision produit, puis alignement de la carte sur le masque unique si elle est confirmée.

## Non vérifié

- La suite Playwright ajoutée (`tests/e2e/apporteurs-ui/28-gestes-appel-espace.spec.ts`) n'a pas été lancée (pas de build ni de serveur dans cette relecture) ; l'outil `monde-appel.ts` a été lu (gardes de base locale et de nom de base présentes).
- Rendu visuel réel du panneau `Feuille` au-dessus de 768 px (raisonnement sur les classes seulement, pas de capture).
- Débit (`checkRateLimit`) et adresse IP : remplacés par des doublures dans les tests Postgres, comme dans le test de la PR.
- Traces `teamMemberEvent` : non écrites dans le bac à sable (le membre semé n'existe pas, clé étrangère) ; leur contenu a été relu dans le code, pas en base.
- Garde d'emprunt réelle : relue dans le code ; exécutée seulement via sa doublure.
- Budgets de poids du bundle et `next build` : non lancés.
