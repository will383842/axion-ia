// Nœuds JSON-LD de l'accueil v2027, construits à UN seul endroit (fonction pure, testable sans rendre la page).
// Mêmes fabriques que l'ancienne page : WebPage, Service de la Journée IA (même objet que la landing), FAQPage
// (même liste que le texte visible) ; en plus, l'ItemList des prestations (maquette, FICHE-SEO v4).
// `Organization`, `WebSite` et `Person` restent émis par le layout : référencés par `@id`, jamais redéclarés.

import { DATE_MISE_A_JOUR_JOURNEE_IA } from "@/content/journee-ia-commun";
import { FOUNDER_PERSON_ID } from "@/lib/brand";
import { OG_IMAGE_HAUTEUR, OG_IMAGE_LARGEUR } from "@/lib/og-format";
import {
  SITE_EDITORIAL_DATE,
  SITE_URL,
  buildFaqJsonLd,
  buildItemListJsonLd,
  buildWebPageJsonLd,
  urlOgParDefaut,
} from "@/lib/seo";
import { JOURNEE_IA_SERVICE_ID, buildJourneeIaServiceJsonLd } from "@/lib/seo/journee-ia-service";

import {
  DESCRIPTION_META,
  FAQ,
  NOM_PAGE,
  OG_EYEBROW,
  PRESTATIONS,
  resoudre,
  texteBrut,
} from "./contenu-2027";

export function jsonLdAccueil2027() {
  const webPage = buildWebPageJsonLd({
    locale: "fr",
    path: "/",
    name: NOM_PAGE,
    description: resoudre(DESCRIPTION_META),
    datePublished: SITE_EDITORIAL_DATE,
    dateModified: DATE_MISE_A_JOUR_JOURNEE_IA,
    about: { "@id": `${SITE_URL}/#organization` },
    mentions: [{ "@id": JOURNEE_IA_SERVICE_ID }],
    speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
    extra: {
      primaryImageOfPage: {
        "@type": "ImageObject",
        "@id": `${SITE_URL}/fr#primaryimage`,
        url: urlOgParDefaut({ title: NOM_PAGE, eyebrow: OG_EYEBROW, path: "/" }),
        width: OG_IMAGE_LARGEUR,
        height: OG_IMAGE_HAUTEUR,
      },
    },
  });

  const service = buildJourneeIaServiceJsonLd();

  const prestations = buildItemListJsonLd({
    locale: "fr",
    path: "",
    name: "Les prestations d\u2019Axion-IA.com",
    items: PRESTATIONS.map((p, i) => ({
      position: i + 1,
      name: p.nom,
      url: `${SITE_URL}/fr${p.href}`,
    })),
  });

  const faq = buildFaqJsonLd({
    items: FAQ.map((x) => ({ question: x.q, answer: texteBrut(x.r) })),
    authorId: FOUNDER_PERSON_ID,
    speakable: false,
    dateModified: DATE_MISE_A_JOUR_JOURNEE_IA,
  });

  // Pas de graphe d'images : celui de l'ancienne page décrit ses photos (Unsplash, AVIF), absentes de la nouvelle
  // version ; l'image de la page est `primaryImageOfPage` (carte d'aperçu).
  return [webPage, service, prestations, faq];
}
