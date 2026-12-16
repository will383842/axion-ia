import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const lire = (p: string) => readFileSync(p, "utf8");

describe("CLS des boutons de hero : la place est réservée", () => {
  it("ServiceHero empile les boutons en colonne sur mobile (audit, formations)", () => {
    const s = lire("src/components/sections/ServiceHero.tsx");
    expect(s).toMatch(/flex flex-col items-start gap-4 sm:flex-row sm:flex-wrap/);
  });
  it("le hero de l'accueil réserve deux lignes au bouton « Journée IA » sur mobile", () => {
    expect(lire("src/app/[locale]/page.tsx")).toContain("max-sm:min-h-[4.5rem]");
  });
  it("/appel réserve la hauteur du paragraphe du Diagnostic sur mobile", () => {
    expect(lire("src/app/[locale]/appel/page.tsx")).toContain("max-sm:min-h-[9.25rem]");
  });
});
