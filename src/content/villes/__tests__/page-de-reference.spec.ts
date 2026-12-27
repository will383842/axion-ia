/** La page de référence d'une ville : la page service × ville, et les liens qui y mènent. */
import { describe, expect, it } from "vitest";

import { VILLES_PUBLIABLES_CAP } from "@/generated/villes-publiables";
import { VILLES_CORE } from "@/content/villes/core";
import { aPageDeReference, liensReference } from "@/content/villes/page-de-reference";

const ville = (slug: string) => VILLES_CORE.find((v) => v.slug === slug)!;

describe("page de référence d'une ville", () => {
  it("Lyon : cinq liens, la formation en premier", () => {
    expect(liensReference(ville("lyon"))).toEqual([
      { href: "/formations/par-ville/lyon", ancre: "Formation IA en entreprise à Lyon" },
      { href: "/audit/par-ville/lyon", ancre: "Audit IA à Lyon" },
      { href: "/implementation/par-ville/lyon", ancre: "Implémentation IA à Lyon" },
      { href: "/un-a-un/par-ville/lyon", ancre: "Accompagnement IA du dirigeant à Lyon" },
      { href: "/sites-web-augmentes/par-ville/lyon", ancre: "Site web avec IA à Lyon" },
    ]);
  });

  it("les 38 villes publiables ont leurs liens, sans /fr dans l'adresse", () => {
    expect(VILLES_PUBLIABLES_CAP).toHaveLength(38);
    for (const slug of VILLES_PUBLIABLES_CAP) {
      expect(aPageDeReference(slug), slug).toBe(true);
      const liens = liensReference(ville(slug));
      expect(liens[0]!.href, slug).toBe(`/formations/par-ville/${slug}`);
      for (const l of liens) expect(l.href, slug).not.toMatch(/^\/fr\b/);
    }
  });

  it("hors liste (Grenoble, Poitiers, ville inconnue) : aucun lien", () => {
    for (const v of [
      ville("grenoble"),
      ville("poitiers"),
      { slug: "ville-inconnue", nameFr: "Nulle-Part" },
    ]) {
      expect(aPageDeReference(v.slug), v.slug).toBe(false);
      expect(liensReference(v), v.slug).toEqual([]);
    }
  });

  it("accords : au Havre, au Mans", () => {
    expect(liensReference(ville("le-havre"))[0]!.ancre).toBe("Formation IA en entreprise au Havre");
    expect(liensReference(ville("le-mans"))[1]!.ancre).toBe("Audit IA au Mans");
  });
});
