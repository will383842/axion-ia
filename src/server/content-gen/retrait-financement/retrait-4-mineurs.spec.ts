/**
 * Défauts mineurs de la relecture de la PR 5003 : rapport et URL d'une restauration interrompue,
 * relance, code de sortie, messages, et les deux trous de tests. Puis, relecture de la PR 5014 : rien
 * n'est compté comme fait sans sa ligne de journal retrouvée hors transaction.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ApplicationInterrompue,
  type Depot,
  type LigneJournal,
  RestaurationInterrompue,
  appliquer,
  restaurer,
} from "./ecriture";
import {
  ACTION_RESTAURATION,
  ACTION_RESTAURATION_OVERRIDE,
  ACTION_RETRAIT,
  type Champs,
  type Proposition,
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
    journalPresent: async (id) => journal.some((l) => l.id === id),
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
          return `r-${n}`;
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

/** La transaction `rang` perd tout ce qu'elle a écrit : sans erreur (coupure muette), ou en rejetant. */
function perdre(m: ReturnType<typeof memoire>, rang: number, rejette: boolean) {
  const reelle = m.depot.transaction;
  let n = 0;
  m.depot.transaction = async (f) => {
    if (++n !== rang) return reelle(f);
    const lignes = structuredClone(m.lignes);
    const nb = m.journal.length;
    const resultat = await reelle(f);
    Object.assign(m.lignes, lignes);
    m.journal.length = nb;
    if (rejette) throw new Error("COMMIT rejeté");
    return resultat;
  };
}

const proposition = (id: string): Proposition => ({
  cle: trad(id),
  table: "article_translation",
  id,
  avant: { body: "avant" },
  apres: { body: "après" },
  ambigus: [],
  conserves: [],
});
const deuxArticles = (body: string, journal: LigneJournal[] = []) =>
  memoire({ [trad(A)]: { body, slug: "a" }, [trad(B)]: { body, slug: "b" } }, journal);
const deuxSauvegardes = () => [
  sauvegarde("s1", trad(A), { body: "avant" }, { body: "après" }, SHA1, 2),
  sauvegarde("s2", trad(B), { body: "avant" }, { body: "après" }, SHA1, 1),
];

describe("rien n'est compté dans la transaction : COMMIT rejeté après une écriture réussie", () => {
  it("apply : 0 écrit, tout est restant", async () => {
    const m = deuxArticles("avant");
    perdre(m, 1, true);
    const e = await appliquer(m.depot, [proposition(A), proposition(B)]).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ApplicationInterrompue);
    expect((e as ApplicationInterrompue).partiel).toEqual({
      ecrits: 0,
      deja: [],
      nonConfirmes: [],
      restants: [trad(A), trad(B)],
    });
  });
  it.each([
    ["restore", null],
    ["restore-dernier", SHA1],
  ])("%s : 0 restauré, URL gardée, tout est restant", async (_mode, sha) => {
    const m = deuxArticles("après", deuxSauvegardes());
    perdre(m, 1, true);
    const e = await restaurer(m.depot, new Set([A, B]), urlsDe, new Set(), sha).catch(
      (x: unknown) => x,
    );
    expect(e).toBeInstanceOf(RestaurationInterrompue);
    expect((e as RestaurationInterrompue).partiel).toMatchObject({
      restaures: 0,
      lignes: [],
      urls: ["/article_translation/a"],
      restants: [`${trad(A)} : body`, `${trad(B)} : body`],
    });
  });
});

describe("COMMIT perdu sans erreur : non confirmé, puis la relance termine sans double écriture", () => {
  it("apply", async () => {
    const m = deuxArticles("avant");
    perdre(m, 1, false);
    const plan = [proposition(A), proposition(B)];
    const r = await appliquer(m.depot, plan, new Set(), SHA1);
    expect(r).toMatchObject({ ecrits: 1, deja: [] });
    expect(r.nonConfirmes).toEqual([
      expect.stringContaining(`${trad(A)} : ligne de journal absente`),
    ]);
    expect(await appliquer(m.depot, [proposition(A)], new Set(), SHA2)).toMatchObject({
      ecrits: 1,
      nonConfirmes: [],
    });
    expect(m.journal.map((l) => l.settingKey)).toEqual([trad(B), trad(A)]);
  });
  it("override : la sauvegarde absente est vue aussi", async () => {
    const m = memoire({ [trad(A)]: { body: "avant", slug: "a" } }, [
      sauvegarde("s0", trad(A), { body: "origine" }, { body: "avant" }, SHA1, 1),
    ]);
    perdre(m, 1, false);
    const r = await appliquer(m.depot, [{ ...proposition(A), surcharges: ["body"] }]);
    expect(r).toMatchObject({ ecrits: 0, deja: [] });
    expect(r.nonConfirmes).toHaveLength(1);
  });
  it("deux passages sur un contenu : le plus ancien attend, la relance défait les deux", async () => {
    const m = deuxPassages();
    perdre(m, 1, false);
    const un = () => restaurer(m.depot, new Set([A]), urlsDe);
    const r = await un();
    expect(r).toMatchObject({ restaures: 0, refus: true, divergences: [] });
    expect(r.nonConfirmes).toEqual([
      expect.stringContaining("sauvegarde t2) : ligne de journal absente"),
      expect.stringContaining("sauvegarde t1) : non tentée"),
    ]);
    expect(await un()).toMatchObject({ restaures: 2, refus: false, nonConfirmes: [] });
    expect(m.lignes[trad(A)]!.body).toBe("origine");
    m.ecritures.length = 0;
    expect(await un()).toMatchObject({ restaures: 0, refus: false });
    expect(m.ecritures).toEqual([]);
  });
});

describe("un contenu n'est pas dit à la fois restauré et déjà restauré auparavant", () => {
  it("deux passages, le dernier déjà défait", async () => {
    const m = deuxPassages();
    await restaurer(m.depot, new Set([A]), urlsDe, new Set(), SHA2);
    const r = await restaurer(m.depot, new Set([A]), urlsDe);
    expect(r).toMatchObject({
      restaures: 1,
      lignes: [`${trad(A)} : body`],
      dejaRestaures: [],
      urls: ["/article_translation/a"],
    });
  });
});

// ───────────────────────────── script réel, base simulée ─────────────────────────────

type Panne = "boucle" | "inconnus" | "commit" | "relecture" | null;
type Etat = { rows: Record<string, Champs>; journal: LigneJournal[] };

const etatRestauration = (): Etat => ({
  rows: {
    [A]: { id: A, locale: "fr", slug: "a", body: "après" },
    [B]: { id: B, locale: "fr", slug: "b", body: "après" },
  },
  journal: deuxSauvegardes(),
});

/** `boucle`, `commit` et `relecture` frappent la 2e transaction (ou sa relecture). */
async function lancer(args: string[], panne: Panne = null, etat: Etat = etatRestauration()) {
  vi.resetModules();
  vi.doUnmock("./ecriture");
  const { rows, journal } = etat;
  const ordres: unknown[] = [];
  let transactions = 0;
  let fini: () => void;
  const fin = new Promise<void>((r) => (fini = r));
  const vide = { findMany: async () => [] };
  const base = {
    articleTranslation: {
      // Le plan lit tout ; les autres lectures filtrent (`where`) et ne servent pas ici.
      findMany: async (q?: object) => (q ? [] : Object.values(structuredClone(rows))),
      findUnique: async ({ where }: { where: { id: string } }) => ({ ...rows[where.id]! }),
      update: async ({ where, data }: { where: { id: string }; data: Champs }) =>
        void Object.assign(rows[where.id]!, data),
    },
    article: vide,
    articleTag: vide,
    contentCitation: vide,
    externalReference: vide,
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
      findFirst: async ({ where }: { where: { action: string; settingKey: string } }) =>
        journal.find((l) => l.action === where.action && l.settingKey === where.settingKey) ?? null,
      findUnique: async ({ where }: { where: { id: string } }) => {
        if (panne === "relecture" && transactions === 2) throw new Error("hôte secret injoignable");
        return journal.find((l) => l.id === where.id) ?? null;
      },
      create: async ({ data }: { data: Omit<LigneJournal, "id" | "createdAt"> }) => {
        const n = journal.length;
        journal.push({ ...structuredClone(data), id: `j-${n}`, createdAt: new Date(1000 + n) });
        return { id: `j-${n}` };
      },
    },
    $disconnect: async () => fini(),
    $transaction: async (f: (tx: unknown) => Promise<unknown>) => {
      const frappe = ++transactions === 2;
      if (panne === "boucle" && frappe) throw new Error("panne boucle");
      const avant = structuredClone(rows);
      const nb = journal.length;
      const resultat = await f(base);
      // Connexion coupée pendant le COMMIT : rien n'est validé, et Prisma ne rejette pas.
      if (panne === "commit" && frappe) {
        Object.assign(rows, avant);
        journal.length = nb;
      }
      return resultat;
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
    expect(r.rapport).toContain("bilan partiel");
    expect(r.rapport).toMatch(new RegExp(`Restants[^#]*- ${trad(B)} : body`));
    expect(r.rapport).not.toMatch(new RegExp(`Restants[^#]*${A}`));
  });
  it("erreur dans inconnusEnBase : fichiers écrits, erreur relancée", async () => {
    const r = await lancer(args, "inconnus");
    expect(r.code).toBe(1);
    expect(r.sortie).toContain("panne inconnus");
    expect(r.urls).toBe("/fr/blog/a\n/fr/blog/b\n");
    expect(r.rapport).toContain("Contenus restaurés : 2");
    // Tout est restauré : seule la recherche des ids a échoué.
    expect(r.rapport).not.toMatch(/partiel|interrompue|Restants/);
    expect(r.rapport).toContain("La recherche des ids de --only");
  });
  it("le journal est lu par date puis id", async () => {
    const r = await lancer(args);
    expect(r.code).toBe(0);
    expect(r.ordres.length).toBeGreaterThan(0);
    for (const o of r.ordres) expect(o).toEqual([{ createdAt: "desc" }, { id: "desc" }]);
  });
});

describe("script : rien n'est annoncé fait sans sa ligne de journal", () => {
  const TEXTE =
    "<p>Nous formons vos équipes sur leurs vrais dossiers. Le financement OPCO est possible. Ensuite nous mesurons les résultats obtenus.</p>";
  const article = (id: string, slug: string): Champs => ({
    id,
    slug,
    locale: "fr",
    title: "Titre",
    excerpt: null,
    body: TEXTE,
    bodyJson: null,
    bodyText: null,
    metaTitle: null,
    metaDescription: null,
    ogImageAlt: null,
  });
  const etatApply = (): Etat => ({
    rows: { [A]: article(A, "a"), [B]: article(B, "b") },
    journal: [],
  });
  const only = `--only=${A},${B}`;
  const planSha = async (etat: Etat) =>
    /PLAN_SHA=([0-9a-f]{64})/.exec((await lancer(["--dry-run", only], null, etat)).sortie)![1]!;

  it.each([
    ["restore", ["--restore"], "commit"],
    ["restore", ["--restore"], "relecture"],
    ["restore-dernier", ["--restore-dernier", `--plan-sha=${SHA1}`], "commit"],
    ["restore-dernier", ["--restore-dernier", `--plan-sha=${SHA1}`], "relecture"],
  ] as const)(
    "%s (%j), panne %s : code 1, id au rapport, URL gardée, relance sûre",
    async (_m, args, panne) => {
      const etat = etatRestauration();
      const r = await lancer([...args, only], panne, etat);
      expect(r.code).toBe(1);
      expect(r.rapport).toContain("Contenus restaurés : 1");
      expect(r.rapport).toMatch(new RegExp(`NON CONFIRMÉS[^#]*- ${trad(B)} `));
      expect(r.sortie).toContain("Restaurés : 1");
      expect(r.sortie).toMatch(/Relancer la même commande/);
      expect(r.sortie + r.rapport).not.toContain("hôte secret");
      expect(r.urls).toBe("/fr/blog/a\n/fr/blog/b\n");
      const relance = await lancer([...args, only], null, etat);
      expect(relance.code).toBe(0);
      expect(relance.rapport).toContain(`Contenus restaurés : ${panne === "commit" ? 1 : 0}`);
      expect(etat.rows[B]!.body).toBe("avant");
      // Deux sauvegardes, une restauration chacune : rien n'est écrit deux fois.
      expect(etat.journal).toHaveLength(4);
    },
  );

  it.each(["commit", "relecture", "boucle"] as const)(
    "apply, panne %s : code 1, id au rapport, URL gardées, relance sûre",
    async (panne) => {
      const etat = etatApply();
      const r = await lancer(["--apply", `--plan-sha=${await planSha(etat)}`, only], panne, etat);
      expect(r.code).toBe(1);
      expect(r.sortie).toContain("Écrits : 1 ");
      const titre = panne === "boucle" ? "Restants" : "NON CONFIRMÉS";
      expect(r.rapport).toMatch(new RegExp(`${titre}[^#]*- ${trad(B)}`));
      expect(r.rapport).toContain("Contenus écrits et confirmés : 1");
      expect(r.sortie).toContain("Relancer un essai à blanc");
      expect(r.sortie + r.rapport).not.toContain("hôte secret");
      expect(r.urls).toBe("/fr/blog/a\n/fr/blog/b\n");
      const relance = await lancer(
        ["--apply", `--plan-sha=${await planSha(etat)}`, only],
        null,
        etat,
      );
      expect(relance.code).toBe(0);
      expect(relance.sortie).toContain(`Écrits : ${panne === "relecture" ? 0 : 1} `);
      expect(etat.rows[B]!.body).not.toContain("OPCO");
      expect(etat.journal.map((l) => l.settingKey).sort()).toEqual([trad(A), trad(B)].sort());
    },
  );

  it("apply sans panne : code 0, rapport sans section d'échec", async () => {
    const etat = etatApply();
    const r = await lancer(["--apply", `--plan-sha=${await planSha(etat)}`, only], null, etat);
    expect(r.code).toBe(0);
    expect(r.sortie).toContain("Écrits : 2 ");
    expect(r.rapport).not.toMatch(/NON CONFIRMÉS|Restants/);
  });
});
