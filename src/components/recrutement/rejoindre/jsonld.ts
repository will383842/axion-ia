// JSON-LD de la page « Rejoindre l'équipe » : WebPage + FAQPage = les Q/R visibles. Le
// BreadcrumbList est émis par le composant `Breadcrumbs`. Aucun fait inventé : ni salaire, ni
// avis, ni note.
import type { Locale } from "@/i18n/routing";
import { faqApporteurs, webPageApporteurs } from "@/components/recrutement/landings/jsonld";
import { DATE_MAJ, DESCRIPTION_PAGE, FAQ_REJOINDRE, TITRE_PAGE } from "./contenu";

const PATH = "/devenir-commercial-ia";

export function jsonLdRejoindre(locale: Locale) {
  return [
    webPageApporteurs({
      locale,
      path: PATH,
      name: TITRE_PAGE,
      description: DESCRIPTION_PAGE,
      dateModified: DATE_MAJ.iso,
      speakable: ["h1", "[data-en-bref]"],
      ariane: true,
    }),
    faqApporteurs(FAQ_REJOINDRE, DATE_MAJ.iso),
  ];
}
