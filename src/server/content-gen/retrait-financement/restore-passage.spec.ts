/**
 * Retour arrière : un passage est nommé par son PLAN_SHA ; une sauvegarde n'est « déjà restaurée »
 * que si une restauration cite son id.
 */
import { describe, expect, it } from "vitest";
import { type Depot, type LigneJournal, appliquer, restaurer } from "./ecriture";
import { lireOptions } from "./options";
import {
  ACTION_RESTAURATION_OVERRIDE,
  ACTION_RETRAIT,
  type Champs,
  type Proposition,
} from "./plan";

const A = "3c8b1e86-4407-4edd-8718-709e3754127e";
const B = "8b68b8bb-e1e7-4d1e-8e18-26b7b3045e43";
const cle = (id: string) => `article_translation:${id}`;
const SHA1 = "1".repeat(64);
const SHA2 = "2".repeat(64);
const SHA3 = "3".repeat(64);

function memoire(init: Record<string, Champs>) {
  const lignes = structuredClone(init);
  const journal: LigneJournal[] = [];
  let horloge = 0;
  let n = 0;
  const depot: Depot = {
    existe: async (action, c) => journal.some((l) => l.action === action && l.settingKey === c),
    lignes: async (actions) => journal.filter((l) => actions.includes(l.action)),
    journalPresent: async (id) => journal.some((l) => l.id === id),
    transaction: (f) =>
      f({
        lire: async (t, id) => ({ ...lignes[`${t}:${id}`]! }),
        ecrire: async (t, id, champs) => void Object.assign(lignes[`${t}:${id}`]!, champs),
        journaliser: async (e) => {
          journal.push({ ...e, id: `log-${++n}`, createdAt: new Date(++horloge) });
          return `log-${n}`;
        },
      }),
  };
  return { depot, lignes, journal };
}

const proposition = (id: string, avant: Champs, apres: Champs): Proposition => ({
  cle: cle(id),
  table: "article_translation",
  id,
  avant,
  apres,
  ambigus: [],
  conserves: [],
  surcharges: Object.keys(apres),
});

const ORIGINE = { metaDescription: "avec financement", body: "avec chapitre" };
const LOT_1 = { metaDescription: "sans financement", body: "avec chapitre" };

const lot1 = (m: ReturnType<typeof memoire>, id: string) =>
  appliquer(
    m.depot,
    [proposition(id, ORIGINE, { metaDescription: LOT_1.metaDescription })],
    new Set(),
    SHA1,
  );
const passage = (
  m: ReturnType<typeof memoire>,
  id: string,
  avant: string,
  apres: string,
  sha: string,
) => appliquer(m.depot, [proposition(id, { body: avant }, { body: apres })], new Set(), sha);

const dernier = (m: ReturnType<typeof memoire>, sha: string, ids = [A]) =>
  restaurer(m.depot, new Set(ids), async () => [], new Set(), sha);
const tout = (m: ReturnType<typeof memoire>, ids = [A]) =>
  restaurer(m.depot, new Set(ids), async () => []);

const deux = () => memoire({ [cle(A)]: { ...ORIGINE }, [cle(B)]: { ...ORIGINE } });

describe("journal : le PLAN_SHA et l'id restauré, sous une forme fixe", () => {
  it("apply note plan-sha=<sha> sur le retrait et sur l'override", async () => {
    const m = deux();
    await lot1(m, A);
    await passage(m, A, "avec chapitre", "v2", SHA2);
    expect(m.journal.map((l) => l.description)).toEqual([`plan-sha=${SHA1}`, `plan-sha=${SHA2}`]);
  });

  it("chaque restauration cite l'id de la sauvegarde défaite", async () => {
    const m = deux();
    await lot1(m, A);
    await passage(m, A, "avec chapitre", "v2", SHA2);
    await tout(m);
    expect(m.journal.slice(2).map((l) => l.description)).toEqual([
      "sauvegarde=log-2",
      "sauvegarde=log-1",
    ]);
  });
});

describe("--restore-dernier --plan-sha", () => {
  it("passage 2 absent : erreur, rien n'est écrit", async () => {
    const m = deux();
    await lot1(m, A);
    await expect(dernier(m, SHA2)).rejects.toThrow(/aucune sauvegarde du passage/i);
    expect(m.lignes[cle(A)]).toEqual(LOT_1);
    expect(m.journal).toHaveLength(1);
  });

  it("A écrit et B pas écrit : A défait, B refusé avec un message et intact", async () => {
    const m = deux();
    await lot1(m, A);
    await lot1(m, B);
    await passage(m, A, "avec chapitre", "v2", SHA2);
    const r = await dernier(m, SHA2, [A, B]);
    expect(r.restaures).toBe(1);
    expect(r.divergences).toEqual([
      `${cle(B)} : la sauvegarde la plus récente n'est pas du passage demandé, rien n'est écrit`,
    ]);
    expect(m.lignes[cle(A)]).toEqual(LOT_1);
    expect(m.lignes[cle(B)]).toEqual(LOT_1);
  });

  it("un passage recouvert par un plus récent est refusé", async () => {
    const m = deux();
    await lot1(m, A);
    await passage(m, A, "avec chapitre", "v2", SHA2);
    const r = await dernier(m, SHA1);
    expect(r.restaures).toBe(0);
    expect(r.divergences[0]).toContain("n'est pas du passage demandé");
  });

  it("double lancement : ne remonte pas plus loin", async () => {
    const m = deux();
    await lot1(m, A);
    await passage(m, A, "avec chapitre", "v2", SHA2);
    expect((await dernier(m, SHA2)).restaures).toBe(1);
    expect(await dernier(m, SHA2)).toMatchObject({ restaures: 0, divergences: [] });
    expect(m.lignes[cle(A)]).toEqual(LOT_1);
  });

  it("une sauvegarde sans PLAN_SHA n'est jamais défaite par ce mode", async () => {
    const m = deux();
    await appliquer(m.depot, [proposition(A, ORIGINE, { metaDescription: "ancien" })]);
    await lot1(m, B);
    const r = await dernier(m, SHA1, [A, B]);
    expect(r.restaures).toBe(1);
    expect(r.divergences[0]).toContain(cle(A));
    expect(m.lignes[cle(A)]!.metaDescription).toBe("ancien");
  });

  it("texte modifié depuis : jamais écrasé", async () => {
    const m = deux();
    await lot1(m, A);
    m.lignes[cle(A)]!.metaDescription = "retouché à la main";
    const r = await dernier(m, SHA1);
    expect(r.restaures).toBe(0);
    expect(r.divergences[0]).toContain("modifiés depuis");
    expect(m.lignes[cle(A)]!.metaDescription).toBe("retouché à la main");
  });

  it("restore-dernier puis restore : rend l'original, sans rejouer le passage défait", async () => {
    const m = deux();
    await lot1(m, A);
    await passage(m, A, "avec chapitre", "v2", SHA2);
    await passage(m, A, "v2", "v3", SHA3);
    await dernier(m, SHA3);
    expect(await tout(m)).toMatchObject({ restaures: 2, divergences: [] });
    expect(m.lignes[cle(A)]).toEqual(ORIGINE);
  });
});

describe("--restore", () => {
  it("deux overrides sur la même clé : rend l'original, une relance n'écrit rien", async () => {
    const m = deux();
    await lot1(m, A);
    await passage(m, A, "avec chapitre", "v2", SHA2);
    await passage(m, A, "v2", "v3", SHA3);
    expect(await tout(m)).toMatchObject({ restaures: 3, divergences: [] });
    expect(m.lignes[cle(A)]).toEqual(ORIGINE);
    expect((await tout(m)).restaures).toBe(0);
  });

  /** Restauration telle que l'ancien code la laissait : sans description. */
  const ancienne = (
    m: ReturnType<typeof memoire>,
    action: string,
    ecrit: Champs,
    remis: Champs,
    date = 100,
  ) => {
    Object.assign(m.lignes[cle(A)]!, remis);
    m.journal.push({
      id: `ancienne-${date}`,
      action,
      settingKey: cle(A),
      oldValue: ecrit,
      newValue: remis,
      createdAt: new Date(date),
    });
  };

  it("restauration ancienne : reconnue par ses valeurs, l'override non défait est restauré", async () => {
    const m = deux();
    await lot1(m, A);
    await passage(m, A, "avec chapitre", "v2", SHA2);
    await passage(m, A, "v2", "v3", SHA3);
    ancienne(m, ACTION_RESTAURATION_OVERRIDE, { body: "v3" }, { body: "v2" });
    expect(await tout(m)).toMatchObject({ restaures: 2, divergences: [], refus: false });
    expect(m.lignes[cle(A)]).toEqual(ORIGINE);
  });

  it("override du titre masqué par une restauration ancienne du corps : restauré", async () => {
    const m = deux();
    await lot1(m, A);
    await appliquer(
      m.depot,
      [proposition(A, { metaDescription: "sans financement" }, { metaDescription: "titre 2" })],
      new Set(),
      SHA2,
    );
    await passage(m, A, "avec chapitre", "v2", SHA3);
    ancienne(m, ACTION_RESTAURATION_OVERRIDE, { body: "v2" }, { body: "avec chapitre" });
    expect(await tout(m)).toMatchObject({ restaures: 2, divergences: [] });
    expect(m.lignes[cle(A)]).toEqual(ORIGINE);
  });

  it("une restauration ancienne ne défait qu'une seule sauvegarde", async () => {
    const m = deux();
    await lot1(m, A);
    await passage(m, A, "avec chapitre", "v2", SHA2);
    m.lignes[cle(A)]!.body = "avec chapitre";
    await passage(m, A, "avec chapitre", "v2", SHA3);
    ancienne(m, ACTION_RESTAURATION_OVERRIDE, { body: "v2" }, { body: "avec chapitre" });
    m.lignes[cle(A)]!.body = "v2";
    expect(await tout(m)).toMatchObject({ restaures: 2, divergences: [] });
    expect(m.lignes[cle(A)]).toEqual(ORIGINE);
  });

  it("restauration ancienne inexpliquée : avertissement, refus, rien n'est écrit", async () => {
    const m = deux();
    await lot1(m, A);
    await passage(m, A, "avec chapitre", "v2", SHA2);
    ancienne(m, ACTION_RESTAURATION_OVERRIDE, { body: "autre" }, { body: "v2" });
    const avant = structuredClone(m.lignes[cle(A)]);
    const n = m.journal.length;
    const r = await restaurer(m.depot, new Set([A]), async () => []);
    expect(r.refus).toBe(true);
    expect(r.divergences.join("\n")).toMatch(/restauration ancienne/);
    // L'override douteux reste ; le premier passage, sans doute, est défait.
    expect(r.restaures).toBe(1);
    expect(m.lignes[cle(A)]!.body).toBe(avant!.body);
    expect(m.journal).toHaveLength(n + 1);
  });
});

describe("dates égales", () => {
  it("l'id départage : même résultat quel que soit l'ordre de lecture", async () => {
    const resultats = [];
    for (const inverse of [false, true]) {
      const m = deux();
      await lot1(m, A);
      await passage(m, A, "avec chapitre", "v2", SHA2);
      await passage(m, A, "v2", "v3", SHA3);
      for (const l of m.journal) l.createdAt = new Date(1);
      if (inverse) m.journal.reverse();
      const r = await tout(m);
      resultats.push([r.restaures, m.lignes[cle(A)]!.body]);
    }
    expect(resultats[0]).toEqual(resultats[1]);
  });
});

describe("--restore-dernier : signalements", () => {
  it("un id de --only sans aucune sauvegarde est signalé et refusé", async () => {
    const m = deux();
    await lot1(m, A);
    const r = await dernier(m, SHA1, [A, B]);
    expect(r).toMatchObject({ restaures: 1, refus: true });
    expect(r.divergences).toEqual([`${B} : aucune sauvegarde pour cet id de --only`]);
  });

  it("traduction française de --only : ses liens d'article comptent comme sauvegarde", async () => {
    const m = deux();
    await lot1(m, A);
    m.journal.push({
      id: "lien",
      description: `plan-sha=${SHA1}`,
      action: ACTION_RETRAIT,
      settingKey: "article:art-1",
      oldValue: { "etiquette:t": true },
      newValue: { "etiquette:t": false },
      createdAt: new Date(50),
    });
    m.lignes["article:art-1"] = { "etiquette:t": false };
    const r = await restaurer(m.depot, new Set([B]), async () => [], new Map([["art-1", B]]), SHA1);
    expect(r.divergences).toEqual([]);
  });

  it("sauvegarde sans PLAN_SHA : le message le dit", async () => {
    const m = deux();
    await appliquer(m.depot, [proposition(A, ORIGINE, { metaDescription: "ancien" })]);
    await lot1(m, B);
    const r = await dernier(m, SHA1, [A, B]);
    expect(r.refus).toBe(true);
    expect(r.divergences[0]).toMatch(/n'a pas de PLAN_SHA/);
  });

  it("passage plus récent déjà défait : toujours refusé, le message le dit", async () => {
    const m = deux();
    await lot1(m, A);
    await passage(m, A, "avec chapitre", "v2", SHA2);
    await dernier(m, SHA2);
    const r = await dernier(m, SHA1);
    expect(r).toMatchObject({ restaures: 0, refus: true });
    expect(r.divergences[0]).toMatch(/déjà défaite.*--restore/);
    expect(m.lignes[cle(A)]).toEqual(LOT_1);
  });
});

describe("--restore puis nouvel apply", () => {
  it("retrait, restauration, nouvel apply du même plan, puis retour arrière", async () => {
    const m = deux();
    await lot1(m, A);
    await tout(m);
    expect(await lot1(m, A)).toMatchObject({ ecrits: 1, deja: [], nonConfirmes: [] });
    expect(m.lignes[cle(A)]).toEqual(LOT_1);
    expect((await dernier(m, SHA1)).restaures).toBe(1);
    expect(m.lignes[cle(A)]).toEqual(ORIGINE);
    expect((await dernier(m, SHA1)).restaures).toBe(0);
    expect((await tout(m)).restaures).toBe(0);
    expect(m.lignes[cle(A)]).toEqual(ORIGINE);
  });
});

describe("options de --restore-dernier", () => {
  const only = `--only=${A}`;

  it.each([
    ["absent", []],
    ["vide", ["--plan-sha="]],
    ["incomplet", [`--plan-sha=${SHA1.slice(0, 12)}`]],
    ["faux", [`--plan-sha=${"z".repeat(64)}`]],
    ["répété", [`--plan-sha=${SHA1}`, `--plan-sha=${SHA2}`]],
  ])("--plan-sha %s : refusé", (_cas, args) => {
    expect(() => lireOptions(["--restore-dernier", only, ...args])).toThrow(/--plan-sha/);
  });

  it("complet : accepté, en minuscules", () => {
    const sha = "AB".repeat(32);
    expect(lireOptions(["--restore-dernier", only, `--plan-sha=${sha}`]).planSha).toBe(
      sha.toLowerCase(),
    );
  });
});
