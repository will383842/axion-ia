/**
 * JSON-LD d'une page prestation × ville v2027 : WebPage, Service (`areaServed` City, aucun prix, aucune `Offer`),
 * BreadcrumbList (= fil visible). PAS de FAQPage (essai D7 : les questions restent visibles), aucun LocalBusiness,
 * aucune adresse, aucune note.
 */
import type { Ville } from "@/content/villes";
import { aVille } from "@/content/villes/journee-ia-locale";
import { estCitableDansLeMaillage } from "@/content/villes/villes-indexees";
import { SITE_URL, buildBreadcrumbJsonLd, buildServiceJsonLd } from "@/lib/seo";

import { FAMILLES, avecVille, type FamillePrestation } from "./contenu";

export const DATE_MAJ_PRESTATION_VILLE = "2026-12-19";

export function jsonLdPrestationVille(
  ville: Ville,
  famille: FamillePrestation,
): Array<Record<string, unknown>> {
  const f = FAMILLES[famille];
  const a = aVille(ville.nameFr);
  const path = `${f.cheminVille}/${ville.slug}` as `/${string}`;
  const url = `${SITE_URL}/fr${path}`;
  const nom = `${f.nom} ${a}`;
  const description = avecVille(f.enBref, a);
  return [
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      "@id": `${url}#page`,
      url,
      name: `${nom} · Axion-IA.com`,
      description,
      inLanguage: "fr-FR",
      dateModified: DATE_MAJ_PRESTATION_VILLE,
      isPartOf: { "@id": `${SITE_URL}/#website` },
      author: { "@id": `${SITE_URL}/#organization` },
      breadcrumb: { "@id": `${url}#breadcrumb` },
    },
    buildServiceJsonLd({
      locale: "fr",
      path,
      name: `${nom} · Axion-IA.com`,
      description,
      serviceType: f.nom,
      areasServed: [
        {
          type: "City",
          name: ville.nameFr,
          ...(estCitableDansLeMaillage(ville.slug)
            ? { url: `${SITE_URL}/fr/implantations/${ville.region}/${ville.slug}` }
            : {}),
        },
      ],
    }) as unknown as Record<string, unknown>,
    buildBreadcrumbJsonLd({
      locale: "fr",
      items: [
        { name: "Accueil", href: "/" },
        { name: "Implantations", href: "/implantations" },
        { name: f.nom, href: f.chemin },
        { name: ville.nameFr, href: path },
      ],
    }) as unknown as Record<string, unknown>,
  ];
}
