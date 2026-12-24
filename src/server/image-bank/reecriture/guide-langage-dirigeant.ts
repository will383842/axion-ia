// G9-11, plan §5 et §5 bis : le guide « langage dirigeant », injecté dans les prompts.
// Copie lisible : docs/image-bank/GUIDE-LANGAGE-DIRIGEANT.md (même contenu, tenu par un test).

import { JARGON_TERMES } from "./jargon";
import { PROCESSUS } from "./processus";

export const PRINCIPES: ReadonlyArray<string> = [
  "Le bénéfice d'abord, l'IA ensuite.",
  "Des phrases de 20 mots au plus.",
  "Des exemples du quotidien.",
  "Un secteur d'exemple différent par fiche quand l'image s'y prête.",
  "Ce que veut le dirigeant : gagner de l'argent et du temps, moins de pression sur l'équipe, mieux tenir la masse salariale et les frais, sortir de la surcharge.",
  "Un ton positif, chaleureux et humble ; on dit « vous ».",
  "Aucune promesse chiffrée.",
];

export const SECTEURS_EXEMPLE: ReadonlyArray<string> = [
  "artisan",
  "commerce",
  "santé",
  "BTP",
  "droit",
  "industrie",
  "transport",
  "hôtellerie-restauration",
  "agriculture",
  "services à la personne",
  "immobilier",
  "comptabilité",
];

export const EXEMPLES_AVANT_APRES: ReadonlyArray<{ avant: string; apres: string }> = [
  {
    avant: "Automatisation des tâches répétitives",
    apres: "Pour éviter à votre équipe de refaire les mêmes saisies chaque jour.",
  },
  {
    avant: "Intégration à votre CRM/ERP",
    apres: "L'IA travaille avec les logiciels que vous utilisez déjà.",
  },
  {
    avant: "Optimisez vos workflows",
    apres: "Pour éviter à votre équipe de laisser un dossier traîner d'une personne à l'autre.",
  },
  {
    avant: "Un agent IA traite vos e-mails",
    apres: "Un assistant prépare les réponses ; votre équipe relit et envoie.",
  },
  {
    avant: "Basé sur un LLM",
    apres: "Avec un outil d'IA comme ChatGPT ou Claude, réglé pour votre métier.",
  },
  {
    avant: "Estimation du ROI",
    apres:
      "Ce que ça peut vous rapporter, comparé à ce que ça coûte, calculé sur votre entreprise.",
  },
  { avant: "Quick wins", apres: "Les premiers changements, faciles à faire." },
  {
    avant: "Tableau de bord KPI",
    apres: "Les quelques chiffres qui vous disent si l'entreprise va bien.",
  },
  {
    avant: "Analyse des processus métier",
    apres: "On regarde comment votre équipe travaille, tâche par tâche.",
  },
  {
    avant: "Montée en compétences",
    apres: "Vos salariés apprennent à s'en servir sur leurs propres dossiers.",
  },
  {
    avant: "Implémentation sur mesure",
    apres: "Mise en place dans votre entreprise, à votre façon de travailler.",
  },
  {
    avant: "Exploiter vos données",
    apres: "Tirer parti de vos devis, factures et fichiers clients.",
  },
  {
    avant: "Transformation digitale",
    apres: "Changer vos habitudes de travail pas à pas, en douceur.",
  },
  {
    avant: "Onboarding client automatisé",
    apres: "Pour éviter à votre équipe de chercher les bons documents à chaque nouveau client.",
  },
  {
    avant: "Maturité IA de votre organisation",
    apres: "Où vous en êtes avec l'IA, même si vous n'avez jamais commencé.",
  },
];

export const ACCROCHE: ReadonlyArray<string> = [
  "La description s'ouvre par une question où le dirigeant se reconnaît, écrite pour cette fiche et jamais reprise.",
  "TPE, par exemple : « Vous êtes seul à tout gérer et vos devis attendent le soir ? »",
  "PME, par exemple : « Votre équipe passe ses matinées à ressaisir les mêmes commandes ? »",
  "Association ou collectivité, par exemple : « Vos services avancent chacun à leur rythme et des dossiers attendent entre deux équipes ? »",
  "Résultat désiré : du temps, de la sérénité, une équipe moins sous pression.",
  "La vraisemblance vient de la méthode concrète (on part de vos propres dossiers, attestation par participant), jamais d'une garantie, d'un témoignage ni d'une preuve sociale.",
  "Réservé à la Journée IA : « dans vos locaux » et « on commence par une journée ». Effort : « rien de technique à préparer ».",
  "On s'inspire des principes, on ne recopie aucune phrase.",
];

export const STRUCTURE_DESCRIPTION: ReadonlyArray<string> = [
  "Une question d'identification.",
  "Ce que montre l'image, fidèlement.",
  "Le problème avec les mots du dirigeant.",
  "La réponse simple, l'IA après le bénéfice.",
  "La prochaine étape humaine : « Parlons-en : écrivez-nous » et, pour les TPE et PME seulement, « Pour commencer : la Journée IA ». Aucune adresse dans le texte : /fr/contact et /fr/journee-ia vont dans « liens ». Jamais de réservation en ligne.",
];

export const LIMITES: ReadonlyArray<string> = [
  "Aucun chiffre, aucune durée, aucun résultat promis.",
  "Écrivez un but recherché (« pour gagner du temps sur vos relances », « pour mieux vendre »), jamais un résultat promis ; jamais « faire exploser ».",
  "Le montant 490 est interdit sous toutes ses formes.",
  "Pas de « garanti », pas de prix, pas de fausse urgence ni de rareté.",
  "Pas de témoignage ni de client nommé, pas de superlatif ni de « numéro un ».",
  "Ne reprenez jamais un chiffre ou une promesse lus dans l'image.",
  "Ne dites jamais comment l'image a été créée.",
  "Pas le mot « cabinet », même pour un secteur d'exemple : parlez d'une étude, d'un praticien, d'une agence.",
];

const puces = (lignes: ReadonlyArray<string>): string => lignes.map((l) => `- ${l}`).join("\n");

export function construireGuide(): string {
  return [
    "## Principes",
    puces(PRINCIPES),
    "## Secteurs d'exemple",
    puces(SECTEURS_EXEMPLE),
    "## Jargon",
    "Interdit dans le titre, l'alt, la méta, la légende, le résumé et les mots-clés. Dans la description et la FAQ : une seule fois, et traduit aussitôt (parenthèse ou « c'est-à-dire »).",
    puces(JARGON_TERMES),
    "## Avant / après",
    EXEMPLES_AVANT_APRES.map((e, i) => `${i + 1}. « ${e.avant} » devient « ${e.apres} »`).join(
      "\n",
    ),
    "## Processus de l'entreprise",
    "Choisissez le ou les processus que VOTRE image évoque, puis l'offre liée (Journée IA, formations, audit, mise en place sur mesure, coaching individuel). Variez d'une fiche à l'autre.",
    puces(PROCESSUS.map((p) => `${p.libelle} : ${p.objectif}`)),
    "## Accroche",
    puces(ACCROCHE),
    "## Structure de la description",
    STRUCTURE_DESCRIPTION.map((l, i) => `${i + 1}. ${l}`).join("\n"),
    "## Limites",
    puces(LIMITES),
  ].join("\n\n");
}
