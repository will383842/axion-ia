/**
 * Cadre des contrats des intervenants en charte v2 (lot P3b) : celui de `cadre-v2.tsx`, plus les deux
 * écarts propres aux contrats (`formatEur`, puces acceptant `variant`). NE PAS "use client".
 */

import type React from "react";
import { BulletList as PucesDuCadre } from "./cadre-v2";

export {
  DataTable,
  DocSection,
  FieldRow,
  FieldRowSerre,
  LegalCallout,
  NdaFieldRow,
  QualiopiPage,
  SignatureZone,
  pdfStyles,
  type OrganismeIdentite,
  type PreuvesParPartie,
  type QualiopiPageProps,
} from "./cadre-v2";
export { formatEur } from "@/server/qualiopi/documents/base-layout";

export function BulletList({
  items,
}: {
  items: string[];
  /** Variante du cadre actuel (`objective`…) : sans effet en charte v2 (même texte, même puce). */
  variant?: string;
}): React.ReactElement {
  return PucesDuCadre({ items });
}
