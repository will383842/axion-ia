/**
 * Avenant « Demandes reçues par votre page » — VERSION 2 (`demandes-page-v2`). Texte validé le 16/12/2026
 * (`verdict/textes-valides`, section 2), repris au caractère près. La v1 (`texte.ts`) reste intacte : son texte et son
 * empreinte ne changent jamais.
 *
 * ⛔ Proposé seulement derrière l'interrupteur `equipe.avenant_page_v2` (éteint par défaut). Les `{{…}}` sont ceux de la
 * v1 ; `remplirTexteAvenantPage(valeurs, TEXTE_AVENANT_PAGE_V2)` les remplit.
 *
 * ⚠️ Module PUR : aucune base, aucun `server-only`.
 */

/** Version rangée dans `team_page_avenants.version`. */
export const VERSION_AVENANT_PAGE_V2 = "demandes-page-v2";

/** Le modèle NON REMPLI de la v2. */
export const TEXTE_AVENANT_PAGE_V2 = `# Avenant — « Demandes reçues par votre page » (version 2)

**Entre :** AXION IA SAS, {{SOCIETE_IDENTITE}}, représentée par M. Williams Jullin, Président, ci-après « la Société »,
**et :** {{APPORTEUR_PARTIE}}, {{APPORTEUR_STATUT}}, SIREN {{APPORTEUR_SIREN}}, ci-après « l'Apporteur »,
liés par un contrat d'apporteur d'affaires en version {{VERSION_SIGNEE}}, conclu le {{DATE_CONTRESIGNATURE}} (empreinte du texte signé : \`{{CONTRAT_SIGNE_SHA256}}\`), ci-après « le Contrat ».

Conformément à l'article 13.1 du Contrat, cet avenant vous est proposé. **Vous êtes libre de l'accepter ou de le refuser.** Le refuser n'a aucune conséquence : votre page reste en ligne, et si vous aviez accepté la version 1 de cet avenant, elle continue de s'appliquer.

### Article 1 — Ce que remplace cet avenant
Si vous avez accepté la version 1 de l'avenant « Demandes reçues par votre page », la présente version la remplace pour toutes les demandes reçues à partir du jour de votre acceptation. Ne s'appliquent plus à ces demandes, notamment :
- la phrase « Cette transmission n'est pas une déclaration et ne fait naître ni réservation, ni attribution, ni commission » ;
- la condition d'un numéro SIRET pour que la demande vous concerne ;
- le délai de dix jours (voir l'article 9) ;
- s'il figure dans votre Contrat, l'article 22 ter.5, en ce qu'il dit que la transmission d'une demande n'est pas une déclaration ;
- la phrase « Le rappel de l'entreprise par la Société ne vaut jamais rendez-vous pour vous ».

### Article 2 — L'entreprise vous est réservée dès la réception
Lorsqu'une entreprise écrit à la Société depuis votre page, sa demande vaut déclaration de votre part, à la date et à l'heure où le serveur de la Société la reçoit. Elle fait naître à votre profit une réservation provisoire de **60 jours**, dans les conditions de l'article 3.2 du Contrat. Par dérogation aux articles 3.2 et 3.7 du Contrat, cette déclaration n'a pas à passer par votre formulaire, ni à indiquer la personne rencontrée ou la date d'un contact ; vous n'avez pas à avoir rencontré ou joint l'entreprise, et le fait qu'elle dise n'avoir jamais échangé avec vous n'éteint pas la réservation.

**Cela vaut même si la demande ne porte pas de numéro SIRET.** La Société recherche alors le numéro SIRET de l'établissement à partir du nom et de la ville indiqués, et vous en informe. Si elle l'identifie avec certitude dans les cinq jours ouvrés qui suivent la réception, la réservation porte sur cet établissement à la date de réception de la demande ; au-delà, elle prend date le jour de l'identification. Toutefois, si un autre apporteur a déclaré cet établissement entre la réception et l'identification, sa déclaration prime : vous en êtes informé(e), sans savoir qui l'occupe (article 3.5). Un numéro SIRET que vous indiquez vous-même ne compte qu'après confirmation par la Société. Si la Société ne peut pas identifier l'établissement avec certitude, elle vous le dit ; une commande de cette entreprise est alors rattachée comme le prévoit l'article 3.1 du Contrat.

### Article 3 — Ce qui n'est jamais réservé
Aucune réservation ne naît lorsque, à la date de réception de la demande :
- l'établissement est déjà connu de la Société au sens de l'article 3.3 du Contrat (client, devis récent ou devis signé non facturé) ;
- la demande relève d'un des cas de refus de l'article 3.3 bis ;
- l'établissement est déjà pris, au sens de l'article 3.5, par une réservation ou une attribution antérieure, ou par une prise en charge de la Société. La Société ne vous dit jamais qui l'occupe ;
- une autre demande ou déclaration porte sur le même établissement au même instant ; la Société traite alors l'entreprise elle-même.

La demande n'est alors pas conservée en attente au sens de l'article 3.5.

Si l'établissement vous est déjà réservé ou attribué, la demande y est rattachée : elle ne prolonge ni la réservation ni l'attribution (article 3.4 bis).

Dans ces cas, vous êtes informé(e) qu'une demande est arrivée par votre page, sans les coordonnées de l'entreprise.

### Article 4 — Quatre heures ouvrées avant le rappel de la Société
Quand la demande vous est réservée, la Société vous transmet la demande et les coordonnées de l'entreprise, par e-mail et dans votre espace. Elle attend ensuite **quatre heures ouvrées** (du lundi au vendredi, de 9 h à 19 h, heure de Paris) avant de rappeler elle-même l'entreprise, pour vous laisser la possibilité de la joindre si vous le souhaitez.

C'est une possibilité, pas une obligation. **Ne pas rappeler n'est pas un manquement et n'a aucune conséquence** : votre réservation reste la même (articles 2.2 et 2.7 du Contrat). Vous n'avez pas à insister : un seul essai suffit. Vous pouvez indiquer dans votre espace que vous avez joint l'entreprise ; la Société en tient compte pour ne pas la solliciter deux fois. Sans indication de votre part, elle la rappelle. Cette indication n'est pas un compte rendu (article 2.3) ; on n'en tire aucun délai de réponse ni aucune comparaison avec d'autres apporteurs.

Si vous joignez l'entreprise, vous ne négociez ni prix ni conditions et ne concluez rien au nom de la Société (articles 1.2 et 1.4).

Les échanges de la Société avec l'entreprise, ses réponses, ses rappels et ses devis ne vous retirent jamais votre réservation.

### Article 5 — Validation et commission
La réservation est validée dans les conditions de l'article 3.2 de votre Contrat, qui seul fixe les conditions de la validation. Un rendez-vous entre la Société et l'entreprise, y compris celui que l'entreprise prend après sa demande ou que la Société fixe en la rappelant, est un rendez-vous au sens de cet article. La Société traite ces demandes comme toute demande qu'elle reçoit : elle ne s'abstient pas de rappeler l'entreprise ni de lui proposer un rendez-vous dans le seul but de faire échec à la validation (articles 1.3 et 3.2).

La commission est due dans les conditions de l'article 4 du Contrat et de sa grille, sans changement. Une commande signée avant la réception de la demande n'est pas commissionnée.

### Article 6 — Demandes reçues pendant votre page provisoire
Si votre page est une page provisoire (mise en ligne dès la signature, avant la validation de « Ma page »), les articles 2, 3 et 5 s'appliquent. En revanche, la Société ne vous transmet pas les coordonnées de l'entreprise et l'article 4 ne s'applique pas : la Société répond seule à l'entreprise. Vous êtes informé(e) de la réservation, avec le nom et la ville de l'entreprise, sans son message ni les coordonnées de la personne.

### Article 7 — Demandes qui ne comptent pas
Une demande que vous avez rédigée vous-même, ou que vous avez demandé à l'entreprise d'envoyer depuis votre page alors que vous l'aviez déjà jointe, ne fait naître aucune réservation à sa date : une entreprise déjà jointe se déclare directement par votre formulaire. Faire connaître l'adresse de votre page n'est pas susciter une demande. Lorsque la Société constate un tel cas, elle vous en informe par écrit avec son motif ; vous pouvez le contester par écrit, et la Société y répond de façon motivée dans les trente jours. Répondre à l'entreprise et la relancer n'est pas un démarchage au sens de l'article 3.5.

### Article 8 — Coordonnées et notes
Vous n'utilisez les coordonnées transmises qu'aux fins du Contrat. Dans votre espace, vous pouvez écrire une **note courte** (280 caractères au plus) sur chaque demande (par exemple : « rappelée lundi, à recontacter en mars »). N'y mettez que des faits utiles au suivi : pas d'avis sur la personne, pas d'information sur sa santé, sa vie privée ou ses opinions. La Société peut lire ces notes. **À la fin du Contrat, vous effacez les coordonnées que vous auriez conservées, et la Société retire de votre espace les coordonnées et les notes.** Le premier message de la Société à l'entreprise indique qu'elle a écrit depuis votre page et ne mentionne pas votre nom de famille (dérogation à l'article 7.2).

### Article 9 — Le délai de dix jours
Pour les demandes reçues à partir du jour de votre acceptation, **le délai de dix jours de la version 1 n'existe plus** : il est remplacé par la réservation de 60 jours de l'article 2. Un délai de dix jours déjà ouvert à cette date continue de courir jusqu'à sa fin, selon la version 1.

### Article 10 — Liberté de chacun
Vous n'êtes jamais tenu(e) de contacter l'entreprise ni de faire quoi que ce soit après la réception d'une demande. La Société peut, à tout moment et en vous en informant par écrit, cesser d'appliquer le présent avenant à de nouvelles demandes ou retirer votre page ; ce n'est ni un avertissement ni une mesure disciplinaire. Une réservation déjà née suit son cours. Il en va de même si vous retirez vous-même votre page. Pendant le préavis, le présent avenant continue de s'appliquer (article 11.1 bis), sauf retrait de la page. À la fin du Contrat, l'article 12.1 s'applique.

### Article 11 — Prise d'effet et durée
Le présent avenant prend effet le jour de son acceptation, pour les demandes reçues à partir de cette date. Il prend fin avec le Contrat. Il ne modifie aucun autre article du Contrat que ceux qu'il cite. Il est indépendant de l'accord de publication de votre page : il n'en est ni la condition ni la conséquence.

Fait en ligne. Acceptation par l'Apporteur le {{DATE_ACCEPTATION}} (empreinte du présent texte : \`{{TEXTE_SHA256}}\`).
`;
