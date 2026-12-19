# Verdict PR #4133 (claude/garde-clic-controles, base claude/coherence-demandes)

**BON AVEC RÉSERVES**

Tête relue : `4a980f5623` (2 commits sur la base : `385e49eb6e`, `4a980f5623`). Fichiers vus : `src/server/equipe/demandes/garde-clic.ts`, ses deux fichiers de test, `estEntrepriseDeLApporteur` (`presentations.ts`), `recoupement-apporteur.ts`, `etablissement-presentation.ts`.

## Tests joués

- `garde-clic.spec.ts` : 24/24 verts.
- `tests/integration/equipe/garde-clic-controles.spec.ts` (2 tests, Postgres jetable exigé) : **NON JOUÉ**, pas de base dans la routine. À lire dans la CI.
- Types : `tsc` passe (hook de pré-commit).

## Ce qui est bon

- Contrôles posés au moment du clic, sous le verrou par SIREN, avec la fiche de l'apporteur lue dans la même transaction (`garde-clic.ts:216-223`). Le refus lève avant toute écriture durable : la transaction est annulée et l'acceptation n'est pas écrite (couvert par le test d'intégration).
- Valeurs vides : `sirenNormalise` rend `""` sous 9 chiffres et `memeValeur` exige `!!a && !!b` (`recoupement-apporteur.ts:37-44`) ; test « SIREN vides des deux côtés ».
- Message de refus neutre et unique (`MESSAGE_NON_RESERVABLE`), identique pour « même entreprise » et « autre occupation » : rien ne distingue les deux causes.
- `lireEtablissements` préremplit la carte pour chaque id : le `!` de `garde-clic.ts:237` ne peut pas planter.
- Réservation vivante liée sans toucher à ses dates ; échue ou autre établissement : nouvelle présentation.
- Panne du calcul du recoupement : `estEntrepriseDeLApporteur` rend `false` (la déclaration passe) et signale à l'équipe sans donnée de personne.

## Constats

1. **`garde-clic.ts:232` — périmètre sans SIRET.** `{ siret: siretNet(d.siret), entreprise: false }` : pour une demande au SIREN seul, `siret` vaut `null`, et `memePerimetre` compare `a.siret === b.siret` (`etablissement-presentation.ts:55`) : deux `null` seraient « égaux », contraire de la règle « valeurs vides jamais égales ». Le cas se manifeste surtout en sens inverse : une demande au SIREN seul ne se lie jamais à une réservation vivante d'un établissement précis. Correctif court : `entreprise: siretNet(d.siret) === null` (convention de `optionAppelOccupe` dans #4139) et un test « demande sans SIRET + présentation sur un établissement ».
2. **`garde-clic.ts:229-251` — panne de lecture du périmètre = déclaration refusée.** Seul le recoupement est protégé. Une exception JS dans `lireEtablissements` (hors table absente), `lireReservations`, `versReservationProvisoire` ou `presentationOccupe` fait échouer la transaction : le clic devient un refus générique (`refus("refus")`, simple `console.error`, aucune alerte à l'équipe). Même famille que la panne du calcul, issue inverse. Correctif court : envelopper le calcul de `vivante` dans un `try/catch` (erreurs JS seulement ; une erreur SQL annule de toute façon la transaction), retomber sur le chemin normal et signaler à l'équipe via `emettreSansContexte(captureException)` avec un tag sans donnée.
3. **Test manquant : panne du calcul au clic.** Le test figé existe pour `estEntrepriseDeLApporteur` (`coherence-demande.spec.ts`), pas pour le clic. Ajouter à `garde-clic.spec.ts` : `recouperApporteur` qui lève ⇒ acceptation `ok`, présentation créée, `captureException` appelé une fois.
4. **Tests manquants, mineurs** : apporteur introuvable (`moi === null`, SIREN `null`, ne doit rien refuser) ; demande déjà liée (`presentationId` posé : contrôle sauté volontairement, à figer) ; deux présentations `reservee` dont une seule vivante.
5. **Nit** : `captureMessage("coherence meme-siren")` est émis dans la transaction ; une relance de sérialisation le répète. Sans conséquence pour la décision.

Aucun montant, secret ni donnée réelle dans cette note.
