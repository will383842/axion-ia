/**
 * Les conditions générales de vente en PDF, charte v2 (refonte 2027, lot P6c).
 *
 * Même texte que `cgv-pdf.tsx` (`getLegal("conditions-generales").fr`, ou une version archivée) :
 * titre, ligne de version, introduction, titres de section et paragraphes sont repris MOT POUR MOT,
 * aucune clause n'est réécrite. Seul l'habillage change : cadre de page de la charte v2 (logo officiel,
 * filet brique, pied paginé « Axion-IA.com · raison sociale · Page X / Y »), titres en Manrope 800.
 * La phrase de pied de l'ancienne pièce (« Conditions générales de vente · Axion-IA · version du … »)
 * est portée par l'en-tête de chaque page (titre + numéro de version).
 *
 * ⛔ Non émis : rien n'importe ce fichier hors tests. `app/api/cgv/route.ts` (PR #1795) et `cgv-pdf.tsx`
 * ne sont pas touchés ; la bascule (PB) se fait derrière `PDF_V2027["cgv-guides"]`.
 *
 * L'identité du pied vient de la source unique `identite-legale-ssot` : le PDF doit se générer partout,
 * y compris au build (base factice). Un appelant qui lit la base peut passer l'identité complète
 * (numéro de déclaration d'activité, Qualiopi) ; sans elle, le pied dit que la déclaration d'activité
 * n'est pas enregistrée, comme le pied de toute pièce sans NDA.
 *
 * NE PAS "use client" — rendu serveur exclusif.
 */

import "server-only";

import React from "react";
import { Document, StyleSheet, View, pdf } from "@react-pdf/renderer";
import { Text } from "@/server/qualiopi/documents/charte/v2/texte";

import { CGV_VERSION, CGV_VERSION_LIBELLE } from "@/content/cgv-version";
import { texteArchiveCgv, type TexteCgvFr } from "@/content/cgv-archives";
import { getLegal } from "@/content/legal";
import { NDA_NUMERO } from "@/server/qualiopi/legal/legal-mentions";
import {
  COORDONNEES_PUBLIQUES,
  IDENTITE_LEGALE,
  adresseSiegeUneLigne,
} from "@/lib/identite-legale-ssot";
import {
  Accent,
  CHARTE2_COULEURS as C,
  CHARTE2_TYPO as T,
  PageCharte,
  Titre,
} from "@/server/qualiopi/documents/charte/v2";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { paginationSurUneLigne } from "@/server/qualiopi/documents/templates/v2027/pied-2027";

const s = StyleSheet.create({
  version: { fontSize: T.libelle.taille, color: C.doux, marginBottom: 10 },
  intro: {
    fontSize: T.corps.taille,
    lineHeight: T.corps.interligne,
    color: C.texte,
    marginBottom: 6,
  },
  p: { fontSize: T.corps.taille, lineHeight: T.corps.interligne, color: C.texte, marginBottom: 4 },
});

/** Même nettoyage que `cgv-pdf.tsx` : les espaces fines n'ont pas de glyphe, on les ramène à l'insécable. */
function nettoyer(texte: string): string {
  return texte.replace(/[\u202F\u2009\u2007]/g, "\u00A0");
}

function paragraphes(texte: string): string[] {
  return nettoyer(texte)
    .split(/\n{1,}/)
    .map((l) => l.trim())
    .filter((l) => l !== "");
}

/** Identité du pied sans lecture de base : source unique des mentions légales, NDA lu du SSOT (le texte des CGV l'affirme), sans Qualiopi. */
export function identiteStatiqueCgv(): OrganismeIdentite {
  const adresse = adresseSiegeUneLigne();
  return {
    raisonSociale: IDENTITE_LEGALE.legalName,
    nda: NDA_NUMERO,
    qualiopi: "",
    siret: IDENTITE_LEGALE.siret,
    adresseSiege: adresse,
    adresseExercice: adresse,
    email: COORDONNEES_PUBLIQUES.contactEmail,
    telephone: "",
    site: "https://axion-ia.com",
  };
}

export interface CgvPdf2027Props {
  fr: TexteCgvFr;
  version: string;
  libelle: string;
  identite?: OrganismeIdentite;
}

/** Fonction PURE (aucun hook) : `collect-pdf-text` l'invoque directement. */
export function CgvPdf2027({
  fr,
  version,
  libelle,
  identite = identiteStatiqueCgv(),
}: CgvPdf2027Props): React.ReactElement {
  const titre = nettoyer(fr.title);
  return (
    <Document title={`${fr.title} ${fr.titleEm ?? ""}`.trim()} author="Axion-IA.com">
      <PageCharte
        docTitle="Conditions générales de vente"
        docNumber={version}
        identite={identite}
        eyebrow=""
      >
        <Titre niveau={1}>
          {fr.titleEm ? (
            <>
              {titre} <Accent>{nettoyer(fr.titleEm)}</Accent>
            </>
          ) : (
            titre
          )}
        </Titre>
        <Text style={s.version}>{`Version du ${libelle} (${version})`}</Text>
        {paragraphes(fr.intro).map((l, i) => (
          <Text key={`i${i}`} style={s.intro}>
            {l}
          </Text>
        ))}
        {fr.sections.map((sec, i) => (
          <React.Fragment key={i}>
            <View minPresenceAhead={40}>
              <Titre niveau={2}>{nettoyer(sec.title)}</Titre>
            </View>
            {paragraphes(sec.body).map((l, j) => (
              <Text key={j} style={s.p}>
                {l}
              </Text>
            ))}
          </React.Fragment>
        ))}
      </PageCharte>
    </Document>
  );
}

let enMemoire: { version: string; pdf: Promise<Buffer> } | null = null;

/** Le texte ne change qu'au déploiement : un seul rendu par version et par processus. */
export function rendreCgvPdf2027(identite?: OrganismeIdentite): Promise<Buffer> {
  // Une identité fournie par l'appelant n'est jamais mise en mémoire : elle peut changer.
  if (identite !== undefined) {
    return produireCgvPdf2027(
      getLegal("conditions-generales").fr,
      CGV_VERSION,
      CGV_VERSION_LIBELLE,
      identite,
    );
  }
  if (enMemoire === null || enMemoire.version !== CGV_VERSION) {
    const rendu = produireCgvPdf2027(
      getLegal("conditions-generales").fr,
      CGV_VERSION,
      CGV_VERSION_LIBELLE,
    );
    // Un rendu raté ne doit pas rester en mémoire.
    rendu.catch(() => {
      enMemoire = null;
    });
    enMemoire = { version: CGV_VERSION, pdf: rendu };
  }
  return enMemoire.pdf;
}

/** PDF d'une version ARCHIVÉE des CGV (texte exact sorti de vigueur), `null` si non archivée. */
export async function rendreCgvPdfArchivee2027(
  version: string,
  identite?: OrganismeIdentite,
): Promise<Buffer | null> {
  const archive = texteArchiveCgv(version);
  if (archive === null) return null;
  return produireCgvPdf2027(archive.fr, version, archive.libelle, identite);
}

async function produireCgvPdf2027(
  fr: TexteCgvFr,
  version: string,
  libelle: string,
  identite?: OrganismeIdentite,
): Promise<Buffer> {
  const doc = (
    <CgvPdf2027 fr={fr} version={version} libelle={libelle} {...(identite ? { identite } : {})} />
  );
  const flux = await pdf(
    paginationSurUneLigne(doc, (identite ?? identiteStatiqueCgv()).raisonSociale),
  ).toBuffer();
  return await new Promise<Buffer>((resolve, reject) => {
    const morceaux: Buffer[] = [];
    flux.on("data", (c: Buffer | Uint8Array) =>
      morceaux.push(Buffer.isBuffer(c) ? c : Buffer.from(c)),
    );
    flux.on("end", () => resolve(Buffer.concat(morceaux)));
    flux.on("error", reject);
  });
}
