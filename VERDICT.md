# Verdict — signature directe du contrat 2.11 par un nouvel apporteur

- PR : #4208 (brouillon), base `claude/avenant-2-11-parcours`, branche `claude/signature-2-11`.
- Tête relue : `3efd0758fe`.
- Verdict : **BON AVEC RÉSERVES** (réserves de mise en service, aucune sur le code éteint).

## Plan (écrit avant de coder)

### Lecteurs de la version à signer (avant la signature)

| Lecteur                                            | Fichier                                                       | Aujourd'hui                                                                        | Après                                                                                                 |
| -------------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Écran de signature (texte affiché + empreinte lue) | `src/app/apporteur/dossier/[id]/[jeton]/_vues/VueAccueil.tsx` | `texteDuContrat(valeurs)` = 2.9                                                    | texte de la version choisie par la fonction unique                                                    |
| Cases affichées                                    | `DossierEnLigne.tsx` (liste `ACCEPTATIONS`)                   | libellé 2.9 (« premier rendez-vous tenu »)                                         | libellé de la version affichée (`texteAcceptation(cle, version)`)                                     |
| Aperçu PDF avant signature                         | `.../contrat/route.ts`                                        | `texteDuContrat(valeurs)` sans version                                             | texte + version choisis par la même fonction                                                          |
| Signature serveur                                  | `src/features/apporteurs-reseau/signature.ts`                 | `texteDuContrat(valeurs)`, `version: CONTRAT_VERSION_EN_SERVICE`, PDF sans version | version relue côté serveur au clic ; empreinte comparée ; PDF, preuve et `version` de la même version |

### Lecteurs de la version signée (après la signature)

| Lecteur                 | Fichier                                                              | Constat                                                                                        |
| ----------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Contresignature console | `verification.ts` (`sig.texte` archivé, `sig.version`)               | lit le texte archivé et sa version : rien à changer                                            |
| PDF et certificat       | `contrat-pdf.tsx` (`Certificat`, `texteAcceptation`, `deuxCases`)    | à alimenter avec `version` 2.11 à la signature                                                 |
| Preuve                  | `signatureApporteur` (`version`, `texte`, `texteSha256`)             | porte la version choisie                                                                       |
| Clé R2                  | `cleContratApporteur(id, sha)`                                       | dépend de l'empreinte : une 2.11 n'écrase jamais une pièce 2.9                                 |
| E-mails                 | `apporteur-dossier-recu` (PDF joint), `apporteur-dossier-a-verifier` | sans version dans le corps : rien à changer                                                    |
| « Mes documents »       | `VueDocuments.tsx`, `documents-remis.ts`                             | lisent le PDF et les avenants : rien à changer                                                 |
| Grille                  | `regles.ts` `GRILLE_DE_LA_VERSION`                                   | « 2.11 » absente : escalade (aucune grille). À ajouter (annexe 1 inchangée par la 2.11)        |
| Règle de validation     | `regle-attribution.ts` `regleDe`                                     | signature ≥ 2.11 → « reservation » dans les mêmes conditions qu'un titulaire de l'avenant n° 2 |
| Avenants n° 1 et n° 2   | `avenant/console.ts`, `avenant/cible.ts`                             | 2.11 → aucun avenant proposé : à verrouiller par test                                          |
| Parrainage              | `passage-quotidien.ts` (`versionContratSignee`)                      | indépendant de la version ; la version 2.11 passe le contrôle de forme                         |

### Règle unique

Une fonction pure `choisirVersionASigner({ allume, signatureAnterieure })` et sa lecture serveur `lireVersionASigner(apporteurId)` :

- interrupteur éteint → la version en service (2.9), sans aucune lecture de plus : strictement identique ;
- allumé, aucune signature antérieure → 2.11 ;
- allumé, signature antérieure ≥ 2.11 → 2.11 ;
- allumé, signature antérieure < 2.11 (dossier 2.9 renvoyé « à compléter ») → la version en service, comme aujourd'hui.

La bascule pendant la lecture est refusée par l'empreinte du texte lu (les textes 2.9 et 2.11 diffèrent) : rien n'est rendu, déposé ni écrit.

## Ce qui a été fait

- `src/features/apporteurs-reseau/version-a-signer.ts` (pur) et `version-a-signer-lecture.ts` (serveur) : la seule règle du choix de version.
- `signature.ts` : version relue au clic, texte et empreinte de cette version, `version` écrite dans la preuve, version passée au PDF (certificat et libellés des cases) seulement en 2.11. Éteint : appels et écritures identiques à avant (verrouillé : aucune lecture de plus, aucune `version` passée au PDF).
- `VueAccueil.tsx` et `contrat/route.ts` : même fonction pour le texte affiché, l'empreinte lue et l'aperçu PDF.
- `DossierEnLigne.tsx` : prop facultative `versionContrat` ; les libellés des cases viennent de `texteAcceptation(cle, version)`. Absente : libellés d'avant. Un seul bouton principal, résultat inchangé après le clic.
- `regles.ts` : `GRILLE_DE_LA_VERSION["2.11"] = "v3"` (l'annexe 1 de la 2.11 est celle de la 2.9 mot pour mot, verrouillé par test). Sans cela, une commande d'un signataire 2.11 partait en escalade « grille inconnue ».
- `contrat-v2-11.ts` : commentaire d'en-tête seulement. `CONTRAT_V2_11_MARKDOWN` et son empreinte : inchangés.

## Constats

1. **Interrupteur inopérant tant que la notice publique ne dit pas « trois ans »** — `interrupteur-contrat-2-11.ts:39`. Scénario : `APPORTEURS_CONTRAT_2_11=true` posé seul, `contrat2_11Actif()` reste faux, la 2.9 continue d'être signée. Correctif : mettre à jour la rubrique publique AVANT (garde voulue, déjà en place).
2. **Ne jamais éteindre après la première signature 2.11** — `version-a-signer.ts` et `regle-attribution.ts:41`. Scénario : interrupteur éteint après coup ; un signataire 2.11 renvoyé « à compléter » resignerait la 2.9 (éteint = strictement comme avant), et `regleReservationEnService()` redevient faux pour lui comme pour un titulaire de l'avenant n° 2. Correctif : décision de mise en service à sens unique (écrit dans l'ordre ci-dessous).
3. **Reconstruction sans archive** — `verification.ts:607`. `texteDuContrat(sig.valeurs, "2.11")` sans gabarit rendrait le texte 2.8. Sans effet : toute signature 2.11 archive son `texte` (testé), et une reconstruction fausse serait refusée par l'empreinte, jamais contresignée.
4. **Avenant « Demandes reçues par votre page » (E9a)** — `avenant-page/eligibilite.ts:36`. Un signataire 2.11 y est éligible exactement comme un titulaire de l'avenant n° 2 (même `regleDe`). Ce n'est pas un avenant n° 1 ou n° 2 ; à trancher par Will si ce n'est pas voulu.
5. **Message de bascule** — le texte existant « Le contrat a été mis à jour depuis l'affichage de cette page. Rechargez la page, relisez-le, puis signez. » est gardé (déjà verrouillé par test) ; il dit ce que demande la consigne.
6. **SIREN actif** — chemin inchangé : relu à la signature si le registre était muet à l'étape 2, contresignature bloquée tant qu'il ne confirme pas.

## Tests lancés (résultats réels)

- Rouges d'abord : `version-a-signer.spec.ts` (module absent, puis grille 2.11 absente), `signature-2-11.spec.ts` (4 rouges avant branchement).
- Verts : `version-a-signer.spec.ts` 11/11, `signature-2-11.spec.ts` 9/9, `signature.spec.ts` 35/35, `dossier-signature-2-11.spec.tsx` 3/3, `grille-selon-contrat-signe.spec.ts` 44/44.
- Postgres réel (16, migrations appliquées) : `tests/integration/apporteurs/signature-2-11-postgres.spec.ts` 4/4 (nouvel apporteur 2.11, double clic = une écriture, dossier 2.9 « à compléter » garde la 2.9, éteint = 2.9).
- Gardes retirées une fois puis remises, chaque fois rouge : version écrite (« 2.9 » en dur) en unitaire et sur Postgres ; version non passée au PDF ; lecture en base interrupteur éteint ; dossier déjà signé passé en 2.11 ; libellés des cases.
- `tsc` (crochet de commit) : vert. Prettier et ESLint des fichiers touchés : verts.
- `tests/unit/ci` en entier + `structure-document`, `rate-limit`, `limites-connexion-admin`, `delai-interne-sous-le-budget` : 251 fichiers verts, 1 sauté ; 2294 tests verts.
- `vitest related` : un ancien test tenait « 2.11 » pour une version inconnue de la grille ; aligné (2.11 → v3, « 2.12 » garde le contrôle de lecture). Relancé : coupé par la limite de 28 min après 1 512 fichiers, **aucun échec** ; le reste n'a pas été joué.

## Non joué

- `next build`, `bundle:check`, `bundle:apporteur` (seul changement client : un import de `texteAcceptation` depuis un module déjà chargé par l'écran).
- E2E Playwright, et contrôle visuel à 360 px dans un navigateur (la mise en page n'a pas changé : seul le texte d'une case change).
- Fin de `vitest related` (voir ci-dessus).

## Ordre de mise en service

1. Fusionner la base (`claude/avenant-2-11-parcours`), puis cette PR. Aucune migration, aucune forme de tâche changée : rien à craindre de la fenêtre app/worker.
2. Mettre à jour la rubrique publique « personnes présentées par un apporteur » (durée de trois ans) : sans elle, l'interrupteur reste sans effet.
3. Faire relire par Will le libellé 2.11 de la case « art. 4.5 » (`LIBELLE_ART_4_5_DEPUIS_2_11`).
4. Poser `APPORTEURS_CONTRAT_2_11=true` sur l'application ET le worker au même moment, puis redémarrer.
5. Vérifier sur un dossier d'essai neuf : écran et aperçu PDF en 2.11, signature, puis fiche console « à vérifier » : contresignature, certificat « version 2.11 ».
6. Décision à sens unique : ne plus éteindre une fois la première signature 2.11 faite (constat 2).
