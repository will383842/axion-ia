/**
 * L10 : quels départements n'ont NI collaborateur publié NI contenu propre ? Une seule décision, lue par la page
 * et par le plan du site. En cas de lecture impossible : aucun département « vide » (la page reste indexable).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  membres: [] as Array<Record<string, unknown>>,
  generiques: [] as Array<{ departementCode: string }>,
  fiches: [] as string[],
  affichage: true,
  panne: "" as "" | "membres" | "compte" | "reglages" | "generiques" | "fiches",
  lectures: 0,
}));

const echouer = (ou: string) => {
  h.lectures += 1;
  if (h.panne === ou) throw new Error(`panne ${ou}`);
};

vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMember: { count: async () => (echouer("compte"), h.membres.length) },
    siteSetting: {
      findMany: async () => {
        echouer("reglages");
        return h.affichage
          ? [
              {
                key: "equipe.fiches_departement_affichage",
                value: { actif: true, depuis: "2026-12-01T00:00:00Z" },
              },
            ]
          : [];
      },
    },
  },
}));
vi.mock("@/lib/equipe/collaborateurs", () => ({
  listPublishedMembers: async () => (echouer("membres"), h.membres),
}));
vi.mock("@/lib/equipe/hub", () => ({ membresIndexablesEquipe: (m: unknown[]) => m }));
vi.mock("@/lib/equipe/provisoire-lecture", () => ({
  listFichesProvisoires: async () => (echouer("generiques"), h.generiques),
}));
vi.mock("@/server/equipe/fiche-departement/stockage", () => ({
  lireCodesFichesPubliees: async () => (echouer("fiches"), h.fiches),
}));

import { tousLesCodesDepartement } from "../departements-limitrophes";
import {
  departementsHorsIndex,
  drapeauDepartementsVides,
  lireDepartementsSansContenu,
} from "../departements-sans-contenu";

const ALLUME = { DEPARTEMENTS_VIDES_NOINDEX_ENABLED: "true" };

beforeEach(() => {
  h.membres = [{ departmentCode: "35" }];
  h.generiques = [{ departementCode: "2A" }];
  h.fiches = ["974"];
  h.affichage = true;
  h.panne = "";
  h.lectures = 0;
});
afterEach(() => vi.unstubAllEnvs());

describe("départements sans contenu", () => {
  it("collaborateur publié, page générique visible ou fiche locale : le département n'est pas vide", async () => {
    const vides = await lireDepartementsSansContenu();
    expect(vides.size).toBe(tousLesCodesDepartement().length - 3);
    for (const c of ["35", "2A", "974"]) expect(vides.has(c)).toBe(false);
    expect(vides.has("23")).toBe(true);
  });

  it("fiche publiée mais affichage éteint : elle n'est pas sur la page, donc pas un contenu", async () => {
    h.affichage = false;
    expect((await lireDepartementsSansContenu()).has("974")).toBe(true);
  });

  it("revient seule : un collaborateur publié la retire de la liste des vides", async () => {
    expect((await lireDepartementsSansContenu()).has("23")).toBe(true);
    h.membres.push({ departmentCode: "23" });
    expect((await lireDepartementsSansContenu()).has("23")).toBe(false);
  });

  it.each(["compte", "membres", "reglages", "generiques", "fiches"] as const)(
    "lecture impossible (%s) : aucun département n'est déclaré vide",
    async (panne) => {
      h.panne = panne;
      expect((await lireDepartementsSansContenu()).size).toBe(0);
    },
  );

  it("base factice du build : aucun département vide, aucune lecture", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://stub:stub@stub.invalid:5432/stub");
    expect((await lireDepartementsSansContenu()).size).toBe(0);
    expect(h.lectures).toBe(0);
  });

  it("drapeau éteint (ou toute autre valeur que « true ») : rien n'est lu, rien ne sort", async () => {
    for (const v of [undefined, "false", "1", ""]) {
      const env = { DEPARTEMENTS_VIDES_NOINDEX_ENABLED: v };
      expect(drapeauDepartementsVides(env)).toBe(false);
      expect((await departementsHorsIndex(env)).size).toBe(0);
    }
    expect(h.lectures).toBe(0);
  });

  it("drapeau allumé : la liste des vides", async () => {
    expect((await departementsHorsIndex(ALLUME)).has("23")).toBe(true);
  });
});
