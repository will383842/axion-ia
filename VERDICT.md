# Verdict : corrections de texte du contrat 2.11 et de l'avenant n° 2

**Tête relue** : `4bbe1623597790b19f88f48b1d77776bf1213e94` (branche `claude/contrat-2-11-corrections`, PR en brouillon).

**Verdict : BON AVEC RÉSERVES** (trois points à trancher, ci-dessous).

## Empreintes (SHA-256)

- Avenant n° 2 (`TEXTE_AVENANT_2_11_SHA256`), écrite en dur dans `contrat-2-11-corrections-2.spec.ts` : `8865bc88de803a6180e704ff87027dacb478bda4bf60efe50e8cf9bbb5cbddb7`
- Contrat 2.11 (refigée dans `contrat-2-11-texte.spec.ts`) : `1b4a6055df99c2a90e6e00115e425aace2e7cf3669345905aa16f29e05a22aa1`

## Constats

1. **Phrase de l'avenant art. 1 en double (à trancher).** L'avenant disait déjà « L'avenant « Demandes reçues par votre page : option d'appel », s'il a été accepté, reste en vigueur. » Je l'ai gardée et j'ai ajouté la phrase demandée mot pour mot (point 7) ; les deux se suivent et se recoupent. Correctif possible : supprimer l'ancienne.
2. **Point 9, « même avec l'accord de l'entreprise ».** Le contrat 2.11 assemblé (art. 3.2) dit : « Ne vaut pas réservation celle que l'Apporteur, ou une personne agissant pour son compte, effectue lui-même. Si l'entretien a néanmoins lieu avec l'entreprise, il est réputé réservé le jour où il a lieu. » Il ne dit rien de l'accord de l'entreprise : il ne contredit pas l'avenant, mais ne l'énonce pas. De plus, « il doit alors se tenir pendant les 60 jours » découle de la règle « seule la date de la réservation doit se situer dans ce délai » : cohérent, sans phrase identique.
3. **Point 4 (art. 4.5 ter / 12.4).** J'ai posé la phrase mot pour mot. L'article 12.4 assemblé parle du solde négatif après reprises ou avoirs de l'article 5.7 ; je n'ai pas vérifié qu'il contient bien une « limite » à laquelle renvoyer (voir le texte ci-dessous, à lire par le relecteur).

Pas modifié : textes 2.6, 2.8, 2.9, 2.10, `demandes-page-v1`. `docs/contrat-apporteur-clauses.md` : déjà marqué périmé, rien à aligner.

## Tests lancés (résultats réels)

- `vitest run src/features/apporteurs-reseau` : un premier passage avant mise à jour de deux tests a donné 2 échecs, tous deux dans `contrat-2-11-texte.spec.ts` (phrases anciennes). Corrigés ; ensuite `contrat-2-11*` + `avenant` : 16 fichiers, 231 tests verts.
- Nouveau test `contrat-2-11-corrections-2.spec.ts` : un test par phrase nouvelle (contrat assemblé, avenant, résumé), anciennes formulations absentes, empreinte de l'avenant en dur.
- Preuve de rougissement : suppression de la phrase du point 4 dans `contrat-v2-11.ts` ⇒ 2 tests rouges (la phrase et l'empreinte du contrat), puis phrase remise.
- `tsc --noEmit` : OK. ESLint et Prettier sur les fichiers touchés : OK.
- `tests/unit/ci` en entier + `structure-document`, `rate-limit`, `limites-connexion-admin`, `delai-interne-sous-le-budget` : 250 fichiers verts, 1 ignoré ; 2287 tests verts, 11 ignorés.
- Ensemble du dossier `apporteurs-reseau`, dernier passage complet : 534 fichiers verts sur 535 ; le seul échec était `contrat-2-11-texte.spec.ts`, corrigé ensuite et relancé en vert.

## Texte assemblé du contrat 2.11 (articles demandés)

> **3.2 — Déclaration, réservation provisoire et validation par la réservation d'un rendez-vous.** La réservation naît de la **déclaration** de l'entreprise, faite par l'Apporteur **au moyen du seul formulaire** accessible depuis son lien personnel et, une fois l'espace en ligne ouvert, de celui qu'il contient. **Une déclaration adressée par tout autre moyen, notamment par courrier électronique, est sans effet** : la Société invite alors l'Apporteur à utiliser le formulaire. Aucun droit n'est acquis du seul fait d'une démarche non déclarée.
>
> La déclaration comporte l'identification de l'entreprise et le **numéro SIRET de l'établissement** visité, le **nom et la fonction de la personne rencontrée**, un **moyen direct de la joindre**, à savoir son adresse électronique et son numéro de téléphone, et la **date du contact**. Cette date n'est recueillie qu'aux seules fins des articles 3.4 bis et 3.7 ; l'adresse électronique sert en outre au premier message que la Société adresse à la personne (article 7.2) et au rattachement d'un rendez-vous à la déclaration. Aucune de ces données ne fait l'objet d'une exploitation statistique.
>
> **Réservation provisoire.** La déclaration enregistrée fait naître, au profit de l'Apporteur, une **réservation provisoire** de l'établissement déclaré, pour une durée de **60 jours**, qui prend fin au terme du 60e jour, à minuit, heure de Paris ; le jour de l'enregistrement de la déclaration, constaté par l'horodatage du serveur de la Société, compte pour le premier jour. Pendant cette durée, l'établissement ne peut être ni réservé ni attribué à un autre Apporteur, ni pris en charge par la Société (article 3.5). La date de fin de la réservation est indiquée à l'Apporteur lors de l'enregistrement.
>
> **Validation par la réservation d'un rendez-vous.** L'attribution devient **définitive** à la **réservation du premier rendez-vous** entre la Société et un représentant de l'établissement déclaré, **dès lors que cette réservation est faite pendant la réservation provisoire**. Le rendez-vous peut se tenir après le terme des 60 jours : seule la date de sa réservation doit se situer dans ce délai. L'attribution est définitive à la date de la réservation, quels qu'en soient l'objet, la durée et le résultat du rendez-vous, et même s'il est ensuite reporté, annulé ou n'a pas lieu. La réservation d'un rendez-vous s'entend de sa prise, au sens de l'alinéa suivant.
>
> Le rendez-vous s'entend d'un entretien entre la Société et un représentant de l'établissement déclaré — la personne déclarée ou toute autre personne agissant pour cet établissement —, tenu **en visio, par téléphone ou en personne**. Il est pris à la date à laquelle sa tenue est convenue ; l'entretien qui a lieu sans avoir été fixé à l'avance est réputé pris le jour où il a lieu. Le report, convenu entre la Société et l'entreprise, d'un rendez-vous pris pendant la réservation provisoire conserve la date à laquelle ce rendez-vous a été pris. **Ne vaut pas réservation celle que l'Apporteur, ou une personne agissant pour son compte, effectue lui-même.** Si l'entretien a néanmoins lieu avec l'entreprise, il est réputé réservé le jour où il a lieu.
>
> La Société ne peut refuser, différer ou annuler un rendez-vous, ni s'abstenir de constater sa réservation, dans le seul but de faire échec à la validation (article 1.3).
>
> **Un rendez-vous pris avant l'enregistrement de la déclaration est sans effet sur celle-ci**, quelle que soit la date à laquelle il a lieu.
>
> **Validation par la commande.** La **commande** de l'établissement déclaré (article 4.4) signée pendant la réservation provisoire **vaut validation**, même en l'absence de tout rendez-vous : l'attribution est définitive à la date de cette signature et la commande est commissionnée dans les conditions de l'article 4. Ne vaut pas validation la signature d'un devis émis par la Société avant la déclaration : l'établissement relevait alors de l'article 3.3.
>
> **Rattachement.** La validation n'est pas subordonnée à ce que l'entreprise cite l'Apporteur. La Société recherche elle-même, sur les données dont elle dispose, les rendez-vous et les commandes des établissements réservés. L'Apporteur peut, s'il le souhaite, lui signaler un rendez-vous par tout moyen ; il n'y est jamais tenu et l'absence de signalement ne le prive d'aucun droit. Lorsqu'un rendez-vous ne permet pas de savoir pour quel établissement d'une même entreprise la personne agit, il est rattaché à l'établissement dont la personne déclarée a pris le rendez-vous et, à défaut, à celui dont la déclaration porte l'horodatage le plus ancien.
>
> **Constat et information.** La Société constate la validation et **en informe l'Apporteur par courrier électronique dans les cinq jours ouvrés** suivant le jour de la réservation du rendez-vous ou de la signature de la commande, en indiquant la date de la validation et le terme de l'attribution. La validation résulte de la réservation du rendez-vous ou de la commande elles-mêmes : le retard de la Société à la constater ou à en informer l'Apporteur ne le prive d'aucun droit. La Société inscrit au registre de l'article 3.5 la date à laquelle le rendez-vous a été réservé, celle à laquelle il s'est tenu le cas échéant et sa forme ; ces mentions font foi entre les parties **jusqu'à preuve contraire**, que l'Apporteur peut rapporter par tout moyen. Il peut contester par écrit l'absence de validation ; la Société y répond de façon motivée dans les trente jours, en lui communiquant l'extrait du registre relatif à sa déclaration.
>
> **Fin de la réservation provisoire.** À défaut de rendez-vous pris ou de commande signée pendant la réservation provisoire, celle-ci **prend fin de plein droit** à son terme. **Cette fin n'est jamais un manquement et n'emporte aucune autre conséquence** : elle ne peut fonder aucune des mesures mentionnées à l'article 2.2, et l'Apporteur peut déclarer à nouveau la même entreprise dans les conditions de l'article 3.4 bis, sans limite de nombre. **Le silence de l'entreprise ne vaut jamais validation** ; il ne vaut pas davantage indication au sens de l'article 3.7. Pendant les 30 jours qui suivent la fin de la réservation provisoire sans validation, personne d'autre ne peut déclarer cette entreprise et la Société ne la démarche pas (article 3.5) ; l'Apporteur peut la déclarer à nouveau dans les conditions de l'article 3.4 bis. Dans l'exemple d'une déclaration du 10 janvier, la réservation court jusqu'au 10 mars inclus, puis ces 30 jours jusqu'au 9 avril.
>
> L'Apporteur n'a l'obligation ni d'obtenir un rendez-vous, ni d'en obtenir un nombre déterminé, ni d'accomplir aucune démarche après sa déclaration. La validation ne fait naître par elle-même aucune commission : la commission ne naît que dans les conditions de l'article 4.
>
> **Lien de réservation et modèles de message.** La Société met à la disposition de l'Apporteur, s'il le souhaite, un lien de réservation personnel et des modèles de message ; leur usage est libre (article 2.3) et sans conséquence (article 2.7).
>
> **Délai restant.** La Société indique à l'Apporteur, dans son espace en ligne, le nombre de jours restants de la réservation provisoire. Lorsqu'aucun rendez-vous n'a été réservé à 10 jours du terme, elle lui adresse un message d'information qui ne contient ni instruction ni relance et ne crée aucune obligation (article 2.2).
>
> **Lissage des envois.** Les messages que la Société adresse aux personnes déclarées (article 7.2) sont envoyés au rythme de 10 par jour et par Apporteur au plus ; les suivants partent les jours suivants, dans l'ordre des déclarations, sans dépasser le délai d'un mois de l'article 7.2. Ce lissage ne retire rien aux droits de l'Apporteur : la réservation provisoire court dès l'enregistrement de la déclaration.
>
> **L'Apporteur est informé que ses prénom et nom sont communiqués à la personne qu'il déclare**, comme source de ses coordonnées, dans le premier message que la Société lui adresse (article 7.2) ; ses coordonnées ne lui sont pas communiquées.

> **4.5 bis — Déclaration non sincère, intérêt non déclaré, fraude.** Aucune commission n'est due au titre
> d'une affaire pour laquelle l'Apporteur a manqué à l'article 3.7 (déclaration non sincère, ou réservation faite ou provoquée sans l'accord de l'entreprise) ou à
> l'article 8.4 (rémunération ou avantage reçu de l'entreprise, relation d'affaires ou d'intérêt non
> déclarée), ni en cas de fraude ; les commissions déjà versées au titre de cette affaire font l'objet d'une
> reprise dans les conditions de l'article 4.5. Le manquement est notifié à l'Apporteur avec les faits qui le
> fondent ; il peut le contester par écrit, et la Société y répond de façon motivée dans les trente jours.

> **4.5 ter — Commande de l'Apporteur ou de sa propre entreprise.** Aucune commission n'est due sur une commande passée par l'Apporteur ou par sa propre entreprise, c'est-à-dire une entreprise portant le même numéro SIREN que lui, y compris lorsque la demande a été faite depuis sa page ou son lien personnel. Ce cas n'est pas un manquement et n'a aucune autre conséquence pour l'Apporteur ; une commission versée à ce titre fait l'objet d'une reprise par avoir d'autofacture, selon les modalités de l'article 4.5, dans les vingt-quatre mois de son versement, par exception à la dernière phrase de l'article 5.7. Pour l'application de l'article 12.4, la commission ainsi versée est comprise dans la limite prévue à cet article.

> **7.2** La Société est responsable du traitement de ces données. **Elle en informe la personne concernée dans les conditions de l'article 14 du règlement (UE) 2016/679, dans le premier message qu'elle lui adresse, au plus tard dans le délai d'un mois à compter de l'enregistrement de la déclaration (article 14, 3 du règlement) ; ce message lui indique que ses coordonnées lui ont été transmises par l'Apporteur. Aucun message d'information distinct n'est envoyé.** Ce message indique l'identité de la Société, les données reçues, leur source — l'Apporteur, désigné par ses prénom et nom —, les finalités et la base juridique du traitement, sa durée, les droits de la personne, dont celui de s'opposer à tout moment à la prospection et de demander l'effacement, et le moyen de les exercer. **Il ne fait état d'aucune vérification relative à l'Apporteur et ne demande à la personne de confirmer aucun échange avec lui.**
>
> La Société traite ces données pour le suivi de la déclaration, le rattachement des rendez-vous et des commandes à celle-ci (article 3.2), la tenue du registre de l'article 3.5 et sa propre prospection. Elle les conserve pour la durée nécessaire à ces finalités, dans la limite des durées de conservation qu'elle porte à la connaissance de la personne. La Société conserve en outre ces données dans son outil de gestion de la relation client, à des fins de prospection et de gestion de sa relation commerciale avec l'entreprise, pendant trois ans à compter de leur réception ou du dernier contact venu de la personne. À l'issue de ce délai, ou plus tôt à la demande de la personne, elles sont mises à l'écart : retirées des outils de prospection et conservées seulement le temps nécessaire à la preuve des commissions dues à l'Apporteur (article 12), dans la limite de cinq ans à compter du dernier versement de commission relatif à l'entreprise concernée ou, à défaut, de la fin de la réservation ou de l'attribution ou, si aucune n'est née, de l'enregistrement de la déclaration. La personne concernée peut à tout moment s'opposer à la prospection et demander l'effacement de ses données ; la Société les met à jour ou les efface dès qu'elle apprend qu'elles ne sont plus exactes, notamment lorsque la personne n'exerce plus la fonction pour laquelle elles ont été recueillies. L'Apporteur en informe la personne lorsqu'il recueille ses coordonnées.

> **12.1 bis** Lorsque la Société résilie le Contrat au titre de l'article 11.1, les réservations provisoires et les attributions définitives en cours à la date de fin du Contrat se poursuivent jusqu'à leur terme, dans les conditions de l'article 3. Un rendez-vous réservé ou pris pendant une réservation provisoire produit son effet après la fin du Contrat, et toute commande signée pendant une réservation ou une attribution ainsi maintenue est commissionnée selon les articles 4, 5 et 12.3. Le présent article ne s'applique pas à la résiliation prévue à l'article 11.2.

> **12.4** Si le solde de l'Apporteur est négatif à la suite de reprises ou d'avoirs de l'article 5.7, ce solde
> s'impute par compensation conventionnelle (article 1348-2 du code civil) sur les commissions à venir.
>
> À défaut de commissions à venir permettant cette imputation dans un délai de douze mois — que le contrat
> soit en cours ou terminé —, la Société peut en demander le remboursement par écrit, avec l'avoir
> d'autofacture et son décompte ; il est dû dans les trente jours de la demande, dans la limite des commissions
> qui ont été versées à l'Apporteur au cours des vingt-quatre mois précédant l'annulation ou l'erreur à l'origine de
> la reprise ou de l'avoir.
>
> Le solde négatif non recouvré est constaté en créance et n'emporte aucune autre conséquence.

> **13.5 — Passage d'une version antérieure à la présente version.** Lorsque l'Apporteur était lié à la Société par une version antérieure du contrat, la présente version ne s'applique qu'aux **déclarations enregistrées à compter de sa prise d'effet**, c'est-à-dire de la date à laquelle la Société lui notifie avoir enregistré son acceptation. **Les déclarations enregistrées auparavant — qu'elles aient donné lieu à une attribution provisoire, à une attribution confirmée ou à une mise en attente —, ainsi que les commandes et les commissions qui s'y rattachent, restent régies jusqu'à leur extinction par la version sous laquelle elles ont été faites, grille comprise.** L'entreprise dont l'attribution née sous la version antérieure a pris fin ne peut être déclarée à nouveau que dans les conditions de la présente version. Par exception : (a) pour une déclaration enregistrée avant la prise d'effet et dont la réservation provisoire ou l'attente est encore en cours, un rendez-vous **réservé à compter de la prise d'effet** est régi, avec l'attribution qui en naît, par les articles 3.2, 3.4, 3.7 et 4.5 bis de la présente version ; (b) un rendez-vous réservé avant la prise d'effet reste régi par la règle antérieure (versions antérieures à la 2.8 : confirmation habituelle ; versions 2.8 et 2.9 : rendez-vous pris et tenu) ; (c) les commandes et les commissions déjà nées restent régies, grille comprise, par la version sous laquelle elles sont nées ; (d) l'article 12.1 bis s'applique aussi aux réservations provisoires et aux attributions nées de déclarations enregistrées avant la prise d'effet. Entre Apporteurs, l'ordre des horodatages de l'article 3.5 s'applique quelle que soit la version du contrat de chacun.
>
> ---
