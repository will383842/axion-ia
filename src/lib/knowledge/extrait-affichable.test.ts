import { describe, expect, it } from "vitest";
import { ALL_KB_FACTS } from "../../../prisma/seeds/content-gen/seed-kb-facts";
import { EXTRAIT_AFFICHABLE_MAX, extraitAffichable } from "./extrait-affichable";

const MAX = EXTRAIT_AFFICHABLE_MAX;
/** Place `fin` juste avant la limite : ce qui suit est coupé. */
const finitALaLimite = (fin: string): string => `${"a".repeat(MAX - fin.length - 1)} ${fin}`;

describe("extraitAffichable", () => {
  it("extrait court : inchangé, jusqu'à la longueur maximale comprise", () => {
    for (const t of ["", "Deux phrases. Entières.", "a".repeat(MAX)]) {
      expect(extraitAffichable(t)).toBe(t);
    }
  });

  it("extrait long : coupé à la fin d'un mot, suivi de « … »", () => {
    const vu = extraitAffichable("Une phrase entière. ".repeat(20));
    expect(vu).toMatch(/(?:Une|phrase|entière)…$/);
    expect(vu.length).toBeLessThanOrEqual(MAX);
  });

  it("un mot qui finit juste à la limite est gardé, un mot qui la dépasse est retiré", () => {
    const debut = "a".repeat(MAX - 5);
    expect(extraitAffichable(`${debut} mot suite`)).toBe(`${debut} mot…`);
    expect(extraitAffichable(`${debut} mots suite`)).toBe(`${debut}…`);
  });

  // L'import n'ajoute jamais « … » à un extrait (`factText.slice(0, 300)`) : ces points viennent de l'auteur.
  it.each([
    "Le taux est de 47\u00a0%…",
    "Le taux est de 47 %…",
    "Le marché atteindra 15,7 milliards…",
    "Une phrase complète.…",
    "La gouvernance des données...",
  ])("extrait court fini par des points de suspension : rendu tel quel (%s)", (t) => {
    expect(extraitAffichable(t)).toBe(t);
  });

  it("seuls les points de suspension dépassent la limite : aucun mot retiré", () => {
    const base = `${"a".repeat(MAX - 6)} fini`;
    expect(base).toHaveLength(MAX - 1);
    expect(extraitAffichable(`${base}...`)).toBe(`${base}…`);
  });

  it("un nombre n'est jamais montré sans sa suite", () => {
    // Textes longs : seule la coupe à la longueur maximale retire des mots.
    const nombre = finitALaLimite("L'IA pourrait ajouter 2 600 milli");
    expect(extraitAffichable(`${nombre}ards de dollars`)).toMatch(/ L'IA pourrait ajouter…$/);
    const annee = finitALaLimite("Le règlement est entré en vigueur en 2024 dan");
    expect(extraitAffichable(`${annee}s toute l'Union`)).toMatch(/ entré en vigueur en 2024…$/);
  });

  it("parenthèse laissée ouverte par la coupe : arrêt juste avant elle", () => {
    const t = finitALaLimite("Le tri baisse la charge (source : étude men");
    expect(extraitAffichable(`${t}ée en 2025) partout`)).toMatch(/ Le tri baisse la charge…$/);
  });

  it("guillemet laissé ouvert par la coupe : arrêt juste avant lui", () => {
    const t = finitALaLimite("Le guide parle de «\u00a0gestion des ris");
    expect(extraitAffichable(`${t}ques\u00a0» partout`)).toMatch(/ Le guide parle de…$/);
  });

  it("parenthèse et guillemet refermés avant la coupe : gardés", () => {
    const t = finitALaLimite("Un tri (rapide) et «\u00a0sûr\u00a0» pour tou");
    expect(extraitAffichable(`${t}s partout`)).toMatch(
      / Un tri \(rapide\) et «\u00a0sûr\u00a0» pour…$/,
    );
  });

  it("ouvrante trop près du début : texte gardé tel que coupé", () => {
    const vu = extraitAffichable(`Le tri (${"mot ".repeat(80)})`);
    expect(vu).toMatch(/^Le tri \(mot .* mot…$/);
    expect(vu.length).toBeGreaterThan(MAX - 5);
  });

  it("extrait sans espace : longueur bornée, sans caractère cassé", () => {
    expect(extraitAffichable("a".repeat(MAX * 2))).toBe(`${"a".repeat(MAX - 1)}…`);
    expect(extraitAffichable("prat…")).toBe("prat…");
  });

  it("extraits réellement importés : dernier mot entier, rien d'ajouté", () => {
    for (const f of ALL_KB_FACTS) {
      const vu = extraitAffichable(f.text.slice(0, 300));
      if (f.text.length <= MAX) {
        expect(vu, f.id).toBe(f.text);
        continue;
      }
      expect(vu.endsWith("…"), f.id).toBe(true);
      expect(vu.length, f.id).toBeLessThanOrEqual(MAX);
      const texte = vu.slice(0, -1);
      expect(f.text.startsWith(texte), f.id).toBe(true);
      expect(f.text.charAt(texte.length), f.id).not.toMatch(/[\p{L}\d]/u);
    }
  });
});
