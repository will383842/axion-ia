import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const lire = (p: string) => readFileSync(p, "utf8");

describe("CLS des boutons de hero : la place est réservée", () => {
  it("ServiceHero empile les boutons en colonne pleine largeur sous 640 px (charte)", () => {
    const s = lire("src/components/sections/ServiceHero.tsx");
    expect(s).toContain("flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center");
    // items-start rétrécirait les boutons à leur texte : la charte les veut pleine largeur.
    expect(s).not.toMatch(/flex-col items-start/);
  });
  it("le hero de l'accueil réserve deux lignes au bouton « Journée IA », là où il passe à la ligne", () => {
    const s = lire("src/app/[locale]/page.tsx");
    expect(s).toContain("max-[389px]:min-h-[4.6875rem]");
    expect(s).not.toContain("max-sm:min-h-[4.5rem]");
  });
  it("/appel ne porte plus de réserve devinée sur le paragraphe du Diagnostic", () => {
    expect(lire("src/app/[locale]/appel/page.tsx")).not.toContain("9.25rem");
  });
});
