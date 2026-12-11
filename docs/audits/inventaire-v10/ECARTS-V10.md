# Écarts V10 : ce qui est codé, ce qui manque

Lecture seule, état de `main`. « V10 » = le nouveau design de l'espace apporteur, commandé par `APPORTEUR_ESPACE_V10_ENABLED` (tous les apporteurs) et `APPORTEUR_ESPACE_V10_PILOTES` (liste d'identifiants d'apporteurs qui le voient même interrupteur éteint). Lecture : `src/features/apporteurs-reseau/design-v10/interrupteur-espace-v10.ts` (`espaceV10Actif()`, `pilotesV10()`, `espaceV10Pour(id)`). Absent = éteint ; Coolify pilote, le code ne l'allume jamais.

Dossier V10 : `src/app/apporteur/dossier/[id]/[jeton]/_v10/` (noté `V10/`). Lots visibles dans le journal git de ce dossier :

- `96d965245` DS-1 « Socle V10 de l'espace (rien n'est branché) » (#3470)
- `7b85dcb27` DS-9 « Composants graphiques SVG serveur (non branchés) » (#3471)
- `34ac8b964` « Train espace n° 1 : cadre V10, écrans d'accès, Mes entreprises » (DS-2, DS-13, DS-5) (#3493)
- `3e9263ef2` / `bd8bc1d09` tests de l'état éteint (#3505, #3519)
- `77459e676` DS-27 « Ma page web » dans le menu (#3514)
- `842c8ecc9` « déploiement unique n° 3 » (#3557)
  Les noms de lots DS-n viennent des messages de commit ; je n'ai trouvé aucun document `docs/` qui liste les écrans V10 prévus (recherche de « V10 » : seul `docs/charte/CHARTE-AXION-IA-COM.md` le cite). **La liste de ce qui « devrait exister » est donc inconnue du dépôt** : ce fichier dit ce qui existe, pas ce qui manque par rapport à une maquette.

## 1. Ce qui est branché (visible quand `espaceV10Pour(id)` est vrai)

| Élément                                                                                 | Fichier                                                                                  | Branchement                                                                                                                                                       |
| --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cadre de l'espace (panneau mocha sur ordinateur, en-tête et barre du bas sur téléphone) | `V10/CadreV10.tsx`                                                                       | `EspaceCadre.tsx` ligne 285 : `if (espaceV10Pour(p.id)) return <CadreV10 {...p} />` ; donc **toutes** les pages qui utilisent `EspaceCadre` prennent le cadre V10 |
| Menu : entrée « Ma page web » après « Accueil » (DS-27)                                 | `V10/CadreV10.tsx` (+ `ESP/textes-espace.ts`)                                            | via `ongletsVisibles`                                                                                                                                             |
| « Mes entreprises » V10 (bande résumé, onglets)                                         | `V10/VueEntreprisesV10.tsx`, `V10/entreprises/BandeResume.tsx`, `OngletsEntreprises.tsx` | `ESP/entreprises/page.tsx` ligne 54                                                                                                                               |
| « Demandes reçues » V10                                                                 | `V10/VueDemandesV10.tsx`                                                                 | `ESP/demandes/page.tsx` ligne 63                                                                                                                                  |
| Écran « lien qui ne fonctionne plus »                                                   | `V10/acces/LienNeFonctionnePlus.tsx` → `EcranAcces.tsx`                                  | `ESP/page.tsx` ligne 68 (`espaceV10Actif()` seulement, pas les pilotes) ; `ESP/not-found.tsx` ligne 12 (`LienMalForme`)                                           |
| Écran « Retrouver mon espace » V10                                                      | `V10/acces/EcranAcces.tsx`, `LienEnvoye.tsx`, `PasDeMessage.tsx`                         | `src/app/apporteur/dossier/retrouver/page.tsx` ligne 30 (`espaceV10Actif()` seulement)                                                                            |
| Titre de page du layout                                                                 | —                                                                                        | `src/app/apporteur/layout.tsx` ligne 35 (titre selon `espaceV10Actif()`)                                                                                          |
| Blocs communs                                                                           | `V10/blocs/Carte.tsx`, `TuilesResume.tsx`, `EtatVide.tsx`, `EtatErreur.tsx`              | utilisés par les vues V10 ci-dessus                                                                                                                               |

Remarque : `espaceV10Actif()` (tous) est utilisé seul pour trois écrans d'accès, alors que `espaceV10Pour(id)` (pilotes compris) pilote le cadre et les deux vues. Un apporteur pilote voit donc le cadre V10 mais l'ancien écran de lien invalide.

## 2. Ce qui est codé mais PAS branché (aucune page ne l'importe, hors tests)

Vérifié par recherche des imports (hors `__tests__` et `*.spec.*`) :

| Élément                                                   | Fichier                                                                             | Constat                                                                                                                                                                                                             |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Anneau                                                    | `V10/graphiques/Anneau.tsx`                                                         | aucun import hors tests                                                                                                                                                                                             |
| Barres arrondies                                          | `V10/graphiques/BarresArrondies.tsx`                                                | aucun import hors tests                                                                                                                                                                                             |
| Aire par mois                                             | `V10/graphiques/AireMois.tsx`                                                       | importé seulement par `BarresArrondies.tsx` (lui-même non branché)                                                                                                                                                  |
| Entonnoir, Sparkline                                      | `V10/graphiques/Entonnoir.tsx`, `Sparkline.tsx`                                     | les noms « Entonnoir » et « Sparkline » existent aussi ailleurs dans le dépôt (`tunnels/_components/EntonnoirVue.tsx`, `AdminStatCard.tsx`) mais ce sont d'autres composants ; aucun import des versions V10 trouvé |
| Tableau équivalent (alternative texte des graphiques)     | `V10/graphiques/TableauEquivalent.tsx`                                              | importé par les graphiques non branchés                                                                                                                                                                             |
| Feuille                                                   | `V10/blocs/Feuille.tsx`                                                             | aucun import hors tests                                                                                                                                                                                             |
| En-tête de section                                        | `V10/blocs/EnTeteSection.tsx`                                                       | aucun import hors tests                                                                                                                                                                                             |
| Écran « accès limité »                                    | `V10/acces/AccesLimite.tsx`                                                         | aucun import hors tests                                                                                                                                                                                             |
| Écran « page bientôt »                                    | `V10/acces/PageBientot.tsx`                                                         | aucun import hors tests                                                                                                                                                                                             |
| Pastille d'initiales, bouton principal, onglets soulignés | `V10/blocs/PastilleInitiales.tsx`, `BoutonPrincipal.tsx`, `OngletsSoulignes.tsx`    | utilisés par `CadreV10.tsx` (branchés)                                                                                                                                                                              |
| Page de démonstration                                     | `V10/__tests__/demo/PageDemoV10.tsx`, `V10/graphiques/__tests__/DemoGraphiques.tsx` | tests seulement                                                                                                                                                                                                     |

## 3. Ce qui reste à l'ancien design quand l'interrupteur est allumé

Ces pages utilisent `EspaceCadre` (donc le cadre V10 autour) mais gardent leur **contenu** ancien, sans vue V10 :

| Page                                                      | Fichier                                                                            | Contenu actuel                                                                 |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Accueil                                                   | `ESP/page.tsx`                                                                     | `ESP/_vues/VueAccueil.tsx` (graphiques V10 non utilisés)                       |
| Ma page web                                               | `ESP/ma-page/page.tsx`                                                             | `FormulairePage` / `MaPageV2`                                                  |
| Commissions, Mes commissions, Factures, Stats             | `ESP/commissions`, `mes-commissions`, `factures`, `stats`                          | `ESP/_vues/Vue*.tsx`                                                           |
| Challenge, Documents, Supports, Kit réseaux, Outils, Aide | `ESP/challenge`, `documents`, `supports`, `supports/kit-reseaux`, `outils`, `aide` | `ESP/_vues/Vue*.tsx`, `OutilsCommunication`                                    |
| Avenant, Avenant page                                     | `ESP/avenant`, `ESP/avenant-page`                                                  | `Coquille` + `ContratLisible` (pas d'`EspaceCadre`)                            |
| Retrouver / compte / demande-contrat                      | `src/app/apporteur/dossier/retrouver`, `compte/...`, `demande-contrat/...`         | `retrouver` a un écran V10 ; je n'ai pas vérifié `compte` ni `demande-contrat` |

Les pages `avenant` et `avenant-page` utilisent `Coquille` : je n'ai pas vérifié si `Coquille` prend le style V10.

## 4. Ce qui manque (constaté, sans maquette de référence)

- Aucune vue V10 pour l'accueil, les commissions, les stats, les documents, les supports, le challenge : ce sont les écrans où les graphiques V10 (anneau, barres, aire) seraient utilisés, et ils ne le sont pas.
- Les écrans `AccesLimite` et `PageBientot` existent sans appelant : aucun parcours ne les affiche.
- L'écran d'accès V10 ignore la liste des pilotes (voir remarque du § 1).
- Aucun test E2E de V10 hors `tests/e2e/apporteurs-ui/23-cadre-v10.spec.ts` et `25-entreprises-v10.spec.ts`.
- Documentation : aucun fichier `docs/` ne décrit le périmètre V10 ; les seules sources sont les messages de commit et les en-têtes de fichiers.

## 5. Garde-fous « éteint = identique »

Tests qui verrouillent que l'état éteint n'a pas changé : `ESP/EspaceCadre-eteint-identique.spec.tsx`, `V10/__tests__/acces-eteint-identique.spec.tsx` (avec `acces-eteint-main.json`), `V10/__tests__/entreprises-demandes-eteint.spec.tsx`, `src/features/apporteurs-reseau/design-v10/__tests__/interrupteur-espace-v10.spec.ts`, `tests/unit/ci/coolify-drapeaux-apporteur-lisibles.spec.ts`.
