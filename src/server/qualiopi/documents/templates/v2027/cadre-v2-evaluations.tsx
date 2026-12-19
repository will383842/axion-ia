/**
 * Cadre des gabarits d'évaluations, d'audit et de kits financeurs en charte v2 (refonte 2027).
 *
 * Copie nommée à part du `cadre-v2.tsx` du lot P6a (même contenu, plus les exports `formatEurosFromCents`,
 * `PreuveSignature` et `DataColumn` qu'utilisent les kits) : P6b n'en dépend pas, donc aucun conflit entre
 * les deux PR. À fusionner en un seul cadre à la bascule. Les gabarits sont écrits sur `base-layout` (`QualiopiPage`, `DocSection`,
 * `FieldRow`…). Ce module rend ces mêmes noms, avec les MÊMES propriétés, sur la charte v2 : le gabarit
 * v2027 change d'import, pas de structure, donc pas de texte. Seul le cadre de page change (en-tête à
 * logo officiel, pied paginé « Axion-IA.com · raison sociale · Page X / Y » : l'adresse, le SIRET, le
 * NDA et le contact y restent, une seule fois, dans le pied).
 *
 * ⛔ `base-layout.tsx` et `charte/v1` ne sont pas modifiés. La zone de signature est celle de
 * `base-layout` (preuves de signature apposées, tirées de la base) : elle ne porte aucun bleu et sa
 * refonte attend la bascule (PB).
 *
 * Fonctions PURES (aucun hook) : `collect-pdf-text` les invoque directement. NE PAS "use client".
 */

import React from "react";
import { StyleSheet, View } from "@react-pdf/renderer";
import {
  CHARTE2_COULEURS as C,
  CHARTE2_TYPO as T,
  Encadre,
  LigneChamp,
  ListePuces,
  PageCharte,
  Tableau,
  Titre,
  type PageCharteProps,
} from "../../charte/v2";
import type { DataColumn } from "@/server/qualiopi/documents/base-layout";

export { SignatureZone } from "@/server/qualiopi/documents/base-layout";
export type {
  PreuvesParPartie,
  PreuveSignature,
  DataColumn,
} from "@/server/qualiopi/documents/base-layout";
export { formatEurosFromCents } from "@/server/qualiopi/documents/base-layout";
export type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";

const local = StyleSheet.create({
  section: { marginBottom: 6 },
  paragraph: {
    fontSize: T.corps.taille,
    lineHeight: T.corps.interligne,
    color: C.texte,
    marginBottom: 4,
  },
  legalNote: {
    fontSize: T.legende.taille,
    lineHeight: T.corps.interligne,
    color: C.doux,
    fontStyle: "italic",
    marginTop: 10,
  },
  avis: {
    backgroundColor: C.peche,
    borderWidth: 0.85,
    borderColor: C.brique,
    borderRadius: 8,
    paddingVertical: 7,
    paddingHorizontal: 11,
    marginBottom: 8,
  },
  avisTitre: {
    fontSize: T.libelle.taille,
    fontWeight: T.graisses.extra,
    color: C.briqueProfonde,
    marginBottom: 2,
  },
  avisTexte: { fontSize: T.libelle.taille, color: C.texte },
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
});

/** Styles que les gabarits lisaient dans `pdfStyles` (base-layout), rendus en charte v2. */
export const pdfStyles = {
  paragraph: local.paragraph,
  legalNote: local.legalNote,
  specimenBanner: local.avis,
  specimenBannerTitle: local.avisTitre,
  specimenBannerText: local.avisTexte,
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

/** Section : titre de niveau 2 puis contenu. */
export function DocSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <View style={local.section}>
      <Titre niveau={2}>{title}</Titre>
      {children}
    </View>
  );
}

/** Ligne libellé / valeur. */
export function FieldRow({
  label,
  value,
  required = false,
}: {
  label: string;
  value: string;
  required?: boolean;
}): React.ReactElement {
  return <LigneChamp label={label} value={value} required={required} />;
}

/** Ligne du numéro de déclaration d'activité, omise tant que le numéro n'existe pas. */
export function NdaFieldRow({
  label = "NDA",
  nda,
}: {
  label?: string;
  nda: string;
}): React.ReactElement | null {
  const numero = typeof nda === "string" ? nda.trim() : "";
  if (numero === "") return null;
  return <LigneChamp label={label} value={numero} />;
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
  return <ListePuces items={items} />;
}

/** Tableau de données (même interface que `DataTable`). */
export function DataTable(props: {
  columns: DataColumn[];
  rows: Array<Record<string, React.ReactNode>>;
  emptyRows?: number;
  minRowHeight?: number;
}): React.ReactElement {
  return <Tableau {...props} />;
}

/** Encart de mention (sable) : même contenu que `LegalCallout`, sans variante colorée. */
export function LegalCallout({
  title,
  children,
}: {
  variant?: "info" | "warning" | "success" | "legal";
  title?: string;
  children: React.ReactNode;
}): React.ReactElement {
  return <Encadre titre={title}>{children}</Encadre>;
}
