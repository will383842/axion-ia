/**
 * Métadonnées du « Score IA TPE-PME » v2027 : title (déjà avec la marque, donc `absolute`) et description de la
 * FICHE-SEO ; canonique `/fr/diagnostic`, indexable (outil citable). `avecApercu` (dans `page.tsx`) ajoute `noindex` en aperçu.
 */
import type { Metadata } from "next";

import { DESCRIPTION_META, TITRE_META } from "./contenu-2027";

export function metaDiagnostic2027(): Metadata {
  return {
    title: { absolute: TITRE_META },
    description: DESCRIPTION_META,
    alternates: { canonical: "/fr/diagnostic" },
    robots: { index: true, follow: true },
  };
}
