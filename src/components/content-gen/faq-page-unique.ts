/**
 * UN SEUL `FAQPage` par article : les questions du corps (déjà visibles) réunies aux
 * questions de `faqJson` que le corps ne contient pas (affichées par `ArticleFaq`).
 * Aucune question inventée. `null` si le corps n'a aucune FAQ : `ArticleFaq` émet alors le sien.
 */
import { itemsPourJsonLd, type ArticleFaqItem } from "./ArticleFaq";
import { FOUNDER_PERSON_ID } from "@/lib/brand";
import { buildFaqJsonLd } from "@/lib/seo";
import {
  extraireFaqDuCorps,
  questionsAbsentesDuCorps,
} from "@/server/content-gen/shared/faq-from-body";

export function faqPageUnique(
  faqJsonItems: ReadonlyArray<ArticleFaqItem>,
  corpsHtml: string | null | undefined,
  dateModified?: string | null,
) {
  const restantes = questionsAbsentesDuCorps(faqJsonItems, corpsHtml);
  const duCorps = extraireFaqDuCorps(corpsHtml);
  const jsonLd =
    duCorps.length > 0
      ? buildFaqJsonLd({
          items: [...duCorps, ...itemsPourJsonLd(restantes)],
          ...(dateModified ? { dateModified } : {}),
          // Auteur = fondateur (E-E-A-T), jamais la persona éditoriale par défaut.
          authorId: FOUNDER_PERSON_ID,
          // Le corps n'a pas les attributs data-faq-q / data-faq-a.
          speakable: false,
        })
      : null;
  return { restantes, jsonLd };
}
