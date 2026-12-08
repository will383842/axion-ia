// Échelle typographique de la page fondateur (décision de Will, 08/12/2026) : mêmes jetons que la
// page Rejoindre (echelle.ts), aucune taille en dur sous 14 px.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { JETONS_TYPO } from "@/components/recrutement/rejoindre/echelle";

const DOSSIER = join(__dirname, "..");
const SOURCES = readdirSync(DOSSIER)
  .filter((f) => f.endsWith(".tsx"))
  .map((f) => ({ f, s: readFileSync(join(DOSSIER, f), "utf8") }));

describe("échelle typographique de la page fondateur", () => {
  it("aucune taille en px codée en dur, ni text-xs / text-sm / text-base / text-2xl", () => {
    for (const { f, s } of SOURCES) {
      expect(s, f).not.toMatch(/text-\[\d+px\]/);
      expect(s, f).not.toMatch(/text-\[clamp\(\d+px/);
      expect(s, f).not.toMatch(/\btext-(xs|sm|base|2xl)\b/);
    }
  });
  it("les boutons font au moins 48 px de haut et la ligne reste à 68ch", () => {
    for (const { f, s } of SOURCES) {
      expect(s, f).not.toMatch(/min-h-11/);
      expect(s, f).not.toMatch(/max-w-\[65ch\]/);
    }
  });
  it("le conteneur pose les jetons et l'interligne 1.6", () => {
    const page = SOURCES.find((x) => x.f === "PageFondateur.tsx")!.s;
    expect(page).toContain("STYLE_TYPO");
    expect(page).toContain("leading-[1.6]");
    expect(JETONS_TYPO["--fs-body"]).toBe("clamp(1.125rem,1.05rem + 0.3vw,1.25rem)");
    expect(JETONS_TYPO["--fs-h1"]).toBe("clamp(2.25rem,5vw,3.5rem)");
    expect(JETONS_TYPO["--fs-h2"]).toBe("clamp(1.625rem,3vw,2.25rem)");
  });
  it("le contenu courant est au corps (T_CORPS), pas en petit corps (correction 2)", () => {
    const attendu: Array<[string, RegExp]> = [
      ["Parcours.tsx", /block \$\{T_CORPS\}`\}>\s*\{e\.fonction/],
      ["CeQueJeRefuse.tsx", /px-4 py-3 \$\{T_CORPS\}/],
      ["QuiEst.tsx", /data-bloc="medias" className=\{`[^`]*\$\{T_CORPS\}/],
      ["CeQueFaitAxion.tsx", /terracotta \$\{T_CORPS\} font-bold/],
      ["PourQui.tsx", /terracotta \$\{T_CORPS\} font-bold/],
    ];
    for (const [f, re] of attendu) {
      expect(SOURCES.find((x) => x.f === f)!.s, f).toMatch(re);
    }
  });
  it("le héros affiche toujours la photo déclarée par le JSON-LD (correction 4)", () => {
    const heros = SOURCES.find((x) => x.f === "HerosFondateur.tsx")!.s;
    expect(heros).not.toContain("photoHeros");
    expect(heros).toContain("const photo = WILLIAMS_PHOTO;");
  });
  it("le titre SEO ancre la personne, pas la marque (correction 1)", async () => {
    const { FONDATEUR_V8 } = await import("@/content/equipe/fondateur-v8");
    expect(FONDATEUR_V8.titreSeo.startsWith("Williams Jullin")).toBe(true);
  });
});
