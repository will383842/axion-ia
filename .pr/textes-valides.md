# Textes validés le 16/12/2026 (page provisoire et demandes reçues par la page)

Validés par délégation de Williams Jullin (16/12), après trois juges : droit, argent, données et véracité.
Valider un texte n'allume rien et n'accepte rien à la place de personne.

## Conditions de publication
- Politique, paragraphe des demandes : en deux temps. Avec la page provisoire, insérer seulement après la première phrase actuelle : « Si le collaborateur n'a pas encore complété sa page, votre demande et vos coordonnées restent chez Axion-IA.com : elles ne lui sont pas transmises ; il peut seulement être informé du nom et de la ville de votre entreprise. » (et son équivalent anglais). Le texte complet ne part qu'avec le code qui le rend vrai.
- Sous-titre du formulaire provisoire affiché au-dessus des champs, en taille normale.
- Page provisoire en noindex ; retrait possible depuis l'espace ; cache de la carte expiré au retrait.
- Avenant v2 : écran de notes à 280 caractères, effacement des notes, retrait des coordonnées et notes en fin de contrat.

## Règles que le code doit suivre
- Ne pas rappeler sous 4 heures ouvrées ne fait JAMAIS perdre la réservation : la Société rappelle, c'est tout.
- Date de réception si le SIRET est identifié en 5 jours ouvrés au plus, sinon date d'identification ; une déclaration d'un autre apporteur faite entre-temps prime.
- SIRET saisi par la personne : à confirmer en console. Égalité d'horodatage : aucune réservation.

## 1. Case à la signature (`team-publication-provisoire-v1`)
> **Votre page sur le site, dès la signature (facultatif)**
>
> ☐ **J'accepte qu'Axion-IA.com mette en ligne une page à mon prénom dès que mon contrat est signé par les deux parties.**
>
> **Ce qui est affiché :** mon prénom, un avatar (un rond de couleur avec mes initiales, pas de photo), et le lieu où je travaille : mon département, ou ma ville si je la choisis ci-dessous.
>
> **Ce qui n'est jamais affiché :** mon nom de famille, ma photo, mon adresse, mon téléphone, mon e-mail.
>
> **Où :** sur une page à mon prénom du site axion-ia.com, sur la carte de France de l'équipe et sur la page de mon département. Elle n'est pas proposée aux moteurs de recherche.
>
> **Les messages :** tant que je n'ai pas rempli « Ma page » et qu'elle n'est pas validée, les entreprises qui écrivent depuis cette page écrivent à Axion-IA.com. Axion-IA.com leur répond. Je ne reçois pas leurs coordonnées.
>
> **Ensuite :** quand « Ma page » est validée, elle remplace cette page.
>
> **Le retrait :** je peux retirer cette page à tout moment, depuis mon espace ou en écrivant à Axion-IA.com. Elle est retirée sans délai, sans motif à donner et sans aucune conséquence pour mon contrat ni pour mes commissions. Elle est aussi retirée à la fin de mon contrat.
>
> Cet accord est séparé de mon contrat : je peux le donner ou non, cela ne change rien à ma signature.
>
> **Lieu affiché :**
> ◉ Mon département (conseillé) : **[département, à confirmer]**
> ○ La ville où je travaille : **[commune à saisir]**
>
> _Indiquez la ville où vous travaillez, pas forcément celle où vous habitez. Une petite ville avec un prénom peut permettre de vous reconnaître : dans le doute, choisissez le département._

## 2. Avenant « demandes-page-v2 »
```markdown
# Avenant — « Demandes reçues par votre page » (version 2)

**Entre :** AXION IA SAS, {{SOCIETE_IDENTITE}}, représentée par M. Williams Jullin, Président, ci-après « la Société »,
**et :** {{APPORTEUR_PARTIE}}, {{APPORTEUR_STATUT}}, SIREN {{APPORTEUR_SIREN}}, ci-après « l'Apporteur »,
liés par un contrat d'apporteur d'affaires en version {{VERSION_SIGNEE}}, conclu le {{DATE_CONTRESIGNATURE}} (empreinte du texte signé : `{{CONTRAT_SIGNE_SHA256}}`), ci-après « le Contrat ».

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

Fait en ligne. Acceptation par l'Apporteur le {{DATE_ACCEPTATION}} (empreinte du présent texte : `{{TEXTE_SHA256}}`).
```

## 3. Politique de confidentialité : page des collaborateurs
**FR — titre : « Page des collaborateurs sur notre site »**

> Si vous êtes collaborateur du réseau Axion-IA.com, nous pouvons publier une page à votre prénom sur notre site, seulement si vous l'acceptez. **Page provisoire** : si vous cochez la case prévue à la signature de votre contrat, une page est mise en ligne dès que le contrat est signé par les deux parties. Elle affiche votre prénom, un avatar (vos initiales, sans photo) et votre département, ou la ville où vous travaillez si vous l'avez choisie. Elle apparaît aussi sur la carte de l'équipe et sur la page de votre département. Elle n'est pas proposée aux moteurs de recherche. **Page validée** : quand vous avez rempli l'écran « Ma page » et donné votre accord, elle remplace la page provisoire, avec votre photo et vos réponses. Votre nom de famille, votre adresse, votre téléphone et votre e-mail ne sont jamais affichés. Base légale : votre consentement (RGPD art. 6.1.a), que vous pouvez retirer à tout moment, sans motif et sans conséquence sur votre contrat, depuis votre espace ou en écrivant à contact@axion-ia.com. La page est alors retirée sans délai. Conservation : la page est retirée au plus tard à la fin de votre contrat ; la preuve de votre accord (date, texte accepté, empreinte de connexion) est conservée cinq ans après la fin du contrat, pour pouvoir justifier de cet accord. Elle n'est pas supprimée automatiquement à ce jour : elle est effacée à l'issue de cette durée, lors d'une revue. Vous disposez des droits d'accès, de rectification, d'effacement, d'opposition et de limitation, en écrivant à contact@axion-ia.com, et du droit d'introduire une réclamation auprès de la CNIL.

**EN — title: “Network members' pages on our site”**

> If you are a member of the Axion-IA.com network, we may publish a page under your first name on our site, only if you agree. **Provisional page**: if you tick the box offered when you sign your contract, a page goes online as soon as the contract has been signed by both parties. It shows your first name, an avatar (your initials, no photo) and your département, or the town where you work if you chose it. It also appears on the team map and on the page of your département. It is not offered to search engines.
> **Approved page**: once you have filled in the “My page” screen and given your consent, it replaces the provisional page, with your photo and your answers. Your last name, address, phone number and e-mail address are never shown. Legal basis: your consent (GDPR art. 6.1.a), which you may withdraw at any time, without giving a reason and with no effect on your contract, from your space or by writing to contact@axion-ia.com. The page is then removed without delay. Retention: the page is removed at the latest when your contract ends; the proof of your consent (date, accepted text, connection fingerprint) is kept for five years after the contract ends, so that the consent can be evidenced. It is not deleted automatically at present: it is erased at the end of that period, during a review. You have the rights of access, rectification, erasure, objection and restriction, by writing to contact@axion-ia.com, and the right to lodge a complaint with the CNIL.

## 4. Politique de confidentialité : demandes depuis la page
FR

> Lorsque vous nous écrivez depuis la page d'un collaborateur indépendant du réseau Axion-IA.com, votre demande arrive chez Axion-IA.com, qui vous répond et, si vous demandez à être rappelé, vous rappelle.
> Si le collaborateur n'a pas encore complété sa page, votre demande et vos coordonnées restent chez Axion-IA.com : elles ne lui sont pas transmises ; il peut seulement être informé du nom et de la ville de votre entreprise. Le collaborateur peut être informé que vous avez écrit depuis sa page, et votre entreprise peut lui être rattachée pour le suivi commercial. Pour cela, si vous n'avez pas indiqué de numéro SIRET, nous pouvons le rechercher dans les registres publics des entreprises, à partir du nom et de la ville que vous indiquez. Si votre entreprise n'est ni cliente d'Axion-IA.com, ni déjà suivie, nous transmettons aussi au collaborateur votre message et vos coordonnées (nom, téléphone, adresse e-mail, ville, nom et, s'il est connu, SIRET de l'entreprise), pour qu'il puisse vous joindre s'il le souhaite ; il peut y ajouter une courte note de suivi. Il ne les utilise qu'aux fins de son contrat avec Axion-IA.com et les efface,
> avec ses notes, à la fin de celui-ci. Pour une entreprise déjà cliente ou déjà suivie, il peut seulement être informé qu'une demande est arrivée, sans vos coordonnées. Le collaborateur est indépendant : il n'agit pas au nom d'Axion-IA.com, qui peut le rémunérer si votre entreprise devient cliente. Base légale : les mesures précontractuelles que vous demandez, pour la réponse à votre demande ; notre intérêt légitime à faire fonctionner notre réseau de collaborateurs, pour la transmission au collaborateur, le rattachement de votre entreprise et la recherche du SIRET, auxquels vous pouvez vous opposer en écrivant à contact@axion-ia.com. Tant que l'équipe n'a pas noté de suite à votre demande (rendez-vous pris, échange au téléphone, réponse notée, demande classée), nous vous écrivons au plus deux fois à son sujet ; chaque message vous permet de vous y opposer. Conservation : comme les autres demandes adressées à Axion-IA.com.

**EN**

> When you write to us from the page of an independent member of the Axion-IA.com network, your request reaches Axion-IA.com, which replies to you and, if you ask to be called back, calls you back. If the network member has not completed their page yet, your request and your contact details stay with Axion-IA.com: they are not passed on to them; they may only be told the name and town of your company. The network member may be told that you wrote from their page, and your company may be linked to them for sales follow-up. For that purpose, if you did not give a SIRET number, we may look it up in public company registers, from the name and town you give. If your company is neither a client of Axion-IA.com nor already being followed, we also pass your message and your contact details (name, telephone number, e-mail address, city, company name and, when known, SIRET) on to them, so that they can contact you if they wish; they may add a short follow-up note. They use them only for the purposes of their contract with Axion-IA.com and erase them, together with their notes, when that contract ends. For a company that is already a client or already being followed, they can only be told that a request has arrived, without your contact details. The network member is independent: they do not act on behalf of Axion-IA.com, which may pay them if your company becomes a client. Legal basis: the pre-contractual steps you request, for the reply to your request; our legitimate interest in running our network of members, for passing your request on to them, linking your company to them and looking up the SIRET, which you may object to by writing to contact@axion-ia.com. As long as the team has not recorded a follow-up to your request (a meeting booked, a phone conversation, a reply recorded, the request closed), we write to you at most twice about it; each message lets you object. Retention: the same as other requests sent to Axion-IA.com.

## 5. Formulaire pendant la page provisoire
- **Sous le titre « Écrire à Prénom »** (remplace `sousTitreEcrireA`) :

  > Votre message est reçu par l'équipe Axion-IA.com, qui vous répond.

- **Mention sous le formulaire** (remplace `mentionTransmission`) :

  > Pour l'instant, votre message et vos coordonnées restent chez Axion-IA.com : {Prénom} peut seulement être informé(e) du nom de votre entreprise. Aucune revente, aucun profilage.

- **« Ce qui se passe ensuite »** (remplace `etapesApres`) :

  > 1. Votre message arrive chez Axion-IA.com.
  > 2. Axion-IA.com vous répond.
  > 3. Si vous avez demandé un rappel, Axion-IA.com vous appelle.

- Le bouton garde son nom, « Écrire à Prénom » (D7).
