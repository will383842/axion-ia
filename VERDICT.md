FAIT — 9 constats (dont 4 avant allumage)

# Audit G3b : résultats d'envoi des e-mails apporteurs, pages collaborateurs et règle « appel réel »

Tête relue : `85ed8d2a`. Lecture seule : aucun code modifié, aucun test lancé (audit de lecture).

## Ce qui est tracé correctement

- Tout envoi qui entre dans la file (`enqueueEmail`, `src/server/queue/queues.ts`) écrit d'abord une ligne `email_logs` « en attente » (journal ~l. 1530-1580), que le worker clôt. Les e-mails garés en validation laissent une ligne `email_outbox`. Une corbeille en panne lève une alerte critique (`signalerCorbeilleIndisponible`). Une adresse retenue (opposition, rebond, effacement) laisse une alerte console (`signalerRetenue`, `suppression.ts:69`).
- `envoyer()` (`src/features/apporteurs-reseau/envois.ts`) rend un résultat typé : envoyé, en validation, retenu, indisponible, fiche retirée. Les e-mails d'argent passent par `envoi-argent.ts:168` : alerte équipe et garde pour renvoi en cas d'échec. Le rappel de garde (`garde.ts` ~l. 855-895) note chaque issue sur la ligne.
- Le rattrapage (`rattrapage-emails-appel.ts`) remet en file l'offre, les coordonnées, le « délai fini » et le message client s'il manque une ligne au journal.

## À corriger avant allumage

1. **Attribution depuis la console : résultat jeté.** `src/features/apporteurs-reseau/affectation-forcee.ts:615` appelle `emettreAttribuee` et ignore sa réponse ; le `catch` est vide. Si l'e-mail est « indisponible » (apporteur sans adresse lisible, file absente) ou « ignoré » (interrupteur éteint), l'équipe n'en sait rien et l'apporteur n'est pas prévenu. Correctif : lire le résultat et, hors « mis en file », écrire un événement de fiche et lever l'alerte équipe existante.
2. **Réponse du client à l'apporteur : résultat jeté.** `src/features/admin-submissions/reponses-entrantes-contact.ts:887` ignore ce que rend `emettreReponseClient` ; seul un `console.warn` couvre l'exception. Ce gabarit n'est pas repris par le rattrapage : un refus ou un « indisponible » est perdu pour de bon. Correctif : consigner la réponse (erreur ou refus) sur la ligne de la réponse et l'ajouter au rattrapage.
3. **Gestes de l'appel : tous les résultats sont avalés.** `src/server/equipe/demandes/messages-gestes-appel.ts:171-177` (`sansErreur`) et les appels aux lignes 221, 246, 295, 306 et 327 ne gardent ni le résultat ni l'exception. Les gabarits « rappeler » et « réservée » ne sont pas repris par le rattrapage (`rattrapage-emails-appel.ts:110-135` ne couvre que offre, coordonnées, délai fini et message client). Un échec n'a donc aucune trace en console. Correctif : faire rendre à `sansErreur` le résultat et écrire une ligne d'alerte ou d'événement quand il n'est pas « mis en file » ; étendre le rattrapage à ces deux gabarits.
4. **Refus muets des actions de la console d'avenant.** `src/features/apporteurs-reseau/avenant-page/console-actions-appel.ts:87-96` et `console-actions.ts:44-61` : si le geste rend `ok: false` (dont « renvoi échoué »), rien n'est affiché ni tracé ; Sentry ne reçoit que les exceptions. Les formulaires n'ont pas de retour. `proposition-appel.ts:422-438` fabrique pourtant un message (« renvoi échoué ») que personne ne lit. Correctif : tracer aussi les refus (journal d'activité avec le motif neutre) et rendre le message à la fiche.

## Plus tard

5. **Adresse introuvable.** `emetteurs-appel.ts:155,182,210,351,382,407,441` : `adresseApporteur` vide rend « indisponible » sans trace ; aucun e-mail n'est tenté, donc aucune ligne au journal. Correctif : écrire un événement « sans adresse » (le rappel de garde le fait déjà, `non_envoye_sans_adresse`).
6. **Résultat « fiche retirée » écrasé.** `emetteurs-appel.ts:113-118` (`aussiResultat`) transforme « fiche retirée » en « indisponible » : le rattrapage et les alertes le lisent comme une panne à rejouer. Correctif : ajouter une valeur « fiche-retiree » à `ResultatEmission`.
7. **Pièce refusée et réponse « pas disponible ».** `verification.ts:199` et `presentations.ts:890` jettent le résultat de `envoyer` (seule l'exception est signalée). Correctif : lire le résultat et le noter comme les autres émetteurs.
8. **File absente ou essai bloqué.** `queues.ts:1411-1424` (pas de file) rend `enqueued: false` sans aucune ligne au journal ; l'e-mail d'une session d'essai hors liste blanche passe aussi pour « indisponible » alors qu'il est volontairement bloqué (il laisse sa trace dans le journal des sorties bloquées, pas dans `email_logs`). Correctif : ajouter un résultat distinct pour l'essai bloqué et une ligne d'échec quand la file est absente en production.
9. **Interrupteur éteint.** `messages-gestes-appel.ts` (premiers `if (!(await messagesAppelAllumes())) return;`) et `emettreAttribuee` : rien n'est tracé quand l'interrupteur est éteint. Voulu à l'état éteint, mais à l'allumage rien ne dit quels gestes sont passés sans e-mail. Correctif : à l'allumage, passer une fois le rattrapage sur les lignes créées pendant l'extinction, ou le consigner dans la fiche de lancement.

## Tests lancés

Aucun : audit de lecture seule, demandé sans modification du code.
