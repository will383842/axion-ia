# BROUILLON, à valider par Will, non publié

> Ce fichier n'est branché sur aucune page, aucun e-mail, aucune politique de confidentialité. Rien n'est écrit dans le registre officiel tant que Will n'a pas relu et validé. Les passages marqués **[À DÉCIDER]** sont des choix qui lui reviennent.
> Code concerné : `src/features/questionnaire-preaudit/contacts-equipe.ts` (parcours V8). Aucun envoi n'est fait par ce traitement : les collaborateurs sont inscrits sur la fiche client, c'est tout.

## (a) Entrée du registre des traitements (art. 30)

| Point                     | Contenu                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nom du traitement         | Collaborateurs déclarés au questionnaire avant audit, inscrits comme personnes de la fiche client                                                                                                                                                                                                                                                                                                                                 |
| Responsable du traitement | Axion-IA.com (SAS), représentée par Williams Jullin                                                                                                                                                                                                                                                                                                                                                                               |
| Finalité                  | Savoir qui travaille dans l'entreprise cliente ou prospect, pour préparer et conduire l'audit et la formation : suivre qui doit répondre au questionnaire, retrouver la bonne personne dans les rendez-vous et les échanges, éviter de créer des doublons. Aucune prospection, aucun envoi automatique.                                                                                                                           |
| Base légale               | Intérêt légitime (RGPD art. 6.1.f) : préparer une prestation demandée par l'employeur de ces personnes. Un test de mise en balance est tenu à part ; il pèse le peu de données reprises et leur usage strictement professionnel. **[À DÉCIDER]** : Will confirme que ce test est rédigé avant la fusion.                                                                                                                          |
| Personnes concernées      | Les salariés et collaborateurs que le dirigeant d'une entreprise cliente ou prospect a listés dans sa réponse au questionnaire avant audit.                                                                                                                                                                                                                                                                                       |
| Catégories de données     | Prénom, nom, fonction (intitulé du poste). Adresse e-mail professionnelle **seulement** quand elle est celle de la personne, du même domaine que l'entreprise, et sans opposition connue (voir plus bas). Rien d'autre : ni téléphone, ni adresse personnelle, ni donnée sensible.                                                                                                                                                |
| Source des données        | L'employeur : le dirigeant les a saisies lui-même dans le questionnaire. Les personnes ne les ont pas données elles-mêmes (art. 14).                                                                                                                                                                                                                                                                                              |
| Origine technique         | Personne de la fiche, origine « mention » (citée sans être présente). Le questionnaire d'origine et une empreinte du code du collaborateur sont gardés pour pouvoir l'effacer sur sa demande ; le code lui-même n'est jamais recopié.                                                                                                                                                                                             |
| Adresses non reprises     | L'adresse n'est pas reprise (la personne est inscrite sans adresse) quand c'est celle du dirigeant, du destinataire du questionnaire ou du titulaire d'une réservation ; quand elle figure au registre d'opposition ; quand elle est générique (contact@, info@…). Quand elle est de messagerie grand public (gmail, outlook…) ou d'un autre domaine que l'entreprise, elle est proposée à Will, qui la reprend ou non d'un clic. |
| Destinataires             | Will et les administrateurs de la console habilités à lire les échanges du dossier client. Aucun transfert à un tiers pour ce traitement. Hébergement : serveurs d'Axion-IA.com (voir la politique de confidentialité pour les sous-traitants).                                                                                                                                                                                   |
| Transfert hors UE         | Aucun pour ce traitement.                                                                                                                                                                                                                                                                                                                                                                                                         |
| Durée de conservation     | **[À DÉCIDER]** Proposition : pendant la durée de la relation avec l'entreprise cliente, puis le délai de conservation applicable à la fiche client ; une personne partie de l'entreprise est marquée « partie » et n'est jamais supprimée sans décision de Will.                                                                                                                                                                 |
| Sécurité                  | Accès réservé aux habilitations de la console ; réponses du questionnaire chiffrées ; aucune adresse en clair dans le journal d'activité (seulement des comptes).                                                                                                                                                                                                                                                                 |
| Droits                    | Accès, rectification, effacement, opposition, limitation, y compris l'opposition au traitement par IA (art. 21) déjà prévue sur la fiche. Contact : contact@axion-ia.com. Réclamation possible auprès de la CNIL.                                                                                                                                                                                                                 |
| Effacement                | Sur demande avec son code : la personne devient « Personne effacée », sa fonction et son identité sont vidées, son adresse est remplacée par un pseudonyme. Aucune ligne n'est supprimée (l'empreinte est gardée pour que l'effacement tienne). L'effacement du dirigeant ne touche pas les collaborateurs qu'il a listés.                                                                                                        |
| Journal                   | Trace « client.complete_depuis_questionnaire » : nombre de collaborateurs ajoutés, nombre d'adresses non reprises (par motif), base légale « 6.1.f_art14 ». Jamais de nom ni d'adresse.                                                                                                                                                                                                                                           |

## (b) Texte d'information pour les collaborateurs (art. 14)

> À faire relire par Will avant tout usage. Il n'est envoyé à personne par ce chantier : **[À DÉCIDER]** comment il parvient aux personnes (en bas du questionnaire collaborateur, dans la politique de confidentialité, ou sur demande).

**Pourquoi vous recevez cette information**

Votre employeur a indiqué votre nom dans le questionnaire que nous lui avons fait remplir avant un audit. Comme nous n'avons pas obtenu ces informations directement auprès de vous, nous vous le disons ici.

**Qui sommes-nous ?**

Axion-IA.com, société qui forme et accompagne les entreprises à l'intelligence artificielle. Vous pouvez nous écrire à contact@axion-ia.com.

**Quelles informations avons-nous ?**

Votre prénom, votre nom et votre fonction, tels que votre employeur les a écrits. Si votre employeur a donné votre adresse e-mail professionnelle et qu'elle est bien celle de votre entreprise, nous la gardons aussi. Nous ne gardons rien d'autre sur vous à ce titre.

**Pourquoi ?**

Pour préparer et suivre la prestation que votre employeur a demandée : savoir qui travaille dans l'entreprise, retrouver la bonne personne, ne pas vous confondre avec quelqu'un d'autre. Nous ne vous envoyons pas de message à cause de cette inscription, et nous ne l'utilisons pas pour de la publicité.

**Sur quelle règle ?**

Notre intérêt légitime à bien préparer une prestation demandée par votre employeur (article 6.1.f du RGPD).

**Qui voit ces informations ?**

Seulement les personnes d'Axion-IA.com qui travaillent sur le dossier de votre entreprise. Nous ne les donnons à personne d'autre pour cet usage.

**Combien de temps ?**

**[À DÉCIDER]** Tant que la relation avec votre entreprise dure, puis pendant le délai prévu pour le dossier client.

**Quels sont vos droits ?**

Vous pouvez nous demander à tout moment de voir vos informations, de les corriger, de les effacer, ou vous opposer à leur usage, y compris à leur traitement par une intelligence artificielle. Écrivez à contact@axion-ia.com ; si vous avez reçu un code pour le questionnaire, indiquez-le : il nous permet de vous retrouver vite. Si vous pensez que vos droits ne sont pas respectés, vous pouvez saisir la CNIL (cnil.fr).

**D'où viennent ces informations ?**

De votre employeur, qui les a saisies dans le questionnaire. Elles ne viennent pas d'une source publique.

## Points à trancher avant fusion

1. Durée de conservation (deux endroits ci-dessus).
2. Test de mise en balance de l'intérêt légitime : rédigé et rangé ?
3. Comment le texte (b) arrive aux collaborateurs (aucun envoi n'est prévu par ce chantier).
4. Reprise d'une adresse de messagerie grand public ou d'un autre domaine : le code ne la reprend jamais d'office, il la propose à Will. Confirmer que ce choix reste le bon.
