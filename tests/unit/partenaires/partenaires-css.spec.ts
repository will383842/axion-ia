import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";

const css = readFileSync(
  resolve(__dirname, "../../../public/refonte/pages/partenaires.css"),
  "utf8",
);

/** Dérogations voulues par Will le 20/12, commentées en tête de la feuille. */
const DEROGATIONS = ["#b0174a", "#8f1239", "#dbeffb", "#b5dcf3", "#0f5c8a", "#3f4a52", "#fff"];

describe("partenaires.css", () => {
  it("reste petit (8 Ko brut ; la fiche visait 6 Ko, écart noté dans la PR)", () => {
    expect(Buffer.byteLength(css, "utf8")).toBeLessThan(8192);
    expect(gzipSync(css).length).toBeLessThan(3000);
  });

  it("tout hexadécimal est une dérogation listée", () => {
    const trouves = new Set(
      (css.match(/#[0-9a-fA-F]{3,8}\b(?![-\w])/g) ?? []).map((h) => h.toLowerCase()),
    );
    // les sélecteurs d'identifiant (#pa-ferme) ne sont pas des couleurs
    const couleurs = [...trouves].filter((h) => /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/.test(h));
    for (const h of couleurs) expect(DEROGATIONS, h).toContain(h);
    for (const d of DEROGATIONS) expect(couleurs, d).toContain(d);
  });

  it("bouton : plus fort que `[data-gabarit] a` et que son survol, sinon texte bleu sur brique", () => {
    expect(css).toMatch(/\.p27 a\.pa-btn,\.p27 a\.pa-btn:hover[^{]*\{color:#fff\}/);
    expect(css).toContain(".p27 a.pa-btn.contour,.p27 a.pa-btn.contour:hover{color:#8f1239}");
  });

  it("téléphone : les titres d'encart gardent leur taille, contre les 16 px de blog.css", () => {
    const tel = css.split("\n").find((l) => l.startsWith("@media(max-width:767px)")) ?? "";
    for (const [sel, taille] of [
      [".pa-t", "1.375rem"],
      [".pa-fin .pa-t", "clamp(1.75rem,1.2rem + 2vw,2.5rem)"],
      [".sy-t", "clamp(1.5rem,1.1rem + 1.4vw,2rem)"],
    ] as const)
      expect(tel).toContain(`.p27 .bgp ${sel}{font-size:${taille}!important}`);
  });

  it("aucun @import ni url( externe", () => {
    expect(css).not.toMatch(/@import/);
    expect(css).not.toMatch(/url\(/);
  });

  it("repli sans animations liées au défilement, et barre sous 1000 px", () => {
    expect(css).toContain("@supports (animation-timeline:view())");
    expect(css).toContain("@supports not (animation-timeline:view())");
    expect(css).toContain("@media(max-width:999px)");
    expect(css).toContain("body:has(#pa-ferme:not(:checked))");
    expect(css).not.toContain("body:has(.pa-barre)");
  });

  it("aucune colonne collante : ni .pa-zone, ni .pa-apres, ni .pa-rail, ni .bl-a-grid:has", () => {
    for (const mort of [".pa-zone", ".pa-apres", ".pa-rail", "bl-a-grid:has", "position:sticky"])
      expect(css, mort).not.toContain(mort);
  });

  it("aucune règle sur une classe bl-* autre que bl-a-grid, bl-a-main, bl-pn", () => {
    const classes = new Set(css.match(/\.bl-[a-z0-9-]+/g) ?? []);
    for (const c of classes) expect(["bl-a-grid", "bl-a-main", "bl-pn"], c).toContain(c.slice(1));
  });
});
