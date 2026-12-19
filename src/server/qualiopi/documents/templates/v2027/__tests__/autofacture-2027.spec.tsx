// @vitest-environment node

/**
 * P2 — autofacture d'honoraires en charte v2 (refonte 2027), non émise.
 *
 * Le vendeur est le FORMATEUR (ou l'apporteur), l'acheteur est l'organisme. Ce fichier garde :
 *  - le texte du corps identique à l'autofacture actuelle (formateur, apporteur, avoir, trois régimes de
 *    TVA, date de prestation), et les propriétés de page égales (docTitle, docNumber, eyebrow…) ;
 *  - l'argent : montants issus de `src/content/pricing.ts` (commission) et recalculés par
 *    `computeTotauxFacture`, mentions de retard maintenues, « Autofacturation » titre et encart, délai
 *    de contestation et sa date, avoir sans échéance, franchise sans TVA ni TTC ;
 *  - rendu réel sans erreur, aucun bleu, aucun montant en dur, interrupteur éteint.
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
import { computeTotauxFacture, TAUX_TVA_STANDARD } from "@/server/qualiopi/legal/tva";
import {
  lignesFacture,
  regimeFactureDepuisHonoraires,
} from "@/server/qualiopi/remuneration/autofacture-pieces";
import { DELAI_CONTESTATION_JOURS } from "@/server/qualiopi/remuneration/autofacturation";
import { COMMISSION_FORMATION_PAR_JOURNEE_EUR, commissionFormation } from "@/content/pricing";
import {
  AutofactureHonorairesPdf as AutofactureV1,
  type AutofactureData,
} from "../../autofacture-honoraires";
import { AutofactureHonorairesPdf as AutofactureV2 } from "../autofacture-honoraires";
import { IDENTITE_FACTURE } from "../../__tests__/facture-cas.spec-util";
import { PDF_V2027 } from "../interrupteur";
import { exigerTexteIdentique } from "./texte-identique";
import { proprietesSansTypeNiEnfants, texteCorps } from "./corps-hors-cadre";

beforeAll(() => {
  registerPdfTestFontsFallback();
});

// Les montants viennent du barème des commissions (`pricing.ts`) : jamais écrits ici.
const UNE_JOURNEE_CENTS = COMMISSION_FORMATION_PAR_JOURNEE_EUR * 100;
const TROIS_JOURNEES_CENTS = commissionFormation(3) * 100;

const BASE: AutofactureData = {
  numero: "AXI-AUTOF-2026-0007",
  dateEmission: "5 novembre 2026",
  dateEcheance: "5 décembre 2026",
  contestationAvant: "13 novembre 2026",
  periodeLabel: "commissions exigibles au 5 novembre 2026",
  sousTraitant: {
    nom: "Camille Martin",
    siret: "12345678900012",
    numeroTvaIntracom: "FR12345678901",
    adresseProfessionnelle: "1 rue de Paris, 75001 Paris",
    email: "camille@example.test",
  },
  identite: IDENTITE_FACTURE,
  lignes: [
    { designation: "Commission d'apport — une journée", montantHtCents: UNE_JOURNEE_CENTS },
    { designation: "Commission d'apport — trois journées", montantHtCents: TROIS_JOURNEES_CENTS },
  ],
  regimeHonoraires: "assujetti_20",
};

const AVOIR: AutofactureData["avoir"] = {
  factureInitiale: "AXI-AUTOF-2026-0006",
  dateFactureInitiale: "1 octobre 2026",
  imputation: "déduit du virement de l'autofacture AXI-AUTOF-2026-0007",
};

const CAS: ReadonlyArray<readonly [string, AutofactureData]> = [
  ["formateur assujetti à la TVA", BASE],
  [
    "formateur en franchise 293 B, date de prestation, référence de mandat et fin de mandat",
    {
      ...BASE,
      regimeHonoraires: "franchise_293b",
      datePrestation: "2 novembre 2026",
      mandatReference: "Mandat de facturation : annexe 2 du contrat cadre.",
      mandatFin: "Le mandat prend fin par préavis écrit.",
      libelleIdentifiantFournisseur: "SIRET (entrepreneur individuel)",
      sousTraitant: { ...BASE.sousTraitant, numeroTvaIntracom: null, email: null },
    },
  ],
  [
    "formateur exonéré, délai de contestation propre",
    { ...BASE, regimeHonoraires: "exonere_formation", delaiContestationJours: 15 },
  ],
  ["apporteur assujetti", { ...BASE, presentation: "apporteur" }],
  [
    "apporteur en franchise 293 B (ni TVA ni TTC)",
    { ...BASE, presentation: "apporteur", regimeHonoraires: "franchise_293b" },
  ],
  ["avoir d'apporteur assujetti", { ...BASE, presentation: "apporteur", avoir: AVOIR }],
  [
    "avoir d'apporteur en franchise, copie",
    {
      ...BASE,
      presentation: "apporteur",
      regimeHonoraires: "franchise_293b",
      avoir: { ...AVOIR!, dateFactureInitiale: null },
      estCopie: true,
    },
  ],
  [
    "spécimen avec motif",
    { ...BASE, estSpecimen: true, specimenMotif: "Identité de l'organisme incomplète" },
  ],
];

const ancien = (data: AutofactureData) => React.createElement(AutofactureV1, { data });
const nouveau = (data: AutofactureData) => React.createElement(AutofactureV2, { data });
const texte = (data: AutofactureData) => collectPdfTextNormalized(nouveau(data));
const compact = (s: string) => s.replace(/\s+/g, " ").trim();
const cas = (debut: string): AutofactureData => {
  const trouve = CAS.find(([nom]) => nom.startsWith(debut));
  if (!trouve) throw new Error(`cas d'autofacture introuvable : ${debut}`);
  return trouve[1];
};

describe("P2 autofacture : le texte du corps est celui de l'autofacture actuelle", () => {
  for (const [nom, data] of CAS) {
    it(nom, () => {
      const a = texteCorps(ancien(data));
      const n = texteCorps(nouveau(data));
      expect(compact(a).length).toBeGreaterThan(300);
      exigerTexteIdentique(a, n);
      // docTitle (Autofacturation / Avoir), docNumber, eyebrow, COPIE, SPÉCIMEN, motif.
      // Seul écart documenté : l'ancien cadre imprime docNumber tel quel (« N° X »), le cadre v2 préfixe
      // lui-même « N° » ; la v2027 passe donc le numéro seul.
      const sansPrefixe = (props: Record<string, unknown>[]) =>
        props.map((p) => ({ ...p, docNumber: String(p["docNumber"]).replace(/^N° /, "") }));
      expect(sansPrefixe(proprietesSansTypeNiEnfants(nouveau(data)))).toEqual(
        sansPrefixe(proprietesSansTypeNiEnfants(ancien(data))),
      );
      // Et le numéro n'apparaît qu'une fois dans le cadre rendu, sans « N° N° ».
      const complet = collectPdfTextNormalized(nouveau(data));
      expect(complet).not.toMatch(/N°\s*N°/);
      expect(complet).toContain(`N° ${data.numero}`);
    });
  }

  it("titre, numéro, eyebrow, COPIE et SPÉCIMEN passent par les propriétés de page", () => {
    expect(proprietesSansTypeNiEnfants(nouveau(BASE))[0]).toMatchObject({
      docNumber: BASE.numero,
      eyebrow: "Facture établie par mandat de facturation",
    });
    expect(
      proprietesSansTypeNiEnfants(nouveau(cas("avoir d'apporteur assujetti")))[0],
    ).toMatchObject({ eyebrow: "Avoir établi par mandat de facturation" });
    expect(
      proprietesSansTypeNiEnfants(nouveau(cas("avoir d'apporteur en franchise")))[0],
    ).toMatchObject({ estCopie: true });
    expect(proprietesSansTypeNiEnfants(nouveau(cas("spécimen")))[0]).toMatchObject({
      estSpecimen: true,
      specimenMotif: "Identité de l'organisme incomplète",
    });
  });
});

describe("P2 autofacture : l'argent", () => {
  it("totaux HT, TVA et TTC recalculés depuis les données, jamais écrits en dur", () => {
    for (const [nom, data] of CAS) {
      const totaux = computeTotauxFacture(
        lignesFacture(data.lignes),
        regimeFactureDepuisHonoraires(data.regimeHonoraires),
        TAUX_TVA_STANDARD,
      );
      const t = compact(texte(data));
      for (const c of [
        totaux.totalHtCents,
        totaux.totalTtcCents,
        ...data.lignes.map((l) => l.montantHtCents),
      ]) {
        expect(t, `${nom} : ${c}`).toContain(compact(formatEurosFromCents(c)));
      }
      if (data.presentation === "apporteur" && data.regimeHonoraires === "franchise_293b") {
        expect(t, nom).not.toMatch(/TVA \(/);
        expect(t, nom).not.toMatch(/TTC/);
        expect(t, nom).toContain(data.avoir ? "Total de l'avoir" : "Total à payer");
      }
    }
  });

  it("mêmes montants que l'autofacture actuelle", () => {
    const montants = (t: string) =>
      (t.match(/-?\d[\d\s]*,\d{2}\s*€/g) ?? []).map((m) => m.replace(/\s+/g, "")).sort();
    for (const [nom, data] of CAS) {
      expect(montants(texte(data)), nom).toEqual(montants(collectPdfTextNormalized(ancien(data))));
    }
  });

  it("les mentions de retard visent l'organisme et restent imprimées (BCE + 10 points, 40 €, escompte)", () => {
    const t = compact(texte(BASE));
    for (const m of [
      LEGAL_MENTIONS.facturePenalitesRetard,
      LEGAL_MENTIONS.factureIndemniteRecouvrement,
      LEGAL_MENTIONS.factureEscompte,
    ]) {
      expect(t).toContain(compact(m));
    }
    expect(t).toContain("majoré de 10 points de pourcentage");
    expect(t).toContain("40 €");
  });

  it("un avoir ne se paie pas : ni échéance, ni pénalités, ni 40 €, ni escompte, et il s'impute", () => {
    const t = compact(texte(cas("avoir d'apporteur assujetti")));
    expect(t).not.toContain("Date d'échéance");
    expect(t).not.toMatch(/pénalités de retard|frais de recouvrement|escompte/i);
    expect(t).toContain("Facture rectifiée");
    expect(t).toContain("Imputation");
    expect(t).toContain("Le présent avoir ne donne lieu à aucun paiement");
  });

  it("« Autofacturation » : titre et encart, mandat, fournisseur, contestation datée", () => {
    const t = compact(texte(BASE));
    expect(t.match(/Autofacturation/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
    expect(t).toContain("Fournisseur (vendeur)");
    expect(t).toContain("Client (acheteur)");
    expect(t).toContain(`Il dispose de ${DELAI_CONTESTATION_JOURS} jours`);
    expect(t).toContain(`jusqu'au ${BASE.contestationAvant} inclus`);
    expect(compact(texte(cas("formateur exonéré")))).toContain("Il dispose de 15 jours");
    // Le vendeur est le formateur : son SIRET figure, pas de confusion avec celui de l'organisme.
    expect(t).toContain(BASE.sousTraitant.siret);
    expect(t).toContain(BASE.sousTraitant.adresseProfessionnelle);
  });

  it("N° de TVA du fournisseur exigé en assujetti seulement ; date de prestation si fournie", () => {
    expect(texte(BASE)).toContain(BASE.sousTraitant.numeroTvaIntracom!);
    const franchise = texte(cas("formateur en franchise"));
    expect(franchise).toContain("Date de la prestation");
    expect(franchise).toContain("2 novembre 2026");
    expect(franchise).toContain("SIRET (entrepreneur individuel)");
    expect(franchise).toContain("Le mandat prend fin par préavis écrit.");
    expect(franchise).not.toMatch(/N° TVA intracommunautaire\s+Non renseigné.*Raison sociale/);
  });
});

describe("P2 autofacture : rendu réel sans erreur", () => {
  for (const [nom, data] of CAS) {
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
});

describe("P2 autofacture : sources v2027", () => {
  const dossier = path.resolve(__dirname, "..");
  const sources = ["autofacture-honoraires.tsx", "cadre-v2-facture.tsx"];

  it("aucun bleu, aucune charte v1, aucun jeton de marque d'avant, aucun hexadécimal, aucun montant", () => {
    for (const f of sources) {
      const code = fs
        .readFileSync(path.join(dossier, f), "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/^\s*\/\/.*$/gm, "");
      expect(code, `${f} : bleu`).not.toMatch(
        /bleu|["']primary(-(?!fg)[a-z]+)?["']|1F5FA8|E8F0FA/i,
      );
      expect(code, `${f} : charte v1`).not.toMatch(
        /charte\/v1|CHARTE_(COULEURS|TYPO|ESPACES|RAYONS)/,
      );
      expect(code, `${f} : brand-tokens`).not.toMatch(/brand-tokens|brandColor/);
      expect(code, `${f} : hexadécimal`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(code, `${f} : montant`).not.toMatch(/€/);
    }
  });

  it("n'émet rien : interrupteur éteint, aucune pièce actuelle n'importe v2027", () => {
    expect(PDF_V2027.facture).toBe("ancienne");
    const racine = path.resolve(dossier, "..");
    for (const f of fs.readdirSync(racine).filter((x) => x.endsWith(".tsx"))) {
      expect(fs.readFileSync(path.join(racine, f), "utf8"), f).not.toMatch(/v2027\//);
    }
  });
});
