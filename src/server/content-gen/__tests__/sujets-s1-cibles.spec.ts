/** SUJ-S1 : urlCible, priorité et cible sur la table des mots-clés (colonnes, remplissage, usage). */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const queryRawMock = vi.fn<(...args: unknown[]) => Promise<unknown>>();
vi.mock("@/lib/prisma", () => ({
  prisma: { $queryRaw: (...args: unknown[]) => queryRawMock(...args) },
}));
vi.mock("../lib/mot-cle-deja-vise", async (orig) => ({
  ...(await orig<typeof import("../lib/mot-cle-deja-vise")>()),
  chargerMotsClesDejaVises: async () => ({ requetes: new Set(), titres: [], complet: true }),
}));
vi.mock("../lib/garde-doublon-campagne", () => ({
  chargerCorpusCampagne: async () => [],
  doublonDeCampagne: () => null,
}));

import { selectKeywordRich } from "../keyword-selector";
import { remplirCiblesMotsCles } from "../keywords-cibles";

const SEEDS = [
  { keyword: "audit IA pour PME", urlCible: "/fr/audit", priorite: 1, cible: "pme" },
  { keyword: "formation IA en entreprise", urlCible: "/fr/formations", priorite: 2, cible: "tpe" },
] as const;

interface Ligne {
  id: string;
  term: string;
  urlCible: string | null;
  priorite: number | null;
  cible: string | null;
}

function fausseBase(lignes: Ligne[]) {
  const update = vi.fn(async ({ where, data }: { where: { id: string }; data: object }) => {
    Object.assign(
      lignes.find((l) => l.id === where.id)!,
      data,
    );
  });
  const findMany = vi.fn(async ({ where }: { where: { term: { in: string[] } } }) =>
    lignes.filter(
      (l) =>
        where.term.in.includes(l.term) &&
        (l.urlCible === null || l.priorite === null || l.cible === null),
    ),
  );
  return { keyword: { findMany, update } } as unknown as Parameters<
    typeof remplirCiblesMotsCles
  >[0];
}

const vide = (id: string, term: string): Ligne => ({
  id,
  term,
  urlCible: null,
  priorite: null,
  cible: null,
});

beforeEach(() => {
  queryRawMock.mockReset();
  queryRawMock.mockResolvedValue([
    { term: "audit IA pour TPE", search_intent: null, cluster_id: null },
  ]);
});
afterEach(() => vi.unstubAllEnvs());

describe("SUJ-S1 : migration", () => {
  const sql = readFileSync(
    join(
      process.cwd(),
      "prisma/migrations/20261224120000_keywords_url_cible_priorite_cible/migration.sql",
    ),
    "utf8",
  )
    .split("\n")
    .filter((l) => !l.startsWith("--"))
    .join("\n");

  it("trois colonnes facultatives, sans réécriture ni verrou long", () => {
    expect(sql.match(/ADD COLUMN/g)).toHaveLength(3);
    expect(sql).not.toMatch(/NOT NULL|DEFAULT|UPDATE|INDEX|DROP|ALTER COLUMN/i);
    expect(sql).toContain("lock_timeout");
  });

  it("rejouable : une colonne déjà posée n'est pas une erreur", () => {
    expect(sql.match(/ADD COLUMN IF NOT EXISTS/g)).toHaveLength(3);
  });
});

describe("SUJ-S1 : remplissage borné et rejouable", () => {
  it("remplit depuis le vivier, laisse vide un mot-clé inconnu, et ne réécrit rien au 2e passage", async () => {
    const lignes = [vide("a", SEEDS[0].keyword), vide("b", "mot-clé de campagne")];
    const base = fausseBase(lignes);
    await expect(remplirCiblesMotsCles(base, { seeds: SEEDS })).resolves.toEqual({
      ecrites: 1,
      resteAFaire: false,
    });
    expect(lignes[0]).toMatchObject({ urlCible: "/fr/audit", priorite: 1, cible: "pme" });
    expect(lignes[1]!.urlCible).toBeNull();
    await expect(remplirCiblesMotsCles(base, { seeds: SEEDS })).resolves.toEqual({
      ecrites: 0,
      resteAFaire: false,
    });
  });

  it("n'écrase pas une valeur déjà présente", async () => {
    const lignes = [{ ...vide("a", SEEDS[0].keyword), urlCible: "/fr/choisie" }];
    await remplirCiblesMotsCles(fausseBase(lignes), { seeds: SEEDS });
    expect(lignes[0]).toMatchObject({ urlCible: "/fr/choisie", priorite: 1, cible: "pme" });
  });

  it("borné : s'arrête à la limite et le dit", async () => {
    const lignes = SEEDS.map((s, i) => vide(String(i), s.keyword));
    const base = fausseBase(lignes);
    await expect(remplirCiblesMotsCles(base, { seeds: SEEDS, limite: 1 })).resolves.toEqual({
      ecrites: 1,
      resteAFaire: true,
    });
    await expect(remplirCiblesMotsCles(base, { seeds: SEEDS, limite: 1 })).resolves.toEqual({
      ecrites: 1,
      resteAFaire: false,
    });
  });
});

describe("SUJ-S1 : priorité 1 d'abord", () => {
  const sql = async (): Promise<string> => {
    await selectKeywordRich({ vertical: "audits" });
    return (queryRawMock.mock.calls.at(-1)![0] as { sql: string }).sql;
  };

  it("éteint : la requête ne nomme pas les nouvelles colonnes", async () => {
    expect(await sql()).not.toMatch(/priorite|url_cible|cible/);
  });

  it("allumé : priorité 1 non prise depuis 90 jours, avant la rotation", async () => {
    vi.stubEnv("SUJETS_CIBLES_ENABLED", "true");
    const s = await sql();
    expect(s).toContain("k.priorite = 1 AND (k.last_used_at IS NULL OR k.last_used_at <");
    expect(s.indexOf("k.priorite = 1")).toBeLessThan(s.indexOf("c.cluster_last"));
  });
});

describe("SUJ-S1 : amorçage", () => {
  it("écrit les trois colonnes à la création comme à la mise à jour", () => {
    const src = readFileSync(
      join(process.cwd(), "prisma/seeds/content-gen/seed-keywords.ts"),
      "utf8",
    );
    for (const champ of ["urlCible", "priorite", "cible"]) {
      expect(src.match(new RegExp(`${champ}: seed\\.${champ}`, "g")), champ).toHaveLength(2);
    }
  });
});
