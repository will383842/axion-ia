import { describe, expect, it } from "vitest";
import {
  MOT_CLE_OCCURRENCES_MAX,
  compterOccurrences,
  constatsMaillageZone,
  constatsSeoLocal,
  motCleDansTexte,
  nomDuLieu,
} from "../seo-local";

const base = {
  motsCles: ["conseil intelligence artificielle Isère", "formation IA artisans"],
  titre: "Camille, conseil en intelligence artificielle en Isère",
  meta: "Camille accompagne les entreprises d'Isère avec Axion-IA.com.",
  h1: "Camille, collaboratrice Axion-IA.com en Isère",
  sections: {
    presentation: "J'aide les artisans à démarrer avec l'IA, en Isère et partout en France.",
  },
  lieu: "en Isère",
};
const codes = (sur: Partial<Omit<typeof base, "lieu">> & { lieu?: string | null } = {}) =>
  constatsSeoLocal({ ...base, ...sur }).map((c) => c.code);

describe("contrôleur SEO local (lot 11)", () => {
  it("une page qui porte son mot-clé et son lieu n'a aucun constat", () => {
    expect(codes()).toEqual([]);
  });

  it("mot-clé principal absent de la tête de page ⇒ seo_motcle_absent sur la présentation", () => {
    const c = constatsSeoLocal({
      ...base,
      motsCles: ["plombier chauffagiste"],
    });
    expect(c).toContainEqual({ code: "seo_motcle_absent", section: "presentation" });
  });

  it("FAUX POSITIF : pluriel, accent, casse et mots vides ne font pas rougir", () => {
    expect(motCleDansTexte("Entreprises de l'Isère", "Les entreprise isere")).toBe(true);
    expect(codes({ motsCles: ["Intelligence Artificielle conseils"] })).not.toContain(
      "seo_motcle_absent",
    );
    // « Isère » dans « Isèrebis » n'est pas le mot-clé.
    expect(compterOccurrences("isère", "Isèrebis et Isère")).toBe(1);
  });

  it("bourrage : au-delà de la limite ⇒ seo_motcle_bourrage sur la section la plus chargée", () => {
    const repete = Array.from(
      { length: MOT_CLE_OCCURRENCES_MAX + 1 },
      () => "formation IA artisans",
    ).join(". ");
    const c = constatsSeoLocal({
      ...base,
      motsCles: ["formation IA artisans"],
      sections: { presentation: base.sections.presentation, zone: repete },
    });
    expect(c).toContainEqual({ code: "seo_motcle_bourrage", section: "zone" });
  });

  it("bourrage : exactement la limite ne rougit pas", () => {
    const limite = Array.from(
      { length: MOT_CLE_OCCURRENCES_MAX },
      () => "formation IA artisans",
    ).join(". ");
    expect(
      codes({ motsCles: ["formation IA artisans"], sections: { presentation: limite } }),
    ).not.toContain("seo_motcle_bourrage");
  });

  it("lieu affiché absent de la tête ⇒ seo_lieu_tete ; aucun lieu affiché ⇒ rien", () => {
    const sans = {
      titre: "Camille, conseil en intelligence artificielle",
      meta: "Camille accompagne les entreprises avec Axion-IA.com.",
      h1: "Camille, collaboratrice Axion-IA.com",
      sections: {
        presentation: "J'aide les artisans avec l'intelligence artificielle, conseil sur mesure.",
      },
    };
    expect(codes({ ...sans })).toContain("seo_lieu_tete");
    expect(codes({ ...sans, lieu: null })).not.toContain("seo_lieu_tete");
  });

  it("nom du lieu sans préposition", () => {
    expect(nomDuLieu("à Lyon")).toBe("Lyon");
    expect(nomDuLieu("dans les Hauts-de-Seine")).toBe("Hauts-de-Seine");
    expect(nomDuLieu("en Isère")).toBe("Isère");
  });

  it("une page sans mot-clé fourni (plan vide) n'est pas contrôlée sur le mot-clé", () => {
    expect(codes({ motsCles: [] })).toEqual([]);
  });

  it("maillage : département connu ⇒ rien ; inconnu ⇒ seo_maillage_zone ; absent ⇒ rien", () => {
    expect(constatsMaillageZone({ departmentCode: "38" })).toEqual([]);
    expect(constatsMaillageZone({ departmentCode: "00" })).toEqual([
      { code: "seo_maillage_zone", section: null },
    ]);
    expect(constatsMaillageZone({ departmentCode: null })).toEqual([]);
  });

  it("aucune sortie ne porte de texte de la page (codes et identifiants de section seulement)", () => {
    const c = constatsSeoLocal({
      ...base,
      motsCles: ["plombier chauffagiste"],
      sections: { presentation: "Camille Dupont" },
    });
    for (const x of c) expect(Object.keys(x).sort()).toEqual(["code", "section"]);
  });
});
