/**
 * Avenant « Demandes reçues par votre page : option d'appel » (version `option-appel-v1`) — le MODÈLE du texte.
 *
 * ⛔ Texte VALIDÉ ET FIGÉ : repris mot pour mot, retours à la ligne compris. Une seule modification change son
 * empreinte, et le test d'empreinte figée rougit (`__tests__/texte-option-appel.spec.ts`). Ne rien corriger ici.
 *
 * Les `{{…}}` sont remplis pour chaque apporteur : les parties à la proposition, le signataire, la date et
 * l'empreinte à l'acceptation. Un champ inconnu ou vide fait échouer le remplissage.
 *
 * ⚠️ Module PUR : aucune base, aucun `server-only`.
 */

/** Le modèle NON REMPLI. */
export const TEXTE_AVENANT_APPEL_V1 = `## AVENANT AU CONTRAT D'APPORTEUR D'AFFAIRES
### Demandes reçues par votre page : option d'appel
Version du texte : \`option-appel-v1\`

**Entre :**

**AXION IA SAS**, {{SOCIETE_IDENTITE}}, représentée par M. Williams Jullin, Président, ci-après « la Société »,

**et :**

{{APPORTEUR_PARTIE}}, {{APPORTEUR_STATUT}}, SIREN {{APPORTEUR_SIREN}}, {{APPORTEUR_ETABLISSEMENT}}{{APPORTEUR_REPRESENTANT}}, ci-après « l'Apporteur » ou « vous »,

liés par un contrat d'apporteur d'affaires en version {{VERSION_SIGNEE}}, conclu le {{DATE_CONTRESIGNATURE}} (empreinte du texte signé : {{CONTRAT_SIGNE_SHA256}}), ci-après « le Contrat ».

Vous êtes libre d'accepter ou de refuser cet avenant (article 13 du Contrat). Si vous refusez, ou si vous ne répondez pas, votre Contrat continue sans changement. La Société ne vous propose alors aucune demande par option d'appel.

---

### Résumé des changements

**Ce que l'avenant vous apporte**

- Quand une entreprise écrit depuis votre page, la Société peut vous proposer de la contacter avant de l'appeler elle-même.
- Pendant la proposition et pendant votre option, la Société ne propose et n'attribue cette entreprise à aucun autre apporteur.
- Si vous avez parlé au client et que vous le déclarez à temps, l'entreprise vous est réservée 60 jours, même si elle ne donne pas suite tout de suite.
- Si vous avez essayé sans réussir à la joindre, vous avez plus de temps : jusqu'à deux fois.
- Un rendez-vous pris ou une commande signée par le client avant votre déclaration compte pour vous, si vous déclarez à temps.
- Si une panne établie de la Société vous a bloqué, la demande vous est rouverte ou l'entreprise vous est attribuée, sauf si un autre apporteur l'a déclarée entre-temps et que sa déclaration n'est pas refusée.

**Ce qui vous est moins favorable**

1. **Sans contact déclaré à temps, l'entreprise n'est pas à vous.** La Société la prend en charge pendant 60 jours, ou plus si un rendez-vous ou une commande a suivi. Si elle commande, vous n'avez pas de commission, sauf si la Société vous attribue l'entreprise ou si une réservation ou une attribution à votre nom existe par ailleurs.
2. **Le délai est court.** Il est parfois de deux heures seulement. Après deux prolongations sans contact déclaré, il n'y a pas de réservation.
3. **Cliquer sur « Je prends » ne suffit pas.** Ce clic ne vaut pas déclaration et ne réserve pas l'entreprise pour 60 jours.
4. **L'option ne vous protège pas contre un autre apporteur.** S'il déclare cette entreprise avant vous et que sa déclaration n'est pas refusée, elle est à lui et votre option s'arrête, même si vous avez déjà appelé le client.
5. **Pendant une proposition ou une option, vous ne pouvez pas déclarer la même entreprise par le formulaire habituel.** La déclaration se fait dans la demande elle-même.
6. **Même déclaré à temps, un contact peut ne rien réserver** : si l'entreprise était déjà connue de la Société avant la demande, si elle entre dans les autres refus du Contrat, si un autre apporteur est prioritaire, ou si son numéro SIRET n'est pas trouvé dans les 60 jours. Tant que ce numéro n'est pas trouvé, un autre apporteur qui déclare l'entreprise avec son numéro passe avant vous.
7. **La déclaration du contact demande quelques informations de plus** que l'article 3.2 du Contrat : l'heure, le moyen, la suite souhaitée par le client et, s'il ne souhaite pas de suite, la raison.
8. **Une déclaration peut être écartée après un examen**, si des faits établissent que le contact n'a pas eu lieu, même si ces faits ne viennent pas de l'entreprise. C'est plus large que l'article 3.7 du Contrat. Vous n'avez alors ni réservation, ni commission pour cette affaire, et une commission déjà versée est reprise.
9. **Le virement d'une commission peut attendre** pendant un examen, 15 jours au plus et jamais après l'échéance de 30 jours de l'article 5.3 du Contrat.
10. **Avant de prendre, vous n'avez pas les coordonnées du client.** Votre espace ne montre pas non plus le nom de l'entreprise ; le courrier électronique qui vous avertit peut le citer.
11. **Vous ne pouvez téléphoner au client que s'il accepte d'être appelé.** Sinon, vous pouvez seulement lui écrire.
12. **Le premier message de la Société au client ne cite que votre prénom**, et non votre nom.
13. **Une demande venant de votre propre entreprise** ne vous est pas proposée et n'ouvre droit à aucune commission.
14. **Aucune demande ne vous est proposée** si votre SIREN n'est pas actif, si vous êtes en pause, ou dans les autres cas de l'article 3.3. Pendant une pause, vous ne pouvez pas non plus prendre une demande déjà proposée.
15. **Une panne doit être signalée dans les sept jours** (article 10.1).
16. **La Société peut arrêter les options d'appel** pour tous les apporteurs, en vous prévenant trente jours avant.
17. **Si vous aviez signé l'avenant « Demandes reçues par votre page »**, il ne s'applique plus aux nouvelles demandes : vous perdez pour elles son délai de dix jours et la transmission directe des coordonnées.

Ce résumé fait partie de l'avenant. S'il dit autre chose que les articles, la lecture qui vous est la plus favorable l'emporte.

---

### Article 1. Objet et champ

**1.1** Cet avenant fixe les règles des **demandes** : les messages qu'une entreprise envoie à la Société depuis votre page sur Axion-IA.com. Dans cet avenant, « l'entreprise » désigne l'établissement identifié par son numéro SIRET (article 3.1 du Contrat), sauf à l'article 11, qui vise le numéro SIREN.

**1.2** Il s'applique aux demandes reçues après la notification prévue à l'article 15.1. Il ne change rien aux entreprises que vous déclarez vous-même par le formulaire de l'article 3.2 du Contrat, sauf ce que dit l'article 4.3.

**1.3** Il complète le Contrat en version 2.8, 2.9 ou 2.11. Les articles du Contrat cités ici portent le même numéro dans ces versions. Quand leur contenu diffère, c'est celui de la version que vous avez signée qui s'applique.

**1.4** Tout ce que cet avenant ne modifie pas reste en vigueur. Si une règle de l'avenant et une règle du Contrat se contredisent au sujet d'une demande, l'avenant l'emporte. Il ne retire aucun droit à un autre apporteur.

### Article 2. Votre liberté

**2.1** Prendre une demande est une **décision commerciale libre**. Vous n'êtes jamais tenu de prendre une demande, ni d'appeler un client, même après avoir cliqué sur « Je prends ».

**2.2** Ne pas prendre une demande, ne pas appeler ou ne pas déclarer de contact n'est pas un manquement. Le seul effet est celui de l'article 7, pour cette demande seulement. Cela ne change rien à vos autres demandes, réservations, attributions et commissions. L'article 2.2 du Contrat s'applique.

**2.3** La Société ne compte pas et ne classe pas les apporteurs selon les demandes prises, laissées ou déclarées, ni selon leurs délais. Elle n'en tire aucune conséquence sur les demandes suivantes.

**2.4** Vous choisissez librement le moment, le lieu et la manière de contacter le client, sous réserve de l'article 4.4. Les heures de l'article 5 fixent la durée d'une option. Elles ne sont pas des heures de travail ou de présence.

**2.5** Vous restez un professionnel indépendant. Vous n'êtes ni salarié, ni mandataire, ni représentant de la Société. Vous ne fixez pas de prix et vous ne concluez rien en son nom (articles 1.2, 1.4 et 8.3 du Contrat).

### Article 3. La proposition

**3.1** Quand une demande arrive, la Société peut vous la proposer. La proposition vous est faite dans votre espace personnel. La Société vous en avertit aussi par courrier électronique.

**3.2** Avant de la prendre, vous voyez seulement dans votre espace, quand la Société les connaît : le **secteur** de l'entreprise, sa **tranche d'effectif**, son **département** et son **besoin**. Ces informations peuvent être incomplètes ou inexactes. Les courriers électroniques sur cette proposition peuvent aussi citer le **nom de l'entreprise**, tel que le client l'a écrit. Les coordonnées et le message du client ne vous sont transmis qu'après la prise.

**3.3** La Société ne vous propose pas la demande, et la traite elle-même, dans les cas suivants :

- vous êtes en pause, ou votre dossier n'est plus actif ;
- votre page n'est pas encore définitive, ou vous n'avez pas donné votre accord pour sa publication ;
- votre SIREN n'est pas actif au répertoire SIRENE ;
- l'enregistrement de vos déclarations est suspendu (article 3.7 du Contrat) ;
- l'entreprise est la vôtre (article 11) ;
- l'entreprise est déjà prise par un autre que vous au sens de l'article 3.5 du Contrat, ou réservée à la priorité d'un autre apporteur (trente jours de l'article 3.2, quinze jours de l'article 3.5), ou déjà proposée à un autre apporteur ;
- la déclaration de cette entreprise serait refusée au titre des articles 3.3 ou 3.3 bis du Contrat ;
- la personne s'est opposée à cette transmission ou à tout contact.

**3.4** Vous apprenez alors, au plus, qu'une demande est arrivée. La Société ne dit jamais qui suit déjà une entreprise (article 3.5 du Contrat). Vous gardez le droit de déclarer l'entreprise par le formulaire habituel, dans les conditions du Contrat.

**3.5** Vous pouvez vous mettre en pause et reprendre quand vous le voulez, sans donner de raison. Pendant la pause, vous ne pouvez prendre aucune demande, même une demande proposée avant. La pause ne change rien aux demandes que vous avez déjà prises.

**3.6** Plusieurs demandes d'une même entreprise reçues par votre page pendant une proposition, une option ou une réservation à votre nom sont rattachées à la première. Elles ne font pas courir un nouveau délai.

**3.7** Une demande sans numéro SIRET peut vous être proposée. L'article 6.6 s'applique.

### Article 4. « Je prends » : l'option

**4.1** En cliquant sur « Je prends » avant l'heure limite, vous obtenez une **option** sur cette demande, jusqu'à cette heure limite. La Société vous transmet alors le message du client et ses coordonnées.

**4.2** L'option n'est **ni une déclaration, ni une réservation** au sens de l'article 3.2 du Contrat.

**4.3 Les autres apporteurs.** Pendant la proposition et pendant l'option, la Société ne propose et n'attribue l'entreprise à aucun autre apporteur. Mais un autre apporteur garde les droits de son propre contrat :

- s'il déclare l'entreprise **avant** que vous ayez déclaré votre contact, et que sa déclaration n'est pas refusée (articles 3.3 et 3.3 bis du Contrat), l'article 3.5 du Contrat s'applique et l'entreprise est à lui. Votre proposition ou votre option prend fin. La Société vous l'écrit, sans dire de qui il s'agit. Si sa déclaration est refusée, votre proposition ou votre option continue ;
- si vous avez déclaré votre contact **avant** lui, l'entreprise est à vous, dans les conditions de l'article 6.

L'heure enregistrée par le serveur de la Société départage les deux déclarations (article 5.8). Pendant la proposition et l'option, vous ne déclarez pas cette entreprise par le formulaire habituel : votre déclaration se fait dans la demande (article 6).

**4.4** Vous utilisez les coordonnées reçues seulement au sujet de cette demande. Le client choisit comment être joint. S'il n'a pas accepté d'être rappelé, ses coordonnées servent seulement à lui écrire, sauf s'il vous demande ensuite de l'appeler.

### Article 5. Heure limite et temps supplémentaire

**5.1 Heure limite.** Elle dépend de l'heure de réception de la demande. Toutes les heures sont celles de Paris.

| Demande reçue | Heure limite |
|---|---|
| un jour ouvré, avant 9 h | 11 h, le même jour |
| un jour ouvré, de 9 h à 16 h (16 h non compris), sauf les 24 et 31 décembre | 18 h, le même jour |
| un jour ouvré à partir de 16 h, un week-end ou un jour férié | 11 h, le jour ouvré suivant |
| un 24 ou un 31 décembre ouvré, à partir de 9 h | 11 h, le jour ouvré suivant |

Si la proposition apparaît dans votre espace plus tard que la demande, l'heure limite se calcule à partir de ce moment.

**5.2 Jours ouvrés.** Ce sont les jours du lundi au vendredi, sauf les jours fériés légaux de France métropolitaine. Le lundi de Pentecôte compte comme un jour ouvré. Les 24 et 31 décembre sont fermés à partir de midi.

**5.3** La même heure limite vaut pour prendre la demande et pour déclarer le contact. Elle est affichée dans la demande. Prendre la demande tard ne donne pas de temps en plus.

**5.4 Essai sans réponse.** Si vous avez essayé de joindre le client sans y parvenir, vous pouvez le noter dans la demande avant l'heure limite, avec la date, l'heure et le moyen. Un appel sans réponse, un SMS ou un courrier électronique resté sans réponse, ou un numéro erroné, est un essai.

**5.5** L'option est alors prolongée **de plein droit, sans justificatif**, jusqu'à la même heure le jour ouvré suivant. Si cette heure tombe un 24 ou un 31 décembre à partir de midi, elle est reportée au jour ouvré d'après.

**5.6** L'option peut être prolongée **deux fois au plus**. La seconde prolongation suppose un nouvel essai, fait après la première heure limite.

**5.7** Après un essai, vous pouvez demander à la Société d'envoyer au client, une seule fois, un court message disant que vous avez essayé de le joindre.

**5.8 Preuve de l'heure.** L'heure enregistrée par le serveur de la Société fait foi jusqu'à preuve contraire, que vous pouvez apporter par tout moyen.

### Article 6. Vous avez parlé au client : la déclaration

**6.1** Il y a **contact** quand vous avez échangé avec un représentant de l'entreprise au téléphone, en visio ou en personne, ou quand il vous a répondu par écrit. Si le client vous a demandé de le rappeler plus tard, il y a eu contact. Le contact peut aussi être pris par une personne qui agit pour votre compte et que vous avez déclarée à la Société (article 2.6 du Contrat). Vous en répondez.

**6.2** Pour que l'entreprise vous soit réservée, vous **déclarez ce contact dans la demande, avant la fin de votre option**. Vous indiquez :

- la date et l'heure du contact, et son moyen ;
- si vous le souhaitez, le nom de la personne jointe ;
- la **suite souhaitée par le client**, à choisir dans une liste : un rendez-vous, être rappelé, recevoir de la documentation, ne plus être contacté, ou rien pour l'instant ;
- si c'est « rien pour l'instant », la **raison**, à choisir dans une liste : budget, moment, déjà équipé, pas intéressé, autre ;
- si vous le souhaitez, une date prévue et une **courte note** de 500 caractères au plus.

Vous confirmez que ce contact a bien eu lieu.

**6.3** Cette déclaration, jointe aux informations de la demande, vaut **déclaration au sens de l'article 3.2 du Contrat**. Les informations de l'article 6.2 et la note d'essai de l'article 5.4 s'ajoutent à celles que l'article 2.3 du Contrat permet de recueillir. Elles servent à identifier le contact et à transmettre le souhait du client. Elles ne sont pas un compte rendu d'activité. La Société ne vous demande ni le récit, ni la durée, ni l'enregistrement de l'échange. Par exception aux articles 3.2 et 7.2 du Contrat, le premier message de la Société au client dit que l'entreprise a écrit depuis votre page. Il ne cite que votre prénom.

**6.4 Réservation.** La déclaration faite à temps ouvre la **réservation provisoire de 60 jours** de l'article 3.2 du Contrat. Le jour où elle est enregistrée compte pour le premier jour. La réservation existe **même si le client ne souhaite pas de suite**. Si vous aviez déjà une réservation ou une attribution sur cette entreprise, elle garde ses dates.

**6.5** Si le client ne veut plus être contacté, la Société respecte son choix. Vous aussi.

**6.6 Demande sans SIRET.** Votre déclaration est enregistrée à sa date. La Société recherche l'établissement et peut vous demander si vous connaissez son numéro SIRET. Quand il est trouvé, la réservation est enregistrée avec la **date de votre déclaration** pour point de départ. S'il n'est pas trouvé dans les 60 jours qui suivent cette date, aucune réservation ne naît, sauf si un rendez-vous a été pris ou une commande signée avant la fin de ces 60 jours : la Société demande alors ce numéro à l'entreprise et enregistre la réservation à la date de votre déclaration. Si, avant que le numéro soit trouvé, un autre apporteur a déclaré l'entreprise avec son numéro SIRET et que sa déclaration n'est pas refusée, l'entreprise est à lui. La Société vous l'écrit, sans dire de qui il s'agit.

**6.7 Rendez-vous pris avant votre déclaration.** Par exception à l'article 3.2 du Contrat, le rendez-vous que l'entreprise a pris avec la Société entre la réception de la demande et votre déclaration faite à temps **compte comme un rendez-vous pris pendant votre réservation**.

**6.8 Devis ou commande avant votre déclaration.** Par exception aux articles 3.2 et 3.3 du Contrat, un devis émis par la Société entre la réception de la demande et votre déclaration faite à temps ne fait pas obstacle à votre réservation. Sa signature pendant la réservation vaut validation. **Une commande signée dans cet intervalle** vaut aussi validation. Elle ouvre droit à commission comme si elle avait été signée pendant votre réservation, par exception aussi à l'article 4.4 du Contrat. L'attribution dure alors six mois à compter de cette signature.

**6.9** Les articles 3.3 et 3.3 bis du Contrat restent applicables pour les faits antérieurs à la réception de la demande.

**6.10** Pour la suite (validation, durée, fin de la réservation, commission), le Contrat s'applique sans autre changement.

### Article 7. Fin sans contact déclaré

**7.1** Si vous ne prenez pas la demande, ou si vous ne déclarez pas de contact avant la fin de l'option, l'entreprise **ne vous est pas réservée**. La Société traite la demande elle-même. Elle prend l'entreprise en charge au sens de l'article 3.5 du Contrat, à la date de cette heure limite, sauf si un autre apporteur l'a déclarée, et sauf pendant les délais de trente jours et de quinze jours où l'article 3.5 du Contrat l'empêche de le faire.

**7.2** Une déclaration ou un essai enregistré après l'heure limite est conservé, mais il n'ouvre ni réservation ni prolongation. Si vous aviez bien parlé au client à temps, vous pouvez écrire à la Société, qui peut appliquer l'article 9. En cas de panne, l'article 10 s'applique.

**7.3** Vous pourrez déclarer cette entreprise par le formulaire habituel une fois terminée la prise en charge par la Société : 60 jours, ou plus si un rendez-vous ou une commande a suivi. Si vous la déclarez avant, l'article 3.5 du Contrat s'applique : votre déclaration peut être mise en attente. Les articles 3.3 et 3.3 bis du Contrat s'appliquent aussi : une entreprise devenue cliente peut être refusée.

### Article 8. Ce que fait la Société de son côté

**8.1** La Société accuse réception de la demande auprès du client. Ce message peut indiquer votre prénom et le fait que vous êtes un collaborateur indépendant.

**8.2** La Société peut à tout moment répondre au client, lui proposer un rendez-vous et le recontacter, avant comme après votre déclaration. Elle respecte le moyen de contact choisi par le client. Cela ne vous retire rien si vous déclarez votre contact à temps (articles 6.7 et 6.8).

**8.3** La Société peut noter ses propres échanges avec le client. Ils ne prolongent pas votre option et ne valent pas déclaration de votre part.

### Article 9. Attribution par décision de la Société

**9.1** La Société peut vous attribuer l'entreprise d'une demande reçue par votre page, **même si vous n'avez pas joint le client** et même après la fin de l'option. Elle écrit le motif de sa décision et vous en informe.

**9.2** Cette attribution est **définitive** dès la décision et dure six mois à compter de celle-ci. L'article 3.4 du Contrat s'applique pour le reste. Par exception aux articles 2.6 et 3.7 du Contrat, l'absence de contact avec l'entreprise ne met pas fin à cette attribution et ne prive pas de commission. Une commande signée avant cette décision n'ouvre droit à commission que si la décision le prévoit, ou dans le cas de l'article 10.2.

**9.3** Elle n'est pas possible si un autre apporteur a une proposition, une option, une réservation, une attribution ou une déclaration en attente sur cette entreprise, ou si elle est réservée à la priorité d'un autre apporteur (trente jours de l'article 3.2 du Contrat, quinze jours de l'article 3.5).

**9.4** La Société n'est pas tenue d'y recourir, sauf dans le cas de l'article 10.2.

### Article 10. Panne

**10.1** Il y a panne quand le service de la Société vous a empêché de prendre une demande, de noter un essai ou de déclarer un contact. C'est aussi le cas si le courrier électronique qui annonce la proposition n'est pas parti, ou est parti en retard, et que cela vous a empêché d'utiliser votre délai. Vous l'écrivez à la Société dans les **sept jours** qui suivent l'heure limite, la fin de la panne si elle dure plus longtemps, ou, si le courrier électronique n'est pas parti ou est parti en retard, le jour où vous avez appris l'existence de la demande. La Société vérifie ses propres enregistrements. Vous pouvez prouver la panne par tout moyen.

**10.2 Vous aviez joint le client avant l'heure limite.** Si la panne est établie, vous donnez à la Société les informations de l'article 6.2 et elle vous attribue l'entreprise selon l'article 9. Un rendez-vous, un devis ou une commande intervenus depuis la réception de la demande comptent alors comme aux articles 6.7 et 6.8.

**10.3 Dans les autres cas.** Si la panne est établie, la Société **vous rouvre la demande**, jusqu'à la même heure limite, le jour ouvré qui suit le message vous annonçant cette réouverture. Le report de l'article 5.5 pour les 24 et 31 décembre s'applique. Vous retrouvez la demande comme elle était avant la panne, avec les prolongations qui vous restaient. La réouverture ne compte pas comme une prolongation. La prise en charge par la Société née à l'heure limite prend fin. Une déclaration faite pendant la réouverture est faite à temps. Si la demande ne peut pas être rouverte dans votre espace, vous répondez par courrier électronique, avec le même effet.

**10.4** Si un autre apporteur a déclaré l'entreprise entre-temps et que sa déclaration n'est pas refusée, ou s'il a acquis un droit sur elle, même si sa déclaration est en attente (article 3.5 du Contrat), les articles 10.2 et 10.3 ne s'appliquent pas. La Société vous l'écrit, sans dire de qui il s'agit.

**10.5** Si la Société estime que la panne n'est pas établie, elle vous répond par écrit, avec ses raisons. L'article 13 s'applique.

### Article 11. Votre propre entreprise

**11.1** Vous ne pouvez pas prendre une demande de votre propre entreprise, c'est-à-dire d'une entreprise qui a **le même numéro SIREN** que vous.

**11.2** Aucune commission n'est due sur une commande de cette entreprise née d'une demande reçue par votre page, sauf si la Société en décide autrement par écrit, avec un motif.

**11.3** Si vous avez signé la version 2.11, son article 4.5 ter s'applique aussi, avec la même exception qu'à l'article 11.2.

### Article 12. Sincérité et examen

**12.1** Vous déclarez seulement des contacts et des essais qui ont eu lieu. Les articles 3.7 et 4.5 bis du Contrat s'appliquent. Cet avenant n'y ajoute aucune pénalité.

**12.2** En cas de doute sérieux sur un contact, la Société peut **examiner** la déclaration à partir des informations qu'elle détient et de ce que vous voulez bien lui dire. Un examen n'est jamais ouvert en raison du nombre, du rythme ou de l'heure de vos déclarations. **La Société ne demande à l'entreprise de confirmer aucun échange avec vous et ne lui fait part d'aucune vérification vous concernant.**

**12.3** Ne suffisent pas à écarter une déclaration : le silence du client, l'impossibilité de le joindre, l'absence de souvenir, le fait qu'il ne vous cite pas, l'absence de rendez-vous, le changement d'interlocuteur ou le refus de répondre.

**12.4** La décision est prise par une personne, jamais par un logiciel seul. La déclaration n'est écartée **que si des faits établissent que le contact n'a pas eu lieu**. Par exception aux articles 3.4 et 3.7 du Contrat, la réservation ou l'attribution née de ce contact prend alors fin, même si ces faits ne viennent pas de l'entreprise. Aucune commission n'est due pour cette affaire (article 4.5 bis du Contrat). La Société vous **notifie ces faits par écrit**. Vous pouvez contester sa décision par écrit ; elle vous répond avec ses raisons dans les trente jours.

**12.5 Le virement pendant l'examen.** Par exception à l'article 5.4 du Contrat, le virement d'une commission qui vient d'un contact en cours d'examen peut attendre la décision, dans ces limites :

- a) l'autofacture est établie à sa date normale (articles 4.3 et 5.1 du Contrat) ;
- b) la Société vous dit que ce virement attend un examen ;
- c) l'attente prend fin à la **première** de ces dates : la décision, le quinzième jour après l'ouverture de l'examen, ou l'échéance de trente jours de l'article 5.3 du Contrat ;
- d) sans décision à cette date, la Société verse la commission ;
- e) l'échéance de l'article 5.3 du Contrat n'est pas repoussée. Si la Société la dépasse, les pénalités et l'indemnité de cet article vous sont dues ;
- f) si votre contestation est acceptée après cette échéance, la commission vous est versée avec ces mêmes pénalités et cette même indemnité.

**12.6** Une même déclaration ne fait l'objet que d'un seul examen. Si des faits établissent plus tard que le contact n'a pas eu lieu, l'article 12.4 s'applique, même après un versement fait au titre du point d). La commission versée est alors reprise selon les articles 4.5 et 4.5 bis du Contrat. Si l'autofacture est établie mais la commission de cette affaire non versée, cette commission seule est annulée par un avoir. Les autres sommes de l'autofacture restent dues à leur échéance.

**12.7** Cette attente ne concerne que la commission liée au contact examiné. Elle est distincte de la suspension de l'article 3.7 du Contrat, qui ne change pas. Elle ne concerne ni une entreprise que vous aviez déclarée avant la demande, ni une entreprise que la Société vous a attribuée selon l'article 9.

### Article 13. Contestation

Vous pouvez contester par écrit toute décision prise sur une demande : proposition non faite, heure retenue, fin de l'option, panne non reconnue, déclaration non retenue, refus d'attribution. La Société vous répond avec ses raisons dans les **trente jours** et vous communique, si vous le demandez, l'extrait du registre sur cette demande, sans révéler l'identité d'un autre apporteur. L'article 14 du Contrat s'applique ensuite.

### Article 14. Données personnelles

**14.1** Les coordonnées du client vous sont transmises pour lui répondre. À partir de cette transmission, vous êtes **responsable de traitement distinct** pour l'usage que vous en faites, et la Société l'est pour le sien. Aucun de vous n'agit pour le compte de l'autre (article 7.5 du Contrat).

**14.2** Vous gardez ces coordonnées en sécurité. Vous ne les utilisez pas pour autre chose et ne les transmettez à personne, sauf à une personne qui agit pour votre compte et que vous avez déclarée à la Société (article 2.6 du Contrat). Vous en répondez. Vous les effacez dès qu'elles ne vous servent plus au sujet de la demande, et au plus tard à la fin de la réservation si elle n'est pas validée, ou à la fin du Contrat. Si vous n'avez pas déclaré de contact, vous les effacez au plus tard sept jours après la fin de l'option, sauf contestation ou panne en cours.

**14.3** Si le client vous demande l'accès à ses données ou leur effacement, ou s'il s'oppose à être contacté, vous y répondez pour les données que vous détenez et vous en informez la Société.

**14.4** Dans la note, n'écrivez que ce qui est utile à la suite de la demande : aucun jugement sur la personne, et aucune donnée sensible (santé, opinions, religion, origine, appartenance syndicale). Le client peut demander à lire cette note.

**14.5** La Société peut utiliser la suite et la raison indiquées à l'article 6.2 pour mieux répondre au client et adapter les messages qu'elle lui envoie, sauf s'il s'y est opposé. Elle ne les utilise pas pour établir des chiffres sur vous.

**14.6** Les informations que vous notez dans une demande sont traitées par la Société pour exécuter le Contrat et prouver les droits de chacun. Vous pouvez y accéder et les faire corriger (article 7.4 du Contrat).

### Article 15. Date d'effet, durée et fin

**15.1** L'avenant prend effet le jour où la Société vous notifie par courrier électronique qu'elle a enregistré votre acceptation. Il s'applique aux demandes **reçues après** cette notification.

**15.2** Si vous aviez accepté l'avenant « Demandes reçues par votre page » (version \`demandes-page-v1\`), le présent avenant le remplace pour ces nouvelles demandes. L'ancien continue de régir les demandes reçues avant, jusqu'à leur terme.

**15.3** Si vous signez ensuite une version plus récente du Contrat, cet avenant **continue de s'appliquer**, sauf si le nouveau texte dit expressément le contraire.

**15.4** La Société peut cesser de proposer des demandes par option d'appel, pour tous les apporteurs en même temps, en vous prévenant par écrit **trente jours** à l'avance. Vous pouvez, vous aussi, mettre fin à cet avenant à tout moment, par écrit. Une proposition non prise s'éteint alors. Les options, réservations, attributions et commissions déjà nées gardent leurs effets.

**15.5** Pendant le préavis de fin du Contrat, l'avenant continue de s'appliquer (article 11.1 bis du Contrat). À la fin du Contrat, les propositions et options en cours prennent fin. Vos autres droits suivent l'article 12 du Contrat.

### Article 16. Acceptation et preuve

**16.1** Vous acceptez en ligne, depuis votre lien personnel, en cochant les deux cases ci-dessous puis en validant. Aucune case n'est cochée à l'avance.

**16.2** La Société conserve la preuve de votre acceptation : la date et l'heure, le texte exact et son empreinte, les cases cochées, une empreinte de l'adresse IP et le navigateur utilisé. Elle vous envoie une copie de l'avenant accepté.

**16.3** Il n'y a pas de date limite pour accepter. Le refus ou l'absence de réponse n'a aucune conséquence (article 13.3 du Contrat).

- [ ] J'ai lu le résumé des changements, y compris ce qui m'est moins favorable.
- [ ] J'accepte l'avenant « Demandes reçues par votre page : option d'appel ».

Accepté en ligne par {{APPORTEUR_SIGNATAIRE}}, le {{DATE_ACCEPTATION}}.
Empreinte du texte accepté : {{TEXTE_SHA256}}.
Pour AXION IA SAS : M. Williams Jullin, Président.
`;
