/**
 * Fiches de PUBLIC des rédacteurs automatiques (derrière `CONTENU_GUIDE_CONVICTION_V1`).
 *
 * 32 publics, tous ouverts, sans ordre de priorité : TPE et PME de tous les métiers,
 * associations, fédérations, administrations, collectivités, hôpitaux, enseignement et recherche
 * publics, mais aussi les fonctions (DRH, DSI, DAF…) et les prescripteurs. Depuis le 22/12, les
 * fiches « ETI » et « grand groupe » restent en place (identifiants stables) mais ne sont plus
 * choisies par défaut : voir `public-du-job.ts`. Chaque contenu
 * parle à UN public précis, avec ses mots, et à UN secteur (cf. `sector-pain-matrix.ts`).
 *
 * Données PUBLIABLES : vouvoiement, aucun chiffre, aucun montant, aucune fiche qui ferme
 * un public. Le nom de marque s'écrit toujours « Axion-IA.com ».
 *
 * Module PUR (aucune I/O). Branché dans `prompt-augmentation.ts` derrière
 * `guideConvictionActif()` : éteint, aucune fiche n'est lue.
 */

export interface PublicCible {
  /** Identifiant stable, kebab-case ASCII. */
  readonly id: string;
  /** Libellé du public, tel qu'on le nomme dans un contenu. */
  readonly libelle: string;
  /** Ce que ce public cherche : la promesse à porter, sans résultat garanti. */
  readonly promesse: string;
  /** Les objections qu'il se fait, dans ses mots. */
  readonly objections: readonly string[];
  /** Ce qu'il ne faut jamais lui dire ou lui promettre. */
  readonly aEviter: readonly string[];
  /** Points de départ d'accroche : à ne jamais recopier deux fois. */
  readonly accroches: readonly string[];
}

export const PUBLICS: readonly PublicCible[] = [
  {
    id: "dirigeant-pme",
    libelle: "Dirigeant de PME",
    promesse:
      "Piloter au lieu de subir ; un fonctionnement plus clair ; des décisions appuyées sur des chiffres fiables ; sortir de l'opérationnel.",
    objections: [
      "Encore un consultant qui vend du vent.",
      "Mes équipes ne suivront pas.",
      "Ça me rapporte quoi ?",
      "Mes données clients ?",
      "L'IA, c'est pour les grands groupes.",
    ],
    aEviter: [
      "la menace (« vous allez être dépassé »)",
      "« transformation digitale »",
      "tout gain en heures ou en euros",
      "« l'IA remplace »",
    ],
    accroches: [
      "Où partent les heures dans votre entreprise ? On vient le voir, service par service.",
      "Piloter au lieu de subir : une journée dans vos locaux pour savoir où l'IA rapporte.",
      "Vos équipes passent leurs lundis à ressaisir. Une journée permet de voir ce qui peut changer.",
    ],
  },
  {
    id: "dirigeant-tpe",
    libelle: "Dirigeant de TPE",
    promesse:
      "Moins de soirées sur l'administratif ; ne plus être le goulot de tout ; des clients mieux suivis.",
    objections: [
      "Trop petit pour ça.",
      "Pas le temps d'apprendre.",
      "Ça coûte plus que ça ne rapporte.",
    ],
    aEviter: ["« automatisez votre entreprise »", "« c'est simple »", "les anglicismes"],
    accroches: [
      "Tout passe par vous ? Voyons ce qui peut passer sans vous.",
      "Le soir, la paperasse. Et si elle se préparait pendant la journée ?",
    ],
  },
  {
    id: "artisan",
    libelle: "Artisan",
    promesse:
      "Plus de temps sur les chantiers et avec les clients ; des devis qui partent vite ; moins d'administratif le soir.",
    objections: [
      "Je suis artisan, pas informaticien.",
      "Mes clients préfèrent le téléphone.",
      "Le prix, c'est mon métier.",
    ],
    aEviter: [
      "« digitalisation »",
      "« l'IA fera vos devis à votre place » (il veut garder la main sur le prix)",
      "« vous êtes en retard »",
    ],
    accroches: [
      "Vos devis le soir après le chantier ? On regarde ce qui peut être préparé pour vous.",
      "Le chantier le jour, les relances la nuit ? Plus forcément.",
    ],
  },
  {
    id: "commercant",
    libelle: "Commerçant",
    promesse:
      "Plus de temps en boutique avec les clients ; moins de temps sur les fiches produits, les avis, les commandes.",
    objections: ["Un robot, ça fait cheap.", "Mon logiciel de caisse suffit."],
    aEviter: ["« chatbot » en titre", "promesse de ventes en plus"],
    accroches: [
      "Les avis sans réponse, les fiches produits à écrire : préparés, vous gardez le ton de la maison.",
    ],
  },
  {
    id: "profession-liberale",
    libelle: "Profession libérale (avocat, expert-comptable, médecin, architecte, notaire, kiné…)",
    promesse:
      "Plus de temps pour le cœur du métier ; des brouillons rapides à relire ; rester dans sa déontologie.",
    objections: [
      "Secret professionnel.",
      "Si l'IA se trompe, c'est moi qui réponds.",
      "Mon Ordre l'autorise-t-il ?",
    ],
    aEviter: [
      "« l'IA rédige vos actes, consultations ou diagnostics »",
      "« pas de souci de confidentialité » sans preuve",
      "« tout le monde le fait »",
    ],
    accroches: [
      "L'IA ne signe rien à votre place. Elle prépare, vous décidez.",
      "Moins d'administratif, autant de secret professionnel.",
    ],
  },
  {
    id: "dirigeant-eti",
    libelle: "Dirigeant d'ETI (entreprise de taille intermédiaire)",
    promesse:
      "Des décisions rapides sur des chiffres justes ; savoir où partent les heures avant d'acheter brique par brique ; un point de départ concret sur un site ou un service, sans projet groupe.",
    objections: [
      "Nous avons déjà une direction informatique. → La journée la complète, elle ne remplace rien.",
      "Il nous faut un projet à l'échelle de l'entreprise. → Une journée sur un site dit où sont les heures avant de décider.",
      "Nos données ? → Rien ne part sans votre accord ; règles d'usage écrites avec vos équipes.",
      "Nos équipes sont dispersées. → Une journée par site ou par service, dans les locaux.",
    ],
    aEviter: [
      "toute promesse de déploiement à l'échelle de l'entreprise ou de prix de groupe",
      "« transformation digitale »",
      "la menace",
      "tout gain annoncé",
    ],
    accroches: [
      "Un service, une journée, un plan d'action : commencer là où c'est le plus utile.",
      "Avant un projet d'entreprise, une journée sur un site pour savoir où sont les heures.",
    ],
  },
  {
    id: "drh",
    libelle: "DRH, RH, responsable formation",
    promesse:
      "Des équipes qui montent en compétences et adoptent l'IA sans peur ; moins de tâches répétitives.",
    objections: [
      "Encore une formation IA générique.",
      "Comment je prouve que ça a servi ?",
      "Mes équipes ne vont pas s'y mettre.",
      "Et le droit (RGPD, AI Act) ?",
    ],
    aEviter: [
      "« vos salariés utilisent l'IA en cachette » dit comme une accusation",
      "« formation obligatoire »",
      "tout suivi promis après la formation",
      "« l'IA va supprimer des postes »",
    ],
    accroches: [
      "Vos équipes testent déjà l'IA chacune de leur côté. Donnons-leur des règles communes, sur leurs propres dossiers.",
      "Une formation qui part de leurs tâches, pas d'un cours général.",
    ],
  },
  {
    id: "dsi",
    libelle: "DSI, responsable informatique",
    promesse:
      "Une IA mise en place proprement, avec les outils existants, des données protégées, pas d'« IA sauvage ».",
    objections: [
      "Où vont les données ?",
      "Encore un essai jetable.",
      "Qui maintient ?",
      "Et si le modèle change ?",
    ],
    aEviter: [
      "« l'IA est sûre »",
      "« pas besoin de l'informatique »",
      "toute conformité non documentée (souveraineté, hébergement) sans pièce",
    ],
    accroches: [
      "Des règles d'usage écrites avec vos équipes, dans vos locaux, avant le moindre outil.",
    ],
  },
  {
    id: "daf",
    libelle: "DAF, directeur administratif et financier",
    promesse:
      "Un prix clair, un rapport qui explique sa méthode de calcul, une garantie sous conditions, des conditions écrites au devis et dans les conditions générales.",
    objections: [
      "Quelle méthode de calcul ?",
      "Qui répond d'une erreur ?",
      "Mon ERP le fait déjà.",
    ],
    aEviter: [
      "« l'IA fait votre comptabilité »",
      "« plus besoin de contrôle »",
      "tout gain annoncé",
    ],
    accroches: [
      "Un prix affiché, une méthode de calcul expliquée, une garantie sous conditions : un achat que vous pouvez défendre.",
    ],
  },
  {
    id: "directeur-commercial",
    libelle: "Directeur commercial",
    promesse:
      "Plus de temps en rendez-vous client ; un suivi de portefeuille qui ne dépend plus de la mémoire de chacun.",
    objections: [
      "Mes clients sentent le message automatique.",
      "Pas de messages en masse en mon nom.",
      "Mes commerciaux ne remplissent déjà pas le logiciel client.",
    ],
    aEviter: [
      "« prospection automatique »",
      "« des milliers d'e-mails »",
      "tout taux de conversion annoncé",
    ],
    accroches: [
      "Après chaque rendez-vous, le compte rendu et la relance attendent votre relecture.",
      "Vos commerciaux au contact des clients, pas devant le logiciel.",
    ],
  },
  {
    id: "elu-dgs",
    libelle: "Élu, directeur général des services (collectivité)",
    promesse:
      "Des agents soulagés des demandes répétitives ; un cadre d'usage défendable devant le conseil.",
    objections: [
      "Le service public ne se robotise pas.",
      "Où sont les données ?",
      "Et les administrés éloignés du numérique ?",
    ],
    aEviter: [
      "« remplacer des agents »",
      "toute promesse de subvention",
      "toute décision automatisée",
    ],
    accroches: [
      "Une charte d'usage de l'IA que vous pouvez présenter au conseil, écrite avec vos agents.",
      "Vos agents gardent la décision ; les courriers répétitifs se préparent.",
    ],
  },
  {
    id: "equipes",
    libelle: "Les équipes (salariés, agents)",
    promesse: "Moins de tâches ingrates, plus de travail qui a du sens.",
    objections: ["On va me remplacer.", "Je ne suis pas à l'aise avec l'informatique."],
    aEviter: ["tout discours sur la suppression de postes", "le jargon"],
    accroches: [
      "Ce que vous aimez le moins dans votre semaine, c'est souvent ce que l'IA sait le mieux reprendre.",
      "Une après-midi sur vos propres dossiers, pas un cours.",
    ],
  },
  {
    id: "responsable-marketing-communication",
    libelle: "Responsable marketing ou communication",
    promesse:
      "Plus de temps pour les idées, moins pour les déclinaisons (publications, fiches, lettres d'information).",
    objections: ["Tout le monde écrit pareil avec l'IA.", "Et le droit d'auteur ?"],
    aEviter: ["« l'IA remplace l'agence »", "toute promesse de visibilité annoncée"],
    accroches: [
      "Votre ton de marque, donné à l'outil en consigne ; les déclinaisons relues par vous.",
    ],
  },
  {
    id: "directeur-operations-production",
    libelle: "Directeur des opérations ou de production",
    promesse:
      "Moins de recherches à la main pour retrouver l'information ; des comptes rendus et des alertes qui ne dépendent plus de la mémoire de chacun.",
    objections: [
      "Mes équipes sont sur le terrain, pas devant un écran.",
      "Nos process sont trop spécifiques.",
    ],
    aEviter: ["toute décision de sécurité confiée à l'outil"],
    accroches: ["La procédure retrouvée en une question, sans appeler le bureau."],
  },
  {
    id: "responsable-qualite",
    libelle: "Responsable qualité",
    promesse: "Des documents qualité retrouvés et à jour ; des audits clients préparés plus vite.",
    objections: [
      "La qualité ne se délègue pas.",
      "L'auditeur veut des preuves, pas une boîte noire.",
    ],
    aEviter: ["« l'IA valide »", "« conforme »"],
    accroches: ["Chaque questionnaire d'audit client repart de vos documents ; vous signez."],
  },
  {
    id: "assistante-direction",
    libelle: "Assistante de direction, office manager",
    promesse:
      "Des agendas et des dossiers mieux préparés ; plus de temps pour ce qui demande du jugement.",
    objections: ["Je n'ai pas le temps d'apprendre.", "Mon poste va disparaître ?"],
    aEviter: ["toute allusion à la suppression du poste"],
    accroches: ["Les comptes rendus de réunion tapés le soir ? Dictés pendant, relus après."],
  },
  {
    id: "responsable-relation-client",
    libelle: "Responsable relation client",
    promesse:
      "Des réponses plus rapides aux questions qui reviennent ; plus de temps pour les cas difficiles.",
    objections: ["Nos clients veulent un humain.", "Un robot qui répond mal, c'est pire."],
    aEviter: [
      "« remplacez votre service client »",
      "toute promesse de satisfaction annoncée",
      "un assistant automatique qui ne dit pas qu'il en est un",
    ],
    accroches: [
      "Les questions qui reviennent ont leur réponse prête ; vos conseillers gardent les cas qui comptent.",
    ],
  },
  {
    id: "prescripteur",
    libelle:
      "Les prescripteurs (expert-comptable, banquier, conseiller de chambre de commerce ou de métiers)",
    promesse:
      "Recommander en confiance, en protégeant sa réputation : un prix affiché, une garantie sous conditions, des conditions écrites, un premier pas gratuit pour son client.",
    objections: [
      "Si ça se passe mal, c'est moi qu'on blâme.",
      "Je ne recommande pas ce que je ne connais pas.",
    ],
    aEviter: [
      "toute contrepartie évoquée devant leurs clients",
      "se prévaloir de leur recommandation",
      "parler à leur place à leurs clients",
    ],
    accroches: [
      "Un prix affiché, une journée chez votre client, des conditions écrites : vous pouvez en parler sans réserve.",
    ],
  },
  {
    id: "representants-personnel",
    libelle: "Représentants du personnel (CSE)",
    promesse:
      "Des règles d'usage écrites avec les équipes ; aucune décision sur les personnes confiée à l'outil.",
    objections: ["Surveillance des salariés.", "Suppression de postes.", "Des usages sans règles."],
    aEviter: [
      "tout engagement sur l'emploi",
      "toute affirmation sur les obligations de consultation de l'instance (à vérifier par le conseil de l'entreprise)",
    ],
    accroches: ["Des règles d'usage écrites avec les équipes, avant le moindre outil."],
  },
  {
    id: "responsable-formation",
    libelle: "Responsable formation",
    promesse:
      "Une formation qu'il peut défendre devant sa direction et devant les équipes : partie de leurs tâches, avec des usages repris le lundi suivant.",
    objections: [
      "J'ai déjà dix propositions de formation IA identiques.",
      "Comment je mesure l'effet ?",
      "Le niveau du groupe est hétérogène.",
      "Le règlement européen sur l'IA m'oblige-t-il à former tout le monde ?",
    ],
    aEviter: [
      "« formation obligatoire »",
      "« certifiante »",
      "tout suivi promis après la formation",
      "toute mesure d'effet annoncée",
    ],
    accroches: [
      "Une formation qui part des tâches de vos équipes : vous savez ce qu'elles reprennent lundi.",
      "Un programme écrit module par module, que vous pouvez montrer avant de signer.",
    ],
  },
  {
    id: "dirigeant-association",
    libelle: "Dirigeant d'association",
    promesse:
      "Moins de soirées sur les dossiers de subvention, les comptes rendus et les plannings ; plus de temps pour le projet de l'association.",
    objections: [
      "Nous n'avons pas de budget.",
      "Nos bénévoles ne sont pas à l'aise avec l'informatique.",
      "Les données de nos bénéficiaires sont sensibles.",
    ],
    aEviter: [
      "toute aide ou subvention promise pour financer la prestation",
      "« remplacer des bénévoles »",
      "tout chiffre ajouté dans un dossier de financement",
    ],
    accroches: [
      "Le même dossier de subvention chaque année : la trame se garde, vous ajoutez ce qui a changé.",
      "Le planning des bénévoles refait à chaque absence ? La proposition se prépare, vous décidez.",
    ],
  },
  {
    id: "createur-entreprise",
    libelle: "Créateur d'entreprise",
    promesse:
      "Partir avec de bonnes habitudes : ce qu'on peut confier à l'outil dès le départ, ce qu'on garde.",
    objections: [
      "Je n'ai pas encore de budget.",
      "J'ai d'autres priorités que l'IA.",
      "Je peux apprendre seul avec des vidéos.",
    ],
    aEviter: [
      "« l'IA fait votre plan d'affaires »",
      "toute promesse de clients ou de chiffre d'affaires",
      "toute aide à la création citée comme finançant la prestation",
    ],
    accroches: [
      "Vous faites tout vous-même ? Commencez par savoir ce qui peut se préparer sans vous.",
    ],
  },
  {
    id: "expert-comptable-prescripteur",
    libelle: "Expert-comptable, comme prescripteur auprès de ses clients dirigeants",
    promesse:
      "Une adresse qu'il peut donner à un client en protégeant sa réputation, et qui ne lui prend pas sa mission : prix public, garantie avec sa condition, conditions écrites, premier pas gratuit pour son client, intervention dans les locaux du client.",
    objections: [
      "Je fais déjà du conseil à mes clients.",
      "Si ça se passe mal, c'est moi qu'on blâme.",
      "Qui êtes-vous ?",
    ],
    aEviter: [
      "toute contrepartie, dite ou sous-entendue",
      "se prévaloir de la recommandation des experts-comptables",
      "parler à sa place à ses clients",
    ],
    accroches: [
      "Vos clients vous demandent par où commencer avec l'IA ? Un prix affiché, une journée chez eux, des conditions écrites.",
    ],
  },
  {
    id: "responsable-achats",
    libelle: "Responsable des achats",
    promesse:
      "Des offres comparées sur les mêmes critères, des relances fournisseurs qui partent à temps, des contrats lus avant signature.",
    objections: [
      "Nos prix fournisseurs sont confidentiels.",
      "L'outil va se tromper dans les chiffres.",
      "La négociation, c'est humain.",
    ],
    aEviter: ["« l'IA négocie pour vous »", "toute économie annoncée"],
    accroches: [
      "Trois devis, trois présentations : le tableau comparatif se prépare, vous décidez.",
    ],
  },
  {
    id: "responsable-logistique",
    libelle: "Responsable logistique, supply chain, exploitation transport",
    promesse:
      "Des tournées et des plannings prêts plus tôt, des retards et des litiges rassemblés au même endroit, des documents d'expédition contrôlés avant le départ.",
    objections: [
      "Notre logiciel de gestion d'entrepôt fait déjà ça.",
      "Sur le quai, personne n'a le temps.",
      "Une erreur de document et la marchandise est bloquée.",
    ],
    aEviter: [
      "« l'IA optimise vos tournées » avec un gain annoncé",
      "toute décision de sécurité ou de réglementation (temps de conduite, matières dangereuses) confiée à l'outil",
    ],
    accroches: [
      "Les retards de la semaine éparpillés dans dix e-mails ? Ils se rassemblent, vous traitez.",
    ],
  },
  {
    id: "juriste-conformite",
    libelle: "Juriste d'entreprise, direction juridique, responsable conformité",
    promesse:
      "Des contrats résumés avec les points sensibles signalés, une veille rassemblée, un registre RGPD tenu à jour ; plus de temps pour le conseil aux opérationnels.",
    objections: [
      "Confidentialité.",
      "Les outils inventent des jurisprudences.",
      "Je suis responsable de ce que je signe.",
    ],
    aEviter: [
      "« l'IA rédige vos contrats »",
      "« conforme »",
      "toute affirmation de conformité d'un outil à la réglementation",
    ],
    accroches: ["Chaque contrat relu sous votre propre grille : l'outil signale, vous tranchez."],
  },
  {
    id: "gerant-commerce",
    libelle: "Gérant de commerce (boutique, franchise, magasin de proximité)",
    promesse:
      "Le planning, le réassort, les avis et les opérations du magasin préparés à l'avance ; le gérant garde la main. Pour une franchise, on parle de SES tâches de magasin, jamais de remplacer les outils du réseau.",
    objections: ["Un robot, ça fait cheap.", "Les outils du réseau décident déjà de tout."],
    aEviter: ["remplacer les outils du réseau", "promesse de ventes en plus"],
    accroches: [
      "Le planning de la semaine refait chaque lundi ? La proposition est prête, vous l'ajustez.",
    ],
  },
  {
    id: "direction-grand-groupe",
    libelle:
      "Direction d'un grand groupe : direction générale, direction métier, direction de la transformation",
    promesse:
      "Savoir, service par service, où partent les heures avant d'engager un projet à l'échelle ; des règles d'usage écrites avec les équipes d'un site ; un plan d'action ; un prix affiché pour commencer.",
    objections: [
      "Nous avons déjà une direction des systèmes d'information et des programmes IA. → La journée ne remplace rien : elle donne à un service une photographie de ses tâches et des règles d'usage écrites avec lui.",
      "Il nous faut un projet à l'échelle du groupe. → Ce n'est pas ce qu'on vend ; une journée sur un site montre où sont les heures avant de décider.",
      "Nos achats sont encadrés. → C'est un devis, à prix affiché ; aucun référencement n'est promis.",
      "Nos données sont sensibles. → Rien ne part sans votre accord ; les règles d'usage s'écrivent avec vos équipes ; aucune donnée sensible dans un outil grand public.",
      "Nos salariés utilisent déjà des outils chacun de leur côté. → Ne pas l'écrire comme une accusation : donner des règles communes.",
    ],
    aEviter: [
      "toute promesse de déploiement à l'échelle du groupe, de prix de groupe ou de référencement",
      "« transformation digitale »",
      "l'argument de la menace (« vous allez être dépassé »)",
      "tout gain annoncé",
      "nommer un client, un groupe ou un secteur « déjà livré »",
    ],
    accroches: [
      "Un site, une journée, un plan d'action : commencer là où c'est le plus utile, avant le projet groupe.",
      "Vos équipes testent déjà l'IA chacune de leur côté : des règles communes, écrites avec elles, sur leurs propres dossiers.",
      "La direction métier garde la main : l'outil prépare, l'équipe valide.",
    ],
  },
  {
    id: "administration-etat",
    libelle:
      "Administration de l'État et opérateurs publics : ministère, préfecture, agence, établissement public",
    promesse:
      "Des agents soulagés des tâches répétitives de rédaction et de mise en forme ; un cadre d'usage écrit avec les agents, que le chef de service peut défendre ; la décision administrative reste toujours à l'agent.",
    objections: [
      "Les marchés publics, ce n'est pas votre cas. → C'est un sujet à part, rien n'est promis sur un appel d'offres ; la prestation se décrit au devis, à prix affiché.",
      "Nos données sont sensibles ou protégées. → Aucune donnée sensible ne va dans un outil grand public ; on travaille d'abord sur des documents non sensibles et sur vos règles ; le choix des outils et de leur hébergement reste le vôtre et celui de votre responsable de la sécurité.",
      "Souveraineté : où vont les données ? → Aucun hébergement ni aucune qualification n'est promis ; la journée n'impose aucun outil.",
      "Les agents vont-ils être remplacés ? → L'outil prépare, l'agent décide et signe ; aucune suppression de poste n'est promise ni évoquée.",
      "Notre administration a déjà une doctrine ou une charte. → On part d'elle et on l'écrit avec vos agents, sans la remplacer.",
    ],
    aEviter: [
      "« remplacer des agents »",
      "« décision automatisée »",
      "toute qualification ou conformité sans pièce (« souverain », « conforme »)",
      "présenter la prestation comme un appel d'offres, un référencement ou un accord-cadre",
      "un prix de groupe",
      "un client public nommé",
    ],
    accroches: [
      "Les notes de synthèse reprises le soir ? La trame se remplit depuis vos documents, la décision reste la vôtre.",
      "Une charte d'usage de l'IA écrite avec vos agents, avant le moindre outil.",
    ],
  },
  {
    id: "collectivite-services",
    libelle: "Collectivité : services, secrétariat de mairie, direction des services",
    promesse:
      "Une secrétaire de mairie seule ou un service de dix agents reprennent du temps sur le courrier, les comptes rendus et les dossiers répétés ; le service garde la décision et le lien avec l'usager.",
    objections: [
      "Je suis seule à la mairie, je n'ai pas le temps. → Une journée sur place, sur vos propres dossiers.",
      "Les administrés éloignés du numérique. → L'outil prépare, l'agent garde le contact.",
      "Le conseil ne validera pas. → La charte d'usage s'écrit avec les agents, vous la présentez.",
    ],
    aEviter: [
      "« remplacer des agents »",
      "promesse de subvention ou de financement",
      "« smart city »",
      "toute décision automatisée",
      "tout gain annoncé",
    ],
    accroches: [
      "La secrétaire de mairie reprend le courrier le soir ? Les réponses se préparent depuis vos modèles, vous relisez et signez.",
    ],
  },
  {
    id: "hopital-sante-public",
    libelle: "Hôpital et établissement de santé public",
    promesse:
      "Plus de temps pour les patients et les soignants ; des tâches administratives préparées ; un cadre d'usage écrit avec les équipes, qui protège le secret médical.",
    objections: [
      "Secret médical et données de santé. → Aucune donnée de santé dans un outil grand public ; la journée travaille sur des documents sans donnée de patient, selon vos règles.",
      "Une erreur peut coûter cher. → L'outil ne touche ni aux soins ni aux décisions ; le professionnel valide tout.",
      "Les soignants n'ont pas le temps. → Une journée sur place, sur leurs propres documents.",
      "Hébergement des données de santé ? → Aucun hébergement ni aucune certification n'est promis ; le choix des outils reste celui de l'établissement.",
    ],
    aEviter: [
      "« diagnostic assisté »",
      "« l'IA soigne »",
      "le dossier du patient comme exemple de tâche",
      "tout gain de temps soignant annoncé",
      "« conforme » ou « sécurisé » sans pièce",
      "l'argument de la peur",
    ],
    accroches: [
      "Les comptes rendus de réunion repris le soir ? La trame se remplit depuis vos notes, la validation reste médicale et humaine.",
    ],
  },
  {
    id: "enseignement-recherche-public",
    libelle:
      "Enseignement et recherche publics : université, école, établissement scolaire, organisme de recherche",
    promesse:
      "Plus de temps pour enseigner, accompagner et chercher ; des tâches de préparation faites plus vite ; des règles d'usage communes (étudiants, enseignants, chercheurs) écrites avec les équipes.",
    objections: [
      "Triche et intégrité académique. → Ce n'est pas le sujet de la journée : elle vise les tâches de l'établissement ; la doctrine d'usage des étudiants reste la vôtre.",
      "Propriété intellectuelle et données de recherche confidentielles. → Aucune donnée de recherche sensible dans un outil grand public ; règles écrites avec les équipes.",
      "Liberté pédagogique et académique. → L'outil prépare, l'enseignant garde le contenu.",
      "Nos étudiants en savent plus que nous. → Partir de leurs tâches, pas d'un cours général.",
    ],
    aEviter: [
      "« l'IA corrige les copies »",
      "« l'IA évalue »",
      "« détecter la triche »",
      "promesse de réussite ou de classement",
      "toute donnée personnelle d'élève ou d'étudiant comme exemple",
    ],
    accroches: [
      "Les supports de cours et les rapports d'activité : la trame se prépare depuis vos documents, la pédagogie et la science restent les vôtres.",
    ],
  },
];

const PAR_ID: ReadonlyMap<string, PublicCible> = new Map(PUBLICS.map((p) => [p.id, p]));

/** Identifiants des publics, dans l'ordre de `PUBLICS`. */
export const PUBLIC_IDS: readonly string[] = PUBLICS.map((p) => p.id);

/** Fiche d'un public, ou `undefined` si l'identifiant est inconnu. */
export function getPublic(id: string): PublicCible | undefined {
  return PAR_ID.get(id);
}

/**
 * Sérialise UNE fiche de public pour le prompt. Jamais toute la liste.
 */
export function serialiserFichePublic(p: PublicCible): string {
  return [
    `=== PUBLIC VISÉ : ${p.libelle} ===`,
    "Un seul public par contenu : parlez-lui avec ses mots, en le vouvoyant.",
    `CE QUE CE PUBLIC CHERCHE (à évoquer, jamais à promettre) : ${p.promesse}`,
    `OBJECTIONS QU'IL SE FAIT : ${p.objections.join(" · ")}`,
    `À ÉVITER AVEC LUI : ${p.aEviter.join(" ; ")}`,
    `POINTS DE DÉPART D'ACCROCHE (à ne jamais recopier) : ${p.accroches.map((a) => `« ${a} »`).join(" · ")}`,
  ].join("\n");
}
