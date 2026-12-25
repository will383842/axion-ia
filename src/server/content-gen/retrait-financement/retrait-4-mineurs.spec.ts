/**
 * Défauts mineurs de la relecture de la PR 5003 : rapport et URL d'une restauration interrompue,
 * relance, code de sortie, messages, et les deux trous de tests.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type Depot, type LigneJournal, restaurer } from "./ecriture";
import {
  ACTION_RESTAURATION,
  ACTION_RESTAURATION_OVERRIDE,
  ACTION_RETRAIT,
  type Champs,
  type Table,
} from "./plan";

const A = "3c8b1e86-4407-4edd-8718-709e3754127e";
const B = "8b68b8bb-e1e7-4d1e-8e18-26b7b3045e43";
const ART = "5f0f9a2e-1111-4222-8333-944455556666";
const SHA1 = "1".repeat(64);
const SHA2 = "2".repeat(64);
const trad = (id: string) => `article_translation:${id}`;

const sauvegarde = (
  id: string,
  cle: string,
  avant: Champs,
  apres: Champs,
  sha: string,
  t: number,
): LigneJournal => ({
  id,
  action: ACTION_RETRAIT,
  settingKey: cle,
  oldValue: avant,
  newValue: apres,
  description: `plan-sha=${sha}`,
  createdAt: new Date(t),
});

function memoire(init: Record<string, Champs>, journal: LigneJournal[]) {
  const lignes = structuredClone(init);
  const ecritures: string[] = [];
  let n = 0;
  const depot: Depot = {
    existe: async (action, c) => journal.some((l) => l.action === action && l.settingKey === c),
    lignes: async (actions) => journal.filter((l) => actions.includes(l.action)),
    transaction: (f) =>
      f({
        lire: async (t, id) => (lignes[`${t}:${id}`] ? { ...lignes[`${t}:${id}`]! } : null),
        ecrire: async (t, id, champs) => {
          ecritures.push(`${t}:${id}`);
          Object.assign(lignes[`${t}:${id}`]!, champs);
        },
        journaliser: async (e) => {
          ecritures.push("journal");
          journal.push({ ...e, id: `r-${++n}`, createdAt: new Date(1000 + n) });
        },
      }),
  };
  return { depot, lignes, journal, ecritures };
}

const urlsDe = async (table: Table, ligne: Champs) => [`/${table}/${String(ligne.slug)}`];

const simple = () =>
  memoire({ [trad(A)]: { body: "après", slug: "a" } }, [
    sauvegarde("s1", trad(A), { body: "avant" }, { body: "après" }, SHA1, 1),
  ]);

describe("relance : les URL déjà restaurées sont redonnées sans rien écrire", () => {
  it.each([
    ["restore", null],
    ["restore-dernier", SHA1],
  ])("%s", async (_mode, sha) => {
    const m = simple();
    const un = () => restaurer(m.depot, new Set([A]), urlsDe, new Set(), sha);
    expect((await un()).dejaRestaures).toEqual([]);
    m.ecritures.length = 0;
    const relance = await un();
    expect(relance).toMatchObject({ restaures: 0, refus: false, lignes: [] });
    expect(relance.urls).toEqual(["/article_translation/a"]);
    expect(relance.dejaRestaures).toEqual([`${trad(A)} : /article_translation/a`]);
    expect(m.ecritures).toEqual([]);
  });
});

/** Passage 1 sur la traduction et l'article, passage 2 sur la traduction seule. */
const deuxPassages = (journalEnPlus: LigneJournal[] = []) =>
  memoire(
    {
      [trad(A)]: { body: "lot 2", slug: "a" },
      [`article:${ART}`]: { directAnswer: "lot 1", slug: "art" },
    },
    [
      sauvegarde("t1", trad(A), { body: "origine" }, { body: "lot 1" }, SHA1, 1),
      sauvegarde("a1", `article:${ART}`, { directAnswer: "o" }, { directAnswer: "lot 1" }, SHA1, 2),
      sauvegarde("t2", trad(A), { body: "lot 1" }, { body: "lot 2" }, SHA2, 3),
      ...journalEnPlus,
    ],
  );
const parTrad = new Map([[ART, A]]);

describe("relance : une lecture en échec", () => {
  it("est dite, donne un refus, et n'empêche pas les autres restaurations", async () => {
    const m = memoire({ [trad(B)]: { body: "après", slug: "b" } }, [
      sauvegarde("s1", trad(A), { body: "avant" }, { body: "après" }, SHA1, 1),
      { ...sauvegarde("s2", trad(B), { body: "avant" }, { body: "après" }, SHA1, 2) },
      {
        id: "r1",
        action: ACTION_RESTAURATION,
        settingKey: trad(A),
        oldValue: { body: "après" },
        newValue: { body: "avant" },
        description: "sauvegarde=s1",
        createdAt: new Date(3),
      },
    ]);
    const lireSeul = m.depot.transaction;
    let n = 0;
    m.depot.transaction = (f) => (++n === 1 ? Promise.reject(new Error("lecture")) : lireSeul(f));
    const r = await restaurer(m.depot, new Set([A, B]), urlsDe);
    expect(r).toMatchObject({ restaures: 1, refus: true, urls: ["/article_translation/b"] });
    expect(r.divergences.join()).toContain("à purger à la main");
  });
});

describe("restore-dernier : article visé seulement par sa traduction", () => {
  it("traduction rendue : signalé, sans refus, y compris à la relance", async () => {
    const m = deuxPassages();
    for (const restaures of [1, 0]) {
      const r = await restaurer(m.depot, new Set([A]), urlsDe, parTrad, SHA2);
      expect(r).toMatchObject({ restaures, refus: false });
      expect(r.divergences.join()).toContain(`article:${ART} :`);
    }
  });
  it("article demandé par son id : toujours un refus", async () => {
    const r = await restaurer(deuxPassages().depot, new Set([A, ART]), urlsDe, parTrad, SHA2);
    expect(r.refus).toBe(true);
  });
  it("traduction non rendue (champ modifié depuis) : toujours un refus", async () => {
    const m = deuxPassages();
    m.lignes[trad(A)]!.body = "retouche humaine";
    const r = await restaurer(m.depot, new Set([A]), urlsDe, parTrad, SHA2);
    expect(r.refus).toBe(true);
  });
  it("traduction sans sauvegarde du passage : toujours un refus", async () => {
    const m = deuxPassages([sauvegarde("b", trad(B), { body: "x" }, { body: "y" }, SHA2, 4)]);
    m.lignes[trad(B)] = { body: "y", slug: "b" };
    m.journal.splice(2, 1); // plus de passage 2 pour la traduction
    const r = await restaurer(m.depot, new Set([A, B]), urlsDe, parTrad, SHA2);
    expect(r.refus).toBe(true);
  });
  it("l'article porte aussi une sauvegarde du passage, recouverte : toujours un refus", async () => {
    const m = deuxPassages([
      sauvegarde("a2", `article:${ART}`, { x: 1 }, { x: 2 }, SHA2, 4),
      sauvegarde("a3", `article:${ART}`, { x: 2 }, { x: 3 }, "3".repeat(64), 5),
    ]);
    const r = await restaurer(m.depot, new Set([A]), urlsDe, parTrad, SHA2);
    expect(r.refus).toBe(true);
  });
});

describe("restore simple : un champ demandé non restauré donne un refus", () => {
  const lancer = (m: ReturnType<typeof memoire>) => restaurer(m.depot, new Set([A]), urlsDe);
  it("champ modifié depuis", async () => {
    const m = simple();
    m.lignes[trad(A)]!.body = "retouche";
    expect((await lancer(m)).refus).toBe(true);
  });
  it("ligne introuvable", async () => {
    const m = simple();
    delete m.lignes[trad(A)];
    expect((await lancer(m)).refus).toBe(true);
  });
});

describe("messages", () => {
  const seulArticle = () =>
    memoire({ [`article:${ART}`]: { directAnswer: "après", slug: "art" } }, [
      sauvegarde("a1", `article:${ART}`, { directAnswer: "o" }, { directAnswer: "après" }, SHA1, 1),
    ]);
  it.each([
    ["restore", null],
    ["restore-dernier", SHA1],
  ])("%s : textes d'un article visé par sa seule traduction sautés", async (_mode, sha) => {
    const m = seulArticle();
    const r = await restaurer(m.depot, new Set([A]), urlsDe, parTrad, sha);
    expect(r.divergences).toEqual([expect.stringContaining(`article:${ART} : textes`)]);
    expect(r).toMatchObject({ restaures: 0, refus: false });
    expect(m.ecritures).toEqual([]);
  });
  it("restore : un id de --only sans aucune sauvegarde est dit, sans changer le code", async () => {
    const r = await restaurer(simple().depot, new Set([A, B]), urlsDe);
    expect(r.divergences).toEqual([`${B} : aucune sauvegarde pour cet id de --only`]);
    expect(r).toMatchObject({ restaures: 1, refus: false });
  });
});

describe("une restauration ancienne ne défait qu'une sauvegarde", () => {
  it("deux sauvegardes identiques, deux restaurations sans id : les deux sont défaites", async () => {
    const valeurs = [{ body: "avant" }, { body: "après" }] as const;
    const ancienne = (id: string, t: number): LigneJournal => ({
      id,
      action: ACTION_RESTAURATION,
      settingKey: trad(A),
      oldValue: valeurs[1],
      newValue: valeurs[0],
      createdAt: new Date(t),
    });
    const m = memoire({ [trad(A)]: { body: "après", slug: "a" } }, [
      sauvegarde("s1", trad(A), valeurs[0], valeurs[1], SHA1, 1),
      sauvegarde("s2", trad(A), valeurs[0], valeurs[1], SHA1, 2),
      ancienne("r1", 3),
      ancienne("r2", 4),
    ]);
    expect(await restaurer(m.depot, new Set([A]), urlsDe)).toMatchObject({ restaures: 0 });
    expect(m.ecritures).toEqual([]);
    expect(ACTION_RESTAURATION_OVERRIDE).not.toBe(ACTION_RESTAURATION);
  });
});

// ───────────────────────────── script réel, base simulée ─────────────────────────────

async function lancer(args: string[], panne: "boucle" | "inconnus" | null = null) {
  vi.resetModules();
  vi.doUnmock("./ecriture");
  const rows: Record<string, Champs> = {
    [A]: { id: A, locale: "fr", slug: "a", body: "après" },
    [B]: { id: B, locale: "fr", slug: "b", body: "après" },
  };
  const journal: LigneJournal[] = [
    sauvegarde("s1", trad(A), { body: "avant" }, { body: "après" }, SHA1, 2),
    sauvegarde("s2", trad(B), { body: "avant" }, { body: "après" }, SHA1, 1),
  ];
  const ordres: unknown[] = [];
  let transactions = 0;
  let fini: () => void;
  const fin = new Promise<void>((r) => (fini = r));
  const vide = { findMany: async () => [] };
  const base = {
    articleTranslation: {
      findMany: async () => [],
      findUnique: async ({ where }: { where: { id: string } }) => ({ ...rows[where.id]! }),
      update: async ({ where, data }: { where: { id: string }; data: Champs }) =>
        void Object.assign(rows[where.id]!, data),
    },
    article: vide,
    fAQ: vide,
    jobOffer: {
      findMany: async () => {
        if (panne === "inconnus") throw new Error("panne inconnus");
        return [];
      },
    },
    contentGenAuditLog: {
      findMany: async (q: { where: { action: { in: string[] } }; orderBy: unknown }) => {
        ordres.push(q.orderBy);
        return journal.filter((l) => q.where.action.in.includes(l.action));
      },
      create: async () => ({}),
    },
    $disconnect: async () => fini(),
    $transaction: async (f: (tx: unknown) => Promise<unknown>) => {
      if (panne === "boucle" && ++transactions === 2) throw new Error("panne boucle");
      return f(base);
    },
  };
  vi.doMock("../../../../prisma/generated/client", () => ({
    Prisma: { DbNull: null },
    PrismaClient: class {
      constructor() {
        return base;
      }
    },
  }));
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), "retrait-"));
  const rapport = path.join(dossier, "rapport.md");
  const urls = path.join(dossier, "urls.txt");
  const sorties: string[] = [];
  const noter = (x: unknown) => void sorties.push(String(x));
  vi.spyOn(console, "log").mockImplementation(noter);
  vi.spyOn(console, "error").mockImplementation(noter);
  const argv = process.argv;
  process.argv = ["node", "script", ...args, `--report=${rapport}`, `--urls=${urls}`];
  process.exitCode = 0;
  try {
    await import("../../../../scripts/content-gen/retrait-mentions-financement");
    await fin;
    const lire = (f: string) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8") : null);
    return {
      code: process.exitCode,
      sortie: sorties.join("\n"),
      rapport: lire(rapport),
      urls: lire(urls),
      ordres,
    };
  } finally {
    process.argv = argv;
    process.exitCode = 0;
    fs.rmSync(dossier, { recursive: true, force: true });
  }
}

afterEach(() => void vi.restoreAllMocks());

describe("script : restauration interrompue", () => {
  const args = ["--restore", `--only=${A},${B}`];
  it("erreur dans la boucle après une écriture : fichiers écrits, erreur relancée", async () => {
    const r = await lancer(args, "boucle");
    expect(r.code).toBe(1);
    expect(r.sortie).toContain("panne boucle");
    expect(r.urls).toBe("/fr/blog/a\n");
    expect(r.rapport).toContain("Contenus restaurés : 1");
    expect(r.rapport).toContain("interrompue");
  });
  it("erreur dans inconnusEnBase : fichiers écrits, erreur relancée", async () => {
    const r = await lancer(args, "inconnus");
    expect(r.code).toBe(1);
    expect(r.sortie).toContain("panne inconnus");
    expect(r.urls).toBe("/fr/blog/a\n/fr/blog/b\n");
    expect(r.rapport).toContain("Contenus restaurés : 2");
  });
  it("le journal est lu par date puis id", async () => {
    const r = await lancer(args);
    expect(r.code).toBe(0);
    expect(r.ordres.length).toBeGreaterThan(0);
    for (const o of r.ordres) expect(o).toEqual([{ createdAt: "desc" }, { id: "desc" }]);
  });
});
