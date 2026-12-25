import { buildCollectionPageJsonLd } from "@/lib/seo";
import { SITE_URL } from "@/lib/site-url";
import { buildSpeakableSpecification } from "@/lib/seo/speakable-universal";
import { ALL_GLOSSARY_TERMS_EXTENDED, GLOSSARY_UPDATED_ISO } from "@/content/glossary-extension";
import { NB_TERMES } from "./contenu-2027";

export const TITRE_HUB_2027 = `Glossaire de l’IA en entreprise : ${NB_TERMES} termes · Axion-IA.com`;
export const DESCRIPTION_HUB_2027 = `Un mot d’IA vous échappe ? Sa définition simple, un exemple en entreprise et ses limites. ${NB_TERMES} termes expliqués sans jargon, par famille.`;

/** CollectionPage + DefinedTermSet (les 105 DefinedTerm, mêmes `@id` que l'ancienne page). */
export function jsonLdHub2027() {
  const urlHub = `${SITE_URL}/fr/glossaire`;
  return [
    buildCollectionPageJsonLd({
      locale: "fr",
      path: "/glossaire",
      name: "Glossaire de l’IA en entreprise",
      description: DESCRIPTION_HUB_2027,
      dateModified: GLOSSARY_UPDATED_ISO,
      speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
    }),
    {
      "@context": "https://schema.org",
      "@type": "DefinedTermSet",
      "@id": `${urlHub}#glossaire`,
      name: "Glossaire de l'IA en entreprise · Axion-IA.com",
      description:
        "Le vocabulaire de l'intelligence artificielle en entreprise, défini en clair, avec des exemples de PME françaises.",
      inLanguage: "fr",
      url: urlHub,
      dateModified: GLOSSARY_UPDATED_ISO,
      publisher: { "@id": `${SITE_URL}/#organization` },
      speakable: buildSpeakableSpecification({ selectors: ["[data-aeo='glossary-intro']"] }),
      hasDefinedTerm: ALL_GLOSSARY_TERMS_EXTENDED.map((t) => ({
        "@type": "DefinedTerm",
        "@id": `${urlHub}/${t.slug}#term`,
        termCode: t.slug,
        name: t.term,
        description: t.definition,
        url: `${urlHub}/${t.slug}`,
        inDefinedTermSet: { "@id": `${urlHub}#glossaire` },
      })),
    },
  ];
}
