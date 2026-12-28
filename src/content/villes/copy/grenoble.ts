// Grenoble (38185) — contenu éditorial de la ville.
//
// Règles de rédaction (gardées par `__tests__/grenoble-textes-sans-promesse.spec.ts`) :
//   - aucune promesse absolue ou invérifiable, aucun délai ni prix écrit en dur ;
//   - les organismes et entreprises nommés décrivent le tissu local, jamais des clients ;
//   - mots simples, public large : services, commerces, industrie, associations,
//     collectivités, et pas seulement les métiers d'ingénierie.

import type { VilleCopy } from "./types";

export const GRENOBLE_COPY: VilleCopy = {
  pitchFr:
    "À Grenoble, la micro-électronique, la recherche publique et l'énergie côtoient des entreprises de services, des commerces, des ateliers industriels, des associations et des collectivités. CEA-Leti, Soitec, Schneider Electric ou l'Ensimag sont cités pour situer le territoire. Axion-IA.com propose à ces organisations grenobloises de transformer leur façon de travailler avec l'IA.",
  pitchEn:
    "In Grenoble, micro-electronics, public research and energy sit alongside service firms, shops, industrial workshops, associations and local authorities. CEA-Leti, Soitec, Schneider Electric and Ensimag are named to describe the area. Axion-IA.com offers these Grenoble organisations help to change the way they work with AI.",

  servicesContext: {
    audit: {
      fr: "Audit IA à Grenoble : nous regardons avec vous les tâches de l'accueil, de la gestion, de la vente, des études ou de l'atelier, puis nous classons ce que l'IA peut prendre en charge, avec des estimations que vous pouvez vérifier.",
      en: "AI audit in Grenoble: together we look at the work done at reception, in administration, sales, design offices or the workshop, then rank what AI could take on, with estimates you can check.",
    },
    interventions: {
      fr: "Formations IA à Grenoble : dans vos locaux, à partir de vos propres dossiers, pour les équipes d'un commerce comme pour celles d'un bureau d'études ou d'une mairie. Chacun s'exerce sur son travail réel.",
      en: "AI training in Grenoble: at your premises, using your own files, for the teams of a shop as much as those of a design office or a town hall. Everyone practises on their real work.",
    },
    implementation: {
      fr: "Mise en place de l'IA à Grenoble : nous l'installons dans les logiciels que vous utilisez déjà, de la gestion des devis au suivi des dossiers, et nous montrons à vos équipes comment la contrôler.",
      en: "AI set-up in Grenoble: we install it in the software you already use, from quoting to case tracking, and show your teams how to check its work.",
    },
    unAUn: {
      fr: "Accompagnement IA individuel à Grenoble, sur devis après un échange : un spécialiste d'Axion-IA.com travaille avec vous seul, sur vos dossiers, que vous dirigiez un cabinet, un commerce, une association ou une équipe de recherche.",
      en: "Individual AI coaching in Grenoble, on quote after a conversation: an Axion-IA.com specialist works with you alone, on your files, whether you run a practice, a shop, an association or a research team.",
    },
    sitesWeb: {
      fr: "Sites web et applications en ligne avec IA pour les organisations grenobloises : vitrine d'un commerce, espace adhérents d'une association, portail technique d'un industriel ou tableau de bord relié à vos logiciels.",
      en: "AI-enabled websites and online applications for Grenoble organisations: a shop's showcase site, an association's member area, a manufacturer's technical portal or a dashboard linked to your software.",
    },
  },

  directAnswerFr:
    "Axion-IA.com est une entreprise d'intelligence artificielle qui intervient à Grenoble (38) et autour : Meylan, Échirolles, Saint-Martin-d'Hères, Inovallée. Elle s'adresse aux TPE et PME de services, de commerce ou d'industrie, aux associations, aux collectivités et aux jeunes entreprises issues de la recherche. Le premier échange est gratuit, puis un devis écrit fixe le travail avant toute signature.",
  directAnswerEn:
    "Axion-IA.com is an artificial intelligence company working in and around Grenoble (38): Meylan, Échirolles, Saint-Martin-d'Hères, Inovallée. It serves small and medium-sized service, retail and industrial businesses, associations, local authorities and young companies born of research. The first conversation is free, then a written quote sets out the work before you sign.",

  seoHook: "nano, hydrogène & sports nature",

  topSectorsNaf: [
    "Micro-nanoélectronique & semi-conducteurs",
    "R&D & Ingénierie (CEA-Leti, ESRF, ILL, Inria)",
    "Logiciel & IT (Inovallée, Naver Labs Europe)",
    "Gestion de l'énergie & Cleantech (Schneider, Tenerrdis)",
    "Industrie alpine (Poma, Petzl, téléphériques, outdoor)",
    "Enseignement supérieur & Formation (UGA, Grenoble INP, GEM)",
  ],

  distancesFr:
    "Gare de Grenoble en centre-ville (TGV direct Paris ~3h, Marseille, Lille). Lyon-Saint-Exupéry (LYS) à environ 100 km avec navette directe, aéroport Grenoble-Isère (GNB) à 40 km pour liaisons régionales. 5 lignes de tramway TAG desservant Meylan, Inovallée, Presqu'île scientifique et tous les campus.",
  distancesEn:
    "Grenoble city-centre station (direct TGV to Paris ~3h, Marseille, Lille). Lyon-Saint-Exupéry (LYS) ~100 km with direct shuttle, Grenoble-Isère airport (GNB) 40 km for regional connections. 5 TAG tram lines serving Meylan, Inovallée, the Science Peninsula and all campuses.",

  ecosystemFr:
    "La Presqu'île scientifique (GIANT) réunit notamment le CEA-Leti, l'ESRF, l'ILL, l'EMBL, le CNRS et l'université. Minalogic travaille sur le numérique et la micro-électronique, Tenerrdis sur l'énergie, et la French Tech in the Alps fédère de jeunes entreprises. Autour vivent des commerces, des cabinets, des ateliers, des associations et des communes. Ces noms décrivent le territoire : ils ne sont pas présentés comme des clients d'Axion-IA.com.",
  ecosystemEn:
    "The GIANT Science Peninsula brings together CEA-Leti, ESRF, ILL, EMBL, CNRS and the university, among others. Minalogic works on digital and micro-electronics, Tenerrdis on energy, and French Tech in the Alps brings young companies together. Around them are shops, practices, workshops, associations and town councils. These names describe the area: they are not presented as Axion-IA.com clients.",

  // === SERVICES LONG-FORM GRENOBLE ===
  // Aucun prix en dur, aucun délai chiffré, aucune mention "frais inclus".
  services: {
    audit: {
      fr: {
        hero: "Avant d'investir, sachez ce que l'IA peut changer chez vous, à Grenoble. Sur devis, après un premier échange gratuit. Nous étudions vos tâches, qu'il s'agisse de dossiers clients dans un cabinet, de commandes dans un commerce, de planning dans un atelier ou de notes techniques dans un laboratoire.",
        whyHere: [
          "L'économie grenobloise mêle recherche, industrie, énergie et services : un audit doit partir de votre métier, pas d'un modèle tout fait.",
          "Les gains visés sont concrets : de meilleures marges, des charges plus légères, plus de chiffre d'affaires et de temps disponible. Ce sont des buts à vérifier, pas des résultats acquis.",
          "Un commerce du centre-ville, un sous-traitant de la vallée du Grésivaudan, une association ou un service municipal n'ont pas les mêmes priorités : nous les classons avec vous.",
          "Les visites à Meylan, à Échirolles, sur la Presqu'île ou ailleurs dans l'agglomération sont prévues au devis, avec les réunions en visio.",
          "Vous recevez un devis écrit avant de signer, et le délai de l'audit y est précisé.",
          "Le plan d'action vous appartient : vous pouvez le réaliser en interne, avec nous ou avec un autre prestataire.",
        ],
        methodology: [
          {
            step: "Préparation",
            detail:
              "Un échange à distance pour comprendre votre organisation et délimiter l'étude. Nous convenons avec vous, avant de commencer, des données utilisées et de l'endroit où elles sont traitées.",
          },
          {
            step: "Première visite",
            detail:
              "Nous regardons comment le travail se fait réellement : les outils du quotidien, les saisies répétées, les documents qui circulent, les points qui bloquent.",
          },
          {
            step: "Entretiens avec l'équipe",
            detail:
              "De courts entretiens avec les personnes concernées, de l'accueil à la direction, pour mesurer les volumes et entendre leurs attentes.",
          },
          {
            step: "Essais sur vos exemples",
            detail:
              "Nous montrons ce que donne l'IA sur des documents de votre activité, choisis avec vous : courriers, devis, comptes rendus, fiches techniques.",
          },
          {
            step: "Restitution et plan d'action",
            detail:
              "Nous présentons à la direction les pistes classées selon leur intérêt et leur difficulté, avec un document écrit et un ordre de démarrage.",
          },
        ],
        pricing: [
          {
            sizeLabel: "TPE (< 10 collab)",
            price: "Audit IA sur devis",
            detail:
              "Pour un commerce, un cabinet, un artisan, une petite association ou une jeune entreprise de l'agglomération grenobloise.",
          },
          {
            sizeLabel: "PME (10-249 collab)",
            price: "Audit IA sur devis",
            detail:
              "Pour une PME industrielle, une société de services, un éditeur de logiciels, une fédération ou une commune : le périmètre suit vos services.",
          },
          {
            sizeLabel: "ETI (250-4 999 collab)",
            price: "Audit Stratégique ETI",
            detail: "Pour une organisation à plusieurs sites qui veut fixer une trajectoire.",
          },
          {
            sizeLabel: "Grande entreprise (5 000+ collab)",
            price: "Audit Stratégique ETI étendu",
            detail: "Pour un grand groupe qui veut des règles communes à plusieurs directions.",
          },
        ],
        faq: [
          {
            q: "Combien de temps dure un audit IA Axion-IA.com à Grenoble ?",
            a: "Relire les dossiers d'un cabinet n'a rien à voir avec étudier la production d'un atelier. La durée dépend de votre activité et du nombre de tâches à regarder ; le délai est précisé au devis, avant que vous signiez.",
          },
          {
            q: "Faut-il être une entreprise de haute technologie pour demander un audit ?",
            a: "Non. À Grenoble, l'audit s'adresse aussi bien à un commerçant, à une société de services, à une association ou à une collectivité qu'à un industriel ou à une équipe de recherche.",
          },
          {
            q: "Que deviennent nos données pendant l'audit ?",
            a: "Nous convenons avec vous, avant de commencer, des données utilisées et de l'endroit où elles sont traitées.",
          },
          {
            q: "Comment se déroule la restitution finale ?",
            a: "Nous reprenons les conclusions avec la direction, point par point, et vous remettons le document écrit. La réunion a lieu dans vos locaux ou en visio, selon ce que prévoit le devis.",
          },
          {
            q: "Sommes-nous obligés de continuer avec vous après l'audit ?",
            a: "Non. L'audit se suffit à lui-même. Si vous voulez ensuite une formation ou une mise en place, chacune fait l'objet d'un devis séparé.",
          },
          {
            q: "Faut-il déjà utiliser l'IA pour vous solliciter ?",
            a: "Non. L'audit sert justement à décider par où commencer, et à écarter les idées qui ne valent pas l'effort.",
          },
        ],
        guarantees:
          "Vous lisez avant de signer un devis écrit qui précise le périmètre, le délai et le prix. Le premier échange est gratuit. Nous convenons avec vous, avant de commencer, des données utilisées et de l'endroit où elles sont traitées.",
      },
      en: {
        hero: "AI audit in Grenoble: find out what AI could change for you before you invest. We study your tasks, whether client files in a practice, orders in a shop, scheduling in a workshop or technical notes in a laboratory. The audit is priced on quote, after a free first conversation.",
        whyHere: [
          "Grenoble's economy mixes research, industry, energy and services: an audit must start from your trade, not from a ready-made template.",
          "The aims are concrete: better margins, lighter costs, more revenue and more free time. They are goals to check, not results already obtained.",
          "A city-centre shop, a subcontractor in the Grésivaudan valley, an association or a council department have different priorities: we rank them with you.",
          "Visits to Meylan, Échirolles, the Peninsula or elsewhere in the area are set out in the quote, along with video meetings.",
          "You receive a written quote before signing, and it states how long the audit will take.",
          "The action plan is yours: carry it out in-house, with us or with another provider.",
        ],
        methodology: [
          {
            step: "Preparation",
            detail:
              "A remote conversation to understand your organisation and set the scope. Before starting, we agree with you which data is used and where it is processed.",
          },
          {
            step: "First visit",
            detail:
              "We look at how work is really done: daily tools, repeated data entry, circulating documents, sticking points.",
          },
          {
            step: "Team interviews",
            detail:
              "Short interviews with the people involved, from reception to management, to gauge volumes and hear expectations.",
          },
          {
            step: "Trials on your examples",
            detail:
              "We show what AI does with documents from your activity, chosen with you: letters, quotes, minutes, technical sheets.",
          },
          {
            step: "Read-out and action plan",
            detail:
              "We present management with options ranked by value and difficulty, in a written document with a starting order.",
          },
        ],
        pricing: [
          {
            sizeLabel: "Micro-business (< 10 staff)",
            price: "AI audit on quote",
            detail:
              "For a shop, a practice, a tradesperson, a small association or a young company in the Grenoble area.",
          },
          {
            sizeLabel: "SME (10-249 staff)",
            price: "AI audit on quote",
            detail:
              "For an industrial SME, a service company, a software publisher, a federation or a town: the scope follows your departments.",
          },
          {
            sizeLabel: "Mid-cap (250-4,999 staff)",
            price: "Mid-cap Strategic audit",
            detail: "For a multi-site organisation that wants to set a direction.",
          },
          {
            sizeLabel: "Large enterprise (5,000+ staff)",
            price: "Extended Mid-cap Strategic audit",
            detail: "For a large group that wants shared rules across several divisions.",
          },
        ],
        faq: [
          {
            q: "How long does an Axion-IA.com AI audit take in Grenoble?",
            a: "Reviewing a practice's files is nothing like studying a workshop's production. The duration depends on your activity and on the number of tasks to examine; the timeline is stated in the quote, before you sign.",
          },
          {
            q: "Do we need to be a high-tech company to ask for an audit?",
            a: "No. In Grenoble, the audit is for a shopkeeper, a service company, an association or a local authority as much as for a manufacturer or a research team.",
          },
          {
            q: "What happens to our data during the audit?",
            a: "Before starting, we agree with you which data is used and where it is processed.",
          },
          {
            q: "How does the final read-out work?",
            a: "We go through the findings with management, point by point, and hand you the written document. The meeting is held at your premises or by video, as set out in the quote.",
          },
          {
            q: "Do we have to carry on with you after the audit?",
            a: "No. The audit stands on its own. If you then want training or set-up, each has a separate quote.",
          },
          {
            q: "Do we need to use AI already?",
            a: "No. The audit is there to decide where to begin, and to drop ideas that are not worth the effort.",
          },
        ],
        guarantees:
          "Before signing you read a written quote stating the scope, timeline and price. The first conversation is free. Before starting, we agree with you which data is used and where it is processed.",
      },
    },
    interventions: {
      fr: {
        hero: "À Grenoble, vos équipes apprennent l'IA sur leur propre travail. Programme et prix écrits au devis. Elles s'adressent aux équipes d'un commerce, d'un cabinet, d'un atelier, d'un bureau d'études, d'une association ou d'une collectivité. Le format y est précisé.",
        whyHere: [
          "Les niveaux sont très variés dans l'agglomération, du salarié qui n'a jamais essayé l'IA à l'ingénieur qui s'en sert chaque jour : nous composons les groupes en conséquence.",
          "Nous venons dans vos locaux, à Grenoble, Meylan, Saint-Martin-d'Hères, Échirolles, Fontaine, Sassenage ou Crolles.",
          "La formation d'équipe convient à une structure de quelques personnes comme à un service entier d'une PME.",
          "La conférence sert à donner à tout un personnel les mêmes repères, dans une salle que vous choisissez.",
          "La séance réservée aux dirigeants permet de poser les questions de budget, d'organisation et de règles internes entre décideurs.",
          "Les exemples suivent votre secteur : énergie, logiciel, matériel de montagne, commerce, santé, vie associative ou services publics.",
        ],
        methodology: [
          {
            step: "Préparer la séance",
            detail:
              "Un échange à distance avec la direction ou les ressources humaines pour connaître les participants, leur métier et ce qu'ils voudraient ne plus faire à la main.",
          },
          {
            step: "Choisir les exemples",
            detail:
              "Vous nous proposez des documents représentatifs, sans noms de personnes. Nous convenons avec vous, avant de commencer, des données utilisées et de l'endroit où elles sont traitées.",
          },
          {
            step: "Vérifier la salle",
            detail:
              "Avant la date, nous passons en revue avec vous les postes, la projection, la connexion et les accès aux outils.",
          },
          {
            step: "La séance",
            detail:
              "Des explications courtes, des démonstrations sur vos exemples, puis des exercices où chacun manipule et vérifie les réponses obtenues.",
          },
          {
            step: "Faire le point",
            detail:
              "En fin de séance, chacun note les usages qu'il va essayer et les précautions à garder. La direction reçoit les questions restées ouvertes.",
          },
        ],
        pricing: [
          {
            sizeLabel: "TPE (< 10 collab)",
            price: "Formation collective",
            detail: "Toute l'équipe ensemble, sur les tâches qu'elle partage.",
          },
          {
            sizeLabel: "PME (10-249 collab)",
            price: "Formation collective ou Équipes",
            detail:
              "Pour tout un effectif, ou pour un service précis : accueil, vente, comptabilité, études, production.",
          },
          {
            sizeLabel: "ETI (250-4 999 collab)",
            price: "Format Conférence ou Dirigeants",
            detail: "Une conférence pour un large public, ou un temps réservé à la direction.",
          },
          {
            sizeLabel: "Grande entreprise (5 000+ collab)",
            price: "Format personnalisé multi-formats",
            detail: "Plusieurs formats combinés sur plusieurs sites, selon le devis.",
          },
        ],
        faq: [
          {
            q: "Combien de temps dure une formation Axion-IA.com à Grenoble ?",
            a: "Cela dépend du format et du niveau de départ. La durée et le calendrier sont proposés après le premier échange, puis écrits au devis.",
          },
          {
            q: "Vos formations conviennent-elles à des débutants comme à des profils techniques ?",
            a: "Oui, à condition de ne pas les mélanger sans préparation. Nous demandons le niveau de chacun à l'avance et adaptons les exercices, voire composons deux groupes.",
          },
          {
            q: "Les outils utilisés restent-ils disponibles après la séance ?",
            a: "Les comptes sont les vôtres. Certains outils sont gratuits, d'autres payants chez leur éditeur : nous vous le disons avant que vous choisissiez.",
          },
          {
            q: "Pouvez-vous adapter le contenu à notre secteur ?",
            a: "Oui. Une équipe d'un magasin de sport, d'un bureau d'études en énergie ou d'un service municipal ne travaille pas sur les mêmes exemples.",
          },
          {
            q: "Vos formations sont-elles éligibles aux fonds de formation ?",
            a: "Elles vous sont facturées directement, d'après le devis écrit que vous signez. Nous ne promettons aucune aide au financement : comptez sur le prix indiqué au devis.",
          },
          {
            q: "Que se passe-t-il en cas d'annulation ?",
            a: "L'acompte prévu au devis, dès qu'il est versé, reste acquis en cas d'annulation, quel que soit le délai (hors rétractation légale, manquement ou report à notre initiative et force majeure). Au-delà de l'acompte, rien n'est dû à plus de 15 jours ouvrés avant la date ; entre 8 et 15 jours ouvrés, 50 % du prix HT restent dus, et 100 % à moins de 8 jours ouvrés (jamais moins que l'acompte). La session est reportable une fois sans frais, dans les 3 mois.",
          },
        ],
        guarantees:
          "La date, le programme et le prix figurent dans le devis écrit que vous validez. Le premier échange est gratuit. Les exemples sont préparés à partir de votre activité, avec les données que nous aurons convenues ensemble.",
      },
      en: {
        hero: "AI training in Grenoble, learning on your own work. It is for the teams of a shop, a practice, a workshop, a design office, an association or a local authority. The format, programme and price are written in the quote.",
        whyHere: [
          "Levels vary widely across the area, from staff who have never tried AI to engineers who use it daily: we make up the groups accordingly.",
          "We come to your premises, in Grenoble, Meylan, Saint-Martin-d'Hères, Échirolles, Fontaine, Sassenage or Crolles.",
          "Team training suits an organisation of a few people as well as a whole SME department.",
          "The talk gives all staff the same bearings, in a room you choose.",
          "The executive session lets decision-makers discuss budget, organisation and internal rules among themselves.",
          "Examples follow your sector: energy, software, mountain equipment, retail, health, voluntary sector or public services.",
        ],
        methodology: [
          {
            step: "Preparing the session",
            detail:
              "A remote conversation with management or HR to learn who attends, what they do and what they would like to stop doing by hand.",
          },
          {
            step: "Choosing examples",
            detail:
              "You suggest representative documents, without people's names. Before starting, we agree with you which data is used and where it is processed.",
          },
          {
            step: "Checking the room",
            detail:
              "Before the date, we go through computers, projection, connection and tool access with you.",
          },
          {
            step: "The session",
            detail:
              "Short explanations, demonstrations on your examples, then exercises where everyone tries the tools and checks the answers.",
          },
          {
            step: "Wrap-up",
            detail:
              "At the end, each person notes the uses they will try and the precautions to keep. Management receives the open questions.",
          },
        ],
        pricing: [
          {
            sizeLabel: "Micro-business (< 10 staff)",
            price: "Group format",
            detail: "The whole team together, on the tasks it shares.",
          },
          {
            sizeLabel: "SME (10-249 staff)",
            price: "Group or Teams format",
            detail:
              "For the whole workforce, or one department: reception, sales, accounts, design, production.",
          },
          {
            sizeLabel: "Mid-cap (250-4,999 staff)",
            price: "Talk or Executives format",
            detail: "A talk for a large audience, or time reserved for management.",
          },
          {
            sizeLabel: "Large enterprise (5,000+ staff)",
            price: "Custom multi-format program",
            detail: "Several formats combined across sites, as set out in the quote.",
          },
        ],
        faq: [
          {
            q: "How long does an Axion-IA.com training session in Grenoble last?",
            a: "It depends on the format and starting level. Duration and dates are proposed after the first conversation, then written in the quote.",
          },
          {
            q: "Does your training suit beginners as well as technical profiles?",
            a: "Yes, provided they are not mixed without preparation. We ask each person's level in advance and adapt the exercises, or make two groups.",
          },
          {
            q: "Are the tools still available after the session?",
            a: "The accounts are yours. Some tools are free, others paid to their publisher: we tell you before you choose.",
          },
          {
            q: "Can you adapt the content to our sector?",
            a: "Yes. A sports shop team, an energy design office and a council department do not work on the same examples.",
          },
          {
            q: "Are your sessions eligible for training funds?",
            a: "They are invoiced directly to you, according to the written quote you sign. We promise no funding support: plan on the price shown in the quote.",
          },
          {
            q: "What happens with a cancellation?",
            a: "The deposit set in the quote, once paid, is kept in the event of cancellation, whatever the notice (except statutory withdrawal and cancellation on our side). Beyond the deposit, nothing more is due more than 15 working days before the date; between 8 and 15 working days, 50% of the price excl. VAT is due, and 100% under 8 working days (never less than the deposit). The session can be rescheduled once free of charge, within 3 months.",
          },
        ],
        guarantees:
          "Date, programme and price appear in the written quote you approve. The first conversation is free. Examples are prepared from your activity, with the data we have agreed together.",
      },
    },
    implementation: {
      fr: {
        hero: "À Grenoble, l'IA s'installe dans les outils que vous avez déjà. Sur devis, après un échange. Devis préparés, documents classés, demandes triées, informations retrouvées : nous installons, testons avec vous et montrons comment contrôler.",
        whyHere: [
          "Une PME d'électronique, une entreprise de dépannage, une librairie ou une intercommunalité n'automatisent pas les mêmes choses : nous partons de vos tâches répétées.",
          "Le démarrage réunit la direction, les utilisateurs et la personne qui gère votre informatique, pour décider des accès et des connexions.",
          "Entre les visites, nous avançons à distance et vous montrons régulièrement ce qui fonctionne et ce qui reste à corriger.",
          "Avant la mise en service, vos équipes essaient l'installation sur des cas réels et disent ce qui ne convient pas.",
          "Les personnes que vous désignez apprennent à s'en servir, à la surveiller et à signaler les erreurs.",
          "Exemples possibles : préparation de réponses aux demandes courantes, lecture de bons de commande, comptes rendus de réunion, recherche dans vos procédures.",
        ],
        methodology: [
          {
            step: "Cadrage",
            detail:
              "Nous décrivons avec vous la tâche visée, vos logiciels et les contrôles attendus. Nous convenons avant de commencer des données utilisées et de l'endroit où elles sont traitées. Le tout est repris dans le devis écrit.",
          },
          {
            step: "Première version",
            detail:
              "Nous ouvrons les accès nécessaires et construisons une première version simple, que votre équipe essaie et commente.",
          },
          {
            step: "Ajustements",
            detail:
              "Nous corrigeons et complétons à partir de vos retours, en testant sur des volumes proches de ceux de votre activité.",
          },
          {
            step: "Mise en service et prise en main",
            detail:
              "Vous validez le fonctionnement, les utilisateurs sont formés et un mode d'emploi écrit vous est remis, avec ce qu'il faut surveiller.",
          },
        ],
        pricing: [
          {
            sizeLabel: "TPE (< 10 collab)",
            price: "Pilote IA",
            detail: "Une seule tâche bien choisie, pour juger sur pièces avant d'aller plus loin.",
          },
          {
            sizeLabel: "PME (10-249 collab)",
            price: "Mission PME",
            detail:
              "Plusieurs tâches reliées à vos logiciels de gestion, avec des référents formés dans les services concernés.",
          },
          {
            sizeLabel: "ETI (250-4 999 collab)",
            price: "Mission ETI",
            detail: "Un déploiement sur plusieurs services, avec des règles communes.",
          },
          {
            sizeLabel: "Grande entreprise (5 000+ collab)",
            price: "Grand programme multi-déploiement",
            detail: "Des déploiements successifs, chacun cadré par son propre devis.",
          },
        ],
        faq: [
          {
            q: "Combien de temps prend une mise en place de l'IA à Grenoble ?",
            a: "Relier une boîte de messagerie à un modèle de réponse et connecter un logiciel de production ne demandent pas le même travail. Le délai est précisé au devis.",
          },
          {
            q: "Comment le prix est-il fixé ?",
            a: "Vous recevez un devis écrit qui décrit ce qui sera livré. Si vous demandez autre chose en cours de route, nous en parlons et l'écrivons avant de le faire.",
          },
          {
            q: "Qui s'occupe de la solution après la mission ?",
            a: "Les personnes formées chez vous, avec le mode d'emploi remis. Un suivi par nos soins peut être proposé à part, sans obligation.",
          },
          {
            q: "Où nos données sont-elles traitées ?",
            a: "Nous convenons avec vous, avant de commencer, des données utilisées et de l'endroit où elles sont traitées.",
          },
          {
            q: "Quels modèles d'IA utilisez-vous ?",
            a: "Nous choisissons selon la tâche, le coût et vos contraintes, parmi des modèles du marché, ouverts ou proposés par des éditeurs. Le choix vous est expliqué et figure au devis.",
          },
          {
            q: "Et si l'IA se trompe ?",
            a: "Elle peut se tromper. Nous prévoyons avec vous ce qui doit être relu par une personne avant d'être envoyé ou enregistré, surtout pour les montants, les contrats et les informations techniques.",
          },
        ],
        guarantees:
          "Un devis écrit décrit avant signature ce qui sera livré, le délai et le prix. Le premier échange est gratuit. Les décisions sensibles restent entre les mains de vos équipes.",
      },
      en: {
        hero: "AI set-up in Grenoble, inside the tools you already have. Quotes drafted, documents filed, requests sorted, information found: we install it, test it with you and show you how to check it. On quote, after a conversation.",
        whyHere: [
          "An electronics SME, a repair firm, a bookshop or a group of councils do not automate the same things: we start from your repeated tasks.",
          "The start brings together management, users and whoever looks after your IT, to decide on access and connections.",
          "Between visits, we work remotely and regularly show you what works and what still needs fixing.",
          "Before going into service, your teams try the set-up on real cases and say what does not suit them.",
          "The people you name learn to use it, watch over it and report errors.",
          "Possible examples: drafting replies to common requests, reading purchase orders, meeting minutes, searching your procedures.",
        ],
        methodology: [
          {
            step: "Scoping",
            detail:
              "We describe the target task, your software and the checks required. Before starting, we agree which data is used and where it is processed. All of this goes into the written quote.",
          },
          {
            step: "First version",
            detail:
              "We open the access needed and make a first simple version that your team tries and comments on.",
          },
          {
            step: "Adjustments",
            detail:
              "We correct and complete it from your feedback, testing on volumes close to those of your activity.",
          },
          {
            step: "Go-live and handover",
            detail:
              "You approve how it works, users are trained and you receive written instructions, including what to watch.",
          },
        ],
        pricing: [
          {
            sizeLabel: "Micro-business (< 10 staff)",
            price: "Pilote IA",
            detail: "One well-chosen task, so you can judge on evidence before going further.",
          },
          {
            sizeLabel: "SME (10-249 staff)",
            price: "SME mission",
            detail:
              "Several tasks linked to your management software, with trained leads in the departments concerned.",
          },
          {
            sizeLabel: "Mid-cap (250-4,999 staff)",
            price: "Mid-cap mission",
            detail: "A roll-out across several departments, with shared rules.",
          },
          {
            sizeLabel: "Large enterprise (5,000+ staff)",
            price: "Multi-deployment large program",
            detail: "Successive roll-outs, each framed by its own quote.",
          },
        ],
        faq: [
          {
            q: "How long does an AI set-up take in Grenoble?",
            a: "Linking a mailbox to reply templates and connecting production software are not the same work. The timeline is stated in the quote.",
          },
          {
            q: "How is the price set?",
            a: "You receive a written quote describing what will be delivered. If you ask for something else along the way, we discuss it and write it down before doing it.",
          },
          {
            q: "Who looks after the solution after the mission?",
            a: "The people trained in your organisation, with the written instructions. Follow-up by us can be offered separately, with no obligation.",
          },
          {
            q: "Where is our data processed?",
            a: "Before starting, we agree with you which data is used and where it is processed.",
          },
          {
            q: "Which AI models do you use?",
            a: "We choose by task, cost and your constraints, among market models, open or offered by publishers. The choice is explained and written in the quote.",
          },
          {
            q: "What if the AI gets it wrong?",
            a: "It can. We plan with you what a person must read before it is sent or recorded, especially amounts, contracts and technical information.",
          },
        ],
        guarantees:
          "A written quote describes, before you sign, what will be delivered, the timeline and the price. The first conversation is free. Sensitive decisions stay with your teams.",
      },
    },

    unAUn: {
      fr: {
        hero: "À Grenoble, apprenez l'IA à votre rythme, sur vos propres dossiers. Sur devis, après un échange. Dirigeant de commerce, responsable d'association, élu, profession libérale, ingénieur ou chercheur : un spécialiste d'Axion-IA.com travaille avec vous seul.",
        whyHere: [
          "Certains préfèrent apprendre sans le regard d'une équipe : la séance suit vos questions et votre niveau, quel qu'il soit.",
          "Vos sujets peuvent être réservés, comme un projet de recrutement, une stratégie commerciale ou des travaux de recherche : ils sont traités en tête à tête.",
          "Un responsable qui doit fixer des règles d'usage pour son équipe peut les préparer avec nous avant d'en parler.",
          "Le rendez-vous se fixe selon votre agenda, sans attendre qu'un groupe soit constitué.",
          "Les fondateurs de jeunes entreprises, nombreux dans l'agglomération, ont souvent des besoins qui n'entrent pas dans un programme commun.",
          "Vous repartez avec des usages essayés sur vos propres tâches et une liste de ceux à poursuivre.",
        ],
        methodology: [
          {
            step: "Faire connaissance",
            detail:
              "Un entretien pour comprendre votre métier, votre niveau, vos priorités et les sujets sensibles.",
          },
          {
            step: "Préparation",
            detail:
              "Le spécialiste prépare des exercices à partir de vos exemples. Nous convenons avec vous, avant de commencer, des données utilisées et de l'endroit où elles sont traitées.",
          },
          {
            step: "Séance en tête à tête",
            detail:
              "Dans vos locaux ou ailleurs dans l'agglomération, vous manipulez vous-même les outils, avec des explications au fil des besoins.",
          },
          {
            step: "Travail sur vos documents",
            detail:
              "Courriers, tableaux, présentations, notes techniques ou délibérations : nous reprenons ce qui vous occupe réellement.",
          },
          {
            step: "Plan personnel",
            detail:
              "Vous recevez une courte liste : quoi essayer d'abord, quoi vérifier à chaque fois et comment continuer seul.",
          },
        ],
        pricing: [
          {
            sizeLabel: "TPE",
            price: "Sur devis",
            detail:
              "Pour un dirigeant, un artisan, un commerçant ou un indépendant de l'agglomération.",
          },
          {
            sizeLabel: "PME",
            price: "Sur devis",
            detail:
              "Pour un membre de la direction ou un responsable de service qui a ses propres sujets.",
          },
          {
            sizeLabel: "ETI",
            price: "Sur devis",
            detail:
              "Pour un directeur ou un responsable qui prépare des choix pour plusieurs équipes.",
          },
          {
            sizeLabel: "Grande entreprise",
            price: "Sur devis",
            detail: "Pour un cadre dirigeant ou un expert qui veut avancer à part.",
          },
        ],
        faq: [
          {
            q: "Qu'est-ce que l'accompagnement IA individuel Axion-IA.com à Grenoble ?",
            a: "Une ou plusieurs séances réservées à une seule personne, avec un spécialiste d'Axion-IA.com, sur ses propres tâches. Le contenu et le prix sont écrits au devis après un premier échange gratuit.",
          },
          {
            q: "Est-ce réservé aux ingénieurs et aux chercheurs ?",
            a: "Non. Un libraire, une directrice d'association, un élu ou un avocat y ont autant leur place qu'un responsable de recherche.",
          },
          {
            q: "Que deviennent les documents que je vous montre ?",
            a: "Nous convenons avec vous, avant de commencer, des données utilisées et de l'endroit où elles sont traitées.",
          },
          {
            q: "Faut-il déjà utiliser des outils d'IA ?",
            a: "Non. La séance part de là où vous êtes, que vous découvriez ou que vous vouliez aller plus loin.",
          },
          {
            q: "Peut-on prévoir plusieurs accompagnements individuels dans la même organisation ?",
            a: "Oui, par exemple pour les membres d'une direction aux métiers différents. Chaque séance est préparée à part et le devis en précise le nombre.",
          },
        ],
        guarantees:
          "La séance est préparée pour vous seul. Son contenu et son prix sont écrits au devis, après un premier échange gratuit. Les comptes utilisés sont les vôtres.",
      },
      en: {
        hero: "Individual AI coaching in Grenoble, at your own pace. Shop owner, association manager, elected official, professional, engineer or researcher: an Axion-IA.com specialist works with you alone, on your files. On quote, after a conversation.",
        whyHere: [
          "Some people prefer to learn without a team watching: the session follows your questions and your level, whatever it is.",
          "Your subjects may be private, such as a hiring plan, a sales strategy or research work: they are handled one to one.",
          "A manager who has to set usage rules for a team can prepare them with us before raising them.",
          "The appointment follows your diary, without waiting for a group to form.",
          "Founders of young companies, common in the area, often have needs that do not fit a shared programme.",
          "You leave with uses tried on your own tasks and a list of those to pursue.",
        ],
        methodology: [
          {
            step: "Getting to know you",
            detail: "A conversation about your job, level, priorities and sensitive subjects.",
          },
          {
            step: "Preparation",
            detail:
              "The specialist prepares exercises from your examples. Before starting, we agree with you which data is used and where it is processed.",
          },
          {
            step: "One-to-one session",
            detail:
              "At your premises or elsewhere in the area, you use the tools yourself, with explanations as needed.",
          },
          {
            step: "Work on your documents",
            detail:
              "Letters, spreadsheets, presentations, technical notes or council papers: we take what really occupies you.",
          },
          {
            step: "Personal plan",
            detail:
              "You receive a short list: what to try first, what to check every time and how to carry on alone.",
          },
        ],
        pricing: [
          {
            sizeLabel: "Micro-business",
            price: "On request",
            detail:
              "For an owner, tradesperson, shopkeeper or self-employed professional in the area.",
          },
          {
            sizeLabel: "SME",
            price: "On request",
            detail: "For a member of management or a department head with their own subjects.",
          },
          {
            sizeLabel: "Mid-cap",
            price: "On request",
            detail: "For a director or manager preparing choices for several teams.",
          },
          {
            sizeLabel: "Large enterprise",
            price: "On request",
            detail: "For a senior executive or expert who wants to progress separately.",
          },
        ],
        faq: [
          {
            q: "What is Axion-IA.com's individual AI coaching in Grenoble?",
            a: "One or more sessions reserved for a single person, with an Axion-IA.com specialist, on their own tasks. Content and price are written in the quote after a free first conversation.",
          },
          {
            q: "Is it only for engineers and researchers?",
            a: "No. A bookseller, an association director, an elected official or a lawyer belong there as much as a research manager.",
          },
          {
            q: "What happens to the documents I show you?",
            a: "Before starting, we agree with you which data is used and where it is processed.",
          },
          {
            q: "Do I need to use AI tools already?",
            a: "No. The session starts where you are, whether you are discovering or want to go further.",
          },
          {
            q: "Can several people in one organisation have individual coaching?",
            a: "Yes, for instance members of a management team with different jobs. Each session is prepared separately and the quote states how many.",
          },
        ],
        guarantees:
          "The session is prepared for you alone. Content and price are written in the quote, after a free first conversation. The accounts used are yours.",
      },
    },
    sitesWeb: {
      fr: {
        hero: "À Grenoble, nous créons ou améliorons des sites et applications avec IA. Sur devis écrit, après un échange. Assistant qui répond à partir de vos contenus, recherche dans un catalogue, formulaires qui préparent le travail.",
        whyHere: [
          "Un commerce, un office de tourisme de vallée, un fabricant d'équipements de montagne ou une association sportive n'attendent pas la même chose de leur site.",
          "Nous concevons aussi les pages, les parcours et la présentation, pas seulement la partie IA.",
          "Un site existant peut souvent être complété sans être refait ; nous le vérifions avant de le proposer.",
          "Pour un industriel ou une équipe de recherche, un portail peut aider à retrouver une notice ou une fiche dans une documentation fournie.",
        ],
        methodology: [
          {
            step: "Cadrage",
            detail:
              "Nous précisons vos objectifs, vos visiteurs, vos contenus et l'outil qui fait tourner le site. Vous recevez ensuite un devis écrit, délai précisé au devis.",
          },
          {
            step: "Maquettes",
            detail:
              "Vous voyez les pages principales à vos couleurs et les essayez avant que la réalisation commence.",
          },
          {
            step: "Réalisation par étapes",
            detail:
              "Nous ajoutons les fonctions prévues une à une et vous les montrons au fur et à mesure.",
          },
          {
            step: "Contrôles et mise en ligne",
            detail:
              "Nous vérifions le fonctionnement, la vitesse d'affichage, la lisibilité et le référencement, puis nous choisissons avec vous le moment de la mise en ligne.",
          },
          {
            step: "Remise",
            detail:
              "Nous vous remettons les accès, les contenus et un mode d'emploi. Le devis précise ce qui vous appartient.",
          },
        ],
        pricing: [
          {
            sizeLabel: "TPE",
            price: "Brique IA greffée",
            detail:
              "Une fonction ajoutée à votre site actuel : réponses aux questions courantes ou recherche dans vos produits.",
          },
          {
            sizeLabel: "PME",
            price: "Site / application sur mesure",
            detail:
              "Création ou refonte d'un site, d'un espace clients ou d'un espace adhérents, avec les fonctions d'IA utiles.",
          },
          {
            sizeLabel: "ETI",
            price: "Plateforme SaaS IA-native",
            detail: "Une application en ligne propre à votre métier, reliée à vos logiciels.",
          },
          {
            sizeLabel: "Grande entreprise",
            price: "Programme produit",
            detail: "Plusieurs applications livrées par lots, chacun avec son devis.",
          },
        ],
        faq: [
          {
            q: "Faites-vous aussi la conception et le graphisme ?",
            a: "Oui : arborescence, maquettes, textes d'aide et présentation, avec ou sans fonction d'IA.",
          },
          {
            q: "Travaillez-vous pour des structures qui ne sont pas dans la technologie ?",
            a: "Oui. Commerces, sociétés de services, associations et collectivités de l'agglomération grenobloise sont concernés au même titre que les industriels.",
          },
          {
            q: "Peut-on améliorer un site sans le refaire ?",
            a: "Souvent, si l'outil actuel permet d'y relier une fonction. Nous le vérifions avant d'écrire le devis et nous vous disons si une refonte serait préférable.",
          },
          {
            q: "Le prix est-il connu à l'avance ?",
            a: "Vous recevez un devis écrit avant de signer. Une demande ajoutée ensuite est chiffrée et acceptée par vous avant d'être réalisée.",
          },
          {
            q: "Avec quelles technologies travaillez-vous ?",
            a: "Notamment les outils courants de sites et de boutiques en ligne, comme WordPress, Shopify ou PrestaShop, ou un développement sur mesure. Nous vérifions d'abord ce que permet votre installation.",
          },
        ],
        guarantees:
          "Le devis écrit précise, avant signature, les fonctions, le délai, le prix et ce qui vous appartient. Le premier échange est gratuit. Pour les données, nous convenons avec vous, avant de commencer, des données utilisées et de l'endroit où elles sont traitées.",
      },
      en: {
        hero: "AI-enabled websites and web applications in Grenoble, new or improved. An assistant answering from your content, catalogue search, forms that prepare the work: on written quote, after a conversation.",
        whyHere: [
          "A shop, a valley tourist office, a mountain equipment maker and a sports association do not expect the same things from their site.",
          "We also design the pages, journeys and presentation, not only the AI part.",
          "An existing site can often be extended without being remade; we check before proposing it.",
          "For a manufacturer or research team, a portal can help find a manual or data sheet within extensive documentation.",
        ],
        methodology: [
          {
            step: "Scoping",
            detail:
              "We clarify your aims, visitors, content and the tool running the site. You then receive a written quote with the timeline.",
          },
          {
            step: "Mock-ups",
            detail: "You see the main pages in your colours and try them before production starts.",
          },
          {
            step: "Production in stages",
            detail: "We add the planned functions one by one and show them to you as we go.",
          },
          {
            step: "Checks and go-live",
            detail:
              "We check how it works, loading speed, readability and search visibility, then choose the go-live moment with you.",
          },
          {
            step: "Handover",
            detail:
              "We hand over access, content and instructions. The quote states what belongs to you.",
          },
        ],
        pricing: [
          {
            sizeLabel: "Micro-business",
            price: "Grafted AI brick",
            detail:
              "One function added to your current site: answers to common questions or product search.",
          },
          {
            sizeLabel: "SME",
            price: "Bespoke site / app",
            detail:
              "A new or remade site, client area or member area, with the useful AI functions.",
          },
          {
            sizeLabel: "Mid-cap",
            price: "AI-native SaaS platform",
            detail: "An online application specific to your trade, linked to your software.",
          },
          {
            sizeLabel: "Large enterprise",
            price: "Product programme",
            detail: "Several applications delivered in batches, each with its own quote.",
          },
        ],
        faq: [
          {
            q: "Do you also handle design?",
            a: "Yes: site structure, mock-ups, help texts and presentation, with or without an AI function.",
          },
          {
            q: "Do you work for organisations outside technology?",
            a: "Yes. Shops, service companies, associations and local authorities in the Grenoble area are concerned as much as manufacturers.",
          },
          {
            q: "Can a site be improved without remaking it?",
            a: "Often, if the current tool allows a function to be connected. We check before writing the quote and tell you if a remake would be better.",
          },
          {
            q: "Is the price known in advance?",
            a: "You receive a written quote before signing. Anything added later is priced and accepted by you before it is done.",
          },
          {
            q: "Which technologies do you work with?",
            a: "Among others, common website and online shop tools such as WordPress, Shopify or PrestaShop, or bespoke development. We first check what your installation allows.",
          },
        ],
        guarantees:
          "The written quote states, before you sign, the functions, timeline, price and what belongs to you. The first conversation is free. Before starting, we agree with you which data is used and where it is processed.",
      },
    },
  },

  faqGeolocalisee: [
    {
      q: "Combien coûte un audit IA à Grenoble avec Axion-IA.com ?",
      a: "L'audit IA approfondi est sur devis, après un échange. Le montant dépend du nombre de services et de tâches étudiés ; il est écrit au devis avant que vous signiez.",
    },
    {
      q: "Axion-IA.com s'adresse-t-elle seulement aux entreprises de technologie de Grenoble ?",
      a: "Non. Les commerces, les sociétés de services, les industriels, les associations, les fédérations et les collectivités sont concernés, comme les jeunes entreprises issues de la recherche.",
    },
    {
      q: "Pouvez-vous venir à Inovallée, sur la Presqu'île scientifique ou dans les communes voisines ?",
      a: "Oui. Les visites à Grenoble, Meylan, Montbonnot, Échirolles ou Crolles sont prévues au devis, avec la part du travail menée en visio.",
    },
    {
      q: "Les noms cités sur cette page sont-ils vos clients ?",
      a: "Non. Les entreprises et laboratoires nommés ici servent à décrire le territoire grenoblois. Demandez-nous, au premier échange, ce que nous pouvons vous montrer.",
    },
    {
      q: "Qu'apporte Axion-IA.com à une PME grenobloise ?",
      a: "Un travail tourné vers vos résultats : marges, charges, chiffre d'affaires, temps disponible et rentabilité. Ce sont les buts visés, que nous traduisons en tâches précises à tester chez vous.",
    },
    {
      q: "Les interventions se font-elles sur place ou en visio ?",
      a: "Les formations se tiennent de préférence dans vos locaux. Une partie d'un audit ou d'une mise en place peut se mener en visio : le devis l'indique.",
    },
  ],
};
