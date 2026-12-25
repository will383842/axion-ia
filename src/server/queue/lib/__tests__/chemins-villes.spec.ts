import { describe, expect, it } from "vitest";
import { VILLES_CORE } from "@/content/villes/core";
import { cheminsRevalidationVilles } from "../chemins-villes";

describe("cheminsRevalidationVilles : mêmes 5 chemins qu'avec l'ancien import", () => {
  it("une ville citée donne exactement les 5 chemins", () => {
    const v = VILLES_CORE[0]!;
    expect(cheminsRevalidationVilles([v.slug])).toEqual([
      `/fr/implantations/${v.region}/${v.slug}`,
      `/fr/audit/par-ville/${v.slug}`,
      `/fr/interventions/par-ville/${v.slug}`,
      `/fr/implementation/par-ville/${v.slug}`,
      `/fr/un-a-un/par-ville/${v.slug}`,
    ]);
  });

  it("une ville inconnue ne donne aucun chemin ; l'ordre des villes est conservé", () => {
    const [a, b] = [VILLES_CORE[0]!, VILLES_CORE[1]!];
    expect(cheminsRevalidationVilles(["ville-qui-n-existe-pas"])).toEqual([]);
    expect(cheminsRevalidationVilles([b.slug, "inconnue", a.slug])).toHaveLength(10);
    expect(cheminsRevalidationVilles([b.slug, "inconnue", a.slug])[0]).toContain(b.slug);
  });
});
