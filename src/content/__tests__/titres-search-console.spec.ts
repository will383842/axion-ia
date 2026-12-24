/**
 * Passe « Search Console » du 28/11/2026 : titres et descriptions des pages bien placées mais
 * peu cliquées. Titre < 60 caractères, marque « Axion IA » en fin ; description de 150 à 160.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { WILLIAMS_META_DESCRIPTION, WILLIAMS_TITRE_SEO } from "@/content/equipe/williams";
import { REGIONS } from "@/content/regions";
import { titreRegion } from "@/content/villes/journee-ia-locale";
import { detecterInterdits } from "@/lib/contenu/interdits-publication";

const lire = (p: string) => readFileSync(p, "utf8");

describe("titres Search Console", () => {
  it("Williams : titre court, marque en fin, description 150-160", () => {
    expect(WILLIAMS_TITRE_SEO.length).toBeLessThan(60);
    expect(WILLIAMS_TITRE_SEO.endsWith("Axion-IA.com")).toBe(true);
    expect(WILLIAMS_META_DESCRIPTION.length).toBeGreaterThanOrEqual(150);
    expect(WILLIAMS_META_DESCRIPTION.length).toBeLessThanOrEqual(155);
  });

  it("Auvergne-Rhône-Alpes : le titre porte « Formation IA » et la marque « Axion-IA.com »", () => {
    const r = REGIONS.find((x) => x.slug === "auvergne-rhone-alpes")!;
    const t = titreRegion(r);
    expect(t).toContain("Formation IA");
    // « , chez vous » ne tient plus avec la marque complète (« Axion-IA.com », +4 signes) : le
    // titre le plus long de la chaîne qui tient dans 60 signes remplace l'ancien.
    expect(t.endsWith("Axion-IA.com")).toBe(true);
    expect(t.length).toBeLessThanOrEqual(60);
  });

  it("a-propos et devenir-commercial-ia : titre < 60, description 150-158 (limite servie), sans interdit", () => {
    const apropos = lire("src/app/[locale]/a-propos/page.tsx");
    const t1 = /TITRE_FR = "(Qui est Axion-IA\.com \?[^"]+)"/.exec(apropos)![1]!;
    const d1 = /`(Axion-IA\.com est une entreprise française fondée par[^`]+)`/
      .exec(apropos)![1]!
      .replace("${FOUNDER.fullName}", "Williams Jullin");
    const devenir = lire("src/app/[locale]/devenir-commercial-ia/page.tsx");
    // Un seul titre pour les deux branches (montant publié ou non) : lot 1b, « Rejoindre
    // l'équipe Axion-IA.com » (plus de « commercial indépendant » ni d'« apporteur » au titre).
    const t2 = /const TITRE_META = "([^"]+)"/.exec(devenir)![1]!;
    expect(t2).toBe("Rejoindre l'équipe Axion-IA.com");
    expect(devenir.match(/title: TITRE_META/g)).toHaveLength(2);
    const d2 = /"(Devenez commercial IA indépendant : présentez la Journée IA[^"]+)"/.exec(
      devenir,
    )![1]!;
    for (const t of [t1, t2]) {
      expect(t.length).toBeLessThanOrEqual(60);
      expect(t).toContain("Axion-IA");
    }
    // /a-propos est la page de la marque : la marque est en tête (exception assumée).
    expect(t2.endsWith("Axion-IA.com")).toBe(true);
    for (const d of [d1, d2]) {
      expect(d.length).toBeGreaterThanOrEqual(150);
      expect(d.length).toBeLessThanOrEqual(158);
    }
    for (const x of [t1, d1, t2, d2]) {
      expect(detecterInterdits(x, { actualite: false, financementPublicAutorise: false })).toEqual(
        [],
      );
    }
  });
});
