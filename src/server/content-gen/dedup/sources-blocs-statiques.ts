// Sources de blocs du registre central des doublons : LECTURE SEULE, sans base.
// Une fonction par famille de pages (plan §4 de docs/seo/ANTI-DOUBLON-ETUDE.md).
// Les articles (Article.faqJson, bodyText) viennent de la base : ils seront branchés par la
// PR du générateur, pas ici.

import { FICHES_LOCALES } from "@/content/villes/fiches-locales";
import { IMPLEMENTATIONS } from "@/content/implementation";
import { buildImageFaqItems } from "@/server/image-bank/services/image-faq.service";
import type { BlocTexte } from "./registre-textes";

/** Fiches locales : prose (3 paragraphes) et 3 questions de FAQ par ville. */
export function blocsFichesVilles(): BlocTexte[] {
  const out: BlocTexte[] = [];
  for (const f of Object.values(FICHES_LOCALES)) {
    const page = `ville/${f.slug}`;
    const jetons = [f.nomVille, f.slug.replace(/-/g, " ")];
    for (const t of Object.values(f.prose))
      out.push({ page, type: "paragraphe", texte: t, jetons });
    for (const q of f.faqLocale) {
      out.push({ page, type: "faq-question", texte: q.q, jetons });
      out.push({ page, type: "paragraphe", texte: q.a, jetons });
    }
  }
  return out;
}

/** Pages de services d'implémentation (copie française). */
export function blocsContenusServices(): BlocTexte[] {
  const out: BlocTexte[] = [];
  for (const s of IMPLEMENTATIONS) {
    const page = `service/${s.slug}`;
    const jetons = [s.fr.title, s.slug.replace(/-/g, " ")];
    out.push({ page, type: "paragraphe", texte: s.fr.answer, jetons });
    for (const b of s.fr.benefits)
      out.push({ page, type: "paragraphe", texte: b.description, jetons });
    for (const p of s.fr.processSteps)
      out.push({ page, type: "paragraphe", texte: p.description, jetons });
    for (const f of s.fr.faqs) {
      out.push({ page, type: "faq-question", texte: f.question, jetons });
      out.push({ page, type: "paragraphe", texte: f.answer, jetons });
    }
  }
  return out;
}

/**
 * FAQ de la galerie : un gabarit fixe, rendu sur chaque fiche d'image. Il est compté UNE
 * fois (page « galerie/gabarit ») : sa répétition sur les fiches est voulue, ce qu'on
 * cherche est qu'une autre famille de pages reprenne ses questions.
 */
export function blocsFaqGalerie(): BlocTexte[] {
  return buildImageFaqItems({
    attribution: "Auteur, licence et source.",
    licenseLabel: "CC BY 4.0",
    locale: "fr",
  }).map((i) => ({ page: "galerie/gabarit", type: "faq-question" as const, texte: i.question }));
}

export function tousLesBlocsStatiques(): BlocTexte[] {
  return [...blocsFichesVilles(), ...blocsContenusServices(), ...blocsFaqGalerie()];
}
