# Échanges par e-mail avec les personnes : conservation et registre (lot L7)

Décision de Will (11/12/2026) : le texte entier des réponses reçues est gardé, chiffré
(`encryptPii`, colonne `submission_inbound_replies.corps_chiffre`). Aucune suppression automatique.

## Fiche à ajouter au registre des traitements

Le registre n'est pas dans le dépôt : il est importé dans la console (Conformité RGPD, onglet
Registre, fichier `registre.json` du Drive). Ajouter ce traitement lors de la prochaine importation.

| Rubrique               | Contenu                                                                                                                                                                                   |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Traitement             | Suivi des échanges par e-mail avec une personne qui nous a écrit                                                                                                                          |
| Finalité               | Suivre l'échange et lui répondre                                                                                                                                                          |
| Base légale            | 6.1.b quand la personne nous a sollicités ; 6.1.f quand elle répond à un message que nous lui avons adressé en premier                                                                    |
| Personnes              | Prospects, contacts, personnes invitées                                                                                                                                                   |
| Données                | Réponses envoyées (objet, texte, état d'envoi ; la note interne est conservée mais n'est pas exportée) ; réponses reçues (objet, extrait, texte entier chiffré, nombre de pièces jointes) |
| Pièces jointes         | Non copiées (leur nombre seulement)                                                                                                                                                       |
| Tables                 | `submission_replies`, `submission_inbound_replies` (classées `rgpd: dossier-client`)                                                                                                      |
| Sécurité               | Texte reçu chiffré (`encryptPii`) ; accès console réservé                                                                                                                                 |
| Durée                  | Pendant la relation ; revue au plus tard 3 ans après le dernier échange ; aucune suppression automatique                                                                                  |
| Droit d'accès (art.15) | `/api/gdpr-export` : rubriques `reponsesRecues` (texte déchiffré) et `reponsesEnvoyees`                                                                                                   |
| Effacement (art. 17)   | Mise à l'écart de l'adresse (le relevé ne garde plus rien) ; « Supprimer définitivement » emporte tout par cascade                                                                        |

## Compteurs d'échecs du relevé des réponses

Clé `settings` `contacts.reponses-entrantes.echecs` : pour chaque message que le relevé n'a pas pu ranger,
elle garde l'identifiant Zoho du message, le nombre d'échecs et la date du premier échec. Aucune adresse,
aucun nom, aucun texte. Durée : 30 jours, puis l'entrée est purgée. Ces valeurs ne sont jamais journalisées.
À ajouter à la fiche du registre ci-dessus (rubriques « Données » et « Durée »).

## Revue à 3 ans

`src/server/rgpd/revue-echanges-trois-ans.ts` (`demandesARevoir`) liste, en lecture seule, les
demandes dont le dernier échange a plus de 3 ans. Will décide pour chacune : garder, ou « Supprimer
définitivement ». Le branchement de ce signalement sur une alerte mensuelle de la console reste à faire.
