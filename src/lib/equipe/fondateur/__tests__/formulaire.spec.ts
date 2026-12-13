import { describe, expect, it } from "vitest";

import { contenuDepuisFormulaire, contenuVersTextes } from "../formulaire";

function fd(o: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
}

describe("formulaire fondateur", () => {
  it("formulaire vide → contenu vide valide", () => {
    const r = contenuDepuisFormulaire(fd({}));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.contenu.parcours).toEqual([]);
  });

  it("lit et restitue un parcours (aller-retour)", () => {
    const r = contenuDepuisFormulaire(
      fd({ parcours: "2015-2019 | Directeur commercial | 40 | oui\n2019-2023 | Consultant" }),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.contenu.parcours).toEqual([
      {
        periode: "2015-2019",
        fonction: "Directeur commercial",
        effectifMax: 40,
        international: true,
      },
      { periode: "2019-2023", fonction: "Consultant" },
    ]);
    const t = contenuVersTextes(r.contenu);
    expect(contenuDepuisFormulaire(fd(t))).toEqual(r);
  });

  it("erreur lisible avec l'endroit fautif", () => {
    const r = contenuDepuisFormulaire(fd({ cas: "T | avant | après" }));
    expect(r.ok).toBe(false);
  });

  it("effectifs non numériques refusés", () => {
    expect(contenuDepuisFormulaire(fd({ effectifs: "abc | 2 | 3" })).ok).toBe(false);
  });
});
