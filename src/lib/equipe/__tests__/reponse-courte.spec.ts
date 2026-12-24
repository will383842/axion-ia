import { describe, expect, it } from "vitest";
import { compterMots } from "@/server/equipe/examen/mesures";
import { duDepartement } from "../departements";
import {
  depuisEquipe,
  libellePastille,
  phrasesReponse,
  reponseCourte,
  segmenterReponse,
} from "../reponse-courte";

type Accord = "f" | "m" | "n";
const f = (
  accord: Accord,
  ville?: string,
  departement?: string,
  nom = "Camille",
  slug = "camille",
) => ({
  nom,
  accord,
  slug,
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

const TOUS_SECTEURS = [
  [],
  ["Autre"],
  ["Bâtiment et travaux publics"],
  ["Transport et logistique", "Droit : avocats, notaires, huissiers", "Hôtellerie"],
  [
    "Autre",
    "Santé : cabinets médicaux et paramédicaux",
    "Pharmacie et optique",
    "Sport et bien-être",
    "Beauté et coiffure",
  ],
  ["Fabrication artisanale de bougies parfumées"],
];

describe("reponseCourte : matrice", () => {
  const villes = [
    undefined,
    "Nantes",
    "Le Mans",
    "Aix-en-Provence",
    "Saint-Rémy-lès-Chevreuse-en-Yvelines-du-Nord",
  ];
  const deps = [undefined, "44", "69", "78", "38", "974", "75", "00"];
  const prenoms = ["Léa", "Alexandrine-Marie-Christine-Dupont"];
  const slugs = ["a", "camille-lyon", "thomas-annecy"];
  const interdits: RegExp[] = [
    /\bElle\b/,
    /\bIl\b/,
    /TPE et de PME/,
    /Écrivez à Axion-IA\.com/,
    /Grenoble/,
    /\(e\)/,
    /connaît bien/,
    / {2}/,
    /\. \./,
    /:/,
    /\bde le\b|\bde les\b|\bà le\b/,
  ];
  it("chaque combinaison tient dans les bornes et ne sort aucune faute", () => {
    let n = 0;
    for (const accord of ["f", "m", "n"] as const)
      for (const ville of villes)
        for (const dep of deps)
          for (const secteurs of TOUS_SECTEURS)
            for (const prenom of prenoms)
              for (const slug of slugs) {
                const t = reponseCourte(f(accord, ville, dep, prenom, slug), sect(...secteurs));
                const ctx = `${accord}|${ville}|${dep}|${secteurs.join("+")}|${prenom}|${slug}`;
                n++;
                expect(t.length, ctx).toBeGreaterThanOrEqual(280);
                expect(t.length, ctx).toBeLessThanOrEqual(440);
                expect(compterMots(t), ctx).toBeGreaterThanOrEqual(40);
                expect(compterMots(t), ctx).toBeLessThanOrEqual(60);
                for (const re of interdits) expect(t, ctx).not.toMatch(re);
                expect(t, ctx).toContain("PME");
                expect(t, ctx).toContain("associations");
                expect(t, ctx).toContain("tous les secteurs");
                expect(phrasesReponse(t).join(" "), ctx).toBe(t);
              }
    expect(n).toBeGreaterThan(4000);
  });
  it("même texte pour une femme, un homme et l'accord neutre", () => {
    const a = reponseCourte(f("f", "Nantes", "44"), sect("Droit : avocats, notaires, huissiers"));
    expect(
      reponseCourte(f("m", "Nantes", "44"), sect("Droit : avocats, notaires, huissiers")),
    ).toBe(a);
    expect(
      reponseCourte(f("n", "Nantes", "44"), sect("Droit : avocats, notaires, huissiers")),
    ).toBe(a);
  });
  it("cas nommés", () => {
    const t = reponseCourte(f("f", "Nantes", "44"), sect("Bâtiment et travaux publics"));
    expect(t).toMatch(
      /^Camille aide les dirigeants de Nantes( et de la Loire-Atlantique)? à mettre l'IA au travail/,
    );
    expect(t).toContain("Camille connaît notamment le bâtiment et les travaux publics.");
    expect(reponseCourte(f("f", "Le Mans", "72"), sect())).toContain("du Mans et de la Sarthe");
    expect(reponseCourte(f("f", undefined, "78"), sect())).toContain("dirigeants des Yvelines");
    expect(reponseCourte(f("f", undefined, "38"), sect())).toContain("dirigeants de l'Isère");
    expect(reponseCourte(f("f", undefined, "69"), sect())).toContain("dirigeants du Rhône");
    expect(reponseCourte(f("f", "Paris", "75"), sect())).toContain("dirigeants de Paris à");
    expect(reponseCourte(f("f"), sect())).toContain("Camille aide les dirigeants à mettre l'IA");
  });
  it("« Autre » et un nom libre ne sont jamais cités", () => {
    const t = reponseCourte(
      f("f", "Nantes", "44"),
      sect("Autre", "Fabrication artisanale de bougies"),
    );
    expect(t).not.toContain("connaît notamment");
    expect(t).not.toContain("bougies");
  });
  it("segmenterReponse : concaténation exacte, la forme du secteur est marquée", () => {
    const c = sect("Autre", "Transport et logistique");
    const t = reponseCourte(f("f", "Lyon", "69"), c);
    const p = segmenterReponse(t, c);
    expect(p.filter((x) => x.personne).map((x) => x.texte)).toEqual([
      "le transport et la logistique",
    ]);
    expect(p.map((x) => x.texte).join("")).toBe(t);
    const sans = segmenterReponse(t, sect());
    expect(sans).toEqual([{ texte: t, personne: false }]);
  });
  it("phrasesReponse : au plus 5 phrases, la première dit qui aide qui", () => {
    const t = reponseCourte(f("f", "Nantes", "44"), sect("Droit : avocats, notaires, huissiers"));
    const p = phrasesReponse(t);
    expect(p.length).toBeLessThanOrEqual(5);
    expect(p[0]).toMatch(/^Camille aide les dirigeants/);
  });
});

describe("libellePastille", () => {
  it("accord neutre sans parenthèses", () => {
    expect(libellePastille("n")).toBe("Équipe · Axion-IA.com");
    expect(libellePastille("f")).toBe("Collaboratrice · Axion-IA.com");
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
