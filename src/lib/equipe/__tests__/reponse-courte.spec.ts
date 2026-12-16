import { describe, expect, it } from "vitest";
import { duDepartement } from "../departements";
import { depuisEquipe, reponseCourte, segmenterReponse } from "../reponse-courte";

const f = (accord: "f" | "m" | "n", ville?: string, departement?: string) => ({
  nom: "Camille",
  accord,
  ...(ville ? { ville } : {}),
  ...(departement ? { departement } : {}),
});
const sect = (...noms: string[]) => ({ secteurs: noms.map((nom) => ({ nom, phrase: "x" })) });

describe("duDepartement", () => {
  it.each([
    ["69", "du Rhône"],
    ["38", "de l'Isère"],
    ["73", "de la Savoie"],
    ["06", "des Alpes-Maritimes"],
    ["75", "de Paris"],
    ["974", "de La Réunion"],
    ["973", "de la Guyane"],
  ])("%s → %s", (code, attendu) => expect(duDepartement(code)).toBe(attendu));
  it("code inconnu → null", () => expect(duDepartement("00")).toBeNull());
});

describe("reponseCourte", () => {
  const long = (t: string) => t.length >= 280 && t.length <= 450;
  it("commence par ce que la personne apporte, avec ville et département", () => {
    const t = reponseCourte(f("f", "Lyon", "69"), sect("Artisans du bâtiment", "Négoce"));
    expect(
      t.startsWith(
        "Camille accompagne les dirigeants de TPE et de PME de Lyon et du Rhône : tout commence par la Journée IA, qui analyse l'entreprise et en tire des solutions concrètes : ",
      ),
    ).toBe(true);
    expect(t).toContain("Elle est une collaboratrice d'Axion-IA.com à Lyon.");
    expect(t).toContain("Journée IA");
    expect(t).toContain("Écrivez à Axion-IA.com depuis cette page.");
    expect(long(t)).toBe(true);
  });
  it("accord m, ville masquée : département", () => {
    const t = reponseCourte(f("m", undefined, "69"), sect("Santé"));
    expect(t).toContain("Il est un collaborateur d'Axion-IA.com dans le Rhône.");
    expect(t).toContain("de TPE et de PME du Rhône : tout commence");
    expect(t).toContain("Il connaît bien santé.");
  });
  it("G9 : la région saute avant un secteur au-delà de 60 mots, sans casser l'ordre du lot C", () => {
    const mots = (t: string) => t.split(/\s+/).filter(Boolean).length;
    const slugs = Array.from({ length: 40 }, (_, i) => `s${i}`);
    const textes = slugs.map((slug) => reponseCourte({ ...f("n", undefined, "69"), slug }, sect()));
    const avec = textes.filter((x) => x.includes("dans toute la région Auvergne-Rhône-Alpes"));
    expect(avec.length).toBeGreaterThan(0);
    for (const x of avec) {
      expect(x).toContain("du Rhône, dans toute la région Auvergne-Rhône-Alpes : tout commence");
      expect(long(x)).toBe(true);
      expect(mots(x.split(" : tout commence")[0] ?? "")).toBeLessThanOrEqual(60);
    }
    const secteurs = sect("Artisans du bâtiment", "Négoce de matériaux", "Transport routier");
    const t = reponseCourte({ ...f("f", "Lyon", "69"), slug: "camille-lyon" }, secteurs);
    expect(t).toContain("artisans du bâtiment");
    expect(long(t)).toBe(true);
    expect(t.indexOf("tout commence par la Journée IA")).toBeLessThan(t.indexOf("Elle est une"));
    expect(t.indexOf("Elle est une")).toBeLessThan(
      t.indexOf("La Journée IA se prolonge par la formation"),
    );
    // la région n'est jamais gardée au prix d'un secteur : sortie de phrase d'ouverture au-delà de 60 mots
    if (t.includes("toute la région"))
      expect(mots(t.split(" : tout commence")[0] ?? "")).toBeLessThan(60);
  });
  it("accord n : prénom à la place du pronom", () => {
    const t = reponseCourte(f("n", "Lyon", "69"), sect("Santé"));
    expect(t).toContain("Camille fait partie de l'équipe Axion-IA.com à Lyon.");
    expect(t).toContain("Camille connaît bien santé.");
  });
  it("toujours entre 280 et 450 caractères, avec ou sans secteurs", () => {
    for (const a of ["f", "m", "n"] as const) {
      for (const slug of ["a", "camille-lyon", "x-y-z", "thomas-annecy", "zoe-le-mans"]) {
        const base = { ...f(a, "Le Mans", "72"), slug };
        expect(long(reponseCourte(base, sect()))).toBe(true);
        expect(
          long(
            reponseCourte(
              base,
              sect(
                "secteur un deux trois quatre",
                "secteur cinq six sept huit",
                "neuf dix onze douze",
              ),
            ),
          ),
        ).toBe(true);
      }
    }
  });
  it("département inconnu et ville masquée : le groupe de lieu est omis", () => {
    const t = reponseCourte(f("f"), sect());
    expect(
      t.startsWith(
        "Camille accompagne les dirigeants de TPE et de PME : tout commence par la Journée IA",
      ),
    ).toBe(true);
    expect(t).toContain("Elle est une collaboratrice d'Axion-IA.com.");
  });
  it("Paris : pas de « de Paris et de Paris » ; départements spéciaux sans erreur", () => {
    expect(reponseCourte(f("f", "Paris", "75"), sect())).toContain(
      "de PME de Paris : tout commence",
    );
    for (const d of ["69", "38", "73", "06", "75", "974", "973"]) {
      expect(long(reponseCourte(f("f", undefined, d), sect()))).toBe(true);
    }
    expect(reponseCourte(f("f", undefined, "973"), sect())).toContain("en Guyane.");
    expect(reponseCourte(f("f", undefined, "75"), sect())).toContain("à Paris.");
  });
  it("élision : Le Mans, Annecy", () => {
    expect(reponseCourte(f("f", "Le Mans", "72"), sect())).toContain(
      "de PME du Mans et de la Sarthe",
    );
    expect(reponseCourte(f("f", "Annecy", "74"), sect())).toContain(
      "de PME d'Annecy et de la Haute-Savoie",
    );
  });
  it("segmenterReponse isole les secteurs et redonne le texte", () => {
    const c = sect("Artisans");
    const t = reponseCourte(f("f", "Lyon", "69"), c);
    const p = segmenterReponse(t, c);
    expect(p.filter((x) => x.personne).map((x) => x.texte)).toEqual(["artisans"]);
    expect(p.map((x) => x.texte).join("")).toBe(t);
  });
});

describe("depuisEquipe", () => {
  it("préfixe equipe-", () => expect(depuisEquipe("camille-lyon")).toBe("equipe-camille-lyon"));
  it("plafonné à 60 caractères, sans tiret final", () => {
    const slug = `${"a".repeat(54)}-${"b".repeat(15)}`;
    expect(slug).toHaveLength(70);
    const d = depuisEquipe(slug);
    expect(d.length).toBeLessThanOrEqual(60);
    expect(d.endsWith("-")).toBe(false);
    expect(d).toBe(`equipe-${"a".repeat(53)}`);
  });
});
