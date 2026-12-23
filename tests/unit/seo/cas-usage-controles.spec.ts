/** SEO-CAS-USAGE : /ce-que-l-ia-fait est mesurée, témoin des contrôles, et canonique vers elle-même. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { typePageDepuisChemin } from "@/server/seo-pilotage/donnees/types-page";
import { TEMOINS } from "@/server/seo-pilotage/donnees-structurees/temoins";
import { metaCasUsageHub2027 } from "@/app/[locale]/ce-que-l-ia-fait/_v2027/meta-2027";

describe("ce que l'IA fait : contrôles SEO", () => {
  it("type de page « offre », pour le hub et les cas", () => {
    expect(typePageDepuisChemin("/fr/ce-que-l-ia-fait")).toBe("offre");
    expect(typePageDepuisChemin("/fr/ce-que-l-ia-fait/trier-les-e-mails")).toBe("offre");
  });

  it("page témoin du validateur JSON-LD et de la garde de CI", () => {
    expect(TEMOINS.map((t) => t.chemin)).toContain("/fr/ce-que-l-ia-fait");
    const garde = JSON.parse(
      readFileSync(join(process.cwd(), "scripts/seo/temoins-gabarits.json"), "utf8"),
    ) as { temoins: Array<{ gabarit: string; depuis?: string; motif?: string }> };
    const t = garde.temoins.find((x) => x.gabarit === "cas-usage");
    expect(t?.depuis).toBe("/fr/ce-que-l-ia-fait");
    expect(new RegExp(t!.motif!).test("/fr/ce-que-l-ia-fait/trier-les-e-mails")).toBe(true);
  });

  it("canonique vers elle-même, sans renvoi vers /cas-concrets", async () => {
    const meta = await metaCasUsageHub2027();
    expect(String(meta.alternates?.canonical)).toMatch(/\/fr\/ce-que-l-ia-fait$/);
  });
});
