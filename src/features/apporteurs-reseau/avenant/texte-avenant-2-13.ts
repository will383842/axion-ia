/**
 * Avenant n° 4 — challenges, prix public, garantie et carnet : contrat d'apporteur d'affaires version 2.13.
 *
 * Avenant : texte validé le 27/12/2026, avant tout envoi ; toute modification exige une nouvelle version. Son empreinte est figée
 * par test (`__tests__/texte-avenant-2-13.spec.ts`). Aucun envoi tant que `APPORTEURS_CONTRAT_2_13` est éteint.
 *
 * La phrase de l'article 8.3 bis est écrite en dur (le texte accepté ne doit pas bouger tout seul) ; un test la
 * compare à `REGLE_REMBOURSEMENT`. Module PUR : aucun Prisma.
 */
import { createHash } from "node:crypto";

import { CONTRAT_V2_13_MARKDOWN, CONTRAT_VERSION_2_13 } from "../contrat-v2-13";
import { remplirTexteAvenant2_8, type ValeursAvenant2_8 } from "./texte-avenant-2-8";

/** Version que l'avenant n° 4 met en place. */
export const VERSION_AVENANT_CIBLE_2_13 = CONTRAT_VERSION_2_13;

/** Versions EN VIGUEUR auxquelles l'avenant n° 4 peut être proposé. */
export const VERSIONS_SIGNEES_AVENANT_2_13: readonly string[] = ["2.6", "2.8", "2.9", "2.11"];

/** Versions pour lesquelles les cases 3 (article 14) et 4 (article 22 ter) sont montrées (article 7). */
const VERSIONS_AVEC_CASES_14_ET_22_TER: readonly string[] = ["2.6", "2.8", "2.9"];

export const TEXTE_AVENANT_2_13 = `# Avenant n° 4 — challenges, prix public, garantie et carnet (contrat version 2.13)

---

**Entre :**

**AXION IA SAS**, société par actions simplifiée au capital de 1 000 €, SIREN 108 018 631, dont le siège est
11 avenue Paul Verlaine, 38100 Grenoble, représentée par M. Williams Jullin, Président,
ci-après « **la Société** »,

**et :**

**{{APPORTEUR_PARTIE}}**, {{APPORTEUR_STATUT}}, SIREN {{APPORTEUR_SIREN}}, {{APPORTEUR_ETABLISSEMENT}}{{APPORTEUR_REPRESENTANT}},
ci-après « **l'Apporteur** »,

liés par un **contrat d'apporteur d'affaires en version {{VERSION_SIGNEE}}**, conclu le {{DATE_CONTRESIGNATURE}}
(empreinte du texte signé : \`{{CONTRAT_SIGNE_SHA256}}\`), ci-après « **le Contrat** ».

---

### Préambule

La Société, connue sous le nom Axion-IA.com, vous propose de mettre votre contrat à jour. Vous êtes **libre d'accepter ou de refuser** (article 13 du Contrat).

Cet avenant réunit tous les changements en un seul texte. Si l'avenant n° 2 vous a été proposé et que vous n'y avez pas répondu, vous n'avez pas à l'accepter en plus : celui-ci suffit. À la date d'effet, la proposition de l'avenant n° 2 devient sans objet ; l'engagement cité à l'article 8.4 reste valable. L'avenant n° 3 n'est pas proposé séparément : son contenu est repris ici.

Si l'avenant n° 1 vous a été proposé et que vous n'y avez pas répondu, il en va de même : vous n'avez pas à l'accepter en plus, et sa proposition devient sans objet à la date d'effet.

Le présent avenant est réservé aux apporteurs liés par la version 2.6, 2.8, 2.9 ou 2.11 du contrat.

---

### Article 1 — Objet

À compter de la date d'effet (article 6), le texte du Contrat est **remplacé pour l'avenir** par celui de la version 2.13 jointe. C'est le texte de la version 2.11, avec les seuls changements écrits à l'article 3.

Le Contrat reste **le même contrat**. Sa date de conclusion, vos coordonnées bancaires et votre régime de TVA ne changent pas. Vos montants de commission ne changent pas non plus, sauf si votre contrat est en version 2.6 : l'article 4 bis dit alors ce qui change. L'annexe 1 reçoit seulement une ligne de plus, pour les formations de trois jours ou plus (article 3.38).

Si le résumé de l'article 2 et le texte joint disent deux choses différentes, le texte joint s'applique.

---

### Article 2 — Ce qui change (résumé)

**Les challenges et leurs récompenses**

- Votre contrat prévoit maintenant les récompenses des challenges, en plus de vos commissions.
- Un challenge est toujours facultatif. Il n'y a ni objectif, ni quota, ni obligation, ni classement. Ne pas participer n'a aucune conséquence.
- Chaque challenge a un règlement. C'est lui qui dit ce qui compte, combien et quand.
- Une récompense dépend de commandes réelles, payées en entier et contrôlées.
- Une récompense versée vous reste acquise, sauf fraude, et sauf erreur de calcul ou somme versée deux fois. **À savoir** : avant son versement, elle peut être ajustée ou annulée si une commande ne compte plus.
- Elle est versée au plus tard le 10 du mois qui suit la date limite de paiement du challenge, ou la fin du contrôle si elle est plus tardive. Elle peut l'être plus tôt.
- La Société établit l'autofacture de vos récompenses en votre nom, comme pour vos commissions.
- Si votre contrat prend fin, vous gardez les récompenses dont les commandes ont été signées avant, si les autres conditions, hors celles d'avoir un contrat en cours et une entreprise active, sont remplies ensuite dans les délais du règlement.
- **À savoir** : une récompense est une recette de votre activité. Vous la déclarez comme vos commissions. Si votre statut a des plafonds de chiffre d'affaires ou de TVA, elle y compte.

**Un seul virement par mois (moins favorable)**

- Aujourd'hui, votre commission est versée au plus tard 30 jours après le paiement complet du client, et nous essayons de le faire sous deux jours ouvrés. Désormais, tout ce que vos clients ont fini de payer pendant un mois est versé en une fois au début du mois suivant, au plus tard le 10.
- Exemple : votre client finit de payer le 1er janvier, vous êtes versé au plus tard le 10 février, soit 40 jours. S'il finit de payer le 31 janvier, c'est aussi au plus tard le 10 février, soit 10 jours.
- La part de 10 % de l'article 4.6 (parrainage) suit le même calendrier.
- La même règle vaut quand une pièce manquait, quand une contestation de votre client prend fin, quand nous fixons après la vente la commission d'un produit nouveau (annexe 1, A1.8), pour une facture complémentaire et pour une facture que vous établissez vous-même : au plus tard le 10 du mois qui suit, au lieu de 30 jours. Elle vaut aussi pour une commande que nous rattachons à votre nom après le paiement du client (article 3.1 du Contrat) : ce rattachement peut prendre 15 jours de plus.
- Vous recevez toujours une facture pour chaque client qui a tout payé. Le montant de vos commissions ne change pas pour cette raison.
- Cette règle vaut pour les paiements reçus à partir du mois qui suit la prise d'effet de cet avenant, même pour une entreprise déclarée ou une commande signée avant.

**Le prix et la règle de remboursement**

- Vous pouvez dire le prix affiché sur le site d'Axion-IA.com, et citer la règle de remboursement de la Journée IA avec la phrase officielle.
- Vous ne négociez pas, vous n'accordez pas de remise, vous ne promettez aucun gain et vous ne signez rien pour la Société. Vous n'êtes jamais tenu de parler du prix.

**La garantie de la Journée IA**

- **Avant**, votre contrat disait : le client peut être remboursé si les gains identifiés dans son rapport n'atteignent pas 3 fois le prix HT de la journée, soit 4 470 € HT au prix de 1 490 € HT.
- **Aujourd'hui**, selon les conditions générales de vente en vigueur à la date de cette proposition, ce montant est de 10 000 € HT par an. Votre contrat renvoie désormais à ces conditions.
- **À savoir (peut vous être moins favorable)** : ce montant est plus élevé qu'avant. Des remboursements peuvent donc être plus fréquents. Si une Journée IA est remboursée, la commission correspondante est reprise, comme le prévoit déjà l'article 4.5 du Contrat.

**Le carnet**

- Si la Société ouvre un carnet de contacts dans votre espace, vous pourrez l'utiliser si vous le souhaitez.
- La Société n'y efface rien de sa propre initiative, et ne le consulte pas pour ses propres besoins. Vous pouvez l'effacer quand vous le voulez. Une personne inscrite peut demander l'effacement de ses données.
- **À savoir** : vous êtes responsable des données que vous y mettez.

**Deux précisions**

- Une formation de trois jours ou plus donne 1 000 € HT par session, réduits au prorata en cas de remise. Les versions 2.8, 2.9 et 2.11 n'en disaient rien dans leur annexe 1. Pour la version 2.6, c'est moins favorable : lisez l'article 4 bis.
- Quand vous prospectez, vous respectez les règles sur la prospection par téléphone et par voie électronique, et vous ne sollicitez plus une personne qui s'y est opposée.

**Si votre contrat est en version 2.8 ou 2.9**, d'autres règles changent aussi, dont certaines vous sont moins favorables. Lisez l'article 4.

**Si votre contrat est en version 2.6**, davantage de règles changent, dont vos commissions. Certaines vous sont moins favorables. Lisez l'article 4 bis.

---

### Article 3 — Les textes modifiés

Chaque texte cité ci-dessous figure mot pour mot dans la version 2.13 jointe, sauf au point 3.38, qui présente en phrases une ligne de tableau.

**3.1** À la fin de l'article 1.2, il est ajouté :

> Participer à un challenge (article 4.8), dire le prix public ou citer la règle de remboursement (article 8.3 bis) ne donne à l'Apporteur aucun mandat ni aucun pouvoir de négocier ou de conclure.

**3.2** À la fin de l'article 2.2, il est ajouté :

> **Les challenges de l'article 4.8 sont facultatifs. Ils ne comportent ni objectif, ni quota, ni obligation, ni classement des Apporteurs.** Le nombre de commandes prévu par un règlement est seulement la condition d'une récompense. Ne pas participer à un challenge, ou ne pas obtenir de récompense, n'est pas un manquement et n'a aucune conséquence sur le contrat, les réservations, les attributions et les commissions.

**3.3** À la fin de l'article 4.0, il est ajouté :

> *Axion-IA.com* désigne la Société. *Challenge* s'entend d'une opération facultative et limitée dans le temps que la Société publie pour les Apporteurs ; *règlement* s'entend du texte écrit et daté qui en fixe les conditions ; *récompense de challenge* s'entend de toute somme prévue par un règlement, quel que soit son nom : prime, palier, complément de palier, prime de démarrage, prime annuelle ou prime « Présenter un contact ».

**3.4** À l'article 4.1, la fin de la première phrase (« La rémunération est exclusivement constituée de commissions, selon la grille… ») devient :

> annexée au présent contrat et en faisant partie intégrante, et, le cas échéant, des récompenses des challenges publiés par Axion-IA.com, selon leur règlement (article 4.8).

**3.5** À la fin de l'article 4.5, il est ajouté :

> **Récompenses de challenge.** Par exception au présent article, **une récompense de challenge versée reste acquise à l'Apporteur, sauf fraude, et sauf erreur matérielle de calcul ou double versement corrigé selon l'article 5.7**, même si une commande qui l'a ouverte est ensuite annulée ou remboursée. Avant son versement, elle peut être ajustée ou annulée lorsqu'une commande ne remplit plus les conditions du règlement ; la Société en informe l'Apporteur avec le motif. La fraude est établie par des faits, que la Société notifie par écrit à l'Apporteur. Celui-ci peut les contester par écrit, et la Société y répond de façon motivée dans les trente jours. La récompense obtenue par fraude est reprise par un avoir d'autofacture. L'article 12.4 s'applique aux avoirs du présent alinéa ; la somme reprise est alors comprise dans la limite prévue à cet article. La commission de la commande annulée ou remboursée suit, elle, les autres règles du présent article.

**3.6** Après l'article 4.7, il est créé un article 4.8 :

> **4.8 — Challenges.**
>
> **4.8.1 — Liberté.** La Société peut publier des challenges ; elle n'y est jamais tenue. La participation est libre et gratuite. Un challenge est ouvert à tous les Apporteurs qui remplissent les conditions de son règlement, et ces conditions sont les mêmes pour tous. L'article 2.2 s'applique.
>
> **4.8.2 — Règlement.** Le règlement de chaque challenge est publié dans l'espace en ligne. L'Apporteur l'accepte dans cet espace, s'il le souhaite. Le règlement accepté fait partie du contrat, pour ce challenge seulement. Lorsque le règlement ne demande pas d'acceptation, ou que l'espace en ligne ne permettait pas de l'accepter à sa publication, l'absence d'acceptation ne peut pas être opposée à l'Apporteur ; le règlement s'applique alors comme s'il avait été accepté. Un règlement publié n'est pas modifié au détriment des Apporteurs, sauf si la loi l'impose.
>
> **4.8.3 — Principes.** Une récompense dépend de commandes réelles, payées en entier à la Société et contrôlées par elle. Les conditions précises sont dans le règlement, notamment l'origine des commandes, le prix minimum, le délai après la remise du rapport et les paliers. Aucune récompense n'est due pour la seule présentation ou la seule inscription d'une personne (article 4.6), ni pour une commande visée à l'article 4.5 ter. Une récompense s'ajoute aux commissions ; elle n'en réduit aucune. La Société motive par écrit le refus d'une récompense ; l'Apporteur peut le contester par écrit, et elle y répond de façon motivée dans les trente jours.
>
> **4.8.4 — Montant.** Le montant est fixé par le règlement, hors taxes. Les articles 4.7 et 6.5 s'appliquent, sous réserve de l'article 4.8.5 pour la date de la prestation.
>
> **4.8.5 — Versement.** La Société verse la récompense au plus tard **le 10 du mois qui suit** la plus tardive de ces deux dates : (a) la date limite de paiement par le client que fixe le règlement ou, à défaut, le jour où la dernière commande comptée a été payée en entier ; (b) la fin du délai de contrôle que le règlement prévoit après la remise d'un rapport, ce délai ne pouvant dépasser 30 jours. La date ainsi obtenue est la date limite du présent article. La Société peut verser plus tôt. Si le règlement annonce une date plus proche, c'est elle qui devient la date limite. Pour un challenge dont la période de commande ou de facturation dépasse deux mois, ou se compte séparément pour chaque Apporteur, la date de versement de chaque palier est le 10 du mois qui suit le paiement qui l'a fait atteindre ou, si elle est plus tardive, la fin du délai de contrôle du (b) ; si le palier a été atteint avant la publication du règlement, le mois de cette publication remplace celui du paiement ; cette date ne peut pas être plus tardive que la date limite.
>
> L'autofacture de la récompense est établie le jour où la Société valide celle-ci. Par exception à l'article 4.7, la date de la prestation d'une récompense est celle du jour où la dernière condition du règlement a été remplie. Les articles 5.2 à 5.7 et 6.2 s'appliquent. Par exception à l'article 5.3 et à l'article 2.2 de l'annexe 2, l'échéance inscrite sur l'autofacture est la plus proche de ces deux dates : le 10 du mois qui suit son émission, ou la date limite du présent article. Les pénalités et l'indemnité de l'article 5.3 sont dues dès le lendemain de cette échéance. Cette exception ne concerne ni une facture complémentaire (articles 5.6 et 5.7), ni un versement différé par l'article 5.4 : leur échéance reste celle de ces articles.
>
> Lorsque l'Apporteur facture lui-même une récompense (annexe 2, article 2.5), la Société la paie au plus tard le 10 du mois qui suit la réception de la facture conforme, et au plus tard à la date limite, ou à la date de versement du palier lorsqu'il en a une, si cette facture lui parvient au moins cinq jours ouvrés avant cette date. La Société ne retarde ni un rapport ni un contrôle dans le seul but de ne pas verser une récompense.
>
> **4.8.6 — Fin du contrat.** La fin du contrat, quelle qu'en soit la cause, ne fait pas perdre une récompense dont toutes les conditions sont déjà remplies à cette date, sauf fraude. Il en va de même lorsque les commandes qui l'ouvrent ont été signées avant cette date, si les autres conditions du règlement, hors celles d'avoir un contrat en cours et une entreprise active, sont ensuite remplies dans ses délais. Le versement suit alors les articles 5.4 et 12.5.
>
> **4.8.7 — Primes « Présenter un contact ».** Un règlement peut prévoir une prime pour l'Apporteur qui présente une personne devenue Apporteur, et une prime pour cette personne. Ces primes dépendent des commandes apportées par la personne présentée, sur un seul niveau. Elles s'ajoutent à la part de 10 % de l'article 4.6, qui ne change pas. Elles ne sont ouvertes que si les deux Apporteurs sont liés par une version du contrat qui les prévoit. Leur versement peut laisser savoir à celui qui a présenté que le nombre de commandes prévu par le règlement est atteint. La Société ne lui communique ni montant de commande ou de commission, ni nom d'entreprise, ni date de commande. Le règlement en informe la personne présentée.

**3.7** À l'article 4.6, les mots « Le parrain n'a accès à aucune autre donnée relative au filleul » deviennent :

> Sous réserve de l'article 4.8.7, le parrain n'a accès à aucune autre donnée relative au filleul

**3.8** À l'article 5.2, après la phrase qui se termine par « Autofacturation », il est ajouté :

> **Ce mandat couvre les commissions, les sommes de parrainage et toutes les récompenses de challenge (article 4.8), présentes et à venir, y compris les primes « Présenter un contact », avec leurs compléments et leurs avoirs.**

**3.9** À l'annexe 2, article 2.1, la fin de la première phrase est remplacée par :

> afférents aux commissions, aux sommes de parrainage et à toutes les récompenses de challenge, présentes et à venir, y compris les primes « Présenter un contact », dues au titre du présent contrat.

**3.10** À la fin de l'article 2.1 bis de l'annexe 2, il est ajouté :

> Pour une récompense de challenge, l'autofacture est établie le jour où la Société la valide. Elle désigne le challenge concerné. Elle porte comme date de la prestation celle du jour où la dernière condition du règlement a été remplie, et l'échéance fixée à l'article 4.8.5.

**3.11** À l'article 2.5 de l'annexe 2, la liste des sommes pour lesquelles le mandat survit devient :

> les seules commissions restant à acquérir au titre des articles 12.1 bis et 12.3, les récompenses de challenge restant à acquérir ou à verser au titre de l'article 4.8.6 et les reprises de l'article 4.5,

**3.12** À la fin de l'article 13.1, il est ajouté :

> La publication d'un règlement de challenge n'est pas une modification du contrat ; elle ne peut réduire aucun droit que l'Apporteur tient du contrat.

**3.13** À la fin de l'article 13.3, il est ajouté :

> Le refus d'un règlement de challenge, ou l'absence d'acceptation, n'est pas non plus un manquement : sa seule conséquence est que ce challenge ne s'applique pas à l'Apporteur, sous réserve de l'article 4.8.2.

**3.14** À l'article 17, la liste des documents qui ont valeur contractuelle commence désormais ainsi :

> à l'exception des documents que le présent contrat désigne — règlements de challenge (article 4.8), pour le seul challenge qu'ils concernent, autofactures, avoirs et décomptes,

**3.15** Le début de l'article 8.3 devient :

> **8.3** Sous la seule réserve de l'article 8.3 bis, l'Apporteur ne discute, ne présente, ne chiffre et ne commente

**3.16** Après l'article 8.3, il est créé un article 8.3 bis :

> **8.3 bis — Dire le prix public et la règle de remboursement.** S'il le souhaite, l'Apporteur peut donner deux informations, sans les discuter.
>
> (a) **Le prix public.** Il peut dire le prix hors taxes que la Société affiche sur son site le jour où il en parle, en précisant que ce prix est hors taxes. Si aucun prix n'est affiché pour une prestation, il renvoie à la Société.
>
> (b) **La règle de remboursement de la Journée IA.** Il peut remettre un support de la Société qui la cite, ou reprendre en entier la phrase publiée par la Société. À la date de la présente version, cette phrase est : « Si les gains identifiés dans votre rapport n’atteignent pas 10 000 € HT par an, la journée vous est remboursée intégralement (hors heures de dépassement ; conditions : CGV art. 47.10), sur demande écrite. Condition : le décideur et les personnes prévues sont présents pendant l’audit. » Si la Société change cette phrase, elle en informe l'Apporteur, qui utilise alors la nouvelle.
>
> L'Apporteur précise que cette règle est un engagement de la Société, et non le sien. Il ne promet ni gain ni remboursement, et ne dit pas si une entreprise y a droit. Il ne négocie rien, n'accorde ni remise ni délai et ne signe rien au nom de la Société. Il renvoie toute autre question à la Société.
>
> Donner ces deux informations dans ces conditions n'est pas une promesse au sens de l'article 8.2. Ce n'est pas non plus présenter ou commenter la garantie au sens du paragraphe « Garantie » de l'annexe 1 (A1.1) ; en cas de contradiction, le présent article l'emporte. L'Apporteur n'est jamais tenu de donner ces informations.

**3.17** À l'article 22 bis.3, la deuxième phrase est remplacée par :

> Il n'y annonce aucun prix, remise, délai, résultat ou financement (article 8.3), à la seule exception du prix public et de la règle de remboursement, dans les conditions de l'article 8.3 bis, et ne fait aucune affirmation inexacte sur la Société ou ses prestations.

**3.18** Le paragraphe « Garantie » de l'annexe 1 (A1.1) est remplacé par le texte suivant :

> **Garantie.** La Société s'engage envers ses clients à leur rembourser la Journée IA dans les cas et aux conditions de l'article 47.10 de ses conditions générales de vente. Cet article fixe le montant de gains identifiés à atteindre, les conditions de la demande, les délais et les sommes remboursées. La version applicable est celle qui régit la commande du client ; la Société la communique à l'Apporteur sur simple demande. Une évolution de ces conditions ne change ni le montant des commissions ni les règles de l'article 4.5. Cette garantie est un engagement de la Société envers son client ; l'Apporteur ne la présente ni ne la commente (article 8.3). Le remboursement d'une Journée IA à ce titre donne lieu à la reprise de la commission correspondante (article 4.5).

**3.19** L'article 7.5 est remplacé par :

> **7.5** L'Apporteur agit en qualité de responsable de traitement distinct pour la collecte des coordonnées professionnelles qu'il transmet à la Société, par la déclaration ou par le geste « Transmettre » du carnet ; la Société en devient responsable de traitement dès leur réception. **Sauf pour l'hébergement du carnet régi par l'article 7.9**, aucune des parties n'agit pour le compte de l'autre au sens de l'article 28 du règlement.

**3.20** Après l'article 7.8, il est créé un article 7.9 :

> **7.9 — Carnet de l'espace en ligne.**
>
> **7.9.1 — Un outil libre.** La Société peut ouvrir, dans l'espace en ligne, un carnet où l'Apporteur enregistre, **s'il le souhaite**, des entreprises et les coordonnées professionnelles de leurs interlocuteurs. L'utiliser n'est pas une condition du contrat et n'est pas un compte rendu d'activité (article 2.3). Le présent article s'applique à compter de l'ouverture du carnet.
>
> **7.9.2 — Qui est responsable.** L'Apporteur est seul responsable du traitement des données de son carnet. La Société les héberge **pour son compte et sur ses seules instructions**, en qualité de sous-traitant au sens de l'article 28 du règlement (UE) 2016/679, pendant la durée du contrat et jusqu'à l'effacement du carnet. Ces données sont l'identité, la fonction et les coordonnées professionnelles d'interlocuteurs d'entreprises, et ce que l'Apporteur note à leur sujet ; il n'y met aucune donnée sensible (article 7.3). La Société ne les consulte pas pour ses propres besoins, ne les exploite pas, ne les communique à aucun tiers et n'en tire aucune statistique. Seules les personnes chargées de la maintenance technique peuvent y accéder, dans la mesure strictement nécessaire et sous obligation de confidentialité.
>
> **7.9.3 — Sécurité et aide.** La Société protège le carnet selon l'article 32 du règlement, notamment en chiffrant les coordonnées. Elle héberge ces données dans l'Union européenne. Elle signale à l'Apporteur toute violation de données dans les meilleurs délais, l'aide à répondre aux demandes des personnes et à respecter ses propres obligations, l'avertit si une instruction lui paraît contraire au règlement, et tient à sa disposition les informations nécessaires pour vérifier le respect du présent article, y compris par un audit. La liste de ses propres sous-traitants est publiée sur son site ; elle informe l'Apporteur avant tout changement qui concerne le carnet, et il peut s'y opposer. Elle leur impose les mêmes obligations.
>
> **7.9.4 — Durée.** **La Société n'efface rien dans le carnet de sa propre initiative, quelle que soit l'ancienneté des données.** Les données y restent tant que l'Apporteur les y garde. Il peut, à tout moment, exporter son carnet, en effacer une partie ou l'effacer en entier. Il lui revient de ne pas garder des données dont il n'a plus besoin.
>
> **7.9.5 — Demandes des personnes.** Une personne inscrite dans le carnet peut demander l'effacement de ses données, à l'Apporteur ou à la Société. L'Apporteur donne instruction à la Société : (a) d'effacer de son carnet les données d'une personne qui en a fait la demande à la Société, dans le délai d'un mois au plus, et de l'en informer ; (b) d'empêcher la transmission à la Société des coordonnées d'une personne qui s'est opposée à sa prospection. La Société garde la trace de la date de l'effacement, sans les données effacées.
>
> **7.9.6 — Fin du contrat.** À la fin du contrat, l'Apporteur choisit de recevoir une copie de son carnet, de le faire effacer, ou les deux. Il l'indique par écrit à la Société, qui le fait dans le délai d'un mois. Tant qu'il n'a pas choisi, le carnet est conservé fermé et n'est pas utilisé. La Société lui rappelle ce choix dans le message qui confirme la fin du contrat.
>
> **7.9.7 — Transmettre n'est pas déclarer.** Par le geste « Transmettre à Axion-IA.com », l'Apporteur communique à la Société, contact par contact, les données qu'il choisit, après avoir informé la personne dans les conditions de l'article 7.1. Ce geste n'est pas une déclaration au sens de l'article 3.2 : il ne fait naître ni réservation, ni attribution, ni commission, et n'ouvre pas la réserve de trente jours de l'article 3.5. Seule la déclaration par le formulaire produit ces effets. La Société traite les données transmises pour son propre compte, dans les conditions de l'article 7.2.

**3.21** À l'article 13.5, après le point (d), il est ajouté :

> En outre : (e) par exception au point (c), les règles de la présente version sur les challenges, le mandat de facturation des récompenses, le prix public, la règle de remboursement, le paragraphe « Garantie » et le carnet s'appliquent dès la prise d'effet, quelle que soit la date des déclarations et des commandes, sans changer les règles de l'article 4.5 sur les commissions ; (f) l'article 4.8 s'applique aussi aux récompenses des challenges dont le règlement a été publié avant la prise d'effet et qui ne sont pas encore validées à cette date ; si ce règlement est plus favorable à l'Apporteur, c'est lui qui s'applique ; (g) **aucun droit déjà acquis par l'Apporteur à la prise d'effet n'est réduit** ; (h) par exception au point (c), l'échéance et le versement mensuel des articles 3.1, 4.2, 4.3, 5.3 et 5.4 et de l'annexe 2 s'appliquent, quelle que soit la date de la déclaration ou de la commande, aux sommes dont l'encaissement intégral a lieu à compter du premier jour du mois qui suit la prise d'effet. Les sommes encaissées avant ce jour gardent leur échéance.

**3.22** À la fin de l'article 12.2, il est ajouté :

> Les récompenses de challenge conservées au titre de l'article 4.8.6 sont facturées et versées dans les conditions de l'article 4.8.5.

**3.23** À la fin du premier alinéa de l'article 12.5, il est ajouté :

> Il en va de même des récompenses de challenge conservées au titre de l'article 4.8.6.

**3.24** À l'article 2.5 de l'annexe 2, le début de la phrase qui règle la suite de la fin du mandat devient :

> ne fait obstacle ni à l'acquisition ni au paiement des commissions et des récompenses de challenge : à compter de cette date, la Société transmet à l'Apporteur — ou, selon le cas, à ses ayants droit ou au mandataire désigné — le décompte de la commission, de la récompense ou de la reprise, qu'il facture

**3.25** À l'article 4.2, la phrase « Le versement a lieu par virement, au plus tard 30 jours après cet encaissement. » devient :

> Le versement a lieu par virement, au plus tard le 10 du mois qui suit cet encaissement (article 5.3).

**3.26** À l'article 4.3, la fin de la dernière phrase devient :

> et le virement a lieu au plus tard le 10 du mois qui suit cet encaissement.

**3.27** À l'article 5.1, les mots « et la somme virée » deviennent :

> et la somme à virer ;

**3.28** Le premier alinéa de l'article 5.3 est remplacé par :

> **5.3 — Paiement.** La Société verse la commission par virement. **La date d'échéance de chaque autofacture est le 10 du mois qui suit le mois de l'encaissement intégral (article 5.1) ; sous réserve des cas prévus au présent alinéa et à l'article 3.1, elle n'en connaît pas d'autre et figure sur l'autofacture, avec les conditions de pénalité du présent article.** Le mois est le mois civil, à l'heure de Paris. Exemple : le client finit de payer le 1er ou le 31 janvier ; le virement a lieu au plus tard le 10 février. Cette échéance ne dépend ni de la date de signature de la commande, ni de celle de la facture émise au client ; le retour en erreur de la transmission (article 20) ne la modifie pas. L'échéance d'une facture complémentaire (articles 5.6 et 5.7) est le 10 du mois qui suit son émission. Lorsque la commission a été suspendue (article 4.2 bis), l'échéance est le 10 du mois qui suit la plus tardive de ces deux dates : l'encaissement intégral ou la fin de la contestation ; lorsqu'elle était en attente au titre de l'annexe 1, A1.8, l'échéance est le 10 du mois qui suit la plus tardive de ces deux dates : l'encaissement intégral ou le jour où la situation est réglée, à défaut de décision la fin du délai de soixante jours ; lorsque le versement a été différé, l'article 5.4 s'applique. Lorsque plusieurs des cas prévus au présent alinéa et aux articles 3.1 et 5.4 concernent la même autofacture, la plus tardive des échéances ainsi obtenues s'applique.

**3.29** Au deuxième alinéa de l'article 5.3, les deux premières phrases (« Délai indicatif ») sont remplacées par :

> **Versement mensuel.** La Société réunit en un seul virement, au début de chaque mois, les sommes dont l'encaissement intégral a eu lieu le mois précédent : commissions et sommes de parrainage, ainsi que les récompenses de challenge dans les conditions de l'article 4.8.5. Elle choisit le jour du virement, sans dépasser l'échéance. Un même virement peut régler plusieurs autofactures ; le courrier électronique qui l'annonce en donne les numéros. La Société peut verser une somme plus tôt ou séparément. Un virement effectué au plus tard à l'échéance ne donne lieu à aucun frais, aucune pénalité et aucune indemnité.

**3.30** À l'article 5.4, les mots « le délai indicatif de deux jours ouvrés et l'échéance de trente jours courant de la régularisation » deviennent :

> l'échéance étant le 10 du mois qui suit la régularisation

**3.31** À l'article 2.2 de l'annexe 2, la parenthèse qui suit « date d'échéance du règlement » devient :

> (le 10 du mois qui suit l'encaissement intégral, article 5.3 ; pour une récompense, article 4.8.5)

**3.32** À l'article 2.5 de l'annexe 2, le délai de paiement d'une facture établie par l'Apporteur devient :

> intervient au plus tard le 10 du mois qui suit la réception de la facture conforme, sans dépasser soixante jours après sa date d'émission

**3.33** Au même article, les mots « ; le délai indicatif de deux jours ouvrés ne s'applique pas » sont supprimés.

**3.34** À l'article 3.1, les mots « le délai de paiement de l'article 5.3 court à compter de ce rattachement, et ce délai ne prive l'Apporteur d'aucun droit » deviennent :

> l'échéance de l'article 5.3 est alors le 10 du mois qui suit ce rattachement, qui ne prive l'Apporteur d'aucun droit

**3.35** À l'article 20, les mots « à l'exception de l'échéance de paiement de l'article 5.3, qui court de l'émission » deviennent :

> à l'exception de l'échéance de paiement de l'article 5.3, que ce retour ne modifie pas

**Précisions (3.36 à 3.38)**

**3.36** À l'article 2.5 de l'annexe 2, les mots « lesquels le mandat prend fin et la dernière phrase du présent article s'applique » deviennent :

> lesquels le mandat prend fin et les règles du présent article sur la fin du mandat s'appliquent

**3.37** À la fin de l'article 22 bis.5, est ajouté :

> L'Apporteur respecte les règles applicables à la prospection par téléphone et par voie électronique ; il ne sollicite plus une personne qui s'y est opposée.

**3.38** À l'annexe 1, A1.2, le tableau reçoit une dernière ligne :

> Formation de 3 jours ou plus. Prix de référence HT : nombre de journées × 1 900 € (générale ou par métier) ou × 2 200 € (par secteur). Commission : 1 000 € par session, quel que soit son nombre de journées.

Comme les autres forfaits, elle est réduite au prorata en cas de remise (article 4.1 bis).

---

### Article 4 — Si votre contrat est en version 2.8 ou 2.9

Vous n'êtes pas concerné si votre contrat est déjà en version 2.11, signée directement ou par l'avenant n° 2. Si votre contrat est en version 2.6, lisez l'article 4 bis à la place de celui-ci.

Dans cet article, les numéros entre parenthèses sont ceux de la version 2.13.

La version 2.13 contient aussi les règles de la version 2.11. Pour vous, elles sont nouvelles :

- L'entreprise que vous déclarez vous est **réservée 60 jours**, comme aujourd'hui.
- Elle devient **la vôtre pour 6 mois** dès la **réservation** du premier rendez-vous avec la Société, si cette réservation est faite pendant les 60 jours. Le rendez-vous peut se tenir plus tard, être reporté ou annulé.
- Les 6 mois partent du jour de la réservation et non plus de celui du rendez-vous tenu : ils peuvent donc finir plus tôt (article 3.4 ; **moins favorable**).
- Ne vaut pas réservation celle que vous faites vous-même, ou qu'une personne agissant pour votre compte fait, même avec l'accord de l'entreprise. Si l'entretien a lieu, il compte comme réservé le jour où il a lieu : il doit alors se tenir pendant les 60 jours (article 3.2 ; **moins favorable**).
- Vous ne déclarez ni votre propre entreprise (même numéro SIREN) ni votre employeur (article 3.3 bis). Aucune commission n'est due sur une commande passée par vous ou par votre propre entreprise. Une commission versée à ce titre est reprise, dans les vingt-quatre mois de son versement (article 4.5 ter ; **moins favorable**).
- Vous ne faites ni ne provoquez la réservation d'un rendez-vous au nom d'une entreprise sans son accord. Sinon, aucune commission n'est due sur l'affaire et une commission déjà versée est reprise. Vos nouvelles déclarations peuvent aussi être suspendues quinze jours au plus, et le Contrat résilié (articles 3.7, 4.5 bis et 11.2 ; **moins favorable**).
- Les données des personnes que vous présentez sont conservées trois ans à compter de leur réception ou du dernier contact venu de la personne, puis mises à l'écart (article 7.2).
- Si la Société met fin au Contrat avec préavis, vos réservations et attributions en cours continuent jusqu'à leur terme (article 12.1 bis). Cela ne s'applique pas à une résiliation pour manquement (article 11.2).
- Votre espace indique le nombre de jours restants d'une réservation. Un lien de réservation et des modèles de message sont à votre disposition ; leur usage est libre.
- Si vous aviez signé la version 2.8 : le contrat prévoit une page à votre prénom, avec votre photo, dans l'équipe du site, seulement si vous cochez la case prévue. Vous pouvez en demander le retrait à tout moment (article 22 ter).

**Vos entreprises déjà déclarées.** Un rendez-vous réservé avant la date d'effet reste régi par l'ancienne règle, même s'il se tient après. Un rendez-vous réservé à compter de la date d'effet suit la nouvelle règle (article 13.5). Le virement mensuel vaut aussi pour ces entreprises, pour les paiements reçus à partir du mois qui suit la date d'effet (article 13.5, point h ; **moins favorable**). Entre apporteurs, c'est toujours la déclaration la plus ancienne qui l'emporte.

---

### Article 4 bis — Si votre contrat est en version 2.6

Vous passez directement à la version 2.13, avec une seule signature. Elle contient aussi les règles des versions 2.8, 2.9 et 2.11. Pour vous, elles sont nouvelles. Dans cet article, les numéros entre parenthèses sont ceux de la version 2.13.

**4 bis.1 — Comment une entreprise devient la vôtre**

- L'entreprise que vous déclarez vous est **réservée 60 jours**, le jour de la déclaration compris (article 3.2).
- Elle devient **la vôtre pour 6 mois** si, pendant ces 60 jours, elle réserve un premier rendez-vous avec la Société ou signe une commande. Le rendez-vous peut se tenir plus tard, être reporté ou annulé.
- Les 6 mois partent du jour de cette réservation ou de cette signature, et non plus de votre déclaration : ils ne finissent jamais plus tôt qu'avant (article 3.4 ; plus favorable). La prolongation de trois mois, une seule fois, reste.
- **Une simple réponse ne suffit plus, le silence non plus.** Dans votre version actuelle, l'entreprise devenait la vôtre dès que la Société vous le confirmait par écrit, dès qu'elle répondait à la Société ou échangeait avec elle, ou si elle ne disait rien pendant 30 jours après le premier message. Désormais, il faut un rendez-vous réservé ou une commande signée pendant les 60 jours. Un entretien qui a lieu, même par téléphone, compte comme un rendez-vous (article 3.2 ; **moins favorable**).
- Sans rendez-vous réservé ni commande signée dans les 60 jours, la réservation s'arrête. Une commande signée après, sans nouvelle déclaration de votre part, ne vous donne aucune commission (articles 3.2 et 4.4 ; **moins favorable**).
- Cette fin n'est jamais une faute. Pendant les 30 jours qui suivent, personne d'autre ne peut déclarer l'entreprise. Vous pouvez la déclarer à nouveau après un nouveau contact, sans limite de nombre (article 3.4 bis).
- Une adresse e-mail erronée ne met plus fin à votre droit au bout de 45 jours (plus favorable).
- Ne vaut pas réservation celle que vous faites vous-même, ou qu'une personne agissant pour votre compte fait, même avec l'accord de l'entreprise. Si l'entretien a lieu, il compte comme réservé le jour où il a lieu : il doit alors se tenir pendant les 60 jours (article 3.2 ; **moins favorable**).
- Vous ne déclarez ni votre propre entreprise (même numéro SIREN) ni votre employeur (article 3.3 bis). Aucune commission n'est due sur une commande passée par vous ou par votre propre entreprise. Une commission versée à ce titre est reprise, dans les vingt-quatre mois de son versement (article 4.5 ter ; **moins favorable**).
- Vous ne faites ni ne provoquez la réservation d'un rendez-vous au nom d'une entreprise sans son accord. Sinon, aucune commission n'est due sur l'affaire et une commission déjà versée est reprise. Vos nouvelles déclarations peuvent aussi être suspendues quinze jours au plus, et le Contrat résilié (articles 3.7, 4.5 bis et 11.2 ; **moins favorable**).
- La Société peut refuser une déclaration qui porte sur une administration ou un organisme avec lequel elle est en relation, inscrit sur sa liste : les mots sont un peu plus larges qu'avant (article 3.3 bis ; **moins favorable**).
- Si l'entreprise signe un devis que la Société avait émis avant votre déclaration, l'attribution peut être annulée, même après sa validation. Les commandes signées avant l'annulation restent commissionnées (article 3.3 ; **moins favorable**).
- La Société ne demande jamais à l'entreprise de confirmer qu'elle vous connaît (article 3.7).

**4 bis.2 — Ce que vous touchez (annexe 1, version 3)**

| Prestation vendue | Version 2.6 | Version 2.13 |
| --- | --- | --- |
| Journée IA (prix de référence : 1 490 € HT) | montant publié par la Société à la date de la vente | 500 €, écrits dans le contrat, réduits en proportion si le prix est remisé |
| Formation d'une demi-journée, d'un jour, de deux jours | 250 €, 500 €, 1 000 € | inchangé |
| Formation de trois jours ou plus | 500 € par journée | 1 000 € par session (4 bis.3) : **moins favorable** |
| Audit vendu seul | 30 % | inchangé |
| Audit compris dans une autre prestation | 30 % de la part du prix qui lui revient | rien de plus que la commission de cette prestation : **moins favorable** |
| Automatisations, intégrations, mises en service, ventes en une fois | 15 % | 15 %, mais rien sur les abonnements, l'hébergement, la maintenance (déjà exclue) et les licences : **moins favorable** |
| Développement web | rien | 15 % : plus favorable |
| Accompagnement individuel, coaching | 30 % | rien : **moins favorable** |
| Conférence | 500 € par conférence | rien : **moins favorable** |

- En cas de remise, la réduction se calcule sur les prix de référence écrits dans l'annexe 1, et non plus sur le prix publié à la date du devis (articles 4.0 et 4.1 bis). Selon l'évolution des prix, cela peut jouer dans un sens ou dans l'autre.
- Si un client commande dans les 60 jours qui suivent sa Journée IA et que la Société lui en déduit le prix, vous gardez la commission de la Journée IA en entier. Celle de la nouvelle commande se calcule après la déduction (article 4.1 ter).
- Un produit créé après votre signature n'est jamais commissionné sur ses sommes périodiques (annexe 1, A1.8 ; **moins favorable**).

**4 bis.3 — Formations de trois jours ou plus**

Par précision de l'annexe 1, A1.2, de la version 2.13, une formation d'une durée de **trois jours ou plus** donne lieu à une commission forfaitaire de **1 000 € HT par session**, quel que soit son nombre de journées, réduite au prorata en cas de remise selon l'article 4.1 bis, le prix de référence étant le nombre de journées multiplié par le prix de référence d'une journée de la même formation (1 900 € HT, ou 2 200 € HT pour une formation par secteur).

**4 bis.4 — Quand vous êtes payé**

- La commission est due dès que le client a payé en entier la part qui donne droit à commission, **même si le travail n'est pas terminé**. Avant, il fallait aussi que la prestation soit réalisée (article 4.2 ; plus favorable). Le virement a lieu une fois par mois, au plus tard le 10 du mois qui suit ce paiement, et non plus au plus tard 30 jours après lui (articles 2 et 3.28 du présent avenant ; **moins favorable**). Une contestation écrite du client le suspend, comme aujourd'hui (article 4.2 bis).
- Si le client est remboursé, la commission est reprise ou réduite, comme aujourd'hui (article 4.5). Un bon d'achat offert au client ne vous retire rien.
- Votre version actuelle ne parle pas de la garantie de la Journée IA. Ce que l'article 2 du présent avenant dit de l'ancienne règle ne vous concerne donc pas ; ce qu'il dit de la règle d'aujourd'hui, si.

**4 bis.5 — Les autres changements**

- **Aucun résultat** n'est attendu de vous : ni un nombre de rendez-vous, ni un rythme (article 2.2).
- Vous parlez de la Société si vous le voulez et comme vous le voulez, dans les limites des articles 8.2, 8.3, 8.3 bis et 22 bis. La Société ne peut plus demander le retrait d'une communication sous 48 heures. Elle peut vous retirer l'usage de son nom et de son logo ; vous cessez alors de les utiliser sous sept jours au plus (article 22 bis ; plus favorable).
- La résiliation se fait par e-mail, avec un préavis de 30 jours ; le jour de l'envoi n'est pas compté (article 11.1).
- Si la Société met fin au Contrat avec préavis, vos réservations et attributions en cours continuent jusqu'à leur terme (article 12.1 bis ; plus favorable). Cela ne s'applique pas à une résiliation pour manquement (article 11.2).
- Vos commissions sont des montants bruts : vos cotisations et vos impôts restent à votre charge, comme aujourd'hui (article 6.5).
- Si vous avez choisi de payer la TVA d'après les débits, l'autofacture ne porte plus la mention de cette option (article 4.7 et annexe 2, article 2.2).
- Les personnes que vous déclarez apprennent, dans le premier message de la Société, que leurs coordonnées viennent de vous. Leurs données sont conservées trois ans à compter de leur réception ou du dernier contact venu de la personne, puis mises à l'écart (article 7.2).
- Votre espace indique le nombre de jours restants d'une réservation. Un lien de réservation et des modèles de message sont à votre disposition ; leur usage est libre.
- Le contrat prévoit une page à votre prénom, avec votre photo, dans l'équipe du site, seulement si vous cochez la case prévue. Vous pouvez en demander le retrait à tout moment (article 22 ter).
- Une fiche illustrée des commissions (annexe 1 bis) est jointe. Elle n'ajoute rien à l'annexe 1 et n'en retire rien.

**4 bis.6 — Vos entreprises déjà déclarées**

- Les entreprises déclarées avant la date d'effet, leurs commandes et leurs commissions **restent sous la version 2.6 jusqu'à leur fin**, grille et anciennes façons de confirmer comprises : confirmation écrite de la Société, réponse ou échange, silence pendant 30 jours (article 13.5).
- Exception : si une entreprise encore en attente réserve un rendez-vous à compter de la date d'effet, ce rendez-vous et l'attribution qui en naît suivent les articles 3.2, 3.4, 3.7 et 4.5 bis de la version 2.13.
- Autre exception : pour les paiements reçus à partir du mois qui suit la date d'effet, leurs commissions sont versées une fois par mois, comme les autres (article 13.5, point h ; **moins favorable**).
- L'article 12.1 bis (fin du Contrat décidée par la Société) protège aussi ces entreprises. Les règles sur les challenges, le prix public, la garantie et le carnet s'appliquent dès la date d'effet.
- Quand une attribution née sous la version 2.6 a pris fin, une nouvelle déclaration suit la version 2.13.
- Entre apporteurs, c'est toujours la déclaration la plus ancienne qui l'emporte.

---

### Article 5 — Ce qui ne change pas

**5.1** Le présent avenant **ne réduit aucun droit que vous avez déjà acquis** à la date d'effet. Vos commissions acquises, vos commandes déjà signées, vos réservations et attributions en cours, avec leurs dates, et vos récompenses déjà gagnées restent à vous. Seul le jour du virement change, pour les paiements reçus à partir du mois qui suit la date d'effet. Le nouveau paragraphe « Garantie » (article 3.18) s'applique dès la date d'effet, sans changer les règles de reprise des commissions de l'article 4.5 du Contrat.

**5.2** La part de 10 % de l'article 4.6 du Contrat ne change pas. Le montant de vos commissions et les prix de référence de l'annexe 1 non plus, sauf si votre contrat est en version 2.6 (article 4 bis). Si vous avez accepté l'avenant n° 1, son article 3 donnait déjà la même commission pour les formations de trois jours ou plus ; l'article 3.38 du présent avenant le remplace.

**5.3** Vous restez un professionnel indépendant, sans mandat pour représenter la Société, sans exclusivité, sans objectif et sans compte rendu.

**5.4** Les avenants relatifs aux demandes reçues par votre page restent en vigueur si vous les avez acceptés. Lorsqu'ils citent la version 2.8, 2.9 ou 2.11 du contrat, ils s'appliquent de la même façon avec la version 2.13. Ce que l'avenant « Demandes reçues par votre page : option d'appel » dit de l'article 4.5 ter pour la version 2.11 vaut aussi pour la version 2.13.

**5.5** Si vous avez déjà accepté l'article 14 (tribunal compétent) ou l'article 22 ter (votre page), cet accord reste valable. Si vous n'avez jamais accepté l'article 22 ter, il ne s'applique pas à vous. Vous pouvez toujours demander le retrait de votre page.

---

### Article 6 — Date d'effet et récompenses déjà publiées

**6.1** Le présent avenant prend effet **le jour où la Société vous notifie, par e-mail, avoir enregistré votre acceptation**. Ce message indique la date d'effet. La Société vous l'envoie au plus tard cinq jours ouvrés après votre acceptation.

**6.2** Il s'applique aussi aux récompenses des challenges dont le règlement a été publié avant cette date et qui ne sont pas encore validées, ceux de décembre 2026 et de janvier 2027 compris s'ils ont été publiés. Les conditions pour les obtenir restent celles de leur règlement. Si ce règlement vous est plus favorable que l'article 4.8 du Contrat, c'est lui qui s'applique.

**6.3** Pour le reste, il n'a pas d'effet rétroactif.

**6.4** La Société verse une récompense au plus tard à la date promise par son règlement ou, à défaut, à celle de l'article 4.8.5 du Contrat. Le présent avenant ne recule jamais cette date. S'il est en vigueur, la Société établit l'autofacture. S'il ne l'est pas encore, vous établissez vous-même la facture (article 8.2 du présent avenant).

Si le présent avenant prend effet après la date promise et que vous n'avez pas encore envoyé de facture, la Société verse la récompense dans les cinq jours ouvrés qui suivent la date d'effet, sous la seule réserve de l'article 5.4 du Contrat. Par exception à l'article 4.8.5 du Contrat, le dernier de ces cinq jours est alors l'échéance inscrite sur l'autofacture. Le présent alinéa ne s'applique pas au challenge de décembre 2026. Il ne retire rien aux droits nés d'une facture que vous auriez déjà envoyée ; une récompense que vous avez déjà facturée n'est pas facturée une seconde fois.

*Conseil : pour un versement promis au plus tard le 10 avril 2027, il est préférable que l'avenant ait pris effet au plus tard le 17 mars 2027.*

---

### Article 7 — Acceptation et preuve

Vous acceptez en ligne, depuis votre lien personnel. Vous lisez le présent avenant et la version 2.13, puis vous cochez deux cases :

1. « J'ai lu le résumé des changements, y compris ce qui peut m'être moins favorable » ;
2. « J'accepte l'avenant n° 4 et la version 2.13 du contrat, annexes comprises, dont le mandat de facturation étendu aux récompenses des challenges ».

Si votre contrat est en version 2.6, 2.8 ou 2.9, deux autres cases vous sont montrées :

3. « J'accepte spécialement l'article 14 (tribunal compétent) » ;
4. (facultative) « Je confirme l'article 22 ter (ma page à mon prénom et ma photo sur le site) ; je peux en demander le retrait à tout moment ».

Aucune case n'est cochée d'avance. Ne pas cocher la quatrième est sans conséquence : l'article 22 ter ne s'applique alors pas à vous, sauf si vous l'aviez déjà accepté.

Sont enregistrés dans un fichier de preuve : la date et l'heure, l'empreinte numérique du texte accepté (avenant
et version 2.13), l'adresse IP sous forme hachée, le navigateur et les cases cochées. Le texte accepté est figé.

---

### Article 8 — Votre droit de refuser

**8.1** Il n'y a pas de date limite. Refuser, ou ne pas répondre, n'est pas une faute. La seule conséquence est celle de l'article 8.3 du présent avenant : votre version actuelle continue de s'appliquer (article 13.3 du Contrat), et vous gardez l'accès à votre espace.

**8.2** Refuser, ou ne pas répondre, ne vous fait renoncer à aucun droit déjà acquis. Une récompense prévue par un règlement déjà publié vous reste due si vous en remplissez les conditions, même après votre refus. Sans votre mandat, la Société ne peut pas la facturer pour vous : elle vous envoie le détail du calcul dès que la vérification est finie, et au plus tard à la date de versement, et vous établissez ensuite vous-même la facture. Elle la paie dans les 30 jours qui suivent sa réception, et au plus tard à la date de versement si elle la reçoit au moins cinq jours ouvrés avant cette date. Pour le challenge de décembre 2026, la date de son règlement s'applique.

**8.3** Sans cet avenant, les challenges publiés après votre refus ne s'appliquent pas à vous. Si vous n'avez pas répondu, il en va de même d'un challenge publié après que le présent avenant vous a été proposé, si son règlement demande de l'avoir accepté. Les challenges publiés avant suivent l'article 8.2 du présent avenant. Vous pouvez accepter plus tard : l'article 6.2 du présent avenant s'applique alors, et les challenges qui vous étaient fermés s'ouvrent à vous si leur période n'est pas terminée, commandes déjà signées comprises. Votre contrat actuel continue aussi de vous demander de ne pas parler du prix ni du remboursement (articles 8.3 et 22 bis.3 du Contrat).

**8.4** Si la Société vous a notifié son engagement sur l'article 12.1 bis (article 7 de l'avenant n° 2), cet engagement garde tous ses effets, même si vous refusez le présent avenant.

---

**Pour la Société** — M. Williams Jullin, Président

**L'Apporteur** — {{APPORTEUR_SIGNATAIRE}}, acceptation électronique du {{DATE_ACCEPTATION}}

*Pièce jointe, acceptée avec le présent avenant : texte intégral du contrat version 2.13 (empreinte
\`{{CONTRAT_JOINT_SHA256}}\`), annexes comprises.*
`;

type CaseAvenant2_13 = {
  readonly cle: string;
  readonly libelle: string;
  readonly obligatoire: boolean;
};

/** Les quatre cases de l'article 7. Chaque libellé figure mot pour mot dans `TEXTE_AVENANT_2_13`. */
export const CASES_AVENANT_2_13: readonly CaseAvenant2_13[] = [
  {
    cle: "resume_lu",
    libelle: "J'ai lu le résumé des changements, y compris ce qui peut m'être moins favorable",
    obligatoire: true,
  },
  {
    cle: "avenant_accepte",
    libelle:
      "J'accepte l'avenant n° 4 et la version 2.13 du contrat, annexes comprises, dont le mandat de facturation étendu aux récompenses des challenges",
    obligatoire: true,
  },
  {
    cle: "article_14_accepte",
    libelle: "J'accepte spécialement l'article 14 (tribunal compétent)",
    obligatoire: true,
  },
  {
    cle: "article_22_ter_confirme",
    libelle:
      "Je confirme l'article 22 ter (ma page à mon prénom et ma photo sur le site) ; je peux en demander le retrait à tout moment",
    obligatoire: false,
  },
];

/** Les cases montrées à un contrat en vigueur en `versionDepart` : quatre en 2.6, 2.8 et 2.9, sinon les deux premières. */
export function casesAvenant2_13(versionDepart: string): readonly CaseAvenant2_13[] {
  return VERSIONS_AVEC_CASES_14_ET_22_TER.includes(versionDepart)
    ? CASES_AVENANT_2_13
    : CASES_AVENANT_2_13.slice(0, 2);
}

/** Les valeurs d'un avenant n° 4 : celles de l'avenant n° 1, sauf l'empreinte du contrat joint. */
export type ValeursAvenant2_13 = Omit<ValeursAvenant2_8, "contrat2_8Sha256"> & {
  contrat2_13Sha256: string;
};

/** Remplit le modèle pour UN apporteur (un champ resté vide lève). */
export function remplirTexteAvenant2_13(
  valeurs: ValeursAvenant2_13,
  modele: string = TEXTE_AVENANT_2_13,
): string {
  const { contrat2_13Sha256, ...reste } = valeurs;
  if (typeof contrat2_13Sha256 !== "string" || contrat2_13Sha256.length === 0)
    throw new Error("Champ d'avenant vide : CONTRAT_JOINT_SHA256");
  return remplirTexteAvenant2_8(
    { ...reste, contrat2_8Sha256: contrat2_13Sha256 },
    modele.replace("{{CONTRAT_JOINT_SHA256}}", "{{CONTRAT_2_8_SHA256}}"),
  );
}

function sha256(texte: string): string {
  return createHash("sha256").update(texte, "utf8").digest("hex");
}

export const TEXTE_AVENANT_2_13_SHA256 = sha256(TEXTE_AVENANT_2_13);
/** Empreinte du contrat 2.13 joint (non remplie), calculée ; figée par test depuis la validation du 27/12/2026. */
export const TEXTE_CONTRAT_2_13_SHA256 = sha256(CONTRAT_V2_13_MARKDOWN);
