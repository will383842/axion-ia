import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const cfg = readFileSync("next.config.ts", "utf8");

describe("aperçu signé d'une fiche : configuration", () => {
  it("réécrit ?apercu= vers la route dynamique, sans toucher à la page publique", () => {
    expect(cfg).toMatch(/beforeFiles[\s\S]{0,300}\/fr\/equipe\/:slug[\s\S]{0,200}key: "apercu"/);
    expect(cfg).toContain('destination: "/fr/equipe/:slug/apercu"');
  });
  it("pose no-store et noindex sur cette adresse seulement", () => {
    expect(cfg).toMatch(
      /source: "\/fr\/equipe\/:slug",\s*has: \[\{ type: "query", key: "apercu" \}\],\s*headers: \[\s*\{ key: "Cache-Control", value: "private, no-store, max-age=0" \},\s*\{ key: "X-Robots-Tag", value: "noindex, nofollow" \}/,
    );
  });
});
