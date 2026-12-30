// @vitest-environment node

/**
 * P3a — pièces signées en charte v2 (refonte 2027) : convention, convention tripartite, contrat de
 * formation, et la pièce composée `pieces-charte`.
 *
 * ⛔ LOT JURIDIQUE. Le texte (L.6353-1 et D.6353-1, rétractation L.6353-3 à 7, annexes, signatures,
 * mentions) est IDENTIQUE mot pour mot à celui de la pièce actuelle ; une relecture juridique humaine
 * a lieu avant la bascule (PB). Ce que ce fichier garde :
 *  - le texte du corps est identique sur les mêmes données (outil `texte-identique.ts` de P0), cadre de
 *    page retiré des deux côtés puis contrôlé à part ; les PROPRIÉTÉS de page (docTitle, docNumber,
 *    estCopie, estSpecimen, specimenMotif…) sont comparées aussi ;
 *  - le source v2027 n'est que le source actuel avec ses imports et jetons de charte changés : aucune
 *    ligne de texte, de montant ou de clause n'a bougé (comparaison des sources) ;
 *  - le rendu réel (`renderPdfToBuffer`) passe pour chaque pièce et chaque variante ;
 *  - aucun bleu, aucun hexadécimal, aucune charte v1, aucun montant en dur (le prix des fixtures vient
 *    de `src/content/pricing.ts`) ; l'interrupteur reste « ancienne », rien n'est émis.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { beforeAll, describe, expect, it } from "vitest";
import { collectPdfText } from "@/server/qualiopi/documents/collect-pdf-text";
import { renderPdfToBuffer } from "@/server/qualiopi/documents/render";
import { registerPdfTestFontsFallback } from "@/server/qualiopi/documents/register-pdf-test-fonts";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import type { PreuvesParPartie } from "@/server/qualiopi/documents/base-layout";
import { PageCharte as PageCharteV1 } from "@/server/qualiopi/documents/charte/v1";
import { PageCharte as PageCharteV2 } from "@/server/qualiopi/documents/charte/v2";
import { JOURNEE_IA_TIER } from "@/content/pricing";
import {
  ConventionPdf as ConventionV1,
  type ConventionData,
} from "@/server/qualiopi/documents/templates/convention";
import {
  ConventionTripartitePdf as TripartiteV1,
  type ConventionTripartiteData,
} from "@/server/qualiopi/documents/templates/convention-tripartite";
import {
  ContratFormationPdf as ContratV1,
  type ContratFormationData,
} from "@/server/qualiopi/documents/templates/contrat-formation";
import * as piecesV1 from "@/server/qualiopi/documents/templates/pieces-charte";
import { ConventionPdf as ConventionV2 } from "../convention";
import { ConventionTripartitePdf as TripartiteV2 } from "../convention-tripartite";
import { ContratFormationPdf as ContratV2 } from "../contrat-formation";
import * as piecesV2 from "../pieces-charte";
import { PDF_V2027 } from "../interrupteur";
import { exigerTexteIdentique } from "./texte-identique";
import { PageCharte as PageCharte2027 } from "../page-2027";

beforeAll(() => {
  registerPdfTestFontsFallback();
});

// ============================================================
// Données (fictives, figées ; le prix vient de `src/content/pricing.ts`)
// ============================================================

const PRIX_HT: number = JOURNEE_IA_TIER.priceFlat ?? 0;

const IDENTITE: OrganismeIdentite = {
  raisonSociale: "Axion-IA SAS",
  nda: "84421234567",
  qualiopi: "FR-2026-TEST-001",
  siret: "12345678901234",
  adresseSiege: "1 rue de la Paix, 42000 Saint-Étienne",
  adresseExercice: "1 rue de la Paix, 42000 Saint-Étienne",
  email: "contact@axion-ia.com",
  telephone: "+33 4 00 00 00 00",
  site: "https://www.axion-ia.com",
};
const IDENTITE_SANS_NDA: OrganismeIdentite = { ...IDENTITE, nda: "", qualiopi: "" };
const IDENTITE_TVA = {
  ...IDENTITE,
  mentionTvaRegime: "TVA non applicable, article 293 B du CGI.",
} as OrganismeIdentite;
const IDENTITES: readonly OrganismeIdentite[] = [IDENTITE, IDENTITE_SANS_NDA, IDENTITE_TVA];

const SIGNATURES: PreuvesParPartie = {
  axionia: {
    signataireNom: "Williams Jullin",
    signataireQualite: "Président",
    signeAtLisible: "05/11/2026 à 10:12",
    empreinte: "a1b2c3d4e5f60718293a4b5c6d7e8f90",
    methode: "confirmation_accessible",
    imageSrc: null,
  },
  client: {
    signataireNom: "Alice Martin",
    signataireQualite: "Gérante",
    signeAtLisible: "06/11/2026 à 09:30",
    empreinte: "0f9e8d7c6b5a49382716f5e4d3c2b1a0",
    methode: "confirmation_accessible",
    imageSrc: null,
  },
};

const CONVENTION: ConventionData = {
  numero: "AXI-DOC-2026-060",
  client: {
    raisonSociale: "SCI Invest Sun",
    siret: "98765432100011",
    adresse: "10 avenue du Client, 42000 Saint-Étienne",
    contact: "Gérante",
  },
  intitule: "IA pour l'immobilier",
  objectifs: ["Utiliser l'IA générative au quotidien", "Automatiser des tâches"],
  publicVise: "Dirigeants et collaborateurs",
  dureeHeures: 7,
  dateDebut: "15/11/2026",
  dateFin: "15/11/2026",
  modalite: "Présentiel",
  lieu: "Saint-Étienne",
  effectif: 2,
  prixHt: PRIX_HT,
  acomptePercent: 30,
  dateConvention: "05/11/2026",
};

const CONVENTION_COMPLETE: ConventionData = {
  ...CONVENTION,
  modalite: "Distanciel",
  effectif: 3,
  stagiairesNommes: ["Alice Martin", "Bruno Durand"],
  ecartEffectif: "Un stagiaire reste à désigner.",
  certificationObtenue: true,
  journeeIa: true,
  moyensPedagogiques: "Ateliers pratiques sur ordinateur, supports remis.",
  modalitesEvaluation: "Évaluation des acquis en fin de formation.",
  sanction: "Attestation de fin de formation.",
  conditionSuspensiveOpco: {
    opco: "OPCO Entreprises",
    dateLimite: "01/11/2026",
    seuil: { type: "pourcentage", bps: 5000 },
  },
  signatures: SIGNATURES,
};

const TRIPARTITE: ConventionTripartiteData = {
  numero: "AXI-DOC-2026-061",
  client: CONVENTION.client,
  opco: {
    nom: "OPCO Entreprises",
    numeroPriseEnCharge: "PC-2026-12345",
    adresse: "50 boulevard de l'OPCO, 75009 Paris",
    contact: "opco@opco-entreprises.fr",
  },
  intitule: "IA pour les managers",
  objectifs: ["Piloter des projets IA", "Évaluer les risques"],
  publicVise: "Cadres dirigeants",
  dureeHeures: 14,
  dateDebut: "20/11/2026",
  dateFin: "21/11/2026",
  modalite: "Présentiel",
  lieu: "Lyon",
  effectif: 8,
  prixHt: PRIX_HT,
  montantPrisEnCharge: Math.round(PRIX_HT * 0.7),
  resteAChargeClient: PRIX_HT - Math.round(PRIX_HT * 0.7),
  dateConvention: "05/11/2026",
};

const TRIPARTITE_COMPLETE: ConventionTripartiteData = {
  ...TRIPARTITE,
  modalite: "Distanciel",
  moyensPedagogiques: "Ateliers pratiques sur ordinateur, supports remis.",
  modalitesEvaluation: "Évaluation des acquis en fin de formation.",
  sanction: "Attestation de fin de formation.",
  conditionSuspensiveOpco: {
    opco: "OPCO Entreprises",
    dateLimite: "01/11/2026",
    seuil: { type: "montant", cents: Math.round(PRIX_HT * 50) },
  },
  signatures: SIGNATURES,
};

const TRIPARTITE_SANS_MONTANTS: ConventionTripartiteData = {
  ...TRIPARTITE,
  montantPrisEnCharge: null,
  resteAChargeClient: null,
};

const CONTRAT: ContratFormationData = {
  numero: "AXI-FORM-2026-010",
  stagiaire: {
    nomPrenom: "Camille Durand",
    email: "camille.durand@example.fr",
    telephone: "+33 6 11 22 33 44",
  },
  intitule: "Maîtriser l'IA générative",
  objectifs: ["Rédiger des prompts efficaces", "Automatiser des tâches métier"],
  dureeHeures: 14,
  dateDebut: "10/10/2026",
  dateFin: "11/10/2026",
  modalite: "Distanciel",
  lieu: "Distanciel (visioconférence)",
  prixNet: PRIX_HT,
  dateContrat: "20/09/2026",
};

const CONTRAT_COMPLET: ContratFormationData = {
  ...CONTRAT,
  acomptePercent: 30,
  natureAction: "Action de formation",
  niveauPrealable: "Aucun",
  sanction: "Attestation de fin de formation.",
  echeancierSolde: [
    { libelle: "Solde 1", montantEuros: Math.round(PRIX_HT / 2), dueLeLisible: "10/10/2026" },
    { libelle: "Solde 2", montantEuros: Math.round(PRIX_HT / 4), dueLeLisible: null },
  ],
  mediation: { nom: "Médiateur de la consommation", url: "https://mediateur.example.fr" },
  signatures: {
    ...SIGNATURES,
    beneficiaire: SIGNATURES.client ?? null,
  },
};

// ============================================================
// Cas
// ============================================================

type BlocsPiece = Pick<
  typeof piecesV1,
  "SectionCarte" | "Champ" | "ChampNda" | "ChampListe" | "LigneMontant"
>;

interface Cas {
  readonly nom: string;
  readonly ancien: (identite: OrganismeIdentite) => React.ReactElement;
  readonly nouveau: (identite: OrganismeIdentite) => React.ReactElement;
}

const el = (C: unknown, props: Record<string, unknown>): React.ReactElement =>
  React.createElement(C as React.ComponentType<Record<string, unknown>>, props);

function cas(nom: string, V1: unknown, V2: unknown, data: object): Cas {
  return {
    nom,
    ancien: (identite) => el(V1, { data, identite }),
    nouveau: (identite) => el(V2, { data, identite }),
  };
}

const CAS: Cas[] = [
  cas("convention", ConventionV1, ConventionV2, CONVENTION),
  cas("convention (tout renseigné, signée)", ConventionV1, ConventionV2, CONVENTION_COMPLETE),
  cas("convention (copie)", ConventionV1, ConventionV2, { ...CONVENTION, estCopie: true }),
  cas("convention (spécimen)", ConventionV1, ConventionV2, {
    ...CONVENTION,
    estSpecimen: true,
    specimenMotif: "Identité de l'organisme incomplète",
  }),
  cas("convention (acompte à 0)", ConventionV1, ConventionV2, {
    ...CONVENTION,
    acomptePercent: 0,
  }),
  cas("convention (pièce d'essai)", ConventionV1, ConventionV2, {
    ...CONVENTION,
    numero: "AXI-ESSAI-2026-001",
  }),
  cas("convention tripartite", TripartiteV1, TripartiteV2, TRIPARTITE),
  cas(
    "convention tripartite (tout renseigné, signée)",
    TripartiteV1,
    TripartiteV2,
    TRIPARTITE_COMPLETE,
  ),
  cas(
    "convention tripartite (montants absents)",
    TripartiteV1,
    TripartiteV2,
    TRIPARTITE_SANS_MONTANTS,
  ),
  cas("convention tripartite (copie)", TripartiteV1, TripartiteV2, {
    ...TRIPARTITE,
    estCopie: true,
  }),
  cas("convention tripartite (spécimen)", TripartiteV1, TripartiteV2, {
    ...TRIPARTITE,
    estSpecimen: true,
    specimenMotif: "Identité de l'organisme incomplète",
  }),
  cas("contrat de formation", ContratV1, ContratV2, CONTRAT),
  cas("contrat de formation (complet, signé)", ContratV1, ContratV2, CONTRAT_COMPLET),
  cas("contrat de formation (copie)", ContratV1, ContratV2, { ...CONTRAT, estCopie: true }),
  cas("contrat de formation (spécimen)", ContratV1, ContratV2, {
    ...CONTRAT,
    estSpecimen: true,
    specimenMotif: "Identité de l'organisme incomplète",
  }),
  cas("contrat de formation (acompte supérieur au plafond)", ContratV1, ContratV2, {
    ...CONTRAT,
    acomptePercent: 80,
  }),
];

// ============================================================
// Outils
// ============================================================

const TYPES_PAGE: ReadonlySet<unknown> = new Set([PageCharte2027, PageCharteV1, PageCharteV2]);

/** Propriétés de chaque page de la pièce (les composants-fonctions purs sont invoqués). */
function proprietesDesPages(
  node: React.ReactNode,
  sortie: Record<string, unknown>[] = [],
): Record<string, unknown>[] {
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

/** Texte de la pièce sans l'en-tête ni le pied de ses pages. */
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
  return texte;
}

const sansTypeNiEnfants = (doc: React.ReactElement) =>
  proprietesDesPages(doc).map(({ type: _t, children: _c, suite: _s, ...reste }) => reste);

// ============================================================
// Tests
// ============================================================

describe("P3a : le texte du corps est celui de la pièce actuelle", () => {
  for (const c of CAS) {
    for (const identite of IDENTITES) {
      it(`${c.nom} (NDA ${identite.nda ? "présent" : "absent"}, TVA ${
        (identite as { mentionTvaRegime?: string | null }).mentionTvaRegime ? "mention" : "aucune"
      })`, () => {
        const ancien = texteCorps(c.ancien(identite));
        const nouveau = texteCorps(c.nouveau(identite));
        expect(ancien.replace(/\s+/g, " ").trim().length).toBeGreaterThan(500);
        exigerTexteIdentique(ancien, nouveau);
        // Le cadre retiré du texte ne doit pas masquer une dérive : mêmes propriétés de page
        // (docTitle, docNumber, estCopie, estSpecimen, specimenMotif…), hors type et enfants.
        expect(sansTypeNiEnfants(c.nouveau(identite))).toEqual(
          sansTypeNiEnfants(c.ancien(identite)),
        );
      });
    }
  }
});

describe("P3a : les mentions légales et les annexes sont imprimées", () => {
  const complet = (c: Cas): string => texteCorps(c.nouveau(IDENTITE)).replace(/\s+/g, " ");
  const parNom = (nom: string): Cas => CAS.find((c) => c.nom === nom) as Cas;

  it("les deux conventions : Signatures et mention légale de tête", () => {
    for (const nom of ["convention", "convention tripartite"]) {
      expect(complet(parNom(nom)), nom).toMatch(/Signatures/);
      expect(complet(parNom(nom)), nom).toMatch(/L\.?\s?6353-1|D\.?\s?6353-1/);
    }
  });

  it("le contrat de formation : rétractation L.6353-3 à 7", () => {
    const texte = complet(parNom("contrat de formation"));
    expect(texte).toMatch(/L\.?\s?6353-[3-7]/);
    expect(texte).toMatch(/Signatures/);
  });

  it("l'identité de l'organisme reste dans le cadre v2", () => {
    for (const c of CAS) {
      const t = collectPdfText(c.nouveau(IDENTITE));
      for (const v of [IDENTITE.adresseSiege, IDENTITE.siret, IDENTITE.nda, IDENTITE.email]) {
        expect(t, `${c.nom} : ${v}`).toContain(v);
      }
      expect(collectPdfText(c.nouveau(IDENTITE_SANS_NDA)), c.nom).toContain(
        "Déclaration d'activité non encore enregistrée",
      );
    }
  });
});

describe("P3a : pieces-charte (pièce composée) expose les mêmes blocs", () => {
  it("mêmes exports, mêmes textes sur les mêmes données", () => {
    expect(Object.keys(piecesV2).sort()).toEqual(Object.keys(piecesV1).sort());
    expect(piecesV2.tauxFr(12.5)).toBe(piecesV1.tauxFr(12.5));
    const blocs = (m: BlocsPiece): React.ReactElement =>
      React.createElement(
        React.Fragment,
        null,
        m.SectionCarte({
          title: "1. Parties",
          children: [
            m.Champ({ label: "Libellé", value: "Valeur", required: true }),
            m.ChampNda({ nda: "84421234567" }),
            m.ChampListe({ label: "Objectifs", items: ["Un", "Deux"] }),
            m.LigneMontant({ libelle: "Total", montant: "1,00" }),
          ],
        }),
      );
    exigerTexteIdentique(blocs(piecesV1), blocs(piecesV2));
  });
});

describe("P3a : rendu réel sans erreur", () => {
  for (const c of CAS) {
    it(
      c.nom,
      async () => {
        const { buffer } = await renderPdfToBuffer(c.nouveau(IDENTITE));
        expect(buffer.byteLength).toBeGreaterThan(1000);
        expect(buffer.subarray(0, 4).toString("latin1")).toBe("%PDF");
      },
      60_000,
    );
  }
});

describe("P3a : sources v2027", () => {
  const dossier = path.resolve(__dirname, "..");
  const gabarits = path.resolve(dossier, "..");
  const PIECES = ["convention", "convention-tripartite", "contrat-formation", "pieces-charte"];
  const lire = (f: string): string => fs.readFileSync(f, "utf8");
  const sansCommentaires = (src: string): string =>
    src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

  it("les quatre pièces sont présentes", () => {
    for (const f of PIECES) expect(fs.existsSync(path.join(dossier, `${f}.tsx`)), f).toBe(true);
  });

  it("aucun bleu, aucune charte v1, aucun hexadécimal en dur", () => {
    for (const f of PIECES) {
      const code = sansCommentaires(lire(path.join(dossier, `${f}.tsx`)));
      expect(code, `${f} : bleu`).not.toMatch(
        /bleu|["']primary(-(?!fg)[a-z]+)?["']|1F5FA8|E8F0FA/i,
      );
      expect(code, `${f} : charte v1`).not.toMatch(/charte\/v1|CHARTE_(COULEURS|TYPO|RAYONS)/);
      expect(code, `${f} : hexadécimal`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    }
  });

  it("le texte, les montants et les clauses n'ont pas bougé : seuls imports et jetons diffèrent", () => {
    // Les trois gabarits : le source v2027 est le source actuel, moins ses imports de style.
    for (const f of ["convention", "convention-tripartite", "contrat-formation"]) {
      const normaliser = (src: string): string =>
        src
          .replace(/@\/server\/qualiopi\/documents\/charte\/v[12]/g, "CHARTE")
          .replace(
            /@\/server\/qualiopi\/documents\/templates\/pieces-charte|\.\/pieces-charte/g,
            "PIECES",
          )
          .replace(/@\/server\/qualiopi\/documents\/base-layout|\.\/cadre-v2/g, "CADRE")
          .replace(/\(base-layout\.tsx\)|\(cadre-v2\.tsx\)/g, "(CADRE)")
          // Prettier peut recouper les lignes : on compare sans espaces ni virgules de fin.
          .replace(/\s+/g, "")
          .replace(/,([)\]}])/g, "$1")
          // Seul écart de plus : le `<Text>` de la charte v2 (le même, sans coupure de mot).
          .replace(/import\{Text\}from"\.\.\/\.\.\/charte\/v2\/texte";/, "")
          // REFONTE-438 : la page de la pièce v2027 vient de `page-2027` (grand titre) ; même composant.
          .replace(
            /(import\{[^}]*?)\}from"CHARTE";import\{PageCharte\}from"\.\/page-2027";/,
            '$1,PageCharte}from"CHARTE";',
          )
          .replace(/(import\{[^}]*?)\bText,?([^}]*\}from"@react-pdf\/renderer")/, "$1$2")
          .replace(/,\}from"@react-pdf/, '}from"@react-pdf');
      expect(normaliser(lire(path.join(dossier, `${f}.tsx`))), f).toBe(
        normaliser(lire(path.join(gabarits, `${f}.tsx`))),
      );
    }
  });

  it("aucun montant en dur : le prix des fixtures vient de src/content/pricing.ts", () => {
    expect(PRIX_HT).toBeGreaterThan(0);
    const specSrc = sansCommentaires(lire(path.join(__dirname, "conventions-2027.spec.tsx")));
    expect(specSrc).not.toMatch(/prix(Ht|Net):\s*\d/);
  });

  it("n'émet rien : aucun fichier hors v2027 n'importe ces pièces, interrupteur éteint", () => {
    expect(PDF_V2027.conventions).toBe("ancienne");
    for (const f of fs.readdirSync(gabarits).filter((n) => n.endsWith(".tsx"))) {
      expect(lire(path.join(gabarits, f)), f).not.toMatch(/v2027\/(?!composition-pieces)/);
    }
    const producteurs = lire(path.resolve(gabarits, "../production/producteurs.ts"));
    expect(producteurs).not.toMatch(/v2027\//);
  });
});
