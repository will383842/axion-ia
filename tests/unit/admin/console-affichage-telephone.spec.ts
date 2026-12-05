// Garde de non-régression : affichage de la console sur téléphone (320/375/768).
// Mesuré par Playwright sur harnais (CSS réel compilé) : avant correctif, la page
// débordait (scrollWidth 701 pour 320/375) ; après, aucun défilement horizontal.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const lire = (p: string): string => readFileSync(p, "utf8");

describe("console : affichage téléphone", () => {
  it("les barres de filtres ne dépassent jamais leur parent", () => {
    expect(lire("src/app/admin.css")).toMatch(
      /\.admin-filter-tabs\s*\{[^}]*max-width:\s*100%;[^}]*min-width:\s*0;/,
    );
  });
  it("le bloc webhook des rebonds est en une colonne repliable", () => {
    const s = lire(
      "src/app/[locale]/(admin)/[adminPrefix]/emails-envoyes/_components/EtatWebhookRebonds.tsx",
    );
    expect(s).toContain("!grid-cols-[minmax(0,1fr)]");
    expect(s).toContain("break-words");
  });
  it("le titre des relevés passe à la ligne", () => {
    expect(
      lire("src/app/[locale]/(admin)/[adminPrefix]/apporteurs/releves/[periode]/page.tsx"),
    ).toContain("titreSurPlusieursLignes");
  });
  it("le pied légal du tunnel garde 24 px au moins sur bureau", () => {
    const s = lire("src/components/recrutement/TunnelFacebookShell.tsx");
    expect(s).not.toContain("sm:min-h-0");
    expect(s).toContain("sm:min-h-6");
  });
});
