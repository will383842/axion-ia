// Co-located layout for /maintenance route — out of [locale]/.
//
// Required by Next.js App Router (webpack strict mode) : every page must
// have a Layout in its ancestry chain. Since /maintenance is at the same
// level as /[locale]/, the [locale]/layout.tsx doesn't apply, and there's
// no root src/app/layout.tsx (root pages provide their own html/body via
// global-error.tsx pattern).
//
// This layout provides the minimum html/body wrapper + globals.css import
// so the maintenance page renders standalone.

import type { Metadata } from "next";
import { SITE_URL } from "@/lib/seo";
import localFont from "next/font/local";
import { REFONTE, type ChoixRefonte } from "@/lib/refonte/pages";
import "../globals.css";

// Polices de la refonte (mêmes fichiers que le site) : posées seulement quand la page 2027 est allumée,
// l'ancienne page reste octet pour octet ce qu'elle était.
const manrope = localFont({
  src: [
    { path: "../../fonts/manrope-latin-var.woff2", weight: "400", style: "normal" },
    { path: "../../fonts/manrope-latin-var.woff2", weight: "600", style: "normal" },
  ],
  variable: "--font-manrope",
  display: "swap",
});
const fraunces = localFont({
  src: [{ path: "../../fonts/fraunces-latin-var.woff2", weight: "500", style: "normal" }],
  variable: "--font-fraunces",
  display: "swap",
  adjustFontFallback: "Times New Roman",
});

// `metadataBase` explicite — même raison que `src/app/not-found.tsx` (cf. le
// commentaire détaillé là-bas). Ce fichier est hors `[locale]/layout.tsx`, donc
// il n'hérite pas de son `metadataBase`. Or `src/app/opengraph-image.tsx` est une
// convention de fichier au niveau racine : Next injecte automatiquement son
// `openGraph.images` dans TOUTES les routes descendantes, y compris celle-ci.
// Sans `metadataBase`, Next doit résoudre cette image et retombe sur
// `http://localhost:3000` en émettant au boot :
//   ⚠ metadataBase property in metadata export is not set […] using "http://localhost:3000"
//
// Même garde localhost que `not-found.tsx` : au SSG, `SITE_URL` peut être résolu
// avant le filet de sécurité prod de `seo.ts` (§20-23).
const PROD_ORIGIN = "https://axion-ia.com" as const;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL.startsWith("http://localhost") ? PROD_ORIGIN : SITE_URL),
  title: "Maintenance — Axion-IA.com",
  description: "Site temporairement indisponible pour maintenance planifiée.",
  robots: { index: false, follow: false },
};

export default function MaintenanceLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="fr"
      {...((REFONTE.pages.erreur as ChoixRefonte) === "nouvelle"
        ? { className: `${manrope.variable} ${fraunces.variable}` }
        : {})}
    >
      <body>{children}</body>
    </html>
  );
}
