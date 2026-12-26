import { describe, expect, it } from "vitest";
import { LONGUEUR_RETIREE, PHRASES, SLOGAN, SLUGS, empreintePlan, retirer } from "../plan";

const corps = (phrase: string) => `<p>${phrase}</p><h2>Vos missions</h2><p>Un cabinet.</p>`;

describe("retrait de l'ancien slogan : plan", () => {
  it("porte les 10 offres, chacune avec sa phrase avant et après", () => {
    expect(SLUGS).toHaveLength(10);
    expect(new Set(SLUGS).size).toBe(10);
    for (const p of PHRASES) {
      expect(p.avant).toContain(SLOGAN);
      expect(p.apres).toBe(p.avant.replace(" IA opérationnel", ""));
    }
  });

  it.each(PHRASES.map((p) => [p.slug, p] as const))(
    "%s : retire deux mots, rien d'autre",
    (slug, p) => {
      const r = retirer(corps(p.avant), slug);
      expect(r).toEqual({ etat: "a-ecrire", apres: corps(p.apres) });
      expect(corps(p.apres).length).toBe(corps(p.avant).length - LONGUEUR_RETIREE);
      expect(corps(p.apres)).toContain("Un cabinet.");
    },
  );

  const p = PHRASES[0]!;

  it("déjà fait", () => {
    expect(retirer(corps(p.apres), p.slug).etat).toBe("deja-fait");
  });

  it.each([
    ["aucune occurrence, phrase absente", "<p>Autre texte.</p>"],
    ["deux occurrences", corps(p.avant) + `<p>${SLOGAN}</p>`],
    ["phrase inattendue", corps("Nous sommes un cabinet IA opérationnel.")],
    ["phrase avant et après présentes", corps(p.avant) + corps(p.apres)],
    ["phrase après en double", corps(p.apres) + corps(p.apres)],
    ["apostrophe ou accent codé autrement", corps(p.avant.replace("é", "&eacute;"))],
  ])("refus : %s", (_nom, body) => {
    const r = retirer(body, p.slug);
    expect(r.etat).toBe("refus");
    expect(r.etat === "refus" && r.motif.length).toBeTruthy();
  });

  it("refus d'un slug hors liste", () => {
    expect(retirer(corps(p.avant), "autre-offre").etat).toBe("refus");
  });

  it("l'empreinte ne dépend pas de l'ordre et bouge avec chaque donnée", () => {
    const l = (n: number) => ({
      id: `id${n}`,
      slug: `s${n}`,
      avant: "a",
      apres: "b",
      updatedAt: new Date("2026-08-13T10:00:00.123Z"),
    });
    const base = empreintePlan([l(1), l(2)]);
    expect(base).toMatch(/^[0-9a-f]{64}$/);
    expect(empreintePlan([l(2), l(1)])).toBe(base);
    for (const autre of [
      { ...l(2), id: "x" },
      { ...l(2), avant: "a2" },
      { ...l(2), apres: "b2" },
      { ...l(2), updatedAt: new Date("2026-08-13T10:00:00.124Z") },
    ])
      expect(empreintePlan([l(1), autre])).not.toBe(base);
  });
});
