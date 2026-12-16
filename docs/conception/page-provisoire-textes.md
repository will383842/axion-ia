# Page provisoire et demandes reçues par la page : les textes à valider

**Nature : TEXTES À LIRE ET À VALIDER par Will avant tout allumage.** Aucun code n'est modifié. Rien de ce
qui suit n'est affiché à qui que ce soit tant que Will ne l'a pas validé et qu'un juriste (ou la DPO) ne
l'a pas relu.

- Base lue : `origin/main` au 16/12/2026 (`7b3f476a`) et la conception
  `origin/verdict/conception-page-provisoire:.pr/conception-page-provisoire.md` (sections 3 et 6).
- Rédigé par une routine planifiée, sans échange avec Will. Les points où j'ai dû interpréter la consigne
  sont listés à la fin (section 6). **Lire cette section avant de valider.**
- Ce document est la **PR 0** du découpage de la conception (§ 4).

Quatre textes :

1. la case facultative à la signature (page provisoire) ;
2. l'avenant « demandes-page-v2 » ;
3. les paragraphes de la politique de confidentialité, en français et en anglais ;
4. la phrase sous le formulaire « Écrire à Prénom » pendant la page provisoire.

Pour chacun : le texte proposé, ce qui change par rapport à aujourd'hui, et le risque juridique à faire
relire.

---

## 1. Case facultative à la signature : la page provisoire

### 1.1 Où elle se place

- Sur l'écran de signature du contrat, **après** les cases obligatoires (`ACCEPTATIONS`,
  `src/features/apporteurs-reseau/regles-dossier.ts:34`), dans un bloc séparé, avec un titre à lui.
- **Non cochée** au départ. **Ne pas la cocher n'empêche pas de signer.**
- Elle n'entre **pas** dans `ACCEPTATIONS` (qui sont toutes obligatoires).
- Version figée : `team-publication-provisoire-v1`. Le texte ne sera jamais modifié ensuite : un
  changement = une `v2`.

### 1.2 Texte proposé (tel qu'il s'affiche)

> **Votre page sur le site, dès la signature (facultatif)**
>
> ☐ **J'accepte qu'Axion-IA.com mette en ligne une page à mon nom dès que mon contrat est signé par les
> deux parties.**
>
> **Ce qui est affiché :** mon prénom, un avatar (un rond de couleur avec mes initiales, pas de photo), et
> le lieu où je travaille : mon département, ou ma ville si je la choisis ci-dessous.
>
> **Ce qui n'est jamais affiché :** mon nom de famille, ma photo, mon adresse, mon téléphone, mon e-mail.
>
> **Où :** sur une page à mon prénom du site axion-ia.com, sur la carte de France de l'équipe et sur la page
> de mon département.
>
> **Les messages :** tant que je n'ai pas rempli « Ma page » et qu'elle n'est pas validée, les entreprises
> qui écrivent depuis cette page écrivent à Axion-IA.com. Axion-IA.com leur répond. Je ne reçois pas leurs
> coordonnées.
>
> **Ensuite :** quand « Ma page » est validée, elle remplace cette page, à la même adresse.
>
> **Le retrait :** je peux retirer cette page à tout moment, depuis mon espace ou en écrivant à
> Axion-IA.com. Elle est retirée sans délai, sans motif à donner et sans aucune conséquence pour mon
> contrat. Elle est aussi retirée à la fin de mon contrat.
>
> Cet accord est séparé de mon contrat : je peux le donner ou non, cela ne change rien à ma signature.
>
> **Lieu affiché :**
> ◉ Mon département (conseillé) : **[département, à confirmer]**
> ○ La ville où je travaille : **[commune à saisir]**
>
> _Indiquez la ville où vous travaillez, pas forcément celle où vous habitez. Une petite ville avec un
> prénom peut permettre de vous reconnaître : dans le doute, choisissez le département._

Notes pour l'écran (pas affichées) :

- le choix du lieu n'apparaît que si la case est cochée ;
- le département n'est **jamais** déduit de l'adresse du registre (`ApporteurReseau.adresse`, souvent le
  domicile) : la personne le choisit ou le confirme ;
- la commune est résolue par son code INSEE (comme `resoudreLieu`, `page-equipe.ts:302`).

### 1.3 Ce qui change par rapport à aujourd'hui

| Aujourd'hui | Avec ce texte |
| --- | --- |
| Aucune case sur la page à la signature. La page n'existe qu'après l'écran « Ma page » et l'accord v2 (`ACCORD_PAGE_V2`, `consentements.ts`). | Une case **facultative** permet une page dès la contresignature. |
| Pas de page avec avatar : `PHOTO_OBLIGATOIRE_POUR_PUBLIER = true` (`page-equipe-regles.ts:113`). | Avatar permis **pour la page provisoire seulement** (décision D1 de la conception). La page validée garde la photo obligatoire. |
| Le contrat 2.9 (art. 22 ter) et le 2.10 renvoient l'accord à la case de « Ma page ». | Un **second** accord, plus étroit (prénom, avatar, lieu), donné plus tôt. Il ne remplace pas l'accord de « Ma page », qui reste nécessaire pour la vraie page. |
| La personne choisit ville ou département dans « Ma page ». | Elle le choisit à la signature. Le choix vaut pour l'adresse de la page, qui ne change plus ensuite (D4). |

### 1.4 Risques juridiques à faire relire

1. **Consentement libre (RGPD art. 4.11 et 7.4).** La case ne doit pas conditionner la signature ni être
   présentée comme « attendue ». À vérifier : l'écran, l'e-mail d'invitation et tout message ne doivent
   pas pousser à cocher (pas de « recommandé », pas d'avantage promis).
2. **Personne reconnaissable.** Prénom + petite ville = donnée qui identifie. Le département par défaut
   limite le risque. Faire confirmer que « ville où je travaille » suffit (et non « ville de mon
   établissement »).
3. **Contradiction avec l'article 22 ter** des contrats 2.9 et 2.10, qui font naître la page de la case de
   « Ma page ». Le texte dit que l'accord est séparé du contrat ; faire confirmer qu'il ne faut pas en
   plus une phrase dans le contrat 2.12 (« une page provisoire peut être publiée si l'Apporteur l'a
   accepté par une case distincte »).
4. **Lien de subordination.** Une page sur le site d'Axion-IA.com, au prénom de la personne, avec un
   bouton « Écrire à Prénom » qui arrive chez Axion-IA.com, peut être lue comme un indice d'intégration à
   un service organisé (risque de requalification en salariat). Facultative et retirable sans
   conséquence, c'est défendable ; à faire confirmer.
5. **Information des entreprises qui écrivent** : voir le texte 4 (risque de pratique commerciale
   trompeuse si le bouton fait croire qu'on écrit à la personne).
6. **Preuve.** Garder case, date, empreinte du texte, empreinte IP et navigateur (comme
   `PreuveAvenantPage`) et une ligne `ConsentEvent`. Le retrait doit être aussi simple que l'accord.

---

## 2. Avenant « Demandes reçues par votre page », version 2 (`demandes-page-v2`)

### 2.1 Texte proposé

Même gabarit que la version 1 (`src/features/apporteurs-reseau/avenant-page/texte.ts`) : mêmes champs
`{{…}}`, même ligne de clôture. Le texte est **complet à lui seul** : une personne qui n'a jamais accepté
la version 1 peut accepter directement la version 2.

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
- la phrase « Le rappel de l'entreprise par la Société ne vaut jamais rendez-vous pour vous ».

### Article 2 — L'entreprise vous est réservée dès la réception
Lorsqu'une entreprise écrit à la Société depuis votre page, sa demande vaut déclaration de votre part, à la date et à l'heure où le serveur de la Société la reçoit. Elle fait naître à votre profit une réservation provisoire de **60 jours**, dans les conditions de l'article 3.2 du Contrat. Par dérogation à l'article 3.2, cette déclaration n'a pas à passer par votre formulaire, ni à indiquer la personne rencontrée ou la date d'un contact.

**Cela vaut même si la demande ne porte pas de numéro SIRET.** La réservation porte alors sur l'entreprise dont le nom figure dans la demande. La Société recherche le numéro SIRET de l'établissement à partir du nom et de la ville indiqués, et vous en informe. Une fois ce numéro trouvé, la réservation porte sur cet établissement, **à la date de réception de la demande**. Si la Société ne peut pas identifier l'établissement avec certitude, elle vous le dit ; une commande de cette entreprise est alors rattachée comme le prévoit l'article 3.1 du Contrat.

### Article 3 — Ce qui n'est jamais réservé
Aucune réservation ne naît lorsque, à la date de réception de la demande :
- l'établissement est déjà connu de la Société au sens de l'article 3.3 du Contrat (client, devis récent ou devis signé non facturé) ;
- la demande relève d'un des cas de refus de l'article 3.3 bis ;
- l'établissement est déjà pris, au sens de l'article 3.5, par une réservation ou une attribution antérieure, ou par une prise en charge de la Société. La Société ne vous dit jamais qui l'occupe.

Si l'établissement vous est déjà réservé ou attribué, la demande y est rattachée : elle ne prolonge ni la réservation ni l'attribution (article 3.4 bis).

Dans ces cas, vous êtes informé(e) qu'une demande est arrivée par votre page, sans les coordonnées de l'entreprise.

### Article 4 — Votre priorité de quatre heures ouvrées
Quand la demande vous est réservée, la Société vous transmet la demande et les coordonnées de l'entreprise, par e-mail et dans votre espace. **Si vous le souhaitez**, vous pouvez rappeler l'entreprise vous-même pendant les **quatre heures ouvrées** qui suivent cet envoi (du lundi au vendredi, de 9 h à 19 h, heure de Paris). Ensuite, la Société la rappelle.

C'est une possibilité, pas une obligation. **Ne pas rappeler n'est pas un manquement et n'a aucune conséquence** : votre réservation reste la même (articles 2.2 et 2.7 du Contrat). **Un seul essai suffit** : vous n'avez pas à insister. Indiquez-le dans votre espace. Si vous avez joint l'entreprise, la Société ne la rappelle pas ; si vous ne l'avez pas jointe, la Société la rappelle.

Les échanges de la Société avec l'entreprise, ses réponses, ses rappels et ses devis ne vous retirent jamais votre réservation.

### Article 5 — Validation et commission
La réservation est validée dans les conditions de l'article 3.2 de votre Contrat. **Un rendez-vous entre la Société et l'entreprise, y compris celui que l'entreprise prend après sa demande ou que la Société fixe en la rappelant, compte pour la validation**, dès lors qu'il est pris pendant la réservation.

La commission est due dans les conditions de l'article 4 du Contrat et de sa grille, sans changement. Une commande signée avant la réception de la demande n'est pas commissionnée.

### Article 6 — Demandes reçues pendant votre page provisoire
Si votre page est une page provisoire (mise en ligne dès la signature, avant la validation de « Ma page »), les articles 2, 3 et 5 s'appliquent. En revanche, la Société ne vous transmet pas les coordonnées de l'entreprise et l'article 4 ne s'applique pas : la Société répond seule à l'entreprise. Vous êtes informé(e) de la réservation, sans les coordonnées.

### Article 7 — Demandes qui ne comptent pas
Une demande que vous avez rédigée vous-même, ou que vous avez demandé à l'entreprise d'envoyer depuis votre page alors que vous l'aviez déjà jointe, ne fait naître aucune réservation à sa date : une entreprise déjà jointe se déclare directement par votre formulaire. Faire connaître l'adresse de votre page n'est pas susciter une demande. Lorsque la Société constate un tel cas, elle vous en informe par écrit avec son motif ; vous pouvez le contester par écrit, et la Société y répond de façon motivée dans les trente jours. Répondre à l'entreprise et la relancer n'est pas un démarchage au sens de l'article 3.5.

### Article 8 — Coordonnées et notes
Vous n'utilisez les coordonnées transmises qu'aux fins du Contrat. Dans votre espace, vous pouvez écrire une **note courte** sur chaque demande (par exemple : « rappelée lundi, à recontacter en mars »). N'y mettez que des faits utiles au suivi : pas d'avis sur la personne, pas d'information sur sa santé, sa vie privée ou ses opinions. **Les coordonnées et les notes sont effacées à la fin du Contrat.** Le premier message de la Société à l'entreprise indique qu'elle a écrit depuis votre page et ne mentionne pas votre nom de famille (dérogation à l'article 7.2).

### Article 9 — Le délai de dix jours
Pour les demandes reçues à partir du jour de votre acceptation, **le délai de dix jours de la version 1 n'existe plus** : il est remplacé par la réservation de 60 jours de l'article 2. Un délai de dix jours déjà ouvert à cette date continue de courir jusqu'à sa fin, selon la version 1.

### Article 10 — Liberté de chacun
Vous n'êtes jamais tenu(e) de contacter l'entreprise ni de faire quoi que ce soit après la réception d'une demande. La Société peut, à tout moment, cesser d'appliquer le présent avenant à de nouvelles demandes ou retirer votre page ; ce n'est ni un avertissement ni une mesure disciplinaire. Une réservation déjà née suit son cours. Il en va de même si vous retirez vous-même votre page. Pendant le préavis, le présent avenant continue de s'appliquer (article 11.1 bis), sauf retrait de la page. À la fin du Contrat, l'article 12.1 s'applique.

### Article 11 — Prise d'effet et durée
Le présent avenant prend effet le jour de son acceptation, pour les demandes reçues à partir de cette date. Il prend fin avec le Contrat. Il ne modifie aucun autre article du Contrat que ceux qu'il cite. Il est indépendant de l'accord de publication de votre page : il n'en est ni la condition ni la conséquence.

Fait en ligne. Acceptation par l'Apporteur le {{DATE_ACCEPTATION}} (empreinte du présent texte : `{{TEXTE_SHA256}}`).
```

### 2.2 Ce qui change par rapport à la version 1

| Point | Version 1 (en service) | Version 2 (proposée) |
| --- | --- | --- |
| Effet d'une demande | « n'est pas une déclaration et ne fait naître ni réservation, ni attribution, ni commission » | **Vaut déclaration** à la date de réception ; réservation de 60 jours |
| Sans SIRET | Rien n'est transmis, la personne est seulement informée | **Réservée quand même**, sur le nom de l'entreprise ; la Société cherche le SIRET ; la date reste celle de la réception |
| Exclusions | Dérogation aux art. 3.3 et 3.5 (« ni connue, ni cliente, ni prise ») | Plus de dérogation : les art. 3.3, 3.3 bis et 3.5 **s'appliquent** (clients, devis, réservations antérieures) |
| Délai de 10 jours | Délai pendant lequel les échanges de la Société ne sont pas opposables ; il faut joindre puis déclarer | **Supprimé** pour les nouvelles demandes ; un délai déjà ouvert va à son terme |
| Rappel par la Société | « ne vaut jamais rendez-vous pour vous » | Un rendez-vous pris avec la Société **valide** la réservation |
| Priorité de 4 heures ouvrées | Existe dans l'espace (`TEXTES_DEMANDES`), pas dans l'avenant | **Écrite dans l'avenant**, sans obligation ni sanction, un essai suffit |
| Notes | Rien | Note courte par demande, **effacée à la fin du contrat**, comme les coordonnées |
| Page provisoire | N'existe pas | Réservation oui, coordonnées non, pas de priorité de 4 heures |
| Clause anti-détournement | Oui | **Gardée** (art. 7), et elle compte plus, puisque la date donne maintenant un droit |
| Retrait, préavis, fin | Art. 4 et 5 | Repris (art. 10 et 11) |

### 2.3 Risques juridiques à faire relire

1. **Réservation sans SIRET datée de la réception (le point le plus sensible).** La conception
   recommandait l'inverse (D13 : dater à l'identification du SIRET). Datée à la réception, une demande
   identifiée trois jours plus tard peut **passer devant** un autre collaborateur qui a déclaré le même
   établissement entre-temps, avec SIRET. Ce collaborateur avait une réservation, et il la perd
   rétroactivement. À faire trancher : soit (a) la date de réception l'emporte et l'art. 3.5 du contrat
   de l'autre doit le permettre (il ne le dit pas aujourd'hui : « premier horodatage » s'entend d'une
   déclaration par formulaire), soit (b) borner la recherche du SIRET (ex. 2 jours ouvrés) et dater à la
   réception seulement si l'identification tient dans ce délai. **Je recommande (b).**
2. **Requalification en agent commercial (art. L134-1 du code de commerce).** Une commission sur des
   demandes **entrantes**, venues du site et du référencement d'Axion-IA.com, sans aucune démarche de la
   personne, s'éloigne de l'apport d'affaires (mettre en relation). Le risque reste faible tant que la
   personne ne négocie ni ne conclut, mais le juriste doit le dire.
3. **Lien de subordination.** La priorité de 4 heures pourrait se lire comme une consigne à exécuter
   vite. Le texte dit trois fois « possibilité, pas obligation » ; aucun tableau de bord ne doit mesurer
   la réactivité de la personne ni la comparer aux autres.
4. **Dérogation à l'art. 3.2 (« seul formulaire »).** L'avenant fait d'une demande d'un tiers une
   déclaration de l'Apporteur. Vérifier que cette dérogation, limitée à la page, ne fragilise pas la
   règle du formulaire pour tout le reste.
5. **Validation par la Société elle-même.** Avec l'art. 5, c'est la Société qui, en rappelant,
   provoque la validation qui la rend débitrice. Conforme à l'intention, mais l'art. 3.2 interdit déjà
   de « refuser, différer ou annuler un rendez-vous […] dans le seul but de faire échec à la
   validation » : le juriste doit confirmer que la Société ne peut pas non plus « ne pas rappeler »
   pour éviter la commission (risque de bonne foi, art. 1104 du code civil).
6. **Contrats 2.8 à 2.10 contre 2.11.** La validation diffère (rendez-vous **tenu** avant 2.11,
   rendez-vous **pris** depuis 2.11). Le texte renvoie à « l'article 3.2 de votre Contrat » pour
   rester juste dans les deux cas ; à vérifier.
7. **Acceptation par une case.** L'art. 13.1 exige un avenant « soumis à la signature ». La version 1
   s'accepte déjà par une case (`avenant-page/acceptation.ts`) ; faire confirmer que la preuve
   (empreinte, date, IP) vaut signature électronique simple suffisante.
8. **Notes de la personne.** Elle devient responsable de ce qu'elle écrit (RGPD) ; le texte limite le
   contenu, mais l'écran devra limiter la longueur (≈ 300 caractères) et le juriste dire si la Société
   peut les lire.
9. **Coût.** Pas un risque juridique, mais à garder en tête : la Société commissionnera des demandes
   qu'elle aurait peut-être reçues sans la page (D15, essai mesuré de 3 mois).

---

## 3. Politique de confidentialité (FR et EN)

Fichier concerné : `src/content/legal.ts`. Deux paragraphes : un **nouveau** pour les collaborateurs, et
la **mise à jour** de celui des demandes (≈ l. 709 en FR, ≈ l. 864 en EN). Le paragraphe des demandes est
gardé par `src/content/__tests__/la-notice-dit-vrai-sur-les-demandes-des-pages.spec.ts` : le test devra
suivre.

### 3.1 Nouveau paragraphe : la page des collaborateurs

À placer juste après « Réseau d'apporteurs d'affaires » (≈ l. 695 FR, ≈ l. 853 EN).

**FR — titre : « Page des collaborateurs sur notre site »**

> Si vous êtes collaborateur du réseau Axion-IA.com, nous pouvons publier une page à votre prénom sur
> notre site, seulement si vous l'acceptez. **Page provisoire** : si vous cochez la case prévue à la
> signature de votre contrat, une page est mise en ligne dès que le contrat est signé par les deux parties.
> Elle affiche votre prénom, un avatar (vos initiales, sans photo) et votre département, ou la ville où
> vous travaillez si vous l'avez choisie. Elle apparaît aussi sur la carte de l'équipe et sur la page de
> votre département. Elle n'est pas proposée aux moteurs de recherche. **Page validée** : quand vous avez
> rempli l'écran « Ma page » et donné votre accord, elle remplace la page provisoire, à la même adresse,
> avec votre photo et vos réponses. Votre nom de famille, votre adresse, votre téléphone et votre e-mail
> ne sont jamais affichés. Base légale : votre consentement (RGPD art. 6.1.a), que vous pouvez retirer à
> tout moment, sans motif et sans conséquence sur votre contrat, depuis votre espace ou en écrivant à
> contact@axion-ia.com. La page est alors retirée sans délai. Conservation : la page est retirée au plus
> tard à la fin de votre contrat ; la preuve de votre accord (date, texte accepté, empreinte de connexion)
> est conservée pendant cinq ans après la fin du contrat, pour pouvoir justifier de cet accord. Vous
> disposez des droits d'accès, de rectification, d'effacement, d'opposition et de limitation, en écrivant
> à contact@axion-ia.com, et du droit d'introduire une réclamation auprès de la CNIL.

**EN — title: “Network members' pages on our site”**

> If you are a member of the Axion-IA.com network, we may publish a page under your first name on our
> site, only if you agree. **Provisional page**: if you tick the box offered when you sign your contract,
> a page goes online as soon as the contract has been signed by both parties. It shows your first name, an
> avatar (your initials, no photo) and your département, or the town where you work if you chose it. It
> also appears on the team map and on the page of your département. It is not offered to search engines.
> **Approved page**: once you have filled in the “My page” screen and given your consent, it replaces the
> provisional page, at the same address, with your photo and your answers. Your last name, address, phone
> number and e-mail address are never shown. Legal basis: your consent (GDPR art. 6.1.a), which you may
> withdraw at any time, without giving a reason and with no effect on your contract, from your space or by
> writing to contact@axion-ia.com. The page is then removed without delay. Retention: the page is removed
> at the latest when your contract ends; the proof of your consent (date, accepted text, connection
> fingerprint) is kept for five years after the contract ends, so that the consent can be evidenced. You
> have the rights of access, rectification, erasure, objection and restriction, by writing to
> contact@axion-ia.com, and the right to lodge a complaint with the CNIL.

### 3.2 Paragraphe mis à jour : « Demandes envoyées depuis la page d'un collaborateur »

Texte complet, qui **remplace** le texte actuel (même ancre `demandes-depuis-la-page-d-un-collaborateur`).
Les passages nouveaux sont en gras ici ; ils ne le seront pas sur le site.

**FR**

> Lorsque vous nous écrivez depuis la page d'un collaborateur indépendant du réseau Axion-IA.com, votre
> demande arrive chez Axion-IA.com, qui vous répond et, si vous demandez à être rappelé, vous rappelle.
> **Si cette page est récente et que le collaborateur ne l'a pas encore complétée, votre demande et vos
> coordonnées restent chez Axion-IA.com : elles ne lui sont pas transmises.** Le collaborateur peut être
> informé que vous avez écrit depuis sa page, **et votre entreprise peut lui être rattachée pour le suivi
> commercial. Pour cela, si vous n'avez pas indiqué de numéro SIRET, nous pouvons le rechercher dans les
> registres publics des entreprises, à partir du nom et de la ville que vous indiquez.** Si votre
> entreprise n'est ni cliente d'Axion-IA.com, ni déjà suivie, nous transmettons aussi au collaborateur
> votre message et vos coordonnées (nom, téléphone, adresse e-mail, ville, nom **et, s'il est connu,
> SIRET** de l'entreprise), pour qu'il puisse vous joindre s'il le souhaite ; **il peut y ajouter une
> courte note de suivi.** Il ne les utilise qu'aux fins de son contrat avec Axion-IA.com et les efface,
> **avec ses notes,** à la fin de celui-ci. Pour une entreprise déjà cliente ou déjà suivie, il peut
> seulement être informé qu'une demande est arrivée, sans vos coordonnées. Le collaborateur est
> indépendant : il n'agit pas au nom d'Axion-IA.com. Base légale : les mesures précontractuelles que vous
> demandez. Tant que l'équipe n'a pas noté de suite à votre demande (rendez-vous pris, échange au
> téléphone, réponse notée, demande classée), nous vous écrivons au plus deux fois à son sujet ; chaque
> message vous permet de vous y opposer. Conservation : comme les autres demandes adressées à
> Axion-IA.com.

**EN**

> When you write to us from the page of an independent member of the Axion-IA.com network, your request
> reaches Axion-IA.com, which replies to you and, if you ask to be called back, calls you back. **If that
> page is new and the network member has not completed it yet, your request and your contact details stay
> with Axion-IA.com: they are not passed on to them.** The network member may be told that you wrote from
> their page, **and your company may be linked to them for sales follow-up. For that purpose, if you did
> not give a SIRET number, we may look it up in public company registers, from the name and town you
> give.** If your company is neither a client of Axion-IA.com nor already being followed, we also pass
> your message and your contact details (name, telephone number, e-mail address, city, company name **and,
> when known, SIRET**) on to them, so that they can contact you if they wish; **they may add a short
> follow-up note.** They use them only for the purposes of their contract with Axion-IA.com and erase
> them, **together with their notes,** when that contract ends. For a company that is already a client or
> already being followed, they can only be told that a request has arrived, without your contact details.
> The network member is independent: they do not act on behalf of Axion-IA.com. Legal basis: the
> pre-contractual steps you request. As long as the team has not recorded a follow-up to your request (a
> meeting booked, a phone conversation, a reply recorded, the request closed), we write to you at most
> twice about it; each message lets you object. Retention: the same as other requests sent to
> Axion-IA.com.

### 3.3 Ce qui change par rapport à aujourd'hui

| Aujourd'hui | Avec ces textes |
| --- | --- |
| **Aucun** paragraphe ne décrit la page des collaborateurs elle-même (ni provisoire, ni validée) : la politique n'en parle pas du tout. | Un paragraphe la décrit, provisoire et validée, avec sa base (consentement) et sa durée. Ce manque existe **déjà** pour les pages validées en ligne. |
| Transmission au collaborateur seulement « si votre demande porte le numéro SIRET ». | Transmission possible sans SIRET ; recherche du SIRET dans les registres publics ; rattachement de l'entreprise au collaborateur. |
| Rien sur la page provisoire. | Pendant la provisoire : rien n'est transmis. |
| Rien sur les notes. | Note courte de suivi, effacée avec les coordonnées. |

### 3.4 Risques juridiques à faire relire

1. **Durée de conservation de la preuve (5 ans).** Je l'ai alignée sur la prescription de droit commun
   (art. 2224 du code civil). Le dépôt ne fixe pas de durée pour `ConsentEvent` : à confirmer, ou
   remplacer par la durée réellement appliquée.
2. **Personne qui écrit et rattachement commercial.** Le rattachement de l'entreprise n'est pas une
   donnée personnelle nouvelle, mais il dit à qui vont ses coordonnées (art. 13 RGPD, destinataires).
   Faire confirmer que « mesures précontractuelles » couvre aussi la recherche du SIRET, ou s'il faut
   citer l'intérêt légitime (6.1.f) pour ce point.
3. **Rémunération du collaborateur.** La politique ne dit pas que le collaborateur est rémunéré si
   l'entreprise commande. Pas d'obligation identifiée en B2B, mais c'est une question de loyauté vis-à-vis
   de l'entreprise (décision laissée à Will dans la conception, § 6.8).
4. **Registre des traitements** (`docs/rgpd/`) : une entrée à ajouter pour la page provisoire ; la
   politique seule ne suffit pas.
5. **Test de garde** : `la-notice-dit-vrai-sur-les-demandes-des-pages.spec.ts` vérifie que la notice dit
   vrai. Le nouveau texte ne doit être publié **qu'avec** le code qui le rend vrai (PR 7 et PR 13), pas
   avant : sinon la politique annoncerait un rattachement qui n'existe pas.

---

## 4. Phrase sous le formulaire pendant la page provisoire

Fichier concerné : `src/lib/equipe/ecrire-a.ts` (fonctions `sousTitreEcrireA`, `mentionTransmission`,
`etapesApres`). Chacune reçoit une **variante provisoire** ; la variante de la page validée ne change pas.

### 4.1 Textes proposés (variante provisoire)

- **Sous le titre « Écrire à Prénom »** (remplace `sousTitreEcrireA`) :

  > Votre message est reçu par l'équipe Axion-IA.com, qui vous répond.

- **Mention sous le formulaire** (remplace `mentionTransmission`) :

  > Pour l'instant, votre message et vos coordonnées restent chez Axion-IA.com : ils ne sont transmis à
  > personne d'autre. Aucune revente, aucun profilage.

- **« Ce qui se passe ensuite »** (remplace `etapesApres`) :

  > 1. Votre message arrive chez Axion-IA.com.
  > 2. Axion-IA.com vous répond.
  > 3. Si vous avez demandé un rappel, Axion-IA.com vous appelle.

- Le bouton garde son nom, « Écrire à Prénom » (D7).

### 4.2 Ce qui change par rapport à aujourd'hui

| Aujourd'hui (page validée) | Pendant la page provisoire |
| --- | --- |
| « Axion-IA.com vous répond, et Prénom peut en être informé(e). » | « Votre message est reçu par l'équipe Axion-IA.com, qui vous répond. » |
| « Axion-IA.com peut transmettre votre message et vos coordonnées à Prénom pour y donner suite. » | « Pour l'instant, votre message et vos coordonnées restent chez Axion-IA.com : ils ne sont transmis à personne d'autre. » |
| Formulaire refusé si la page n'est pas `publie` (`actions-equipe.ts`). | Formulaire accepté sur une page provisoire visible. |

### 4.3 Risques juridiques à faire relire

1. **Pratique commerciale trompeuse.** Un bouton « Écrire à Prénom » qui arrive chez Axion-IA.com pourrait
   faire croire qu'on écrit à la personne. La phrase sous le titre le dit dès la première ligne ; le
   juriste doit dire si c'est assez visible ou s'il faut changer le bouton (« Écrire à Axion-IA.com »).
2. **Information de la personne qui écrit (RGPD art. 13).** Si, une fois (B) allumé, la personne de la
   page est **informée** d'une demande pendant la provisoire (avenant v2, art. 6), la mention « transmis à
   personne d'autre » reste vraie pour les coordonnées, mais l'existence de la demande, elle, est
   signalée. À faire confirmer : la mention complète est dans la politique (texte 3.2) et le formulaire y
   renvoie déjà par sa case.
3. **Aucun mot « provisoire »** sur le site (D6) : rien à relire, mais la phrase ne doit pas l'employer.

---

## 5. Ordre conseillé de validation

1. Texte 1 (case) et texte 3.1 (politique, page des collaborateurs), **ensemble** : ils fondent la page
   provisoire.
2. Texte 4 (formulaire), avec le texte 3.2 pour sa première phrase (« restent chez Axion-IA.com »).
3. Texte 2 (avenant v2) **après** la décision sur le risque 2.3-1 (date d'une réservation sans SIRET).
4. Texte 3.2 complet (rattachement, SIRET, notes) en même temps que l'avenant v2 et le code de (B).

---

## 6. Points que j'ai dû interpréter (à confirmer par Will)

La consigne était courte ; voici comment je l'ai lue. Chaque point change le texte.

1. **« Entreprise réservée dès la réception, même sans SIRET »** : je l'ai écrit tel quel (art. 2 de
   l'avenant), **contre** la recommandation D13 de la conception (dater à l'identification). Voir le
   risque 2.3-1 et l'option (b).
2. **« Un essai suffit »** : je l'ai lu comme « une seule tentative de rappel suffit, sans obligation
   d'insister ; si la personne n'a pas joint l'entreprise, Axion-IA.com la rappelle ». Si cela voulait
   dire autre chose (par exemple un essai de 3 mois de l'avenant, D15), l'art. 4 est à réécrire.
3. **« Notes courtes »** : je les ai lues comme des notes que la **personne** écrit sur chaque demande
   dans son espace. Cette fonction n'existe pas aujourd'hui dans le code.
4. **Demandes pendant la page provisoire** : j'ai suivi D18 (réservées, sans coordonnées, sans priorité
   de 4 heures). Supprimer l'art. 6 de l'avenant si Will veut qu'elles restent hors de (B).
5. **Délai de 10 jours déjà ouvert** : il va à son terme selon la version 1 (art. 9). Autre choix
   possible : le convertir en réservation de 60 jours datée de la demande.
6. **« Clic sur sa fiche »** (D17) : non repris dans l'avenant, faute d'être dans la consigne. L'art. 2
   ne couvre que les demandes écrites depuis la page.
7. **Date d'arrivée** (« depuis décembre 2026 ») : la conception l'affiche sur la provisoire, la consigne
   ne la cite pas. Je ne l'ai pas mise dans la case. Si elle est gardée, ajouter « le mois où j'ai rejoint
   Axion-IA.com » à « Ce qui est affiché ».
