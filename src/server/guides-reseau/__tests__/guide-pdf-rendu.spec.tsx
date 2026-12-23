// @vitest-environment node
// G3 — rendu RÉEL (@react-pdf) : un PDF valide, reproductible, sans image, borné en pages.
import { describe, it, expect } from "vitest";
import { rendreGuidePdf } from "../guide-pdf";
import { pagesDuPdf, empreinteTexte, validerContenu, type ContenuGuide } from "../fabrique-pdf";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sousTitreCouverture, LIEN_CONTACT } from "../guide-pdf";

const contenu: ContenuGuide = {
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

describe("rendu du guide", () => {
  it("produit un PDF valide, en quelques pages, sans image", async () => {
    const pdf = await rendreGuidePdf(contenu);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    const pages = pagesDuPdf(pdf);
    // couverture + sommaire + contenu + fin
    expect(pages).toBeGreaterThanOrEqual(4);
    expect(pages).toBeLessThanOrEqual(6);
    // seule image permise : le logo de la marque (une seule)
    expect((pdf.toString("latin1").match(/\/Subtype\s*\/Image/g) ?? []).length).toBeLessThanOrEqual(
      2,
    );
    expect(pdf.length).toBeLessThan(5 * 1024 * 1024);
  }, 30_000);
  it("le texte le plus long permis tient dans 30 pages", async () => {
    const sections = Array.from({ length: 20 }, (_, i) => ({
      titre: `Partie ${i + 1}`,
      paragraphes: Array(15).fill("mot ".repeat(Math.floor(1500 / 4) - 1).trim()),
      puces: [],
    }));
    const max: ContenuGuide = { ...contenu, sections };
    // Le total de 40 000 caractères coupe avant : on rend ce qui est ACCEPTÉ, au plus près de la borne.
    const accepte: ContenuGuide = { ...contenu, sections: [] };
    let total = 0;
    for (const s of max.sections) {
      const t = s.paragraphes.reduce((n, p) => n + p.length, 0) + s.titre.length;
      if (total + t > 39_000) break;
      accepte.sections.push(s);
      total += t;
    }
    expect(validerContenu({ ...accepte, sha256Texte: empreinteTexte(accepte) }).ok).toBe(true);
    expect(pagesDuPdf(await rendreGuidePdf(accepte))).toBeLessThanOrEqual(30);
  }, 60_000);
  it("reproductible : même texte, même PDF (date de création fixe)", async () => {
    const h = async () =>
      createHash("sha256")
        .update(await rendreGuidePdf(contenu))
        .digest("hex");
    expect(await h()).toBe(await h());
  }, 30_000);

  const quatre: ContenuGuide = {
    ...contenu,
    titre: "Mieux piloter son activité avec l'IA",
    sections: ["Pourquoi", "Comment", "Par où commencer", "Les pièges"].map((titre) => ({
      titre,
      paragraphes: ["Un paragraphe de contenu. ".repeat(12).trim(), "Un second paragraphe."],
      puces: ["Premier point à retenir", "Second point à retenir"],
    })),
  };
  const texte = (pdf: Buffer): string | null => {
    const f = join(mkdtempSync(join(tmpdir(), "guide-")), "g.pdf");
    writeFileSync(f, pdf);
    if (spawnSync("pdftotext", ["-v"]).error) return null;
    return execFileSync("pdftotext", ["-layout", f, "-"]).toString("utf8");
  };
  it("guide de 4 sections : couverture, sommaire et page de fin présents", async () => {
    const pdf = await rendreGuidePdf(quatre);
    expect(pdf.length).toBeGreaterThan(5_000);
    expect(pagesDuPdf(pdf)).toBeGreaterThanOrEqual(4);
    expect(pdf.toString("latin1")).toContain(LIEN_CONTACT);
    const brut = texte(pdf);
    if (brut === null) return;
    const t = brut.replace(/\s+/g, " "); // pdftotext absent : contrôle de texte ignoré
    expect(t.toLowerCase()).toContain("guide pratique");
    expect(t).toContain("Mieux piloter son activité avec l'IA");
    expect(t).toContain("Sommaire");
    expect(t.toLowerCase()).toContain("à retenir");
    expect(t).toContain("Aller plus loin");
    expect(t).not.toMatch(/Grenoble|généré par|garanti/i);
    expect(t).not.toMatch(/€|\/reserver/);
  }, 30_000);
  it("sous-titre coupé au mot", () => {
    const long = {
      ...contenu,
      sections: [{ ...contenu.sections[0]!, paragraphes: ["mot ".repeat(80)] }],
    };
    const st = sousTitreCouverture(long);
    expect(st.length).toBeLessThanOrEqual(152);
    expect(st.endsWith("mot…")).toBe(true);
  });
});
