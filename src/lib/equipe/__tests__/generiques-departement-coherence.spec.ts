/**
 * @vitest-environment node
 *
 * LOCAL-4 (4.6 et C) : la page du département liste les pages génériques visibles de son département, avec LA
 * MÊME règle de visibilité que le plan du site et la liste de la page Équipe : la lecture `listFichesProvisoires`
 * (elle-même fondée sur `etatPublic`, comme la page). Aucune seconde règle.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { liste, indexables } = vi.hoisted(() => ({ liste: vi.fn(), indexables: vi.fn() }));
vi.mock("../provisoire-lecture", () => ({
  listFichesProvisoires: liste,
  generiquesIndexables: indexables,
  listPointsProvisoires: vi.fn(async () => []),
}));
vi.mock("next/cache", () => ({ unstable_cache: (f: unknown) => f }));

import { generiquesDuDepartement } from "../provisoires-departement";
import { lireGeneriquesDuDepartement } from "../carte-source";

const f = (slug: string, prenom: string, departementCode: string) => ({
  slug,
  prenom,
  departementCode,
  ville: null,
  signeAt: new Date("2026-12-01T00:00:00Z"),
  provisoireEnLigneAt: new Date("2026-12-02T00:00:00Z"),
});

beforeEach(() => {
  vi.clearAllMocks();
  indexables.mockResolvedValue(true);
});

describe("pages génériques d'un département", () => {
  it("garde seulement le département, trié par prénom, prénom seul", () => {
    const r = generiquesDuDepartement(
      [f("zoe-38", "Zoé", "38"), f("alix-38", "Alix", "38"), f("bob-69", "Bob", "69")],
      "38",
    );
    expect(r).toEqual([
      { slug: "alix-38", prenom: "Alix" },
      { slug: "zoe-38", prenom: "Zoé" },
    ]);
  });
  it("code non normalisé et code inconnu", () => {
    expect(generiquesDuDepartement([f("a", "A", "2a")], "2A")).toHaveLength(1);
    expect(generiquesDuDepartement([f("a", "A", "38")], "999")).toEqual([]);
  });
  it("la lecture passe par listFichesProvisoires ; panne : []", async () => {
    liste.mockResolvedValue([f("alix-38", "Alix", "38")]);
    expect(await lireGeneriquesDuDepartement("38")).toEqual([{ slug: "alix-38", prenom: "Alix" }]);
    liste.mockRejectedValue(new Error("base"));
    expect(await lireGeneriquesDuDepartement("38")).toEqual([]);
  });
  it("interrupteur « Pages génériques dans Google » éteint : l'ItemList du département est vide, la liste Équipe lit la même source dans les deux cas", async () => {
    liste.mockResolvedValue([f("alix-38", "Alix", "38")]);
    indexables.mockResolvedValue(false);
    expect(await lireGeneriquesDuDepartement("38")).toEqual([]);
    indexables.mockResolvedValue(true);
    expect(await lireGeneriquesDuDepartement("38")).toEqual([{ slug: "alix-38", prenom: "Alix" }]);
    // La LISTE visible de la page Équipe (et la carte) ne dépend pas de l'interrupteur : la page le lit
    // seulement pour l'ItemList JSON-LD (dernier argument de `construireHubEquipe`).
    const equipe = readFileSync(join(process.cwd(), "src/app/[locale]/equipe/page.tsx"), "utf8");
    expect(equipe).toContain("generiquesIndexables");
    expect(equipe).toMatch(/construireHubEquipe\([^)]*genIndexables[^)]*\)/);
    expect(equipe).toContain("listFichesProvisoires().catch(() => [])");
    expect(equipe).not.toContain("pagesGeneriquesIndexees");
  });
  it("même personne, même réponse : plan du site, liste Équipe et département lisent la même source", () => {
    const lire = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
    expect(lire("src/app/sitemaps/equipe.xml/route.ts")).toContain("listFichesProvisoires");
    expect(lire("src/app/[locale]/equipe/page.tsx")).toContain("listFichesProvisoires");
    expect(lire("src/lib/equipe/carte-source.ts")).toMatch(
      /lireGeneriquesDuDepartement[\s\S]*listFichesProvisoires\(\)/,
    );
    const dept = lire("src/app/[locale]/implantations/[region]/departement/[code]/page.tsx");
    expect(dept).toContain("lireGeneriquesDuDepartement");
    // Aucune règle de visibilité propre à la page du département.
    expect(dept).not.toMatch(/etatPublic|provisoireEnLigneAt/);
  });
});
