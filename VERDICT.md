# Verdict — relecture de la PR #4205 (avenant n° 2, contrat 2.11)

**Tête relue : `b4a6cf6a4f`** (`claude/avenant-2-11-parcours`), contre `origin/main` (`10992ad7`, migration #4202 déjà fusionnée).

**Verdict : À CORRIGER.**

- Interrupteur éteint, le comportement est bien celui de `main` : aucune lecture, aucun écran ni aucun e-mail ne change. Fusionner tel quel ne change rien en production.
- En revanche, quatre défauts importants se produisent dès que l'interrupteur est allumé, ou s'il est éteint après avoir été allumé. Il faut les corriger **avant d'allumer `APPORTEURS_CONTRAT_2_11`**. Les points 1 et 2 se corrigent dans cette PR ; les points 3 et 4 demandent une décision de Will.
- Aucun défaut bloquant.

J'ai tout vérifié moi-même. Le verdict précédent (`verdict/avenant-2-11-parcours`) est exact sur ce qu'il affirme, mais il ne signale pas les points 1 à 3 ci-dessous.

## Constats

### Bloquant

Aucun.

### Important

**1. Les e-mails d'un avenant n° 2 annoncent « version 2.8 » quand l'interrupteur est éteint.**

- **Où :** `src/features/apporteurs-reseau/avenant/console.ts:445`. `versionsDeLaLigne` ne transmet la version de la ligne que si `contrat2_11Actif()` est vrai. Appels touchés : l. 543 (aperçu de relance), l. 709 (relance), l. 767 (enregistrement).
- **Scénario, reproduit par une sonde :**
  1. L'interrupteur est allumé. Un apporteur signé en 2.9 reçoit l'avenant n° 2 et l'accepte.
  2. L'interrupteur est éteint (incident, retour arrière de la variable).
  3. L'équipe clique « Enregistrer ».
- **Résultat :** l'action réussit (« Acceptation enregistrée. »). L'e-mail part sans `versionCible` et dit donc « La version 2.8 s'applique à partir du … ». Les pièces jointes, elles, sont celles du n° 2 (`Avenant-2-…`, contrat 2.11).
- **Pourquoi c'est grave :** cet e-mail est la notification qui fixe la date d'effet (article 4 de l'avenant) ; il annonce une version fausse.
- **Même défaut pour la relance d'un n° 2 proposé :** l'e-mail dit « nous vous proposons la version 2.8 », alors que la page répond « rien à accepter » tant que l'interrupteur est éteint.
- **Correctif :**
  - Lire les versions **sur la ligne**, sans condition d'interrupteur : `versionCible !== "2.8"` ⇒ transmettre `{ depart, cible }`. Une ligne n° 1 garde la charge d'avant, donc « éteint = identique » tient toujours.
  - Interrupteur éteint, refuser la relance d'une ligne `2.11`, comme le fait déjà `deciderAvenant`.
  - Ajouter un test « éteint, ligne 2.11 accepté → charge avec `versionCible: "2.11"` ».

**2. L'effet d'un avenant n° 2 enregistré dépend d'un interrupteur et de la formulation de la notice publique.**

- **Où :**
  - `src/features/apporteurs-reseau/regle-attribution.ts:41-42` : `regleReservationEnService` repose sur `contrat2_11Actif()` ;
  - lecture par `modeDeValidation`, l. 263, et par `regleDe` ;
  - `contrat2_11Actif` exige en plus `noticePorteTroisAns()` (`interrupteur-contrat-2-11.ts:29,39`).
- **Scénario, reproduit par une sonde :** un apporteur signé en 2.9 a un avenant n° 2 enregistré, et un rendez-vous est réservé après la date d'effet. Avec l'interrupteur 5b allumé, le mode rendu dépend de l'interrupteur du contrat 2.11 :

  | Interrupteur 2.11 | Ligne                 | Mode rendu    |
  | ----------------- | --------------------- | ------------- |
  | allumé            | —                     | `reservation` |
  | éteint            | `rendez_vous`         | `tenu`        |
  | éteint            | marquée `reservation` | `tenu`        |

- **Conséquence :** un apporteur qui a signé la règle de la réservation la perd sans rien avoir accepté de nouveau. Cela arrive si l'on éteint la variable, ou si l'on reformule la rubrique publique (« trois ans à compter de » n'y figure plus) : `contrat2_11Actif()` redevient faux pour tout le monde, sans alerte. C'est un droit acquis qui dépend d'un réglage d'exploitation.
- **Correctif :**
  - Séparer deux choses : « peut-on **proposer** le n° 2 ? » reste sous `contrat2_11Actif()` ; « le n° 2 **enregistré** produit-il son effet ? » se lit sur la ligne enregistrée (`versionCible` 2.11 en vigueur à la date de réservation), qui est elle-même la base contractuelle.
  - Concrètement, dans `modeDeValidation` et `regleDe`, la règle de la réservation est en service si `CONTRAT_VERSION` ≥ 2.11, **ou** si l'avenant en vigueur à la date jugée vise 2.11.
  - L'interrupteur 5b (`reservationSuffit`) garde son rôle actuel, qui est une décision déjà prise.
  - Ajouter un test « n° 2 enregistré, interrupteur 2.11 éteint → `reservation` ».

**3. L'avenant n° 2 rempli décrit mal le contrat d'un apporteur passé de 2.6 à 2.8 par l'avenant n° 1.**

- **Où :** `src/features/apporteurs-reseau/avenant/acceptation.ts:114-118`. Le remplissage pose :
  - `{{VERSION_SIGNEE}}` = `versionDepart`, c'est-à-dire la version **en vigueur**, « 2.8 » ;
  - `{{DATE_CONTRESIGNATURE}}` = la contresignature du contrat **2.6** ;
  - `{{CONTRAT_SIGNE_SHA256}}` = l'empreinte du texte **2.6**.
- **Scénario :** un apporteur signé en 2.6, avec l'avenant n° 1 enregistré, accepte le n° 2. Le texte figé dans sa preuve dit « contrat d'apporteur d'affaires en version 2.8, conclu le [date de la 2.6] (empreinte du texte signé : [empreinte de la 2.6]) ». Aucune version 2.8 n'a été conclue à cette date, et cette empreinte n'est pas celle d'un texte 2.8.
- **Pourquoi c'est important :** le document est signé et figé. On ne peut plus le corriger après coup.
- **Correctif, à décider par Will** (le modèle validé ne doit pas être modifié sans lui) :
  - soit remplir avec la version **signée** (2.6), sa date et son empreinte, et mentionner l'avenant n° 1 (date d'effet, empreinte du contrat 2.8 joint) ;
  - soit adapter le modèle pour dire « tel que modifié par l'avenant du … ».
- En attendant, un test devrait fixer ce que le texte rempli dit pour un 2.6 + n° 1.

**4. La PR embarque deux commits qui modifient des textes contractuels validés.**

- **Lesquels :** `46533e0e` et `4bbe1623`. Ils touchent `contrat-v2-11.ts` (articles 3.2, 3.3 bis, 4.5 ter, 13.5, 21, etc.), `texte-avenant-2-11.ts` et `docs/contrat-apporteur-clauses.md`. Ils viennent de `claude/contrat-2-11-corrections`, qui n'a pas de PR.
- **Risque :** les fusionner avec un titre « parcours de l'avenant n° 2 » ferait passer un changement de texte contractuel sans relecture dédiée.
- **Ce qui ne pose pas de problème :** aucun avenant n° 2 n'a jamais été proposé (l'interrupteur est éteint), donc les empreintes nouvelles ne rendent aucune ligne existante inacceptable.
- **Correctif :** ouvrir une PR dédiée pour ces deux commits (texte seul, validation de Will), la fusionner d'abord, puis fusionner `main` dans cette branche.

### Mineur

5. **`avenantActif` éteint n'a pas d'ordre** (`src/features/apporteurs-reseau/avenant/depot.ts:69-73`).
   - Si l'interrupteur a été allumé puis éteint, un apporteur peut avoir deux lignes (n° 1 enregistré, n° 2 en cours), et la ligne rendue n'est pas définie. Sur Postgres, la sonde a rendu le n° 1 dans trois états successifs, mais rien ne le garantit.
   - Même chose pour `lireAvenantsDesApporteurs` éteint (`console.ts:246`) : la dernière ligne lue l'emporte.
   - Correctif : `orderBy: { numero: "desc" }`, avec la ligne en cours d'abord, aussi en mode éteint. Le résultat est identique quand il n'y a qu'une ligne.
6. **Libellé de la fiche** (`src/app/[locale]/(admin)/[adminPrefix]/apporteurs/[id]/page.tsx:837-842`).
   - Pour un apporteur 2.6 avec le n° 1 puis le n° 2 enregistrés, la fiche affiche « Contrat 2.6 → 2.11 (avenant du [date du n° 2]) » : le n° 1 n'apparaît pas.
   - Avec le n° 1 enregistré et le n° 2 proposé, elle affiche « Contrat 2.6 ».
   - Aucun effet sur les règles. Correctif : lire la version en vigueur (`versionEnVigueur`) plutôt que la dernière ligne.
7. **Remplissage en échec au clic** (`src/features/apporteurs-reseau/avenant/acceptation.ts:229`).
   - La page de l'avenant n° 2 retombe sur le modèle si le remplissage échoue (champ du dossier manquant, `page.tsx:244`). Mais `deciderAvenant` appelle `remplirAvenantAccepte` sans l'attraper : l'apporteur obtient une erreur générique au clic au lieu d'un refus clair.
   - Correctif : attraper l'erreur et rendre un refus « dossier incomplet », sans rien écrire.
8. **Date du jour dans le texte affiché** (déjà signalé par le verdict précédent). Le texte affiché porte la date du jour, le texte figé la date du clic. L'écart n'existe que d'un jour sur l'autre. L'empreinte vérifiée est celle du modèle, comme pour le n° 1.
9. **« Proposer à tous » re-propose aux apporteurs qui ont refusé.** Ce n'est pas une régression : `main` fait de même interrupteur éteint, car seules les lignes en cours sont exclues. À trancher si l'on veut exclure une ligne `decline` récente.

## Vérifié et juste

- **Éteint = identique.**
  - Chaque nouveauté est derrière `contrat2_11Actif()`.
  - `deciderAvenant` refuse une ligne 2.11 quand l'interrupteur est éteint, avant toute écriture.
  - La page affiche « pas encore prête ».
  - La charge des e-mails du n° 1 est inchangée ; le rendu HTML est identique sans `versionCible`.
  - Les clés et noms de pièces du n° 1 sont inchangés.
- **Règle d'attribution.**
  - Tous les appelants de `regleDe` et `modeDeValidation` passent la **liste** des avenants enregistrés : `presentations.ts`, `donnees.ts`, `affectation-forcee.ts`, `eligibilite.ts`, `appel-reservation.ts`, `garde-clic.ts`, `validation-rendez-vous.ts`, et `commissions.ts` / `passage-quotidien.ts` pour la grille.
  - L'avenant pris en compte est celui en vigueur à la date jugée : réservation pour `modeDeValidation`, déclaration pour `regleDe`.
  - Une réservation antérieure à l'effet reste « tenu ». Un n° 1 seul ne mène jamais à « réservation ».
  - La grille et la date de bascule se lisent sur le **premier** avenant pris d'effet : le n° 2 ne déplace pas la grille.
  - Un avenant seulement accepté ne compte pas.
  - Aucun apporteur sans avenant 2.11 enregistré ne reçoit la règle (aucune signature 2.11 n'existe : `CONTRAT_VERSION_EN_SERVICE` vaut 2.9).
- **Cases et preuve.**
  - Trois cases obligatoires et une facultative, non cochée d'avance (`useState([])`).
  - Contrôle refait côté serveur.
  - `casesDetail` garde le libellé exact de chaque case et sa valeur.
  - IP hachée, navigateur résumé, texte rempli et son empreinte.
  - Empreintes de l'avenant et du contrat 2.11 vérifiées au clic.
- **Pièces.**
  - Clés `avenant-2.11-…` et `contrat-2.11-…` distinctes de celles du n° 1 ; la clé de preuve est propre à chaque ligne. Aucune pièce du n° 1 n'est écrasée, ce que le test Postgres confirme.
  - La route de la console filtre `?ligne=` par l'identifiant de l'apporteur.
- **Concurrence.**
  - Trois acceptations simultanées donnent une seule écriture (Postgres réel).
  - Acceptation contre retrait : les deux écritures sont conditionnées au statut `propose`, une seule passe.
  - Deux propositions simultanées : l'index « une ligne en cours » rend P2002, transformé en `deja_actif`, et aucun second e-mail ne part.
  - Un second n° 2 enregistré est refusé par la base.
  - « Proposer à tous » rejoué : même chemin.
- **Cloisonnement.**
  - L'apporteur ne lit et ne signe que les lignes de son propre dossier, après vérification de son lien. « Mes documents » lit `avenantsAcceptes(dossierId)`.
  - « Voir en tant que » est refusé avant toute lecture (chemin inchangé).
  - Les messages d'erreur et les traces ajoutés ne contiennent que des versions, aucune donnée personnelle.

## Conflit avec la PR #4203 (`claude/appel-avenant`, tête `ee5b3d3f`)

J'ai fait une fusion à blanc dans ce bac à sable ; rien n'a été poussé.

- **`regle-attribution.ts` : fusion automatique, sans conflit.**
  - #4203 ajoute `debutDePrise` et `receptionDemandeAppel` dans `rendezVousRecevable`.
  - #4205 ajoute `regleReservationEnService` (verrou de `regleDe` et `modeDeValidation`).
  - Les deux zones sont distinctes ; les tests de la règle passent sur l'état fusionné.
- **`apporteur-avenant.tsx` : un seul conflit, dans `interface Payload`.** Pour le résoudre sans rien perdre :
  1. Garder les **trois** champs : `versionCible` (#4205), puis `avenant` et `texteAvenant` (#4203).
  2. Fermer l'interface, puis garder `cibleDe` (#4205), puis `VARIANTE_AVENANT_APPEL`, `TAILLE_MAX_COPIE_AVENANT_APPEL`, `estVarianteAppel` et `copieAvenantAppel` (#4203).
  3. Dans `ApporteurAvenantEnregistreEmail`, le retour anticipé `if (estVarianteAppel(payload)) return <AvenantAppelEnregistre …/>` (#4203) reste **en premier**, avant `const cible = cibleDe(p)` (#4205). Ce code se fusionne tout seul.
  4. `COPY_AVENANT` se fusionne aussi tout seul : `enregistreAppel` (#4203) et `previewVersion` / `documentsVersion` (#4205) coexistent.
- **Résultat sur l'état fusionné :**
  - `tsc --noEmit` : propre ;
  - `src/lib/email/templates` en entier, `regle-attribution.spec.ts`, `effet-avenant-2-11.spec.ts` et `tests/unit/ci` : 359 fichiers (358 verts, 1 sauté), 8 309 tests verts, 11 sautés ;
  - les 40 fichiers de test unitaires modifiés par #4203 : 861 tests verts.
- **Ordre conseillé :** fusionner l'une, puis fusionner `main` dans l'autre (jamais de rebase) en appliquant la résolution ci-dessus.

## Tests réellement lancés (tête `b4a6cf6a4f`)

| Ce qui a été lancé                                                                                                                                                                                                         | Résultat                                                   |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `cible`, `acceptation-2-11`, `console-2-11`, `effet-avenant-2-11`, `avenant-2-11`, `regle-attribution.spec.ts`, dossier de la page `avenant/` (`AcceptationAvenant-2-11`, `page-2-11`…), `apporteur-avenant-2-11.spec.tsx` | 12 fichiers, 179 tests verts                               |
| `src/features/apporteurs-reseau/avenant` en entier, `regle-attribution`, `contrat-2-11-texte`, `contrat-2-11-corrections-2`, `pieces-annoncees-sont-jointes`, `src/lib/email/templates/__tests__`                          | 106 fichiers, 2 893 tests verts                            |
| Postgres 16 réel (migrations appliquées sur base neuve) : `avenant-2-11-parcours-postgres.spec.ts` et `avenants-index-postgres.spec.ts`                                                                                    | 11/11 verts                                                |
| `tests/unit/ci` en entier, `tests/unit/a11y/structure-document.spec.ts`, `src/lib/rate-limit.spec.ts`, `src/lib/limites-connexion-admin.spec.ts`, `tests/unit/e2e-harness/delai-interne-sous-le-budget.spec.ts`            | 251 fichiers verts, 1 sauté ; 2 294 tests verts, 11 sautés |
| `tsc --noEmit` (projet entier)                                                                                                                                                                                             | propre                                                     |

**Sondes temporaires**, écrites pour cette relecture puis supprimées (rien n'est poussé) :

- e-mails du n° 2 interrupteur éteint (point 1) : la charge part sans `versionCible` ;
- `modeDeValidation` allumé puis éteint (point 2) : `reservation`, puis `tenu` ;
- ordre de `avenantActif` éteint sur Postgres (point 5) : le n° 1 est rendu, mais l'ordre n'est pas garanti.

**Non lancés :**

- Playwright ;
- rendu réel des PDF ;
- `next build` et poids des pages ;
- Prettier et ESLint : la relecture n'a modifié aucun fichier du code.
