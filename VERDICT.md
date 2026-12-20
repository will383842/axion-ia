# Verdict — corrections finales du parcours de l'avenant n° 2

**Tête relue : `13f7fc0355`** (`claude/avenant-2-11-corrections-finales`, PR #4212 en brouillon, base `claude/avenant-2-11-parcours`).

**Verdict : BON AVEC RÉSERVES.** Tous les points demandés sont faits et poussés ; les réserves portent sur ce qui n'a pas pu être joué.

## Ce qui est fait

1. **Versions des e-mails lues sur la ligne** (`console.ts`, `versionsDeLaLigne`) : sans condition d'interrupteur ; une ligne n° 1 garde exactement sa charge d'avant. Interrupteur éteint, la relance (et son aperçu) d'une ligne 2.11 est refusée avec un message clair, sans écriture ni e-mail.
2. **Effet de l'avenant enregistré** (`regle-attribution.ts`, plus petit changement : une fonction `reservationPorteeParLeDossier` et deux conditions) : contrat signé en 2.11 ou avenant en vigueur à la date jugée qui vise 2.11 ⇒ `reservation`, quels que soient l'interrupteur et la notice. « Peut-on proposer ? » reste sous `contrat2_11Actif()`. L'interrupteur « la réservation suffit » garde son rôle. Les trois lignes du tableau de la relecture rendent `reservation` ; sans n° 2 enregistré ni contrat 2.11 signé, rien ne change.
3. **Version signée portée** (`acceptation.ts`) : pour un signé 2.6 avec l'avenant n° 1 en vigueur, `VERSION_SIGNEE` devient « 2.6, portée à la version 2.8 par l'avenant n° 1 ayant pris effet le <date> » ; date de contresignature et empreinte restent celles du contrat signé ; le contrôle des versions admises porte sur la version en vigueur. Phrase complète vérifiée ; le PDF et la preuve reprennent le texte figé, donc la même phrase. Sans avenant n° 1 : rendu identique.
4. **Textes validés** : `git diff origin/main -- texte-avenant-2-11.ts` est vide (vérifié).
5. **Ordre des lignes éteint** (`avenantActif`, `lireAvenantsDesApporteurs`) : ligne en cours d'abord, puis numéro décroissant. **Remplissage en échec au clic** : refus « Votre dossier est incomplet, écrivez-nous. », rien d'écrit, équipe prévenue par `signalerErreurReseau`.
6. **« Proposer à tous » du n° 2** exclut un apporteur qui a décliné ce même avenant ; un par un reste possible ; n° 1 inchangé.
7. **Titre `# ` du PDF** rendu comme un titre.
8. **Contrat 2.11 joint lisible** : au clic, le contrat rempli (texte et empreinte) est figé dans la preuve à côté de l'empreinte du modèle ; le PDF joint utilise ce texte, son pied nomme « empreinte du modèle » et « empreinte du contrat rempli », et le certificat nomme aussi l'empreinte du contrat rempli. Clé de PDF propre (empreinte du texte rempli dans le nom). Preuve sans ce champ : comportement d'avant. N° 1 inchangé.
9. **Tableaux au clavier et cases avant hydratation** : région défilante nommée (`tabindex`, `role`, `aria-label`) sur l'avenant n° 2 seulement (le rendu des autres écrans reste identique octet pour octet, test existant) ; l'état réel des cases est relu au premier rendu puis repris au montage, sans écart d'hydratation. Le scénario Playwright n'attend plus l'hydratation et n'écarte plus la règle axe.

## Constats

- **Aucun bloquant.**
- **Réserve 1 :** Playwright `29-avenant-2-contrat-2-11` n'a pas été joué ici (serveur de développement, graine et réglage local de la notice non montés dans ce passage). Les tests de composant couvrent le même comportement (hydratation réelle en jsdom, page rendue). À jouer avant d'allumer.
- **Réserve 2 :** `lireAvenantUnEnVigueur` fait une lecture de plus sur la page de l'avenant n° 2 et au clic (n° 2 seulement).
- Conflit avec la routine de signature directe : `git merge-tree` entre cette tête et `origin/claude/signature-2-11` ne rend aucun conflit. `signature.ts`, `contrat-v2-9.ts` et l'écran de signature ne sont pas touchés.

## Gardes retirées une fois (le test rougit, la garde est remise)

| Garde retirée                               | Résultat     |
| ------------------------------------------- | ------------ |
| versions lues avec condition d'interrupteur | 1 test rouge |
| relance 2.11 refusée éteint                 | 1 rouge      |
| effet lu sur le dossier                     | 2 rouges     |
| version signée portée                       | 1 rouge      |
| ligne en cours d'abord (dépôt)              | 2 rouges     |
| ligne en cours d'abord (liste)              | 1 rouge      |
| échec de remplissage attrapé                | 1 rouge      |
| déclinés exclus                             | 1 rouge      |
| contrat rempli figé dans la preuve          | 1 rouge      |
| PDF joint rempli                            | 1 rouge      |
| titre `# `                                  | 1 rouge      |
| pied à deux empreintes                      | 1 rouge      |
| cases relues avant hydratation              | 1 rouge      |

## Tests lancés (résultats réels)

- `src/components/dossier-en-ligne`, `src/app/apporteur`, `src/features/apporteurs-reseau`, `src/lib/email` : 885 fichiers ; 2 échecs trouvés (rendu octet pour octet du contrat, appel à trois arguments) corrigés ; les deux fichiers relancés verts.
- `tests/unit/ci` en entier : 247 fichiers verts, 1 sauté ; 2 264 tests verts.
- `tests/unit/a11y/structure-document.spec.ts`, `src/lib/rate-limit.spec.ts`, `src/lib/limites-connexion-admin.spec.ts`, `tests/unit/e2e-harness/delai-interne-sous-le-budget.spec.ts` : verts (ce dernier rougissait à cause de l'attente réseau du scénario 29, retirée).
- Postgres 16 réel : `avenant-2-11-parcours-postgres` et `avenants-index-postgres`, 11/11 verts.
- Typage, ESLint et Prettier : passés par le crochet de chaque commit (aucun contournement).
- Non lancé : Playwright (voir réserve 1), `next build` et poids des pages.
