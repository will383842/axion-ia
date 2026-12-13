// JSON-LD de la page « Rejoindre l'équipe » : WebPage + FAQPage = les Q/R visibles. Le
// BreadcrumbList est émis par le composant `Breadcrumbs`. Aucun fait inventé : ni salaire, ni
// avis, ni note.
import type { Locale } from "@/i18n/routing";
import { buildFaqJsonLd, buildWebPageJsonLd } from "@/lib/seo";
import { FOUNDER_PERSON_ID } from "@/lib/brand";
import { SITE_URL } from "@/lib/site-url";
import { DATE_MISE_A_JOUR_APPORTEURS } from "@/components/recrutement/landings/jsonld";
import { DESCRIPTION_PAGE, FAQ_REJOINDRE, TITRE_PAGE } from "./contenu";

const PATH = "/devenir-commercial-ia";

export function jsonLdRejoindre(locale: Locale) {
  return [
    buildWebPageJsonLd({
      locale,
      path: PATH,
      name: TITRE_PAGE,
      description: DESCRIPTION_PAGE,
      datePublished: "2026-06-08",
      dateModified: DATE_MISE_A_JOUR_APPORTEURS,
      breadcrumb: { "@id": `${SITE_URL}/${locale}${PATH}#breadcrumb` },
    }),
    buildFaqJsonLd({
      items: FAQ_REJOINDRE.map((f) => ({ question: f.question, answer: f.reponse })),
      authorId: FOUNDER_PERSON_ID,
      dateModified: DATE_MISE_A_JOUR_APPORTEURS,
      speakable: false,
    }),
  ];
}
