import { buildWebPageJsonLd } from "@/lib/seo";
import { SITE_URL } from "@/lib/site-url";
import { buildSpeakableSpecification } from "@/lib/seo/speakable-universal";
import { GLOSSARY_UPDATED_ISO, type GlossaryTermExtended } from "@/content/glossary-extension";

/** WebPage + DefinedTerm (même `@id` `#term` que le `DefinedTermSet` du hub). L'organisation reste par `@id`. */
export function jsonLdFiche2027(term: GlossaryTermExtended, titre: string) {
  const urlHub = `${SITE_URL}/fr/glossaire`;
  const urlTerme = `${urlHub}/${term.slug}`;
  return [
    buildWebPageJsonLd({
      locale: "fr",
      path: `/glossaire/${term.slug}`,
      id: urlTerme,
      name: titre,
      description: term.definition,
      dateModified: GLOSSARY_UPDATED_ISO,
    }),
    {
      "@context": "https://schema.org",
      "@type": "DefinedTerm",
      "@id": `${urlTerme}#term`,
      termCode: term.slug,
      name: term.term,
      description: term.definition,
      alternateName: [...term.aliases],
      inDefinedTermSet: {
        "@type": "DefinedTermSet",
        "@id": `${urlHub}#glossaire`,
        name: "Glossaire de l'IA en entreprise · Axion-IA.com",
        url: urlHub,
      },
      url: urlTerme,
      inLanguage: "fr",
      subjectOf: {
        "@type": "WebPage",
        "@id": urlTerme,
        url: urlTerme,
        isPartOf: { "@type": "WebSite", "@id": `${SITE_URL}/#website` },
        dateModified: GLOSSARY_UPDATED_ISO,
        speakable: buildSpeakableSpecification({ selectors: ['[data-aeo="glossary-definition"]'] }),
      },
    },
  ];
}
