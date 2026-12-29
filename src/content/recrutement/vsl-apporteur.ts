// Page VSL de recrutement d'apporteurs — CONTENU de `/apporteur-affaires/video`
// et de `/apporteur-affaires/video/merci` (plan `_PLAN-VSL-TUNNEL-APPORTEURS-2026-10-05`,
// lot 3 ; textes de `02-ACQUISITION-CREATIF.md` §6 et §7, tranchés par `03`).
//
// ── Ce qui a écrit chaque phrase ────────────────────────────────────────────
// Un visiteur venu d'une publicité Facebook ou Instagram, sur son téléphone,
// qui donne dix secondes. TRÈS PEU DE TEXTE, une colonne, UN seul bouton répété.
//
// 🔴 VOUVOIEMENT partout (décision du 29/09/2026).
// 🔴 AUCUN MONTANT EN DUR : la seule somme de la page vient de `pricing.ts` et
//    entre par un PARAMÈTRE (`faqVsl`). Deux barèmes publics ont déjà divergé de
//    150 € pour un montant recopié. Aucun gain en tête de page (décision 11 du
//    plan 03) : le chiffre vit en petit, « à titre indicatif », dans la FAQ.
// 🔴 AUCUN Qualiopi, AUCUN parrainage (jamais, dans une publicité ni sur sa page).
// 🔴 AUCUN numéro de téléphone public.
// 🔴 VOCABULAIRE : « recommander », « présenter », « mettre en relation »,
//    « échange ». Jamais « commercial », « poste », « recrutement », « entretien »
//    ni le verbe « vendre » (R7 du plan 03, décisions du 19/09 et du 03/09).
// 🔴 AUCUN DÉLAI DE RÉPONSE PROMIS, aucun compteur de rareté, aucun faux témoignage.
// 🔴 « Vous recevez un e-mail » : l'envoi est fait par la capture (autre PR) ; ces
//    textes ne promettent pas d'appel.
//
// Le test `vsl-apporteur.spec.ts` verrouille ces règles sur le TEXTE servi.

import { VSL_PAGE_PATH } from "@/lib/commercial-application/vsl-apporteur";

export * from "./vsl-apporteur-client";
export * from "./vsl-apporteur-merci";

/** Chemin de la page (sans préfixe de langue). */
export const VSL_PATH = VSL_PAGE_PATH;

export const VSL_META = {
  title: "Apporteur d'affaires IA : présentez, nous faisons le reste",
  description:
    "Vous connaissez des dirigeants de PME ? Présentez-les à Axion-IA.com. Nous nous occupons de la vente, de la facturation et de la formation.",
} as const;

export const VSL_HERO = {
  badge: "Apporteur d'affaires indépendant",
  h1: "Vous connaissez des dirigeants de PME ?",
  h1Em: "Présentez-les. Nous nous occupons du reste.",
  sousTitre:
    "Axion-IA.com forme les équipes des entreprises à l'IA. Vous recommandez, nous nous occupons de la vente, de la facturation et de la formation.",
  // 2026-10-10 (décision de Will) : la cible apporte DÉJÀ des affaires, elle ne
  // « candidate » pas. Jamais « candidature », « inscription » dans le tunnel vidéo.
  cta: "Devenir apporteur",
  /** Petite ligne SOUS chaque bouton de la page : la durée n'est plus dans le libellé. */
  ctaDuree: "2 minutes · sans engagement",
  // 2026-10-10 (ordre de Will) : JAMAIS « Aucun gain garanti », nulle part.
  micro: "Aucun frais d'entrée · Aucun quota · Sans exclusivité",
  videoLabel: "Regardez comment ça marche",
} as const;

/**
 * Le film. Les fichiers sont posés par le fondateur dans `public/videos/` ; le bloc
 * n'apparaît QUE si le MP4 ET l'affiche existent (`videoDisponible`), donc la
 * page est livrable sans film. Les sous-titres (`.vtt`) et la transcription
 * sont facultatifs : la transcription est lue dans le `.vtt` quand il existe.
 *
 * 🔴 Même domaine, pas d'hébergeur tiers : la CSP n'a pas de `media-src`, une
 * vidéo externe serait bloquée sans message (voir `content/lp/diagnostic.ts`).
 * 🔴 Nom de fichier VERSIONNÉ (`-v1`) : l'en-tête de cache de `/videos/*` est
 * long (un an, immuable) ; un film refait prend un nouveau nom.
 * 🔴 Ce cache long ne vaut QUE pour un fichier posé à la racine de `/videos/` (un seul
 * niveau) et portant l'une de ces extensions : mp4, webm, vtt, avif, webp, jpg, jpeg, png
 * (`next.config.ts`, verrouillé par `tests/unit/ci/cache-public-fichiers-seulement.spec.ts`).
 * 🔴 Une adresse demandée AVANT le dépôt du film répond 404, et ce 404 reste en cache un an
 * (même règle) : demander une purge Cloudflare de l'adresse juste après le dépôt.
 */
export const VSL_VIDEO_FICHIERS = {
  src: "/videos/vsl-apporteur-v1.mp4",
  poster: "/videos/vsl-apporteur-v1-poster.avif",
  sousTitres: "/videos/vsl-apporteur-v1.fr.vtt",
  /** Ce que lit l'affiche (« 1 min 20 ») — à ajuster à la durée réelle du film. */
  durationLabel: "1 min 20",
} as const;

/**
 * Bloc « Votre commission » (décision de Will du 05/10 : on PARLE de la
 * commission sur la page, c'est le gros point d'accroche).
 *
 * 🔴 UN INTERRUPTEUR : `AFFICHER_BLOC_COMMISSION`. Les allégations de revenus
 * sont surveillées par Meta : si la page était refusée, on retire le bloc en UN
 * commit (le passer à `false`), sans toucher à la page ni au reste du texte.
 *
 * 🔴 Le montant n'est JAMAIS écrit ici : il entre par paramètre, formaté par la
 * page à partir de `COMMISSION_FORMATION_PAR_JOURNEE_EUR` (`pricing.ts`).
 * 🔴 Il ne figure NI dans le titre de la page, NI dans le sous-titre du héro, NI
 * dans les métadonnées / OG / annonce : seulement ce bloc et la FAQ.
 * 🔴 « À titre indicatif » est dans le bloc (garde `jur:remuneration-indicative`) ;
 * la sous-ligne dit que c'est une règle du contrat et non une promesse. Aucun
 * exemple chiffré cumulé, aucun « revenu complémentaire », « sans effort » ni
 * « garanti ».
 */
export const AFFICHER_BLOC_COMMISSION: boolean = true;

export function commissionVsl(montant: string | null): {
  readonly titre: string;
  readonly indicatif: string;
  readonly montant: string;
  readonly apres: string;
  readonly sousLigne: string;
} {
  // R7 (08/11/2026) — `null` : aucun chiffre au public (`commission-publique.ts`).
  // Le bloc garde sa place et dit la règle sans montant.
  if (montant === null) {
    return {
      titre: "Votre commission",
      indicatif: "",
      montant: "Sur chaque Journée IA",
      apres: "payée, détaillée dans votre contrat",
      sousLigne:
        "Règle de calcul du contrat, pas une promesse de gain. Versée quand l'entreprise a payé à 100 %.",
    };
  }
  return {
    titre: "Votre commission",
    // « HT » comme le contrat (2026-10-10) ; espace insécable : jamais seul en début de ligne.
    montant: `${montant}\u00a0HT`,
    // Deux lignes au plus du montant : la garde `jur-copy-indicative` lit cette mention avec lui.
    indicatif: "À titre indicatif",
    apres: "par Journée IA payée par le client",
    sousLigne:
      "Règle de calcul du contrat, pas une promesse de gain. Versée quand l'entreprise a payé à 100 %.",
  };
}

/**
 * Les pastilles « pour qui ». La PREMIÈRE parle à la cible idéale (décision de
 * Will du 10/10) : quelqu'un qui apporte déjà des affaires (consultant, courtier,
 * indépendant avec un portefeuille de dirigeants).
 */
export const VSL_POUR_QUI: readonly string[] = [
  "Vous apportez déjà des affaires : l'IA complète ce que vous recommandez, sans exclusivité",
  "Vous avez des contacts de dirigeants de PME",
  "Vous gardez votre activité",
  "Aucune négociation, aucune explication technique à fournir",
];

export const VSL_PAS_POUR_QUI =
  "Ce n'est pas pour vous si vous cherchez un salaire fixe ou si vous n'avez pas de contacts en entreprise.";

export const VSL_ETAPES: readonly { readonly titre: string; readonly texte: string }[] = [
  {
    titre: "Vous présentez",
    texte: "Vous mettez en relation Axion-IA.com et un dirigeant que vous connaissez.",
  },
  {
    titre: "Nous nous occupons du reste",
    texte: "Nous menons le rendez-vous, la proposition, la facturation et la formation.",
  },
  {
    titre: "Vous recevez votre commission",
    texte: "Quand l'entreprise a payé, selon les conditions du contrat.",
  },
];

/** Section anti-doute : ce que ce n'est pas. */
export const VSL_PAS_CA: readonly string[] = [
  "Pas de frais d'entrée",
  "Pas de quota, pas d'exclusivité",
  "Pas de promesse : la commission dépend des entreprises que vous présentez",
  "Un contrat écrit, des conditions que vous lisez avant de signer",
];

/** Preuves honnêtes : ce qui existe réellement. Aucune statistique. */
export const VSL_PREUVES = {
  catalogue: {
    // R7 (08/11/2026) : plus de prix publics (hors Journée IA) — « avec leurs prix publics » retiré.
    titre: "Des formations réelles, avec leur programme détaillé",
    lien: "Voir le catalogue",
  },
  commission: {
    titre: "Une commission écrite dans votre contrat",
    texte: "Versée quand l'entreprise a payé.",
  },
  echange: {
    titre: "Un échange avant tout engagement",
  },
  /**
   * L'espace de l'apporteur (`src/app/apporteur/dossier/[id]/[jeton]/`) : après
   * signature, il porte « Déclarer une entreprise » (`DeclarationEntreprise`) et
   * « Vos déclarations » avec l'état de chacune (`ListeDeclarations` : à l'étude,
   * réservée, prestation réalisée…). 🔴 Rien de plus : pas de « tableau des
   * commissions », pas de durée de saisie promise.
   */
  espace: {
    titre: "Votre lien personnel",
    texte:
      "Une fois le contrat signé, vous y présentez chaque entreprise et suivez où elle en est.",
  },
} as const;

/**
 * Les six questions. La somme et le taux sont passés en PARAMÈTRES (libellés déjà
 * formatés par la page à partir de `pricing.ts`), « à titre indicatif » dans la même
 * phrase (garde `jur:remuneration-indicative`).
 */
export function faqVsl(
  commissionParJournee: string | null,
  tauxMiseEnService: string | null,
): readonly {
  readonly id: string;
  readonly question: string;
  readonly answer: string;
}[] {
  const miseEnService =
    tauxMiseEnService === null
      ? ""
      : ` et ${tauxMiseEnService} du montant HT des frais de mise en service payés`;
  return [
    {
      id: "ia",
      question: "Faut-il connaître l'IA ?",
      answer: "Non. Vous présentez ; nous nous occupons des explications.",
    },
    {
      id: "statut",
      question: "Faut-il un statut ?",
      answer:
        "Oui : vous intervenez comme indépendant (micro-entreprise ou société), avec un SIREN actif pour signer. Vous n'êtes pas salarié d'Axion-IA.com.",
    },
    {
      id: "gains",
      question: "Combien puis-je gagner ?",
      // R7 (08/11/2026) — `null` : aucun chiffre au public (`commission-publique.ts`).
      answer:
        commissionParJournee === null
          ? "Une commission sur chaque Journée IA payée, détaillée dans votre contrat. Cela dépend des entreprises que vous présentez et de celles qui signent."
          : `À titre indicatif, ${commissionParJournee}\u00a0HT par Journée IA payée par le client${miseEnService}, selon le contrat. Cela dépend des entreprises que vous présentez et de celles qui signent.`,
    },
    {
      id: "negocier",
      question: "Dois-je négocier quelque chose ?",
      answer:
        "Non. Vous présentez ; nous nous occupons du rendez-vous, de la proposition et de la facturation.",
    },
    {
      id: "frais",
      question: "Y a-t-il des frais, un quota, une exclusivité ?",
      answer: "Non, aucun des trois.",
    },
    {
      id: "apres",
      question: "Que se passe-t-il après ma demande ?",
      answer:
        "Vous choisissez un créneau et la confirmation vous est envoyée par e-mail ; si vous ne réservez pas tout de suite, le lien vous est envoyé un peu plus tard. Si nous poursuivons ensemble, vous complétez un dossier en ligne, puis un contrat vous est proposé.",
    },
  ];
}
