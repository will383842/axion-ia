// @vitest-environment node

/**
 * P1 — devis en charte v2 (refonte 2027), non émis.
 *
 * Ce que ce fichier garde (plan PDF § 6, lot avec argent) :
 *  - le TEXTE de la pièce est identique à celui de `../../devis.tsx`, sur les données construites par
 *    `donneesPdfDevis` (outil `texte-identique.ts` de P0) ; le cadre de page (en-tête, pied) est retiré
 *    des deux côtés puis contrôlé à part, et les propriétés de page (docTitle, docNumber, estCopie,
 *    estSpecimen…) sont égales entre l'ancien et le nouveau ;
 *  - TVA par ligne et en total, calculée par le même code que l'ancien ; mentions de régime ;
 *  - mention des CGV (art. 1119 C. civ. : renvoi sur la pièce que le client signe) et référent handicap ;
 *  - AUCUN montant en dur : les prix des fixtures viennent de `src/content/pricing.ts` ;
 *  - rendu réel (`renderPdfToBuffer`) sans erreur, aucun bleu, rien de `charte/v1`, rien n'est émis.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/server/qualiopi/documents/organisme", () => ({ getOrganismeIdentite: vi.fn() }));
vi.mock("@/server/qualiopi/config/site-settings", () => ({ getQualiopiConfig: vi.fn() }));
vi.mock("@/server/qualiopi/config/flag", () => ({ isQualiopiCertificationObtenue: vi.fn() }));
vi.mock("@/lib/r2-storage", () => ({
  getSignedUrlR2: vi.fn(),
  isR2Configured: () => false,
  uploadToR2: vi.fn(),
}));

import {
  collectPdfText,
  collectPdfTextNormalized,
} from "@/server/qualiopi/documents/collect-pdf-text";
import { renderPdfToBuffer } from "@/server/qualiopi/documents/render";
import { registerPdfTestFontsFallback } from "@/server/qualiopi/documents/register-pdf-test-fonts";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { PageCharte as PageCharteV1 } from "@/server/qualiopi/documents/charte/v1";
import { PageCharte as PageCharteV2 } from "@/server/qualiopi/documents/charte/v2";
import { donneesPdfDevis, type DevisPourPdf } from "@/server/qualiopi/documents/donnees-pdf-devis";
import { formatEurosFromCents } from "@/server/qualiopi/documents/base-layout";
import { LEGAL_MENTIONS } from "@/server/qualiopi/legal/legal-mentions";
import { computeTotauxFacture } from "@/server/qualiopi/legal/tva";
import { offreFictive } from "@/server/qualiopi/devis/offre-fixtures.spec-util";
import { JOURNEE_IA_TIER, MAINTENANCE_TIERS } from "@/content/pricing";
import { DevisPdf as DevisV1, type DevisData } from "../../devis";
import { DevisPdf as DevisV2 } from "../devis";
import { PDF_V2027 } from "../interrupteur";
import { exigerTexteIdentique } from "./texte-identique";

beforeAll(() => {
  registerPdfTestFontsFallback();
});

// ============================================================
// Données : les prix viennent de `src/content/pricing.ts`, jamais d'un nombre écrit ici
// ============================================================

const IDENTITE: OrganismeIdentite = {
  raisonSociale: "Axion-IA SAS",
  nda: "84691234567",
  qualiopi: "FR-2026-TEST-001",
  siret: "12345678901234",
  adresseSiege: "1 rue de la Paix, 75001 Paris",
  adresseExercice: "1 rue de la Paix, 75001 Paris",
  email: "contact@axion-ia.fr",
  telephone: "+33 1 00 00 00 00",
  site: "https://www.axion-ia.fr",
};

/** Montant tel que le texte normalisé le porte (espaces ordinaires). */
const eur = (cents: number): string => formatEurosFromCents(cents).replace(/\s+/g, " ");

const EN_CENTIMES = 100;
const prixCents = (palier: { priceFlat?: number }): number => {
  if (typeof palier.priceFlat !== "number") throw new Error("palier sans prix ferme");
  return palier.priceFlat * EN_CENTIMES;
};
const PRIX_JOURNEE_CENTS = prixCents(JOURNEE_IA_TIER);
const maintenance = MAINTENANCE_TIERS[0];
if (!maintenance) throw new Error("MAINTENANCE_TIERS vide");
const PRIX_MAINTENANCE_CENTS = prixCents(maintenance);

const LIGNES_FORMATION = [
  { designation: JOURNEE_IA_TIER.labelFr, quantite: 2, prixUnitaireHtCents: PRIX_JOURNEE_CENTS },
];
const LIGNES_MIXTES = [
  {
    designation: JOURNEE_IA_TIER.labelFr,
    quantite: 1,
    prixUnitaireHtCents: PRIX_JOURNEE_CENTS,
    tauxTvaPercent: 0,
  },
  {
    designation: maintenance.labelFr,
    quantite: 3,
    prixUnitaireHtCents: PRIX_MAINTENANCE_CENTS,
    tauxTvaPercent: 20,
  },
];

const MAINTENANT = new Date("2026-11-04T10:00:00Z");

const CLIENT_ENTREPRISE: DevisPourPdf["client"] = {
  type: "entreprise",
  raisonSociale: "Acme SAS",
  siret: "98765432100011",
  adresse: null,
  adresseRue: "1 rue A",
  adresseCodePostal: "38000",
  adresseVille: "Lyon",
  contactEmail: "a@acme.fr",
};

const DEVIS: DevisPourPdf = {
  numero: "AXI-DEV-2026-001",
  lignes: LIGNES_FORMATION,
  activite: null,
  refClient: "BC-2026-77",
  financementSuggere: "opco",
  // Estimation dérivée du prix : moitié pris en charge, moitié à charge, jamais un nombre écrit.
  montantOpcoEstimeCents: PRIX_JOURNEE_CENTS,
  resteAChargeCents: PRIX_JOURNEE_CENTS,
  dateValidite: new Date("2026-12-31T12:00:00Z"),
  conditionsParticulieres: null,
  client: CLIENT_ENTREPRISE,
};

interface Contexte {
  regimeTva?: "assujetti" | "exoneration_261" | "franchise_293b";
  certificationObtenue?: boolean;
  identite?: OrganismeIdentite;
  formulesActives?: boolean;
}

const donnees = (devis: DevisPourPdf, c: Contexte = {}): DevisData =>
  donneesPdfDevis(
    devis,
    {
      identite: c.identite ?? IDENTITE,
      regimeTva: c.regimeTva ?? "assujetti",
      tauxStandard: 20,
      certificationObtenue: c.certificationObtenue ?? true,
      ...(c.formulesActives !== undefined ? { formulesActives: c.formulesActives } : {}),
    },
    MAINTENANT,
  );

interface Cas {
  readonly nom: string;
  readonly data: DevisData;
}

const CAS: readonly Cas[] = [
  { nom: "classique, estimation de financement", data: donnees(DEVIS) },
  {
    nom: "classique, certification non obtenue",
    data: donnees(DEVIS, { certificationObtenue: false }),
  },
  {
    nom: "classique, TVA mixte 0 % et 20 %",
    data: donnees({ ...DEVIS, lignes: LIGNES_MIXTES }),
  },
  {
    nom: "classique, exonération 261-4-4°",
    data: donnees(DEVIS, { regimeTva: "exoneration_261" }),
  },
  { nom: "classique, franchise 293 B", data: donnees(DEVIS, { regimeTva: "franchise_293b" }) },
  {
    nom: "classique, conditions particulières",
    data: donnees({
      ...DEVIS,
      conditionsParticulieres:
        "Les ateliers ont lieu chez le client.\n\nLe client fournit un accès.",
    }),
  },
  {
    nom: "particulier (sans clause entre professionnels)",
    data: donnees({
      ...DEVIS,
      client: { ...CLIENT_ENTREPRISE, type: "particulier", siret: null },
    }),
  },
  { nom: "copie", data: { ...donnees(DEVIS), estCopie: true } },
  {
    nom: "estimation indisponible",
    data: {
      ...donnees(DEVIS),
      mentionEstimationIndisponible: "Aucune estimation n'est communiquée à ce jour.",
    },
  },
  {
    nom: "sans site renseigné",
    data: donnees(DEVIS, { identite: { ...IDENTITE, site: "" } }),
  },
  {
    nom: "signé par le client",
    data: {
      ...donnees(DEVIS),
      signatures: {
        client: {
          signataireNom: "Camille Durand",
          signataireQualite: "Directrice",
          signeAtLisible: "30/07/2026 à 14:32 (heure de Paris)",
          empreinte: "f".repeat(64),
          methode: "confirmation_accessible",
          imageSrc: null,
        },
      },
    },
  },
  {
    nom: "à formules",
    data: donnees({ ...DEVIS, lignes: [], offre: offreFictive() }, { formulesActives: true }),
  },
];

// ============================================================
// Texte du corps, hors cadre de page
// ============================================================

const TYPES_PAGE: ReadonlySet<unknown> = new Set([PageCharteV1, PageCharteV2]);

/** Propriétés de chaque page de la pièce (les composants-fonctions purs sont invoqués). */
function proprietesDesPages(node: React.ReactNode, sortie: Record<string, unknown>[] = []) {
  if (Array.isArray(node)) node.forEach((n) => proprietesDesPages(n, sortie));
  else if (React.isValidElement(node)) {
    const e = node as React.ReactElement<Record<string, unknown>>;
    if (TYPES_PAGE.has(e.type)) sortie.push({ type: e.type, ...e.props });
    else if (typeof e.type === "function") {
      proprietesDesPages((e.type as (p: unknown) => React.ReactNode)(e.props), sortie);
    } else proprietesDesPages(e.props.children as React.ReactNode, sortie);
  }
  return sortie;
}

const MARQUEUR = "§§CORPS§§";

/** Texte de la pièce sans l'en-tête ni le pied de ses pages ; la puce « • » (décor en v2) est retirée. */
function texteCorps(doc: React.ReactElement): string {
  const pages = proprietesDesPages(doc);
  expect(pages.length, "au moins une page").toBeGreaterThanOrEqual(1);
  let texte = collectPdfText(doc);
  for (const { type, children: _enfants, ...props } of pages) {
    const cadre = collectPdfText(
      React.createElement(type as React.ComponentType<Record<string, unknown>>, props, MARQUEUR),
    );
    const [entete = "", pied = ""] = cadre.split(MARQUEUR);
    const debut = texte.indexOf(entete);
    expect(debut, "en-tête de page retrouvé").toBeGreaterThanOrEqual(0);
    texte = texte.slice(0, debut) + texte.slice(debut + entete.length);
    if (pied.trim() !== "") {
      const fin = texte.lastIndexOf(pied);
      expect(fin, "pied de page retrouvé").toBeGreaterThanOrEqual(0);
      texte = texte.slice(0, fin) + texte.slice(fin + pied.length);
    }
  }
  return texte.replace(/•/g, " ");
}

const ancien = (data: DevisData) => React.createElement(DevisV1, { data });
const nouveau = (data: DevisData) => React.createElement(DevisV2, { data });

describe("P1 : le texte du devis est celui de la pièce actuelle", () => {
  for (const cas of CAS) {
    it(cas.nom, () => {
      const a = texteCorps(ancien(cas.data));
      const n = texteCorps(nouveau(cas.data));
      expect(a.replace(/\s+/g, " ").trim().length).toBeGreaterThan(300);
      exigerTexteIdentique(a, n);
      // Le cadre retiré du texte ne doit pas masquer une dérive : mêmes propriétés de page.
      const proprietes = (doc: React.ReactElement) =>
        proprietesDesPages(doc).map(({ type: _t, children: _c, ...reste }) => reste);
      expect(proprietes(nouveau(cas.data))).toEqual(proprietes(ancien(cas.data)));
      expect(proprietes(nouveau(cas.data))[0]).toMatchObject({
        docTitle: "Devis",
        docNumber: cas.data.numero,
      });
    });
  }

  it("le texte complet (cadre compris) ne diffère que par le pied permis", () => {
    for (const cas of CAS) {
      exigerTexteIdentique(
        collectPdfTextNormalized(ancien(cas.data)),
        collectPdfTextNormalized(nouveau(cas.data)),
      );
    }
  });
});

describe("P1 : TVA et montants", () => {
  const texte = (data: DevisData) => collectPdfTextNormalized(nouveau(data));

  it("TVA par ligne et en total : mêmes montants que le calcul de la facture, ventilation par taux", () => {
    const data = CAS.find((c) => c.nom.includes("TVA mixte"))!.data;
    const totaux = computeTotauxFacture(data.lignes, data.regimeTva, 20);
    const t = texte(data);
    expect(totaux.ventilation.length).toBe(2);
    expect(t).toContain(eur(totaux.totalHtCents));
    expect(t).toContain(eur(totaux.totalTtcCents));
    for (const v of totaux.ventilation) {
      expect(t).toContain(eur(v.montantTvaCents));
      expect(t).toContain(eur(v.baseHtCents));
    }
    // Les lignes à 0 % ne portent aucune TVA : la base à 0 % apparaît sans montant de TVA.
    expect(totaux.ventilation.some((v) => v.tauxPercent === 0 && v.montantTvaCents === 0)).toBe(
      true,
    );
    expect(t).toContain("Total HT");
    expect(t).toContain("Total TTC");
  });

  it("classique assujetti : Total TTC = HT + TVA, chacun écrit une fois en totaux", () => {
    const data = CAS[0]!.data;
    const totaux = computeTotauxFacture(data.lignes, data.regimeTva, 20);
    expect(totaux.totalTtcCents).toBe(totaux.totalHtCents + totaux.totalTvaCents);
    const t = texte(data);
    expect(t.split(eur(totaux.totalTtcCents)).length - 1).toBe(1);
  });

  it("mêmes montants (multi-ensemble) que la pièce actuelle, sur chaque cas", () => {
    const montants = (t: string) =>
      (t.match(/\d[\d\s]*,\d{2}\s*€/g) ?? []).map((m) => m.replace(/\s+/g, ""));
    for (const cas of CAS) {
      const a = montants(collectPdfTextNormalized(ancien(cas.data))).sort();
      const n = montants(texte(cas.data)).sort();
      expect(n, cas.nom).toEqual(a);
    }
  });

  it("mention de TVA selon le régime : exonération et franchise portées, assujetti sans mention", () => {
    const t = (nom: string) => texte(CAS.find((c) => c.nom.includes(nom))!.data);
    expect(t("exonération")).toContain(LEGAL_MENTIONS.factureExonerationTva);
    expect(t("franchise")).toContain(LEGAL_MENTIONS.factureFranchiseTva);
    expect(t("estimation de financement")).not.toContain(LEGAL_MENTIONS.factureExonerationTva);
    expect(t("estimation de financement")).not.toContain(LEGAL_MENTIONS.factureFranchiseTva);
  });

  it("les montants de la fixture viennent de pricing.ts : le prix de la journée est celui du site", () => {
    const t = texte(CAS[0]!.data);
    expect(t).toContain(eur(PRIX_JOURNEE_CENTS));
  });
});

describe("P1 : mentions qui engagent", () => {
  const texte = (nom: string) =>
    collectPdfTextNormalized(nouveau(CAS.find((c) => c.nom.includes(nom))!.data));

  it("renvoi aux CGV sur la pièce signée (art. 1119 C. civ.) avec l'URL, et clause entre professionnels", () => {
    const t = texte("estimation de financement");
    expect(t).toContain(
      "L'acceptation du présent devis emporte acceptation des Conditions générales de vente d'Axion-IA SAS, consultables sur https://www.axion-ia.fr/conditions-generales et communiquées sur simple demande.",
    );
    expect(t).toContain("Elles prévalent sur toutes conditions d'achat du client");
  });

  it("particulier : acceptation des CGV conservée, clause entre professionnels omise", () => {
    const t = texte("particulier");
    expect(t).toContain("emporte acceptation des Conditions générales de vente");
    expect(t).not.toContain("Elles prévalent");
  });

  it("sans site : l'opposabilité est énoncée sans URL tronquée", () => {
    const t = texte("sans site");
    expect(t).toContain("emporte acceptation des Conditions générales de vente, communiquées");
    expect(t).not.toContain("/conditions-generales");
  });

  it("référent handicap et possibilité d'adaptation, avant la signature", () => {
    const t = texte("estimation de financement");
    expect(t).toContain("Situation de handicap : notre référent handicap étudie avec vous");
    expect(t).toContain("handicap@axion-ia.com");
    expect(t.indexOf("référent handicap")).toBeLessThan(t.indexOf("Bon pour accord"));
  });

  it("devis gratuit, validité, bon pour accord, identité et SIRET de l'émetteur", () => {
    const t = texte("estimation de financement");
    expect(t).toContain("Devis gratuit, valable jusqu'au 31/12/2026");
    expect(t).toContain("Bon pour accord");
    expect(t).toContain(IDENTITE.siret);
    expect(t).toContain(IDENTITE.adresseSiege);
  });

  it("certification non obtenue : aucun mot de certification ni de financement", () => {
    const t = texte("non obtenue").toLowerCase();
    for (const mot of ["qualiopi", "opco", "financ", "prise en charge", "reste à charge"]) {
      expect(t, mot).not.toContain(mot);
    }
  });

  it("estimation indisponible : la mention remplace les montants d'estimation", () => {
    const t = texte("estimation indisponible");
    expect(t).toContain("Aucune estimation n'est communiquée à ce jour.");
    expect(t).not.toContain("Prise en charge estimée");
  });

  it("signature du client : preuve rendue sous les totaux, empreinte en entier", () => {
    const t = texte("signé par le client");
    expect(t).toContain("Camille Durand");
    expect(t).toContain("f".repeat(64));
  });
});

describe("P1 : le cadre de page v2 garde l'identité et les marques d'état", () => {
  it("adresse, SIRET, NDA et contact sont imprimés", () => {
    const complet = collectPdfText(nouveau(CAS[0]!.data));
    for (const v of [IDENTITE.adresseSiege, IDENTITE.siret, IDENTITE.nda, IDENTITE.email]) {
      expect(complet, v).toContain(v);
    }
  });

  it("COPIE est posée par la page", () => {
    expect(collectPdfText(nouveau(CAS.find((c) => c.nom === "copie")!.data))).toContain("COPIE");
  });
});

describe("P1 : rendu réel sans erreur", () => {
  for (const cas of CAS) {
    it(
      cas.nom,
      async () => {
        const { buffer } = await renderPdfToBuffer(nouveau(cas.data) as never);
        expect(buffer.subarray(0, 4).toString("latin1")).toBe("%PDF");
        expect(buffer.byteLength).toBeGreaterThan(1000);
        const pages = (buffer.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length;
        expect(pages).toBeGreaterThanOrEqual(1);
      },
      60_000,
    );
  }
});

describe("P1 : sources v2027", () => {
  const dossier = path.resolve(__dirname, "..");
  const sources = ["devis.tsx"];

  it("aucun bleu, aucune charte v1, aucun hexadécimal, aucun montant en dur dans le gabarit", () => {
    for (const f of sources) {
      const src = fs.readFileSync(path.join(dossier, f), "utf8");
      // Les commentaires peuvent nommer ce qu'ils écartent : on ne contrôle que le code.
      const code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
      expect(code, `${f} : bleu`).not.toMatch(
        /bleu|["']primary(-(?!fg)[a-z]+)?["']|1F5FA8|E8F0FA/i,
      );
      expect(code, `${f} : charte v1`).not.toMatch(/charte\/v1|CHARTE_(COULEURS|TYPO|RAYONS)/);
      expect(code, `${f} : hexadécimal`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(code, `${f} : montant`).not.toMatch(/\d\s*€|€\s*\d/);
      expect(code, `${f} : prix en nombre`).not.toMatch(/prixUnitaireHtCents:\s*\d/);
    }
  });

  it("aucun montant en dur dans les fixtures de ce spec", () => {
    const src = fs.readFileSync(__filename, "utf8");
    const code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    expect(code).not.toMatch(/prixUnitaireHtCents:\s*\d/);
    expect(code).not.toMatch(/(Cents|Euros?):\s*\d{3,}/);
    expect(code).toContain('from "@/content/pricing"');
  });

  it("n'émet rien : aucun gabarit actuel n'importe v2027, interrupteur éteint", () => {
    expect(PDF_V2027.devis).toBe("ancienne");
    const templates = path.resolve(dossier, "..");
    for (const f of fs
      .readdirSync(templates)
      .filter((x) => x.endsWith(".tsx") && !x.endsWith(".spec.tsx"))) {
      expect(fs.readFileSync(path.join(templates, f), "utf8"), f).not.toMatch(/v2027\//);
    }
  });
});
