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
  it("le hero de l'accueil réserve la hauteur du texte et deux lignes au bouton « Journée IA »", () => {
    const s = lire("src/app/[locale]/page.tsx");
    expect(s).toContain("max-[429px]:min-h-[5.4375rem]");
    expect(s).toContain(
      "min-h-[39.4rem] min-[390px]:min-h-[34.9rem] min-[412px]:min-h-[32.8rem] sm:min-h-0",
    );
    expect(s).not.toContain("max-sm:min-h-[4.5rem]");
  });
  it("/appel réserve la hauteur du bloc titre et de la carte du Diagnostic sous 640 px", () => {
    const s = lire("src/app/[locale]/appel/page.tsx");
    expect(s).toContain("min-h-[14.25rem]");
    expect(s).toContain("min-h-[46.4rem]");
    expect(s).toContain("max-[429px]:min-h-[3.8125rem]");
  });
  it("/appel ne porte plus de réserve devinée sur le paragraphe du Diagnostic", () => {
    expect(lire("src/app/[locale]/appel/page.tsx")).not.toContain("9.25rem");
  });
});
