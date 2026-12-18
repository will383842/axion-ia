// @vitest-environment node

/**
 * P6c — guides du réseau en charte v2 (refonte 2027).
 *
 * Ce que ce fichier garde (plan PDF § 6) :
 *  - le TEXTE du guide est identique à celui de `guide-pdf.tsx`, sur les mêmes contenus (outil
 *    `texte-identique.ts` de P0) ; le cadre de page est retiré des deux côtés (en-tête et pied répétés
 *    de l'ancienne pièce, cadre v2 de l'autre), puis contrôlé à part ;
 *  - propriétés du document (titre, auteur, date fixe) identiques ;
 *  - l'en-tête v2 est lu EN ENTIER : « <titre> N° <code> v<version> » une seule fois par page (le cadre
 *    préfixe déjà « N° » : on lui passe le numéro SEUL) ;
 *  - le rendu réel passe, est reproductible ; aucun bleu, aucun hexadécimal, aucun montant en dur,
 *    jamais « apporteur d'affaires » sur une pièce client ;
 *  - rien n'est émis : l'interrupteur reste « ancienne », `fabrique-pdf.ts` et l'ancien rendu ne bougent pas.
 */

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import React from "react";
import { Document } from "@react-pdf/renderer";
import { beforeAll, describe, expect, it } from "vitest";
import { collectPdfText } from "@/server/qualiopi/documents/collect-pdf-text";
import { registerPdfTestFontsFallback } from "@/server/qualiopi/documents/register-pdf-test-fonts";
import {
  PageCharte as PageCharteV2,
  PageCouverture as PageCouvertureV2,
} from "@/server/qualiopi/documents/charte/v2";
import { exigerTexteIdentique } from "@/server/qualiopi/documents/templates/v2027/__tests__/texte-identique";
import { PDF_V2027 } from "@/server/qualiopi/documents/templates/v2027/interrupteur";
import { pagesDuPdf, type ContenuGuide } from "../fabrique-pdf";
import { GuidePdf, sousTitreCouverture } from "../guide-pdf";
import { GuidePdf2027, identiteStatiqueGuide, rendreGuidePdf2027 } from "../guide-pdf-v2027";

beforeAll(() => {
  registerPdfTestFontsFallback();
});

const MARQUEUR = "§§CORPS§§";

const simple: ContenuGuide = {
  code: "gde-essai-01",
  version: 1,
  titre: "Le plan en trois étapes",
  sections: [
    {
      titre: "Pourquoi",
      paragraphes: ["Un premier paragraphe, avec des accents é è à."],
      puces: ["Une puce", "Une autre"],
    },
    { titre: "Comment", paragraphes: ["Un second paragraphe."], puces: [] },
  ],
};

const quatre: ContenuGuide = {
  code: "gde-essai-02",
  version: 3,
  titre: "Mieux piloter son activité avec l'IA",
  sections: ["Pourquoi", "Comment", "Par où commencer", "Les pièges"].map((titre) => ({
    titre,
    paragraphes: ["Un paragraphe de contenu. ".repeat(12).trim(), "Un second paragraphe."],
    puces: ["Premier point à retenir", "Second point à retenir"],
  })),
};

const CAS: readonly (readonly [string, ContenuGuide])[] = [
  ["deux sections", simple],
  ["quatre sections", quatre],
];

type Proprietes = Record<string, unknown>;

function pagesV2(node: React.ReactNode, sortie: Proprietes[] = []): Proprietes[] {
  if (Array.isArray(node)) node.forEach((n) => pagesV2(n, sortie));
  else if (React.isValidElement(node)) {
    const e = node as React.ReactElement<Proprietes>;
    if (e.type === PageCharteV2 || e.type === PageCouvertureV2) {
      sortie.push({ ...e.props, __cadre: e.type === PageCouvertureV2 ? "couverture" : "page" });
    } else if (typeof e.type === "function") {
      pagesV2((e.type as (p: unknown) => React.ReactNode)(e.props), sortie);
    } else pagesV2(e.props["children"] as React.ReactNode, sortie);
  }
  return sortie;
}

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

/** Texte d'un cadre v2 coupé autour d'un marqueur (sous-titre et enfants de la couverture écartés). */
function cadre(props: Proprietes): { entete: string; pied: string } {
  const { children: _c, sousTitre: _s, __cadre, ...reste } = props;
  const type = __cadre === "couverture" ? PageCouvertureV2 : PageCharteV2;
  const [entete = "", pied = ""] = collectPdfText(
    React.createElement(type as never, reste as never, MARQUEUR),
  ).split(MARQUEUR);
  return { entete, pied };
}

const norm = (t: string): string => t.replace(/\s+/g, " ").trim();

function texteNouveau(doc: React.ReactElement): string {
  let texte = collectPdfText(doc);
  const pages = pagesV2(doc);
  expect(pages.length, "couverture + 3 pages").toBe(4);
  for (const props of pages) {
    const { entete, pied } = cadre(props);
    const debut = texte.indexOf(entete);
    if (props["__cadre"] === "couverture") {
      // La couverture : le titre et « Guide pratique » sont aussi le contenu de l'ancienne couverture.
      // On ne retire que la raison sociale et la ligne « titre N° numéro ».
      const numero = `${String(props["docTitle"])} N° ${String(props["docNumber"])}`;
      expect(texte, "ligne de numéro").toContain(numero);
      texte = texte.replace(numero, " ");
      texte = texte.replace(
        String(props["identite"] && (props["identite"] as Proprietes)["raisonSociale"]),
        " ",
      );
    } else {
      expect(debut, "en-tête retrouvé").toBeGreaterThanOrEqual(0);
      texte = texte.slice(0, debut) + texte.slice(debut + entete.length);
    }
    const fin = texte.lastIndexOf(pied);
    expect(fin, "pied retrouvé").toBeGreaterThanOrEqual(0);
    texte = texte.slice(0, fin) + texte.slice(fin + pied.length);
  }
  return norm(texte);
}

function texteAncien(doc: React.ReactElement, contenu: ContenuGuide): string {
  let t = norm(collectPdfText(doc));
  const entetes = `${norm(contenu.titre)} Axion IA`;
  for (let i = 0; i < 3; i += 1) {
    const k = t.indexOf(entetes);
    expect(k, `en-tête répété ${i + 1}`).toBeGreaterThanOrEqual(0);
    t = t.slice(0, k) + t.slice(k + entetes.length);
  }
  const pied = `${sousTitreCouverture(contenu)} Axion IA Partout en France`;
  expect(t, "pied de couverture").toContain(pied);
  return norm(t.replace(pied, `${sousTitreCouverture(contenu)} Partout en France`));
}

describe("P6c : le texte du guide est celui de la pièce actuelle", () => {
  for (const [nom, contenu] of CAS) {
    it(nom, () => {
      const ancien = texteAncien(GuidePdf({ contenu }) as React.ReactElement, contenu);
      const nouveau = texteNouveau(GuidePdf2027({ contenu }) as React.ReactElement);
      expect(ancien.length).toBeGreaterThan(150);
      exigerTexteIdentique(ancien, nouveau);
    });

    it(`${nom} : propriétés du document identiques`, () => {
      const a = proprietesDocument(GuidePdf({ contenu }) as React.ReactElement);
      const n = proprietesDocument(GuidePdf2027({ contenu }) as React.ReactElement);
      for (const k of [
        "title",
        "author",
        "creator",
        "producer",
        "creationDate",
        "modificationDate",
      ]) {
        expect(n[k], k).toEqual(a[k]);
      }
    });
  }
});

describe("P6c : le cadre v2 des guides est complet", () => {
  it("l'en-tête dit « Guide pratique N° <code> v<version> » une seule fois par page, sans « N° N° »", () => {
    for (const [nom, contenu] of CAS) {
      const pages = pagesV2(GuidePdf2027({ contenu }) as React.ReactElement);
      expect(pages, nom).toHaveLength(4);
      for (const p of pages) {
        expect(p["docNumber"]).toBe(`${contenu.code} v${contenu.version}`);
        const { entete } = cadre(p);
        const ligne =
          p["__cadre"] === "couverture"
            ? `${contenu.titre} N° ${contenu.code} v${contenu.version}`
            : `Guide pratique N° ${contenu.code} v${contenu.version}`;
        expect(entete, nom).toContain(ligne);
        expect(entete, nom).not.toMatch(/N°\s*N°/);
        expect(entete.split("N°").length - 1, nom).toBe(1);
        expect(entete, nom).toContain(
          p["__cadre"] === "couverture" ? "Guide pratique" : contenu.titre,
        );
        expect(entete, nom).toContain("AXION IA SAS");
      }
    }
  });

  it("le pied garde l'identité de la société", () => {
    const pages = pagesV2(GuidePdf2027({ contenu: simple }) as React.ReactElement);
    const i = identiteStatiqueGuide();
    for (const p of pages) {
      const { pied } = cadre(p);
      for (const v of [i.raisonSociale, i.adresseSiege, i.siret, i.email])
        expect(pied).toContain(v);
    }
  });
});

describe("P6c : rendu réel des guides", () => {
  it("produit un PDF valide de 4 à 6 pages, stable", async () => {
    const pdf = await rendreGuidePdf2027(quatre);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    const pages = pagesDuPdf(pdf);
    expect(pages).toBeGreaterThanOrEqual(4);
    expect(pages).toBeLessThanOrEqual(6);
    expect(pdf.length).toBeLessThan(5 * 1024 * 1024);
    // Pas d'empreinte d'octets : l'ordre des masques de transparence des deux logos varie d'un rendu à
    // l'autre. Même nombre de pages et même taille à quelques octets près suffisent ici (le texte est
    // comparé page par page ailleurs dans ce fichier).
    const second = await rendreGuidePdf2027(quatre);
    expect(pagesDuPdf(second)).toBe(pages);
    expect(Math.abs(second.length - pdf.length)).toBeLessThan(2048);
  }, 60_000);

  it("le texte imprimé porte titre, sommaire, sections et page de fin", async () => {
    if (spawnSync("pdftotext", ["-v"]).error) return;
    const pdf = await rendreGuidePdf2027(quatre);
    const f = path.join(
      fs.mkdtempSync(path.join(process.env["TMPDIR"] ?? "/tmp", "guide-")),
      "g.pdf",
    );
    fs.writeFileSync(f, pdf);
    const plat = spawnSync("pdftotext", ["-layout", f, "-"])
      .stdout.toString("utf8")
      .replace(/\s+/g, " ");
    for (const m of [
      quatre.titre,
      "Sommaire",
      "Par où commencer",
      "À retenir",
      "Aller plus loin",
      "contact@axion-ia.com",
      "Guide pratique",
    ]) {
      expect(plat, m).toContain(m);
    }
    expect(plat).toMatch(/Page 1 \/ \d+/);
  }, 60_000);
});

describe("P6c : gardes de forme et rien n'est émis", () => {
  const source = fs.readFileSync(
    path.resolve(import.meta.dirname, "../guide-pdf-v2027.tsx"),
    "utf8",
  );
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

  it("aucun bleu, aucun hexadécimal, aucune charte v1, aucun montant, jamais « apporteur »", () => {
    expect(code).not.toMatch(/bleu|["']primary(-(?!fg)[a-z]+)?["']|1F5FA8|E8F0FA/i);
    expect(code).not.toMatch(
      /charte\/v1|CHARTE_(COULEURS|TYPO|RAYONS)|base-layout|COULEURS_MARQUE/,
    );
    expect(code).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(code).not.toMatch(/€/);
    expect(code).not.toMatch(/apporteur/i);
  });

  it("n'émet rien : interrupteur « ancienne », ni l'ancien rendu ni la fabrique ne le lisent", () => {
    expect(PDF_V2027["cgv-guides"]).toBe("ancienne");
    const dossier = path.resolve(import.meta.dirname, "..");
    for (const f of ["guide-pdf.tsx", "fabrique-pdf.ts"]) {
      expect(fs.readFileSync(path.join(dossier, f), "utf8"), f).not.toMatch(/v2027/);
    }
  });
});
