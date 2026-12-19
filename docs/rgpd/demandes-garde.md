# Demandes et garde des collaborateurs : fiche du registre RGPD

> Fiche du traitement « régime garde » des demandes écrites depuis la page d'un collaborateur (audit RGPD du 17/12/2026, points C4 et C5). Modèle : `page-provisoire-collaborateurs.md`. Rédigée avant tout allumage : les interrupteurs `equipe.garde_demandes` et `equipe.garde_temoin_client` restent éteints jusqu'à décision de Will. Cette fiche n'allume rien.

## Traitement

| Point         | Contenu                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Finalité      | Gérer les demandes et les réservations d'entreprise ; garder la preuve de l'appel déclaré par le collaborateur et contrôler cette déclaration.                                                                                                                                                                                                                                                                                                                                                              |
| Personnes     | Clients qui écrivent depuis la page d'un collaborateur ; apporteurs (collaborateurs) sous l'avenant « demandes-page ».                                                                                                                                                                                                                                                                                                                                                                                      |
| Base légale   | Apporteur : exécution du contrat. Client : mesures précontractuelles et intérêt légitime (suivre sa demande), avec droit d'opposition.                                                                                                                                                                                                                                                                                                                                                                      |
| Données       | Table `team_member_demandes` : heure limite et promesse faites au client, heure du clic « j'ai rappelé » (`rappel_personne_at`) et son issue (`rappel_personne_issue`), second essai (dates et issue), créneau choisi (`client_creneau`, code fermé `AAAA-MM-JJ_matin`), vérification et dérogation (identifiant d'administrateur, jamais un nom). Table `apporteur_blocages_declaration` : motif, dates, levée, SIREN ou empreinte d'e-mail. Table `apporteur_indisponibilites` : deux dates, aucun motif. |
| Destinataires | Équipe Axion-IA.com. L'apporteur reçoit les coordonnées du client **seulement** quand il peut agir : un apporteur bloqué ou absent est informé qu'une demande est arrivée, sans nom, e-mail, téléphone ni message (C1). Telegram : lien vers la console seulement, ni prénom, ni entreprise, ni coordonnée (C7).                                                                                                                                                                                            |
| Durées        | Demande : comme les demandes. Blocage : fin du blocage + 3 ans. Absences : fin du contrat. **Aucune purge automatique** : revue manuelle, sur décision de Will (C5).                                                                                                                                                                                                                                                                                                                                        |
| Effacement    | Mise à l'écart, jamais de purge : à la demande d'effacement d'un client, l'empreinte d'e-mail du blocage passe à NULL, la ligne reste (motif, dates). Les absences ne sont pas supprimées, elles sont annulées (`annulee_at`). Aucun automate d'effacement.                                                                                                                                                                                                                                                 |
| Export        | Apporteur : blocages (motif, dates, levée ; sans SIREN ni empreinte, art. 15.4) et absences (C2). Client : les six champs du régime sur chacune de ses demandes (C3). Jamais `verification`, `derogation_*` ni l'identifiant de l'apporteur : notes internes et données d'un tiers.                                                                                                                                                                                                                         |

## Conditions au branchement des e-mails du client (C6)

> **Retiré le 2026-12-17 : l'e-mail « Rien reçu ? » (témoin) et la réponse « Je n'ai pas été appelé(e) ».** Ils sont contraires aux articles 3.7 et 7.2 du contrat (la Société ne demande à l'entreprise de confirmer aucun échange avec l'apporteur). Les colonnes `client_temoin_envoye_at` et `client_rien_recu_at` restent en base (aucune migration) mais plus rien ne les écrit ; l'export du client continue de rendre ce qu'elles contiennent, le cas échéant.

Toute PR qui branchera un e-mail au client doit :

- lire l'adresse dans la `Submission` ;
- ne rien envoyer si la demande est anonymisée (effacement), si l'adresse est en opposition ou dans la liste de suppression (retenue `envoi-monde`) ;
- tester : client effacé, aucun e-mail ne part.

## Reste à faire (hors de cette fiche)

- Notice d'information : texte en brouillon dans `demandes-garde-notice-brouillon.md` (C8), à valider par Will, l'avocat et la DPO avant tout branchement.
- Ajouter ce traitement au registre importé de la console (`conformite-rgpd`, `registre-pdf`) à la prochaine importation.

## Interrupteur éteint après une offre

Si `equipe.garde_demandes` est éteint après la pose d'une offre, `passerGardes` et `passerOrphelines` s'arrêtent : une demande orpheline reste masquée dans l'espace mais n'est pas reprise tant que l'interrupteur reste éteint. À rallumer, ou à reprendre à la main.
