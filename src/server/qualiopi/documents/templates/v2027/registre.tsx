/**
 * [v2027, lot P6b] Même texte que `../registre.tsx`, sur le cadre charte v2 ; rien ne l'émet.
 *
 * Qualiopi — Template PDF générique de registre (docs A3/A7/A8/A17/A18).
 *
 * Rendu tabulaire multi-pages d'un registre (réclamations, veille, revue de
 * direction, partenariats, sous-traitants). EXPORT D'ÉTAT à la volée : PAS un
 * document officiel numéroté (pas de DocumentGenere, pas de rétention 5 ans).
 *
 * Rendu serveur exclusif — NE PAS "use client".
 */

import React from "react";
import { Document, View } from "@react-pdf/renderer";
import { Text } from "../../charte/v2/texte";
import { QualiopiPage, DataTable, pdfStyles, type DataColumn } from "./cadre-v2-evaluations";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";

// ============================================================
// Types
// ============================================================

export interface RegistreData {
  titre: string;
  sousTitre?: string;
  /** En-têtes de colonnes. */
  colonnes: string[];
  /** Lignes du registre — chaque ligne suit l'ordre de `colonnes`. */
  lignes: string[][];
  /**
   * Tableaux complémentaires, rendus APRÈS le tableau principal (ex. l'analyse
   * des risques de chaque revue de direction, qui n'a pas les mêmes colonnes).
   */
  sections?: {
    titre: string;
    texte?: string;
    colonnes: string[];
    lignes: string[][];
  }[];
  /** Mention de bas de page (contexte réglementaire de l'export). */
  mentionBasDePage?: string;
  /** Date d'édition formatée (fr-FR) — affichée dans l'encart numéro. */
  dateEdition: string;
}

// ============================================================
// Composant
// ============================================================

export function RegistrePdf({
  data,
  identite,
}: {
  data: RegistreData;
  identite: OrganismeIdentite;
}): React.ReactElement {
  const columns: DataColumn[] = data.colonnes.map((header, i) => ({
    key: `c${i}`,
    header,
  }));
  const rows = data.lignes.map((ligne) =>
    Object.fromEntries(ligne.map((valeur, i) => [`c${i}`, valeur || "—"])),
  );

  return (
    <Document>
      <QualiopiPage
        docTitle={data.titre}
        docNumber={`Édité le ${data.dateEdition}`}
        identite={identite}
      >
        {data.sousTitre ? <Text style={pdfStyles.paragraph}>{data.sousTitre}</Text> : null}

        {data.lignes.length === 0 ? (
          <Text style={pdfStyles.legalNote}>Aucune entrée enregistrée à ce jour.</Text>
        ) : (
          <DataTable columns={columns} rows={rows} />
        )}

        {(data.sections ?? []).map((section, i) => (
          <View key={`section-${i}`} style={pdfStyles.section}>
            <Text style={pdfStyles.sectionTitle}>{section.titre}</Text>
            {section.texte ? <Text style={pdfStyles.paragraph}>{section.texte}</Text> : null}
            {section.lignes.length > 0 ? (
              <DataTable
                columns={section.colonnes.map((header, j) => ({ key: `c${j}`, header }))}
                rows={section.lignes.map((ligne) =>
                  Object.fromEntries(ligne.map((valeur, j) => [`c${j}`, valeur || "—"])),
                )}
              />
            ) : null}
          </View>
        ))}

        {data.mentionBasDePage ? (
          <Text style={pdfStyles.legalNote}>{data.mentionBasDePage}</Text>
        ) : null}
      </QualiopiPage>
    </Document>
  );
}
