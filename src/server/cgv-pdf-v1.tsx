/**
 * Gabarit des CGV d'AVANT le 30/12/2026 (Helvetica), gardé À L'IDENTIQUE pour les versions archivées
 * (antérieures à `PREMIERE_VERSION_AU_DESSIN_2027`) : leur PDF redéposé est celui que le client
 * aurait reçu. Ne plus le modifier.
 */

import "server-only";

import React from "react";
import { Document, Page, StyleSheet, Text, View, pdf } from "@react-pdf/renderer";

import type { TexteCgvFr } from "@/content/cgv-archives";

const s = StyleSheet.create({
  page: {
    paddingTop: 48,
    paddingBottom: 56,
    paddingHorizontal: 48,
    fontFamily: "Helvetica",
    fontSize: 9.5,
    lineHeight: 1.45,
    color: "black",
  },
  titre: { fontSize: 18, fontFamily: "Helvetica-Bold", marginBottom: 4 },
  version: { fontSize: 9, color: "dimgray", marginBottom: 14 },
  intro: { marginBottom: 10 },
  h2: { fontSize: 11.5, fontFamily: "Helvetica-Bold", marginTop: 12, marginBottom: 4 },
  p: { marginBottom: 5 },
  pied: {
    position: "absolute",
    bottom: 24,
    left: 48,
    right: 48,
    fontSize: 8,
    color: "dimgray",
    flexDirection: "row",
    justifyContent: "space-between",
  },
});

/** Helvetica (WinAnsi) n'a pas les espaces fines : on les ramène à l'espace insécable. */
function nettoyer(texte: string): string {
  return texte.replace(/[   ]/g, " ");
}

function paragraphes(texte: string): string[] {
  return nettoyer(texte)
    .split(/\n{1,}/)
    .map((l) => l.trim())
    .filter((l) => l !== "");
}

export async function produireCgvPdfV1(
  fr: TexteCgvFr,
  version: string,
  libelle: string,
): Promise<Buffer> {
  const doc = (
    <Document title={`${fr.title} ${fr.titleEm ?? ""}`.trim()} author="Axion-IA.com">
      <Page size="A4" style={s.page} wrap>
        <Text style={s.titre}>{nettoyer(`${fr.title}${fr.titleEm ? ` ${fr.titleEm}` : ""}`)}</Text>
        <Text style={s.version}>{`Version du ${libelle} (${version})`}</Text>
        {paragraphes(fr.intro).map((l, i) => (
          <Text key={`i${i}`} style={s.intro}>
            {l}
          </Text>
        ))}
        {fr.sections.map((sec, i) => (
          <React.Fragment key={i}>
            <Text style={s.h2} minPresenceAhead={40}>
              {nettoyer(sec.title)}
            </Text>
            {paragraphes(sec.body).map((l, j) => (
              <Text key={j} style={s.p}>
                {l}
              </Text>
            ))}
          </React.Fragment>
        ))}
        <View style={s.pied} fixed>
          <Text>{`Conditions générales de vente · Axion-IA · version du ${libelle}`}</Text>
        </View>
      </Page>
    </Document>
  );
  const flux = await pdf(doc).toBuffer();
  return await new Promise<Buffer>((resolve, reject) => {
    const morceaux: Buffer[] = [];
    flux.on("data", (c: Buffer | Uint8Array) =>
      morceaux.push(Buffer.isBuffer(c) ? c : Buffer.from(c)),
    );
    flux.on("end", () => resolve(Buffer.concat(morceaux)));
    flux.on("error", reject);
  });
}
