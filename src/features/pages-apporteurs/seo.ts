/** Métadonnées et données structurées des pages (plan 13, B.7 et F.3). */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";
import { buildBreadcrumbNode } from "@/lib/seo/breadcrumb-node";
import { SITE_URL } from "@/lib/site-url";

import { idImageGuide, noeudImage } from "./images/image-page";
import { cheminPage } from "./liens";
import { entreeParSlug } from "./registre";
import type { EntreeRegistre, PageApporteur } from "./types";

export const AUTEUR = { nom: "Williams Jullin", chemin: "/fr/equipe/williams" } as const;

export interface Niveau {
  nom: string;
  href: string;
}

/** Le fil d'Ariane, le même à l'écran et dans les données. Le dernier niveau est la page elle-même. */
export function filAriane(page: PageApporteur): Niveau[] {
  return [
    { nom: "Accueil", href: "/fr" },
    { nom: "Devenir apporteur d'affaires", href: "/fr/devenir-commercial-ia" },
    { nom: page.fil, href: cheminPage(page.slug) },
  ];
}

export async function metadonnees(page: PageApporteur, apercu: boolean): Promise<Metadata> {
  const meta = await buildProductMetadata({
    locale: "fr",
    path: cheminPage(page.slug).replace(/^\/fr/, ""),
    title: page.titre,
    description: page.description,
    seulementFr: true,
  });
  // Un article partout, sauf les sommaires qui ne sont que des listes.
  const article = entreeParSlug(page.slug)?.famille !== "sommaire";
  return {
    ...meta,
    ...(article && meta.openGraph ? { openGraph: { ...meta.openGraph, type: "article" } } : {}),
    title: { absolute: page.titre },
    description: page.description,
    ...(apercu ? { robots: { index: false, follow: false } } : {}),
  };
}

export function donneesStructurees(
  page: PageApporteur,
  entree: EntreeRegistre,
  ouvertes: ReadonlyArray<{ slug: string; nom: string }> = [],
): Array<Record<string, unknown>> {
  const url = `${SITE_URL}${cheminPage(page.slug)}`;
  const image = noeudImage(page.slug);
  const noeuds: Array<Record<string, unknown>> = [
    {
      "@context": "https://schema.org",
      ...buildBreadcrumbNode(
        filAriane(page).map((n) => ({ name: n.nom, url: `${SITE_URL}${n.href}` })),
      ),
      "@id": `${url}#breadcrumb`,
    },
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      "@id": `${url}#webpage`,
      url,
      name: page.titre,
      description: page.description,
      inLanguage: "fr-FR",
      ...(image ? { primaryImageOfPage: { "@id": idImageGuide(page.slug) } } : {}),
      // Aucune date sans vraie date de publication (F.12).
      ...(page.publieLe ? { datePublished: page.publieLe, dateModified: page.misAJour } : {}),
      isPartOf: { "@type": "WebSite", "@id": `${SITE_URL}/#website` },
      breadcrumb: { "@id": `${url}#breadcrumb` },
      about: { "@type": "Thing", name: "Apport d'affaires" },
      spatialCoverage: { "@type": "Country", name: "France" },
      author: {
        "@type": "Person",
        "@id": `${SITE_URL}${AUTEUR.chemin}#person`,
        name: AUTEUR.nom,
        url: `${SITE_URL}${AUTEUR.chemin}`,
      },
      publisher: {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        name: "Axion-IA.com",
      },
    },
  ];
  if (image) noeuds.push(image);
  // Seules les pages que le sommaire affiche : une page ouverte hors de ses thèmes n'y figure pas.
  const affichees = new Set(
    page.sections.flatMap((s) =>
      s.bloc.type === "sommaire" ? s.bloc.themes.flatMap((t) => t.slugs) : [],
    ),
  );
  const listees = ouvertes.filter((p) => affichees.has(p.slug));
  if (entree.famille === "sommaire" && listees.length > 0) {
    noeuds.push({
      "@context": "https://schema.org",
      "@type": "ItemList",
      itemListElement: listees.map((p, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: p.nom,
        url: `${SITE_URL}${cheminPage(p.slug)}`,
      })),
    });
  }
  for (const s of page.sections) {
    if (s.bloc.type === "definition") {
      noeuds.push({
        "@context": "https://schema.org",
        "@type": "DefinedTerm",
        name: s.bloc.terme,
        description: s.bloc.definition,
        url,
      });
    }
  }
  if (page.questions.length > 0) {
    noeuds.push({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: page.questions.map((q) => ({
        "@type": "Question",
        name: q.question,
        acceptedAnswer: { "@type": "Answer", text: q.reponse },
      })),
    });
  }
  return noeuds;
}
