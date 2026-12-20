# Verdict — relecture d'ensemble de la PR #4205 (avenant n° 2, signature du contrat 2.11)

**Tête relue : `fc057030228c41ac07e353e5995c4f7b3b5d8359`** (`claude/avenant-2-11-parcours`), contre `origin/main` `45a5283023`. Relecture seule : rien n'est poussé sur la branche de la PR.

| Question | Verdict |
| --- | --- |
| **FUSION** (interrupteur `APPORTEURS_CONTRAT_2_11` absent) | **BON** |
| **MISE EN SERVICE** (interrupteur allumé) | **BON AVEC RÉSERVES** : 3 correctifs mineurs conseillés et 4 conditions de mise en service, ci-dessous |

- Aucun défaut bloquant ni important.
- Éteint, le comportement est celui de `main` : vérifié fichier par fichier, et joué dans le navigateur.
- Allumé, tout ce qui n'avait jamais été joué l'est maintenant, et c'est vert :
  - le parcours Playwright 29 ;
  - la signature directe du contrat 2.11 à 360 px et à 1280 px ;
  - `next build`, `bundle:check` et `bundle:apporteur`.

## 1. Constats des verdicts précédents : corrigés dans la tête ?

| Constat d'origine | État dans `fc057030` |
| --- | --- |
| `relecture-4205` n° 1 : e-mails d'un n° 2 annonçant « 2.8 » une fois l'interrupteur éteint | **Corrigé.** `versionsDeLaLigne` (`console.ts`) lit la ligne sans condition d'interrupteur ; la relance d'une ligne 2.11 est refusée quand l'interrupteur est éteint (`apercuAvenant`, `relancerAvenant`). |
| n° 2 : effet du n° 2 enregistré dépendant de l'interrupteur | **Corrigé.** `reservationPorteeParLeDossier` (`regle-attribution.ts:49`) est lu par `regleDe` et par `modeDeValidation`. |
| n° 3 : version signée mal décrite pour un 2.6 passé par le n° 1 | **Corrigé.** Le texte porte « 2.6, portée à la version 2.8 par l'avenant n° 1 ayant pris effet le … » (`acceptation.ts:136-140`). |
| n° 4 : textes contractuels embarqués dans la PR | **Résolu.** Ces textes sont déjà sur `main` : `texte-avenant-2-11.ts` et `docs/contrat-apporteur-clauses.md` n'ont plus de diff, et le corps du contrat 2.11 est identique. Seul l'en-tête de `contrat-v2-11.ts` bouge : l'interrupteur est déplacé dans `interrupteur-contrat-2-11.ts`, sans changer sa logique. |
| n° 5 à 7 (ordre des lignes, libellé de la fiche, dossier incomplet au clic) | **Corrigés** (`depot.ts:67`, `console.ts:271-280`, `libelle-version-fiche.ts`, `acceptation.ts:278-302`). |
| n° 9 : « Proposer à tous » re-propose aux refus | **Corrigé pour le n° 2** (les déclinés sont exclus) ; le n° 1 garde le comportement de `main`. |
| `avenant-2-11-tests` n° 1 à 4 (dièse du titre, contrat joint non rempli, tableaux au clavier, cases avant hydratation) | **Corrigés.** Prouvé par le parcours 29 : il passe sans attendre l'hydratation, et axe ne relève rien sur la page du n° 2. |
| `avenant-2-11-corrections-finales`, réserve 1 (Playwright jamais joué) | **Levée** : voir § 5. |
| `signature-2-11` (build, poids et écran non joués) | **Levé** : voir § 5. |

## 2. Éteint = `main`

J'ai comparé chaque fichier du `git diff origin/main...fc057030`. Interrupteur éteint :

- **Signature.** `lireVersionASigner` rend la version en service sans aucune lecture en base. Le texte, l'empreinte, le PDF (sans `version`) et la preuve (`version: "2.9"`) sont identiques. **Joué :** le parcours complet éteint signe en 2.9 (preuve en base `version = 2.9`).
- **Avenant n° 1.** Inchangés : la page, les cases, la clé R2 `avenant-2.8-…`, les noms des pièces et la charge des e-mails. `versionsDeLaLigne` rend `undefined` pour une ligne 2.8, et le rendu des gabarits est identique sans `versionCible`.
- **Relances et commissions.** `GRILLE_DE_LA_VERSION["2.11"]` ne sert à personne : aucune signature 2.11 ne peut exister interrupteur éteint.
- **Réservation.** `regleReservationEnService()` vaut faux. `reservationPorteeParLeDossier` n'est vrai que pour une signature 2.11 ou un n° 2 enregistré, et aucun des deux ne peut exister sans avoir allumé l'interrupteur.
- **Console.** La fiche, la liste et « Proposer à tous » prennent les chemins d'avant ; le titre reste « Avenant 2.8 ».
- **Fusion à blanc avec `main` :** aucun conflit (`git merge-tree`).
- **Migration :** celle de la branche (`20261219230000_…`) est déjà sur `main`. La PR n'apporte aucune migration, file ou forme de tâche nouvelle.

## 3. Allumé : versions, empreintes, dates, règle

- **Signature directe 2.11.**
  - Une seule règle, `choisirVersionASigner`, est lue par l'écran, l'aperçu PDF et la signature serveur.
  - Si l'interrupteur bascule entre l'affichage et le clic, l'empreinte ne correspond plus et la signature est refusée.
  - Un dossier 2.9 renvoyé « à compléter » garde la 2.9.
- **Avenant n° 2.**
  - Signé 2.8 ou 2.9 → n° 2.
  - Signé 2.6 sans n° 1 → le n° 1 d'abord (le n° 2 n'admet que 2.8 et 2.9 ; c'est voulu).
  - Signé 2.6 avec le n° 1 enregistré → n° 2, avec `versionDepart` 2.8 et la phrase « portée à ».
- **Date d'effet.** 00:00 heure de Paris du jour de l'enregistrement. La grille et la date de bascule se lisent sur le premier avenant pris d'effet.
- **Règle de réservation.** Elle se juge à la date de **prise** du rendez-vous (`modeDeValidation`). Une réservation antérieure à l'effet reste « tenu ».
- **Exemplaire remis = texte accepté.**
  - Le PDF de l'avenant reprend `texteRempli`.
  - Le contrat 2.11 joint reprend `contratRempli`, figé au clic, avec deux empreintes : celle du modèle et celle du contrat rempli.
  - La preuve porte `casesDetail` : le libellé exact et la valeur de chaque case.
  - Écart voulu : l'écran affiche « date de votre acceptation », le texte figé porte la vraie date du clic.
- **Textes de l'avenant et du contrat :** identiques à `main`.

## 4. Cas limites, isolement, preuve

- **Double clic.**
  - Acceptation : idempotente (statut déjà décidé, écritures conditionnées au statut `propose`).
  - Signature 2.11 : une seule écriture (Postgres réel, `signature-2-11-postgres`).
  - Deux propositions simultanées : une seule passe, grâce à l'index « une ligne en cours » (`avenants-index-postgres`).
- **Dossier incomplet au clic :** refus clair, rien n'est écrit, l'équipe est prévenue.
- **Interrupteur éteint après une signature 2.11 :**
  - la règle de réservation reste acquise, car elle est lue sur le dossier ;
  - la contresignature lit le texte archivé et sa version (`verification.ts:607,652`) ;
  - mais un signataire 2.11 renvoyé « à compléter » resignerait la 2.9 (déjà signalé, d'où la condition C2). Voir aussi m1 et m2.
- **Worker plus ancien que le site :** voir la condition C3.
- **Isolement.**
  - Côté apporteur, tout passe par `lireDossierParLien` (identifiant + jeton).
  - `avenantsAcceptes(dossierId)` ne lit que ce dossier.
  - La route console `?ligne=` filtre par `apporteurId` et n'accepte qu'un UUID.
  - Aucune donnée personnelle dans les messages ajoutés.

## 5. Ce qui n'avait jamais été joué — joué ici

Bac à sable monté comme Gate B :

- `next build --webpack` avec les variables du job, puis `next start` sur ce build ;
- Postgres 16 + pgvector, migré et semé (`db:seed`) ; Redis local ;
- faux R2, faux SIRENE et faux ClamAV (`faux-services.mjs`) ; `APPORTEUR_BAC_A_SABLE=1` ;
- aucun worker : aucun e-mail ne part.

| Joué | Résultat |
| --- | --- |
| `next build` (tête telle quelle) | **vert** |
| `pnpm bundle:check` | **vert** : shell 129,43 / 139 kB, espace apporteur 105,61 / 110, somme publique 259,57 / 302, console 677,75 / 683 ; partition exacte et exhaustive |
| `pnpm bundle:apporteur` | **vert** : toutes les pages sous leur plafond |
| Playwright 29, interrupteur **éteint** | 5 sautés par la spec elle-même (voulu ; c'est aussi l'état en CI) |
| Parcours complet, interrupteur **éteint** | Signature directe **en 2.9** (vérifiée en base). L'étape 7 échoue en se reconnectant : la session admin est déjà ouverte, le formulaire attendu n'apparaît pas. Défaut de l'outillage de test, sans lien avec cette PR. |
| Playwright 29, interrupteur **allumé** | **5/5 verts** : proposition par la console, lecture à 360 px (axe sans défaut, aucun débordement), trois cases au clavier et la quatrième laissée libre, réouverture, refus. Joué sur un second build, avec une phrase « trois ans » ajoutée en local à la notice pour lever la garde, puis **annulée** (jamais commise). |
| Signature directe 2.11 à **360 px** et **1280 px** (sonde temporaire, supprimée ensuite) | **Verte** aux deux largeurs : texte 2.11 affiché, libellé 2.11 de la case « art. 4.5 », aperçu PDF 200 `application/pdf`, signature → preuve en base `version = 2.11` avec le texte 2.11, aucun débordement horizontal. Axe à 360 px : 1 défaut `scrollable-region-focusable` (m3, déjà présent sur `main`). |

**Non joué :** la contresignature d'un dossier 2.11 dans le navigateur. Le certificat « version 2.11 » est couvert par les tests unitaires (`signature-2-11.spec.ts`) et par le contrôle manuel de l'étape 5 de la mise en service.

## 6. Tests unitaires et d'intégration (résultats réels)

| Lancé | Résultat |
| --- | --- |
| `src/features/apporteurs-reseau/avenant`, `regle-attribution`, `signature-2-11`, `version-a-signer`, `grille-selon-contrat-signe`, `contrat-2-11-*`, `pieces-annoncees-sont-jointes`, gabarit `apporteur-avenant-2-11`, worker `email-worker-avenant-version-cible` | 29 fichiers, **481 verts** |
| Postgres 16 réel : `signature-2-11-postgres`, `avenant-2-11-parcours-postgres`, `avenants-index-postgres` | **15/15 verts** |
| `tests/unit/ci` en entier + `structure-document`, `rate-limit`, `limites-connexion-admin`, `delai-interne-sous-le-budget`, `aucun-e-mail-ne-parle-de-financement-tiers.spec.tsx` | **252 fichiers verts, 1 sauté ; 2 307 tests verts, 11 sautés** |

## 7. Constats

### Bloquant / important

Aucun.

### Mineurs (à corriger avant d'allumer ; sans effet interrupteur éteint)

**m1. « Mes documents » nomme « Avenant 2.8 » un avenant n° 2 si l'interrupteur est éteint après coup.**

- **Où :** `src/app/apporteur/dossier/[id]/[jeton]/_vues/VueDocuments.tsx:175` (chemin éteint : `avenant28Affiche`) et `:48` (fichier nommé `Avenant-2.8-Axion-IA.pdf`).
- **Scénario :** interrupteur allumé, un signé 2.9 accepte le n° 2 ; puis l'interrupteur est éteint.
- **Résultat :**
  - l'espace affiche « Avenant 2.8 (accepté le …) — La version 2.8 de votre contrat » ;
  - le PDF se télécharge sous le nom `Avenant-2.8-…` ;
  - pour un apporteur 2.6, le n° 1 n'apparaît plus.
- **Correctif :** au choix,
  - utiliser `avenantAffiche` au lieu de `avenant28Affiche` (rendu identique pour une ligne 2.8), et nommer le PDF par `nomsDesPieces(avenant.versionCible).avenant` ;
  - ou passer par `avenantsRemis` dès qu'une ligne `versionCible = "2.11"` existe, quel que soit l'interrupteur.

**m2. « Proposer à tous », bloc n° 2 : si l'interrupteur s'éteint entre l'aperçu et la confirmation, c'est l'avenant n° 1 qui part.**

- **Où :** `src/features/apporteurs-reseau/avenant/console.ts:299` (`lireEligiblesAvenant`) et `:668` (`proposerAvenantATous`) : interrupteur éteint, `numero` est ignoré.
- **Scénario :** page ouverte interrupteur allumé ; l'équipe clique « Proposer l'avenant n° 2 (version 2.11) à tous » après une extinction.
- **Résultat :**
  - les signés 2.6 reçoivent l'avenant n° 1, sous un bouton qui annonçait le n° 2 ;
  - l'aperçu, lui aussi, liste les éligibles au n° 1 sous le titre du n° 2.
- **Correctif :** dans les deux fonctions, interrupteur éteint et `numero === 2` → `{ ok: false, message: "Le contrat 2.11 n'est pas ouvert." }`. Ajouter un test.

**m3. Tableaux du contrat non atteignables au clavier sur l'écran de signature (360 px).**

- **Où :** `src/app/apporteur/dossier/[id]/[jeton]/_vues/VueAccueil.tsx:1023` : `<ContratLisible texte={texte} />` sans `tableauxAuClavier`.
- **Constat :** déjà présent sur `main` pour la 2.9 (mêmes tableaux d'annexe) ; la signature 2.11 en hérite. Axe le relève (`scrollable-region-focusable`), mesuré par la sonde.
- **Correctif :** passer `tableauxAuClavier` sur cet écran, au moins quand `choix.gabarit` est présent, pour ne pas toucher le rendu 2.9, verrouillé octet pour octet.

### Détails sans gravité

- **E-mail « avenant proposé » d'un n° 2 pour un apporteur 2.6 + n° 1.** Il dit « vous avez signé la version 2.8 » : la charge `versionSignee` reçoit la version en vigueur (`console.ts:423`, `preparerEmailAvenant`). Le texte figé de l'avenant, lui, est exact. Correctif : mettre la version signée dans `versionSignee`, et garder `depart` pour la version en vigueur.
- **Commentaire orphelin** dans `avenant/page.tsx` (« Le texte de l'avenant n° 2 rempli pour la lecture… » placé au-dessus de la constante `DATE_ACCEPTATION_AVANT_CLIC`).

## 8. Conditions de mise en service (dans cet ordre)

1. **C1 — Notice publique.** Mettre à jour la rubrique « personnes présentées par un apporteur » (« trois ans à compter de »). Sans elle, `contrat2_11Actif()` reste faux même avec la variable posée.
2. **C2 — Allumage à sens unique.** Dès la première signature 2.11 ou le premier n° 2 enregistré, ne plus éteindre. Sinon : un dossier renvoyé « à compléter » resignerait la 2.9, et m1 et m2 deviennent possibles.
3. **C3 — Le worker d'abord.** Ne poser la variable qu'une fois le **worker** en ligne avec cette tête. Un worker plus ancien ignore `versionCible` et rendrait « version 2.8 » dans les e-mails du n° 2 ; le nom de gabarit ne change pas, donc `gabaritRepli` ne joue pas.
4. **C4 — Les deux conteneurs ensemble.** Poser `APPORTEURS_CONTRAT_2_11=true` sur l'application **et** sur le worker au même moment, puis redémarrer : `regleDe` et `modeDeValidation` lisent l'interrupteur des deux côtés. Ensuite, sur un dossier d'essai : signature, contresignature, certificat « version 2.11 ». Faire relire au préalable par Will le libellé 2.11 de la case « art. 4.5 ».

Corriger m1 à m3 avant C2 est conseillé. Ce sont de petites PR, sans effet sur la fusion.
