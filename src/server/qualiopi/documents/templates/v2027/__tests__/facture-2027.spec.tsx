// @vitest-environment node

/**
 * P2 — facture en charte v2 (refonte 2027), non émise.
 *
 * Ce que ce fichier garde (plan PDF § 6) :
 *  - le TEXTE du corps est identique à celui de la facture actuelle, sur les sept factures types de
 *    `facture-cas.spec-util.ts` (outil `texte-identique.ts` de P0), et les propriétés de page
 *    (docTitle, docNumber, estCopie, estSpecimen…) sont égales ;
 *  - l'argent : montants et TVA recalculés depuis les données (`computeTotauxFacture`), pénalités de
 *    retard (BCE + 10 points), indemnité de 40 €, escompte (entre professionnels seulement), IBAN et
 *    BIC, date de réalisation de la prestation, mention de TVA du régime ;
 *  - le rendu réel (`renderPdfToBuffer`) passe ; aucun bleu, aucun montant ni hexadécimal en dur ;
 *  - l'interrupteur reste « ancienne » : rien n'est émis.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/r2-storage", () => ({
  getSignedUrlR2: vi.fn(),
  isR2Configured: () => false,
  uploadToR2: vi.fn(),
}));

import { collectPdfTextNormalized } from "@/server/qualiopi/documents/collect-pdf-text";
import { formatEurosFromCents } from "@/server/qualiopi/documents/base-layout";
import { renderPdfToBuffer } from "@/server/qualiopi/documents/render";
import { registerPdfTestFontsFallback } from "@/server/qualiopi/documents/register-pdf-test-fonts";
import { LEGAL_MENTIONS } from "@/server/qualiopi/legal/legal-mentions";
import { computeTotauxFacture, mentionTva } from "@/server/qualiopi/legal/tva";
import { FacturePdf as FactureV1, type FactureData } from "../../facture";
import { FacturePdf as FactureV2 } from "../facture";
import { CAS_FACTURE } from "../../__tests__/facture-cas.spec-util";
import { PDF_V2027 } from "../interrupteur";
import { exigerTexteIdentique } from "./texte-identique";
import { proprietesSansTypeNiEnfants, texteCorps } from "./corps-hors-cadre";

beforeAll(() => {
  registerPdfTestFontsFallback();
});

const ancien = (data: FactureData) => React.createElement(FactureV1, { data });
const nouveau = (data: FactureData) => React.createElement(FactureV2, { data });
const texte = (data: FactureData) => collectPdfTextNormalized(nouveau(data));
const compact = (s: string) => s.replace(/\s+/g, " ").trim();

const cas = (debut: string): FactureData => {
  const trouve = CAS_FACTURE.find(([nom]) => nom.startsWith(debut));
  if (!trouve) throw new Error(`cas de facture introuvable : ${debut}`);
  return trouve[1];
};

describe("P2 facture : le texte du corps est celui de la facture actuelle", () => {
  for (const [nom, data] of CAS_FACTURE) {
    it(nom, () => {
      const a = texteCorps(ancien(data));
      const n = texteCorps(nouveau(data));
      expect(compact(a).length).toBeGreaterThan(200);
      exigerTexteIdentique(a, n);
      // Mêmes propriétés de page : titre (Facture / Avoir), numéro, COPIE, SPÉCIMEN, motif.
      expect(proprietesSansTypeNiEnfants(nouveau(data))).toEqual(
        proprietesSansTypeNiEnfants(ancien(data)),
      );
    });
  }

  it("COPIE, SPÉCIMEN, motif de spécimen et avoir passent bien par les propriétés de page", () => {
    const specimen: FactureData = {
      ...cas("une ligne"),
      estSpecimen: true,
      specimenMotif: "Identité de l'organisme incomplète",
    };
    const props = proprietesSansTypeNiEnfants(nouveau(specimen))[0]!;
    expect(props).toMatchObject({
      docTitle: "Facture",
      docNumber: specimen.numero,
      estSpecimen: true,
      specimenMotif: "Identité de l'organisme incomplète",
    });
    expect(proprietesSansTypeNiEnfants(nouveau(cas("particulier")))[0]).toMatchObject({
      docTitle: "Facture",
      estCopie: true,
    });
    expect(proprietesSansTypeNiEnfants(nouveau(cas("avoir")))[0]).toMatchObject({
      docTitle: "Avoir",
    });
    exigerTexteIdentique(texteCorps(ancien(specimen)), texteCorps(nouveau(specimen)));
  });
});

describe("P2 facture : l'argent", () => {
  it("totaux HT, TVA par taux et TTC recalculés depuis les données, jamais écrits en dur", () => {
    for (const [nom, data] of CAS_FACTURE) {
      const totaux = computeTotauxFacture(
        data.lignes,
        data.regimeTva,
        data.tauxTvaStandardPercent ?? 20,
      );
      const t = compact(texte(data));
      for (const c of [
        totaux.totalHtCents,
        totaux.totalTtcCents,
        ...totaux.ventilation.map((v) => v.montantTvaCents),
        ...data.lignes.map((l) => l.quantite * l.prixUnitaireHtCents),
        ...data.lignes.map((l) => l.prixUnitaireHtCents),
      ]) {
        expect(t, `${nom} : ${c}`).toContain(compact(formatEurosFromCents(c)));
      }
    }
  });

  it("mêmes montants que la facture actuelle (multi-ensemble des sommes en euros)", () => {
    const montants = (t: string) =>
      (t.match(/-?\d[\d\s]*,\d{2}\s*€/g) ?? []).map((m) => m.replace(/\s+/g, "")).sort();
    for (const [nom, data] of CAS_FACTURE) {
      expect(montants(texte(data)), nom).toEqual(montants(collectPdfTextNormalized(ancien(data))));
    }
  });

  it("entre professionnels : pénalités BCE + 10 points, indemnité de 40 €, absence d'escompte", () => {
    const t = compact(texte(cas("une ligne")));
    for (const m of [
      LEGAL_MENTIONS.facturePenalitesRetard,
      LEGAL_MENTIONS.factureIndemniteRecouvrement,
      LEGAL_MENTIONS.factureEscompte,
    ]) {
      expect(t).toContain(compact(m));
    }
    expect(t).toContain("Banque centrale européenne");
    expect(t).toContain("majoré de 10 points de pourcentage");
    expect(t).toContain("indemnité forfaitaire pour frais de recouvrement de 40 €");
    expect(t).toContain("Aucun escompte n'est accordé en cas de paiement anticipé.");
    // Les pénalités ne sont pas rendues sous leur ancienne forme (trois fois le taux légal).
    expect(t).not.toMatch(/trois fois le taux d'intérêt légal/i);
  });

  it("particulier : ni pénalités, ni indemnité de 40 €, ni escompte (mentions B2B omises)", () => {
    const t = compact(texte(cas("particulier")));
    for (const m of [
      LEGAL_MENTIONS.facturePenalitesRetard,
      LEGAL_MENTIONS.factureIndemniteRecouvrement,
      LEGAL_MENTIONS.factureEscompte,
    ]) {
      expect(t).not.toContain(compact(m));
    }
    expect(t).not.toMatch(/escompte/i);
    expect(t).not.toMatch(/frais de recouvrement/i);
    expect(t).not.toMatch(/pénalités de retard/i);
  });

  it("aucun escompte « accordé » ailleurs que la mention d'absence, aucune remise pour paiement anticipé", () => {
    for (const [nom, data] of CAS_FACTURE) {
      const t = compact(texte(data));
      const nb = (t.match(/escompte/gi) ?? []).length;
      expect(nb, nom).toBe(data.client.estPersonnePhysique === true ? 0 : 1);
    }
  });

  it("IBAN, BIC, titulaire et référence de virement viennent des données", () => {
    const data = cas("plusieurs taux");
    const rib = data.rib!;
    const t = compact(texte(data));
    expect(t).toContain("Coordonnées bancaires");
    expect(t).toContain(compact(rib.iban));
    expect(t).toContain(compact(rib.bic));
    expect(t).toContain(compact(rib.titulaire));
    expect(t).toContain(
      `Merci de rappeler la référence « ${data.numero} » dans le libellé de votre virement.`,
    );
    // Sans RIB, aucun bloc bancaire.
    expect(texte(cas("une ligne"))).not.toContain("Coordonnées bancaires");
  });

  it("date de réalisation de la prestation : la période fournie, sinon la date d'émission", () => {
    const data = cas("une ligne");
    const t = compact(texte(data));
    expect(t).toContain("Date de réalisation de la prestation");
    expect(t).toContain(compact(data.periodePrestation!));
    const sans = { ...data } as Partial<FactureData>;
    delete sans.periodePrestation;
    const ts = compact(texte(sans as FactureData));
    expect(ts).toContain("Date de réalisation de la prestation");
    expect(ts.split(data.dateEmission).length).toBeGreaterThan(
      compact(texte(data)).split(data.dateEmission).length - 1,
    );
  });

  it("TVA : mention du régime reprise de `legal/tva.ts`, taux à la française, TVA intracom seulement en assujetti", () => {
    const exo = compact(texte(cas("exonération")));
    expect(exo).toContain(compact(mentionTva("exoneration_261") ?? "§"));
    expect(exo).not.toContain("N° TVA intracommunautaire");
    const franchise: FactureData = { ...cas("une ligne"), regimeTva: "franchise_293b" };
    expect(compact(texte(franchise))).toContain(compact(mentionTva("franchise_293b") ?? "§"));
    const assujetti = compact(texte(cas("une ligne")));
    expect(assujetti).toContain("N° TVA intracommunautaire");
    const mixte = compact(texte(cas("plusieurs taux")));
    expect(mixte).toContain("5,5 %");
    expect(mixte).not.toContain("5.5 %");
  });

  it("identité du vendeur : SIRET, NDA, RCS, capital ; une mention manquante reste visible", () => {
    const data = cas("une ligne");
    const t = texte(data);
    for (const v of [data.identite.siret, data.identite.nda, data.identite.capitalSocial ?? "§"]) {
      expect(t).toContain(v);
    }
    const incomplete = {
      ...data,
      identite: { ...data.identite, capitalSocial: null, tvaIntracom: null },
    } as unknown as FactureData;
    expect(texte(incomplete)).toContain("Non renseigné");
  });

  it("subrogation OPCO et avoir : intitulés repris", () => {
    const sub = texte(cas("exonération"));
    expect(sub).toContain("Subrogation de paiement OPCO");
    const avoir = texte(cas("avoir"));
    for (const l of ["N° d'avoir", "Avoir sur facture", "Motif de la rectification"]) {
      expect(avoir).toContain(l);
    }
  });
});

describe("P2 facture : rendu réel sans erreur", () => {
  for (const [nom, data] of CAS_FACTURE) {
    it(
      nom,
      async () => {
        const { buffer } = await renderPdfToBuffer(nouveau(data) as never);
        expect(buffer.subarray(0, 4).toString("latin1")).toBe("%PDF");
        expect(buffer.byteLength).toBeGreaterThan(1000);
      },
      60_000,
    );
  }

  it("une facture de plusieurs dizaines de lignes passe sur plusieurs pages", async () => {
    const base = cas("une ligne");
    const data: FactureData = {
      ...base,
      lignes: Array.from({ length: 60 }, (_, i) => ({
        ...base.lignes[0]!,
        designation: `${base.lignes[0]!.designation} — ligne ${i + 1}`,
      })),
    };
    const { buffer } = await renderPdfToBuffer(nouveau(data) as never);
    const pages = (buffer.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length;
    expect(pages).toBeGreaterThan(1);
  }, 60_000);
});

describe("P2 facture : source v2027", () => {
  const fichier = path.resolve(__dirname, "../facture.tsx");
  const code = fs
    .readFileSync(fichier, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

  it("aucun bleu, aucune charte v1, aucun hexadécimal, aucun montant en dur", () => {
    expect(code).not.toMatch(/bleu|["']primary(-(?!fg)[a-z]+)?["']|1F5FA8|E8F0FA/i);
    expect(code).not.toMatch(/charte\/v1|CHARTE_(COULEURS|TYPO|ESPACES|RAYONS)/);
    expect(code).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(code).not.toMatch(/€/);
  });

  it("n'émet rien : interrupteur éteint, aucune pièce actuelle n'importe v2027", () => {
    expect(PDF_V2027.facture).toBe("ancienne");
    const dossier = path.resolve(__dirname, "../..");
    for (const f of fs.readdirSync(dossier).filter((x) => x.endsWith(".tsx"))) {
      expect(fs.readFileSync(path.join(dossier, f), "utf8"), f).not.toMatch(/v2027\//);
    }
  });
});
