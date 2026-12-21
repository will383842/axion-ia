/**
 * Données structurées de la landing apporteurs v2027 : WebPage, FAQPage (texte visible = JSON-LD) et le JobPosting
 * prudent de l'ancienne page (décision de Will du 25/11/2026, construit par `buildApporteurJobPostingJsonLd`).
 * Le BreadcrumbList est émis par `FilAriane`.
 */
import { webPageApporteurs, faqApporteurs } from "@/components/recrutement/landings/jsonld";
import { buildApporteurJobPostingJsonLd } from "@/lib/seo/job-posting-apporteur";

import { CHEMIN, DATE_MAJ_ISO, DESCRIPTION_META, FAQ, TITRE_META } from "./contenu-2027";

export function jsonLdLandingApporteurs2027() {
  const webPage = webPageApporteurs({
    locale: "fr",
    path: CHEMIN,
    name: TITRE_META,
    description: DESCRIPTION_META,
    speakable: ["h1", "[data-en-bref]"],
    ariane: true,
    dateModified: DATE_MAJ_ISO,
  });
  const faq = faqApporteurs(
    FAQ.map((f) => ({ question: f.q, reponse: f.r })),
    DATE_MAJ_ISO,
  );
  return [webPage, faq, buildApporteurJobPostingJsonLd("fr")] as const;
}
