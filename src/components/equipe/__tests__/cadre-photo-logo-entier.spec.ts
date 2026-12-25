// Le logo incrusté en bas à droite des photos -l2 (4/5) ne doit jamais être rogné par le cadre.
import { describe, expect, it } from "vitest";

import { adressePhoto, logoPourLargeur } from "@/lib/equipe/photo-adresse";
import { CSS_FICHE_V4_AJOUTS } from "../fiche-v4-ajouts-css";

const e = { slug: "camille", accord: "f" as const, jeton: "abcdef0123456789" };

/** Valeur numérique d'un rapport « a/b ». */
const rapport = (r: string) => {
  const [a, b] = r.split("/").map(Number) as [number, number];
  return a / b;
};

describe("cadre de la photo en haut de fiche", () => {
  const regles = [...CSS_FICHE_V4_AJOUTS.matchAll(/\.fv4 \.arche\.plein\{([^}]*)\}/g)].map(
    (m) => m[1] as string,
  );

  it("chaque rapport posé sur le cadre est celui de la photo (4/5), ou l'image est ancrée en bas", () => {
    const rapports = regles.flatMap((r) =>
      [...r.matchAll(/aspect-ratio:([0-9/]+)/g)].map((m) => m[1] as string),
    );
    expect(rapports.length).toBeGreaterThan(0);
    const ancreBas = /\.fv4 \.arche\.plein img\{object-position:50% 100%\}/.test(
      CSS_FICHE_V4_AJOUTS,
    );
    for (const r of rapports) {
      expect(rapport(r) === 0.8 || ancreBas, `rapport ${r}`).toBe(true);
    }
  });

  it("aucun ancrage en haut ne revient sur l'image du cadre", () => {
    expect(CSS_FICHE_V4_AJOUTS).not.toMatch(/\.fv4 \.arche\.plein img\{object-position:50% 0\}/);
    expect(CSS_FICHE_V4_AJOUTS).not.toContain(".arche.plein{height:auto;aspect-ratio:9/10}");
  });
});

describe("vignette carrée 256 : jamais de logo", () => {
  it("l'interrupteur allumé n'ajoute le logo qu'aux grandes variantes 4/5", () => {
    expect(logoPourLargeur(1024, true)).toBe(true);
    expect(logoPourLargeur(640, true)).toBe(true);
    expect(logoPourLargeur(256, true)).toBe(false);
    expect(adressePhoto(e, 1024, "webp", true)).toContain("-l2-1024.webp");
    expect(adressePhoto(e, 256, "webp", true)).not.toContain("l2");
    expect(adressePhoto(e, 256, "avif", true)).toMatch(/-abcdef01-256\.avif$/);
  });
});
