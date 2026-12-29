/**
 * Cadre des évaluations, pièces d'audit et kits financeurs en charte v2 (lot P6b) : celui de
 * `cadre-v2.tsx`, plus ce que ces gabarits lisaient en plus dans `base-layout` (styles de section et de
 * signature, numéro « N° … » ou « Édité le … », puces à variante). NE PAS "use client".
 */

import React from "react";
import { StyleSheet } from "@react-pdf/renderer";
import {
  CHARTE2_COULEURS as C,
  CHARTE2_TYPO as T,
  PageCharte,
  type PageCharteProps,
} from "../../charte/v2";
import { BulletList as PucesDuCadre, pdfStyles as stylesDuCadre } from "./cadre-v2";

export {
  DataTable,
  DocSection,
  FieldRow,
  LegalCallout,
  NdaFieldRow,
  SignatureZone,
  type OrganismeIdentite,
} from "./cadre-v2";
export type {
  PreuvesParPartie,
  PreuveSignature,
  DataColumn,
} from "@/server/qualiopi/documents/base-layout";
export { formatEurosFromCents } from "@/server/qualiopi/documents/base-layout";

const local = StyleSheet.create({
  sectionTitre: {
    fontSize: T.titre2.taille,
    fontWeight: T.graisses.extra,
    color: C.mocha,
    marginBottom: 4,
    paddingBottom: 3,
    borderBottomWidth: 0.85,
    borderBottomColor: C.sableProfond,
  },
  signatureZone: { flexDirection: "row", marginTop: 16, gap: 12 },
  signatureBox: {
    flex: 1,
    borderWidth: 0.85,
    borderColor: C.bordureForte,
    minHeight: 84,
    padding: 8,
    borderRadius: 6,
    backgroundColor: C.papier,
  },
  section: { marginBottom: 6 },
});

/** Styles que les gabarits lisaient dans `pdfStyles` (base-layout), rendus en charte v2. */
export const pdfStyles = {
  ...stylesDuCadre,
  section: local.section,
  sectionTitle: local.sectionTitre,
  signatureZone: local.signatureZone,
  signatureBox: local.signatureBox,
} as const;

export type QualiopiPageProps = PageCharteProps;

/** Page A4 de la charte v2 (mêmes propriétés que `QualiopiPage`). */
export function QualiopiPage(props: QualiopiPageProps): React.ReactElement {
  // Le cadre v2 écrit lui-même « <titre> N° <numéro> » : les pièces (identiques à leur original) passent
  // tantôt « N° AXI-… » (préfixe à retirer), tantôt « Édité le … » (pas un numéro : il rejoint le titre).
  const brut = props.docNumber.replace(/^N°\s*/, "");
  if (/^[A-Z0-9][A-Z0-9-]*$/.test(brut)) return PageCharte({ ...props, docNumber: brut });
  return PageCharte({ ...props, docTitle: `${props.docTitle} — ${brut}`, docNumber: "" });
}

/**
 * Liste à puces (la puce est dessinée, elle n'est plus un caractère du texte). La variante de `base-layout`
 * (« check » = ✓, « objective » = → en bleu) est acceptée pour que le gabarit garde sa structure : le
 * glyphe était un décor, la puce de la charte v2 le remplace, sans bleu.
 */
export function BulletList({
  items,
}: {
  items: string[];
  variant?: "default" | "check" | "objective";
}): React.ReactElement {
  return PucesDuCadre({ items });
}
