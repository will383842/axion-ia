# Relecture 4213 v2 — angle sécurité

Tête relue : 55745336f296cd1739aed1493219e0906615cbc1 (contre origin/main)

## Verdict : BON AVEC RÉSERVES

Aucun point bloquant. Le fichier des décisions de Will n'existe pas sur `consignes/s3` : la relecture ne contrôle donc pas la conformité aux décisions (c'est l'angle exactitude).

## Constats

### Bloquant

Aucun.

### Important

Aucun.

### Mineur

1. `src/server/email/relecture-au-depart.ts` (fonction `motifApporteurInactif`) : le préavis de résiliation ne retient plus les e-mails d'appel. C'est justifié dans le commentaire (l'avenant continue pendant le préavis), mais c'est un assouplissement. À confirmer par la relecture « exactitude » avec les décisions. La fin effective du contrat, le retrait et l'opposition retiennent toujours.
2. `src/server/queue/types.ts` : le nouveau nom `apporteur-examen-appel-non-retenu` n'a pas de `gabaritRepli`, choix assumé et noté. Un worker ancien reporte le job puis échoue franchement ; aucun texte générique n'est envoyé. Le runbook dit de vérifier le worker avant d'allumer.
3. `.../demandes/lecture.ts` (`avenantAppelFiniLecture`) : si la lecture échoue, la carte reste « offre » (ouvert côté affichage). Sans effet de sécurité : le serveur refuse la prise sous verrou (`appel-gestes.ts:347`, lecture avec `tx`).

## Points vérifiés, sans défaut

- Cloisonnement : `offreEteinte` est calculé avec l'identifiant de l'apporteur du jeton, jamais avec une valeur venue du client ; aucune donnée d'un autre apporteur n'est lue.
- Droits de la console : les cinq gestes passent par `session()` (super-administrateur pour proposer et finir, droit « contresigner » pour retirer et renvoyer). Le retrait de la garde par l'interrupteur éteint (fin demandée, renvoi de l'exemplaire) n'ouvre aucun droit : seule la garde d'interrupteur disparaît, pas celle du rôle. « Proposer » et « accepter » restent gardés par l'interrupteur.
- Messages d'écran des gestes : phrases fixes, aucun terme technique ni donnée personnelle ; la trace d'activité ne porte ni nom, ni e-mail, ni motif.
- Acceptation de l'avenant : transaction Serializable avec relance, verrou de la ligne en première requête, éligibilité et contrat relus avec `tx`, heure prise dans la fonction relancée, alerte après la transaction. Un refus lève un symbole interne, la transaction est annulée, rien n'est écrit.
- Interrupteur éteint = aucun effet : `receptionAppelEnService` exige les deux interrupteurs, lecture fermée à la naissance de l'offre (erreur de lecture = hors service), réessai au départ des e-mails. `offreDejaPosee` ne compte que la garde ou les états nés d'une offre, donc une simple attribution par l'équipe ne rouvre pas d'e-mail.
- Aucun `.delete(`, `.deleteMany(`, `DELETE FROM` ajouté hors tests.

## Tests lancés (réels)

- Vitest, 39 fichiers : reception-en-service, envois-appel-suivent-la-reception, alertes-appel, tout `components/admin/apporteurs/fiche/__tests__`, console-actions-appel-retour, relecture-au-depart.appel : 426 verts, 25 sautés, 0 rouge.

## Non joué

- Tests Postgres `*appel*` et Playwright (parcours 29, 30, 31) : pas de base ni de build dans cette session.
- `tests/unit/ci` en entier : non rejoué (la correction l'annonce vert).
- Pas de retrait de garde pour voir un test rougir : relecture sans modification du code.
