/** La garde O3 est armée : la référence est commitée et couvre les pages témoins à adresse fixe. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Mesure } from "@/server/seo-pilotage/donnees-structurees/garde";

const lire = <T>(f: string): T => JSON.parse(readFileSync(join(process.cwd(), f), "utf8")) as T;

describe("garde O3 armée", () => {
  const liste = lire<{ temoins: { gabarit: string; chemin?: string }[] }>(
    "scripts/seo/temoins-gabarits.json",
  );
  const reference = () => lire<Mesure>("scripts/seo/reference-gabarits.json");

  it("chaque témoin à adresse fixe a sa mesure de référence, lisible et non vide", () => {
    for (const t of liste.temoins.filter((x) => x.chemin)) {
      const m = reference()[t.gabarit];
      expect(m, t.gabarit).toBeDefined();
      expect(m?.illisibles, t.gabarit).toBe(0);
      expect(m?.liens, t.gabarit).toBeGreaterThan(0);
      expect(Object.keys(m?.types ?? {}).length, t.gabarit).toBeGreaterThan(0);
    }
  });

  it.each([
    "blog-article",
    "region",
    "departement",
    "ville",
    "equipe",
    "equipe-fiche",
    "appel",
    "audit",
    "formations",
    "contact",
  ])("la liste des témoins couvre le gabarit %s", (gabarit) => {
    expect(liste.temoins.map((t) => t.gabarit)).toContain(gabarit);
  });
});
