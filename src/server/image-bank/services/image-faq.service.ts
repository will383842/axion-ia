// G2 (Will, décision D1) — FAQ courte et vérifiable d'une image de la galerie.
//
// Les deux questions portent uniquement sur des faits de la fiche : la licence
// indiquée et la manière de citer l'image.
// Aucun prix, aucune promesse de résultat.
//
// Le texte visible et le JSON-LD `FAQPage` sortent de LA MÊME liste : ils ne
// peuvent pas diverger (exigence Google : réponse structurée identique au
// contenu affiché).

import { contientMontant } from "@/lib/galerie/retirer-prix-affiches";

export type ImageFaqLocale = "fr" | "en";

export type ImageFaqItem = {
  question: string;
  answer: string;
};

/** Une question de la fiche réécrite, telle qu'écrite en base (colonne `faq`). */
export type FaqFiche = { question: string; reponse: string };

const QUESTION_MAX = 200;
const REPONSE_MAX = 600;

function texteValide(valeur: unknown, max: number): valeur is string {
  return (
    typeof valeur === "string" &&
    valeur.trim().length > 0 &&
    [...valeur].length <= max &&
    !/[<>]/.test(valeur) &&
    !contientMontant(valeur)
  );
}

/**
 * Lit la colonne `faq` : 2 à 4 questions/réponses valides, sinon `null`.
 * Un seul élément invalide invalide toute la liste (la page garde alors les
 * deux questions habituelles).
 */
export function lireFaqFiche(valeur: unknown): FaqFiche[] | null {
  if (!Array.isArray(valeur) || valeur.length < 2 || valeur.length > 4) return null;
  const liste: FaqFiche[] = [];
  for (const element of valeur) {
    if (typeof element !== "object" || element === null || Array.isArray(element)) return null;
    const { question, reponse } = element as Record<string, unknown>;
    if (!texteValide(question, QUESTION_MAX) || !texteValide(reponse, REPONSE_MAX)) return null;
    liste.push({ question: question.trim(), reponse: reponse.trim() });
  }
  return liste;
}

/** Texte de fiche qui annonce une licence libre ou une réutilisation permise. */
const ANNONCE_REUTILISATION =
  /cc[\s-]?by|creative\s*commons|réutilis|reus(e|able)|librement|libre d'utilisation|free to use|royalty/i;

const normaliser = (texte: string) => texte.trim().toLocaleLowerCase("fr").replace(/\s+/g, " ");

function sansDoublons(items: ImageFaqItem[]): ImageFaqItem[] {
  const vues = new Set<string>();
  return items.filter((item) => {
    const cle = normaliser(item.question);
    if (vues.has(cle)) return false;
    vues.add(cle);
    return true;
  });
}

/**
 * Construit les questions/réponses de la fiche.
 *
 * @param attribution  Ligne de crédit affichée sur la page (elle contient déjà
 *                     l'auteur, la licence et la source) — réutilisée telle
 *                     quelle pour que la réponse « comment citer » soit exacte.
 * @param licenseLabel Licence lisible de l'image (ex. « CC BY 4.0 »).
 * @param faqFiche     Questions de la fiche déjà validées par `lireFaqFiche`
 *                     (`null` : les deux questions habituelles).
 */
export function buildImageFaqItems(args: {
  attribution: string;
  licenseLabel: string;
  locale: ImageFaqLocale;
  faqFiche?: FaqFiche[] | null;
  /** Mention de droits d'un logo ou d'une image réservée : la question de réutilisation la cite (précédée d'un « Non » pour une image réservée). */
  droitsReserves?: string | null;
  /** Objet de la question de refus : « logo » (défaut) ou « image » (image réservée, hors logo). */
  objetReserve?: "logo" | "image";
  /** Aucune licence annoncée (image faite par IA) : la réponse ne promet aucun droit. */
  sansLicence?: boolean;
}): ImageFaqItem[] {
  const { attribution, licenseLabel, locale, faqFiche, droitsReserves } = args;

  if (droitsReserves) {
    const image = args.objetReserve === "image";
    // Image réservée ou logo : une réponse de fiche qui annonce une licence libre ou une réutilisation
    // serait fausse, on ne la reprend pas.
    // Image réservée : le refus vient en premier, une réponse citée seule (moteur, IA, lecteur d'écran) reste juste.
    // Logo : la mention seule. Elle autorise l'usage de presse et de citation : un « Non » devant la contredirait.
    const refus =
      locale === "en"
        ? {
            question: `Can I reuse ${image ? "this image" : "this logo"}?`,
            answer: image
              ? `No, not without written permission. ${droitsReserves}`
              : droitsReserves,
          }
        : {
            question: `Puis-je réutiliser ${image ? "cette image" : "ce logo"} ?`,
            answer: image ? `Non, pas sans autorisation écrite. ${droitsReserves}` : droitsReserves,
          };
    const base = (faqFiche ?? [])
      .filter((q) => !ANNONCE_REUTILISATION.test(`${q.question} ${q.reponse}`))
      // La même question posée par la fiche ne remplace jamais cette réponse.
      .filter((q) => normaliser(q.question) !== normaliser(refus.question))
      .map((q) => ({ question: q.question, answer: q.reponse }));
    return sansDoublons([...base, refus]);
  }

  if (args.sansLicence) {
    const reponse =
      locale === "en"
        ? {
            question: "Can I reuse this image?",
            answer: `No reuse licence is announced for this image. Please write to us from the Contact page before using it. ${attribution}`,
          }
        : {
            question: "Puis-je réutiliser cette image ?",
            answer: `Aucune licence de réutilisation n'est annoncée pour cette image. Avant de la reprendre, écrivez-nous depuis la page Contact. ${attribution}`,
          };
    const base = (faqFiche ?? [])
      .filter((q) => !ANNONCE_REUTILISATION.test(`${q.question} ${q.reponse}`))
      .filter((q) => normaliser(q.question) !== normaliser(reponse.question))
      .map((q) => ({ question: q.question, answer: q.reponse }));
    const citer =
      locale === "en"
        ? { question: "How should I credit this image?", answer: attribution }
        : { question: "Comment citer cette image ?", answer: attribution };
    return sansDoublons(base.length > 0 ? [...base, reponse] : [reponse, citer]);
  }

  if (faqFiche && faqFiche.length > 0) {
    return sansDoublons([
      ...faqFiche.map((q) => ({ question: q.question, answer: q.reponse })),
      locale === "en"
        ? {
            question: "Can I reuse this image?",
            answer: `Yes, under the ${licenseLabel} license, with this credit: ${attribution}`,
          }
        : {
            question: "Puis-je réutiliser cette image ?",
            answer: `Oui, sous licence ${licenseLabel}, avec ce crédit : ${attribution}`,
          },
    ]);
  }

  if (locale === "en") {
    return [
      {
        question: "Is the image free to use?",
        answer: `Yes. It is published under the ${licenseLabel} license: you may reuse it, including commercially, provided you credit the author and the source.`,
      },
      {
        question: "How should I credit this image?",
        answer: attribution,
      },
    ];
  }

  return [
    {
      question: "L'image est-elle libre d'utilisation ?",
      answer: `Oui. Elle est publiée sous licence ${licenseLabel} : vous pouvez la réutiliser, y compris à des fins commerciales, à condition de créditer l'auteur et la source.`,
    },
    {
      question: "Comment citer cette image ?",
      answer: attribution,
    },
  ];
}

/**
 * Nœud `FAQPage` correspondant, destiné au `@graph` de la page.
 * Les libellés sont repris mot pour mot depuis `items` (visible = structuré).
 */
export function buildImageFaqJsonLd(args: {
  pageUrl: string;
  locale: ImageFaqLocale;
  items: ImageFaqItem[];
}): Record<string, unknown> & { "@type": "FAQPage"; "@id": string } {
  return {
    "@type": "FAQPage",
    "@id": `${args.pageUrl}#faq`,
    inLanguage: args.locale === "fr" ? "fr-FR" : "en-US",
    mainEntity: args.items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}
