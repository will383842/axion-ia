import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { OFFRES, OFFRE_VALUES, getOffre, isOffre } from "@/lib/reviews/offres";
import { SERVICE_LINE_VALUES } from "@/lib/reviews/service-lines";

const sql = readFileSync(
  "prisma/migrations/20261206130000_avis_collaborateurs_invitations/migration.sql",
  "utf8",
);

function valeursCheck(contrainte: string): string[] {
  const m = sql.match(new RegExp(`CONSTRAINT "${contrainte}"[^;]*?IN \\(([^)]*)\\)`, "s"));
  expect(m, `CHECK ${contrainte} introuvable`).not.toBeNull();
  return [...m![1]!.matchAll(/'([a-z_]+)'/g)].map((x) => x[1]!);
}

describe("offres notées", () => {
  it("7 offres, identiques au CHECK SQL de customer_reviews.offre", () => {
    expect(OFFRES).toHaveLength(7);
    expect([...OFFRE_VALUES].sort()).toEqual(valeursCheck("customer_reviews_offre_check").sort());
  });
  it("chaque offre a un libellé, un chemin absolu et une correspondance ServiceSector valide ou nulle", () => {
    for (const o of OFFRES) {
      expect(o.libelle.length).toBeGreaterThan(2);
      expect(o.chemin.startsWith("/")).toBe(true);
      if (o.serviceSector !== null) expect(SERVICE_LINE_VALUES).toContain(o.serviceSector);
    }
  });
  it("transformation s'affiche sur la page Mise en place", () => {
    expect(getOffre("transformation")?.chemin).toBe("/implementation");
    expect(getOffre("transformation")?.libelle).toBe("Transformation de l'entreprise grâce à l'IA");
  });
  it("forme avec article : elle suit « pour » dans une phrase et reprend le libellé", () => {
    for (const o of OFFRES) {
      expect(o.avecArticle).toMatch(/^(la |le |l')/);
      const nom = o.avecArticle.replace(/^(la |le |l')/, "");
      expect(nom.toLowerCase()).toBe(o.libelle.toLowerCase());
    }
    expect(getOffre("journee_ia")?.avecArticle).toBe("la Journée IA");
    expect(getOffre("implementation")?.avecArticle).toBe("la mise en place de l'IA");
  });
  it("isOffre / getOffre", () => {
    expect(isOffre("journee_ia")).toBe(true);
    expect(isOffre("autre")).toBe(false);
    expect(getOffre(null)).toBeUndefined();
  });
  it("pas de mot interdit dans les libellés publics", () => {
    const texte = OFFRES.map((o) => o.libelle).join(" ");
    expect(texte).not.toMatch(/Grenoble|Qualiopi|OPCO|apporteur/i);
  });
});
