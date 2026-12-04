# Visite de la console des apporteurs par l'interface — 4 décembre 2026

## Ce que contient ce lot

- Un test Playwright : `tests/e2e/visite-ui-console-apporteurs.spec.ts` (étiquette `@visite`).
  Il est dans `tests/e2e/` et non dans `e2e/`, parce que ce dossier `e2e/` n'existe pas et que la
  configuration (`playwright.config.ts`, `testDir`) ne lit que `tests/e2e/`.
- Ce rapport.
- Aucune correction de l'interface (la refonte est dans d'autres PR), aucune migration, aucun
  changement de `ci.yml`, de Docker ou de seuil `size-limit`.

## Comment le test visite

Il se connecte en administrateur fictif, puis **clique** : menu, liste, filtres, fiche, boutons.
Ensuite il ouvre l'espace d'un apporteur fictif et clique dans son menu. Pour chaque page : capture
pleine page à 1280 px puis à 390 px (pièces jointes du rapport Playwright), et ces contrôles :
pas d'erreur console ni de réponse 5xx, pas de défilement horizontal, liens internes < 400, aucune
image plus large que l'écran, un titre H1, aucun texte anglais, aucun « Grenoble ».

Il ne clique sur **aucun** bouton d'envoi, de décision, de contresignature, de retrait ou de
suppression. Aucun e-mail ne part.

**Il relève les défauts sans échouer.** Il tourne dans Gate B, qui bloque toutes les PR : un défaut
déjà présent les ferait toutes rougir. Les défauts sortent en pièces jointes (`defauts.json`,
`defauts.md`), en annotations, et dans `test-results/visite-ui-defauts.md`.

## ⚠️ État de la mesure : PAS ENCORE FAITE

Le test **n'a pas été lancé** dans la session qui l'a écrit : il faut une base Postgres + Redis
semées et un build de production, que cette session n'a pas. Le test a été vérifié par Prettier et
ESLint seulement. **Aucun défaut ci-dessous n'est donc un défaut mesuré à l'écran.** La colonne
« État » dit « à mesurer » tant que la CI n'a pas rendu `defauts.md`. À faire après le premier run de
Gate B : télécharger la pièce `defauts.md` du rapport Playwright et remplir le second tableau.

## Tableau page → état

| Page (cliquée depuis)                                                          | État             | Défauts constatés                                                                                                                                   | Fichier probable                                             |
| ------------------------------------------------------------------------------ | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Liste des apporteurs (menu)                                                    | à mesurer        | **Pas de barre de recherche** : seulement 5 filtres (Actifs, À vérifier, Dossier en cours, Retirés, Refusés ou terminés). Lu dans le code.          | `src/app/[locale]/(admin)/[adminPrefix]/apporteurs/page.tsx` |
| Filtres de la liste                                                            | à mesurer        | —                                                                                                                                                   | idem                                                         |
| Fiche apporteur (nom dans la liste)                                            | à mesurer        | **Pas d'onglets** : une seule longue page à sections. Les « onglets » demandés n'existent pas tels quels.                                           | `.../apporteurs/[id]/page.tsx`                               |
| Fiche — Identité et activité                                                   | à mesurer        | Les coordonnées sont dans la même section que l'identité.                                                                                           | `.../apporteurs/[id]/page.tsx` (l. 352)                      |
| Fiche — Pièces                                                                 | à mesurer        | —                                                                                                                                                   | `.../[id]/page.tsx`, `PiecesVerification.tsx`                |
| Fiche — Contrat (+ boutons « Contrat signé… »)                                 | à mesurer        | Boutons ouverts dans un nouvel onglet ; le test vérifie qu'ils répondent < 400.                                                                     | `.../[id]/page.tsx` (l. 467-477)                             |
| Fiche — Documents remis                                                        | à mesurer        | —                                                                                                                                                   | `fiche/DocumentsRemis.tsx`                                   |
| Fiche — Entreprises présentées                                                 | à mesurer        | —                                                                                                                                                   | `.../[id]/page.tsx` (l. 575)                                 |
| Fiche — Rendez-vous                                                            | à mesurer        | Le titre s'appelle « Rendez-vous Calendly ».                                                                                                        | `fiche/BlocRendezVousCalendly.tsx`                           |
| Fiche — Commissions                                                            | à mesurer        | —                                                                                                                                                   | `.../[id]/page.tsx` (l. 688)                                 |
| Fiche — Challenges                                                             | **absente**      | Aucune section « Challenges » sur la fiche (les challenges ont leur page à part).                                                                   | `.../[id]/page.tsx`                                          |
| Fiche — Historique des e-mails                                                 | à mesurer        | Section visible seulement avec le droit « e-mails ».                                                                                                | `fiche/HistoriqueEmails.tsx`                                 |
| Fiche — Journal                                                                | **absente**      | Pas de section « Journal » sur la fiche.                                                                                                            | `.../[id]/page.tsx`                                          |
| Entreprises présentées                                                         | à mesurer        | —                                                                                                                                                   | `.../apporteurs/entreprises/page.tsx`                        |
| File d'attente, annulations                                                    | à mesurer        | —                                                                                                                                                   | `.../apporteurs/entreprises/file-attente`, `annulations`     |
| Commissions, journal des commissions                                           | à mesurer        | —                                                                                                                                                   | `.../apporteurs/commissions/`                                |
| Relevés                                                                        | à mesurer        | —                                                                                                                                                   | `.../apporteurs/releves/`                                    |
| Changements de compte bancaire                                                 | à mesurer        | —                                                                                                                                                   | `.../apporteurs/changements-de-compte/`                      |
| Registre, modèles d'e-mails, challenges                                        | à mesurer        | —                                                                                                                                                   | `.../apporteurs/registre`, `modeles-emails`, `challenges`    |
| Tunnels apporteurs, trame apporteur                                            | à mesurer        | —                                                                                                                                                   | `.../tunnels/apporteurs`, `.../imprimes/trame-apporteur`     |
| « Voir l'espace de l'apporteur » (lecture seule)                               | **n'existe pas** | Aucune route de ce nom sur `main`. Non visité.                                                                                                      | à créer (hors de ce lot)                                     |
| Documents envoyés aux apporteurs                                               | **pas de page**  | Seulement le suivi d'envoi sur la fiche.                                                                                                            | `.../[id]/page.tsx` (bloc `EnvoiLienDossier`)                |
| Exports                                                                        | **n'existe pas** | Aucune page d'export dans la console des apporteurs.                                                                                                | —                                                            |
| Espace — Accueil (+ déclarer une entreprise)                                   | à mesurer        | Le formulaire est sur l'accueil, pas sur une page à part.                                                                                           | `src/app/apporteur/dossier/[id]/[jeton]/page.tsx`            |
| Espace — Entreprises, Commissions, Stats, Challenge, Documents, Factures, Aide | à mesurer        | Commissions, Stats, Factures et Challenge dépendent des interrupteurs `APPORTEUR_MES_COMMISSIONS_ENABLED` et `APPORTEUR_CHALLENGES_ESPACE_ENABLED`. | `.../[jeton]/*/page.tsx`, `EspaceCadre.tsx`                  |
| Espace — Profil (« Ma page »)                                                  | à mesurer        | Atteint par un lien `/ma-page` depuis l'accueil.                                                                                                    | `.../[jeton]/ma-page/page.tsx`                               |

## Pour lire le résultat

Après le premier run de Gate B, ouvrir le rapport Playwright, test « @visite console des apporteurs »,
pièces `defauts.md` (tableaux) et captures `*-1280` / `*-390`. Pour chaque défaut, le fichier probable
est celui de la page de la colonne ci-dessus ; une page de la console est à chercher sous
`src/app/[locale]/(admin)/[adminPrefix]/apporteurs/`.

## Suivi de la relecture de la PR #2937 (2026-12-04)

Ajustements du test seulement ; aucun code produit touché.

- **Garde de fin** : `etats.size > 3` ne pouvait jamais rougir (les pages « ABSENT » et les sections de
  la fiche y comptent). Elle exige désormais que la liste des apporteurs, la fiche et l'accueil de
  l'espace aient été réellement ouverts, et au moins 5 pages visitées (la liste, absente du menu au premier run de Gate B, est ouverte par l'adresse et signalée).
- **Erreurs console / 5xx** : relevées une fois par page (dédoublonnées), plus une par largeur d'écran.
- **Jeton d'accès** : le jeton de `/apporteur/dossier/<id>/<jeton>` est remplacé par `<jeton>` dans tout
  ce que le rapport écrit (liens morts compris).
- **Liens GET à effet de bord** : toutes les routes `route.ts` GET du périmètre ont été relues. Deux
  écrivent au journal à chaque ouverture, par conception (« qui a ouvert quoi »), et ne sont plus
  suivies par le contrôle des liens morts ni rouvertes après un clic :
  - `apporteurs/[id]/pieces/[pieceId]` : crée une ligne `ActivityLog` (`apporteur_reseau.piece_ouverte`) ;
  - `apporteurs/changements-de-compte/[demandeId]/rib` : écrit au journal `apporteur.changement_iban.rib_ouvert`.

  Ce n'est pas un défaut à corriger (la trace est voulue) ; c'est un effet de bord qu'une visite
  automatique ne doit pas déclencher à la chaîne. Les autres routes (contrat, avenant, relevés,
  autofacture, exports, PDF de l'espace) sont en lecture seule.

- **Durée** : les liens uniques de chaque page se vérifient par lots de 6 en parallèle (cache inchangé).
  Le délai propre du test reste 900 s ; la durée réelle se lira au premier run de Gate B.
