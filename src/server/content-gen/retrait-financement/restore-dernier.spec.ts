/**
 * `--restore-dernier` : ne défait que la DERNIÈRE sauvegarde de chaque clé (1er lot, puis 2e passage).
 */
import { describe, expect, it } from "vitest";
import {
  type Depot,
  type LigneJournal,
  appliquer,
  refusEcritureSansOnly,
  restaurer,
} from "./ecriture";
import { lireOptions } from "./options";
import type { Champs, Proposition } from "./plan";

const ID = "3c8b1e86-4407-4edd-8718-709e3754127e";
const CLE = `article_translation:${ID}`;

function memoire(ligne: Champs) {
  const journal: LigneJournal[] = [];
  let horloge = 0;
  const depot: Depot = {
    existe: async (action, cle) => journal.some((l) => l.action === action && l.settingKey === cle),
    existeApres: async (action, cle, apres) =>
      journal.some((l) => l.action === action && l.settingKey === cle && l.createdAt > apres),
    lignes: async (actions) => journal.filter((l) => actions.includes(l.action)),
    transaction: (f) =>
      f({
        lire: async () => ({ ...ligne }),
        ecrire: async (_t, _id, champs) => void Object.assign(ligne, champs),
        journaliser: async (e) => void journal.push({ ...e, createdAt: new Date(++horloge) }),
      }),
  };
  return depot;
}

const proposition = (avant: Champs, apres: Champs): Proposition => ({
  cle: CLE,
  table: "article_translation",
  id: ID,
  avant,
  apres,
  ambigus: [],
  conserves: [],
  surcharges: Object.keys(apres),
});

const ORIGINE = { metaDescription: "avec financement", body: "avec chapitre" };
const LOT_1 = { metaDescription: "sans financement", body: "avec chapitre" };

async function deuxPassages() {
  const ligne: Champs = { ...ORIGINE };
  const depot = memoire(ligne);
  await appliquer(depot, [proposition(ORIGINE, { metaDescription: LOT_1.metaDescription })]);
  await appliquer(depot, [proposition(LOT_1, { body: "sans chapitre" })]);
  expect(ligne).toEqual({ metaDescription: "sans financement", body: "sans chapitre" });
  return { ligne, depot };
}

const restaurerDernier = (depot: Depot) =>
  restaurer(depot, new Set([ID]), async () => [], new Set(), true);

describe("--restore-dernier", () => {
  it("retrouve l'état du 1er lot, et une relance ne va pas plus loin", async () => {
    const { ligne, depot } = await deuxPassages();
    expect(await restaurerDernier(depot)).toMatchObject({ restaures: 1, divergences: [] });
    expect(ligne).toEqual(LOT_1);
    expect(await restaurerDernier(depot)).toMatchObject({ restaures: 0, divergences: [] });
    expect(ligne).toEqual(LOT_1);
  });

  it("--restore est inchangé : il défait tout", async () => {
    const { ligne, depot } = await deuxPassages();
    expect((await restaurer(depot, new Set([ID]), async () => [])).restaures).toBe(2);
    expect(ligne).toEqual(ORIGINE);
  });

  it("option reconnue, --only exigé", () => {
    expect(lireOptions(["--restore-dernier", `--only=${ID}`]).mode).toBe("restore-dernier");
    expect(refusEcritureSansOnly("restore-dernier", null)).toContain("--restore-dernier exige");
  });

  it.each(["--apply", "--restore", "--dry-run"])("refusée avec %s", (mode) => {
    expect(() => lireOptions(["--restore-dernier", mode, `--only=${ID}`])).toThrow(/Un seul mode/);
  });
});
