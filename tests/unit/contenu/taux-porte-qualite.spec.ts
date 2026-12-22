import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compterMotifs, urlLectureSeule } from "../../../scripts/contenu/taux-porte-qualite";

const log = (jobId: string, motifs: string, mode = "log seul") => ({
  jobId,
  message: `Complétude insuffisante (${mode}): ${motifs}`,
});

describe("taux-porte-qualite", () => {
  it("compte par motif, regroupe les décomptes, ignore les entrées bloquées", () => {
    const r = compterMotifs([
      log("a", "FAQ valide insuffisante (2/4) ; citation expert absente ou < 15 mots"),
      log("a", "FAQ valide insuffisante (0/4)"),
      log("b", "FAQ valide insuffisante (3/4)"),
      log("c", "FAQ valide insuffisante (1/4)", "BLOQUÉ"),
    ]);
    expect(r).toEqual({
      entrees: 3,
      articles: 2,
      motifs: [
        { motif: "FAQ valide insuffisante (sur 4)", entrees: 3, articles: 2 },
        { motif: "citation expert absente ou < 15 mots", entrees: 1, articles: 1 },
      ],
    });
  });

  it("lecture seule : session PostgreSQL et code", () => {
    expect(urlLectureSeule("postgresql://u:p@h:5432/b?schema=public")).toContain(
      "default_transaction_read_only%3Don",
    );
    const code = readFileSync("scripts/contenu/taux-porte-qualite.ts", "utf8");
    expect(code).not.toMatch(/\.(create|update|upsert|delete)(Many)?\(|\$execute/);
  });
});
