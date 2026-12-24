import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { montantUsd } from "../montant-usd";

describe("montantUsd", () => {
  it.each([
    [0, undefined, "0,00 $"],
    [2.5, undefined, "2,50 $"],
    [0.0123, 4, "0,0123 $"],
    [1234.5, undefined, "1 234,50 $"],
  ])("%s (%s décimales) → %s", (n, d, attendu) => {
    expect(montantUsd(n, d).replace(/[\u00a0\u202f]/g, " ")).toBe(attendu);
  });
});

describe("écrans de génération de contenu", () => {
  it("aucun montant écrit à l'anglaise (« $0.00 »)", () => {
    const racine = path.join(process.cwd(), "src/app/[locale]/(admin)/[adminPrefix]/content-gen");
    const fautifs = readdirSync(racine, { recursive: true, encoding: "utf8" })
      .filter((f) => /\.tsx?$/.test(f) && !f.includes("__tests__"))
      .filter((f) =>
        /\$\$\{|["`~]\$\d|toFixed\(\d\)\} (\$|USD)/.test(
          readFileSync(path.join(racine, f), "utf8"),
        ),
      );
    expect(fautifs).toEqual([]);
  });
});
