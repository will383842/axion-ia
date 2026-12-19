À CORRIGER

# PR 4111 — attribution forcée avec confirmations (relecture argent et données)

- Tête relue : `6e4d6e46d222d38f91a08f235617d0309bd2a9ca` (`claude/attribution-forcee-confirmations`), brouillon.
- Base : PR 4088 (`claude/coherence-demandes`, `7780868e7ad7ca0cfc583325eec89da1163ada58`). Delta propre isolé par `git diff origin/claude/coherence-demandes...6e4d6e46d2` : un commit, 6 fichiers (+479 / −81).
- Lecture seule : la PR n'est pas modifiée. Ce fichier part de `main` (`02e54d9662`).

## Contrôles

| Point                                                                                     | Résultat                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Verrou avant lecture                                                                      | OK. Les verrous `apporteurs-siren:<siren>` (entreprise + fiche du collaborateur, dédoublonnés, triés, vides exclus) sont la première requête de la transaction (`affectation-forcee.ts:281-283`). Le collaborateur, sa règle et son avenant sont relus sous verrou (`:286-296`). La seule lecture avant la transaction (`:258-262`) sert à choisir les verrous ; elle est recontrôlée en `:289`. |
| Deux attributions simultanées / relance sur conflit                                       | OK sur le code : transaction `SERIALIZABLE` + `avecRelanceSerialisation`, et conflit final rendu en refus (`:486-489`). Double envoi pour la même demande : « C'est déjà fait. » en succès, sans écriture (`:300-312`).                                                                                                                                                                          |
| Refus « déjà suivie par un autre »                                                        | OK. Inchangé, aucune confirmation ne le lève (`:338-356`).                                                                                                                                                                                                                                                                                                                                       |
| Motif ≥ 15 caractères côté serveur                                                        | OK. Contrôlé dans le cœur après `trim()` (`:241-243`, `MOTIF_AFFECTATION_MIN = 15`).                                                                                                                                                                                                                                                                                                             |
| Confirmation côté serveur                                                                 | OK. L'action ne retient que `"oui"` (`actions-affectation-forcee.ts:69`). Le cœur refuse avec le code `confirmation_meme_entreprise` et n'écrit rien sans `=== true` (`affectation-forcee.ts:420-425`).                                                                                                                                                                                          |
| Droits de l'appelant                                                                      | OK. `peutEngager(role, "affecter_de_force")`, réservé à `super_admin` (`habilitations.ts:367`), vérifié avant toute lecture (`actions-affectation-forcee.ts:42`).                                                                                                                                                                                                                                |
| Deux valeurs vides jamais égales                                                          | OK. `recouperApporteur` → `memeValeur` exige deux valeurs non vides. `sirenNormalise` rend `""` sous 9 chiffres. Un SIREN vide n'est jamais verrouillé.                                                                                                                                                                                                                                          |
| Panne de lecture = rien d'écrit                                                           | OK. Toute erreur autre que « table absente » lève l'exception et annule la transaction. Une panne de l'interrupteur vaut « éteint ». Voir la réserve R3.                                                                                                                                                                                                                                         |
| Trace dans le journal                                                                     | Partiel : voir R2.                                                                                                                                                                                                                                                                                                                                                                               |
| **Aucune commission automatique quand l'entreprise de l'apporteur (même SIREN) commande** | **KO : voir C1.**                                                                                                                                                                                                                                                                                                                                                                                |

## Constats

### C1 — bloquant : le geste confirmé ouvre une commission automatique sur l'entreprise de l'apporteur

- Où : `src/features/apporteurs-reseau/affectation-forcee.ts:420-443` crée une présentation `confirmee` protégée, même quand l'entreprise a le même SIREN que la fiche de l'apporteur (après confirmation). L'en-tête du fichier (`:20-21`) affirme : « L'attribution n'ouvre aucune commission automatique ».
- Pourquoi c'est faux : le passage quotidien lit toutes les présentations `confirmee` protégées (`passage-quotidien.ts:1203-1210`, `lirePresentationsProtegees`). Il commissionne ensuite toute commande payée par ce SIREN (`passage-quotidien.ts:1443-1600`, puis `commissionApporteur.create` en `:1621` et `:1638`). Aucun contrôle ne compare le SIREN du client à celui de l'apporteur. `SELECT_PRESENTATION_PROTEGEE` (`:1178-1187`) ne lit même pas `apporteur.siren`.
- Effet : dès qu'un super administrateur confirme la case « même entreprise », la première commande payée par cette entreprise produit une commission calculée (« due » après vigilance), sans aucune revue humaine.
- Le comportement existait déjà sur la base 4088 (sans confirmation). Cette PR le formalise et l'annonce comme sûr.
- Correctif proposé :
  1. Ajouter `siren: true` dans `SELECT_PRESENTATION_PROTEGEE.apporteur.select`.
  2. Dans la boucle des commandes, avant toute création, si `recouperApporteur({ apporteur: { siren: p.apporteur.siren, … }, presentee: { siren, … } }).certain.includes("meme-siren")`, ne pas créer de ligne calculée. Créer plutôt la ligne « à qualifier » (ou à 0 € avec un motif dans `commissions_motif_nul`), puis lancer une `alerteInterne` critique.
  3. Ajouter un test qui verrouille ce cas.
  4. Autre option : garder la case de confirmation hors service (refus net du même SIREN) tant que ce garde-fou n'est pas fusionné.
  5. Dans les deux cas, corriger la phrase de `affectation-forcee.ts:20-21`.

### R1 — réserve : la relecture de la fiche sous verrou n'est couverte par aucun test

- Où : `affectation-forcee.ts:289-290` (`sirenApporteur !== sirenApporteurLu` → refus).
- Mutation `if (false)` : les 75 tests des deux specs restent verts.
- Correctif : ajouter un test dont la lecture d'orientation et la relecture en transaction rendent deux SIREN différents. Attendu : refus, et aucun `create`.

### R2 — réserve : la confirmation n'est tracée que dans un journal qui peut manquer

- Où : `affectation-forcee.ts:495-514`. Le code `confirmation_meme_entreprise` n'est écrit que dans `activityLog`, hors transaction, et l'écriture est rattrapée en silence.
- La table durable `apporteur_affectations_forcees` (`schema.prisma:20637-20655`) n'a aucune colonne pour cette confirmation.
- Correctif : écrire `activityLog` dans la transaction, ou ajouter une colonne nullable (par exemple `confirmation`) dans une migration à part, renseignée en `:459-471`.

### R3 — réserve mineure : le repli « table absente » dans la transaction est illusoire

- Où : `affectation-forcee.ts` (`collaborateurAffectable`, retrait, résiliation et avenant, désormais appelés avec `tx`).
- Dans PostgreSQL, une erreur P2021 ou P2022 interrompt la transaction : la requête suivante échoue (« current transaction is aborted »).
- Le résultat reste sûr (rien n'est écrit), mais le commentaire laisse croire à un repli.
- Correctif : retirer ces `try/catch` dans le chemin transactionnel, ou le documenter.

### R4 — réserve mineure : « C'est déjà fait. » sans regarder l'état de la présentation

- Où : `affectation-forcee.ts:300-312`.
- Si la présentation créée pour cette demande a été terminée ou annulée depuis, un nouvel envoi rend « déjà fait » au lieu de réattribuer.
- Correctif : joindre `presentationEntreprise.statut in ["reservee","confirmee"]`, sinon poursuivre.

### R5 — nit : `d.siren ?? d.siret`

- Où : `affectation-forcee.ts:390`.
- Si `d.siren` vaut `""` (et non `null`), le SIRET de la demande n'est pas consulté : le contrôle « SIRET d'une autre entreprise » est sauté.
- Correctif : `sirenNormalise(d.siren) || sirenNormalise(d.siret)`.

### Antérieur à la PR (pour mémoire)

`affectation-forcee.ts:336` : `lireReservations(...)` est appelé sans `tx`, donc hors de l'instantané de la transaction. C'était déjà le cas sur la base 4088.

## Mesures

- `git fetch --unshallow`, `pnpm install --frozen-lockfile`, `prisma generate` : OK.
- `tsc --noEmit` (avec `NODE_OPTIONS=--max-old-space-size=13000`) : 0 erreur.
- `vitest related` sur les 3 fichiers modifiés : 11 fichiers, 265 tests, tous verts.
- Specs de la PR : 83 tests verts.
- Mutations (2 specs, 75 tests) :
  - M1 confirmation ignorée dans le cœur : tuée (2 échecs).
  - M2 verrou du SIREN de la fiche retiré : tuée (1 échec).
  - M3 motif accepté à 14 caractères : tuée (2 échecs).
  - M4 action qui confirme toujours : tuée (1 échec).
  - M5 relecture de la fiche ignorée : **survit** (R1).

## Non vérifié

- Concurrence réelle sur PostgreSQL : les tests remplacent Prisma par des doubles, donc ni verrou, ni erreur 40001, ni relance n'ont été exercés en base.
- Rendu de la case de confirmation dans le navigateur (`AffecterDeForce.tsx`) : seul le test unitaire a été lu et passé.
- Gate B (build, E2E, poids du bundle) et CI de la PR : non relancés.
- Effet de C1 sur des données réelles : déduit du code, aucune base de production consultée.
