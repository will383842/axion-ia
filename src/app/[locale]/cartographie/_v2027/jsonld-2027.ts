import { FOUNDER_PERSON_ID } from "@/lib/brand";
import {
  SITE_EDITORIAL_DATE,
  SITE_URL,
  buildFaqJsonLd,
  buildServiceJsonLd,
  buildWebPageJsonLd,
} from "@/lib/seo";
import { DEFINITION_CARTOGRAPHIE } from "@/content/cartographie-date";
import { DATE_MAJ_2027, DESCRIPTION_2027, FAQ_2027, PATH_2027, TITRE_2027 } from "./contenu-2027";

const SERVICE_ID = `${SITE_URL}/fr${PATH_2027}#service`;
const WEBPAGE_ID = `${SITE_URL}/fr${PATH_2027}#webpage`;

/** Service, WebPage et FAQPage de la cartographie v2027 (la FAQ est celle qui est VISIBLE, mot pour mot). */
export function jsonLdCartographie2027() {
  const service = buildServiceJsonLd({
    locale: "fr",
    path: PATH_2027,
    id: SERVICE_ID,
    name: "Cartographie de l’entreprise",
    description: DEFINITION_CARTOGRAPHIE,
    serviceType: "Cartographie de l’entreprise pour l’IA",
    category: "Formation et conseil en intelligence artificielle",
    dateModified: DATE_MAJ_2027,
    areasServed: [{ type: "Country", name: "France" }],
    availableChannels: [{ name: "Dans les locaux du client, partout en France" }],
    providerId: `${SITE_URL}/#organization`,
    audience: { audienceType: "Entreprises, associations et collectivités" },
    mainEntityOfPageId: WEBPAGE_ID,
  });
  const webPage = buildWebPageJsonLd({
    locale: "fr",
    path: PATH_2027,
    name: TITRE_2027,
    description: DESCRIPTION_2027,
    id: WEBPAGE_ID,
    datePublished: SITE_EDITORIAL_DATE,
    dateModified: DATE_MAJ_2027,
    about: { "@id": SERVICE_ID },
    breadcrumb: { "@id": `${SITE_URL}/fr${PATH_2027}#breadcrumb` },
    speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
  });
  const faq = {
    ...buildFaqJsonLd({
      items: FAQ_2027.map((f) => ({ question: f.q, answer: f.r })),
      authorId: FOUNDER_PERSON_ID,
      speakable: false,
      dateModified: DATE_MAJ_2027,
    }),
    "@id": `${SITE_URL}/fr${PATH_2027}#faq`,
    isPartOf: { "@id": WEBPAGE_ID },
  };
  return [service, webPage, faq];
}
