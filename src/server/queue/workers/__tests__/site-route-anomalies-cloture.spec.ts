// @vitest-environment node
/**
 * Détecteur d'anomalies de l'explorateur : ce qu'il ne doit plus signaler, et ce qu'il clôt en fin de passage.
 * La base factice applique les filtres comme Postgres : une valeur vide n'est ni égale ni différente (`<>` et
 * `NOT IN` l'écartent), piège qui ferait taire une règle sur toutes les pages ordinaires.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, unknown>;
const base = vi.hoisted(() => ({
  routes: [] as Array<Record<string, unknown>>,
  anomalies: [] as Array<Record<string, unknown>>,
  /** Lève quand la requête porte cette clé de filtre. */
  panneSur: null as string | null,
  traitement: null as null | ((job: unknown) => Promise<void>),
}));

/** Logique à trois valeurs de SQL : `null` = « inconnu ». */
type Trois = boolean | null;
const et = (l: Trois[]): Trois => (l.includes(false) ? false : l.includes(null) ? null : true);
const ou = (l: Trois[]): Trois => (l.includes(true) ? true : l.includes(null) ? null : false);
const non = (v: Trois): Trois => (v === null ? null : !v);

function champ(v: unknown, f: unknown): Trois {
  if (f === null) return v === null || v === undefined;
  if (typeof f !== "object" || f instanceof Date) return v == null ? null : v === f;
  return et(
    Object.entries(f as Ligne).map(([op, x]): Trois => {
      if (op === "not") return x === null ? v != null : non(champ(v, x));
      if (v === null || v === undefined) return null;
      if (op === "in") return (x as unknown[]).includes(v);
      if (op === "notIn") return !(x as unknown[]).includes(v);
      if (op === "lt") return (v as number) < (x as number);
      if (op === "gt") return (v as number) > (x as number);
      if (op === "startsWith") return String(v).startsWith(String(x));
      if (op === "endsWith") return String(v).endsWith(String(x));
      throw new Error(`opérateur non simulé : ${op}`);
    }),
  );
}
function filtre(l: Ligne, where: Ligne): Trois {
  return et(
    Object.entries(where).map(([k, f]): Trois => {
      const liste = (Array.isArray(f) ? f : [f]) as Ligne[];
      if (k === "OR") return ou(liste.map((w) => filtre(l, w)));
      if (k === "AND") return et(liste.map((w) => filtre(l, w)));
      if (k === "NOT") return non(ou(liste.map((w) => filtre(l, w))));
      // Relation anomalie → route : le filtre porte sur la ligne liée.
      if (k === "siteRoute")
        return filtre(base.routes.find((r) => r["id"] === l["siteRouteId"]) ?? {}, f as Ligne);
      return champ(l[k], f);
    }),
  );
}

vi.mock("bullmq", () => ({
  Worker: class {
    constructor(_nom: string, traitement: (job: unknown) => Promise<void>) {
      base.traitement = traitement;
    }
    on() {}
  },
}));
vi.mock("../../connection", () => ({ getBullConnectionOrThrow: () => ({}) }));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    siteRoute: {
      findMany: async ({ where, take }: { where: Ligne; take?: number }) => {
        if (base.panneSur && base.panneSur in where) throw new Error("panne");
        return base.routes.filter((r) => filtre(r, where) === true).slice(0, take);
      },
    },
    // Doublons : la requête brute est rejouée sur la colonne qu'elle nomme.
    $queryRaw: async (morceaux: TemplateStringsArray) => {
      const sql = morceaux.join("?");
      const colonne = /SELECT (\w+),/.exec(sql)![1]!;
      const cle = { meta_title: "metaTitle", meta_description: "metaDescription", h1: "h1" }[
        colonne
      ]!;
      const vues = new Map<unknown, number>();
      for (const r of base.routes) {
        if (r[cle] == null || r["visibility"] !== "public") continue;
        if (/removed_at IS NULL/.test(sql) && r["removedAt"] !== null) continue;
        if (/is_indexable IS NOT FALSE/.test(sql) && r["isIndexable"] === false) continue;
        vues.set(r[cle], (vues.get(r[cle]) ?? 0) + 1);
      }
      return [...vues].filter(([, n]) => n > 1).map(([v, n]) => ({ [colonne]: v, count: n }));
    },
    siteRouteAnomaly: {
      deleteMany: async ({ where }: { where: Ligne }) => {
        base.anomalies = base.anomalies.filter((a) => filtre(a, where) !== true);
      },
      create: async ({ data }: { data: Ligne }) => {
        base.anomalies.push({ resolvedAt: null, detectedAt: new Date(), ...data });
      },
      updateMany: async ({ where, data }: { where: Ligne; data: Ligne }) => {
        const vises = base.anomalies.filter((a) => filtre(a, where) === true);
        for (const a of vises) Object.assign(a, data);
        return { count: vises.length };
      },
    },
  },
}));

import { computeIndexability, RAISONS_HORS_INDEX } from "@/server/site-explorer/indexability";
import { startSiteRouteAnomalyDetectorWorker } from "../site-route-anomaly-detector-worker";

let n = 0;
const page = (o: Ligne = {}): Ligne => ({
  id: `r${++n}`,
  pathPattern: `/fr/page-${n}`,
  pathRendered: `/fr/page-${n}`,
  visibility: "public",
  type: "static",
  section: "page",
  status: "live",
  httpStatus: 200,
  removedAt: null,
  isIndexable: true,
  noindexReason: null,
  internalLinkCount: 10,
  wordCount: 900,
  metaTitle: `Titre ${n}`,
  metaDescription: `Description ${n}`,
  h1: `H1 ${n}`,
  ogInspectedAt: new Date("2026-12-01"),
  ogImage: "/og.png",
  ogImageStatus: 200,
  ogImageWidth: 1200,
  ogImageHeight: 630,
  ogDeclaredWidth: 1200,
  ogDeclaredHeight: 630,
  ...o,
});
const HIER = new Date("2026-12-27T03:00:00Z");
const anomalie = (type: string, siteRouteId: unknown, o: Ligne = {}): Ligne => ({
  id: `a${++n}`,
  type,
  siteRouteId,
  detectedAt: HIER,
  resolvedAt: null,
  ...o,
});
const passer = async () => {
  startSiteRouteAnomalyDetectorWorker();
  await base.traitement!({});
};
const ouvertes = () =>
  base.anomalies.filter((a) => a["resolvedAt"] === null).map((a) => [a["type"], a["siteRouteId"]]);

beforeEach(() => {
  vi.unstubAllEnvs();
  vi.stubEnv("DATABASE_URL", "postgresql://t:t@localhost:5432/t");
  vi.stubEnv("CONTENT_PILOTAGE_ALERTES", "");
  for (const m of ["log", "warn", "error"] as const)
    vi.spyOn(console, m).mockImplementation(() => {});
  base.routes = [];
  base.anomalies = [];
  base.panneSur = null;
});

describe("ce qui n'est plus signalé", () => {
  it("témoin : une page ordinaire en défaut l'est toujours, même sans raison ni indexabilité connues", async () => {
    const perdue = page({ httpStatus: 404, status: "not_found" });
    const nue = page({ ogImage: null, isIndexable: null });
    base.routes = [perdue, nue];
    await passer();
    expect(ouvertes()).toEqual([
      ["404", perdue["id"]],
      ["og_image_absente", nue["id"]],
    ]);
  });

  it("une route retirée : aucune règle, doublons compris", async () => {
    const mauvaise = {
      removedAt: new Date(),
      wordCount: 5,
      internalLinkCount: 0,
      ogImage: null,
      metaTitle: "même titre",
      metaDescription: "même description",
      h1: "même h1",
    };
    base.routes = [
      page(mauvaise),
      page({ ...mauvaise, httpStatus: 404 }),
      page({ metaTitle: "même titre", metaDescription: "même description", h1: "même h1" }),
    ];
    await passer();
    expect(ouvertes()).toEqual([]);
  });

  it("404 : une page éteinte exprès ; une page hors index pour une autre raison reste signalée", async () => {
    const hors = (noindexReason: string) =>
      page({ httpStatus: 404, status: "not_found", isIndexable: false, noindexReason });
    const technique = hors(RAISONS_HORS_INDEX.fermee);
    const privee = hors(RAISONS_HORS_INDEX.privee);
    base.routes = [hors(RAISONS_HORS_INDEX.eteinte), technique, privee];
    await passer();
    expect(ouvertes()).toEqual([
      ["404", technique["id"]],
      ["404", privee["id"]],
    ]);
  });

  it("404 : les formulaires et pages de connexion publics sont signalés, les liens à jeton nommés ne le sont pas", async () => {
    const perdue = (chemin: string) => {
      const { reason } = computeIndexability({
        pathRendered: chemin,
        pathPattern: chemin,
        section: null,
      });
      expect(reason, chemin).toBe(RAISONS_HORS_INDEX.privee);
      return page({
        pathPattern: chemin,
        pathRendered: chemin,
        httpStatus: 404,
        status: "not_found",
        isIndexable: false,
        noindexReason: reason,
      });
    };
    const publiques = [
      "/fr/reclamations/deposer",
      "/fr/portail/demander-acces",
      "/fr/espace-client/demander-acces",
      "/fr/espace-formateur/connexion",
      "/fr/espace-ressources/connexion",
      "/apporteur/dossier/retrouver",
    ].map(perdue);
    const aJeton = ["/fr/appel/annuler", "/fr/appel/confirme", "/fr/appel/reporter"].map(perdue);
    base.routes = [...publiques, ...aJeton];
    await passer();
    expect(ouvertes()).toEqual(publiques.map((r) => ["404", r["id"]]));
  });

  it("image de partage : les pages hors index", async () => {
    base.routes = [
      page({ isIndexable: false, ogImage: null }),
      page({ isIndexable: false, ogImageStatus: 500 }),
      page({ isIndexable: false, ogImageWidth: 600 }),
      page({ isIndexable: false, ogImage: "https://ailleurs.example/x.png" }),
    ];
    await passer();
    expect(ouvertes()).toEqual([]);
  });

  it("le fichier à télécharger de la galerie n'est pas jugé comme une page (anciens relevés compris)", async () => {
    base.routes = [
      page({
        pathPattern: "/fr/galerie/[slug]/telecharger",
        type: "dynamic_db",
        wordCount: 3,
        internalLinkCount: 0,
      }),
    ];
    await passer();
    expect(ouvertes()).toEqual([]);
  });
});

describe("titres, descriptions et H1 en double", () => {
  const meme = { metaTitle: "même titre", metaDescription: "même description", h1: "même h1" };
  const TYPES = ["duplicate_meta_title", "duplicate_meta_description", "duplicate_h1"];

  it("des pages privées hors index ne sont plus signalées, ni face à une page indexée", async () => {
    base.routes = [
      page({ ...meme, isIndexable: false }),
      page({ ...meme, isIndexable: false }),
      page(meme),
    ];
    base.anomalies = TYPES.map((t) => anomalie(t, base.routes[0]!["id"]));
    await passer();
    expect(ouvertes()).toEqual([]);
  });

  it("témoin : deux pages indexées (ou d'indexabilité inconnue) restent signalées", async () => {
    const a = page(meme);
    const b = page({ ...meme, isIndexable: null });
    base.routes = [a, b, page({ ...meme, isIndexable: false })];
    await passer();
    expect(ouvertes()).toEqual(TYPES.flatMap((t) => [a, b].map((r) => [t, r["id"]])));
  });
});

describe("clôture en fin de passage", () => {
  it("fichier à télécharger : ses anomalies sont closes même en erreur ou règle au plafond, jamais effacées", async () => {
    const fichier = page({
      pathPattern: "/fr/galerie/[slug]/telecharger",
      status: "error",
      httpStatus: 405,
      ogImage: null,
    });
    const sansImage = Array.from({ length: 500 }, () => page({ ogImage: null }));
    base.routes = [fichier, ...sansImage];
    const vieille = anomalie("og_image_absente", fichier["id"]);
    base.anomalies = [vieille];
    await passer();
    expect(base.anomalies).toContain(vieille);
    expect(vieille["resolvedAt"]).toBeInstanceOf(Date);
  });

  it("clôt ce qui n'a pas été revu, garde ce qui l'est, ne supprime rien et ne touche pas une anomalie déjà close", async () => {
    const saine = page();
    const courte = page({ wordCount: 10 });
    base.routes = [saine, courte];
    const corrigee = anomalie("thin_content", saine["id"]);
    const deja = anomalie("404", saine["id"], { resolvedAt: HIER });
    base.anomalies = [corrigee, deja, anomalie("thin_content", courte["id"])];
    await passer();
    expect(ouvertes()).toEqual([["thin_content", courte["id"]]]);
    expect(base.anomalies).toContain(corrigee);
    expect(corrigee["resolvedAt"]).toBeInstanceOf(Date);
    expect(deja["resolvedAt"]).toBe(HIER);
  });

  it("404 puis 503 (ou délai dépassé) : l'anomalie reste ouverte ; 404 puis 200 : elle est close", async () => {
    const enPanne = page({ httpStatus: 503, status: "error" });
    const expiree = page({ httpStatus: null, status: "error" });
    const reparee = page();
    base.routes = [enPanne, expiree, reparee];
    base.anomalies = [enPanne, expiree, reparee].map((r) => anomalie("404", r["id"]));
    await passer();
    expect(ouvertes()).toEqual([
      ["404", enPanne["id"]],
      ["404", expiree["id"]],
    ]);
  });

  it("page en erreur : ses anomalies de contenu restent ouvertes aussi, sauf si la route est retirée", async () => {
    const enPanne = page({ httpStatus: 500, status: "error", wordCount: 10 });
    const retiree = page({ httpStatus: 500, status: "error", removedAt: new Date() });
    base.routes = [enPanne, retiree];
    base.anomalies = [enPanne, retiree].flatMap((r) =>
      ["thin_content", "og_image_absente"].map((t) => anomalie(t, r["id"])),
    );
    await passer();
    expect(ouvertes()).toEqual([
      ["thin_content", enPanne["id"]],
      ["og_image_absente", enPanne["id"]],
    ]);
  });

  it("règle au plafond : rien n'est clos pour elle ; un de moins, la clôture reprend", async () => {
    const saine = page();
    const orphelines = Array.from({ length: 100 }, () => page({ internalLinkCount: 0 }));
    const vieille = anomalie("orphan_page", saine["id"]);
    base.routes = [saine, ...orphelines];
    base.anomalies = [vieille];
    await passer();
    expect(vieille["resolvedAt"]).toBeNull();
    base.routes.pop();
    await passer();
    expect(vieille["resolvedAt"]).toBeInstanceOf(Date);
  });

  it("mesures d'image : le plafond se compte sur les lignes LUES, pas sur les fautives", async () => {
    const vieille = anomalie("og_dimensions_mensongeres", "ailleurs");
    base.routes = Array.from({ length: 500 }, () => page());
    base.anomalies = [vieille];
    await passer();
    expect(vieille["resolvedAt"]).toBeNull();
  });

  it("règle en échec : rien n'est clos pour elle, les autres passent, et le passage finit en échec", async () => {
    const saine = page();
    base.routes = [saine];
    base.panneSur = "internalLinkCount";
    const orpheline = anomalie("orphan_page", saine["id"]);
    const courte = anomalie("thin_content", saine["id"]);
    base.anomalies = [orpheline, courte];
    await expect(passer()).rejects.toThrow("orphan_page");
    expect(orpheline["resolvedAt"]).toBeNull();
    expect(courte["resolvedAt"]).toBeInstanceOf(Date);
  });
});
