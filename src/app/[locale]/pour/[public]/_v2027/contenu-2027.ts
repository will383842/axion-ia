/**
 * Contenu des sept pages « L'IA pour <public> » (refonte 2027, `/fr/pour/<public>`). Source : maquettes
 * `refonte-2027/55-pages-publics` (dépôt des plans, 19/12/2026), texte repris tel quel, sauf le délai de remise du
 * rapport, retiré du public (demande du 20/12). Aucune donnée de personne, aucun chiffre hors prix et règle de
 * remboursement (lus de `src/content`). Une tâche = un exemple du catalogue, avec son garde-fou.
 */

import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";

export const CHEMIN_POUR = "/pour";
export const DATE_MAJ_ISO = "2026-12-20";
export const DATE_MAJ_LISIBLE = "20 décembre 2026";

export interface TexteAccentPour {
  avant: string;
  accent: string;
  apres: string;
}

export interface PagePour {
  slug: string;
  /** Libellé court (pastilles « autres publics »). */
  court: string;
  picto: string;
  fil: string;
  pastille: string;
  titreMeta: string;
  descriptionMeta: string;
  ogAlt: string;
  h1: TexteAccentPour;
  /** Réponse citable (« En bref »), visible. */
  bref: string;
  illAlt: string;
  audience: {
    type: "BusinessAudience" | "Audience";
    nom: string;
    min?: number | null;
    max?: number | null;
  };
  gains: ReadonlyArray<{ icone: string; titre: string; texte: string }>;
  taches: ReadonlyArray<{
    icone: string;
    titre: string;
    avant: string;
    apres: string;
    gardeFou: string;
    fiche: string;
  }>;
  enjeuxTitre: TexteAccentPour;
  enjeuxIntro: string;
  enjeux: ReadonlyArray<{ titre: string; texte: string }>;
  etapes: readonly [string, string, string];
  faq: ReadonlyArray<{ q: string; r: string }>;
  lienAudit: { href: string; texte: string } | null;
  perimetre: string | null;
}

export const ETAPES_TITRES = [
  "Le matin, l’audit",
  "L’après-midi, la formation",
  "Le rapport et le plan sur 90 jours",
] as const;

const PAGES_BRUTES: readonly PagePour[] = [
  {
    slug: "tpe",
    court: "TPE",
    picto: "p-wrench",
    fil: "TPE",
    pastille: "Pour les TPE",
    titreMeta: "IA pour les TPE : plus de temps client · Axion-IA.com",
    descriptionMeta:
      "Devis, saisie des dépenses, suivi des factures, avis clients : l’IA prépare, vous validez. Journée IA dans vos locaux, partout en France, dès 2 salariés.",
    ogAlt: "L’IA pour les TPE : plus de temps pour vos clients, Axion-IA.com",
    h1: {
      avant: "L’IA pour les TPE : plus de temps pour vos ",
      accent: "clients",
      apres: "",
    },
    bref: "Axion-IA.com aide les TPE à confier à l’IA les tâches qui grignotent les soirées : devis, saisie des dépenses, réponses aux avis, suivi des factures impayées. Vous gagnez du temps pour vos clients, et rien ne part sans votre accord.",
    illAlt:
      "Illustration : un gérant au téléphone dans sa boutique-atelier, une facture validée et un courrier qui part tout seul",
    audience: {
      type: "BusinessAudience",
      nom: "Très petites entreprises (TPE), de 2 à 9 salariés",
      min: 2,
      max: 9,
    },
    gains: [
      {
        icone: "p-rentabilite",
        titre: "Rentabilité",
        texte: "Chaque heure de bureau évitée retourne au travail que vos clients paient.",
      },
      {
        icone: "p-croissance",
        titre: "Chiffre d’affaires",
        texte:
          "Un devis envoyé le jour même et des clients suivis à temps : moins d’affaires perdues en route.",
      },
      {
        icone: "p-masse",
        titre: "Masse salariale mieux pilotée",
        texte:
          "Vous absorbez un surcroît d’activité avec l’équipe en place, avant de décider d’une embauche.",
      },
      {
        icone: "p-productivite",
        titre: "Productivité",
        texte:
          "La saisie, le classement et les relances avancent pendant que vous êtes sur le terrain.",
      },
      {
        icone: "p-reactivite",
        titre: "Temps",
        texte: "Des soirées et des dimanches rendus, au lieu de les passer sur la paperasse.",
      },
    ],
    taches: [
      {
        icone: "t-contract",
        titre: "Devis depuis vos documents",
        avant: "Recopié le soir, envoyé trop tard",
        apres: "L’IA reprend vos prix et vos modèles ; vous relisez et envoyez le jour même.",
        gardeFou: "Les prix restent validés par vous.",
        fiche: "devis-a-partir-de-vos-documents",
      },
      {
        icone: "t-bill",
        titre: "Relances de factures",
        avant: "Oubliées faute de temps",
        apres: "L’IA repère les retards et prépare la relance ; un clic suffit pour l’envoyer.",
        gardeFou: "Aucun contentieux sans votre décision.",
        fiche: "relancer-les-factures-impayees",
      },
      {
        icone: "t-mic",
        titre: "Dépenses saisies à la voix",
        avant: "Tickets froissés au fond du camion",
        apres: "Vous dictez la dépense et photographiez le justificatif ; l’IA prépare la saisie.",
        gardeFou: "Vous validez avant le passage en comptabilité.",
        fiche: "saisie-comptable-a-la-voix",
      },
      {
        icone: "t-star",
        titre: "Réponses aux avis",
        avant: "Des avis restés sans réponse",
        apres: "L’IA rédige une réponse dans votre ton, adaptée à chaque avis reçu.",
        gardeFou: "Jamais de faux avis ; c’est vous qui publiez.",
        fiche: "repondre-aux-avis-clients",
      },
      {
        icone: "t-chat",
        titre: "Assistant sur votre site",
        avant: "Questions sans réponse le soir",
        apres:
          "Un assistant répond jour et nuit aux questions courantes et vous transmet le reste.",
        gardeFou: "Il s’annonce comme une IA (AI Act, article 50).",
        fiche: "repondre-aux-clients-24h-sur-24",
      },
      {
        icone: "t-cam",
        titre: "Vidéos à petit budget",
        avant: "Ni le temps ni le budget",
        apres: "L’IA monte de courtes vidéos à partir de vos photos et de vos textes.",
        gardeFou: "Ni voix ni visage sans accord écrit.",
        fiche: "videos-a-petit-budget",
      },
    ],
    enjeuxTitre: {
      avant: "Une petite équipe, des journées ",
      accent: "pleines",
      apres: "",
    },
    enjeuxIntro:
      "Dans une TPE, le dirigeant fait tout : il produit, vend, encaisse et range. L’IA ne change pas votre métier ; elle prend la part répétitive du bureau.",
    enjeux: [
      {
        titre: "Pas de service informatique",
        texte:
          "Vous n’avez ni informaticien ni temps pour un grand projet. On part des outils que vous utilisez déjà, téléphone, messagerie, tableur, et on choisit des usages simples à reprendre seul.",
      },
      {
        titre: "Un budget connu d’avance",
        texte:
          "La Journée IA a un prix fixe, sans abonnement imposé. Le rapport classe les usages par effort et par gain, pour commencer par ceux qui rapportent le plus tôt.",
      },
      {
        titre: "Votre façon de travailler",
        texte:
          "L’IA écrit avec vos mots, vos prix et vos habitudes. Vous gardez la relation avec vos clients : elle prépare, vous décidez, vous envoyez.",
      },
    ],
    etapes: [
      "Un spécialiste de l’équipe vient chez vous et passe en revue vos tâches : devis, factures, messages, rendez-vous.",
      "Quatre heures de pratique sur vos propres dossiers, pour vous et votre équipe, avec une attestation pour chacun.",
      "Les gains identifiés et un plan sur 90 jours, classé du plus simple au plus rentable.",
    ],
    faq: [
      {
        q: "Ma TPE est-elle trop petite pour l’IA ?",
        r: "Non. La Journée IA s’adresse aux structures à partir de deux salariés, et c’est souvent dans les petites équipes que le temps rendu se voit le plus vite. On travaille sur vos tâches réelles, devis, saisie, suivi des factures, avec les outils que vous avez déjà sous la main.",
      },
      {
        q: "Faut-il fermer l’entreprise toute une journée ?",
        r: "Pas forcément. Le matin, l’audit demande surtout la présence du dirigeant et des personnes concernées par les tâches étudiées. L’après-midi, la formation de quatre heures peut réunir toute l’équipe ou une partie seulement. Nous calons la date avec vous pour gêner le moins possible votre activité.",
      },
      {
        q: "Faut-il s’y connaître en informatique ?",
        r: "Non. La formation part de vos dossiers et se fait avec des mots simples. Chacun repart avec des usages qu’il sait refaire seul, sur son téléphone ou son ordinateur. Pour la suite, le Bras droit IA est mis à votre disposition dès que vous êtes client.",
      },
      {
        q: "Mes données clients restent-elles protégées ?",
        r: "Rien ne part sans votre accord. Pendant l’audit, nous listons ce qui peut être confié à un outil et ce qui doit rester dans vos dossiers, notamment les données de vos clients. Vous repartez avec des règles simples, écrites pour votre entreprise et faciles à respecter au quotidien.",
      },
    ],
    lienAudit: {
      href: "/fr/audit/tpe-1-jour",
      texte: "Audit TPE en une journée",
    },
    perimetre: null,
  },
  {
    slug: "pme",
    court: "PME",
    picto: "p-people",
    fil: "PME",
    pastille: "Pour les PME",
    titreMeta: "IA pour les PME : la même équipe produit plus · Axion-IA.com",
    descriptionMeta:
      "Appels d’offres, factures, CRM, plannings, reporting : l’IA allège chaque service de votre PME. Journée IA dans vos locaux, partout en France.",
    ogAlt: "L’IA pour les PME : la même équipe produit plus, Axion-IA.com",
    h1: {
      avant: "L’IA pour les PME : la même équipe produit ",
      accent: "plus",
      apres: "",
    },
    bref: "Axion-IA.com aide les PME à alléger chaque service : appels d’offres, comptabilité, CRM, plannings, reporting. La même équipe produit plus, la marge respire, et chaque décision reste prise par vos responsables. Rien ne part sans votre accord.",
    illAlt:
      "Illustration : un plateau de PME avec un tableau de bord mural qui monte, un planning et des factures qui se rangent seules",
    audience: {
      type: "BusinessAudience",
      nom: "Petites et moyennes entreprises (PME), de 10 à 249 salariés",
      min: 10,
      max: 249,
    },
    gains: [
      {
        icone: "p-rentabilite",
        titre: "Rentabilité",
        texte:
          "Les heures de ressaisie quittent les services supports : la marge se reconstitue là où personne ne regardait.",
      },
      {
        icone: "p-croissance",
        titre: "Chiffre d’affaires",
        texte:
          "Plus d’appels d’offres traités, et des commerciaux qui vendent au lieu de remplir le CRM.",
      },
      {
        icone: "p-masse",
        titre: "Masse salariale mieux pilotée",
        texte:
          "La croissance s’absorbe avec l’équipe en place ; les recrutements visent les métiers qui créent de la valeur.",
      },
      {
        icone: "p-productivite",
        titre: "Productivité",
        texte:
          "Chaque service récupère sa part de tâches répétitives, de la comptabilité aux plannings.",
      },
      {
        icone: "p-reactivite",
        titre: "Temps",
        texte: "Des responsables qui pilotent au lieu de compiler des tableaux le vendredi soir.",
      },
    ],
    taches: [
      {
        icone: "t-folder-check",
        titre: "Réponses aux appels d’offres",
        avant: "Mémoire technique réécrit à chaque fois",
        apres:
          "L’IA rédige le mémoire à partir de vos réponses passées et liste les pièces manquantes.",
        gardeFou: "Relecture et signature humaines.",
        fiche: "dossier-reponse-appel-d-offres",
      },
      {
        icone: "t-bill",
        titre: "Saisie des factures fournisseurs",
        avant: "Des heures de saisie chaque mois",
        apres:
          "L’IA lit chaque facture, PDF, photo ou e-mail, et propose l’écriture à valider en lot.",
        gardeFou: "L’expert-comptable garde la main.",
        fiche: "saisie-comptable-des-factures",
      },
      {
        icone: "t-handshake",
        titre: "CRM à jour sans ressaisie",
        avant: "Fiches clients incomplètes",
        apres:
          "L’IA complète les fiches à partir des e-mails et des comptes rendus de rendez-vous.",
        gardeFou: "Données traitées selon le RGPD.",
        fiche: "crm-tenu-a-jour",
      },
      {
        icone: "t-cal",
        titre: "Plannings, congés, absences",
        avant: "Le tableau refait à chaque absence",
        apres:
          "L’IA propose un planning qui tient compte des congés, des absences et des compétences.",
        gardeFou: "Le responsable arbitre.",
        fiche: "plannings-conges-absences",
      },
      {
        icone: "t-mail",
        titre: "E-mails clients personnalisés",
        avant: "Le même message pour tous",
        apres: "L’IA adapte chaque e-mail à son destinataire à partir de votre fichier clients.",
        gardeFou: "Consentement RGPD, désinscription en un clic.",
        fiche: "e-mails-de-masse-personnalises",
      },
      {
        icone: "t-chart",
        titre: "Tableaux de bord sans Excel",
        avant: "Chiffres compilés à la main",
        apres: "Les indicateurs se mettent à jour seuls et s’affichent dans un tableau lisible.",
        gardeFou: "Vous choisissez les indicateurs suivis.",
        fiche: "tableaux-de-bord-sans-excel",
      },
    ],
    enjeuxTitre: {
      avant: "Des services qui avancent au même ",
      accent: "pas",
      apres: "",
    },
    enjeuxIntro:
      "Dans une PME, chaque service a ses outils et ses habitudes. L’enjeu n’est pas d’empiler un logiciel de plus, mais de relier ce qui existe et de libérer les personnes clés.",
    enjeux: [
      {
        titre: "Des services qui se parlent",
        texte:
          "L’audit suit une demande de bout en bout, du devis à la facture. Les ressaisies entre commerce, administration et production apparaissent vite, et ce sont souvent les premiers gains.",
      },
      {
        titre: "Des responsables embarqués",
        texte:
          "Chaque responsable de service repart avec ses propres usages. La formation réunit des personnes de plusieurs services, ce qui évite le projet porté par une seule personne.",
      },
      {
        titre: "Une marge à défendre",
        texte:
          "Quand les prix d’achat montent, chaque heure de bureau compte. Le rapport chiffre les gains identifiés service par service, pour décider où commencer.",
      },
    ],
    etapes: [
      "Un spécialiste de l’équipe vient chez vous et suit vos flux avec les responsables : ventes, achats, comptabilité, planning.",
      "Quatre heures de pratique pour des personnes de plusieurs services, chacune sur ses propres dossiers, avec attestation.",
      "Les gains identifiés service par service et un plan sur 90 jours, classé par effort et par rapport.",
    ],
    faq: [
      {
        q: "Par quel service une PME doit-elle commencer ?",
        r: "Par celui où les ressaisies coûtent le plus. Souvent, c’est l’administration des ventes, la comptabilité ou la réponse aux appels d’offres. L’audit du matin compare les services entre eux et le rapport classe les chantiers par gain et par effort, pour commencer là où le retour est le plus net.",
      },
      {
        q: "Nos logiciels actuels sont-ils compatibles ?",
        r: "La Journée IA part de vos outils actuels : messagerie, tableur, logiciel de gestion, CRM. Nous regardons ce que chacun permet déjà et ce qui peut s’y brancher simplement. Aucun changement de logiciel n’est imposé ; le rapport signale seulement les liaisons qui feraient gagner le plus de temps.",
      },
      {
        q: "Comment embarquer des équipes sceptiques ?",
        r: "En partant de leurs propres tâches. L’après-midi, chacun travaille sur ses dossiers et voit ce que l’IA prépare et ce qu’il garde en main. L’IA aide les équipes, elle ne décide pas à leur place. Cette approche pratique lève la plupart des réticences dès la formation.",
      },
      {
        q: "Que contient le rapport remis après la journée ?",
        r: "Vous recevez les gains identifiés pour chaque service, les usages retenus, les règles d’utilisation à donner aux équipes et un plan sur 90 jours. Chaque action indique qui la porte et ce qu’elle demande, pour que vos responsables puissent la lancer sans attendre.",
      },
    ],
    lienAudit: {
      href: "/fr/audit/strategique-pme",
      texte: "Audit stratégique PME",
    },
    perimetre: null,
  },
  {
    slug: "eti",
    court: "ETI",
    picto: "p-factory",
    fil: "ETI",
    pastille: "Pour les ETI",
    titreMeta: "IA pour les ETI : des process solides · Axion-IA.com",
    descriptionMeta:
      "Demandes entrantes, réclamations, achats, reporting : l’IA fiabilise les process de votre ETI. Journée IA par site, par service ou par équipe.",
    ogAlt: "L’IA pour les ETI : des process qui tiennent la croissance, Axion-IA.com",
    h1: {
      avant: "L’IA pour les ETI : des process qui tiennent la ",
      accent: "croissance",
      apres: "",
    },
    bref: "Axion-IA.com aide les ETI à fiabiliser les process qui craquent quand l’activité grandit : demandes entrantes, réclamations, achats, communication interne, reporting. La Journée IA se tient par site, par service ou par équipe. Rien ne part sans votre accord.",
    illAlt:
      "Illustration : une usine, des bureaux et un entrepôt reliés entre eux, les flux circulent d’un site à l’autre",
    audience: {
      type: "BusinessAudience",
      nom: "Entreprises de taille intermédiaire (ETI)",
      min: 250,
      max: 4999,
    },
    gains: [
      {
        icone: "p-rentabilite",
        titre: "Rentabilité",
        texte: "Des process plus fiables coûtent moins cher en reprises, en retards et en litiges.",
      },
      {
        icone: "p-croissance",
        titre: "Chiffre d’affaires",
        texte: "Aucune demande entrante perdue entre deux sites ou deux services.",
      },
      {
        icone: "p-masse",
        titre: "Masse salariale mieux pilotée",
        texte:
          "La croissance se finance sans gonfler les fonctions support au même rythme que l’activité.",
      },
      {
        icone: "p-productivite",
        titre: "Productivité",
        texte: "Les bonnes pratiques d’un site se diffusent aux autres au lieu de rester isolées.",
      },
      {
        icone: "p-reactivite",
        titre: "Temps",
        texte: "Une synthèse du mois prête le lundi pour le comité de direction.",
      },
    ],
    taches: [
      {
        icone: "t-search",
        titre: "Demandes entrantes qualifiées",
        avant: "Des demandes qui se perdent",
        apres:
          "L’IA lit chaque demande, la qualifie et l’oriente vers le bon service ou le bon site.",
        gardeFou: "Les cas sensibles vont à un humain.",
        fiche: "qualifier-les-demandes-entrantes",
      },
      {
        icone: "t-headset",
        titre: "Réclamations traitées plus vite",
        avant: "Des clients qui attendent",
        apres:
          "L’IA résume la réclamation, retrouve l’historique du client et prépare une réponse.",
        gardeFou: "Tout geste commercial est validé par un humain.",
        fiche: "traiter-les-reclamations",
      },
      {
        icone: "t-cart",
        titre: "Offres fournisseurs comparées",
        avant: "Tableaux comparatifs faits à la main",
        apres:
          "L’IA met les offres côte à côte : prix, délais, conditions, écarts au cahier des charges.",
        gardeFou: "Le choix reste humain.",
        fiche: "comparer-les-offres-fournisseurs",
      },
      {
        icone: "t-megaphone",
        titre: "Communication interne",
        avant: "L’information n’arrive pas aux sites",
        apres:
          "L’IA décline une annonce pour chaque public interne : ateliers, bureaux, encadrement.",
        gardeFou: "Validée par la direction avant diffusion.",
        fiche: "communication-interne",
      },
      {
        icone: "t-doc",
        titre: "Assistant interne sur vos documents",
        avant: "Procédures introuvables",
        apres:
          "Un assistant répond aux questions des équipes à partir de vos procédures, en citant la source.",
        gardeFou: "Les droits d’accès sont respectés.",
        fiche: "assistant-interne-sur-vos-documents",
      },
      {
        icone: "t-chart",
        titre: "Synthèse du mois prête le lundi",
        avant: "Reporting compilé pendant des jours",
        apres:
          "L’IA assemble chiffre d’affaires, encaissements, marge et alertes dans une synthèse lisible.",
        gardeFou: "Les chiffres viennent de vos outils.",
        fiche: "synthese-mensuelle-de-pilotage",
      },
    ],
    enjeuxTitre: {
      avant: "Plusieurs sites, une même ",
      accent: "exigence",
      apres: "",
    },
    enjeuxIntro:
      "Une ETI combine la réactivité d’une entreprise de taille moyenne et la complexité d’un groupe : sites multiples, métiers variés, outils hérités des rachats.",
    enjeux: [
      {
        titre: "Commencer là où ça coince",
        texte:
          "Une Journée IA par site, par service ou par équipe. On choisit le périmètre où les pertes de temps se voient le plus, puis on étend ce qui marche ; au-delà, sur mesure.",
      },
      {
        titre: "Des règles communes",
        texte:
          "Le rapport propose des règles d’usage de l’IA que la direction peut adopter pour tous les sites : quelles données confier, qui valide, comment garder la trace.",
      },
      {
        titre: "La DSI associée",
        texte:
          "Les usages proposés respectent vos outils et vos droits d’accès. La DSI peut participer à l’audit pour valider ce qui se branche et ce qui reste à l’écart.",
      },
    ],
    etapes: [
      "Un spécialiste de l’équipe vient sur le site choisi et suit les flux avec les responsables concernés.",
      "Quatre heures de pratique pour les personnes du périmètre retenu, sur leurs propres dossiers, avec attestation.",
      "Les gains identifiés du périmètre, un plan sur 90 jours et les éléments pour décider de l’étendre.",
    ],
    faq: [
      {
        q: "Peut-on faire une Journée IA pour plusieurs sites ?",
        r: "Oui, la Journée IA se tient par site, par service ou par équipe. Chaque journée a son audit, sa formation et son rapport. Pour un programme qui couvre plusieurs sites ou un plus grand nombre de personnes, nous établissons un devis à partir de votre organisation.",
      },
      {
        q: "Quel rôle pour notre DSI ?",
        r: "La DSI est la bienvenue dès l’audit. Elle valide les outils utilisés, les données qui peuvent être confiées à l’IA et les droits d’accès. Le rapport distingue ce qui fonctionne avec vos logiciels actuels et ce qui demanderait un développement, pour que la DSI garde la maîtrise du calendrier.",
      },
      {
        q: "Comment éviter des usages différents sur chaque site ?",
        r: "Le rapport propose une charte d’usage de l’IA que la direction peut adopter pour toute l’entreprise : données autorisées, validation humaine, traçabilité. Chaque site garde ses usages propres, mais dans un cadre commun. C’est la condition pour diffuser ensuite les bonnes pratiques d’un site à l’autre.",
      },
      {
        q: "Comment mesurer les effets dans une ETI ?",
        r: "Le rapport chiffre les gains identifiés pour le périmètre audité et fixe, pour chaque action du plan sur 90 jours, un indicateur simple : délai de traitement, nombre de demandes, heures de ressaisie. Vos contrôleurs de gestion suivent ainsi les effets avant de décider d’étendre la démarche.",
      },
    ],
    lienAudit: {
      href: "/fr/audit/strategique-eti",
      texte: "Audit stratégique ETI",
    },
    perimetre: "La Journée IA se tient par site, par service ou par équipe ; au-delà, sur mesure.",
  },
  {
    slug: "grands-groupes",
    court: "Grands groupes",
    picto: "p-pilotage",
    fil: "Grands groupes",
    pastille: "Pour les grands groupes",
    titreMeta: "IA pour les grands groupes, par équipe · Axion-IA.com",
    descriptionMeta:
      "Support, traduction, contrôle documentaire, comptes rendus : l’IA allège une équipe de grand groupe. Journée IA par site, service ou équipe.",
    ogAlt: "Grands groupes : une équipe plus efficace avec l’IA, Axion-IA.com",
    h1: {
      avant: "Grands groupes : une équipe plus efficace avec l’",
      accent: "IA",
      apres: "",
    },
    bref: "Axion-IA.com intervient dans les grands groupes au niveau d’un site, d’un service ou d’une équipe : support client, traduction, contrôle documentaire, comptes rendus. Un périmètre clair, des gains identifiés, puis la décision vous appartient. Rien ne part sans votre accord.",
    illAlt:
      "Illustration : une tour de bureaux en coupe, un seul étage allumé où une équipe travaille avec l’IA",
    audience: {
      type: "BusinessAudience",
      nom: "Grands groupes : un site, un service ou une équipe",
      min: 5000,
      max: null,
    },
    gains: [
      {
        icone: "p-rentabilite",
        titre: "Rentabilité",
        texte: "Des gains mesurés sur un périmètre précis, avant tout engagement plus large.",
      },
      {
        icone: "p-croissance",
        titre: "Chiffre d’affaires",
        texte: "Des équipes commerciales et support qui consacrent plus de temps aux clients.",
      },
      {
        icone: "p-masse",
        titre: "Masse salariale mieux pilotée",
        texte:
          "Des équipes qui absorbent les pics d’activité sans renfort temporaire à chaque fois.",
      },
      {
        icone: "p-productivite",
        titre: "Productivité",
        texte:
          "Moins de temps passé sur la traduction, les comptes rendus et la vérification des documents.",
      },
      {
        icone: "p-reactivite",
        titre: "Temps",
        texte: "Des réunions suivies de décisions claires, avec les actions envoyées le jour même.",
      },
    ],
    taches: [
      {
        icone: "t-headset",
        titre: "Base de réponses du support",
        avant: "Les mêmes questions, chaque jour",
        apres:
          "L’IA tient une base de réponses validées ; le support se concentre sur les cas difficiles.",
        gardeFou: "Réponses validées par l’équipe.",
        fiche: "base-de-reponses-du-support",
      },
      {
        icone: "t-pen",
        titre: "Comptes rendus de réunion",
        avant: "Rédigés tard, ou jamais",
        apres:
          "L’IA rédige le compte rendu, les décisions prises et la liste des actions à suivre.",
        gardeFou: "Consentement à l’enregistrement.",
        fiche: "comptes-rendus-de-reunion",
      },
      {
        icone: "t-globe",
        titre: "Traduction des documents",
        avant: "Des délais d’agence",
        apres: "L’IA traduit notes, procédures et e-mails dans le vocabulaire du groupe.",
        gardeFou: "Relecture humaine des contrats.",
        fiche: "traduire-les-documents",
      },
      {
        icone: "t-shield",
        titre: "Contrôle des documents de production",
        avant: "Vérification ligne à ligne",
        apres: "L’IA compare chaque document aux règles applicables et signale les écarts.",
        gardeFou: "L’humain tranche.",
        fiche: "controle-documents-de-production",
      },
      {
        icone: "t-flag",
        titre: "Usages recensés pour l’AI Act",
        avant: "Usages jamais inventoriés",
        apres: "L’IA aide à recenser les usages de l’équipe et à documenter leur niveau de risque.",
        gardeFou: "Vos juristes valident.",
        fiche: "ia-en-conformite-ai-act",
      },
      {
        icone: "t-mic",
        titre: "Appels clients transcrits",
        avant: "Notes prises à la volée",
        apres: "L’IA transcrit et résume chaque appel, puis met la fiche client à jour.",
        gardeFou: "Appelants informés au préalable.",
        fiche: "resumer-les-appels-clients",
      },
    ],
    enjeuxTitre: {
      avant: "Un périmètre clair, une décision ",
      accent: "éclairée",
      apres: "",
    },
    enjeuxIntro:
      "Dans un grand groupe, l’IA se décide souvent loin des équipes. Nous partons de l’inverse : un site, un service ou une équipe, ses tâches réelles et ses gains identifiés.",
    enjeux: [
      {
        titre: "Un pilote local",
        texte:
          "La Journée IA se tient pour un périmètre que vous choisissez. Le responsable obtient des résultats lisibles à présenter à sa direction, sans attendre un programme global.",
      },
      {
        titre: "Vos règles d’abord",
        texte:
          "Les usages proposés respectent la politique du groupe : outils autorisés, données confidentielles, sécurité. Vos équipes sécurité et juridique peuvent relire le rapport avant toute mise en œuvre.",
      },
      {
        titre: "Une suite à décider",
        texte:
          "Au-delà d’un site, d’un service ou d’une équipe, l’intervention se fait sur mesure. Le rapport donne les éléments pour décider en interne, sans engagement de votre part.",
      },
    ],
    etapes: [
      "Un spécialiste de l’équipe vient sur place et passe en revue les tâches du périmètre retenu avec son responsable.",
      "Quatre heures de pratique pour l’équipe, sur ses outils autorisés et ses propres dossiers, avec attestation.",
      "Les gains identifiés du périmètre, un plan sur 90 jours et une note à présenter à votre direction.",
    ],
    faq: [
      {
        q: "Pouvez-vous intervenir pour un seul service ?",
        r: "Oui, c’est même le format conseillé. La Journée IA se tient par site, par service ou par équipe, avec jusqu’à 15 personnes formées. Le responsable du périmètre réserve l’appel, l’audit porte sur vos tâches réelles et le rapport lui donne de quoi décider de la suite en interne.",
      },
      {
        q: "Comment respectez-vous notre politique de sécurité ?",
        r: "Les usages proposés se limitent aux outils autorisés par votre groupe. Pendant l’audit, nous listons les données qui ne doivent pas sortir et nous en tenons compte dans chaque recommandation. Vos équipes sécurité et juridique peuvent relire le rapport et les règles proposées avant toute mise en œuvre.",
      },
      {
        q: "Que se passe-t-il après un premier périmètre ?",
        r: "Vous décidez. Le rapport donne les gains identifiés et un plan sur 90 jours pour le périmètre audité. Si d’autres sites, services ou équipes veulent suivre la même démarche, chaque intervention fait l’objet d’un devis, établi à partir de votre organisation et de vos priorités.",
      },
      {
        q: "Pouvez-vous aider sur l’AI Act ?",
        r: "La formation explique les obligations qui concernent les usages de l’équipe, et l’IA aide à les recenser et à documenter leur niveau de risque. Ce travail prépare celui de vos juristes et de votre service conformité, qui gardent la décision finale sur la classification et les mesures à prendre.",
      },
    ],
    lienAudit: null,
    perimetre: "La Journée IA se tient par site, par service ou par équipe ; au-delà, sur mesure.",
  },
  {
    slug: "associations",
    court: "Associations",
    picto: "p-sun",
    fil: "Associations",
    pastille: "Pour les associations",
    titreMeta: "IA pour les associations : plus de mission · Axion-IA.com",
    descriptionMeta:
      "Subventions, adhésions, dons, synthèses pour le bureau : l’IA allège l’administratif de votre association. Journée IA dans vos locaux, partout en France.",
    ogAlt: "L’IA pour les associations : plus d’énergie pour la mission, Axion-IA.com",
    h1: {
      avant: "L’IA pour les associations : plus d’énergie pour la ",
      accent: "mission",
      apres: "",
    },
    bref: "Axion-IA.com aide les associations à alléger l’administratif : dossiers de subvention, adhésions, dons, synthèses pour le bureau, communication. Salariés et bénévoles retrouvent du temps pour la mission, et chaque décision reste celle de vos instances.",
    illAlt:
      "Illustration : un local associatif avec des bénévoles, un tableau de liège, un dossier de subvention validé et une urne à dons",
    audience: {
      type: "Audience",
      nom: "Associations employeuses, salariés et bénévoles",
      min: null,
      max: null,
    },
    gains: [
      {
        icone: "p-rentabilite",
        titre: "Rentabilité des projets",
        texte:
          "Des charges mieux tenues : abonnements en double et contrats à renégocier sont repérés.",
      },
      {
        icone: "p-croissance",
        titre: "Ressources",
        texte:
          "Des subventions qui ne passent plus à la trappe et des adhésions renouvelées à temps.",
      },
      {
        icone: "p-masse",
        titre: "Masse salariale mieux pilotée",
        texte: "Les salariés se consacrent aux actions, pas à la saisie des adhésions.",
      },
      {
        icone: "p-productivite",
        titre: "Productivité",
        texte: "Les bénévoles passent moins de soirées sur les tableaux et les relances.",
      },
      {
        icone: "p-reactivite",
        titre: "Temps",
        texte: "Un bureau qui reçoit des synthèses prêtes avant chaque réunion.",
      },
    ],
    taches: [
      {
        icone: "t-folder-check",
        titre: "Dossiers de subvention",
        avant: "Des aides qui passent à côté",
        apres: "L’IA repère les dispositifs, prépare le dossier et rappelle les échéances.",
        gardeFou: "Aucune promesse d’obtention.",
        fiche: "dossiers-de-subventions",
      },
      {
        icone: "t-mail",
        titre: "Campagnes d’e-mails automatiques",
        avant: "Relances d’adhésion oubliées",
        apres:
          "Bienvenue, renouvellement d’adhésion, rappel d’événement : les messages partent au bon moment.",
        gardeFou: "Consentement et désinscription respectés.",
        fiche: "campagnes-e-mail-automatiques",
      },
      {
        icone: "t-euro",
        titre: "Adhésions et dons encaissés",
        avant: "Tableaux tenus à la main",
        apres:
          "L’IA rapproche les paiements, met à jour la liste des adhérents et prépare les reçus.",
        gardeFou: "Reçus fiscaux validés par le trésorier.",
        fiche: "adhesions-et-dons",
      },
      {
        icone: "t-doc",
        titre: "Synthèses pour le bureau",
        avant: "Des dossiers trop longs à lire",
        apres:
          "L’IA résume chaque dossier en une page avant le bureau ou le conseil d’administration.",
        gardeFou: "Les décisions restent aux instances.",
        fiche: "syntheses-pour-les-decideurs",
      },
      {
        icone: "t-megaphone",
        titre: "Publications sur les réseaux",
        avant: "Une page qui dort",
        apres: "L’IA propose des publications à partir de vos actions et de vos photos.",
        gardeFou: "Chaque publication est validée.",
        fiche: "publications-reseaux-sociaux",
      },
      {
        icone: "t-search",
        titre: "Chasse aux charges",
        avant: "Abonnements jamais revus",
        apres:
          "L’IA repère doublons, hausses et contrats à renégocier, puis prépare les courriers.",
        gardeFou: "Aucune résiliation automatique.",
        fiche: "reduire-les-charges",
      },
    ],
    enjeuxTitre: {
      avant: "Salariés et bénévoles, une même ",
      accent: "équipe",
      apres: "",
    },
    enjeuxIntro:
      "Une association repose sur peu de salariés, des bénévoles au temps compté et des instances élues. L’IA doit s’adapter à cette organisation, pas l’inverse.",
    enjeux: [
      {
        titre: "Des bénévoles formés aussi",
        texte:
          "La formation de l’après-midi peut réunir salariés et bénévoles. Chacun repart avec des usages simples, à reprendre chez lui comme au local.",
      },
      {
        titre: "La gouvernance respectée",
        texte:
          "Synthèses, courriers et publications sont préparés par l’IA, puis validés par le bureau, le trésorier ou la personne désignée. Les statuts et les décisions restent votre affaire.",
      },
      {
        titre: "Des données sensibles protégées",
        texte:
          "Adhérents, donateurs, bénéficiaires : l’audit trace ce qui peut être confié à un outil et ce qui doit rester dans vos fichiers, avec des règles faciles à transmettre.",
      },
    ],
    etapes: [
      "Un spécialiste de l’équipe vient dans vos locaux et passe en revue l’administratif avec la direction ou le bureau.",
      "Quatre heures de pratique pour salariés et bénévoles, sur vos propres dossiers, avec une attestation pour chacun.",
      "Les gains identifiés, un plan sur 90 jours et des règles d’usage à présenter à votre conseil d’administration.",
    ],
    faq: [
      {
        q: "Comment une association peut-elle financer la Journée IA ?",
        r: "La Journée IA coûte {{PRIX}}, un montant connu d’avance. Selon leur situation, des associations la financent sur leur budget de formation ou de fonctionnement. Lors du premier échange, gratuit et sans engagement, nous vous indiquons les documents utiles pour présenter la dépense à votre bureau.",
      },
      {
        q: "Les bénévoles peuvent-ils participer à la formation ?",
        r: "Oui. L’après-midi réunit jusqu’à 15 personnes, salariés et bénévoles mélangés. Chacun travaille sur les tâches qu’il assure réellement : adhésions, communication, dossiers, trésorerie. Tous repartent avec une attestation et des usages simples, qu’ils peuvent refaire seuls avec les outils qu’ils utilisent déjà.",
      },
      {
        q: "L’IA peut-elle obtenir des subventions à notre place ?",
        r: "Non, et personne ne peut le promettre. L’IA repère les dispositifs qui correspondent à vos actions, prépare les dossiers à partir de vos documents et rappelle les échéances. Votre équipe relit, complète et dépose. Vous laissez moins d’aides passer à côté, sans changer qui décide et qui signe.",
      },
      {
        q: "Comment protéger les données de nos adhérents ?",
        r: "Rien ne part sans votre accord. L’audit distingue ce qui peut être confié à un outil et ce qui doit rester dans vos fichiers : coordonnées des adhérents, dons, situation des bénéficiaires. Vous repartez avec des règles simples, à faire adopter par le bureau et à transmettre aux bénévoles.",
      },
    ],
    lienAudit: null,
    perimetre: null,
  },
  {
    slug: "administrations",
    court: "Administrations",
    picto: "p-mairie",
    fil: "Administrations",
    pastille: "Pour les administrations",
    titreMeta: "IA pour les administrations : usagers servis · Axion-IA.com",
    descriptionMeta:
      "Courriers des usagers, accueil, analyse des offres, veille : l’IA prépare, l’agent décide. Journée IA pour les administrations, partout en France.",
    ogAlt: "L’IA pour les administrations : plus de temps pour les usagers, Axion-IA.com",
    h1: {
      avant: "L’IA pour les administrations : plus de temps pour les ",
      accent: "usagers",
      apres: "",
    },
    bref: "Axion-IA.com aide les administrations et les établissements publics à préparer plus vite les courriers, les réponses aux usagers et l’analyse des offres. L’IA prépare, l’agent relit et décide toujours. Rien ne part sans votre accord.",
    illAlt:
      "Illustration : un bâtiment public à colonnes, une pile de courriers triés et un agent qui valide chaque réponse",
    audience: {
      type: "Audience",
      nom: "Administrations de l’État et établissements publics",
      min: null,
      max: null,
    },
    gains: [
      {
        icone: "p-rentabilite",
        titre: "Budget mieux employé",
        texte: "Chaque heure de ressaisie évitée retourne au service rendu, à moyens constants.",
      },
      {
        icone: "p-croissance",
        titre: "Service rendu",
        texte: "Des usagers qui obtiennent une réponse plus rapide et plus claire.",
      },
      {
        icone: "p-masse",
        titre: "Masse salariale mieux pilotée",
        texte:
          "Les agents consacrent leurs compétences aux dossiers qui demandent un examen humain.",
      },
      {
        icone: "p-productivite",
        titre: "Productivité",
        texte:
          "Courriers, classement et analyse des offres avancent plus vite, sans baisse de qualité.",
      },
      {
        icone: "p-reactivite",
        titre: "Temps",
        texte: "Des délais de réponse qui se tiennent, même en période de pointe.",
      },
    ],
    taches: [
      {
        icone: "t-mail",
        titre: "Courriers des usagers",
        avant: "Réponses rédigées une à une",
        apres: "L’IA lit le courrier, retrouve les textes utiles et prépare un projet de réponse.",
        gardeFou: "La décision est prise par un agent.",
        fiche: "repondre-aux-usagers",
      },
      {
        icone: "t-globe",
        titre: "Accueil multilingue",
        avant: "Des usagers mal compris",
        apres: "L’IA traduit à l’accueil et met les documents courants dans la langue de l’usager.",
        gardeFou: "Les démarches sensibles restent humaines.",
        fiche: "accueil-multilingue",
      },
      {
        icone: "t-contract",
        titre: "Analyse des offres reçues",
        avant: "Grilles d’analyse remplies à la main",
        apres: "L’IA met chaque offre reçue face aux critères du règlement de consultation.",
        gardeFou: "Attribution humaine et motivée.",
        fiche: "rediger-un-cahier-des-charges",
      },
      {
        icone: "t-headset",
        titre: "Standard et messagerie",
        avant: "Des appels perdus",
        apres:
          "L’IA répond aux questions courantes, prend les messages et oriente vers le bon service.",
        gardeFou: "Annonce IA ; les urgences vont à un humain.",
        fiche: "repondre-au-telephone",
      },
      {
        icone: "t-folder-check",
        titre: "Classement des documents",
        avant: "Des dossiers introuvables",
        apres: "L’IA range, nomme et indexe ; l’agent retrouve un document en le décrivant.",
        gardeFou: "Les droits d’accès sont respectés.",
        fiche: "classer-et-retrouver-les-documents",
      },
      {
        icone: "t-bell",
        titre: "Veille réglementaire",
        avant: "Textes repérés trop tard",
        apres: "L’IA surveille les textes qui touchent vos missions et résume ce qui change.",
        gardeFou: "Sources officielles uniquement.",
        fiche: "veille-reglementaire",
      },
    ],
    enjeuxTitre: {
      avant: "Le service public, avec ses ",
      accent: "règles",
      apres: "",
    },
    enjeuxIntro:
      "Une administration a ses contraintes : continuité du service, égalité des usagers, règles d’achat, protection des données. L’IA doit s’y plier, et la décision reste toujours à l’agent.",
    enjeux: [
      {
        titre: "L’agent décide",
        texte:
          "L’IA prépare des projets de courriers, des synthèses et des grilles d’analyse. L’agent relit, corrige et signe. Aucun dossier n’est tranché par un outil.",
      },
      {
        titre: "Les données des usagers",
        texte:
          "L’audit précise ce qui peut être confié à un outil et ce qui doit rester dans vos systèmes. Vous repartez avec des règles écrites à transmettre aux agents.",
      },
      {
        titre: "Vos règles d’achat",
        texte:
          "Votre service des achats connaît vos procédures mieux que nous. Dès le premier échange, nous vous transmettons les éléments utiles pour votre dossier.",
      },
    ],
    etapes: [
      "Un spécialiste de l’équipe vient dans vos locaux et passe en revue les tâches du service avec son encadrement.",
      "Quatre heures de pratique pour les agents, sur leurs propres dossiers, avec une attestation pour chacun.",
      "Les gains identifiés, un plan sur 90 jours et une charte d’usage de l’IA adaptée à votre service.",
    ],
    faq: [
      {
        q: "L’IA prend-elle des décisions à la place des agents ?",
        r: "Non, jamais. L’IA prépare des projets de courriers, des résumés de dossiers et des grilles d’analyse. L’agent les relit, les corrige si besoin et décide. Les usages proposés sont choisis pour que la responsabilité reste clairement humaine, comme l’attend aussi l’AI Act pour les usages publics.",
      },
      {
        q: "Comment sont protégées les données des usagers ?",
        r: "Pendant l’audit, nous listons les données traitées par le service et nous distinguons ce qui peut être confié à un outil de ce qui doit rester dans vos systèmes. Les règles proposées tiennent compte de vos obligations et peuvent être relues par votre délégué à la protection des données.",
      },
      {
        q: "Quelle procédure d’achat pour la Journée IA ?",
        r: "Elle dépend de votre établissement et de ses règles internes, que votre service des achats connaît mieux que nous. Le premier échange, en visio ou par téléphone, gratuit et sans engagement, permet de vous transmettre les informations utiles pour constituer votre dossier, avant toute décision de votre part.",
      },
      {
        q: "Quelle différence avec la page collectivités ?",
        r: "La page collectivités s’adresse aux communes, intercommunalités, départements et régions. Celle-ci vise les services de l’État et les établissements publics : courriers des usagers, accueil, achats, documentation. La Journée IA est la même, mais l’audit part toujours des missions et des tâches propres à votre service.",
      },
    ],
    lienAudit: null,
    perimetre: null,
  },
  {
    slug: "federations",
    court: "Fédérations et chambres",
    picto: "p-talk",
    fil: "Fédérations et chambres",
    pastille: "Pour les fédérations et chambres",
    titreMeta: "IA pour les fédérations et chambres · Axion-IA.com",
    descriptionMeta:
      "Réponses aux adhérents, veille réglementaire, lettres d’information : l’IA prépare, vos équipes valident. Journée IA pour fédérations et chambres.",
    ogAlt: "Fédérations, confédérations : des adhérents mieux servis grâce à l’IA, Axion-IA.com",
    h1: {
      avant: "Fédérations, confédérations : des adhérents mieux servis grâce à l’",
      accent: "IA",
      apres: "",
    },
    bref: "Axion-IA.com aide les fédérations, confédérations et chambres à mieux servir leurs adhérents : réponses aux questions, veille réglementaire, lettres d’information, préparation des réunions. L’IA prépare, vos équipes valident les positions. Rien ne part sans votre accord.",
    illAlt:
      "Illustration : une tête de réseau au centre, reliée à des adhérents de tous métiers, des courriers en chemin",
    audience: {
      type: "Audience",
      nom: "Fédérations, confédérations, chambres et têtes de réseau professionnelles",
      min: null,
      max: null,
    },
    gains: [
      {
        icone: "p-rentabilite",
        titre: "Rentabilité",
        texte: "Un service aux adhérents plus riche, avec les moyens actuels de la tête de réseau.",
      },
      {
        icone: "p-croissance",
        titre: "Adhésions",
        texte:
          "Des adhérents mieux servis, qui voient plus nettement ce que leur apporte leur adhésion.",
      },
      {
        icone: "p-masse",
        titre: "Masse salariale mieux pilotée",
        texte:
          "Juristes et chargés de mission se concentrent sur l’expertise, pas sur les réponses répétées.",
      },
      {
        icone: "p-productivite",
        titre: "Productivité",
        texte: "Une veille réglementaire résumée une fois, puis partagée à tout le réseau.",
      },
      {
        icone: "p-reactivite",
        titre: "Temps",
        texte: "Des réunions préparées et plus courtes, avec des documents prêts à l’avance.",
      },
    ],
    taches: [
      {
        icone: "t-chat",
        titre: "Réponses aux adhérents",
        avant: "Les mêmes questions, chaque semaine",
        apres:
          "L’IA prépare des réponses à partir de vos notes, de vos guides et de vos positions.",
        gardeFou: "Positions validées par le bureau.",
        fiche: "repondre-aux-adherents",
      },
      {
        icone: "t-bell",
        titre: "Veille réglementaire de branche",
        avant: "Textes lus par chacun, chacun de son côté",
        apres: "L’IA repère les textes qui touchent votre branche et rédige une note de synthèse.",
        gardeFou: "Sources officielles uniquement.",
        fiche: "veille-reglementaire",
      },
      {
        icone: "t-mail",
        titre: "Lettre d’information personnalisée",
        avant: "Une lettre identique pour tous",
        apres: "L’IA adapte chaque envoi au métier, à la taille ou à la région de l’adhérent.",
        gardeFou: "Consentement RGPD, désinscription en un clic.",
        fiche: "e-mails-de-masse-personnalises",
      },
      {
        icone: "t-cal",
        titre: "Réunions préparées",
        avant: "Ordres du jour bouclés au dernier moment",
        apres: "L’IA assemble l’ordre du jour, les documents et les points à trancher.",
        gardeFou: "Le président garde la main sur l’ordre du jour.",
        fiche: "preparer-les-reunions",
      },
      {
        icone: "t-search",
        titre: "Veille sur votre secteur",
        avant: "Signaux repérés trop tard",
        apres: "L’IA suit les publications, les acteurs et les tendances de votre secteur.",
        gardeFou: "Sources publiques uniquement.",
        fiche: "surveiller-concurrents-et-marche",
      },
      {
        icone: "t-pen",
        titre: "Articles pour les adhérents",
        avant: "Notes techniques difficiles à lire",
        apres: "L’IA transforme une note d’expert en article clair pour les adhérents.",
        gardeFou: "Relecture par un expert.",
        fiche: "rediger-des-articles",
      },
    ],
    enjeuxTitre: {
      avant: "Une tête de réseau au service des ",
      accent: "adhérents",
      apres: "",
    },
    enjeuxIntro:
      "Une fédération, une confédération ou une chambre sert des centaines d’adhérents avec une petite équipe. Chaque question répétée, chaque note réécrite pèse sur l’expertise.",
    enjeux: [
      {
        titre: "Des positions qui restent les vôtres",
        texte:
          "L’IA s’appuie sur vos notes et vos positions validées. Elle n’invente pas de doctrine : toute réponse sensible passe par le bureau ou le service juridique.",
      },
      {
        titre: "Un savoir-faire à diffuser",
        texte:
          "La Journée IA forme d’abord l’équipe de la tête de réseau. Les usages retenus peuvent ensuite être présentés à vos adhérents lors de vos réunions ou de vos événements.",
      },
      {
        titre: "Les adhérents d’abord",
        texte:
          "Lettres, réponses et notes de veille sont adaptées au métier, à la taille et à la région de chaque adhérent, dans le respect de leurs choix d’envoi.",
      },
    ],
    etapes: [
      "Un spécialiste de l’équipe vient au siège et passe en revue le service aux adhérents avec la direction.",
      "Quatre heures de pratique pour permanents et élus, sur vos propres dossiers, avec une attestation pour chacun.",
      "Les gains identifiés, un plan sur 90 jours et des règles d’usage à présenter à vos instances.",
    ],
    faq: [
      {
        q: "L’IA peut-elle répondre seule à nos adhérents ?",
        r: "Elle prépare les réponses, vos équipes les valident. Pour les questions courantes, la réponse s’appuie sur vos guides et vos positions publiées. Tout sujet sensible ou nouveau passe par le service juridique ou par le bureau. Ce qui engage la fédération reste toujours signé par une personne.",
      },
      {
        q: "Pouvez-vous intervenir auprès de nos adhérents ?",
        r: "La Journée IA se tient d’abord pour l’équipe de la tête de réseau, par site, par service ou par équipe. Pour des interventions auprès de vos adhérents ou de plusieurs structures du réseau, nous établissons un devis à partir de votre projet, après un premier échange gratuit et sans engagement.",
      },
      {
        q: "Comment tenir une veille réglementaire fiable ?",
        r: "L’IA ne s’appuie que sur des sources officielles : Journal officiel, textes publiés, sites des autorités. Elle repère les textes qui concernent votre branche et rédige une note de synthèse qui cite ses sources. Vos juristes relisent et décident de ce qui est diffusé au réseau.",
      },
      {
        q: "Nos fichiers d’adhérents sont-ils protégés ?",
        r: "Rien ne part sans votre accord. L’audit précise quelles données peuvent être confiées à un outil et lesquelles restent dans votre base. Les envois personnalisés respectent le consentement de chaque adhérent, avec une désinscription en un clic. Les règles proposées peuvent être relues par votre délégué à la protection des données.",
      },
    ],
    lienAudit: null,
    perimetre: "La Journée IA se tient par site, par service ou par équipe ; au-delà, sur mesure.",
  },
];

/** Le prix est LU de `pricing.ts` (jeton `{{PRIX}}`), jamais écrit en dur dans le texte. */
const resoudre = (t: string): string => t.replaceAll("{{PRIX}}", formatTierPrice(JOURNEE_IA_TIER));

export const PAGES_POUR: readonly PagePour[] = PAGES_BRUTES.map((p) => ({
  ...p,
  faq: p.faq.map((x) => ({ q: x.q, r: resoudre(x.r) })),
}));

export function pageParSlug(slug: string): PagePour | undefined {
  return PAGES_POUR.find((p) => p.slug === slug);
}
