# BON AVEC RÉSERVES — tête `785cb66bab10364ac5f67a119dadc486c43835cc` (PR #4205, `claude/avenant-2-11-parcours`)

Relecture courte après les corrections m1 et m2 et la réunion avec `main`. Le reste de la PR (état `fc05703022`) avait déjà été jugé BON (`verdict/relecture-4205-finale`) et n'est pas relu ici. Rien n'a été poussé sur la branche de la PR.

| Question                                                             | Verdict                                                                                                                                                                       |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Bloque la fusion** (interrupteur `APPORTEURS_CONTRAT_2_11` absent) | **Non. BON.** Éteint, rien ne change pour un apporteur actuel (contrats 2.6, 2.8, 2.9, 2.10).                                                                                 |
| **Avant la mise en service** (interrupteur allumé)                   | **BON AVEC RÉSERVES** : m3 n'est pas fait ; un test manque pour m1 (R2) ; un détail de libellé en console (R3). Les conditions C1 à C4 du verdict précédent restent valables. |

## 1. Corrections m1, m2, m3 (`git diff fc05703022 432b8ceb32`)

### m1 — « Mes documents » et fiche console d'un avenant n° 2, interrupteur éteint après coup : **corrigé**

- `VueDocuments.tsx:181` passe par `avenantAffiche`. Pour une ligne 2.8, il rend exactement `avenant28Affiche` (`documents-remis.ts:297-298`) : rien ne change pour un apporteur actuel.
- `VueDocuments.tsx:79-82` : le PDF s'appelle `Avenant-2.11-Axion-IA.pdf` d'après la version **enregistrée sur la ligne**, pas d'après l'interrupteur. Une ligne 2.8 garde le nom `Avenant-2.8-Axion-IA.pdf`.
- `VueDocuments.tsx:200-203` : une ligne `versionCible = "2.11"` suffit pour lister tous les avenants remis. Le n° 1 d'un apporteur parti d'un contrat 2.6 réapparaît donc aussi quand l'interrupteur est éteint.
- `console.ts:346` (`lirePdfAvenant`) : `ligneId` est lu quel que soit l'interrupteur, toujours filtré par `apporteurId` et par les statuts actifs. L'isolement est le même qu'avant.
- `BlocAvenant.tsx:176` et `:277`, et la fiche `apporteurs/[id]/page.tsx:946` : le titre et le lien « Avenant n° 2 (PDF) » suivent la ligne. Une ligne 2.8 reste « Avenant 2.8 (PDF) ».

### m2 — la version montrée à l'aperçu doit être celle qui part au clic : **corrigé, et plus large que demandé**

- « Proposer à tous » : un numéro reçu alors que l'interrupteur est éteint est refusé, à deux endroits :
  - `console.ts:691` (`proposerAvenantATous`) ;
  - `console-actions.ts:109-110` (`apercuTousEligiblesAction`).
- Proposition et relance à un seul apporteur : l'aperçu rend `versionCible`. `BlocAvenant.tsx:87` la renvoie au clic, et le serveur la compare :
  - `console.ts:605-607` quand l'interrupteur est éteint (avec 2.8 attendu) ;
  - `console.ts:646-647` quand il est allumé (avec l'avenant éligible à cet instant) ;
  - `console.ts:742-743` pour une relance (avec la ligne relue).
- Si les versions diffèrent : `MESSAGE_VERSION_CHANGEE`, et rien n'est écrit ni envoyé.
- Éteint, l'aperçu d'avant rend `versionCible = "2.8"` et le clic l'accepte : le parcours de l'avenant n° 1 est inchangé. Sans `versionAffichee`, le comportement est celui d'avant.
- **Contre-épreuve :** j'ai retiré les deux gardes de `console.ts` (lignes 605-606 et 691). Deux tests de `console-2-11.spec.ts` rougissent. Les gardes sont remises.

### m3 — tableaux du contrat au clavier sur l'écran de signature : **NON FAIT**

- `src/app/apporteur/dossier/[id]/[jeton]/_vues/VueAccueil.tsx:1033` affiche toujours `<ContratLisible texte={texte} />`, sans `tableauxAuClavier`. Aucun commit de `fc05703022..785cb66bab` ne touche ce fichier.
- **Ne bloque pas la fusion** : le défaut existe déjà sur `main` pour la 2.9.
- **Avant la mise en service** (R1) : l'écran de signature 2.11 en hérite, et axe le relève à 360 px (`scrollable-region-focusable`).
- **Correctif :** `tableauxAuClavier={Boolean(choix.gabarit)}`, ou l'équivalent selon la variable disponible dans la vue. Le rendu 2.9, verrouillé octet pour octet, ne bouge pas. Ajouter un test de rendu qui exige `tabindex="0"` sur les tableaux quand le gabarit 2.11 est présent.

## 2. Réunion avec `main` (second parent `85ed8d2a2b`)

**Conflits réglés à la main : justes.**

- `regle-attribution.ts:19` : seule la ligne d'import entrait en conflit. Elle garde `contrat2_11Actif` (la branche) et `debutDeLIntervalle` (`main`).
  - `rendezVousRecevable` (`:543-566`) applique la borne basse « réception de la demande d'appel » aux deux modes, réservation 2.11 et rendez-vous tenu.
  - C'est déjà l'état de `main`, où `modeReservation` existait avant la PR (`reception-appel.spec.ts:156,178` le couvre).
- `apporteur-avenant.tsx:41-73` : les deux ajouts au `Payload` sont juxtaposés. D'un côté `versionCible` et `cibleDe`, pour l'avenant n° 2 ; de l'autre `texteAvenant` et `copieAvenantAppel`, pour l'avenant « option d'appel ». Aucun mélange :
  - `ApporteurAvenantAppelEnregistreEmail` (`:206`) ne lit ni `versionCible` ni `cibleDe`, et exige la marque de version `option-appel-v1` ;
  - `ApporteurAvenantEnregistreEmail` (`:235`) ne lit pas `texteAvenant` ;
  - les deux gabarits restent distincts dans le registre (`templates/index.tsx:1063` et `:1068`).

**Les deux avenants ne peuvent pas être confondus : vérifié.**

- **Stockage :**
  - l'avenant « option d'appel » vit dans `TeamPageAvenant` (`team_page_avenants`, version `option-appel-v1`) ;
  - les avenants n° 1 et n° 2 vivent dans `ApporteurAvenant` ;
  - `avenant-page/**` n'écrit jamais dans `apporteurAvenant` (le test `avenant-page.spec.ts:370` l'interdit), et `avenant/**`, `regle-attribution.ts` et les vues de l'espace ne lisent jamais `teamPageAvenant`.
- **Lecture de la version :**
  - `versionContratPourAvenantAppel` (`texte-option-appel.ts:190`) prend la plus haute entre la version signée et la version d'un avenant de contrat enregistré en vigueur. Elle n'admet que 2.8, 2.9 et 2.11.
  - Un apporteur passé en 2.11 par le n° 2 peut donc recevoir l'option d'appel. C'est l'usage voulu, et `option-appel-parcours.spec.ts:327-342` le teste.
  - Dans l'autre sens, l'option d'appel ne modifie ni la version signée, ni `reservationPorteeParLeDossier`, ni `dateEffetAvenant`.
- **Écrans :** chacun a sa route (`avenant/`, `avenant-appel/`, `avenant-page/`). « Mes documents » ne liste que les lignes `ApporteurAvenant`.
- **PDF :** les clés et les noms de fichier sont séparés (`nomsDesPieces(versionCible)` d'un côté, le dépôt de `avenant-page` de l'autre).

## 3. Interrupteur absent : rien ne change pour un apporteur actuel

Chaque changement de `fc05703022..785cb66bab`, relu interrupteur éteint et sans ligne `versionCible = "2.11"` (aucune ne peut exister sans l'avoir allumé) :

- **Espace apporteur :** même titre, même description et même nom de PDF pour une ligne 2.8. `remis` vaut `null`, comme avant.
- **Console :**
  - les libellés « État : » et « Avenant 2.8 (PDF) » ne changent pas ;
  - l'aperçu puis le clic envoient « 2.8 », qui est accepté ;
  - « Proposer à tous » sans numéro garde le chemin d'avant.
- **Signature :** `lireVersionASigner` rend `{ version: "2.9" }` sans lire la base (`version-a-signer.spec.ts:26-33`). La preuve porte `version: "2.9"`, et le PDF ne reçoit aucune version, donc le certificat dit `CONTRAT_VERSION_EN_SERVICE`, c'est-à-dire « 2.9 ».
- **Règle d'attribution :** la réunion ne change rien à `reservationPorteeParLeDossier` ni à `regleReservationEnService`.

## 4. Dernier commit `785cb66bab` (`securite-dossier.spec.ts`)

- L'ancienne attente `toContain("version: CONTRAT_VERSION")` ne passait sur `main` que parce qu'elle trouvait un **préfixe** de `version: CONTRAT_VERSION_EN_SERVICE`. Elle était déjà faible.
- Les deux nouvelles attentes, `{ version: choix.version }` (certificat, `signature.ts:213`) et `texteSha256: sha256, version: choix.version,` (preuve, `signature.ts:235-236`), imposent que le certificat et la preuve lisent **la même variable**, choisie une seule fois (`signature.ts:194`).
- Le seul cas où le certificat ne reçoit pas `choix.version` est l'interrupteur éteint (pas de gabarit). Le PDF prend alors `CONTRAT_VERSION_EN_SERVICE` par défaut (`contrat-pdf.tsx:66`), et `version-a-signer.spec.ts:26-33` verrouille que `choix.version` vaut cette même constante dans ce cas.
- **La protection est donc la même, et plus stricte.**
- **Contre-épreuve :** j'ai remis `version: CONTRAT_VERSION_EN_SERVICE` dans la preuve. Le test rougit. La ligne est remise. Le test passe sur la tête.

## 5. Constats

### Bloque la fusion

Aucun.

### Avant la mise en service

- **R1 (m3, non fait).** `VueAccueil.tsx:1033` : voir § 1, m3.
- **R2 (test manquant pour m1).** Le second volet de m1 n'est verrouillé par aucun test : `|| avenant?.versionCible === "2.11"` à `VueDocuments.tsx:201`, qui fait réapparaître le n° 1 quand l'interrupteur est éteint.
  - **Contre-épreuve :** j'ai retiré ce morceau, et `documents-avenant-2-titre-interrupteur-eteint.spec.tsx` reste vert. Il ne fournit qu'une ligne 2.11, et le titre est déjà donné par `avenantAffiche`.
  - **Scénario non couvert :** un apporteur parti d'un contrat 2.6 a enregistré le n° 1 puis le n° 2, et l'interrupteur est éteint ensuite. Si quelqu'un retire ce morceau, le n° 1 disparaît de « Mes documents » sans qu'aucun test ne le signale.
  - **Correctif :** dans ce fichier de test, `avenantsAcceptes` rend deux lignes (2.6 → 2.8 enregistrée, puis 2.8 → 2.11 enregistrée), interrupteur éteint. Attendus : les deux titres, « contrat en vigueur 2.11 » sur la seconde seulement, et un contrat signé en « 2.6 ».
- **R3 (détail, console seulement).** `src/server/email/outbox-policy.ts:299` nomme le gabarit `apporteur-avenant-enregistre` « son acceptation de l'avenant 2.8 est enregistrée ». Pour un n° 2, la liste des e-mails de la console dira donc « 2.8 ». Le libellé est déjà sur `main`, et l'apporteur ne le voit jamais.
  - **Correctif :** un libellé neutre (« son acceptation d'un avenant au contrat est enregistrée »). Même chose pour les deux lignes au-dessus (`propose` et `relance`).
- Conditions **C1 à C4** du verdict `relecture-4205-finale` : inchangées. Corriger R1 et R2 avant C2 (allumage à sens unique).

## 6. Ce qui a été joué (résultats réels, sur la tête `785cb66bab`)

| Joué                                                                                                   | Résultat                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tsc --noEmit` (`NODE_OPTIONS=--max-old-space-size=13000`)                                             | **vert**                                                                                                                                                                         |
| Prettier `--check` sur les fichiers ajoutés ou modifiés de la PR (contre `origin/main`)                | **vert**                                                                                                                                                                         |
| ESLint sur les fichiers `.ts`, `.tsx`, `.mjs` et `.js` de la PR (63)                                   | **vert**                                                                                                                                                                         |
| Vitest `src/features/apporteurs-reseau`                                                                | 553 fichiers ; **7 208 verts**, 3 sautés, 6 à faire                                                                                                                              |
| Vitest `src/app/apporteur/dossier` + `src/components/admin/apporteurs`                                 | 265 fichiers ; **3 287 verts**                                                                                                                                                   |
| Vitest `src/lib/email` + `tests/unit/e2e-harness`                                                      | 151 fichiers ; **6 559 verts**                                                                                                                                                   |
| Vitest `tests/unit/ci` en entier                                                                       | 248 fichiers verts, 1 sauté ; **2 271 verts**, 11 sautés                                                                                                                         |
| `structure-document`, `rate-limit`, `limites-connexion-admin`                                          | **25/25 verts**                                                                                                                                                                  |
| Postgres 16 réel, migré : `avenant-2-11-parcours`, `avenant-appel`, `avenants-index`, `signature-2-11` | **verts**                                                                                                                                                                        |
| Postgres réel : `attribution-appel-postgres`                                                           | **5 rouges sur 34** (attendu : un e-mail d'attribution ; reçu : aucun). **Mêmes 5 rouges sur `main` (`85ed8d2a2b`)** dans le même bac à sable : ils ne viennent pas de cette PR. |
| Contre-épreuves (gardes retirées puis remises)                                                         | m2 : 2 tests rougissent. Preuve de signature : 1 test rougit. m1, second volet : **aucun test ne rougit** (R2).                                                                  |

**Non joué :** `next build`, `bundle:check`, `bundle:apporteur` et Playwright. Ils l'avaient été sur `fc05703022` ; depuis, les changements côté site tiennent en quelques lignes de vues et de console. Ni la mise en service, ni le worker, ni `pnpm pre-pr`. Les 5 rouges de `attribution-appel-postgres`, communs avec `main`, ne sont pas analysés plus loin ici.
