/**
 * Données structurées d'Audit IA v2027. Le BreadcrumbList est émis par `FilAriane`, le FAQPage par `Faq` (même liste
 * que le texte visible). `Organization`, `WebSite` et `Person` restent au layout. Ni `Offer`, ni `AggregateRating`, ni
 * `HowTo` : les audits sont sur devis, aucun avis, la section visible « Comment ça se passe » reste du texte.
 */
import { SITE_EDITORIAL_DATE, SITE_URL } from "@/lib/seo";
import {
  buildCollectionPageJsonLd,
  buildHowToJsonLd,
  buildItemListJsonLd,
  buildPageImageGraphJsonLd,
  buildServiceJsonLd,
  buildWebPageJsonLd,
} from "@/lib/seo";

import { buildSpeakableSpecification } from "@/lib/seo/speakable-universal";

import { CHEMIN_HUB, DATE_MAJ_ISO, HUB, NIVEAUX, type CleNiveau } from "./contenu-2027";

const ORGANIZATION_ID = `${SITE_URL}/#organization`;
const SPEAKABLE = { selectors: ["#hero-heading", "[data-en-bref]"] };
const ZONE = [{ type: "Country", name: "France" }] as const;

export function jsonLdAuditHub2027() {
  const webPage = buildCollectionPageJsonLd({
    locale: "fr",
    path: CHEMIN_HUB,
    name: "Audit IA en entreprise : où gagner de la marge",
    description: HUB.descriptionMeta,
    datePublished: SITE_EDITORIAL_DATE,
    dateModified: DATE_MAJ_ISO,
    speakable: SPEAKABLE,
  });
  const service = buildServiceJsonLd({
    locale: "fr",
    path: CHEMIN_HUB,
    name: "Audit IA en entreprise",
    description:
      "Audit IA en entreprise, partout en France : repérage des tâches que l’IA peut prendre, classement par rentabilité, plan chiffré en heures et en euros. Deux niveaux (audit ciblé, un service ; audit stratégique, plusieurs services), sur devis écrit.",
    serviceType: "Audit IA",
    dateModified: DATE_MAJ_ISO,
    areasServed: [...ZONE],
    providerId: ORGANIZATION_ID,
  });
  const liste = buildItemListJsonLd({
    locale: "fr",
    path: CHEMIN_HUB,
    name: "Les deux niveaux d’audit IA",
    items: HUB.niveaux.cartes.map((c, i) => ({
      position: i + 1,
      name: c.nom,
      url: `${SITE_URL}${c.href}`,
      description: c.texte,
    })),
  });
  // HowTo et ImageObject de l'ancien hub : conservés (retrait seulement par l'essai D21 / décision de PC 3). Le HowTo
  // suit les trois étapes VISIBLES de « Comment ça se passe », sans durée ni délai (registre).
  const howTo = buildHowToJsonLd({
    locale: "fr",
    path: CHEMIN_HUB,
    name: "Comment se passe un audit IA Axion-IA.com",
    description:
      "Trois étapes, du premier échange au plan chiffré : un échange, un devis écrit, l’audit puis le plan.",
    steps: [
      {
        name: HUB.deroule.etapes[0],
        text: "Un premier échange pour décrire votre organisation, vos outils et ce que vous aimeriez regarder en priorité.",
      },
      {
        name: HUB.deroule.etapes[1],
        text: "Un devis écrit vous est remis avant tout démarrage. Rien ne se paie en ligne.",
      },
      {
        name: HUB.deroule.etapes[2],
        text: "Les tâches sont repérées, classées par rentabilité et chiffrées en heures et en euros, puis remises dans un plan.",
      },
    ],
  });
  const images = buildPageImageGraphJsonLd({ locale: "fr", path: CHEMIN_HUB });
  // WebPageElement de l'ancien hub (émis par `AuditHero`), rebranché : il désigne le héros lu à voix haute. Les
  // sélecteurs sont ceux de la page 2027 (titre et « En bref »), le nœud est rattaché à la page, donc à l'éditeur.
  const heros = {
    "@context": "https://schema.org",
    "@type": "WebPageElement",
    "@id": `${SITE_URL}/fr${CHEMIN_HUB}#heros`,
    cssSelector: SPEAKABLE.selectors[0],
    isPartOf: { "@id": `${SITE_URL}/fr${CHEMIN_HUB}#collectionpage` },
    publisher: { "@id": ORGANIZATION_ID },
    speakable: buildSpeakableSpecification({ selectors: [...SPEAKABLE.selectors] }),
  } as const;
  return [webPage, service, liste, howTo, heros, ...(images ? [images] : [])] as const;
}

export function jsonLdAuditNiveau2027(cle: CleNiveau) {
  const n = NIVEAUX[cle];
  const webPage = buildWebPageJsonLd({
    locale: "fr",
    path: n.chemin,
    name: `${n.h1.avant}${n.h1.accent}${n.h1.apres}`,
    description: n.descriptionMeta,
    datePublished: SITE_EDITORIAL_DATE,
    dateModified: DATE_MAJ_ISO,
    speakable: SPEAKABLE,
  });
  const service = buildServiceJsonLd({
    locale: "fr",
    path: n.chemin,
    name: n.nomCourt,
    description: n.serviceDescription,
    serviceType: n.serviceType,
    dateModified: DATE_MAJ_ISO,
    areasServed: [...ZONE],
    providerId: ORGANIZATION_ID,
  });
  // HowTo de l'ancienne page, gardé : les étapes sont VISIBLES (section « Trois étapes vers… »), sans durée ni délai.
  const howTo = buildHowToJsonLd({
    locale: "fr",
    path: n.chemin,
    name: n.etapes.titre.avant + n.etapes.titre.accent,
    description: n.descriptionMeta,
    steps: n.etapes.liste.map((t) => ({ name: t, text: t })),
  });
  return [webPage, service, howTo] as const;
}
