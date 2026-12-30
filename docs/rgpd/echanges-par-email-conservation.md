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

## E-mails reçus « non rangés » (`emails_non_ranges`, lot du 28/12/2026)

Fiche à ajouter au registre en ligne **avant l'allumage du relevé** (PR 2). La table existe depuis la PR 1 ;
le relevé de la PR 2 y écrit, éteint par défaut (`EMAILS_NON_RANGES_ENABLED`). Son curseur et son compte rendu
(table `settings`) ne contiennent que des dates, des nombres et des identifiants de messages.

| Rubrique               | Contenu                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Traitement             | Liste des e-mails reçus dans la boîte de l'entreprise et rattachés à aucun dossier                                                                                                                                                                                                                                                                                                                                      |
| Finalité               | Ne laisser aucun message sans réponse                                                                                                                                                                                                                                                                                                                                                                                   |
| Base légale            | 6.1.f (répondre aux personnes qui nous écrivent) ; 6.1.b quand le message prépare un contrat ; 6.1.c pour une demande RGPD                                                                                                                                                                                                                                                                                              |
| Personnes              | Toute personne qui écrit à l'entreprise : prospects, clients, candidats, partenaires, presse                                                                                                                                                                                                                                                                                                                            |
| Données                | Adresse, nom affiché, objet, extrait (300 caractères au plus) ; empreinte de l'adresse ; date, dossier (réception ou spam), boîte destinataire, catégorie, présence d'une pièce jointe ; dates de traitement, de rangement et de mise à l'écart                                                                                                                                                                         |
| Jamais gardé           | Le corps du message, les pièces jointes ; ni objet ni extrait pour les boîtes dpo, handicap et accessibilite (possible donnée de santé) ni pour un code de connexion                                                                                                                                                                                                                                                    |
| Table                  | `emails_non_ranges` (classée `rgpd: dossier-client`)                                                                                                                                                                                                                                                                                                                                                                    |
| Sécurité               | Adresse, nom, objet et extrait chiffrés (`encryptPii`) ; la base refuse une valeur en clair, une valeur hors liste, et tout objet ou extrait pour la catégorie `dpo-handicap` (CHECK) ; colonnes au registre de rotation de la clé                                                                                                                                                                                      |
| Durée                  | Règle voulue : revue au plus tard 3 ans après la réception. **Cette revue n'est branchée nulle part à ce jour** : `demandesARevoir` ne lit pas cette table et aucun code ne l'appelle ; à faire à la main tant qu'elle n'existe pas. Aucune suppression automatique                                                                                                                                                     |
| Droit d'accès (art.15) | `/api/gdpr-export`, rubrique `emailsNonRanges`, lignes mises à l'écart comprises                                                                                                                                                                                                                                                                                                                                        |
| Effacement (art. 17)   | Mise à l'écart (`ecarte_le`) par l'empreinte : la ligne quitte les écrans et les compteurs ; ses textes restent chiffrés en base, rien n'est supprimé. Après une restauration, le rejeu l'applique aux messages d'avant la demande (R33). Le relevé n'inscrit plus rien de cette personne, sauf un message postérieur adressé à dpo, handicap ou accessibilite (nouvelle demande de droits), sans objet, extrait ni nom |
