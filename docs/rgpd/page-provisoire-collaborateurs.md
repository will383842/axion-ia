# Page provisoire des collaborateurs : fiche du registre RGPD

> Textes validés le 16/12/2026 par délégation de Williams Jullin, après trois juges (droit, argent, données et véracité). Source des textes : `src/features/apporteurs-reseau/page-provisoire-textes.ts` ; politique de confidentialité : `src/content/legal.ts` (rubriques « Page des collaborateurs sur notre site » et « Demandes envoyées depuis la page d'un collaborateur »). Valider un texte n'allume rien : les interrupteurs `equipe.accord_provisoire_signature`, `equipe.page_provisoire` et `equipe.provisoire_sur_carte` restent éteints jusqu'à décision.

## Traitement

| Point                | Contenu                                                                                                                                                                                                                                                                                     |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Finalité             | Mettre en ligne, dès la signature du contrat par les deux parties, une page au prénom du collaborateur (avatar à initiales, lieu de travail), visible sur la carte de l'équipe et la page de son département, en attendant sa page « Ma page » validée.                                     |
| Personnes            | Collaborateurs du réseau Axion-IA.com (apporteurs d'affaires) qui ont coché la case facultative à la signature.                                                                                                                                                                             |
| Base légale          | Consentement (RGPD art. 6.1.a), séparé du contrat : le donner ou non ne change rien à la signature.                                                                                                                                                                                         |
| Données affichées    | Prénom, avatar (initiales, jamais de photo), département ou ville choisie.                                                                                                                                                                                                                  |
| Jamais affichées     | Nom de famille, photo, adresse, téléphone, e-mail.                                                                                                                                                                                                                                          |
| Moteurs de recherche | Page en `noindex` : elle n'est pas proposée aux moteurs de recherche.                                                                                                                                                                                                                       |
| Demandes reçues      | Tant que « Ma page » n'est pas validée, les demandes écrites depuis la page restent chez Axion-IA.com, qui répond. Le collaborateur ne reçoit ni message ni coordonnées ; il peut seulement être informé du nom et de la ville de l'entreprise (réservation, avenant « demandes-page-v2 »). |
| Retrait              | À tout moment, sans motif ni délai, sans conséquence pour le contrat ni les commissions : depuis l'espace (accueil, bloc « Ma page web », lien « Retirer ma page du site », page de confirmation) ou en écrivant à contact@axion-ia.com. La page est aussi retirée à la fin du contrat.     |
| Effets du retrait    | Fonction unique `retirerPageEquipeDeLApporteur` : la page est retirée, l'accord facultatif est marqué retiré, le point de carte est retiré et le cache de la carte expiré.                                                                                                                  |
| Preuve de l'accord   | Date, texte accepté (empreinte SHA-256), empreinte de connexion. Conservée cinq ans après la fin du contrat. Pas de suppression automatique à ce jour : effacement à l'issue de cette durée, lors d'une revue.                                                                              |
| Droits               | Accès, rectification, effacement, opposition, limitation (contact@axion-ia.com) ; réclamation auprès de la CNIL.                                                                                                                                                                            |
| Version de l'accord  | `team-publication-provisoire-v1` : jamais proposée avant la validation du 16/12/2026, donc le texte pouvait encore bouger ; l'empreinte se recalcule à partir du fichier de textes. Tout changement ultérieur = une `v2` ajoutée, jamais une modification de la v1.                         |

## Conditions de publication (reprises du verdict du 16/12/2026)

- Politique, paragraphe des demandes : publié en deux temps. Avec la page provisoire, seule la phrase « Si le collaborateur n'a pas encore complété sa page… » est ajoutée ; le texte complet ne part qu'avec le code qui le rend vrai.
- Sous-titre du formulaire provisoire affiché au-dessus des champs, en taille normale.
- Page provisoire en `noindex` ; retrait possible depuis l'espace ; cache de la carte expiré au retrait.
- Avenant v2 : écran de notes à 280 caractères, effacement des notes, retrait des coordonnées et notes en fin de contrat.

## Droit d'accès sur les demandes de contact (fiche H3, interrupteur `equipe.acces_demandes_contact`, éteint)

- Écran `ma-page/demandes-contact` de l'espace : liste des demandes reçues par la page, export JSON (`/export`, sans note interne, SIREN ni empreinte), demande d'effacement.
- Effacement = **mise à l'écart** par `ecarterPourDemandeEffacement` (opposition, marque « plus aucun envoi », preuve au journal, alerte critique à Axion-IA.com, échéance d'un mois). **Aucune suppression.** Effet à connaître : la marque coupe aussi les e-mails de service (relevés) tant qu'Axion-IA.com n'a pas tranché.
- Aucune migration. Interrupteur éteint : écran, export et action répondent par une page neutre.
