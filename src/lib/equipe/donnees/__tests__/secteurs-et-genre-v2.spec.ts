import { describe, expect, it } from "vitest";

import { paletteDe } from "@/lib/equipe/palette";

import {
  QUESTIONS_COMMUNES_APPORTEUR_V2,
  SECTEURS_CHOIX_V2,
  controlerGroupesV2,
  deriverSecteurs,
  joindreSecteurs,
  secteursCoches,
  schemaCommunApporteurV2,
} from "../questionnaires";

const base = {
  etape_1_periode: "2009 – 2024",
  etape_1_texte: "Cheffe d'agence dans le négoce, à Lyon",
};

describe("question « Êtes-vous une femme ou un homme ? »", () => {
  it("le libellé est la nouvelle question, sans mot de statut", () => {
    const q = QUESTIONS_COMMUNES_APPORTEUR_V2.find((x) => x.id === "presenteeComme");
    expect(q?.libelle).toBe("Êtes-vous une femme ou un homme ?");
    expect(q?.obligatoire).toBe(true);
  });

  it("les valeurs enregistrées restent celles des anciennes réponses (accord et palette inchangés)", () => {
    for (const v of ["collaboratrice", "collaborateur"] as const) {
      const r = schemaCommunApporteurV2.safeParse({
        prenom: "Camille",
        presenteeComme: v,
        lieu: "Lyon",
        intitule: "Ancienne cheffe d'agence",
        presentation: "x".repeat(300),
        langues: [],
      });
      expect(r.success).toBe(true);
    }
    const pal = (v: string) => paletteDe({ commun: { presenteeComme: v } });
    expect(pal("collaboratrice")).toBe("collaboratrice");
    expect(pal("collaborateur")).toBe("collaborateur");
  });
});

describe("secteurs : de 2 à 5 cases", () => {
  it("la liste compte 36 choix, sans doublon", () => {
    expect(SECTEURS_CHOIX_V2).toHaveLength(36);
    expect(new Set(SECTEURS_CHOIX_V2).size).toBe(36);
    expect(SECTEURS_CHOIX_V2.at(-1)).toBe("Autre");
  });

  it("refuse 0, 1 et 6 secteurs ; accepte 2 et 5", () => {
    const avec = (n: number) => ({
      ...base,
      secteurs_choix: joindreSecteurs(SECTEURS_CHOIX_V2.slice(0, n)),
      secteur_1_nom: "A",
      secteur_1_phrase: "Je connais leurs journées.",
    });
    expect(controlerGroupesV2({ ...base })).toContain("secteur");
    expect(controlerGroupesV2(avec(1))).toContain("secteurs_nombre");
    expect(controlerGroupesV2(avec(6))).toContain("secteurs_nombre");
    expect(controlerGroupesV2(avec(2))).not.toContain("secteurs_nombre");
    expect(controlerGroupesV2(avec(2))).not.toContain("secteur");
    expect(controlerGroupesV2(avec(5))).not.toContain("secteur");
  });

  it("écarte les libellés inconnus et les doublons, dans l'ordre de la liste", () => {
    const v = joindreSecteurs(["Agroalimentaire", "Inconnu", "Agroalimentaire", "Hôtellerie"]);
    expect(secteursCoches(v)).toEqual(["Agroalimentaire", "Hôtellerie"]);
  });

  it("deriverSecteurs remplit les noms depuis les cases, « Autre » prend sa précision", () => {
    const r = deriverSecteurs({
      secteurs_choix: joindreSecteurs([
        "Hôtellerie",
        "Autre",
        "Agroalimentaire",
        "Sport et bien-être",
      ]),
      secteur_autre: "Location de matériel",
    });
    expect(r["secteur_1_nom"]).toBe("Agroalimentaire");
    expect(r["secteur_2_nom"]).toBe("Hôtellerie");
    expect(r["secteur_3_nom"]).toBe("Sport et bien-être");
  });

  it("tolère une ancienne réponse libre sans case cochée", () => {
    const ancien = {
      ...base,
      secteur_1_nom: "Artisans du bâtiment",
      secteur_1_phrase: "Je connais leurs journées.",
    };
    expect(deriverSecteurs(ancien)).toEqual(ancien);
    expect(controlerGroupesV2(ancien)).not.toContain("secteur");
  });
});
