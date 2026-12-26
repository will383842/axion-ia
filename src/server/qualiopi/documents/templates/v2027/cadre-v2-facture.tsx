/**
 * Cadre de l'autofacture d'honoraires en charte v2 (refonte 2027, lot P2) — COPIE, sous un nom distinct,
 * de l'adaptateur `cadre-v2.tsx` du lot P6a (non modifié, non importé : les lots restent indépendants).
 *
 * Le gabarit d'autofacture est écrit sur `base-layout` (`QualiopiPage`, `DocSection`,
 * `FieldRow`…). Ce module rend ces mêmes noms, avec les MÊMES propriétés, sur la charte v2 : le gabarit
 * v2027 change d'import, pas de structure, donc pas de texte. Seul le cadre de page change (en-tête à
 * logo officiel, pied paginé « Axion-IA.com · raison sociale · Page X / Y » : l'adresse, le SIRET, le
 * NDA et le contact y restent, une seule fois, dans le pied).
 *
 * ⛔ `base-layout.tsx` et `charte/v1` ne sont pas modifiés.
 *
 * Fonctions PURES (aucun hook) : `collect-pdf-text` les invoque directement. NE PAS "use client".
 */

import React from "react";
import { StyleSheet, View } from "@react-pdf/renderer";
import {
  Encadre,
  LigneChamp,
  PageCharte,
  Tableau,
  Titre,
  type PageCharteProps,
} from "../../charte/v2";
import type { DataColumn } from "@/server/qualiopi/documents/base-layout";

export { formatEurosFromCents } from "@/server/qualiopi/documents/base-layout";

const local = StyleSheet.create({
  section: { marginBottom: 6 },
});

export type QualiopiPageProps = PageCharteProps;

/** Page A4 de la charte v2 (mêmes propriétés que `QualiopiPage`). */
export function QualiopiPage(props: QualiopiPageProps): React.ReactElement {
  return PageCharte(props);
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
