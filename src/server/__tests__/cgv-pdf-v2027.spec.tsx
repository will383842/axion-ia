// @vitest-environment node

/**
 * P6c — CGV en charte v2 (refonte 2027).
 *
 * Ce que ce fichier garde (plan PDF § 6) :
 *  - le TEXTE des CGV est identique à celui de `cgv-pdf.tsx`, mot pour mot, pour la version en vigueur
 *    ET pour chaque version archivée (outil `texte-identique.ts` de P0) ; le cadre de page est retiré des
 *    deux côtés (le pied de l'ancienne pièce d'un côté, l'en-tête et le pied v2 de l'autre), puis contrôlé
 *    à part ;
 *  - les propriétés du document (titre, auteur) et de la page sont celles de l'ancienne pièce ;
 *  - l'en-tête v2 est lu EN ENTIER : « Conditions générales de vente N° <version> » une seule fois (le
 *    cadre préfixe déjà « N° » : on lui passe la version SEULE), l'identité est dans le pied ;
 *  - le rendu réel passe, aucun bleu, aucun hexadécimal, aucun montant écrit en dur ;
 *  - rien n'est émis : l'interrupteur reste « ancienne », la route et l'ancien rendu ne bougent pas.
 */

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { Readable } from "node:stream";
import React from "react";
import { NDA_NUMERO } from "@/server/qualiopi/legal/legal-mentions";
import { Document } from "@react-pdf/renderer";
import { beforeAll, describe, expect, it, vi } from "vitest";

const partage = vi.hoisted(() => ({ simuler: true, documents: [] as unknown[] }));

vi.mock("@react-pdf/renderer", async (importOriginal) => {
  const reel = await importOriginal<typeof import("@react-pdf/renderer")>();
  return {
    ...reel,
    pdf: (doc: React.ReactElement) => {
      partage.documents.push(doc);
      if (!partage.simuler) return reel.pdf(doc as never);
      return { toBuffer: async () => Readable.from([Buffer.from("%PDF-simule")]) };
    },
  };
});

import { collectPdfText } from "@/server/qualiopi/documents/collect-pdf-text";
import { registerPdfTestFontsFallback } from "@/server/qualiopi/documents/register-pdf-test-fonts";
import { PageCharte as PageCharteV2 } from "@/server/qualiopi/documents/charte/v2";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { exigerTexteIdentique } from "@/server/qualiopi/documents/templates/v2027/__tests__/texte-identique";
import { PDF_V2027 } from "@/server/qualiopi/documents/templates/v2027/interrupteur";
import { CGV_VERSION, CGV_VERSION_LIBELLE } from "@/content/cgv-version";
import { CGV_ARCHIVES } from "@/content/cgv-archives";
import { rendreCgvPdf, rendreCgvPdfArchivee } from "../cgv-pdf";
import {
  CgvPdf2027,
  identiteStatiqueCgv,
  rendreCgvPdf2027,
  rendreCgvPdfArchivee2027,
} from "../cgv-pdf-v2027";

beforeAll(() => {
  registerPdfTestFontsFallback();
});

const TITRE_PIECE = "Conditions générales de vente";
const MARQUEUR = "§§CORPS§§";

interface Cas {
  readonly nom: string;
  readonly version: string;
  readonly libelle: string;
}

const CAS: readonly Cas[] = [
  { nom: "version en vigueur", version: CGV_VERSION, libelle: CGV_VERSION_LIBELLE },
  ...Object.entries(CGV_ARCHIVES).map(([version, a]) => ({
    nom: `archive ${version}`,
    version,
    libelle: a.libelle,
  })),
];

/** Rend l'ancienne pièce (pdf simulé) et rend l'arbre du document remis au moteur. */
const anciens = new Map<string, React.ReactElement>();

/** (Le rendu de la version en vigueur est mis en mémoire par l'ancienne pièce : on garde le premier arbre.) */
async function ancienDocument(cas: Cas): Promise<React.ReactElement> {
  const connu = anciens.get(cas.version);
  if (connu) return connu;
  partage.simuler = true;
  partage.documents.length = 0;
  if (cas.version === CGV_VERSION) await rendreCgvPdf();
  else await rendreCgvPdfArchivee(cas.version);
  const doc = partage.documents[partage.documents.length - 1] as React.ReactElement;
  expect(doc, `ancien document ${cas.version}`).toBeDefined();
  anciens.set(cas.version, doc);
  return doc;
}

async function nouveauDocument(cas: Cas): Promise<React.ReactElement> {
  partage.simuler = true;
  partage.documents.length = 0;
  if (cas.version === CGV_VERSION) await rendreCgvPdf2027(identiteStatiqueCgv());
  else await rendreCgvPdfArchivee2027(cas.version);
  return partage.documents[partage.documents.length - 1] as React.ReactElement;
}

type Proprietes = Record<string, unknown>;

/** Propriétés de chaque `PageCharte` v2 de la pièce (les composants-fonctions purs sont invoqués). */
function pagesCharte(node: React.ReactNode, sortie: Proprietes[] = []): Proprietes[] {
  if (Array.isArray(node)) node.forEach((n) => pagesCharte(n, sortie));
  else if (React.isValidElement(node)) {
    const e = node as React.ReactElement<Proprietes>;
    if (e.type === PageCharteV2) sortie.push(e.props);
    else if (typeof e.type === "function") {
      pagesCharte((e.type as (p: unknown) => React.ReactNode)(e.props), sortie);
    } else pagesCharte(e.props["children"] as React.ReactNode, sortie);
  }
  return sortie;
}

/** Propriétés du `<Document>` : on descend jusqu'à l'hôte « DOCUMENT ». */
function proprietesDocument(node: React.ReactElement): Proprietes {
  let courant: React.ReactNode = node;
  while (
    React.isValidElement(courant) &&
    courant.type !== Document &&
    typeof courant.type === "function"
  ) {
    courant = (courant.type as (p: unknown) => React.ReactNode)(courant.props);
  }
  return (courant as React.ReactElement<Proprietes>).props;
}

/** Cadre (en-tête et pied) d'une page v2, découpé autour d'un marqueur. */
function cadreV2(props: Proprietes): { entete: string; pied: string } {
  const { children: _enfants, ...reste } = props;
  const [entete = "", pied = ""] = collectPdfText(
    React.createElement(PageCharteV2, reste as never, MARQUEUR),
  ).split(MARQUEUR);
  return { entete, pied };
}

function texteNouveau(doc: React.ReactElement): string {
  let texte = collectPdfText(doc);
  const pages = pagesCharte(doc);
  expect(pages.length, "une page v2 au moins").toBeGreaterThanOrEqual(1);
  for (const props of pages) {
    const { entete, pied } = cadreV2(props);
    const debut = texte.indexOf(entete);
    expect(debut, "en-tête retrouvé").toBeGreaterThanOrEqual(0);
    texte = texte.slice(0, debut) + texte.slice(debut + entete.length);
    const fin = texte.lastIndexOf(pied);
    expect(fin, "pied retrouvé").toBeGreaterThanOrEqual(0);
    texte = texte.slice(0, fin) + texte.slice(fin + pied.length);
  }
  return texte;
}

function texteAncien(doc: React.ReactElement, cas: Cas): string {
  const pied = `${TITRE_PIECE} · Axion-IA · version du ${cas.libelle}`;
  const texte = collectPdfText(doc);
  const fin = texte.lastIndexOf(pied);
  expect(fin, "pied de l'ancienne pièce retrouvé").toBeGreaterThanOrEqual(0);
  return texte.slice(0, fin) + texte.slice(fin + pied.length);
}

describe("P6c : le texte des CGV est celui de la pièce actuelle, mot pour mot", () => {
  for (const cas of CAS) {
    it(cas.nom, async () => {
      const ancien = texteAncien(await ancienDocument(cas), cas);
      const nouveau = texteNouveau(await nouveauDocument(cas));
      expect(ancien.replace(/\s+/g, " ").trim().length).toBeGreaterThan(1000);
      exigerTexteIdentique(ancien, nouveau);
    });
  }

  it("les propriétés du document et de la page sont celles de l'ancienne pièce", async () => {
    for (const cas of CAS) {
      const a = proprietesDocument(await ancienDocument(cas));
      const n = proprietesDocument(await nouveauDocument(cas));
      expect(n["title"], cas.nom).toBe(a["title"]);
      expect(n["author"], cas.nom).toBe(a["author"]);
      const pages = pagesCharte(await nouveauDocument(cas));
      expect(pages, cas.nom).toHaveLength(1);
      expect(pages[0]?.["docTitle"]).toBe(TITRE_PIECE);
      // le numéro est la version SEULE : le cadre v2 préfixe déjà « N° »
      expect(pages[0]?.["docNumber"]).toBe(cas.version);
      expect(pages[0]?.["estSpecimen"]).toBeUndefined();
      expect(pages[0]?.["estCopie"]).toBeUndefined();
    }
  });
});

describe("P6c : le cadre v2 des CGV est complet", () => {
  it("l'en-tête dit « Conditions générales de vente N° <version> » une seule fois", async () => {
    for (const cas of CAS) {
      const page = pagesCharte(await nouveauDocument(cas))[0] as Proprietes;
      const { entete } = cadreV2(page);
      expect(entete, cas.nom).toContain(`${TITRE_PIECE} N° ${cas.version}`);
      expect(entete, cas.nom).not.toMatch(/N°\s*N°/);
      expect(entete.split("N°").length - 1, cas.nom).toBe(1);
      expect(entete, cas.nom).toContain("AXION IA SAS");
    }
  });

  it("le pied garde l'identité : raison sociale, adresse, SIRET, contact, déclaration d'activité", async () => {
    const page = pagesCharte(await nouveauDocument(CAS[0] as Cas))[0] as Proprietes;
    const { pied } = cadreV2(page);
    const i = identiteStatiqueCgv();
    for (const v of [i.raisonSociale, i.adresseSiege, i.siret, i.email, i.site]) {
      expect(pied).toContain(v);
    }
    // Le texte des CGV (art. 1.2) affirme l'enregistrement : le pied ne dit jamais le contraire.
    expect(pied).toContain(NDA_NUMERO);
    expect(pied).not.toContain("non encore enregistrée");
  });

  it("une identité complète fournie par l'appelant est imprimée (NDA, Qualiopi)", () => {
    const identite: OrganismeIdentite = {
      ...identiteStatiqueCgv(),
      nda: "00 00 00000 00",
      qualiopi: "FR-2026-TEST-001",
    };
    const doc = React.createElement(CgvPdf2027, {
      fr: { title: "T", intro: "Intro.", sections: [{ title: "S", body: "Corps." }] },
      version: "2026-01-01",
      libelle: "1er janvier 2026",
      identite,
    });
    const texte = collectPdfText(doc);
    expect(texte).toContain("NDA 00 00 00000 00");
    expect(texte).toContain("Qualiopi FR-2026-TEST-001");
    expect(texte).not.toContain("Déclaration d'activité non encore enregistrée");
  });
});

describe("P6c : rendu réel des CGV", () => {
  it("produit un PDF valide qui porte le titre, la version et la première section", async () => {
    partage.simuler = false;
    try {
      const pdf = await rendreCgvPdf2027();
      expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
      expect(pdf.length).toBeGreaterThan(10_000);
      if (spawnSync("pdftotext", ["-v"]).error) return;
      const f = path.join(
        fs.mkdtempSync(path.join(process.env["TMPDIR"] ?? "/tmp", "cgv-")),
        "c.pdf",
      );
      fs.writeFileSync(f, pdf);
      const lu = spawnSync("pdftotext", ["-layout", f, "-"]).stdout.toString("utf8");
      const plat = lu.replace(/\s+/g, " ");
      expect(plat).toContain(TITRE_PIECE);
      expect(plat).toContain(`Version du ${CGV_VERSION_LIBELLE}`);
      expect(plat).toMatch(/Page 1 \/ \d+/);
      // un glyphe manquant ferait sortir « / » à la place de l'espace fine (cf. glyphes-pdf.spec)
      expect(plat).not.toMatch(/\d\/\d{3},\d{2}/);
    } finally {
      partage.simuler = true;
    }
  }, 60_000);

  it("une version non archivée n'a pas de PDF", async () => {
    expect(await rendreCgvPdfArchivee2027("1999-01-01")).toBeNull();
  });
});

describe("P6c : gardes de forme et rien n'est émis", () => {
  const source = fs.readFileSync(path.resolve(import.meta.dirname, "../cgv-pdf-v2027.tsx"), "utf8");
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

  it("aucun bleu, aucun hexadécimal, aucune charte v1, aucun montant en dur", () => {
    expect(code).not.toMatch(/bleu|["']primary(-(?!fg)[a-z]+)?["']|1F5FA8|E8F0FA/i);
    expect(code).not.toMatch(/charte\/v1|CHARTE_(COULEURS|TYPO|RAYONS)|base-layout/);
    expect(code).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(code).not.toMatch(/€/);
  });

  it("n'émet rien : l'interrupteur reste « ancienne », la route et l'ancien rendu ne le lisent pas", () => {
    expect(PDF_V2027["cgv-guides"]).toBe("ancienne");
    const racine = path.resolve(import.meta.dirname, "..");
    for (const f of ["cgv-pdf.tsx", "../app/api/cgv/route.ts"]) {
      expect(fs.readFileSync(path.join(racine, f), "utf8"), f).not.toMatch(/v2027/);
    }
  });
});
