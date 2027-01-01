/**
 * Contrat d'apporteur d'affaires, VERSION 2.13 : le texte 2.12 (`CONTRAT_V2_12_MARKDOWN`, INCHANGÉ) avec les
 * 36 opérations de l'avenant n° 4 : 23 pour les challenges, le prix public, la règle de remboursement et le carnet,
 * 11 pour le versement mensuel (3.25 à 3.35), 2 précisions (3.36 et 3.37).
 *
 * Contrat : texte validé le 27/12/2026, corrigé le 31/12/2026 (3.36 à 3.38) avant toute proposition et toute
 * signature ; dès la première, toute modification exige une nouvelle version. Son empreinte est figée par
 * test (`__tests__/contrat-2-13-texte.spec.ts`). L'interrupteur `APPORTEURS_CONTRAT_2_13` reste éteint par défaut.
 *
 * `n` = point de l'article 3 de l'avenant. « apres » : une espace puis le texte, à la suite de l'ancre ;
 * « avant » : le texte, une ligne vide, puis l'ancre ; « remplacer » : le texte prend la place de l'ancre ;
 * « paragraphe » : le texte prend la place du paragraphe entier qui commence par l'ancre.
 */
import { CONTRAT_V2_12_MARKDOWN } from "./contrat-v2-12";

export const CONTRAT_VERSION_2_13 = "2.13";

export interface Operation2_13 {
  readonly n: string;
  readonly geste: "apres" | "avant" | "remplacer" | "paragraphe";
  readonly ancre: string;
  readonly texte: string;
}

export const OPERATIONS_2_13: readonly Operation2_13[] = [
  {
    n: "3.1",
    geste: "apres",
    ancre: "Il ne dispose d'aucun pouvoir de la lier.",
    texte: `Participer à un challenge (article 4.8), dire le prix public ou citer la règle de remboursement (article 8.3 bis) ne donne à l'Apporteur aucun mandat ni aucun pouvoir de négocier ou de conclure.`,
  },
  {
    n: "3.2",
    geste: "apres",
    ancre:
      "**La faculté reconnue à chacune des parties par l'article 11.1 de résilier sans avoir à motiver sa décision demeure entière.**",
    texte: `**Les challenges de l'article 4.8 sont facultatifs. Ils ne comportent ni objectif, ni quota, ni obligation, ni classement des Apporteurs.** Le nombre de commandes prévu par un règlement est seulement la condition d'une récompense. Ne pas participer à un challenge, ou ne pas obtenir de récompense, n'est pas un manquement et n'a aucune conséquence sur le contrat, les réservations, les attributions et les commissions.`,
  },
  {
    n: "3.3",
    geste: "apres",
    ancre:
      "*établissement* s'entend de l'établissement de l'entreprise identifié par son numéro SIRET.",
    texte: `*Axion-IA.com* désigne la Société. *Challenge* s'entend d'une opération facultative et limitée dans le temps que la Société publie pour les Apporteurs ; *règlement* s'entend du texte écrit et daté qui en fixe les conditions ; *récompense de challenge* s'entend de toute somme prévue par un règlement, quel que soit son nom : prime, palier, complément de palier, prime de démarrage, prime annuelle ou prime « Présenter un contact ».`,
  },
  {
    n: "3.4",
    geste: "remplacer",
    ancre: "annexée au présent contrat et en faisant partie intégrante.",
    texte: `annexée au présent contrat et en faisant partie intégrante, et, le cas échéant, des récompenses des challenges publiés par Axion-IA.com, selon leur règlement (article 4.8).`,
  },
  {
    n: "3.5",
    geste: "avant",
    ancre: "**4.5 bis — Déclaration non sincère",
    texte: `**Récompenses de challenge.** Par exception au présent article, **une récompense de challenge versée reste acquise à l'Apporteur, sauf fraude, et sauf erreur matérielle de calcul ou double versement corrigé selon l'article 5.7**, même si une commande qui l'a ouverte est ensuite annulée ou remboursée. Avant son versement, elle peut être ajustée ou annulée lorsqu'une commande ne remplit plus les conditions du règlement ; la Société en informe l'Apporteur avec le motif. La fraude est établie par des faits, que la Société notifie par écrit à l'Apporteur. Celui-ci peut les contester par écrit, et la Société y répond de façon motivée dans les trente jours. La récompense obtenue par fraude est reprise par un avoir d'autofacture. L'article 12.4 s'applique aux avoirs du présent alinéa ; la somme reprise est alors comprise dans la limite prévue à cet article. La commission de la commande annulée ou remboursée suit, elle, les autres règles du présent article.`,
  },
  {
    n: "3.6",
    geste: "avant",
    ancre: "---\n\n### Article 5 — Facturation",
    texte: `**4.8 — Challenges.**

**4.8.1 — Liberté.** La Société peut publier des challenges ; elle n'y est jamais tenue. La participation est libre et gratuite. Un challenge est ouvert à tous les Apporteurs qui remplissent les conditions de son règlement, et ces conditions sont les mêmes pour tous. L'article 2.2 s'applique.

**4.8.2 — Règlement.** Le règlement de chaque challenge est publié dans l'espace en ligne. L'Apporteur l'accepte dans cet espace, s'il le souhaite. Le règlement accepté fait partie du contrat, pour ce challenge seulement. Lorsque le règlement ne demande pas d'acceptation, ou que l'espace en ligne ne permettait pas de l'accepter à sa publication, l'absence d'acceptation ne peut pas être opposée à l'Apporteur ; le règlement s'applique alors comme s'il avait été accepté. Un règlement publié n'est pas modifié au détriment des Apporteurs, sauf si la loi l'impose.

**4.8.3 — Principes.** Une récompense dépend de commandes réelles, payées en entier à la Société et contrôlées par elle. Les conditions précises sont dans le règlement, notamment l'origine des commandes, le prix minimum, le délai après la remise du rapport et les paliers. Aucune récompense n'est due pour la seule présentation ou la seule inscription d'une personne (article 4.6), ni pour une commande visée à l'article 4.5 ter. Une récompense s'ajoute aux commissions ; elle n'en réduit aucune. La Société motive par écrit le refus d'une récompense ; l'Apporteur peut le contester par écrit, et elle y répond de façon motivée dans les trente jours.

**4.8.4 — Montant.** Le montant est fixé par le règlement, hors taxes. Les articles 4.7 et 6.5 s'appliquent, sous réserve de l'article 4.8.5 pour la date de la prestation.

**4.8.5 — Versement.** La Société verse la récompense au plus tard **le 10 du mois qui suit** la plus tardive de ces deux dates : (a) la date limite de paiement par le client que fixe le règlement ou, à défaut, le jour où la dernière commande comptée a été payée en entier ; (b) la fin du délai de contrôle que le règlement prévoit après la remise d'un rapport, ce délai ne pouvant dépasser 30 jours. La date ainsi obtenue est la date limite du présent article. La Société peut verser plus tôt. Si le règlement annonce une date plus proche, c'est elle qui devient la date limite. Pour un challenge dont la période de commande ou de facturation dépasse deux mois, ou se compte séparément pour chaque Apporteur, la date de versement de chaque palier est le 10 du mois qui suit le paiement qui l'a fait atteindre ou, si elle est plus tardive, la fin du délai de contrôle du (b) ; si le palier a été atteint avant la publication du règlement, le mois de cette publication remplace celui du paiement ; cette date ne peut pas être plus tardive que la date limite.

L'autofacture de la récompense est établie le jour où la Société valide celle-ci. Par exception à l'article 4.7, la date de la prestation d'une récompense est celle du jour où la dernière condition du règlement a été remplie. Les articles 5.2 à 5.7 et 6.2 s'appliquent. Par exception à l'article 5.3 et à l'article 2.2 de l'annexe 2, l'échéance inscrite sur l'autofacture est la plus proche de ces deux dates : le 10 du mois qui suit son émission, ou la date limite du présent article. Les pénalités et l'indemnité de l'article 5.3 sont dues dès le lendemain de cette échéance. Cette exception ne concerne ni une facture complémentaire (articles 5.6 et 5.7), ni un versement différé par l'article 5.4 : leur échéance reste celle de ces articles.

Lorsque l'Apporteur facture lui-même une récompense (annexe 2, article 2.5), la Société la paie au plus tard le 10 du mois qui suit la réception de la facture conforme, et au plus tard à la date limite, ou à la date de versement du palier lorsqu'il en a une, si cette facture lui parvient au moins cinq jours ouvrés avant cette date. La Société ne retarde ni un rapport ni un contrôle dans le seul but de ne pas verser une récompense.

**4.8.6 — Fin du contrat.** La fin du contrat, quelle qu'en soit la cause, ne fait pas perdre une récompense dont toutes les conditions sont déjà remplies à cette date, sauf fraude. Il en va de même lorsque les commandes qui l'ouvrent ont été signées avant cette date, si les autres conditions du règlement, hors celles d'avoir un contrat en cours et une entreprise active, sont ensuite remplies dans ses délais. Le versement suit alors les articles 5.4 et 12.5.

**4.8.7 — Primes « Présenter un contact ».** Un règlement peut prévoir une prime pour l'Apporteur qui présente une personne devenue Apporteur, et une prime pour cette personne. Ces primes dépendent des commandes apportées par la personne présentée, sur un seul niveau. Elles s'ajoutent à la part de 10 % de l'article 4.6, qui ne change pas. Elles ne sont ouvertes que si les deux Apporteurs sont liés par une version du contrat qui les prévoit. Leur versement peut laisser savoir à celui qui a présenté que le nombre de commandes prévu par le règlement est atteint. La Société ne lui communique ni montant de commande ou de commission, ni nom d'entreprise, ni date de commande. Le règlement en informe la personne présentée.`,
  },
  {
    n: "3.7",
    geste: "remplacer",
    ancre: "Le parrain n'a accès à aucune autre donnée relative au filleul",
    texte: `Sous réserve de l'article 4.8.7, le parrain n'a accès à aucune autre donnée relative au filleul`,
  },
  {
    n: "3.8",
    geste: "apres",
    ancre: "Chaque facture porte la mention\n« Autofacturation ».",
    texte: `**Ce mandat couvre les commissions, les sommes de parrainage et toutes les récompenses de challenge (article 4.8), présentes et à venir, y compris les primes « Présenter un contact », avec leurs compléments et leurs avoirs.**`,
  },
  {
    n: "3.9",
    geste: "remplacer",
    ancre:
      "afférents aux commissions et aux sommes de parrainage dues au titre du présent\ncontrat.",
    texte: `afférents aux commissions, aux sommes de parrainage et à toutes les récompenses de challenge, présentes et à venir, y compris les primes « Présenter un contact », dues au titre du présent contrat.`,
  },
  {
    n: "3.10",
    geste: "apres",
    ancre: "et indique la commission corrigée et la taxe correspondante (article 4.5).",
    texte: `Pour une récompense de challenge, l'autofacture est établie le jour où la Société la valide. Elle désigne le challenge concerné. Elle porte comme date de la prestation celle du jour où la dernière condition du règlement a été remplie, et l'échéance fixée à l'article 4.8.5.`,
  },
  {
    n: "3.11",
    geste: "remplacer",
    ancre:
      "les seules commissions restant à acquérir au titre des articles 12.1 bis et 12.3 et les reprises de l'article 4.5,",
    texte: `les seules commissions restant à acquérir au titre des articles 12.1 bis et 12.3, les récompenses de challenge restant à acquérir ou à verser au titre de l'article 4.8.6 et les reprises de l'article 4.5,`,
  },
  {
    n: "3.12",
    geste: "apres",
    ancre:
      "ces prix sont sans effet sur les prix de référence de l'annexe 1 tant qu'un avenant ne les a pas modifiés.",
    texte: `La publication d'un règlement de challenge n'est pas une modification du contrat ; elle ne peut réduire aucun droit que l'Apporteur tient du contrat.`,
  },
  {
    n: "3.13",
    geste: "apres",
    ancre: "il lui appartient de résilier le contrat selon l'article 11.1.",
    texte: `Le refus d'un règlement de challenge, ou l'absence d'acceptation, n'est pas non plus un manquement : sa seule conséquence est que ce challenge ne s'applique pas à l'Apporteur, sous réserve de l'article 4.8.2.`,
  },
  {
    n: "3.14",
    geste: "remplacer",
    ancre:
      "à l'exception des documents que le présent contrat désigne — autofactures, avoirs et décomptes,",
    texte: `à l'exception des documents que le présent contrat désigne — règlements de challenge (article 4.8), pour le seul challenge qu'ils concernent, autofactures, avoirs et décomptes,`,
  },
  {
    n: "3.15",
    geste: "remplacer",
    ancre: "**8.3** L'Apporteur ne discute, ne présente, ne chiffre et ne commente",
    texte: `**8.3** Sous la seule réserve de l'article 8.3 bis, l'Apporteur ne discute, ne présente, ne chiffre et ne commente`,
  },
  {
    n: "3.16",
    geste: "avant",
    ancre: "**8.4** L'Apporteur ne perçoit",
    texte: `**8.3 bis — Dire le prix public et la règle de remboursement.** S'il le souhaite, l'Apporteur peut donner deux informations, sans les discuter.

(a) **Le prix public.** Il peut dire le prix hors taxes que la Société affiche sur son site le jour où il en parle, en précisant que ce prix est hors taxes. Si aucun prix n'est affiché pour une prestation, il renvoie à la Société.

(b) **La règle de remboursement de la Journée IA.** Il peut remettre un support de la Société qui la cite, ou reprendre en entier la phrase publiée par la Société. À la date de la présente version, cette phrase est : « Si les gains identifiés dans votre rapport n’atteignent pas 10 000 € HT par an, la journée vous est remboursée intégralement (hors heures de dépassement ; conditions : CGV art. 47.10), sur demande écrite. Condition : le décideur et les personnes prévues sont présents pendant l’audit. » Si la Société change cette phrase, elle en informe l'Apporteur, qui utilise alors la nouvelle.

L'Apporteur précise que cette règle est un engagement de la Société, et non le sien. Il ne promet ni gain ni remboursement, et ne dit pas si une entreprise y a droit. Il ne négocie rien, n'accorde ni remise ni délai et ne signe rien au nom de la Société. Il renvoie toute autre question à la Société.

Donner ces deux informations dans ces conditions n'est pas une promesse au sens de l'article 8.2. Ce n'est pas non plus présenter ou commenter la garantie au sens du paragraphe « Garantie » de l'annexe 1 (A1.1) ; en cas de contradiction, le présent article l'emporte. L'Apporteur n'est jamais tenu de donner ces informations.`,
  },
  {
    n: "3.17",
    geste: "remplacer",
    ancre:
      "Il n'y annonce aucun prix, remise, délai, résultat ou financement (article 8.3), et ne fait aucune affirmation inexacte sur la Société ou ses prestations.",
    texte: `Il n'y annonce aucun prix, remise, délai, résultat ou financement (article 8.3), à la seule exception du prix public et de la règle de remboursement, dans les conditions de l'article 8.3 bis, et ne fait aucune affirmation inexacte sur la Société ou ses prestations.`,
  },
  {
    n: "3.19",
    geste: "paragraphe",
    ancre: "**7.5** L'Apporteur agit en qualité",
    texte: `**7.5** L'Apporteur agit en qualité de responsable de traitement distinct pour la collecte des coordonnées professionnelles qu'il transmet à la Société, par la déclaration ou par le geste « Transmettre » du carnet ; la Société en devient responsable de traitement dès leur réception. **Sauf pour l'hébergement du carnet régi par l'article 7.9**, aucune des parties n'agit pour le compte de l'autre au sens de l'article 28 du règlement.`,
  },
  {
    n: "3.20",
    geste: "avant",
    ancre: "---\n\n### Article 8 — Interdictions",
    texte: `**7.9 — Carnet de l'espace en ligne.**

**7.9.1 — Un outil libre.** La Société peut ouvrir, dans l'espace en ligne, un carnet où l'Apporteur enregistre, **s'il le souhaite**, des entreprises et les coordonnées professionnelles de leurs interlocuteurs. L'utiliser n'est pas une condition du contrat et n'est pas un compte rendu d'activité (article 2.3). Le présent article s'applique à compter de l'ouverture du carnet.

**7.9.2 — Qui est responsable.** L'Apporteur est seul responsable du traitement des données de son carnet. La Société les héberge **pour son compte et sur ses seules instructions**, en qualité de sous-traitant au sens de l'article 28 du règlement (UE) 2016/679, pendant la durée du contrat et jusqu'à l'effacement du carnet. Ces données sont l'identité, la fonction et les coordonnées professionnelles d'interlocuteurs d'entreprises, et ce que l'Apporteur note à leur sujet ; il n'y met aucune donnée sensible (article 7.3). La Société ne les consulte pas pour ses propres besoins, ne les exploite pas, ne les communique à aucun tiers et n'en tire aucune statistique. Seules les personnes chargées de la maintenance technique peuvent y accéder, dans la mesure strictement nécessaire et sous obligation de confidentialité.

**7.9.3 — Sécurité et aide.** La Société protège le carnet selon l'article 32 du règlement, notamment en chiffrant les coordonnées. Elle héberge ces données dans l'Union européenne. Elle signale à l'Apporteur toute violation de données dans les meilleurs délais, l'aide à répondre aux demandes des personnes et à respecter ses propres obligations, l'avertit si une instruction lui paraît contraire au règlement, et tient à sa disposition les informations nécessaires pour vérifier le respect du présent article, y compris par un audit. La liste de ses propres sous-traitants est publiée sur son site ; elle informe l'Apporteur avant tout changement qui concerne le carnet, et il peut s'y opposer. Elle leur impose les mêmes obligations.

**7.9.4 — Durée.** **La Société n'efface rien dans le carnet de sa propre initiative, quelle que soit l'ancienneté des données.** Les données y restent tant que l'Apporteur les y garde. Il peut, à tout moment, exporter son carnet, en effacer une partie ou l'effacer en entier. Il lui revient de ne pas garder des données dont il n'a plus besoin.

**7.9.5 — Demandes des personnes.** Une personne inscrite dans le carnet peut demander l'effacement de ses données, à l'Apporteur ou à la Société. L'Apporteur donne instruction à la Société : (a) d'effacer de son carnet les données d'une personne qui en a fait la demande à la Société, dans le délai d'un mois au plus, et de l'en informer ; (b) d'empêcher la transmission à la Société des coordonnées d'une personne qui s'est opposée à sa prospection. La Société garde la trace de la date de l'effacement, sans les données effacées.

**7.9.6 — Fin du contrat.** À la fin du contrat, l'Apporteur choisit de recevoir une copie de son carnet, de le faire effacer, ou les deux. Il l'indique par écrit à la Société, qui le fait dans le délai d'un mois. Tant qu'il n'a pas choisi, le carnet est conservé fermé et n'est pas utilisé. La Société lui rappelle ce choix dans le message qui confirme la fin du contrat.

**7.9.7 — Transmettre n'est pas déclarer.** Par le geste « Transmettre à Axion-IA.com », l'Apporteur communique à la Société, contact par contact, les données qu'il choisit, après avoir informé la personne dans les conditions de l'article 7.1. Ce geste n'est pas une déclaration au sens de l'article 3.2 : il ne fait naître ni réservation, ni attribution, ni commission, et n'ouvre pas la réserve de trente jours de l'article 3.5. Seule la déclaration par le formulaire produit ces effets. La Société traite les données transmises pour son propre compte, dans les conditions de l'article 7.2.`,
  },
  {
    n: "3.21",
    geste: "apres",
    ancre:
      "(d) l'article 12.1 bis s'applique aussi aux réservations provisoires et aux attributions nées de déclarations enregistrées avant la prise d'effet.",
    texte: `En outre : (e) par exception au point (c), les règles de la présente version sur les challenges, le mandat de facturation des récompenses, le prix public, la règle de remboursement, le paragraphe « Garantie » et le carnet s'appliquent dès la prise d'effet, quelle que soit la date des déclarations et des commandes, sans changer les règles de l'article 4.5 sur les commissions ; (f) l'article 4.8 s'applique aussi aux récompenses des challenges dont le règlement a été publié avant la prise d'effet et qui ne sont pas encore validées à cette date ; si ce règlement est plus favorable à l'Apporteur, c'est lui qui s'applique ; (g) **aucun droit déjà acquis par l'Apporteur à la prise d'effet n'est réduit** ; (h) par exception au point (c), l'échéance et le versement mensuel des articles 3.1, 4.2, 4.3, 5.3 et 5.4 et de l'annexe 2 s'appliquent, quelle que soit la date de la déclaration ou de la commande, aux sommes dont l'encaissement intégral a lieu à compter du premier jour du mois qui suit la prise d'effet. Les sommes encaissées avant ce jour gardent leur échéance.`,
  },
  {
    n: "3.22",
    geste: "apres",
    ancre: "articles 5.1 et 5.3, sans montant minimum, sous la seule réserve de l'article 5.4.",
    texte: `Les récompenses de challenge conservées au titre de l'article 4.8.6 sont facturées et versées dans les conditions de l'article 4.8.5.`,
  },
  {
    n: "3.23",
    geste: "apres",
    ancre:
      "facturation ayant pris fin, la facture est alors établie dans les conditions de l'article 2.5 de l'annexe 2.",
    texte: `Il en va de même des récompenses de challenge conservées au titre de l'article 4.8.6.`,
  },
  {
    n: "3.24",
    geste: "remplacer",
    ancre:
      "ne fait obstacle ni à l'acquisition ni au paiement des commissions :\nà compter de cette date, la Société transmet à l'Apporteur — ou, selon le cas, à ses ayants droit ou au\nmandataire désigné — le décompte de la commission ou de la reprise, qu'il facture",
    texte: `ne fait obstacle ni à l'acquisition ni au paiement des commissions et des récompenses de challenge : à compter de cette date, la Société transmet à l'Apporteur — ou, selon le cas, à ses ayants droit ou au mandataire désigné — le décompte de la commission, de la récompense ou de la reprise, qu'il facture`,
  },
  // Versement mensuel (27/12/2026).
  {
    n: "3.25",
    geste: "remplacer",
    ancre: "Le versement a lieu par virement, au plus tard 30 jours après cet encaissement.",
    texte: `Le versement a lieu par virement, au plus tard le 10 du mois qui suit cet encaissement (article 5.3).`,
  },
  {
    n: "3.26",
    geste: "remplacer",
    ancre: "et le virement a lieu au plus tard 30 jours après cet encaissement.",
    texte: `et le virement a lieu au plus tard le 10 du mois qui suit cet encaissement.`,
  },
  {
    n: "3.27",
    geste: "remplacer",
    ancre: "et la somme virée ;",
    texte: `et la somme à virer ;`,
  },
  {
    n: "3.28",
    geste: "paragraphe",
    ancre: "**5.3 — Paiement.** La Société verse",
    texte: `**5.3 — Paiement.** La Société verse la commission par virement. **La date d'échéance de chaque autofacture est le 10 du mois qui suit le mois de l'encaissement intégral (article 5.1) ; sous réserve des cas prévus au présent alinéa et à l'article 3.1, elle n'en connaît pas d'autre et figure sur l'autofacture, avec les conditions de pénalité du présent article.** Le mois est le mois civil, à l'heure de Paris. Exemple : le client finit de payer le 1er ou le 31 janvier ; le virement a lieu au plus tard le 10 février. Cette échéance ne dépend ni de la date de signature de la commande, ni de celle de la facture émise au client ; le retour en erreur de la transmission (article 20) ne la modifie pas. L'échéance d'une facture complémentaire (articles 5.6 et 5.7) est le 10 du mois qui suit son émission. Lorsque la commission a été suspendue (article 4.2 bis), l'échéance est le 10 du mois qui suit la plus tardive de ces deux dates : l'encaissement intégral ou la fin de la contestation ; lorsqu'elle était en attente au titre de l'annexe 1, A1.8, l'échéance est le 10 du mois qui suit la plus tardive de ces deux dates : l'encaissement intégral ou le jour où la situation est réglée, à défaut de décision la fin du délai de soixante jours ; lorsque le versement a été différé, l'article 5.4 s'applique. Lorsque plusieurs des cas prévus au présent alinéa et aux articles 3.1 et 5.4 concernent la même autofacture, la plus tardive des échéances ainsi obtenues s'applique.`,
  },
  {
    n: "3.29",
    geste: "remplacer",
    ancre:
      "**Délai indicatif.** La Société s'efforce de verser la commission dans les deux jours ouvrés (du lundi au\nvendredi, hors jours fériés en France métropolitaine) suivant l'encaissement intégral. **Ce délai n'est pas une\néchéance et ne constitue pas un engagement de la Société : un virement effectué après lui, mais au plus tard à\nl'échéance de trente jours, ne donne lieu à aucun frais, aucune pénalité et aucune indemnité.**",
    texte: `**Versement mensuel.** La Société réunit en un seul virement, au début de chaque mois, les sommes dont l'encaissement intégral a eu lieu le mois précédent : commissions et sommes de parrainage, ainsi que les récompenses de challenge dans les conditions de l'article 4.8.5. Elle choisit le jour du virement, sans dépasser l'échéance. Un même virement peut régler plusieurs autofactures ; le courrier électronique qui l'annonce en donne les numéros. La Société peut verser une somme plus tôt ou séparément. Un virement effectué au plus tard à l'échéance ne donne lieu à aucun frais, aucune pénalité et aucune indemnité.`,
  },
  {
    n: "3.30",
    geste: "remplacer",
    ancre:
      "le délai indicatif de deux jours ouvrés et l'échéance de\ntrente jours courant de la régularisation",
    texte: `l'échéance étant le 10 du mois qui suit la régularisation`,
  },
  {
    n: "3.31",
    geste: "remplacer",
    ancre: "(trente jours à compter de l'émission, article 5.3)",
    texte: `(le 10 du mois qui suit l'encaissement intégral, article 5.3 ; pour une récompense, article 4.8.5)`,
  },
  {
    n: "3.32",
    geste: "remplacer",
    ancre:
      "intervient dans les trente jours de la réception de la facture conforme et au plus tard soixante jours après sa\ndate d'émission",
    texte: `intervient au plus tard le 10 du mois qui suit la réception de la facture conforme, sans dépasser soixante jours après sa date d'émission`,
  },
  {
    n: "3.33",
    geste: "remplacer",
    ancre: " ; le délai indicatif de deux jours ouvrés ne s'applique pas.",
    texte: `.`,
  },
  {
    n: "3.34",
    geste: "remplacer",
    ancre:
      "le délai de paiement de l'article 5.3 court à compter de ce rattachement, et ce délai ne prive l'Apporteur d'aucun droit",
    texte: `l'échéance de l'article 5.3 est alors le 10 du mois qui suit ce rattachement, qui ne prive l'Apporteur d'aucun droit`,
  },
  {
    n: "3.35",
    geste: "remplacer",
    ancre: "à l'exception de l'échéance de paiement de l'article 5.3, qui court de\nl'émission",
    texte: `à l'exception de l'échéance de paiement de l'article 5.3, que ce retour ne modifie pas`,
  },
  // Précisions (relecture complète du 31/12/2026).
  {
    n: "3.36",
    geste: "remplacer",
    ancre: "lesquels le mandat prend fin et la dernière phrase du présent article s'applique",
    texte: `lesquels le mandat prend fin et les règles du présent article sur la fin du mandat s'appliquent`,
  },
  {
    n: "3.37",
    geste: "apres",
    ancre: "et toute communication relative au compte personnel de formation.",
    texte: `L'Apporteur respecte les règles applicables à la prospection par téléphone et par voie électronique ; il ne sollicite plus une personne qui s'y est opposée.`,
  },
];

/** Applique les opérations à `base` ; lève une erreur si une ancre est absente ou en double. */
export function construireContrat2_13(base: string): string {
  return OPERATIONS_2_13.reduce((texte, { n, geste, ancre, texte: neuf }) => {
    const i = texte.indexOf(ancre);
    if (i < 0 || texte.indexOf(ancre, i + 1) >= 0)
      throw new Error(`contrat 2.13 (${n}) : ancre introuvable ou ambiguë`);
    let fin = i + ancre.length;
    if (geste === "paragraphe") {
      const saut = texte.indexOf("\n\n", i);
      fin = saut < 0 ? texte.length : saut;
    }
    const insere =
      geste === "apres" ? `${ancre} ${neuf}` : geste === "avant" ? `${neuf}\n\n${ancre}` : neuf;
    return texte.slice(0, i) + insere + texte.slice(fin);
  }, base);
}

/**
 * Audit d'argent n° 5 : la ligne « 3 jours ou plus » de l'annexe 1, au CONTRAT 2.13 seulement (point 3.38 de
 * l'avenant n° 4). Même calcul que `commissionFormationLongue` (`regles.ts`), grille v3 :
 * 1 000 € par session, nombre de sessions saisi à la qualification.
 */
export const LIGNE_FORMATION_LONGUE_2_13 =
  "| Formation de 3 jours ou plus | 3 jours ou plus | nombre de journées × 1 900 € (générale ou par métier) ou × 2 200 € (par secteur) | 1 000 € par session, quel que soit son nombre de journées |";
const DERNIERE_LIGNE_A1_2 = "| Formation par secteur | 2 jours | 3 900 € | 1 000 € |";

function avecFormationLongue(texte: string): string {
  const morceaux = texte.split(DERNIERE_LIGNE_A1_2);
  if (morceaux.length !== 2) throw new Error("contrat 2.13 : tableau A1.2 introuvable ou ambigu");
  return morceaux.join(`${DERNIERE_LIGNE_A1_2}\n${LIGNE_FORMATION_LONGUE_2_13}`);
}

export const CONTRAT_V2_13_MARKDOWN = avecFormationLongue(
  construireContrat2_13(CONTRAT_V2_12_MARKDOWN),
);
