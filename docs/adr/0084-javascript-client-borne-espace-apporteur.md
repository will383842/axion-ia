# ADR 0084 — JavaScript client borné dans l'espace apporteur

> **Statut** : accepté (26/12/2026). Réécrit sur ce que le code fait ; la version « proposée » du 16/12/2026 annonçait des éléments qui ne sont pas codés.

**Contexte.** L'espace V10 (`src/app/apporteur/dossier/[id]/[jeton]/_v10/`) sert d'abord sur téléphone et reste éteint tant que son réglage n'est pas posé (`src/features/apporteurs-reseau/design-v10/interrupteur-espace-v10.ts`). Certains gestes demandent un script ; le reste est rendu par le serveur.

**Décision.**

1. **HTML natif d'abord.** Les feuilles de saisie utilisent `popover`, avec un repli dans la page (`src/app/apporteur/dossier/[id]/[jeton]/_communs/Feuille.tsx`). La feuille « Plus » utilise `<dialog>` (`src/app/apporteur/dossier/[id]/[jeton]/_v10/PlusFeuille.tsx`) et la console la remplace par `<details>` (`src/app/apporteur/dossier/[id]/[jeton]/_v10/CadreV10.tsx`). Les graphiques sont des SVG sans `"use client"` (`src/app/apporteur/dossier/[id]/[jeton]/_v10/graphiques/`).
2. **Sans JavaScript.** Le but reste que chaque parcours fonctionne sans script, mais il n'est pas vérifié partout. Sans script, le bouton « Plus » du téléphone est un `<details>` qui s'ouvre (`src/app/apporteur/dossier/[id]/[jeton]/_v10/PlusFeuille.tsx`). Un test sans JavaScript couvre la carte d'appel (`tests/e2e/apporteurs-ui/29-parcours-appel-gestes.spec.ts`, cas h6) ; les autres parcours de l'espace ne sont pas vérifiés ainsi.
3. **Composants clients de l'espace V10.** Chacun porte un commentaire `use-client:` (contrôle `scripts/check-use-client.ts`, lancé par `.github/workflows/ci.yml`). Ils vivent à côté de leur écran, pas dans un dossier dédié. Dans `_v10/`, seuls `PlusFeuille.tsx` et `supports/BoutonEnvoyer.tsx` sont autorisés (`tests/unit/ci/espace-v10-regles.spec.ts`). La liste ne couvre pas les composants des pages non refaites, affichées dans le cadre V10 ou à côté (`ma-page`, `ma-page/sur-le-site`, `outils`, `avenant`), sauf ceux qui servent aussi à un écran V10. Tout composant client nouveau d'un écran V10 ajoute une ligne ici.

| Fichier                                                                  | Rôle                                                                   |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| `src/app/apporteur/dossier/[id]/[jeton]/_v10/PlusFeuille.tsx`            | feuille « Plus » (`<dialog>`, bouton retour ; `<details>` sans script) |
| `src/app/apporteur/dossier/[id]/[jeton]/_v10/supports/BoutonEnvoyer.tsx` | partage du PDF par le téléphone                                        |
| `src/app/apporteur/dossier/[id]/[jeton]/DeclarationEntreprise.tsx`       | formulaire de déclaration d'une entreprise                             |
| `src/app/apporteur/dossier/[id]/[jeton]/aide/FormulaireAide.tsx`         | formulaire d'aide                                                      |
| `src/app/apporteur/dossier/[id]/[jeton]/ma-page/ChampPhoto.tsx`          | photo : réduction avant envoi                                          |
| `src/app/apporteur/dossier/[id]/[jeton]/ma-page/RecadragePhoto.tsx`      | photo : recadrage                                                      |
| `src/app/apporteur/dossier/[id]/[jeton]/demandes/appel/IlotAppel.tsx`    | carte d'appel : décompte, envoi, focus                                 |
| `src/app/apporteur/dossier/[id]/[jeton]/demandes/appel/PiegeFeuille.tsx` | clavier et messages de saisie dans une feuille                         |
| `src/app/apporteur/dossier/[id]/[jeton]/ma-page/BoutonCopier.tsx`        | copie d'un lien                                                        |
| `src/app/apporteur/dossier/[id]/[jeton]/MonCompteBancaire.tsx`           | demande de changement de compte bancaire                               |
| `src/app/apporteur/dossier/[id]/[jeton]/DepotPiece.tsx`                  | dépôt d'une pièce                                                      |
| `src/components/dossier-en-ligne/DepotPiece.tsx`                         | dépôt d'une pièce : partie commune, sous l'enveloppe ci-dessus         |
| `src/app/apporteur/dossier/[id]/[jeton]/LienExpire.tsx`                  | demande d'un nouveau lien                                              |
| `src/app/apporteur/dossier/[id]/[jeton]/LienAide.tsx`                    | lien d'aide                                                            |
| `src/app/apporteur/dossier/[id]/[jeton]/_vues/CadreApercu.tsx`           | aperçu d'image (importé avec `_vues/VueSupports.tsx`)                  |
| `src/app/apporteur/dossier/[id]/[jeton]/_emprunt/GardeConsultation.tsx`  | consultation par l'équipe : blocage des envois                         |
| `src/app/apporteur/dossier/[id]/[jeton]/error.tsx`                       | page d'erreur (convention Next)                                        |

4. **Non codés, donc hors de cette décision** : lecture hors ligne et service worker, toast « Annuler ». La palette de commandes de la console existe déjà (`src/app/[locale]/(admin)/[adminPrefix]/AdminCommandPalette.tsx`) : elle suit le cliquet de la console (point 7), pas cette décision. Le manifeste `src/app/manifest.ts` est celui du site entier. En ajouter un demande de modifier cet ADR, et la lecture hors ligne ne devra garder en cache aucun montant ni aucune donnée de personne.
5. **Poids.** La cible de 75 Ko gz par route ne s'applique pas à l'espace : `docs/adr/0079-budget-poids-espace-apporteur-mesure-plus-5-ko.md` la remplace par « poids mesuré + 5 Ko » par page, bloquant (`pnpm bundle:apporteur`, plafonds dans `scripts/ci/plafonds-poids-apporteur.json`). Relevé existant : **132,7 Ko** de First Load JS pour les pages mesurées le 05/12/2026 (ADR 0079) ; les pages `photo` sont notées à **135,1 Ko** dans le même fichier de plafonds, sans date de mesure propre. Le poids de l'espace V10 avec son réglage allumé, et celui de chaque composant client, sont **à mesurer**.
6. **Outil de mesure.** `scripts/ci/first-load-par-route.mjs` donne le poids par route à titre informatif ; il n'est branché sur aucune étape bloquante.
7. **Pas de bibliothèque** d'interface, de graphique ou de dates pour ces composants ; les graphiques restent rendus par le serveur (`src/app/apporteur/dossier/[id]/[jeton]/_v10/graphiques/`). La console suit son propre cliquet (`docs/adr/0049-budget-de-bundle-le-public-et-la-console-ne-partagent-plus-un-seul-nombre.md`).

**Conséquences.** Une page qui dépasse son plafond fait échouer la CI (`scripts/ci/verifie-plafonds-apporteur.mjs`) ; un plafond ne monte que par un ADR (ADR 0079).
