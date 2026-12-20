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

/** Titre de section : un mot d'accent en italique (le texte avant et après garde ses espaces). */
export interface TitreAccent2027 {
  readonly avant: string;
  readonly accent: string;
  readonly apres: string;
}

export interface Secteur2027 {
  readonly slug: ClientSectorSlug;
  readonly label: string;
  readonly pic: string;
  readonly teinte: string;
  readonly exemple: string;
  /** Libellé en minuscule en milieu de phrase (pastille, aria-label, titres du gabarit croisé). */
  readonly mid: string;
  /** « la santé », « le BTP » : après « Vos questions sur l'IA dans … » et dans le titre du gabarit croisé. */
  readonly dans: string;
  readonly h1: string;
  readonly titreMeta: string;
  readonly descriptionMeta: string;
  /** « En bref » (30 à 45 mots), visible sous le H1 sur tous les écrans. */
  readonly bref: string;
  /** Cinq tâches variées, jamais le trio (registre : banque d'exemples). */
  readonly taches: readonly Tache2027[];
  /** Panneaux « Aujourd'hui » / « Avec l'IA » de la fiche (distincts des cartes de tâches). */
  readonly avant: string;
  readonly apres: string;
  /** Exemple avant / après du gabarit croisé. */
  readonly exempleAvant: string;
  readonly exempleApres: string;
  readonly lexique: readonly string[];
  /** Quatre questions propres au secteur (FAQPage = texte visible). */
  readonly faq: readonly { readonly q: string; readonly r: string }[];
  readonly alt: string;
  readonly credit: { readonly nom: string; readonly url: string };
  readonly titreAvantApres: TitreAccent2027;
  readonly titreFaq: TitreAccent2027;
}

export const SECTEURS_2027: readonly Secteur2027[] = [
  {
    slug: "comptabilite_finance",
    label: "Comptabilité & finance",
    pic: "p-chart",
    teinte: "safran2",
    exemple: "Rapprochement bancaire",
    mid: "comptabilité & finance",
    dans: "la comptabilité",
    h1: "L’IA pour experts-comptables\u00a0: moins de saisie, plus de conseil",
    titreMeta: "IA pour experts-comptables et DAF · Axion-IA.com",
    descriptionMeta:
      "Pièces, rapprochements, veille fiscale : l’IA prépare, vous contrôlez. Journée IA dans vos locaux, partout en France, pour cabinets comptables et DAF.",
    bref: "Axion-IA.com forme les cabinets comptables et directions financières à l’IA, dans vos locaux, partout en France. Pièces, rapprochements, veille réglementaire\u00a0: l’IA prépare, vos collaborateurs contrôlent. Rien ne part sans vous.",
    taches: [
      {
        icone: "p-doc",
        titre: "Pièces manquantes",
        avant: "Un e-mail par client",
        apres: "L’IA prépare les relances, vous les envoyez.",
      },
      {
        icone: "p-doc",
        titre: "Saisie des factures",
        avant: "Ressaisie à la main",
        apres: "L’IA pré-saisit la pièce lue, vous contrôlez.",
      },
      {
        icone: "p-doc",
        titre: "Rapprochement bancaire",
        avant: "Pointage ligne à ligne",
        apres: "L’IA propose les appariements, vous validez.",
      },
      {
        icone: "p-loupe",
        titre: "Veille fiscale et sociale",
        avant: "Abonnements jamais lus",
        apres: "L’IA résume ce qui concerne chaque type de client.",
      },
      {
        icone: "p-cal",
        titre: "Planning de clôture",
        avant: "Un tableur à refaire",
        apres: "L’IA propose un planning, vous l’ajustez.",
      },
    ],
    avant: "Un dossier client rouvert dix fois avant la clôture.",
    apres: "L’IA liste ce qui manque. Vous relancez.",
    exempleAvant: "Une réponse à un client réécrite à chaque fois.",
    exempleApres: "L’IA propose la réponse. Vous la relisez.",
    lexique: [
      "rapprochement bancaire",
      "lettrage",
      "liasse fiscale",
      "FEC",
      "pièces justificatives",
    ],
    faq: [
      {
        q: "Nos clients envoient leurs pièces dans tous les formats\u00a0: l’IA peut-elle suivre\u00a0?",
        r: "La Journée IA examine avec vous les formats de pièces\u00a0: lesquels se lisent déjà bien, lesquels demandent un contrôle, et par lesquels commencer. On part de vos vraies pièces, celles de vos clients, pas d’exemples théoriques, pour que le résultat se mesure en heures gagnées dans votre cabinet.",
      },
      {
        q: "Qui reste responsable des écritures\u00a0?",
        r: "Le cabinet reste responsable des écritures. L’IA prépare, votre collaborateur relit et valide\u00a0: rien n’est enregistré sans lui. Le contrôle humain reste au même endroit qu’aujourd’hui, et la responsabilité professionnelle du cabinet ne change pas. L’IA fait gagner du temps sur la préparation, pas sur la vérification, qui reste la vôtre.",
      },
      {
        q: "Faut-il changer de logiciel comptable\u00a0?",
        r: "Non, changer de logiciel comptable n’est pas nécessaire. La Journée IA part des outils que vous utilisez déjà et indique ce qui peut s’y brancher simplement, sans changer vos habitudes de travail. Si un outil ne se prête pas à l’IA, on vous le dit franchement, et on cherche d’abord ce qui apporte un gain sans rien remplacer.",
      },
      {
        q: "Que devient la confidentialité des dossiers de mes clients\u00a0?",
        r: "La confidentialité des dossiers est un point central de la journée\u00a0: ce qui peut être confié à un outil, avec quelles précautions, et ce qui doit rester chez vous. Vous repartez avec des règles simples à donner à vos collaborateurs, adaptées à la façon dont votre cabinet travaille avec ses clients.",
      },
    ],
    alt: "Mains sur un carnet à spirale près d’un ordinateur portable, lunettes posées sur un bureau clair",
    credit: {
      nom: "Marissa Grootes",
      url: "https://unsplash.com/@marissacristina?utm_source=axion-ia&utm_medium=referral",
    },
    titreAvantApres: { avant: "Ce qui change, en un coup d’", accent: "œil", apres: "" },
    titreFaq: { avant: "Vos ", accent: "questions", apres: " sur l’IA dans la comptabilité" },
  },
  {
    slug: "btp_immobilier",
    label: "BTP & immobilier",
    pic: "p-hat",
    teinte: "peche",
    exemple: "Planning des chantiers",
    mid: "BTP & immobilier",
    dans: "le BTP",
    h1: "BTP\u00a0: moins de papier, plus de chantier avec l’IA",
    titreMeta: "IA pour le BTP et l’immobilier · Axion-IA.com",
    descriptionMeta:
      "Planning, appels d’offres, attestations : l’IA prépare, vous décidez. Journée IA dans vos locaux, partout en France, pour le BTP et l’immobilier.",
    bref: "Axion-IA.com forme les entreprises du bâtiment et de l’immobilier à l’IA, dans vos locaux, partout en France. Plannings, appels d’offres, chantiers\u00a0: l’IA prépare, vous relisez et vous décidez. Rien ne part sans vous.",
    taches: [
      {
        icone: "p-cal",
        titre: "Planning des chantiers",
        avant: "Refait à chaque aléa",
        apres: "L’IA propose un planning révisé, vous arbitrez.",
      },
      {
        icone: "p-doc",
        titre: "Mémoire technique",
        avant: "Les mêmes pièces recomposées",
        apres: "L’IA prépare la trame, vous complétez.",
      },
      {
        icone: "p-bell",
        titre: "Attestations et assurances",
        avant: "Relevés à la main",
        apres: "L’IA vous alerte avant chaque échéance.",
      },
      {
        icone: "p-photo",
        titre: "Photos de chantier",
        avant: "Dispersées dans les téléphones",
        apres: "L’IA classe les photos et liste les réserves.",
      },
      {
        icone: "p-mail",
        titre: "Demandes reçues du site",
        avant: "Appels hors cible",
        apres: "L’IA pose les questions avant votre rappel.",
      },
    ],
    avant: "Un compte rendu de réunion de chantier tapé le soir.",
    apres: "L’IA rédige la trame, vous corrigez.",
    exempleAvant: "Un dossier de consultation relu page à page.",
    exempleApres: "L’IA signale les pièces à vérifier. Vous tranchez.",
    lexique: ["appel d’offres", "CCTP", "DPGF", "maître d’ouvrage", "conducteur de travaux"],
    faq: [
      {
        q: "Mes données de chantier sont-elles protégées\u00a0?",
        r: "Vos données de chantier restent les vôtres. La Journée IA vérifie ce qui peut être confié à un outil. Elle vérifie aussi ce qui doit rester chez vous\u00a0: prix, marges, plans, vos informations clients. Vous repartez avec des règles claires.",
      },
      {
        q: "L’IA fixe-t-elle mes prix\u00a0?",
        r: "Non, l’IA ne fixe pas vos prix\u00a0: ils restent ceux de votre entreprise. L’IA prépare la trame d’un chiffrage ou d’un mémoire technique à partir de vos références, vous décidez des chiffres et de ce qui part chez le client. Rien n’est envoyé sans votre relecture, et vous gardez la main sur chaque devis.",
      },
      {
        q: "Cela convient-il à une petite entreprise du bâtiment\u00a0?",
        r: "Oui, la Journée IA convient à une petite entreprise du bâtiment. Elle se déroule chez vous, avec vous et vos équipes, que vous soyez trois ou cinquante. Les tâches examinées sont les vôtres\u00a0: plannings, pièces d’appel d’offres, gestion des échéances. Le déroulé tient compte de vos contraintes de chantier, pas d’un modèle pensé pour les grands groupes.",
      },
      {
        q: "Les équipes sur les chantiers sont-elles concernées\u00a0?",
        r: "Oui, les équipes de chantier peuvent participer à la Journée IA. Photos de chantier, comptes rendus et réserves sont des tâches de terrain que l’IA peut aider à classer et à rédiger. La journée se déroule chez vous\u00a0: conducteurs de travaux, assistants et chefs d’équipe peuvent y participer, jusqu’à 15 personnes.",
      },
    ],
    alt: "Vue aérienne d’un chantier avec une équipe en gilets de couleur sur une dalle",
    credit: {
      nom: "Scott Blake",
      url: "https://unsplash.com/@sunburned_surveyor?utm_source=axion-ia&utm_medium=referral",
    },
    titreAvantApres: {
      avant: "Compte rendu de chantier, avant et ",
      accent: "avec",
      apres: " l’IA",
    },
    titreFaq: { avant: "Vos ", accent: "questions", apres: " sur l’IA dans le BTP" },
  },
  {
    slug: "restauration_hotellerie",
    label: "Restauration & hôtellerie",
    pic: "p-fork",
    teinte: "mocha",
    exemple: "Planning du personnel",
    mid: "restauration & hôtellerie",
    dans: "l’hôtellerie et la restauration",
    h1: "L’IA pour hôtels et restaurants\u00a0: planning sans dimanche soir",
    titreMeta: "IA pour hôtels et restaurants · Axion-IA.com",
    descriptionMeta:
      "Planning, avis clients, demandes de groupes : l’IA prépare, vous validez. Journée IA dans vos locaux, partout en France, pour hôtels et restaurants.",
    bref: "Axion-IA.com forme les restaurants et les hôtels à l’IA, dans vos locaux, partout en France. Planning, avis clients, demandes de groupes\u00a0: l’IA prépare un brouillon, vous validez. Rien ne part sans vous.",
    taches: [
      {
        icone: "p-cal",
        titre: "Planning du personnel",
        avant: "Le tableur du dimanche soir",
        apres: "L’IA propose le planning, vous l’ajustez.",
      },
      {
        icone: "p-mail",
        titre: "Avis des clients",
        avant: "Réponses en retard",
        apres: "L’IA prépare les réponses, vous les validez.",
      },
      {
        icone: "p-mail",
        titre: "Demandes de groupes",
        avant: "Appels et e-mails épars",
        apres: "L’IA prépare les réponses, vous validez.",
      },
      {
        icone: "p-doc",
        titre: "Fiches allergènes",
        avant: "Documents éparpillés",
        apres: "L’IA aide à tenir les fiches à jour, une personne valide.",
      },
      {
        icone: "p-doc",
        titre: "Carte en plusieurs langues",
        avant: "Traduction à la main",
        apres: "L’IA propose les traductions, le chef les relit.",
      },
    ],
    avant: "Des avis clients sans réponse pendant des semaines.",
    apres: "L’IA propose des réponses. Vous publiez.",
    exempleAvant: "Une demande de groupe traitée par téléphone et par mail.",
    exempleApres: "L’IA prépare la proposition. Vous validez.",
    lexique: ["planning", "couverts", "taux d’occupation", "réservation de groupe", "coup de feu"],
    faq: [
      {
        q: "Les allergènes sont-ils gérés par l’IA\u00a0?",
        r: "L’IA aide à tenir les fiches à jour\u00a0; c’est toujours une personne de votre équipe qui relit et valide ce qui concerne les allergènes. Cette responsabilité ne se délègue pas. La Journée IA vous montre où l’IA fait gagner du temps sans jamais remplacer le contrôle humain sur la sécurité des clients.",
      },
      {
        q: "Faut-il arrêter le service pour la journée\u00a0?",
        r: "Non, il n’est pas nécessaire d’arrêter le service. Le déroulé est organisé avec vous pour respecter vos horaires de service et vos périodes de forte activité. La journée se déroule chez vous, avec les personnes que vous choisissez, au moment qui vous convient le mieux, de façon à ne pas désorganiser la salle, la cuisine ni la réception.",
      },
      {
        q: "L’IA peut-elle répondre aux avis en ligne\u00a0?",
        r: "L’IA prépare des brouillons de réponses dans le ton de votre établissement\u00a0; vous relisez, ajustez et publiez vous-même. Rien n’est posté sans votre accord. C’est une tâche répétitive où le gain se voit vite, et la Journée IA vous montre comment la mettre en place simplement.",
      },
      {
        q: "Cela convient-il à un seul établissement\u00a0?",
        r: "Oui, la Journée IA convient à un seul établissement. Un restaurant, un hôtel ou un petit traiteur a les mêmes tâches répétitives qu’un groupe\u00a0: commandes, plannings, avis, fiches de poste. La journée se déroule chez vous, sur vos propres tâches, et le dirigeant repart avec des priorités classées, même à la tête d’une petite équipe.",
      },
    ],
    alt: "Un cuisinier prépare des plats dans une cuisine professionnelle",
    credit: {
      nom: "Pylyp Sukhenko",
      url: "https://unsplash.com/@novokayn?utm_source=axion-ia&utm_medium=referral",
    },
    titreAvantApres: { avant: "Ce qui change, en un coup d’", accent: "œil", apres: "" },
    titreFaq: {
      avant: "Vos ",
      accent: "questions",
      apres: " sur l’IA dans l’hôtellerie et la restauration",
    },
  },
  {
    slug: "sante_medecine",
    label: "Santé & médecine",
    pic: "p-cross",
    teinte: "sable",
    exemple: "Rendez-vous et courriers",
    mid: "santé & médecine",
    dans: "la santé",
    h1: "L’IA pour les professionnels de santé\u00a0: moins d’administratif",
    titreMeta: "IA pour la santé : moins d’administratif · Axion-IA.com",
    descriptionMeta:
      "Rendez-vous, courriers, planning : l’IA prépare, le praticien valide. Journée IA dans vos locaux, partout en France, pour les professionnels de santé.",
    bref: "Axion-IA.com forme les professionnels de santé à l’IA, dans vos locaux, partout en France. Rendez-vous, courriers, planning\u00a0: l’IA prépare, le praticien relit et valide, sans données de patients. Rien ne part sans vous.",
    taches: [
      {
        icone: "p-cal",
        titre: "Prise de rendez-vous",
        avant: "Standard saturé",
        apres: "L’IA propose des créneaux, le secrétariat valide.",
      },
      {
        icone: "p-doc",
        titre: "Courriers administratifs",
        avant: "Rédigés un à un",
        apres: "L’IA pré-remplit les courriers, vous les relisez.",
      },
      {
        icone: "p-cal",
        titre: "Planning des équipes",
        avant: "À la main",
        apres: "L’IA propose un planning, vous l’ajustez.",
      },
      {
        icone: "p-loupe",
        titre: "Veille réglementaire",
        avant: "Circulaires lues en diagonale",
        apres: "L’IA résume ce qui vous concerne.",
      },
      {
        icone: "p-loupe",
        titre: "Protocoles et qualité",
        avant: "Classeurs introuvables",
        apres: "L’IA retrouve le protocole depuis une simple question.",
      },
    ],
    avant: "Les mêmes messages de rappel écrits chaque semaine.",
    apres: "L’IA prépare les rappels. Le cabinet envoie.",
    exempleAvant: "Un courrier de suite rédigé de zéro.",
    exempleApres: "L’IA propose le courrier. Le praticien le relit.",
    lexique: ["secrétariat médical", "agenda", "courrier au confrère", "CPAM", "secret médical"],
    faq: [
      {
        q: "Faut-il confier des données de patients à l’IA\u00a0?",
        r: "Non, pas de données de patients à confier à l’IA pour commencer. La Journée IA travaille sur les tâches administratives\u00a0: rendez-vous, courriers, planning, relances. Elle examine avec vous ce qui peut être confié à un outil. Elle examine aussi ce qui doit rester dans votre cabinet, pour que le secret médical reste intact.",
      },
      {
        q: "L’IA fait-elle de l’aide au diagnostic\u00a0?",
        r: "Non, la Journée IA ne fait pas d’aide au diagnostic. Le travail porte sur l’organisation et l’administratif, jamais sur les décisions de soin, qui restent celles des professionnels de santé. L’IA prépare des courriers, des comptes rendus et des messages\u00a0; une personne de votre équipe relit et valide chacun d’eux avant qu’il ne parte vers un patient.",
      },
      {
        q: "Cela concerne-t-il aussi un petit cabinet\u00a0?",
        r: "Oui, la Journée IA concerne aussi un petit cabinet\u00a0: il a les mêmes tâches administratives qu’une clinique\u00a0: rendez-vous, courriers, planning. La journée se déroule chez vous, avec le praticien et son équipe, sans bouleverser vos consultations. Les priorités sont classées pour que vous sachiez par où commencer.",
      },
      {
        q: "Les secrétaires et assistants médicaux sont-ils concernés\u00a0?",
        r: "Oui, les secrétaires et assistants médicaux sont souvent les premiers concernés. Prise de rendez-vous, rappels, courriers, tri des messages\u00a0: l’IA prépare, la secrétaire contrôle. La formation de l’après-midi se fait sur leurs propres tâches, jusqu’à 15 personnes, avec les mots du métier.",
      },
    ],
    alt: "Équipe soignante en tenue de bloc réunie autour d’un plan de travail",
    credit: {
      nom: "Piron Guillaume",
      url: "https://unsplash.com/@gpiron?utm_source=axion-ia&utm_medium=referral",
    },
    titreAvantApres: { avant: "Ce qui change, en un coup d’", accent: "œil", apres: "" },
    titreFaq: { avant: "Vos ", accent: "questions", apres: " sur l’IA dans la santé" },
  },
  {
    slug: "juridique",
    label: "Juridique",
    pic: "p-scale",
    teinte: "encre",
    exemple: "Comparaison de contrats",
    mid: "juridique",
    dans: "les métiers du droit",
    h1: "L’IA pour avocats, notaires et juristes\u00a0: moins de répétition",
    titreMeta: "IA pour avocats, notaires et juristes · Axion-IA.com",
    descriptionMeta:
      "Courriers types, contrats, délais : l’IA prépare, vous révisez. Journée IA dans vos locaux, partout en France, pour avocats, notaires et juristes.",
    bref: "Axion-IA.com forme les cabinets d’avocats, les notaires et les directions juridiques à l’IA, dans vos locaux, partout en France. L’IA prépare, vous révisez et vous signez. Rien ne part sans vous.",
    taches: [
      {
        icone: "p-doc",
        titre: "Courriers types",
        avant: "Rédigés à chaque fois",
        apres: "L’IA prépare la trame, vous la relisez entièrement.",
      },
      {
        icone: "p-doc",
        titre: "Comparaison de contrats",
        avant: "Relecture ligne à ligne",
        apres: "L’IA liste les différences, vous les vérifiez.",
      },
      {
        icone: "p-bell",
        titre: "Gestion des délais",
        avant: "Agendas dispersés",
        apres: "L’IA centralise les rappels de délais.",
      },
      {
        icone: "p-doc",
        titre: "Pièces d’un dossier",
        avant: "Allers-retours d’e-mails",
        apres: "L’IA demande la liste des pièces en une fois.",
      },
      {
        icone: "p-loupe",
        titre: "Veille sur votre matière",
        avant: "Abonnements non lus",
        apres: "L’IA résume les changements utiles à votre matière.",
      },
    ],
    avant: "Un échéancier de délais tenu dans un tableur.",
    apres: "L’IA rappelle les échéances. Vous agissez.",
    exempleAvant: "Une note de synthèse refaite pour chaque dossier.",
    exempleApres: "L’IA propose un plan. Vous le corrigez.",
    lexique: ["jurisprudence", "acte", "contentieux", "conclusions", "barreau"],
    faq: [
      {
        q: "Le secret professionnel est-il préservé\u00a0?",
        r: "Le secret professionnel est un point central de la journée\u00a0: ce qui peut être confié à un outil, avec quelles précautions. Et ce qui ne le sera jamais. Vous repartez avec des règles précises pour votre cabinet ou votre étude, à donner à vos collaborateurs, avant tout usage de l’IA sur un dossier.",
      },
      {
        q: "L’IA peut-elle rédiger des actes ou des conclusions\u00a0?",
        r: "L’IA prépare des trames et des brouillons à partir de vos modèles\u00a0; vous relisez, corrigez et signez. Le jugement juridique reste le vôtre, et rien ne sort du cabinet sans votre validation. L’IA fait gagner du temps sur la mise en forme et la recherche, jamais sur l’analyse.",
      },
      {
        q: "Cela convient-il à un petit cabinet ou à une étude\u00a0?",
        r: "Oui, la Journée IA convient à un petit cabinet. Elle part de vos tâches répétitives, quelle que soit la taille de l’équipe, et reste chez vous, avec vos collaborateurs. Un cabinet de deux ou trois personnes y trouve autant de tâches à alléger qu’une grande structure\u00a0: courriers, relances, tri des pièces, gestion des échéances.",
      },
      {
        q: "Faut-il changer de logiciel métier\u00a0?",
        r: "Non, changer de logiciel métier n’est pas nécessaire. La Journée IA part des outils que vous utilisez déjà et indique ce qui peut s’y brancher simplement. Si un logiciel ne s’y prête pas, on vous le dit, et on cherche ce qui apporte un gain sans rien remplacer ni modifier la façon dont vos dossiers sont tenus.",
      },
    ],
    alt: "Vieux livres reliés dans une bibliothèque en bois éclairée",
    credit: {
      nom: "Clarisse Meyer",
      url: "https://unsplash.com/@clarissemeyer?utm_source=axion-ia&utm_medium=referral",
    },
    titreAvantApres: { avant: "Ce qui change, en un coup d’", accent: "œil", apres: "" },
    titreFaq: { avant: "Vos ", accent: "questions", apres: " sur l’IA dans les métiers du droit" },
  },
  {
    slug: "commerce_retail",
    label: "Commerce & retail",
    pic: "p-bag",
    teinte: "brique",
    exemple: "Fiches produits",
    mid: "commerce & retail",
    dans: "le commerce",
    h1: "L’IA pour commerçants\u00a0: fiches produits et réassort mieux tenus",
    titreMeta: "IA pour commerçants et e-commerçants · Axion-IA.com",
    descriptionMeta:
      "Fiches produits, avis clients, réassort : l’IA prépare, vous validez. Journée IA dans vos locaux, partout en France, pour commerces et e-commerçants.",
    bref: "Axion-IA.com forme les commerces, les enseignes et les e-commerçants à l’IA, dans vos locaux, partout en France. Fiches produits, avis, réassort\u00a0: l’IA prépare, vous relisez avant publication. Rien ne part sans vous.",
    taches: [
      {
        icone: "p-doc",
        titre: "Fiches produits",
        avant: "Écrites une à une",
        apres: "L’IA rédige un brouillon, vous relisez.",
      },
      {
        icone: "p-box",
        titre: "Réassort",
        avant: "Tableur et intuition",
        apres: "L’IA propose les commandes, vous les validez.",
      },
      {
        icone: "p-mail",
        titre: "Avis clients",
        avant: "Réponses oubliées",
        apres: "L’IA prépare un brouillon, vous le validez.",
      },
      {
        icone: "p-mail",
        titre: "Questions de livraison",
        avant: "Un e-mail à la fois",
        apres: "L’IA prépare les réponses sur la livraison.",
      },
      {
        icone: "p-cal",
        titre: "Planning des vendeurs",
        avant: "À la main",
        apres: "L’IA propose un planning, vous l’ajustez.",
      },
    ],
    avant: "Une promotion annoncée sur trois canaux, à la main.",
    apres: "L’IA décline le message. Vous publiez.",
    exempleAvant: "Un avis négatif laissé sans réponse.",
    exempleApres: "L’IA propose une réponse mesurée. Vous l’envoyez.",
    lexique: ["rupture de stock", "rotation", "réassort", "référence", "marge"],
    faq: [
      {
        q: "L’IA peut-elle écrire mes fiches produits\u00a0?",
        r: "L’IA prépare un brouillon depuis les caractéristiques de votre fournisseur\u00a0; vous relisez avant publication. Rien n’est inventé\u00a0: si une information manque, elle est signalée plutôt que devinée. Pour un catalogue de plusieurs centaines de références, c’est l’une des tâches où le gain de temps se voit le plus vite.",
      },
      {
        q: "Cela convient-il à une petite boutique\u00a0?",
        r: "Oui, la Journée IA convient à une petite boutique. Fiches, avis, commandes\u00a0: les tâches sont les mêmes pour une boutique que pour une enseigne. La journée se déroule dans votre magasin ou vos bureaux, avec vous et votre équipe, sur vos propres tâches. Le dirigeant repart avec des priorités classées, adaptées à la taille de son commerce.",
      },
      {
        q: "L’IA répond-elle seule à mes clients\u00a0?",
        r: "Non, l’IA ne répond pas seule à vos clients. Elle prépare des réponses aux questions fréquentes et aux avis, dans le ton de votre enseigne\u00a0; vous relisez et vous décidez de ce qui part. Vous gardez le contact avec vos clients, l’IA vous enlève la rédaction répétitive qui prend du temps chaque semaine.",
      },
      {
        q: "Faut-il un site de vente en ligne pour en profiter\u00a0?",
        r: "Non, un site de vente en ligne n’est pas nécessaire. Une boutique a aussi des tâches à alléger\u00a0: commandes fournisseurs, réseaux sociaux, relances, gestion des stocks. La Journée IA part de ce que vous faites déjà, en magasin comme en ligne, et classe ce qui apporte un gain simple avant de proposer quoi que ce soit.",
      },
    ],
    alt: "Une vendeuse et une cliente autour d’un terminal de paiement en boutique",
    credit: {
      nom: "Blake Wisz",
      url: "https://unsplash.com/@blakewisz?utm_source=axion-ia&utm_medium=referral",
    },
    titreAvantApres: { avant: "Ce qui change, en un coup d’", accent: "œil", apres: "" },
    titreFaq: { avant: "Vos ", accent: "questions", apres: " sur l’IA dans le commerce" },
  },
  {
    slug: "industrie_logistique",
    label: "Industrie & logistique",
    pic: "p-factory",
    teinte: "safran",
    exemple: "Historique des pannes",
    mid: "industrie & logistique",
    dans: "l’industrie et la logistique",
    h1: "L’IA pour l’industrie et la logistique\u00a0: pannes retrouvées vite",
    titreMeta: "IA pour l’industrie et la logistique · Axion-IA.com",
    descriptionMeta:
      "Bons de commande, pannes, procédures : l’IA retrouve, vos équipes contrôlent. Journée IA dans vos locaux, partout en France, pour industrie et logistique.",
    bref: "Axion-IA.com forme les industriels et les acteurs de la logistique à l’IA, dans vos locaux, partout en France. Bons de commande, pannes, procédures\u00a0: l’IA retrouve, vos équipes contrôlent. Rien ne part sans vous.",
    taches: [
      {
        icone: "p-box",
        titre: "Bons de commande",
        avant: "En tous formats, saisis à la main",
        apres: "L’IA lit et pré-saisit, vous contrôlez.",
      },
      {
        icone: "p-loupe",
        titre: "Historique des pannes",
        avant: "Introuvable",
        apres: "L’IA retrouve l’historique machine par machine.",
      },
      {
        icone: "p-loupe",
        titre: "Procédures",
        avant: "Dossiers éparpillés",
        apres: "L’IA retrouve la procédure depuis une simple question.",
      },
      {
        icone: "p-people",
        titre: "Accueil des opérateurs",
        avant: "Transmission orale",
        apres: "L’IA tire des questions-réponses de vos procédures.",
      },
      {
        icone: "p-box",
        titre: "Gestion des livraisons",
        avant: "Appels répétés",
        apres: "L’IA prépare une réponse depuis le statut.",
      },
    ],
    avant: "Une procédure mise à jour dans un seul des classeurs.",
    apres: "L’IA retrouve les versions. Vous harmonisez.",
    exempleAvant: "Un mail transporteur réécrit à chaque retard.",
    exempleApres: "L’IA prépare le message. Vous l’envoyez.",
    lexique: ["maintenance préventive", "GMAO", "temps d’arrêt", "TRS", "ordre de travail"],
    faq: [
      {
        q: "L’IA se connecte-t-elle à notre ERP\u00a0?",
        r: "La connexion à votre ERP est une des questions de la journée\u00a0: ce qui se branche simplement sur votre ERP, et ce qui demande un projet à part. On vous dit où l’IA apporte un gain sans toucher à votre système. On vous dit aussi où il faudrait un travail plus long, hors de la journée.",
      },
      {
        q: "La formation se fait-elle sur site de production\u00a0?",
        r: "Oui, la formation se fait chez vous, dans vos locaux, avec les équipes concernées. Le déroulé est adapté à vos horaires de production, pour ne pas arrêter une ligne ni désorganiser un quai de chargement. Les personnes formées sont celles que vous choisissez, jusqu’à 15, sur leurs propres tâches de bureau comme d’atelier.",
      },
      {
        q: "Quelles tâches l’IA peut-elle alléger chez nous\u00a0?",
        r: "L’IA peut alléger souvent les tâches de bureau qui entourent la production\u00a0: comptes rendus de réunion, gestion des commandes, mails aux transporteurs, rédaction de procédures et de consignes. L’IA prépare, vos équipes relisent. Le résultat dépend de vos propres tâches, c’est pourquoi la journée commence par les passer en revue chez vous.",
      },
      {
        q: "Mes données de production restent-elles chez moi\u00a0?",
        r: "Oui, vos données de production restent chez vous\u00a0: c’est un point examiné dès le matin, ce qui peut être confié à un outil, et ce qui doit rester dans votre entreprise, comme vos cadences, vos coûts ou vos plans. Vous repartez avec des règles simples pour vos équipes, adaptées à votre activité industrielle ou logistique.",
      },
    ],
    alt: "Une personne marche dans une allée d’entrepôt entre de hauts rayonnages",
    credit: {
      nom: "Sikai Gu",
      url: "https://unsplash.com/@gentle_kay?utm_source=axion-ia&utm_medium=referral",
    },
    titreAvantApres: { avant: "Ce qui change, en un coup d’", accent: "œil", apres: "" },
    titreFaq: {
      avant: "Vos ",
      accent: "questions",
      apres: " sur l’IA dans l’industrie et la logistique",
    },
  },
  {
    slug: "artisanat_services",
    label: "Artisanat & services",
    pic: "p-wrench",
    teinte: "prune",
    exemple: "Agenda des interventions",
    mid: "artisanat & services",
    dans: "l’artisanat et les services",
    h1: "L’IA pour les artisans\u00a0: moins d’administratif le soir",
    titreMeta: "IA pour artisans et TPE de services · Axion-IA.com",
    descriptionMeta:
      "Agenda, fournitures, messages manqués, avis : l’IA prépare, vous validez. Journée IA dans vos locaux, partout en France, pour artisans et TPE de services.",
    bref: "Axion-IA.com forme les artisans et les TPE de services à l’IA, dans vos locaux, partout en France. Agenda, messages manqués, avis\u00a0: l’IA prépare, vous validez. Rien ne part sans vous.",
    taches: [
      {
        icone: "p-cal",
        titre: "Agenda des interventions",
        avant: "Remanié à chaque urgence",
        apres: "L’IA propose un agenda, vous validez.",
      },
      {
        icone: "p-mail",
        titre: "Messages manqués",
        avant: "Rappels le soir",
        apres: "L’IA prépare une réponse d’attente et le rappel.",
      },
      {
        icone: "p-box",
        titre: "Commandes de fournitures",
        avant: "De mémoire",
        apres: "L’IA prépare la liste à commander.",
      },
      {
        icone: "p-mail",
        titre: "Avis des clients",
        avant: "Jamais le temps",
        apres: "L’IA prépare les réponses, vous les validez.",
      },
      {
        icone: "p-web",
        titre: "Site et réalisations",
        avant: "Page blanche",
        apres: "L’IA prépare les textes et classe les photos.",
      },
    ],
    avant: "Un devis refait de zéro pour chaque client.",
    apres: "L’IA prépare la trame. Vous ajustez les prix.",
    exempleAvant: "Des messages vocaux notés sur un coin de papier.",
    exempleApres: "L’IA les résume. Vous rappelez.",
    lexique: ["facturation", "chantier", "main d’œuvre", "fournitures", "acompte"],
    faq: [
      {
        q: "Je suis seul\u00a0: est-ce adapté\u00a0?",
        r: "Oui, la Journée IA est adaptée si vous êtes seul\u00a0: vous avez des tâches à alléger, et la journée se déroule chez vous, sur vos propres tâches, par exemple vos devis. Vous repartez avec des priorités classées, choisies pour une petite structure sans équipe administrative, et vous savez par quoi commencer dès la semaine suivante.",
      },
      {
        q: "Combien de temps faut-il me libérer\u00a0?",
        r: "Il faut vous libérer une journée, à la date qui vous convient, organisée pour ne pas bloquer vos interventions. Vous choisissez le moment qui gêne le moins vos clients. Un premier échange, en visio ou par téléphone, gratuit et sans engagement, permet d’en parler avant de décider.",
      },
      {
        q: "L’IA peut-elle m’aider pour mes devis\u00a0?",
        r: "L’IA prépare une trame de devis à partir de vos prestations habituelles\u00a0; vous ajustez les prix et vous envoyez. Les chiffres restent les vôtres, et rien ne part chez un client sans que vous l’ayez relu. C’est souvent la tâche où le gain se voit le plus vite.",
      },
      {
        q: "Dois-je acheter du matériel ou un logiciel\u00a0?",
        r: "Non, pas besoin d’acheter du matériel ou un logiciel pour commencer. La Journée IA part des outils que vous avez déjà, téléphone et ordinateur compris, et classe ce qui apporte un gain simple. Si un outil supplémentaire a du sens, il vous est présenté clairement, avec ce qu’il apporte, et vous restez libre de décider ou non.",
      },
    ],
    alt: "Mains d’artisan dessinant sur un établi parmi des pièces colorées",
    credit: {
      nom: "Annie Spratt",
      url: "https://unsplash.com/@anniespratt?utm_source=axion-ia&utm_medium=referral",
    },
    titreAvantApres: { avant: "Ce qui change, en un coup d’", accent: "œil", apres: "" },
    titreFaq: {
      avant: "Vos ",
      accent: "questions",
      apres: " sur l’IA dans l’artisanat et les services",
    },
  },
  {
    slug: "rh_recrutement",
    label: "RH & recrutement",
    pic: "p-people",
    teinte: "sable",
    exemple: "Comptes rendus d’entretien",
    mid: "RH & recrutement",
    dans: "les RH et le recrutement",
    h1: "RH\u00a0: plus de temps pour les candidats avec l’IA",
    titreMeta: "IA et RH : plus de temps pour les candidats · Axion-IA.com",
    descriptionMeta:
      "Annonces, comptes rendus, réponses aux candidats : l’IA prépare, le recruteur décide. Journée IA chez vous, partout en France, pour les RH.",
    bref: "Axion-IA.com forme les cabinets de recrutement et les directions RH à l’IA, dans vos locaux, partout en France. Annonces, comptes rendus d’entretien\u00a0: l’IA prépare, le recruteur décide toujours. Rien ne part sans vous.",
    taches: [
      {
        icone: "p-mail",
        titre: "Annonces",
        avant: "Page blanche",
        apres: "L’IA propose un brouillon depuis la fiche de poste.",
      },
      {
        icone: "p-doc",
        titre: "Comptes rendus d’entretien",
        avant: "Notes retapées le soir",
        apres: "L’IA pré-remplit le compte rendu depuis vos notes.",
      },
      {
        icone: "p-mail",
        titre: "Questions d’entretien",
        avant: "Improvisées",
        apres: "L’IA propose une trame de questions par poste.",
      },
      {
        icone: "p-people",
        titre: "Accueil des nouveaux",
        avant: "Mails et documents dispersés",
        apres: "L’IA prépare le parcours des nouveaux arrivants.",
      },
      {
        icone: "p-doc",
        titre: "Réponses aux candidats",
        avant: "Écrites une à une",
        apres: "L’IA prépare des réponses personnalisées, vous relisez.",
      },
    ],
    avant: "Une annonce réécrite à chaque nouveau poste.",
    apres: "L’IA propose un brouillon. Vous publiez.",
    exempleAvant: "Des comptes rendus d’entretien de forme différente.",
    exempleApres: "L’IA les met en forme. Vous complétez.",
    lexique: ["sourcing", "CVthèque", "ATS", "candidat", "intégration"],
    faq: [
      {
        q: "L’IA trie-t-elle les candidatures\u00a0?",
        r: "Non, l’IA ne trie jamais les candidatures\u00a0: elle n’en lit, n’en classe et n’en écarte aucune\u00a0: ce choix reste celui du recruteur, du début à la fin. Elle prépare ce qui entoure le recrutement\u00a0: annonces, comptes rendus d’entretien, réponses aux candidats. La Journée IA fixe avec vous ce qui ne doit jamais être confié à un outil.",
      },
      {
        q: "L’IA peut-elle écrire mes annonces\u00a0?",
        r: "L’IA prépare un brouillon depuis votre fiche de poste\u00a0; vous relisez, ajustez et publiez vous-même. Rien n’est diffusé sans votre accord. L’IA vous épargne la page blanche et la mise en forme, mais le ton de votre entreprise et la description réelle du poste restent à vous.",
      },
      {
        q: "Les données des candidats sont-elles protégées\u00a0?",
        r: "La protection des données des candidats est un point central de la journée\u00a0: quelles informations peuvent être confiées à un outil, lesquelles ne le doivent jamais, et comment respecter les règles de protection des données personnelles. Vous repartez avec des consignes claires pour votre équipe, avant tout usage de l’IA sur des candidatures.",
      },
      {
        q: "Cela convient-il à un cabinet ou à un service RH\u00a0?",
        r: "Oui, la Journée IA convient à un cabinet comme à un service RH\u00a0: ils ont des tâches répétitives, comme les comptes rendus d’entretien et les réponses aux candidats. La journée se déroule chez vous, sur vos propres tâches, avec les personnes que vous choisissez, jusqu’à 15. Vous repartez avec des priorités classées.",
      },
    ],
    alt: "Trois femmes en réunion autour d’une table dans une salle lumineuse",
    credit: {
      nom: "Christina @ wocintechchat.com",
      url: "https://unsplash.com/@wocintechchat?utm_source=axion-ia&utm_medium=referral",
    },
    titreAvantApres: { avant: "Ce qui change, en un coup d’", accent: "œil", apres: "" },
    titreFaq: {
      avant: "Vos ",
      accent: "questions",
      apres: " sur l’IA dans les RH et le recrutement",
    },
  },
  {
    slug: "collectivites_public",
    label: "Collectivités & secteur public",
    pic: "p-mairie",
    teinte: "mocha",
    exemple: "Pièces des dossiers",
    mid: "collectivités & secteur public",
    dans: "les collectivités",
    h1: "L’IA pour les collectivités\u00a0: des dossiers instruits plus vite",
    titreMeta: "IA pour les collectivités locales · Axion-IA.com",
    descriptionMeta:
      "Pièces des dossiers, questions des administrés : l’IA prépare, l’agent décide. Journée IA dans vos locaux, partout en France, pour les collectivités.",
    bref: "Axion-IA.com forme les collectivités, les administrations et les acteurs publics à l’IA, dans vos locaux, partout en France. L’IA prépare les dossiers, l’agent relit et décide toujours. Rien ne part sans vous.",
    taches: [
      {
        icone: "p-doc",
        titre: "Pièces des dossiers",
        avant: "Contrôle une à une",
        apres: "L’IA signale les pièces manquantes de chaque dossier.",
      },
      {
        icone: "p-mail",
        titre: "Questions des administrés",
        avant: "Les mêmes, chaque jour",
        apres: "L’IA prépare les réponses aux administrés.",
      },
      {
        icone: "p-doc",
        titre: "Marchés publics",
        avant: "Pièces à recomposer",
        apres: "L’IA prépare une trame depuis vos références.",
      },
      {
        icone: "p-doc",
        titre: "Charte d’usage de l’IA",
        avant: "Pas de règle écrite",
        apres: "L’IA rédige la charte avec vous.",
      },
      {
        icone: "p-web",
        titre: "Démarches en ligne",
        avant: "Textes difficiles",
        apres: "L’IA propose des versions en langage clair.",
      },
    ],
    avant: "Une même question d’administré traitée dix fois.",
    apres: "L’IA prépare une réponse type. L’agent adapte.",
    exempleAvant: "Un compte rendu de conseil rédigé à la main.",
    exempleApres: "L’IA propose un résumé. L’agent corrige.",
    lexique: ["administré", "guichet", "instruction", "délibération", "marchés publics"],
    faq: [
      {
        q: "Le service rendu aux administrés change-t-il\u00a0?",
        r: "Le service rendu aux administrés s’améliore\u00a0: les agents passent moins de temps à recopier et plus de temps à répondre. L’IA ne décide jamais d’un dossier\u00a0; elle prépare des courriers, des synthèses et des réponses types que l’agent relit et valide. La décision et la signature restent celles de la collectivité.",
      },
      {
        q: "Peut-on former des agents de plusieurs services\u00a0?",
        r: "Oui, on peut former des agents de plusieurs services\u00a0: jusqu’à 15 personnes pendant la journée, sur leurs propres tâches. Le matin, les tâches de chaque service sont passées en revue\u00a0; l’après-midi, chaque agent travaille sur les siennes avec les mots de son métier.",
      },
      {
        q: "Les données des administrés restent-elles protégées\u00a0?",
        r: "La protection des données des administrés est un préalable\u00a0: la Journée IA examine avec vous ce qui peut être confié à un outil et ce qui doit rester dans vos services, notamment les données personnelles des administrés. Vous repartez avec des règles simples à donner aux agents, adaptées à votre collectivité ou à votre structure publique.",
      },
      {
        q: "Faut-il passer par un marché public pour la Journée IA\u00a0?",
        r: "Le recours à un marché public dépend de votre structure et de vos règles d’achat, que votre service des marchés connaît mieux que nous. Un premier échange, en visio ou par téléphone, gratuit et sans engagement, permet d’en parler et de vous indiquer les éléments utiles pour votre dossier, avant toute décision de votre part.",
      },
    ],
    alt: "Grande salle de lecture voûtée d’une bibliothèque publique aux longues tables",
    credit: {
      nom: "Robert Bye",
      url: "https://unsplash.com/@robertbye?utm_source=axion-ia&utm_medium=referral",
    },
    titreAvantApres: { avant: "Ce qui change, en un coup d’", accent: "œil", apres: "" },
    titreFaq: { avant: "Vos ", accent: "questions", apres: " sur l’IA dans les collectivités" },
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
export const DATE_MAJ_ISO = "2026-12-19";
export const DATE_MAJ_LISIBLE = "19 décembre 2026";

export const CHEMIN_SECTEURS = "/secteurs";

/** Titre de page du gabarit croisé (maquette : « Formations IA dans la santé : moins de tâches répétitives… »). */
export const titreActivite = (nom: string, dans: string): string =>
  `${nom} dans ${dans}\u00a0: moins de tâches répétitives, plus de temps pour l’essentiel`;

export const secteurParSlug = (slug: string): Secteur2027 | undefined =>
  SECTEURS_2027.find((s) => s.slug === slug);

export const activiteParSlug = (slug: string) => ACTIVITES_2027.find((a) => a.slug === slug);

/** Hub : titre de page, héros, introduction citable, FAQ (quatre questions, FAQPage = texte visible). */
export const HUB = {
  h1: {
    avant: "L’IA par secteur\u00a0: moins de tâches répétitives, plus de rentabilité dans votre ",
    accent: "métier",
  },
  h1Texte:
    "L’IA par secteur\u00a0: moins de tâches répétitives, plus de rentabilité dans votre métier",
  enBref:
    "Axion-IA.com présente l’IA par secteur d’activité, pour les dirigeants et leurs équipes\u00a0: dix métiers, chacun avec ses tâches chronophages et son vocabulaire. Un spécialiste vient dans vos locaux, partout en France, voir ce que l’IA y prépare.",
  micro: "Un échange, en visio ou par téléphone, gratuit et sans engagement.",
  titreMeta: HUB_2027.titreMeta,
  descriptionMeta: HUB_2027.descriptionMeta,
  titreSecteurs: { avant: "Choisissez votre ", accent: "secteur", apres: " d’activité" },
  titreJournee: { avant: "Une Journée IA, adaptée à votre ", accent: "métier", apres: "" },
  titreTaches: { avant: "L’IA prépare, vous ", accent: "validez", apres: "" },
  titreFaq: { avant: "Vos ", accent: "questions", apres: " sur l’IA dans votre secteur" },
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
      texte: "L’audit se fait chez vous, sur vos propres tâches.",
      icone: "p-sun",
    },
    {
      moment: "Après-midi",
      texte: "Vos équipes sont formées sur leurs propres tâches, jusqu’à 15 personnes.",
      icone: "p-school",
    },
    {
      moment: "Soir",
      texte: "Un point final avec le dirigeant\u00a0: vos priorités sont classées.",
      icone: "p-flag",
    },
  ],
  faq: [
    {
      q: "Mon métier manque\u00a0: l’IA peut-elle m’aider\u00a0?",
      r: "Oui, l’IA peut aider un métier absent de la liste\u00a0: les dix secteurs sont des points de départ, pas une limite. La Journée IA part de vos propres tâches. Un premier échange, en visio ou par téléphone, gratuit et sans engagement, permet de voir par où commencer.",
    },
    {
      q: "Qu’est-ce qui change d’un secteur à l’autre\u00a0?",
      r: "Le déroulé est le même\u00a0: l’audit de vos tâches le matin, la formation de vos équipes l’après-midi, un point final le soir. Ce sont les tâches examinées qui changent d’un métier à l’autre\u00a0: un devis, un planning de chantier ou un relevé bancaire n’ont pas les mêmes mots ni les mêmes contraintes.",
    },
    {
      q: "L’IA décide-t-elle à ma place\u00a0?",
      r: "Non, l’IA ne décide pas à votre place\u00a0: elle prépare, vous relisez et vous validez. Vous gardez la main sur tout ce qui part de votre entreprise\u00a0: un devis, un courrier, une réponse à un client. Elle vous enlève la préparation répétitive, jamais la décision, ni la responsabilité de ce qui est envoyé en votre nom.",
    },
    {
      q: "Qui vient chez moi\u00a0?",
      r: "Un spécialiste de l’équipe Axion-IA.com vient chez vous, dans vos locaux, partout en France. Vos équipes sont formées sur leurs propres tâches, jusqu’à 15 personnes, avec les mots de votre métier. Le décideur et les personnes prévues sont présents pendant l’audit, pour que le travail porte sur votre réalité.",
    },
  ],
} as const;

/** Mention de crédit des photos (CGU Unsplash : attribution visible). */
export const CREDIT_PHOTOS = "Crédits photos (Unsplash)";
