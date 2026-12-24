/** Relecture 475 : jamais plus de 3 tirages PAYÉS par question, moteur et mois. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BlogClaudeRefusError } from "../../../providers/blog-claude-ledger";
import type { MoteurExterne } from "../moteurs";
import { tachePanelGeo } from "../panel";

const Q = [{ id: "Q01", texte: "Quel prestataire peut réaliser un audit IA dans une PME ?" }];
type Ligne = Record<string, unknown> & { date: Date; questionId: string; moteur: string };
type Clef = { key: string };

/** Base en mémoire : la transaction est sérialisée, comme sous le verrou consultatif. */
function base(over: { version?: string; create?: () => Promise<never>; lire?: () => void } = {}) {
  const lignes: Ligne[] = [];
  const config = new Map<string, unknown>([
    ["geo_panel", { actif: true }],
    ["geo_panel_questions", { version: over.version ?? "v1", validee: true, questions: Q }],
  ]);
  const db = {
    contentGenConfig: {
      findUnique: async ({ where }: { where: Clef }) =>
        config.has(where.key) ? { value: structuredClone(config.get(where.key)) } : null,
      upsert: async ({ where, create }: { where: Clef; create: { value: unknown } }) => {
        config.set(where.key, structuredClone(create.value));
        return {};
      },
    },
    geoPanelReponse: {
      findMany: async ({
        where,
      }: {
        where: { date: Date | { gte: Date; lte: Date }; version?: string };
      }) => {
        over.lire?.();
        const w = where.date;
        return lignes.filter(
          (l) =>
            (where.version === undefined || l["version"] === where.version) &&
            (w instanceof Date ? +l.date === +w : l.date >= w.gte && l.date <= w.lte),
        );
      },
      create: async ({ data }: { data: Ligne }) => {
        if (over.create) return over.create();
        const cle = (l: Ligne) => `${+l.date}|${l.questionId}|${String(l["version"])}|${l.moteur}`;
        if (lignes.some((l) => cle(l) === cle(data))) throw new Error("P2002");
        lignes.push(data);
        return { id: 1 };
      },
    },
    $executeRaw: vi.fn(async () => 1),
  };
  let file: Promise<unknown> = Promise.resolve();
  const $transaction = vi.fn((f: (tx: typeof db) => Promise<unknown>) => {
    const p = file.then(() => f(db));
    file = p.catch(() => undefined);
    return p;
  });
  return { lignes, config, db, $transaction, prisma: { ...db, $transaction } as never };
}

const rep = () =>
  ({
    content: [{ type: "text", text: "Aucun nom.", citations: [] }],
    usage: { input_tokens: 10, output_tokens: 10, server_tool_use: { web_search_requests: 1 } },
  }) as never;

const deps = (jour: string, over: Record<string, unknown> = {}) => ({
  appeler: vi.fn(async () => rep()),
  reserver: vi.fn(async () => ({ model: "m", reservation: { id: "r" } }) as never),
  solder: vi.fn(async () => undefined as never),
  creerPorteur: vi.fn(async () => ({ jobId: "j", contentType: "blog_article" })),
  maintenant: () => new Date(`${jour}T08:17:00Z`),
  blogClaudeActif: () => true,
  moteurs: [] as MoteurExterne[],
  ...over,
});

const OUVRES = Array.from({ length: 31 }, (_, i) => `2026-12-${String(i + 1).padStart(2, "0")}`);

describe("panel v2 : tirages payés, jamais plus de 3 par mois", () => {
  beforeEach(() => vi.stubEnv("PANEL_GEO_V2_ENABLED", "true"));
  afterEach(() => vi.unstubAllEnvs());

  it("écriture en échec après paiement, tout le mois : 3 appels au plus", async () => {
    const b = base({ create: async () => Promise.reject(new Error("base en panne")) });
    const appeler = vi.fn(async () => rep());
    for (const j of OUVRES) await tachePanelGeo({ prisma: b.prisma, ...deps(j, { appeler }) });
    expect(appeler).toHaveBeenCalledTimes(3);
  });

  it("appel parti puis en erreur (délai, usage absent) : compté aussi ; moteur externe compris", async () => {
    const b = base();
    const appeler = vi.fn(async () => Promise.reject(new Error("délai dépassé")));
    const interroger = vi.fn(async () => Promise.reject(new Error("Usage absent")));
    const moteurs = [{ id: "openai", coutMaxUsd: () => 0.1, interroger }];
    for (const j of OUVRES)
      await tachePanelGeo({ prisma: b.prisma, ...deps(j, { appeler, moteurs }) });
    expect(appeler).toHaveBeenCalledTimes(3);
    expect(interroger).toHaveBeenCalledTimes(3);
  });

  it("une question toujours en échec ne gèle pas son moteur (relecture 478, B1)", async () => {
    const b = base();
    const questions = Array.from({ length: 30 }, (_, i) => ({
      id: `Q${String(i + 1).padStart(2, "0")}`,
      texte: `Question numéro ${i + 1} du panel ?`,
    }));
    b.config.set("geo_panel_questions", { version: "v1", validee: true, questions });
    const vus = new Map<string, number>();
    const appeler = vi.fn(async (c: { messages: ReadonlyArray<{ content: unknown }> }) => {
      const t = String(c.messages[0]!.content);
      vus.set(t, (vus.get(t) ?? 0) + 1);
      if (t.includes("numéro 1 ")) throw new Error("Recherche web indisponible");
      return rep();
    });
    for (const j of OUVRES) await tachePanelGeo({ prisma: b.prisma, ...deps(j, { appeler }) });
    expect(vus.get(questions[0]!.texte)).toBe(3);
    expect(Math.max(...vus.values())).toBe(3);
    expect(new Set(b.lignes.map((l) => l.questionId)).size).toBe(29);
    expect(b.lignes.length).toBeGreaterThanOrEqual(80);
  });

  it("rejeu le même jour après un échec : rien n'est reposé", async () => {
    const b = base();
    const appeler = vi.fn(async () => Promise.reject(new Error("délai dépassé")));
    for (let i = 0; i < 3; i++)
      await tachePanelGeo({ prisma: b.prisma, ...deps("2026-12-01", { appeler }) });
    expect(appeler).toHaveBeenCalledTimes(1);
  });

  it("deux workers en même temps : un seul appel, la réservation de l'autre soldée à zéro", async () => {
    const b = base();
    const appeler = vi.fn(async () => rep());
    const solder = vi.fn(async () => undefined as never);
    const r = await Promise.all(
      [1, 2].map(() =>
        tachePanelGeo({ prisma: b.prisma, ...deps("2026-12-01", { appeler, solder }) }),
      ),
    );
    expect(appeler).toHaveBeenCalledTimes(1);
    expect(solder).toHaveBeenCalledWith("r", 0, { input: 0, output: 0 });
    // Le tirage pris par l'autre n'est pas une panne.
    for (const x of r) expect(x).toMatchObject({ issue: "fait", arret: null });
  });

  it("nouvelle version de la liste en cours de mois : le compte de la question continue", async () => {
    const b = base();
    const appeler = vi.fn(async () => rep());
    for (const j of OUVRES) {
      if (j === "2026-12-20")
        b.config.set("geo_panel_questions", { version: "v2", validee: true, questions: Q });
      await tachePanelGeo({ prisma: b.prisma, ...deps(j, { appeler }) });
    }
    expect(appeler).toHaveBeenCalledTimes(3);
  });

  it("plafond atteint : le tirage n'est pas consommé", async () => {
    const b = base();
    const reserver = vi.fn(async () => {
      throw new BlogClaudeRefusError("plafond", "plafond_jour");
    });
    await tachePanelGeo({ prisma: b.prisma, ...deps("2026-12-01", { reserver }) });
    const appeler = vi.fn(async () => rep());
    await tachePanelGeo({ prisma: b.prisma, ...deps("2026-12-01", { appeler }) });
    expect(appeler).toHaveBeenCalledTimes(1);
  });

  it("registre illisible : aucun appel, la réservation est rendue", async () => {
    const b = base();
    b.$transaction.mockRejectedValue(new Error("base en panne"));
    const d = deps("2026-12-01");
    expect(await tachePanelGeo({ prisma: b.prisma, ...d })).toMatchObject({
      posees: 0,
      arret: "appel_en_echec",
    });
    expect(d.appeler).not.toHaveBeenCalled();
    expect(d.solder).toHaveBeenCalledWith("r", 0, { input: 0, output: 0 });
  });

  it("colonnes absentes (migration pas encore passée) : sauté AVANT toute dépense", async () => {
    const b = base({
      lire: () => {
        throw Object.assign(new Error("column does not exist"), { code: "P2022" });
      },
    });
    const d = deps("2026-12-01");
    expect(await tachePanelGeo({ prisma: b.prisma, ...d })).toEqual({
      tache: "panel-geo",
      issue: "saute",
      motif: "colonnes_v2_absentes",
      anormal: true,
    });
    expect(d.reserver).not.toHaveBeenCalled();
  });

  it("éteint : aucun registre, aucune transaction", async () => {
    vi.stubEnv("PANEL_GEO_V2_ENABLED", "");
    const b = base();
    await tachePanelGeo({ prisma: b.prisma, ...deps("2026-12-01") });
    expect(b.$transaction).not.toHaveBeenCalled();
    expect([...b.config.keys()]).toEqual(["geo_panel", "geo_panel_questions"]);
  });
});
