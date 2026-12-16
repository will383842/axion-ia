VERDICT : BON

# Relecture finale (argent) — PR 3825, branche `feat/affectation-suivi`

Relu le 16/12/2026, tête relue `0be9bb1b`, tête après relecture `2108f59d`. La PR reste en brouillon, non fusionnée.
Dépôt public : aucune donnée réelle, aucun montant, aucun secret dans ce verdict.

Le verdict « BON » vaut **après** le correctif `2108f59d`, poussé sur la branche (un défaut d'argent trouvé, corrigé
avec ses tests). Il reste sous réserve d'une CI verte une fois la PR passée en « prête ».

## 1. Le commit `0be9bb1b` (clôture de la réservation) : juste

`cloreReservationSansDroit` ramène `reserveeJusquAt` à `recueAt − 1 ms`, sous condition `valideeAt` nul, sans
toucher `echueAt`, sans rien supprimer. Effet, vérifié contre le code du calcul :

- **Passage quotidien, `lirePresentationsProtegees`** : la présentation `terminee` à ligne non validée est encore
  relue, mais `commandeCouverte` exige `signee >= recueAt` ET `signee <= reserveeJusquAt` (= `recueAt − 1`) :
  impossible, aucune commande couverte, aucune commission. `deja_connue` n'y entre jamais.
- **Validation par commande (`validerParCommande`)** : `terminee` sans `echueAt` → refus (« rien à rattraper ») ;
  avec `echueAt`, la signature doit être ≤ terme (`recueAt − 1`) → refus.
- **Validation par rendez-vous (`validation-rendez-vous.ts`)** : `terminee` sans `echueAt` → refus.
- **Échéance (`traiterUneReservationEchue`)** : exige `statut: reservee`, sinon la transaction s'annule : la ligne
  close ne reçoit jamais d'`echueAt`, donc jamais de délai de grâce ni de rattrapage.
- **Idempotence** : condition `reserveeJusquAt > fin` : un second passage n'écrit rien.
- **Commission due jamais perdue** : une ligne validée (`valideeAt`) n'est jamais touchée, et la présentation n'est
  passée en `terminee` que si elle est encore `reservee`. Une présentation confirmée garde sa protection.

Les trois chemins (« perdue », « aucune », cas à trancher libéré) appellent la clôture dans la transaction qui termine
la présentation. `libererCasATrancher` vérifie que la présentation appartient bien à l'apporteur de la demande ;
`evaluerEtAppliquerAffectation` ne le vérifie pas, mais le lien demande → présentation n'est jamais posé qu'avec le même
`apporteurId` (`affectation-forcee.ts`, `declaration-entreprise.ts`, création ici), et `apporteurId` d'une demande ne
change jamais.

## 2. Défaut trouvé et corrigé : `2108f59d`

**`libererCasATrancher` écrivait « perdue » sans condition** (`update` sur l'id seul, transaction en lecture
validée, sans le verrou par SIREN de l'évaluation). Course : la console lit `a_trancher` sans présentation ; une
réévaluation concurrente (geste de la personne, attribution en console) pose `provisoire` + une présentation
`reservee` et sa ligne ; la libération écrase ensuite la demande en « perdue » sans rien clore. Résultat : demande
affichée perdue, réservation vivante, validable par un rendez-vous puis **commissionnable pour une entreprise
libérée**.

Correctif : `updateMany` conditionnel (`affectation: a_trancher`, même `presentationId`) placé **avant** la clôture ;
0 ligne → la transaction s'annule (sentinelle) et l'écran répond « Ce cas n'est plus à trancher ». Postgres relit la
condition après le verrou de ligne (lecture validée), et l'ordre inverse (libération d'abord) est déjà couvert : la
transaction Serializable de l'évaluation échoue en sérialisation, est rejouée et relit « perdue », terminale.

Tests ajoutés (`affectation-demande-page.spec.ts`) : condition exacte, ordre écriture → clôture, course perdue (rien
terminé, rien clos), second clic sans écriture. 71 tests ciblés verts, `tsc --noEmit` propre, ESLint et Prettier
propres sur les fichiers touchés.

## 3. Interrupteurs `equipe.*` éteints : aucun effet

- `evaluerEtAppliquerAffectation` refuse avant toute lecture si `equipe.affectation_auto_page` est éteint (test
  existant) ; `affecterApresDemande` (réception) et les réévaluations du suivi passent toutes par elle.
- Repli `/contact` (`traiter.ts`) : `enregistrerDemandePage` n'est appelé qu'interrupteur allumé.
- `libererCasATrancher` n'est pas gardé par l'interrupteur, mais un cas `a_trancher` ne naît qu'interrupteur allumé.
- `equipe.avenant_page_v2` : réservé, lu par aucun code. La v2 ne peut ni se proposer ni s'accepter
  (`propose_v2` → `retire` seulement) : aujourd'hui `avenantV2AccepteA` est toujours faux, l'affectation rend
  « aucune » et **aucune présentation n'est créée**, même interrupteur allumé.

## 4. Points d'attention (non bloquants, pour le lot de l'avenant final)

1. **Règle nulle → confirmation par le silence.** Si `regleDe` rend `null` (validation par rendez-vous éteinte, ou
   contrat sans la règle), la présentation née d'une demande de page n'a pas de ligne de réservation : elle se
   confirme par le silence (`contactEnvoyeAt` posé à la création). Une demande devenue ensuite « perdue » ne touche
   pas une présentation déjà `confirmee` : la commission resterait possible. Inatteignable aujourd'hui (v2 non
   acceptable) et rare (perte après création = réservation antérieure apparue plus tard, ou égalité libérée), mais à
   trancher avant d'ouvrir la v2 : exiger une règle non nulle pour créer la présentation, ou l'assumer par écrit.
2. **Perte après échéance.** Une demande perdue alors que sa réservation est déjà échue (`echueAt` posé) voit sa fin
   ramenée : le rattrapage (rendez-vous pris avant le terme) devient impossible, et l'entreprise reste en délai de
   grâce 30 jours (`echueAt` gardé). Cohérent avec « aucun droit », à confirmer comme voulu.
3. Coquille : dans `resiliation.ts`, le commentaire « Écriture conditionnelle : deux passages ne résilient pas deux
   fois » est resté au-dessus de `neutraliserNotesSuivi` au lieu de `executerResiliation`.

## 5. CI

- `origin/main` (miroir `mirror.gcr.io`, #3888) fusionné dans la branche sans réécriture d'historique (`84826af0`),
  sans conflit.
- Sur `0be9bb1b` : Gate A per-commit, Gate D et « Portée de la PR » verts ; les deux verdicts exigés (« Gate A ·
  couverture », « Gate B · per-PR ») sont rouges **par construction en brouillon** (« verdict non rendu ») : pas un
  vrai motif. Le passage en « prête » relancera tout ; à vérifier alors.
