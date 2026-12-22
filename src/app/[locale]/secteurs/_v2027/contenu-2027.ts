/**
 * Contenu des pages Secteurs v2027 (hub, fiche), lu SEULEMENT par les nouveaux corps. Source : maquettes
 * 27-secteurs (outils/donnees.py, faq.py, ajouts.py, phrases.py), état du 19/12/2026. Aucun chiffre de la matrice,
 * jamais le trio en série, « vous validez ce que l'IA prépare ». Les slugs restent ceux de `CLIENT_SECTORS` (tiret bas) ;
 * le test d'écart vérifie slugs, libellés et ordre. Les espaces insécables sont déjà posées dans les chaînes ;
 * les mots à trait d'union et la marque sont rendus insécables à l'affichage (`typo.tsx`).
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
  /** Libellé en milieu de phrase (aria-label des tuiles, serviceType). */
  readonly mid: string;
  /** « le BTP », « la santé » : titre de la FAQ. */
  readonly dans: string;
  readonly pic: string;
  readonly teinte: string;
  readonly exemple: string;
  readonly h1: string;
  readonly titreMeta: string;
  readonly descriptionMeta: string;
  /** « En bref » (30 à 38 mots), visible sous le H1 et citable. */
  readonly reponse: string;
  readonly audience: string;
  /** Cinq tâches variées, jamais le trio (registre : banque d'exemples). */
  readonly taches: readonly Tache2027[];
  readonly avant: string;
  readonly apres: string;
  readonly lexique: readonly string[];
  /** Quatre questions propres au secteur (FAQPage = texte visible). */
  readonly faq: readonly { readonly q: string; readonly r: string }[];
  readonly alt: string;
  readonly credit: { readonly nom: string; readonly url: string };
}

export const SECTEURS_2027: readonly Secteur2027[] = [
  {
    slug: "comptabilite_finance",
    label: "Comptabilité & finance",
    mid: "comptabilité & finance",
    dans: "la comptabilité",
    pic: "p-chart",
    teinte: "safran2",
    exemple: "Rapprochement bancaire",
    h1: "L’IA pour experts-comptables : moins de saisie, plus de conseil",
    titreMeta: "IA pour experts-comptables et DAF · Axion-IA.com",
    descriptionMeta:
      "Pièces, rapprochements, veille fiscale : l’IA prépare, vous contrôlez. Journée IA dans vos locaux, partout en France, pour cabinets comptables et DAF.",
    reponse:
      "Axion-IA.com forme les cabinets comptables et directions financières à l’IA, dans vos locaux, partout en France. Pièces, rapprochements, veille réglementaire : l’IA prépare, vos collaborateurs contrôlent. Rien ne part sans vous.",
    audience: "cabinets comptables, experts-comptables et directions financières",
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
    lexique: [
      "rapprochement bancaire",
      "lettrage",
      "liasse fiscale",
      "FEC",
      "pièces justificatives",
    ],
    faq: [
      {
        q: "Les pièces arrivent dans tous les formats : l’IA peut-elle suivre ?",
        r: "La Journée IA examine avec vous les formats de pièces : lesquels se lisent déjà bien, lesquels demandent un contrôle, et par lesquels commencer. On part de vos vraies pièces, celles de vos clients, pas d’exemples théoriques, pour que le résultat se mesure en heures gagnées dans votre cabinet.",
      },
      {
        q: "Qui reste responsable des écritures ?",
        r: "Le cabinet reste responsable des écritures. L’IA prépare, votre collaborateur relit et valide : rien n’est enregistré sans lui. Le contrôle humain reste au même endroit qu’aujourd’hui, et la responsabilité professionnelle du cabinet ne change pas. L’IA fait gagner du temps sur la préparation, pas sur la vérification, qui reste la vôtre.",
      },
      {
        q: "Faut-il changer de logiciel comptable ?",
        r: "Non, changer de logiciel comptable n’est pas nécessaire. La Journée IA part des outils que vous utilisez déjà et indique ce qui peut s’y brancher simplement, sans changer vos habitudes de travail. Si un outil ne se prête pas à l’IA, on vous le dit franchement, et on cherche d’abord ce qui apporte un gain sans rien remplacer.",
      },
      {
        q: "Que devient la confidentialité des dossiers de mes clients ?",
        r: "La confidentialité des dossiers est un point central de la journée : ce qui peut être confié à un outil, avec quelles précautions, et ce qui doit rester chez vous. Vous repartez avec des règles simples à donner à vos collaborateurs, adaptées à la façon dont votre cabinet travaille avec ses clients.",
      },
    ],
    alt: "Mains sur un carnet à spirale près d’un ordinateur portable, lunettes posées sur un bureau clair",
    credit: {
      nom: "Marissa Grootes",
      url: "https://unsplash.com/@marissacristina?utm_source=axion-ia&utm_medium=referral",
    },
  },
  {
    slug: "btp_immobilier",
    label: "BTP & immobilier",
    mid: "BTP & immobilier",
    dans: "le BTP",
    pic: "p-hat",
    teinte: "peche",
    exemple: "Planning des chantiers",
    h1: "BTP : moins de papier, plus de chantier avec l’IA",
    titreMeta: "IA pour le BTP et l’immobilier · Axion-IA.com",
    descriptionMeta:
      "Planning, appels d’offres, attestations : l’IA prépare, vous décidez. Journée IA dans vos locaux, partout en France, pour le BTP et l’immobilier.",
    reponse:
      "Axion-IA.com forme les entreprises du bâtiment et de l’immobilier à l’IA, dans vos locaux, partout en France. Plannings, appels d’offres, chantiers : l’IA prépare, vous relisez et vous décidez. Rien ne part sans vous.",
    audience: "entreprises du bâtiment, travaux publics et acteurs de l’immobilier",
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
    lexique: ["appel d’offres", "CCTP", "DPGF", "maître d’ouvrage", "conducteur de travaux"],
    faq: [
      {
        q: "Mes données de chantier sont-elles protégées ?",
        r: "Vos données de chantier restent les vôtres. La Journée IA vérifie ce qui peut être confié à un outil. Elle vérifie aussi ce qui doit rester chez vous : prix, marges, plans, vos informations clients. Vous repartez avec des règles claires.",
      },
      {
        q: "L’IA fixe-t-elle mes prix ?",
        r: "Non, l’IA ne fixe pas vos prix : ils restent ceux de votre entreprise. L’IA prépare la trame d’un chiffrage ou d’un mémoire technique à partir de vos références, vous décidez des chiffres et de ce qui part chez le client. Rien n’est envoyé sans votre relecture, et vous gardez la main sur chaque devis.",
      },
      {
        q: "Cela convient-il à une petite entreprise du bâtiment ?",
        r: "Oui, la Journée IA convient à une petite entreprise du bâtiment. Elle se déroule chez vous, avec vous et vos équipes, que vous soyez trois ou cinquante. Les tâches examinées sont les vôtres : plannings, pièces d’appel d’offres, gestion des échéances. Le déroulé tient compte de vos contraintes de chantier, pas d’un modèle pensé pour les grands groupes.",
      },
      {
        q: "Les équipes sur les chantiers sont-elles concernées ?",
        r: "Oui, les équipes de chantier peuvent participer à la Journée IA. Photos de chantier, comptes rendus et réserves sont des tâches de terrain que l’IA peut aider à classer et à rédiger. La journée se déroule chez vous : conducteurs de travaux, assistants et chefs d’équipe peuvent y participer ; la formation de l’après-midi accueille jusqu’à 15 personnes.",
      },
    ],
    alt: "Vue aérienne d’un chantier avec une équipe en gilets de couleur sur une dalle",
    credit: {
      nom: "Scott Blake",
      url: "https://unsplash.com/@sunburned_surveyor?utm_source=axion-ia&utm_medium=referral",
    },
  },
  {
    slug: "restauration_hotellerie",
    label: "Restauration & hôtellerie",
    mid: "restauration & hôtellerie",
    dans: "l’hôtellerie et la restauration",
    pic: "p-fork",
    teinte: "mocha",
    exemple: "Planning du personnel",
    h1: "L’IA pour hôtels et restaurants : planning sans dimanche soir",
    titreMeta: "IA pour hôtels et restaurants · Axion-IA.com",
    descriptionMeta:
      "Planning, avis clients, demandes de groupes : vous validez ce que l’IA prépare. Journée IA dans vos locaux, partout en France, pour hôtels et restaurants.",
    reponse:
      "Axion-IA.com forme les restaurants et les hôtels à l’IA, dans vos locaux, partout en France. Planning, avis clients, demandes de groupes : l’IA prépare un brouillon, vous validez. Rien ne part sans vous.",
    audience: "restaurants, hôtels et acteurs du tourisme",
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
    lexique: ["planning", "couverts", "taux d’occupation", "réservation de groupe", "coup de feu"],
    faq: [
      {
        q: "Les allergènes sont-ils gérés par l’IA ?",
        r: "L’IA aide à tenir les fiches à jour ; c’est toujours une personne de votre équipe qui relit et valide ce qui concerne les allergènes. Cette responsabilité ne se délègue pas. La Journée IA vous montre où l’IA fait gagner du temps sans jamais remplacer le contrôle humain sur la sécurité des clients.",
      },
      {
        q: "Faut-il arrêter le service pour la journée ?",
        r: "Non, il n’est pas nécessaire d’arrêter le service. Le déroulé est organisé avec vous pour respecter vos horaires de service et vos périodes de forte activité. La journée se déroule chez vous, avec les personnes que vous choisissez, au moment qui vous convient le mieux, de façon à ne pas désorganiser la salle, la cuisine ni la réception.",
      },
      {
        q: "L’IA peut-elle répondre aux avis en ligne ?",
        r: "L’IA prépare des brouillons de réponses dans le ton de votre établissement ; vous relisez, ajustez et publiez vous-même. Rien n’est posté sans votre accord. C’est une tâche répétitive où le gain se voit vite, et la Journée IA vous montre comment la mettre en place simplement.",
      },
      {
        q: "Cela convient-il à un seul établissement ?",
        r: "Oui, la Journée IA convient à un seul établissement. Un restaurant, un hôtel ou un petit traiteur a les mêmes tâches répétitives qu’un groupe : commandes, plannings, avis, fiches de poste. La journée se déroule chez vous, sur vos propres tâches, et le dirigeant repart avec des priorités classées, même à la tête d’une petite équipe.",
      },
    ],
    alt: "Un cuisinier prépare des plats dans une cuisine professionnelle",
    credit: {
      nom: "Pylyp Sukhenko",
      url: "https://unsplash.com/@novokayn?utm_source=axion-ia&utm_medium=referral",
    },
  },
  {
    slug: "sante_medecine",
    label: "Santé & médecine",
    mid: "santé & médecine",
    dans: "la santé",
    pic: "p-cross",
    teinte: "sable",
    exemple: "Rendez-vous et courriers",
    h1: "L’IA pour les professionnels de santé : moins d’administratif",
    titreMeta: "IA pour la santé : moins d’administratif · Axion-IA.com",
    descriptionMeta:
      "Rendez-vous, courriers, planning : l’IA prépare, le praticien valide. Journée IA dans vos locaux, partout en France, pour les professionnels de santé.",
    reponse:
      "Axion-IA.com forme les professionnels de santé à l’IA, dans vos locaux, partout en France. Rendez-vous, courriers, planning : l’IA prépare, le praticien relit et valide, sans données de patients. Rien ne part sans vous.",
    audience: "professionnels de santé, cliniques et acteurs du médical",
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
    lexique: ["secrétariat médical", "agenda", "courrier au confrère", "CPAM", "secret médical"],
    faq: [
      {
        q: "Faut-il confier des données de patients à l’IA ?",
        r: "Non, pas de données de patients à confier à l’IA pour commencer. La Journée IA travaille sur les tâches administratives : rendez-vous, courriers, planning, relances. Elle examine avec vous ce qui peut être confié à un outil. Elle examine aussi ce qui doit rester dans votre cabinet, pour que le secret médical reste intact.",
      },
      {
        q: "L’IA fait-elle de l’aide au diagnostic ?",
        r: "Non, la Journée IA ne fait pas d’aide au diagnostic. Le travail porte sur l’organisation et l’administratif, jamais sur les décisions de soin, qui restent celles des professionnels de santé. L’IA prépare des courriers, des comptes rendus et des messages ; une personne de votre équipe relit et valide chacun d’eux avant qu’il ne parte vers un patient.",
      },
      {
        q: "Cela concerne-t-il aussi un petit cabinet ?",
        r: "Oui, la Journée IA concerne aussi un petit cabinet : il a les mêmes tâches administratives qu’une clinique : rendez-vous, courriers, planning. La journée se déroule chez vous, avec le praticien et son équipe, sans bouleverser vos consultations. Les priorités sont classées pour que vous sachiez par où commencer.",
      },
      {
        q: "Les secrétaires et assistants médicaux sont-ils concernés ?",
        r: "Oui, les secrétaires et assistants médicaux sont souvent les premiers concernés. Prise de rendez-vous, rappels, courriers, tri des messages : l’IA prépare, la secrétaire contrôle. La formation de l’après-midi se fait sur leurs propres tâches, jusqu’à 15 personnes, avec les mots du métier.",
      },
    ],
    alt: "Équipe soignante en tenue de bloc réunie autour d’un plan de travail",
    credit: {
      nom: "Piron Guillaume",
      url: "https://unsplash.com/@gpiron?utm_source=axion-ia&utm_medium=referral",
    },
  },
  {
    slug: "juridique",
    label: "Juridique",
    mid: "juridique",
    dans: "les métiers du droit",
    pic: "p-scale",
    teinte: "encre",
    exemple: "Comparaison de contrats",
    h1: "L’IA pour avocats, notaires et juristes : moins de répétition",
    titreMeta: "IA pour avocats, notaires et juristes · Axion-IA.com",
    descriptionMeta:
      "Courriers types, contrats, délais : l’IA prépare, vous révisez. Journée IA dans vos locaux, partout en France, pour avocats, notaires et juristes.",
    reponse:
      "Axion-IA.com forme les cabinets d’avocats, les notaires et les directions juridiques à l’IA, dans vos locaux, partout en France. L’IA prépare, vous révisez et vous signez. Rien ne part sans vous.",
    audience: "cabinets d’avocats, notaires et directions juridiques",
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
    lexique: ["jurisprudence", "acte", "contentieux", "conclusions", "barreau"],
    faq: [
      {
        q: "Le secret professionnel est-il préservé ?",
        r: "Le secret professionnel est un point central de la journée : ce qui peut être confié à un outil, avec quelles précautions. Et ce qui ne le sera jamais. Vous repartez avec des règles précises pour votre cabinet ou votre étude, à donner à vos collaborateurs, avant tout usage de l’IA sur un dossier.",
      },
      {
        q: "L’IA peut-elle rédiger des actes ou des conclusions ?",
        r: "L’IA prépare des trames et des brouillons à partir de vos modèles ; vous relisez, corrigez et signez. Le jugement juridique reste le vôtre, et rien ne sort du cabinet sans votre validation. L’IA fait gagner du temps sur la mise en forme et la recherche, jamais sur l’analyse.",
      },
      {
        q: "Cela convient-il à un petit cabinet ou à une étude ?",
        r: "Oui, la Journée IA convient à un petit cabinet. Elle part de vos tâches répétitives, quelle que soit la taille de l’équipe, et reste chez vous, avec vos collaborateurs. Un cabinet de deux ou trois personnes y trouve autant de tâches à alléger qu’une grande structure : courriers, relances, tri des pièces, gestion des échéances.",
      },
      {
        q: "Faut-il changer de logiciel métier ?",
        r: "Non, changer de logiciel métier n’est pas nécessaire. La Journée IA part des outils que vous utilisez déjà et indique ce qui peut s’y brancher simplement. Si un logiciel ne s’y prête pas, on vous le dit, et on cherche ce qui apporte un gain sans rien remplacer ni modifier la façon dont vos dossiers sont tenus.",
      },
    ],
    alt: "Vieux livres reliés dans une bibliothèque en bois éclairée",
    credit: {
      nom: "Clarisse Meyer",
      url: "https://unsplash.com/@clarissemeyer?utm_source=axion-ia&utm_medium=referral",
    },
  },
  {
    slug: "commerce_retail",
    label: "Commerce & retail",
    mid: "commerce & retail",
    dans: "le commerce",
    pic: "p-bag",
    teinte: "brique",
    exemple: "Fiches produits",
    h1: "L’IA pour commerçants : fiches produits et réassort mieux tenus",
    titreMeta: "IA pour commerçants et e-commerçants · Axion-IA.com",
    descriptionMeta:
      "Fiches produits, avis clients, réassort : vous validez ce que l’IA prépare. Journée IA dans vos locaux, partout en France, pour commerces et e-commerçants.",
    reponse:
      "Axion-IA.com forme les commerces, les enseignes et les e-commerçants à l’IA, dans vos locaux, partout en France. Fiches produits, avis, réassort : l’IA prépare, vous relisez avant publication. Rien ne part sans vous.",
    audience: "commerces, enseignes de distribution et e-commerçants",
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
    lexique: ["rupture de stock", "rotation", "réassort", "référence", "marge"],
    faq: [
      {
        q: "L’IA peut-elle écrire mes fiches produits ?",
        r: "L’IA prépare un brouillon depuis les caractéristiques de votre fournisseur ; vous relisez avant publication. Rien n’est inventé : si une information manque, elle est signalée plutôt que devinée. Pour un catalogue de plusieurs centaines de références, c’est l’une des tâches où le gain de temps se voit le plus vite.",
      },
      {
        q: "Cela convient-il à une petite boutique ?",
        r: "Oui, la Journée IA convient à une petite boutique. Fiches, avis, commandes : les tâches sont les mêmes pour une boutique que pour une enseigne. La journée se déroule dans votre magasin ou vos bureaux, avec vous et votre équipe, sur vos propres tâches. Le dirigeant repart avec des priorités classées, adaptées à la taille de son commerce.",
      },
      {
        q: "L’IA répond-elle seule à mes clients ?",
        r: "Non, l’IA ne répond pas seule à vos clients. Elle prépare des réponses aux questions fréquentes et aux avis, dans le ton de votre enseigne ; vous relisez et vous décidez de ce qui part. Vous gardez le contact avec vos clients, l’IA vous enlève la rédaction répétitive qui prend du temps chaque semaine.",
      },
      {
        q: "Faut-il un site de vente en ligne pour en profiter ?",
        r: "Non, un site de vente en ligne n’est pas nécessaire. Une boutique a aussi des tâches à alléger : commandes fournisseurs, réseaux sociaux, relances, gestion des stocks. La Journée IA part de ce que vous faites déjà, en magasin comme en ligne, et classe ce qui apporte un gain simple avant de proposer quoi que ce soit.",
      },
    ],
    alt: "Une vendeuse et une cliente autour d’un terminal de paiement en boutique",
    credit: {
      nom: "Blake Wisz",
      url: "https://unsplash.com/@blakewisz?utm_source=axion-ia&utm_medium=referral",
    },
  },
  {
    slug: "industrie_logistique",
    label: "Industrie & logistique",
    mid: "industrie & logistique",
    dans: "l’industrie et la logistique",
    pic: "p-factory",
    teinte: "safran",
    exemple: "Historique des pannes",
    h1: "L’IA pour l’industrie et la logistique : pannes retrouvées vite",
    titreMeta: "IA pour l’industrie et la logistique · Axion-IA.com",
    descriptionMeta:
      "Bons de commande, pannes, procédures : l’IA retrouve, vos équipes contrôlent. Journée IA dans vos locaux, partout en France, pour industrie et logistique.",
    reponse:
      "Axion-IA.com forme les industriels et les acteurs de la logistique à l’IA, dans vos locaux, partout en France. Bons de commande, pannes, procédures : l’IA retrouve, vos équipes contrôlent. Rien ne part sans vous.",
    audience: "industriels, sites de production et acteurs de la logistique",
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
    lexique: ["maintenance préventive", "GMAO", "temps d’arrêt", "TRS", "ordre de travail"],
    faq: [
      {
        q: "L’IA se connecte-t-elle à notre ERP ?",
        r: "La connexion à votre ERP est une des questions de la journée : ce qui se branche simplement sur votre ERP, et ce qui demande un projet à part. On vous dit où l’IA apporte un gain sans toucher à votre système. On vous dit aussi où il faudrait un travail plus long, hors de la journée.",
      },
      {
        q: "La formation se fait-elle sur site de production ?",
        r: "Oui, la formation se fait chez vous, dans vos locaux, avec les équipes concernées. Le déroulé est adapté à vos horaires de production, pour ne pas arrêter une ligne ni désorganiser un quai de chargement. Les personnes formées sont celles que vous choisissez, jusqu’à 15, sur leurs propres tâches de bureau comme d’atelier.",
      },
      {
        q: "Quelles tâches l’IA peut-elle alléger chez nous ?",
        r: "L’IA peut alléger souvent les tâches de bureau qui entourent la production : comptes rendus de réunion, gestion des commandes, mails aux transporteurs, rédaction de procédures et de consignes. L’IA prépare, vos équipes relisent. Le résultat dépend de vos propres tâches, c’est pourquoi la journée commence par les passer en revue chez vous.",
      },
      {
        q: "Mes données de production restent-elles chez moi ?",
        r: "Oui, vos données de production restent chez vous : c’est un point examiné dès le matin, ce qui peut être confié à un outil, et ce qui doit rester dans votre entreprise, comme vos cadences, vos coûts ou vos plans. Vous repartez avec des règles simples pour vos équipes, adaptées à votre activité industrielle ou logistique.",
      },
    ],
    alt: "Une personne marche dans une allée d’entrepôt entre de hauts rayonnages",
    credit: {
      nom: "Sikai Gu",
      url: "https://unsplash.com/@gentle_kay?utm_source=axion-ia&utm_medium=referral",
    },
  },
  {
    slug: "artisanat_services",
    label: "Artisanat & services",
    mid: "artisanat & services",
    dans: "l’artisanat et les services",
    pic: "p-wrench",
    teinte: "prune",
    exemple: "Agenda des interventions",
    h1: "L’IA pour les artisans : moins d’administratif le soir",
    titreMeta: "IA pour artisans et TPE de services · Axion-IA.com",
    descriptionMeta:
      "Agenda, messages manqués, avis : vous validez ce que l’IA prépare. Journée IA dans vos locaux, partout en France, pour artisans et TPE de services.",
    reponse:
      "Axion-IA.com forme les artisans et les TPE de services à l’IA, dans vos locaux, partout en France. Agenda, messages manqués, avis : vous validez ce que l’IA prépare. Rien ne part sans vous.",
    audience: "artisans, TPE de services",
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
    lexique: ["facturation", "chantier", "main d’œuvre", "fournitures", "acompte"],
    faq: [
      {
        q: "Je suis seul : est-ce adapté ?",
        r: "Oui, la Journée IA est adaptée si vous êtes seul : vous avez des tâches à alléger, et la journée se déroule chez vous, sur vos propres tâches, par exemple vos devis. Vous repartez avec des priorités classées, choisies pour une petite structure sans équipe administrative, et vous savez par quoi commencer dès la semaine suivante.",
      },
      {
        q: "Combien de temps faut-il me libérer ?",
        r: "Il faut vous libérer une journée, à la date qui vous convient, organisée pour ne pas bloquer vos interventions. Vous choisissez le moment qui gêne le moins vos clients. Un premier échange, en visio ou par téléphone, gratuit et sans engagement, permet d’en parler avant de décider.",
      },
      {
        q: "L’IA peut-elle m’aider pour mes devis ?",
        r: "L’IA prépare une trame de devis à partir de vos prestations habituelles ; vous ajustez les prix et vous envoyez. Les chiffres restent les vôtres, et rien ne part chez un client sans que vous l’ayez relu. C’est souvent la tâche où le gain se voit le plus vite.",
      },
      {
        q: "Dois-je acheter du matériel ou un logiciel ?",
        r: "Non, pas besoin d’acheter du matériel ou un logiciel pour commencer. La Journée IA part des outils que vous avez déjà, téléphone et ordinateur compris, et classe ce qui apporte un gain simple. Si un outil supplémentaire a du sens, il vous est présenté clairement, avec ce qu’il apporte, et vous restez libre de décider ou non.",
      },
    ],
    alt: "Mains d’artisan dessinant sur un établi parmi des pièces colorées",
    credit: {
      nom: "Annie Spratt",
      url: "https://unsplash.com/@anniespratt?utm_source=axion-ia&utm_medium=referral",
    },
  },
  {
    slug: "rh_recrutement",
    label: "RH & recrutement",
    mid: "RH & recrutement",
    dans: "les RH et le recrutement",
    pic: "p-people",
    teinte: "sable",
    exemple: "Comptes rendus d’entretien",
    h1: "RH : plus de temps pour les candidats avec l’IA",
    titreMeta: "IA pour le recrutement et les RH · Axion-IA.com",
    descriptionMeta:
      "Annonces, comptes rendus, réponses aux candidats : l’IA prépare, le recruteur décide. Journée IA dans vos locaux, partout en France, pour les RH et le recrutement.",
    reponse:
      "Axion-IA.com forme les cabinets de recrutement et les directions RH à l’IA, dans vos locaux, partout en France. Annonces, comptes rendus d’entretien : l’IA prépare, le recruteur décide toujours. Rien ne part sans vous.",
    audience: "cabinets de recrutement, directions RH et acteurs de l’emploi",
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
    lexique: ["sourcing", "CVthèque", "ATS", "candidat", "intégration"],
    faq: [
      {
        q: "L’IA trie-t-elle les candidatures ?",
        r: "Non, l’IA ne trie jamais les candidatures : elle n’en lit, n’en classe et n’en écarte aucune : ce choix reste celui du recruteur, du début à la fin. Elle prépare ce qui entoure le recrutement : annonces, comptes rendus d’entretien, réponses aux candidats. La Journée IA fixe avec vous ce qui ne doit jamais être confié à un outil.",
      },
      {
        q: "L’IA peut-elle écrire mes annonces ?",
        r: "L’IA prépare un brouillon depuis votre fiche de poste ; vous relisez, ajustez et publiez vous-même. Rien n’est diffusé sans votre accord. L’IA vous épargne la page blanche et la mise en forme, mais le ton de votre entreprise et la description réelle du poste restent à vous.",
      },
      {
        q: "Les données des candidats sont-elles protégées ?",
        r: "La protection des données des candidats est un point central de la journée : quelles informations peuvent être confiées à un outil, lesquelles ne le doivent jamais, et comment respecter les règles de protection des données personnelles. Vous repartez avec des consignes claires pour votre équipe, avant tout usage de l’IA sur des candidatures.",
      },
      {
        q: "Cela convient-il à un cabinet ou à un service RH ?",
        r: "Oui, la Journée IA convient à un cabinet comme à un service RH : ils ont des tâches répétitives, comme les comptes rendus d’entretien et les réponses aux candidats. La journée se déroule chez vous, sur vos propres tâches, avec les personnes que vous choisissez ; la formation de l’après-midi accueille jusqu’à 15 personnes. Vous repartez avec des priorités classées.",
      },
    ],
    alt: "Trois femmes en réunion autour d’une table dans une salle lumineuse",
    credit: {
      nom: "Christina @ wocintechchat.com",
      url: "https://unsplash.com/@wocintechchat?utm_source=axion-ia&utm_medium=referral",
    },
  },
  {
    slug: "collectivites_public",
    label: "Collectivités & secteur public",
    mid: "collectivités & secteur public",
    dans: "les collectivités",
    pic: "p-mairie",
    teinte: "mocha",
    exemple: "Pièces des dossiers",
    h1: "L’IA pour les collectivités : des dossiers instruits plus vite",
    titreMeta: "IA pour les collectivités locales · Axion-IA.com",
    descriptionMeta:
      "Pièces des dossiers, questions des administrés : l’IA prépare, l’agent décide. Journée IA dans vos locaux, partout en France, pour les collectivités.",
    reponse:
      "Axion-IA.com forme les collectivités, les administrations et les acteurs publics à l’IA, dans vos locaux, partout en France. L’IA prépare les dossiers, l’agent relit et décide toujours. Rien ne part sans vous.",
    audience: "collectivités territoriales, administrations et acteurs publics",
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
    lexique: ["administré", "guichet", "instruction", "délibération", "marchés publics"],
    faq: [
      {
        q: "Le service rendu aux administrés change-t-il ?",
        r: "Le service rendu aux administrés s’améliore : les agents passent moins de temps à recopier et plus de temps à répondre. L’IA ne décide jamais d’un dossier ; elle prépare des courriers, des synthèses et des réponses types que l’agent relit et valide. La décision et la signature restent celles de la collectivité.",
      },
      {
        q: "Peut-on former des agents de plusieurs services ?",
        r: "Oui, on peut former des agents de plusieurs services : la formation de l’après-midi accueille jusqu’à 15 personnes, sur leurs propres tâches. Le matin, les tâches de chaque service sont passées en revue ; l’après-midi, chaque agent travaille sur les siennes avec les mots de son métier.",
      },
      {
        q: "Les données des administrés restent-elles protégées ?",
        r: "La protection des données des administrés est un préalable : la Journée IA examine avec vous ce qui peut être confié à un outil et ce qui doit rester dans vos services, notamment les données personnelles des administrés. Vous repartez avec des règles simples à donner aux agents, adaptées à votre collectivité ou à votre structure publique.",
      },
      {
        q: "Faut-il passer par un marché public pour la Journée IA ?",
        r: "Le recours à un marché public dépend de votre structure et de vos règles d’achat, que votre service des marchés connaît mieux que nous. Un premier échange, en visio ou par téléphone, gratuit et sans engagement, permet d’en parler et de vous indiquer les éléments utiles pour votre dossier, avant toute décision de votre part.",
      },
    ],
    alt: "Grande salle de lecture voûtée d’une bibliothèque publique aux longues tables",
    credit: {
      nom: "Robert Bye",
      url: "https://unsplash.com/@robertbye?utm_source=axion-ia&utm_medium=referral",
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
export const DATE_MAJ_ISO = "2026-12-19";
export const DATE_MAJ_LISIBLE = "19 décembre 2026";

export const CHEMIN_SECTEURS = "/secteurs";

export const secteurParSlug = (slug: string): Secteur2027 | undefined =>
  SECTEURS_2027.find((s) => s.slug === slug);

export const activiteParSlug = (slug: string) => ACTIVITES_2027.find((a) => a.slug === slug);

export const MICRO_LIGNE = "Un échange, en visio ou par téléphone, gratuit et sans engagement.";

/** Hub : titre de page, héros, « En bref » citable, quatre moments, quatre cartes, FAQ (quatre questions, FAQPage = texte visible). */
export const HUB = {
  h1: {
    avant: "L’IA par secteur\u00a0: moins de tâches répétitives, plus de rentabilité dans votre ",
    accent: "métier",
  },
  h1Texte:
    "L’IA par secteur\u00a0: moins de tâches répétitives, plus de rentabilité dans votre métier",
  enBref:
    "Axion-IA.com présente l’IA par secteur d’activité, pour les dirigeants et leurs équipes\u00a0: dix métiers, chacun avec ses tâches chronophages et son vocabulaire. Un spécialiste vient dans vos locaux, partout en France, voir ce que l’IA y prépare.",
  titreMeta: HUB_2027.titreMeta,
  descriptionMeta: HUB_2027.descriptionMeta,
  /** Une tâche par secteur choisi, pour « Vous validez ce que l’IA prépare » (index dans `taches`). */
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
      q: "Mon métier manque : l’IA peut-elle m’aider ?",
      r: "Oui, l’IA peut aider un métier absent de la liste : les dix secteurs sont des points de départ, pas une limite. La Journée IA part de vos propres tâches. Un premier échange, en visio ou par téléphone, gratuit et sans engagement, permet de voir par où commencer.",
    },
    {
      q: "Qu’est-ce qui change d’un secteur à l’autre ?",
      r: "Le déroulé est le même : l’audit de vos tâches le matin, la formation de vos équipes l’après-midi, un point final le soir. Ce sont les tâches examinées qui changent d’un métier à l’autre : un devis, un planning de chantier ou un relevé bancaire n’ont pas les mêmes mots ni les mêmes contraintes.",
    },
    {
      q: "L’IA décide-t-elle à ma place ?",
      r: "Non, l’IA ne décide pas à votre place : elle prépare, vous relisez et vous validez. Vous gardez la main sur tout ce qui part de votre entreprise : un devis, un courrier, une réponse à un client. Elle vous enlève la préparation répétitive, jamais la décision, ni la responsabilité de ce qui est envoyé en votre nom.",
    },
    {
      q: "Qui vient chez moi ?",
      r: "Un spécialiste de l’équipe Axion-IA.com vient chez vous, dans vos locaux, partout en France. Vos équipes sont formées sur leurs propres tâches, jusqu’à 15 personnes, avec les mots de votre métier. Le décideur et les personnes prévues sont présents pendant l’audit, pour que le travail porte sur votre réalité.",
    },
  ],
} as const;

/** Titres des sections de la fiche qui nomment le métier (maquette BTP, tour 9,5 ter). */
export const TITRES_FICHE: Readonly<
  Record<
    string,
    {
      readonly apresAvant: readonly [string, string, string];
      readonly mots: readonly [string, string, string];
    }
  >
> = {
  btp_immobilier: {
    apresAvant: ["Compte rendu de chantier, avant et ", "avec", " l’IA"],
    mots: ["Le vocabulaire du ", "BTP", ", tel quel"],
  },
};

/** Mention de crédit des photos (CGU Unsplash : attribution visible). */
export const CREDIT_PHOTOS = "Crédits photos (Unsplash)";
