import { describe, expect, it } from "vitest";
import {
  contientInterditV3,
  META_BESOIN_MAX,
  META_BESOIN_MIN,
  META_V3_MAX,
  META_V3_MIN,
  metaBesoinVilleV3,
  metaSeoV3,
  titreSeoV3,
  TITRE_V3_MAX,
  type EntreeTitreMetaV3,
} from "../titre-meta-v3";

const PRENOMS = ["Camille", "Julien", "Marie-Charlotte", "Léa", "Mohamed", "Anne-Sophie"];
const LIEUX: Array<[string, string]> = [
  ["Nantes", "44"],
  ["Lyon", "69"],
  ["Saint-Rémy-lès-Chevreuse", "78"],
  ["Rennes", "35"],
  ["Lille", "59"],
  ["Toulouse", "31"],
  ["Paris", "75"],
  ["Bordeaux", "33"],
  ["Saint-Germain-en-Laye", "78"],
  ["Strasbourg", "67"],
];
const METIERS = [
  "Conseillère en automatisation",
  "Développeur de solutions IA pour les PME et les artisans du bâtiment",
  "Consultant en transformation numérique",
  "Spécialiste de la relation client",
  "Apporteur d'affaires",
  "Chargé de mission",
];

function fiches(n: number): EntreeTitreMetaV3[] {
  return Array.from({ length: n }, (_, i) => {
    const [ville, departement] = LIEUX[i % LIEUX.length]!;
    return {
      slug: `${PRENOMS[i % PRENOMS.length]!.toLowerCase()}-${ville.toLowerCase()}-${i}`,
      nom: PRENOMS[(i * 5) % PRENOMS.length]!,
      fonction: METIERS[(i * 7) % METIERS.length],
      ville,
      departement,
    };
  });
}

describe("titreSeoV3", () => {
  it("forme voulue, avec « à » accentué", () => {
    expect(
      titreSeoV3({
        slug: "c",
        nom: "Camille",
        fonction: "Conseillère IA",
        ville: "Nantes",
        departement: "44",
      }),
    ).toBe("Camille, Conseillère IA à Nantes · Axion-IA.com");
  });
  it("≤ 60 caractères, métier tronqué au mot entier, jamais de département ni de liste de villes", () => {
    for (const f of fiches(60)) {
      const t = titreSeoV3(f);
      expect(t.length).toBeLessThanOrEqual(TITRE_V3_MAX);
      expect(t.endsWith(" · Axion-IA.com")).toBe(true);
      expect(t).toContain(` à ${f.ville}`);
      expect(t).not.toMatch(/…|\.\.\./);
      expect(t.split(",").length).toBeLessThanOrEqual(2);
    }
    const long = titreSeoV3({
      slug: "x",
      nom: "Marie-Charlotte",
      fonction: "Développeur de solutions IA pour les PME et les artisans",
      ville: "Saint-Rémy-lès-Chevreuse",
      departement: "78",
    });
    expect(long.length).toBeLessThanOrEqual(60);
    expect(long).not.toMatch(/ (de|du|des|pour|les|et) à /);
  });
  it("ville masquée : pas de ville, ni de département", () => {
    const t = titreSeoV3({
      slug: "c",
      nom: "Camille",
      fonction: "Conseillère IA",
      departement: "44",
    });
    expect(t).toBe("Camille, Conseillère IA · Axion-IA.com");
  });
  it("sans métier : prénom et ville", () => {
    expect(titreSeoV3({ slug: "c", nom: "Camille", ville: "Lyon", departement: "69" })).toBe(
      "Camille à Lyon · Axion-IA.com",
    );
  });
});

describe("metaSeoV3", () => {
  const trente = fiches(30);
  const metas = trente.map(metaSeoV3);

  it("140 à 155 caractères, finit par un point", () => {
    for (const m of metas) {
      expect(m.length).toBeGreaterThanOrEqual(META_V3_MIN);
      expect(m.length).toBeLessThanOrEqual(META_V3_MAX);
      expect(m.endsWith(".")).toBe(true);
    }
  });
  it("contient la ville et la région, un bénéfice et une invitation", () => {
    for (const [i, f] of trente.entries()) {
      const m = metas[i]!;
      expect(m).toContain(f.ville!);
      expect(m).toMatch(
        /Pays de la Loire|Auvergne-Rhône-Alpes|Île-de-France|Bretagne|Hauts-de-France|Occitanie|Nouvelle-Aquitaine|Grand Est/,
      );
      expect(m).toMatch(/service client disponible en continu|appels d'offres|tableaux Excel/);
      expect(m).toMatch(/Contactez|Écrivez/);
    }
  });
  it("unique sur 30 slugs ; titres sans doublon entre fiches différentes", () => {
    expect(new Set(metas).size).toBe(30);
    expect(new Set(trente.map(titreSeoV3)).size).toBe(30);
  });
  it("déterministe, et les trois bénéfices varient", () => {
    expect(trente.map(metaSeoV3)).toEqual(metas);
    const sortes = new Set(
      metas.map((m) => (/continu/.test(m) ? "a" : /offres/.test(m) ? "b" : "c")),
    );
    expect(sortes.size).toBe(3);
  });
  it("ville masquée : la région seulement, jamais la ville ni le département", () => {
    const m = metaSeoV3({
      slug: "camille-x",
      nom: "Camille",
      fonction: "Conseillère IA",
      departement: "44",
    });
    expect(m).toContain("Pays de la Loire");
    expect(m).not.toContain("Nantes");
    expect(m).not.toContain("Loire-Atlantique");
    expect(m.length).toBeGreaterThanOrEqual(META_V3_MIN);
    expect(m.length).toBeLessThanOrEqual(META_V3_MAX);
  });
  it("aucun interdit, titre comme méta, « Axion-IA » toujours avec .com", () => {
    for (const [i, f] of trente.entries()) {
      for (const t of [metas[i]!, titreSeoV3(f)]) {
        expect(contientInterditV3(t)).toBe(false);
        expect(t).not.toMatch(/Axion-IA(?!\.com)/);
      }
    }
    expect(contientInterditV3("Un prix gratuit")).toBe(true);
    expect(contientInterditV3("Axion-IA")).toBe(false);
  });
  it("la méta « besoin + ville » ne promet plus de prise en charge ; elle cite la Journée IA, la formation et l'intégration", () => {
    const toutes: string[] = [];
    for (let i = 0; i < 40; i++) {
      for (const [ville, dep] of LIEUX) {
        toutes.push(
          metaBesoinVilleV3({
            slug: `personne-${i}`,
            nom: PRENOMS[i % PRENOMS.length]!,
            ville,
            departement: dep,
            depuis: i % 2 === 0 ? "collaboratrice d'Axion-IA.com depuis décembre 2026" : "",
          } as never),
        );
      }
    }
    for (const m of toutes) {
      expect(m).not.toContain("prend ensuite en charge");
      expect(m.length).toBeGreaterThanOrEqual(META_BESOIN_MIN);
      expect(m.length).toBeLessThanOrEqual(META_BESOIN_MAX);
    }
    expect(toutes.every((m) => /Journée IA/.test(m) && /intégration/.test(m))).toBe(true);
  });
  it("Grenoble jamais seule (titre sans la ville) ; un métier interdit est écarté", () => {
    const g = {
      slug: "g",
      nom: "Léa",
      fonction: "Conseillère indépendante",
      ville: "Grenoble",
      departement: "38",
    };
    expect(titreSeoV3(g)).not.toMatch(/Grenoble|indépendant/i);
    expect(metaSeoV3(g)).not.toMatch(/indépendant/i);
    expect(metaSeoV3(g)).toContain("à Grenoble et partout en France");
  });
  it("jamais hors fenêtre, même avec des entrées extrêmes", () => {
    for (const f of [
      {
        slug: "a",
        nom: "Jean-Baptiste-Emmanuel",
        fonction: "x".repeat(200),
        ville: "Saint-Remy-lès-Chevreuse-sur-Seine-et-Marne",
        departement: "77",
      },
      { slug: "b", nom: "Al", ville: "Y", departement: "99" },
      { slug: "c", nom: "Al" },
    ]) {
      const m = metaSeoV3(f);
      expect(m.length).toBeGreaterThanOrEqual(META_V3_MIN);
      expect(m.length).toBeLessThanOrEqual(META_V3_MAX);
    }
  });
});
