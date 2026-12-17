/**
 * Surcouche de contenu « contenu-2027 » des pages Secteurs v2027 (PC-D14) : lue SEULEMENT par les nouveaux corps,
 * donc invisible avant la bascule. Source : maquettes 27-secteurs (outils/donnees.py, 16/12/2026), relues selon le
 * registre des faits : aucun chiffre de la matrice, jamais le trio en série, « l'IA prépare, vous validez ».
 * Les slugs, libellés et textes SEO de l'ancienne page (`sectors.ts`, `sectors-seo.ts`) ne sont PAS modifiés ;
 * le test d'écart vérifie que les dix slugs et libellés restent ceux de `CLIENT_SECTORS`.
 */
import type { ClientSectorSlug } from "@/content/sectors";

export interface Tache2027 {
  readonly icone: string;
  readonly titre: string;
  readonly avant: string;
  readonly apres: string;
}

export interface Secteur2027 {
  readonly slug: ClientSectorSlug;
  readonly label: string;
  readonly pic: string;
  readonly teinte: string;
  readonly exemple: string;
  readonly h1: string;
  readonly titreMeta: string;
  readonly descriptionMeta: string;
  readonly reponse: string;
  /** Cinq tâches variées, jamais le trio (registre : banque d'exemples). */
  readonly taches: readonly Tache2027[];
  readonly avant: string;
  readonly apres: string;
  readonly lexique: readonly string[];
  /** Trois questions propres au secteur (FAQPage = texte visible). */
  readonly faq: readonly { readonly q: string; readonly r: string }[];
  readonly alt: string;
  readonly credit: { readonly nom: string; readonly href: string };
}

export const SECTEURS_2027: readonly Secteur2027[] = [
  {
    slug: "comptabilite_finance",
    label: "Comptabilité & finance",
    pic: "p-chart",
    teinte: "safran2",
    exemple: "Rapprochement bancaire",
    h1: "L’IA pour les experts-comptables : moins de saisie, plus de conseil",
    titreMeta: "IA pour experts-comptables et DAF · Axion-IA.com",
    descriptionMeta:
      "Pièces, rapprochements, veille fiscale : l’IA prépare, vos collaborateurs contrôlent. Pour experts-comptables, cabinets et directions financières.",
    reponse:
      "Chez un expert-comptable, beaucoup de temps part à saisir et à vérifier des données entre plusieurs outils. L’IA prépare ces tâches ; vos collaborateurs contrôlent et gardent plus de temps pour conseiller.",
    taches: [
      {
        icone: "p-doc",
        titre: "Pièces manquantes",
        avant: "Un e-mail par client",
        apres: "Relances préparées par dossier",
      },
      {
        icone: "p-doc",
        titre: "Saisie des factures",
        avant: "Ressaisie à la main",
        apres: "Pré-saisie lue sur la pièce, à contrôler",
      },
      {
        icone: "p-doc",
        titre: "Rapprochement bancaire",
        avant: "Pointage ligne à ligne",
        apres: "Appariements proposés, à valider",
      },
      {
        icone: "p-loupe",
        titre: "Veille fiscale et sociale",
        avant: "Abonnements jamais lus",
        apres: "Résumé par type de client",
      },
      {
        icone: "p-cal",
        titre: "Planning de clôture",
        avant: "Un tableur à refaire",
        apres: "Proposition équilibrée à ajuster",
      },
    ],
    avant: "Chaque ligne bancaire pointée à la main.",
    apres: "L’IA propose les appariements. Vous validez.",
    lexique: [
      "rapprochement bancaire",
      "lettrage",
      "liasse fiscale",
      "FEC",
      "pièces justificatives",
      "clôture mensuelle",
      "TVA déductible",
      "lettre de mission",
    ],
    faq: [
      {
        q: "Vos clients envoient leurs pièces dans tous les formats : l’IA peut-elle suivre ?",
        r: "C’est ce que la Journée IA examine : quels formats se lisent déjà bien, lesquels demandent un contrôle, et par lesquels commencer.",
      },
      {
        q: "Qui reste responsable des écritures ?",
        r: "Vous. L’IA prépare, votre collaborateur relit et valide. Rien n’est enregistré sans vous.",
      },
      {
        q: "Faut-il changer de logiciel comptable ?",
        r: "Non. La Journée IA part des outils que vous utilisez déjà et indique ce qui peut s’y brancher simplement, sans changer vos habitudes de travail.",
      },
    ],
    alt: "Mains sur un carnet à spirale près d’un ordinateur portable, lunettes posées sur un bureau clair",
    credit: {
      nom: "Marissa Grootes",
      href: "https://unsplash.com/@marissacristina?utm_source=axion-ia&utm_medium=referral",
    },
  },
  {
    slug: "btp_immobilier",
    label: "BTP & immobilier",
    pic: "p-hat",
    teinte: "peche",
    exemple: "Planning des chantiers",
    h1: "L’IA pour le BTP et l’immobilier : moins de papier, plus de chantier",
    titreMeta: "IA pour le BTP et l’immobilier · Axion-IA.com",
    descriptionMeta:
      "Planning de chantier, appels d’offres, attestations, photos : l’IA prépare, vous décidez. Pour entreprises du BTP et acteurs de l’immobilier.",
    reponse:
      "Dans le bâtiment et l’immobilier, les plannings, les pièces d’appel d’offres et les informations de chantier changent sans cesse. L’IA prépare ces documents à partir de vos propres données ; vous relisez et vous décidez.",
    taches: [
      {
        icone: "p-cal",
        titre: "Planning des chantiers",
        avant: "Refait à chaque aléa",
        apres: "Proposition à arbitrer",
      },
      {
        icone: "p-doc",
        titre: "Mémoire technique",
        avant: "Les mêmes pièces recomposées",
        apres: "Trame depuis vos références",
      },
      {
        icone: "p-bell",
        titre: "Attestations et assurances",
        avant: "Relevés à la main",
        apres: "Alertes avant l’échéance",
      },
      {
        icone: "p-photo",
        titre: "Photos de chantier",
        avant: "Dispersées dans les téléphones",
        apres: "Classées par chantier, réserves listées",
      },
      {
        icone: "p-mail",
        titre: "Demandes reçues du site",
        avant: "Appels hors cible",
        apres: "Questions posées avant le rappel",
      },
    ],
    avant: "Le planning refait à chaque aléa de chantier.",
    apres: "L’IA propose un nouveau planning. Vous arbitrez.",
    lexique: [
      "appel d'offres",
      "CCTP",
      "DPGF",
      "maître d'ouvrage",
      "conducteur de travaux",
      "situation de travaux",
      "réception de chantier",
      "réserves",
    ],
    faq: [
      {
        q: "Mes données de chantier sont-elles protégées ?",
        r: "Vos données restent les vôtres. La Journée IA vérifie avec vous ce qui peut être confié à un outil, et ce qui doit rester chez vous.",
      },
      {
        q: "L’IA fixe-t-elle mes prix ?",
        r: "Non. Les prix restent ceux de votre entreprise. L’IA prépare la trame, vous décidez des chiffres.",
      },
      {
        q: "Cela convient-il à une petite entreprise du bâtiment ?",
        r: "Oui. La journée se déroule chez vous, avec vous et vos équipes, que vous soyez trois ou cinquante. Les tâches examinées sont les vôtres : plannings, pièces d’appel d’offres, suivi des échéances.",
      },
    ],
    alt: "Vue aérienne d’un chantier avec une équipe en gilets de couleur sur une dalle",
    credit: {
      nom: "Scott Blake",
      href: "https://unsplash.com/@sunburned_surveyor?utm_source=axion-ia&utm_medium=referral",
    },
  },
  {
    slug: "restauration_hotellerie",
    label: "Restauration & hôtellerie",
    pic: "p-fork",
    teinte: "mocha",
    exemple: "Planning du personnel",
    h1: "L’IA pour les hôtels et restaurants : le planning sans le dimanche soir",
    titreMeta: "IA pour hôtels et restaurants · Axion-IA.com",
    descriptionMeta:
      "Planning du personnel, avis clients, demandes de groupes : l’IA prépare, vous validez d’un clic. Pour hôtels et restaurants.",
    reponse:
      "Dans un restaurant ou un hôtel, le planning de la semaine et les réponses aux avis se préparent souvent après le service. L’IA propose un brouillon ; vous relisez et validez. Vous gardez la main sur ce qui part.",
    taches: [
      {
        icone: "p-cal",
        titre: "Planning du personnel",
        avant: "Le tableur du dimanche soir",
        apres: "Proposition à ajuster",
      },
      {
        icone: "p-mail",
        titre: "Avis des clients",
        avant: "Réponses en retard",
        apres: "Brouillons personnalisés à valider",
      },
      {
        icone: "p-mail",
        titre: "Demandes de groupes",
        avant: "Appels et e-mails épars",
        apres: "Réponses préparées",
      },
      {
        icone: "p-doc",
        titre: "Fiches allergènes",
        avant: "Documents éparpillés",
        apres: "À jour et faciles à retrouver",
      },
      {
        icone: "p-doc",
        titre: "Carte en plusieurs langues",
        avant: "Traduction à la main",
        apres: "Brouillons relus par le chef",
      },
    ],
    avant: "Le planning de la semaine refait le dimanche soir.",
    apres: "L’IA propose un planning. Vous ajustez.",
    lexique: [
      "planning",
      "couverts",
      "taux d'occupation",
      "réservation de groupe",
      "coup de feu",
      "extras",
      "saisons hautes",
      "ticket moyen",
    ],
    faq: [
      {
        q: "Les allergènes sont-ils gérés par l’IA ?",
        r: "L’IA aide à tenir les fiches à jour ; c’est toujours une personne de votre équipe qui relit et valide ce qui concerne les allergènes.",
      },
      {
        q: "Mes avis clients sont-ils publiés sans moi ?",
        r: "Jamais. L’IA propose une réponse, vous la relisez et vous la publiez vous-même.",
      },
      {
        q: "Faut-il arrêter le service pour la journée ?",
        r: "Non. Le déroulé est organisé avec vous pour respecter vos horaires de service et vos périodes de forte activité.",
      },
    ],
    alt: "Un cuisinier prépare des plats dans une cuisine professionnelle",
    credit: {
      nom: "Pylyp Sukhenko",
      href: "https://unsplash.com/@novokayn?utm_source=axion-ia&utm_medium=referral",
    },
  },
  {
    slug: "sante_medecine",
    label: "Santé & médecine",
    pic: "p-cross",
    teinte: "sable",
    exemple: "Rendez-vous et courriers",
    h1: "L’IA pour les professionnels de santé : moins d’administratif",
    titreMeta: "IA pour la santé : moins d’administratif · Axion-IA.com",
    descriptionMeta:
      "Rendez-vous, courriers, planning des équipes : l’IA prépare, le praticien relit et valide. Moins d’administratif, plus de temps pour les patients.",
    reponse:
      "Dans un cabinet ou une clinique, l’administratif prend du temps sur le soin. L’IA prépare courriers, rendez-vous et plannings ; le praticien relit, corrige et valide. Aucune donnée de santé n’est nécessaire pour commencer.",
    taches: [
      {
        icone: "p-cal",
        titre: "Prise de rendez-vous",
        avant: "Standard saturé",
        apres: "Créneaux proposés, validés par le secrétariat",
      },
      {
        icone: "p-doc",
        titre: "Courriers administratifs",
        avant: "Rédigés un à un",
        apres: "Modèles pré-remplis à relire",
      },
      {
        icone: "p-cal",
        titre: "Planning des équipes",
        avant: "À la main",
        apres: "Proposition à ajuster",
      },
      {
        icone: "p-loupe",
        titre: "Veille réglementaire",
        avant: "Circulaires lues en diagonale",
        apres: "Résumé de ce qui vous concerne",
      },
      {
        icone: "p-loupe",
        titre: "Protocoles et qualité",
        avant: "Classeurs introuvables",
        apres: "Retrouvés en langage courant",
      },
    ],
    avant: "Un standard saturé, des courriers rédigés un à un.",
    apres: "L’IA prépare. Le secrétariat et le praticien valident.",
    lexique: [
      "secrétariat médical",
      "agenda",
      "courrier au confrère",
      "CPAM",
      "secret médical",
      "hébergeur HDS",
      "maison de santé",
      "parcours de soins",
    ],
    faq: [
      {
        q: "Faut-il confier des données de patients à l’IA ?",
        r: "Non, pas pour commencer. La Journée IA travaille sur les tâches administratives, sans données de patients.",
      },
      {
        q: "Qui décide de ce qui part ?",
        r: "Le praticien ou le secrétariat. L’IA propose, une personne valide chaque document.",
      },
      {
        q: "Cela concerne-t-il aussi un petit cabinet ?",
        r: "Oui. Un cabinet de quelques personnes a les mêmes tâches administratives qu’une clinique : rendez-vous, courriers, planning. La journée se déroule chez vous.",
      },
    ],
    alt: "Équipe soignante en tenue de bloc réunie autour d’un plan de travail",
    credit: {
      nom: "Piron Guillaume",
      href: "https://unsplash.com/@gpiron?utm_source=axion-ia&utm_medium=referral",
    },
  },
  {
    slug: "juridique",
    label: "Juridique",
    pic: "p-scale",
    teinte: "encre",
    exemple: "Comparaison de contrats",
    h1: "L’IA pour les avocats, notaires et juristes : moins de répétition",
    titreMeta: "IA pour avocats, notaires et juristes · Axion-IA.com",
    descriptionMeta:
      "Courriers types, comparaison de contrats, suivi des délais : l’IA prépare, vous révisez. Plus de temps pour conseiller vos clients.",
    reponse:
      "Dans un office ou une direction juridique, les modèles sont dispersés et les recherches prennent du temps. L’IA retrouve le bon modèle, prépare une trame ou compare deux versions ; vous restez l’auteur et vous révisez tout.",
    taches: [
      {
        icone: "p-doc",
        titre: "Courriers types",
        avant: "Rédigés à chaque fois",
        apres: "Trame relue intégralement",
      },
      {
        icone: "p-doc",
        titre: "Comparaison de contrats",
        avant: "Relecture ligne à ligne",
        apres: "Différences listées à vérifier",
      },
      {
        icone: "p-bell",
        titre: "Suivi des délais",
        avant: "Agendas dispersés",
        apres: "Rappels centralisés",
      },
      {
        icone: "p-doc",
        titre: "Pièces d’un dossier",
        avant: "Allers-retours d’e-mails",
        apres: "Liste demandée en une fois",
      },
      {
        icone: "p-loupe",
        titre: "Veille sur votre matière",
        avant: "Abonnements non lus",
        apres: "Résumé des changements utiles",
      },
    ],
    avant: "Deux versions d’un contrat relues ligne à ligne.",
    apres: "L’IA liste les différences. Vous vérifiez.",
    lexique: [
      "jurisprudence",
      "acte",
      "contentieux",
      "conclusions",
      "barreau",
      "modèle d'acte",
      "secret professionnel",
      "étude notariale",
    ],
    faq: [
      {
        q: "Le secret professionnel est-il préservé ?",
        r: "C’est le premier point examiné pendant la journée : ce qui peut être confié à un outil, et ce qui ne le sera jamais.",
      },
      {
        q: "L’IA rédige-t-elle les actes à ma place ?",
        r: "Non. Elle prépare une trame, vous restez l’auteur de l’acte et vous le révisez en entier.",
      },
      {
        q: "Cela convient-il à un petit cabinet ou à une étude ?",
        r: "Oui. La journée part de vos tâches répétitives, quelle que soit la taille de l’équipe, et reste chez vous, avec vos collaborateurs.",
      },
    ],
    alt: "Vieux livres reliés dans une bibliothèque en bois éclairée",
    credit: {
      nom: "Clarisse Meyer",
      href: "https://unsplash.com/@clarissemeyer?utm_source=axion-ia&utm_medium=referral",
    },
  },
  {
    slug: "commerce_retail",
    label: "Commerce & retail",
    pic: "p-bag",
    teinte: "brique",
    exemple: "Fiches produits",
    h1: "L’IA pour les commerçants : fiches produits et réassort mieux tenus",
    titreMeta: "IA pour commerçants et e-commerçants · Axion-IA.com",
    descriptionMeta:
      "Fiches produits, avis clients, réassort : l’IA prépare, vous validez. Pour commerces, enseignes de distribution et boutiques en ligne.",
    reponse:
      "En magasin comme en ligne, on tombe en rupture sur les best-sellers et on garde du stock sur ce qui ne tourne pas. L’IA lit vos ventes et propose les quantités ; votre responsable achats valide ou ajuste.",
    taches: [
      {
        icone: "p-doc",
        titre: "Fiches produits",
        avant: "Écrites une à une",
        apres: "Brouillons depuis la fiche fournisseur",
      },
      {
        icone: "p-box",
        titre: "Réassort",
        avant: "Tableur et intuition",
        apres: "Commandes proposées, à valider",
      },
      {
        icone: "p-mail",
        titre: "Avis clients",
        avant: "Réponses oubliées",
        apres: "Brouillons à valider",
      },
      {
        icone: "p-mail",
        titre: "Questions de livraison",
        avant: "Un e-mail à la fois",
        apres: "Réponses préparées",
      },
      {
        icone: "p-cal",
        titre: "Planning des vendeurs",
        avant: "À la main",
        apres: "Proposition à ajuster",
      },
    ],
    avant: "Le réassort décidé à l’instinct.",
    apres: "L’IA lit vos ventes et propose. Vous validez.",
    lexique: [
      "rupture de stock",
      "rotation",
      "réassort",
      "référence",
      "marge",
      "panier moyen",
      "saisonnalité",
      "fiche produit",
    ],
    faq: [
      {
        q: "L’IA peut-elle écrire mes fiches produits ?",
        r: "Elle prépare un brouillon depuis les caractéristiques de votre fournisseur ; vous relisez avant publication. Rien n’est inventé.",
      },
      {
        q: "Faut-il changer mon logiciel de caisse ?",
        r: "Non. La Journée IA part de vos outils actuels et dit ce qui peut s’y brancher.",
      },
      {
        q: "Cela convient-il à une boutique indépendante ?",
        r: "Oui. Fiches, avis, commandes : les tâches sont les mêmes pour une boutique que pour une enseigne. La journée se déroule dans votre magasin ou vos bureaux.",
      },
    ],
    alt: "Une vendeuse et une cliente autour d’un terminal de paiement en boutique",
    credit: {
      nom: "Blake Wisz",
      href: "https://unsplash.com/@blakewisz?utm_source=axion-ia&utm_medium=referral",
    },
  },
  {
    slug: "industrie_logistique",
    label: "Industrie & logistique",
    pic: "p-factory",
    teinte: "safran",
    exemple: "Historique des pannes",
    h1: "L’IA pour l’industrie et la logistique : des pannes retrouvées vite",
    titreMeta: "IA pour l’industrie et la logistique · Axion-IA.com",
    descriptionMeta:
      "Bons de commande, historique des pannes, procédures : l’IA lit et retrouve, vos équipes contrôlent. Pour industriels et logisticiens.",
    reponse:
      "Dans l’industrie, les commandes arrivent dans tous les formats pendant que la maintenance cherche l’historique d’une panne. L’IA lit, retrouve et prépare ; vos équipes contrôlent les écarts.",
    taches: [
      {
        icone: "p-box",
        titre: "Bons de commande",
        avant: "En tous formats, saisis à la main",
        apres: "Lus et pré-saisis, à contrôler",
      },
      {
        icone: "p-loupe",
        titre: "Historique des pannes",
        avant: "Introuvable",
        apres: "Retrouvé machine par machine",
      },
      {
        icone: "p-loupe",
        titre: "Procédures",
        avant: "Dossiers éparpillés",
        apres: "Recherche en langage courant",
      },
      {
        icone: "p-people",
        titre: "Accueil des opérateurs",
        avant: "Transmission orale",
        apres: "Questions-réponses tirées des procédures",
      },
      {
        icone: "p-box",
        titre: "Suivi des livraisons",
        avant: "Appels répétés",
        apres: "Réponse préparée depuis le statut",
      },
    ],
    avant: "L’historique d’une panne introuvable.",
    apres: "L’IA retrouve les cas déjà traités. Vous décidez.",
    lexique: [
      "maintenance préventive",
      "GMAO",
      "temps d'arrêt",
      "TRS",
      "ordre de travail",
      "bon de commande",
      "préparation de commande",
      "supply chain",
    ],
    faq: [
      {
        q: "L’IA se connecte-t-elle à notre ERP ?",
        r: "C’est une des questions de la journée : ce qui se branche simplement sur votre ERP, et ce qui demande un projet à part.",
      },
      {
        q: "Qui valide les anomalies ?",
        r: "Vos équipes. L’IA signale un écart, une personne décide de la suite.",
      },
      {
        q: "La formation se fait-elle sur site de production ?",
        r: "La journée se déroule dans vos locaux, avec les équipes concernées. Le déroulé est adapté à vos horaires de production.",
      },
    ],
    alt: "Une personne marche dans une allée d’entrepôt entre de hauts rayonnages",
    credit: {
      nom: "Sikai Gu",
      href: "https://unsplash.com/@gentle_kay?utm_source=axion-ia&utm_medium=referral",
    },
  },
  {
    slug: "artisanat_services",
    label: "Artisanat & services",
    pic: "p-wrench",
    teinte: "prune",
    exemple: "Agenda des interventions",
    h1: "L’IA pour les artisans et TPE de services : moins d’administratif le soir",
    titreMeta: "IA pour artisans et TPE de services · Axion-IA.com",
    descriptionMeta:
      "Agenda, fournitures, messages manqués, avis clients : l’IA prépare, vous restez sur vos chantiers. Pour artisans et professions indépendantes.",
    reponse:
      "Un artisan répond aux clients entre deux interventions et termine son administratif le soir. L’IA prépare l’agenda, les messages et les listes de fournitures ; vous validez et vous restez sur vos chantiers.",
    taches: [
      {
        icone: "p-cal",
        titre: "Agenda des interventions",
        avant: "Remanié à chaque urgence",
        apres: "Proposition à valider",
      },
      {
        icone: "p-mail",
        titre: "Messages manqués",
        avant: "Rappels le soir",
        apres: "Réponse d’attente et rappel planifié",
      },
      {
        icone: "p-box",
        titre: "Commandes de fournitures",
        avant: "De mémoire",
        apres: "Liste préparée",
      },
      {
        icone: "p-mail",
        titre: "Avis des clients",
        avant: "Jamais le temps",
        apres: "Brouillons à valider",
      },
      {
        icone: "p-web",
        titre: "Site et réalisations",
        avant: "Page blanche",
        apres: "Textes préparés, photos classées",
      },
    ],
    avant: "Un client rappelé le soir, entre deux dossiers.",
    apres: "L’IA prépare une réponse d’attente. Vous rappelez.",
    lexique: [
      "facturation",
      "chantier",
      "main d'œuvre",
      "fournitures",
      "acompte",
      "planning chantier",
      "tournée",
      "fidélisation client",
    ],
    faq: [
      {
        q: "Je suis seul : est-ce adapté ?",
        r: "Oui. La journée se déroule chez vous, avec vous et vos collaborateurs, même si vous n’êtes que deux ou trois.",
      },
      {
        q: "Faut-il être à l’aise avec l’informatique ?",
        r: "Non. Les consignes sont écrites en français courant, et l’équipe vous forme pendant la journée.",
      },
      {
        q: "Combien de temps faut-il me libérer ?",
        r: "La journée est organisée avec vous, à la date qui vous convient, pour ne pas bloquer vos interventions. Un échange gratuit permet d’en parler avant de décider.",
      },
    ],
    alt: "Mains d’artisan dessinant sur un établi parmi des pièces colorées",
    credit: {
      nom: "Annie Spratt",
      href: "https://unsplash.com/@anniespratt?utm_source=axion-ia&utm_medium=referral",
    },
  },
  {
    slug: "rh_recrutement",
    label: "RH & recrutement",
    pic: "p-people",
    teinte: "sable",
    exemple: "Tri des candidatures",
    h1: "L’IA pour le recrutement et les RH : plus de temps pour les candidats",
    titreMeta: "IA pour le recrutement et les RH · Axion-IA.com",
    descriptionMeta:
      "Annonces, présélection, questions d’entretien, accueil des nouveaux : l’IA prépare, le recruteur décide. Pour RH et cabinets de recrutement.",
    reponse:
      "Dans un service RH ou un cabinet, une grande part du temps part en tâches de préparation : annonces, tri, questions d’entretien. L’IA prépare chacune ; le recruteur relit et décide.",
    taches: [
      {
        icone: "p-mail",
        titre: "Annonces",
        avant: "Page blanche",
        apres: "Brouillon depuis la fiche de poste",
      },
      {
        icone: "p-people",
        titre: "Tri des candidatures",
        avant: "Lecture un par un",
        apres: "Présélection à vérifier",
      },
      {
        icone: "p-mail",
        titre: "Questions d’entretien",
        avant: "Improvisées",
        apres: "Trame par poste",
      },
      {
        icone: "p-people",
        titre: "Accueil des nouveaux",
        avant: "Mails et documents dispersés",
        apres: "Parcours préparé",
      },
      {
        icone: "p-people",
        titre: "Mobilité interne",
        avant: "Postes peu connus",
        apres: "Rapprochements proposés",
      },
    ],
    avant: "Cent candidatures lues l’une après l’autre.",
    apres: "L’IA présélectionne. Le recruteur décide.",
    lexique: [
      "sourcing",
      "CVthèque",
      "ATS",
      "candidat",
      "onboarding",
      "job board",
      "cooptation",
      "fiche de poste",
    ],
    faq: [
      {
        q: "L’IA choisit-elle les candidats ?",
        r: "Jamais. Elle prépare une présélection que le recruteur vérifie ; la décision reste humaine.",
      },
      {
        q: "Et la confidentialité des candidats ?",
        r: "Elle est examinée en premier pendant la journée : ce qui peut être confié à un outil, et dans quelles conditions.",
      },
      {
        q: "L’IA peut-elle écrire mes annonces ?",
        r: "Elle prépare un brouillon depuis votre fiche de poste ; vous relisez, ajustez et publiez vous-même. Rien n’est diffusé sans votre accord.",
      },
    ],
    alt: "Trois femmes en réunion autour d’une table dans une salle lumineuse",
    credit: {
      nom: "Christina @ wocintechchat.com",
      href: "https://unsplash.com/@wocintechchat?utm_source=axion-ia&utm_medium=referral",
    },
  },
  {
    slug: "collectivites_public",
    label: "Collectivités & secteur public",
    pic: "p-mairie",
    teinte: "mocha",
    exemple: "Pièces des dossiers",
    h1: "L’IA pour les collectivités : des dossiers instruits avec moins de saisie",
    titreMeta: "IA pour les collectivités locales · Axion-IA.com",
    descriptionMeta:
      "Pièces des dossiers, questions des administrés, marchés publics : l’IA contrôle et prépare, l’agent décide. Sans dégrader le service rendu.",
    reponse:
      "Dans une collectivité, les agents recopient les mêmes informations d’un formulaire à l’autre et répondent aux mêmes questions. L’IA contrôle les pièces et prépare les dossiers ; l’agent vérifie et décide.",
    taches: [
      {
        icone: "p-doc",
        titre: "Pièces des dossiers",
        avant: "Contrôle une à une",
        apres: "Pièces manquantes signalées",
      },
      {
        icone: "p-mail",
        titre: "Questions des administrés",
        avant: "Les mêmes, chaque jour",
        apres: "Réponses préparées",
      },
      {
        icone: "p-doc",
        titre: "Marchés publics",
        avant: "Pièces à recomposer",
        apres: "Trame à partir de vos références",
      },
      {
        icone: "p-doc",
        titre: "Charte d’usage de l’IA",
        avant: "Pas de règle écrite",
        apres: "Charte rédigée avec vous",
      },
      {
        icone: "p-web",
        titre: "Démarches en ligne",
        avant: "Textes difficiles",
        apres: "Versions en langage clair",
      },
    ],
    avant: "Les mêmes informations recopiées de formulaire en formulaire.",
    apres: "L’IA contrôle les pièces. L’agent décide.",
    lexique: [
      "administré",
      "guichet",
      "instruction",
      "délibération",
      "marchés publics",
      "agent territorial",
      "RGPD",
      "état civil",
    ],
    faq: [
      {
        q: "Le service rendu aux administrés change-t-il ?",
        r: "Il s’améliore : les agents passent moins de temps à recopier et plus de temps à répondre. L’IA ne décide jamais d’un dossier.",
      },
      {
        q: "Où vont les données des administrés ?",
        r: "Elles font partie des points examinés dès le début : RGPD, hébergement, charte d’usage.",
      },
      {
        q: "Peut-on former des agents de plusieurs services ?",
        r: "Oui, la formation de l’après-midi accueille jusqu’à 15 personnes, y compris de services différents, sur leurs propres tâches.",
      },
    ],
    alt: "Grande salle de lecture voûtée d’une bibliothèque publique aux longues tables",
    credit: {
      nom: "Robert Bye",
      href: "https://unsplash.com/@robertbye?utm_source=axion-ia&utm_medium=referral",
    },
  },
];
export const ACTIVITES_2027 = [
  {
    slug: "interventions-formations",
    nom: "Formations IA",
    href: "/formations",
    voir: "Voir les Formations IA",
    pic: "p-book",
    appui: "Vos équipes apprennent à utiliser l’IA sur leurs propres tâches.",
  },
  {
    slug: "un-a-un",
    nom: "Coaching IA",
    href: "/un-a-un",
    voir: "Voir le Coaching IA",
    pic: "p-talk",
    appui: "Un expert, en tête-à-tête, sur les tâches du dirigeant.",
  },
  {
    slug: "audit",
    nom: "Audit IA",
    href: "/audit",
    voir: "Voir l’Audit IA",
    pic: "p-loupe",
    appui: "On regarde vos tâches et on chiffre le gain possible.",
  },
  {
    slug: "implementation",
    nom: "Mise en place de l’IA",
    href: "/implementation",
    voir: "Voir la Mise en place de l’IA",
    pic: "p-cog",
    appui: "Les outils choisis sont installés et branchés chez vous.",
  },
  {
    slug: "sites-web-augmentes",
    nom: "Sites web IA",
    href: "/sites-web-augmentes",
    voir: "Voir les Sites web IA",
    pic: "p-web",
    appui: "Un site qui répond, présente et oriente vos visiteurs.",
  },
] as const;
export const HUB_2027 = {
  titreMeta: "L’IA par secteur : ce qu’elle change · Axion-IA.com",
  descriptionMeta:
    "Comptabilité, BTP, santé, commerce, RH… Pour chaque métier, ce que l’IA prépare dans la journée. Choisissez votre secteur et voyez par où commencer.",
} as const;

/** Date de mise à jour affichée (maquettes) : une date fixe, relue à chaque révision du contenu. */
export const DATE_MAJ_ISO = "2026-12-16";
export const DATE_MAJ_LISIBLE = "16 décembre 2026";

export const CHEMIN_SECTEURS = "/secteurs";

export const secteurParSlug = (slug: string): Secteur2027 | undefined =>
  SECTEURS_2027.find((s) => s.slug === slug);

export const activiteParSlug = (slug: string) => ACTIVITES_2027.find((a) => a.slug === slug);

/** Hub : titre de page, héros, introduction citable, FAQ (cinq questions, FAQPage = texte visible). */
export const HUB = {
  h1: { avant: "L’IA par secteur d’activité : ce qu’elle change dans ", accent: "votre métier" },
  h1Texte: "L’IA par secteur d’activité : ce qu’elle change dans votre métier",
  appui: "Choisissez votre secteur et voyez par où commencer.",
  enBref:
    "L’IA par secteur d’activité, selon Axion-IA.com : chaque métier a ses tâches chronophages. Dix secteurs, de l’artisanat aux collectivités, servent de point de départ, pas de limite : on part aussi de ce que vous voulez automatiser ou confier à l’IA.",
  titreMeta: HUB_2027.titreMeta,
  descriptionMeta: HUB_2027.descriptionMeta,
  /** Une tâche par secteur choisi, pour « L’IA prépare, vous validez » (index dans `taches`). */
  exemples: [
    { slug: "comptabilite_finance", index: 3 },
    { slug: "btp_immobilier", index: 1 },
    { slug: "industrie_logistique", index: 0 },
    { slug: "rh_recrutement", index: 3 },
  ],
  moments: [
    {
      moment: "Matin",
      titre: "Vos tâches passées en revue",
      texte: "L’audit se fait chez vous, sur vos propres tâches.",
      icone: "p-sun",
    },
    {
      moment: "Après-midi",
      titre: "Vos équipes formées",
      texte: "Jusqu’à 15 personnes, sur leurs propres tâches.",
      icone: "p-school",
    },
    {
      moment: "Soir",
      titre: "Vos priorités classées",
      texte: "Un point final avec le dirigeant : vos priorités sont classées.",
      icone: "p-flag",
    },
  ],
  faq: [
    {
      q: "Mon métier n’est pas dans la liste : l’IA peut-elle m’aider ?",
      r: "Oui. Les dix secteurs sont des points de départ. La Journée IA part de vos propres tâches, quel que soit votre métier. Un premier échange, gratuit et sans engagement, permet de voir par où commencer.",
    },
    {
      q: "Qu’est-ce qui change d’un secteur à l’autre ?",
      r: "Le déroulé est le même : l’audit de vos tâches le matin, la formation de vos équipes l’après-midi, un point final le soir avec vos priorités classées. Ce sont les tâches examinées qui changent, avec les mots de votre métier.",
    },
    {
      q: "L’IA décide-t-elle à ma place ?",
      r: "Non. L’IA prépare, vous relisez et vous validez. Vous gardez la main sur tout ce qui part de votre entreprise.",
    },
    {
      q: "Qui vient chez moi ?",
      r: "Un spécialiste de l’équipe Axion-IA.com vient chez vous, dans vos locaux, partout en France. Vos équipes sont formées sur leurs propres tâches.",
    },
    {
      q: "Où trouver les réponses sur les prix et les conditions ?",
      r: "Sur la page de la Journée IA et sur la page Tarifs. Pour toute autre question, la FAQ d’Axion-IA.com rassemble les réponses courtes.",
    },
  ],
} as const;

/** Mention de crédit des photos (CGU Unsplash : attribution visible). */
export const CREDIT_PHOTOS = "Crédits photos (Unsplash)";
