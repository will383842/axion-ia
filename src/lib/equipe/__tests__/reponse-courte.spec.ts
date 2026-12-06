import { describe, expect, it } from "vitest";
import { duDepartement } from "../departements";
import { depuisEquipe, reponseCourte, segmenterReponse, titreFiche } from "../reponse-courte";

const mots = (t: string) => t.trim().split(/\s+/).length;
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
  it("accord f, ville + deux secteurs : texte exact", () => {
    expect(reponseCourte(f("f", "Lyon", "69"), sect("Artisans du bâtiment", "Négoce"))).toBe(
      "Camille est une collaboratrice du réseau Axion-IA.com à Lyon. Elle met en relation les dirigeants de TPE et de PME de Lyon et du Rhône avec Axion-IA.com, start-up française qui forme les équipes à l'IA et l'intègre dans leurs outils. Elle connaît bien artisans du bâtiment et négoce. Pour en parler, écrivez à Axion-IA.com depuis cette page.",
    );
  });
  it("accord m, ville masquée : département", () => {
    const t = reponseCourte(f("m", undefined, "69"), sect("Santé"));
    expect(t).toContain("Camille est un collaborateur du réseau Axion-IA.com dans le Rhône.");
    expect(t).toContain("Il met en relation les dirigeants de TPE et de PME du Rhône avec");
    expect(t).toContain("Il connaît bien santé.");
  });
  it("accord n : prénom à la place du pronom", () => {
    const t = reponseCourte(f("n", "Lyon", "69"), sect("Santé", "Droit", "Industrie"));
    expect(t.startsWith("Camille, du réseau Axion-IA.com à Lyon. Camille met en relation")).toBe(
      true,
    );
    expect(t).toContain("Camille connaît bien santé, droit et industrie.");
  });
  it("sans secteur : 3e phrase omise, 40 mots au moins", () => {
    for (const a of ["f", "m", "n"] as const) {
      const t = reponseCourte(f(a, "Lyon", "69"), sect());
      expect(t).not.toContain("connaît bien");
      expect(mots(t)).toBeGreaterThanOrEqual(40);
      expect(mots(t)).toBeLessThanOrEqual(60);
    }
  });
  it("trois secteurs longs : réduits un à un jusqu'à 60 mots, jamais un nom coupé", () => {
    const court = (n: number) => `secteur ${n} un`;
    const t = reponseCourte(f("f", "Lyon", "69"), sect(court(1), court(2), court(3)));
    expect(mots(t)).toBeLessThanOrEqual(60);
    expect(t).toContain(`${court(1)} et ${court(2)}`);
    expect(t).not.toContain(court(3));
    const dix = (n: number) => `secteur ${n} un deux trois quatre cinq six sept huit`;
    const u = reponseCourte(f("f", "Lyon", "69"), sect(dix(1), dix(2), dix(3)));
    expect(u).toContain(dix(1));
    expect(u).not.toContain(dix(2));
  });
  it("département inconnu et ville masquée : le groupe de lieu est omis", () => {
    const t = reponseCourte(f("f"), sect());
    expect(t.startsWith("Camille est une collaboratrice du réseau Axion-IA.com. Elle met")).toBe(
      true,
    );
    expect(t).toContain("de TPE et de PME avec Axion-IA.com");
  });
  it("Paris : pas de « de Paris et de Paris » ; 6 départements spéciaux sans erreur", () => {
    expect(reponseCourte(f("f", "Paris", "75"), sect())).toContain("de PME de Paris avec");
    for (const d of ["69", "38", "73", "06", "75", "974", "973"]) {
      expect(mots(reponseCourte(f("f", undefined, d), sect()))).toBeGreaterThanOrEqual(40);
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
  it("segmenterReponse isole les secteurs", () => {
    const c = sect("Artisans du bâtiment", "Négoce");
    const t = reponseCourte(f("f", "Lyon", "69"), c);
    const p = segmenterReponse(t, c);
    expect(p.filter((x) => x.personne).map((x) => x.texte)).toEqual([
      "artisans du bâtiment",
      "négoce",
    ]);
    expect(p.map((x) => x.texte).join("")).toBe(t);
  });
});

describe("titreFiche", () => {
  it("f, m, n avec ville", () => {
    expect(titreFiche(f("f", "Lyon", "69"))).toBe("Camille, collaboratrice Axion-IA.com à Lyon");
    expect(titreFiche(f("m", "Lyon", "69"))).toBe("Camille, collaborateur Axion-IA.com à Lyon");
    expect(titreFiche(f("n", "Lyon", "69"))).toBe("Camille, du réseau Axion-IA.com à Lyon");
  });
  it("ville masquée : département ; rien si inconnu", () => {
    expect(titreFiche(f("f", undefined, "69"))).toBe(
      "Camille, collaboratrice Axion-IA.com dans le Rhône",
    );
    expect(titreFiche(f("n", undefined, "69"))).toBe(
      "Camille, du réseau Axion-IA.com dans le Rhône",
    );
    expect(titreFiche(f("m"))).toBe("Camille, collaborateur Axion-IA.com");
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
