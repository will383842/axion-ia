/**
 * Lot L7 — la notice de confidentialité dit vrai sur les échanges par e-mail :
 * texte entier gardé chiffré, revue au plus tard 3 ans après le dernier échange,
 * AUCUNE suppression automatique promise (règle de Will ; voir aussi
 * `une-duree-annoncee-a-sa-purge.spec.ts`).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { LEGAL_PAGES } from "../legal";

const ANCRE = "echanges-par-e-mail";

function section(locale: "fr" | "en") {
  return LEGAL_PAGES.find((p) => p.slug === "politique-confidentialite")?.[locale].sections.find(
    (s) => s.anchor === ANCRE,
  );
}

describe("la notice dit vrai sur les échanges par e-mail", () => {
  it("la rubrique existe en FR et en EN, avant « Vos droits »", () => {
    for (const l of ["fr", "en"] as const) {
      const page = LEGAL_PAGES.find((p) => p.slug === "politique-confidentialite")![l];
      const i = page.sections.findIndex((s) => s.anchor === ANCRE);
      expect(i).toBeGreaterThan(-1);
      expect(page.sections[i + 1]?.title).toBe(l === "fr" ? "Vos droits" : "Your rights");
    }
  });

  it("dit revue à 3 ans, chiffré, et ne promet aucune suppression automatique", () => {
    const fr = section("fr")!.body;
    expect(fr).toContain("revue au plus tard 3 ans après le dernier échange");
    expect(fr).toContain("chiffré");
    expect(fr).toContain("rien n'est supprimé automatiquement");
    expect(fr).not.toMatch(/supprimé[es]? (au bout|après) de? ?\d/i);
    const en = section("en")!.body;
    expect(en).toContain("review at the latest 3 years");
    expect(en).toContain("nothing is deleted automatically");
  });

  it("n'écrit jamais « Axion-IA » seul comme titre ni « depuis 2023 »", () => {
    for (const l of ["fr", "en"] as const) {
      expect(section(l)!.title).toContain("Axion-IA.com");
      expect(section(l)!.body).not.toMatch(/depuis 2023|since 2023/i);
    }
  });

  it("le code ne purge rien : la revue est un signalement en lecture seule", () => {
    const src = readFileSync(
      join(process.cwd(), "src/server/rgpd/revue-echanges-trois-ans.ts"),
      "utf8",
    ).replace(/^\s*\/\/.*$/gm, "");
    expect(src).not.toMatch(/\.(delete|deleteMany|update|updateMany|upsert)\(/);
  });
});
