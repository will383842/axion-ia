import type { Metadata } from "next";
import { notFound } from "next/navigation";

// Dev-only component gallery. Reach it at /fr/components in development only.
// Sprint 4 will add composite sections; Sprint 5 builds product pages on top.
//
// GEO-138 (audit GEO/AEO 2026-08-15) — cette page n'exportait AUCUNE metadata :
// elle héritait donc du layout racine `robots: { index: true, follow: true }`,
// le titre par défaut de la home et (avant ce lot) son canonical `/fr`. Elle
// répondait 200 sans `X-Robots-Tag` — seul le `Disallow` de robots.txt la
// protégeait, ce qui n'empêche pas l'indexation d'une URL découverte par lien.
// Aligné sur `/[locale]/design/page.tsx`, qui porte déjà ce noindex.
export const metadata: Metadata = {
  title: { absolute: "Bibliothèque de composants · Axion-IA.com" },
  robots: { index: false, follow: false },
};

// Page de travail : 404 en production, visible seulement hors production.
// `force-dynamic` : sans lui, un `notFound()` figé au build peut être servi en 200 (cf. `[...catchall]`).
export const dynamic = "force-dynamic";

// `NODE_ENV` est remplacé au build : en production la branche disparaît, import compris, et les
// composants clients de la galerie ne pèsent plus dans le JavaScript d'une page qui répond 404.
async function GalerieHorsProduction() {
  if (process.env.NODE_ENV !== "production") {
    const { Galerie } = await import("./Galerie");
    return <Galerie />;
  }
  return null;
}

export default function ComponentsPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return <GalerieHorsProduction />;
}
