/**
 * Porte « texte du blog via Claude » : interrupteur, plafonds, modèles exacts,
 * réservation, suspension, alertes. Chiffres FICTIFS.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { UnrecoverableError } from "bullmq";

const { sdk, notifyMock, reg } = vi.hoisted(() => ({
  sdk: vi.fn(),
  notifyMock: vi.fn(),
  reg: {
    config: null as null | Record<string, unknown>,
    configErreur: false,
    suspendu: null as unknown,
    lignes: [] as Array<{ id: string; costUsd: number; role?: string }>,
    compteur: 0,
    totaux: [] as number[],
    upserts: [] as unknown[],
    redis: new Map<string, number>(),
    redisSet: new Set<string>(),
    suspenduErreur: false,
  },
}));

vi.mock("@/server/notifications", () => ({ notify: (...a: unknown[]) => notifyMock(...a) }));
vi.mock("@/lib/redis", () => ({
  redis: {
    incr: vi.fn(async (k: string) => {
      reg.redis.set(k, (reg.redis.get(k) ?? 0) + 1);
      return reg.redis.get(k)!;
    }),
    decr: vi.fn(async (k: string) => {
      reg.redis.set(k, (reg.redis.get(k) ?? 0) - 1);
      return reg.redis.get(k)!;
    }),
    expire: vi.fn(async () => 1),
    del: vi.fn(async (k: string) => {
      reg.redisSet.delete(k);
      return 1;
    }),
    set: vi.fn(async (k: string) => {
      if (reg.redisSet.has(k)) return null;
      reg.redisSet.add(k);
      return "OK";
    }),
  },
}));
vi.mock("../anthropic", async (orig) => {
  const real = await orig<typeof import("../anthropic")>();
  return {
    ...real,
    anthropicProvider: { key: "anthropic", supportedRoles: ["text"], generate: sdk },
  };
});
vi.mock("@/lib/prisma", () => {
  const tx = {
    $executeRaw: vi.fn(async () => 1),
    $queryRaw: vi.fn(async (q: { sql: string }) =>
      q.sql.includes("FROM content_gen_jobs WHERE id")
        ? [{ "?column?": 1 }]
        : [{ total: reg.totaux.shift() ?? 0 }],
    ),
    costLedger: {
      // Aucun lot déjà payé dans ces cas.
      aggregate: vi.fn(async () => ({ _count: { _all: 0 }, _sum: { costUsd: null } })),
      create: vi.fn(async ({ data }: { data: { costUsd: number; role?: string } }) => {
        const id = `L${reg.lignes.length + 1}`;
        reg.lignes.push({
          id,
          costUsd: data.costUsd,
          ...(data.role !== undefined ? { role: data.role } : {}),
        });
        return { id };
      }),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        const l = reg.lignes.find((x) => x.id === where.id);
        return l ? { costUsd: l.costUsd } : null;
      }),
      update: vi.fn(
        async ({ where, data }: { where: { id: string }; data: { costUsd: number } }) => {
          reg.lignes.find((x) => x.id === where.id)!.costUsd = data.costUsd;
        },
      ),
    },
    providerConfig: {
      findUnique: vi.fn(async () => ({ currentMonthSpentUsd: reg.compteur })),
      update: vi.fn(async ({ data }: { data: { currentMonthSpentUsd: { increment: number } } }) => {
        reg.compteur += data.currentMonthSpentUsd.increment;
      }),
    },
  };
  return {
    prisma: {
      $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) => {
        const copie = JSON.stringify({ l: reg.lignes, c: reg.compteur });
        try {
          return await fn(tx);
        } catch (e) {
          const o = JSON.parse(copie) as { l: typeof reg.lignes; c: number };
          reg.lignes = o.l;
          reg.compteur = o.c;
          throw e;
        }
      }),
      providerConfig: {
        findUnique: vi.fn(async () => {
          if (reg.configErreur) throw new Error("base KO");
          return reg.config;
        }),
      },
      contentGenConfig: {
        findUnique: vi.fn(async () => {
          if (reg.suspenduErreur) throw new Error("base KO");
          return reg.suspendu === null ? null : { value: reg.suspendu };
        }),
        upsert: vi.fn(async (a: unknown) => {
          reg.upserts.push(a);
        }),
      },
    },
  };
});

import { ProviderError, type GenerationRequest } from "../IProvider";
import {
  BlogClaudeRefusError,
  MODELES,
  assertPlafondsClaude,
  genererTexteBlogClaude,
  interrupteurBlogClaude,
} from "../blog-claude";
import { typeClaudeAutorise } from "../types-claude";
import { __resetAlerteBlogClaudeMemoire } from "../anthropic-credit-alert";
import { __resetAlertesPlafondMemoire } from "../blog-claude-alertes-plafond";
import type { AppelMessages, ReponseMessages } from "../../clients/claude-search";
import {
  constituerDossierPreuves,
  verifierTexteFinal,
  type DossierPreuves,
} from "../../fact-check/verificateur-deux-phases";
import { diagnostiquerJobPlan } from "../../plan-365/reprise";
import { classifyFailure } from "../../recovery/failure-classifier";

const REQ: GenerationRequest = {
  jobId: "job1",
  contentType: "blog_article",
  role: "text",
  systemPrompt: "système",
  userPrompt: "texte utilisateur",
  maxTokens: 1000,
  temperature: 0.7,
  preferredProvider: "openai",
};

function configOk(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    enabled: true,
    monthlyCapUsd: 100,
    extraConfig: {
      blog_claude_daily_cap_usd: 2,
      blog_claude_monthly_cap_usd: 10,
      blog_claude_reserve_qualiopi_usd: 5,
      blog_claude_juge_max_jour: 3,
      ...extra,
    },
  };
}

/** Erreur Anthropic finale « plus aucune clé utilisable » (drapeau posé par le fournisseur). */
function toutesEpuisees(
  code: "quota_exhausted" | "auth_failed",
  extra: Record<string, unknown> = {},
): ProviderError {
  return Object.assign(new ProviderError("fin", code, "anthropic", false), {
    toutesEpuisees: true,
    ...extra,
  });
}

const REPONSE = {
  provider: "anthropic",
  model: "claude-sonnet-5-5",
  output: "texte",
  tokensInput: 100,
  tokensOutput: 50,
  costUsd: 0.001,
  durationMs: 1,
};

beforeEach(() => {
  __resetAlertesPlafondMemoire();
  sdk.mockReset();
  notifyMock.mockReset();
  notifyMock.mockResolvedValue({ ok: true, channels: {} });
  reg.config = configOk();
  reg.configErreur = false;
  reg.suspendu = null;
  reg.suspenduErreur = false;
  reg.lignes = [];
  reg.compteur = 1;
  reg.totaux = [];
  reg.upserts = [];
  reg.redis.clear();
  reg.redisSet.clear();
  __resetAlerteBlogClaudeMemoire();
  process.env["CONTENT_GEN_BLOG_CLAUDE"] = "true";
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => {
  delete process.env["CONTENT_GEN_BLOG_CLAUDE"];
  vi.restoreAllMocks();
});

describe("C20 : plafond par appel (3 $)", () => {
  const large = () => configOk({ blog_claude_daily_cap_usd: 50, blog_claude_monthly_cap_usd: 500 });

  it("un appel au-dessus de 3 $ est refusé avant toute réservation", async () => {
    reg.config = { ...large(), monthlyCapUsd: 1000 };
    const err = await assertPlafondsClaude(REQ, "ecriture", new Date(), 3).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(BlogClaudeRefusError);
    expect((err as BlogClaudeRefusError).code).toBe("plafond_appel");
    expect((err as Error).message).toMatch(/^plafond_appel : /);
    expect(reg.lignes).toHaveLength(0);
  });

  it("le même appel sous 3 $ passe et réserve", async () => {
    reg.config = { ...large(), monthlyCapUsd: 1000 };
    await assertPlafondsClaude(REQ, "ecriture", new Date(), 2.5);
    expect(reg.lignes).toHaveLength(1);
  });
});

describe("C20 : la vérification des faits a son propre plafond (5 $), par la vraie porte de coût", () => {
  const MAINTENANT = new Date("2026-12-23T10:00:00Z");
  const URL_A = "https://www.insee.fr/fr/statistiques/1";
  const large = (extra: Record<string, unknown> = {}) => ({
    ...configOk({
      blog_claude_daily_cap_usd: 30,
      blog_claude_monthly_cap_usd: 300,
      ...extra,
    }),
    monthlyCapUsd: 1000,
  });
  /** 25 phrases de 280 caractères (borne de l'extraction des affirmations). */
  const PHRASES = Array.from({ length: 25 }, (_, i) =>
    `Phrase ${i} : 40 % des entreprises. `.padEnd(281, "x"),
  );
  const VIDE: DossierPreuves = {
    preuves: [],
    refusees: 0,
    recherches: 0,
    coutUsd: 0,
    sources: [],
  };
  const reponse = (stop = "end_turn"): ReponseMessages => ({
    content: [
      {
        type: "web_search_tool_result",
        content: [{ type: "web_search_result", url: URL_A, title: "Source" }],
      },
      { type: "text", text: "[]" },
    ],
    stop_reason: stop,
    usage: {
      input_tokens: 5000,
      output_tokens: 300,
      server_tool_use: { web_search_requests: 2, web_fetch_requests: 1 },
    },
  });
  const verifier = (appeler: AppelMessages, dossier = VIDE, phrases = PHRASES) =>
    verifierTexteFinal(
      { jobId: "job1", contentType: "blog_article", phrases, dossier },
      { appeler },
      MAINTENANT,
    );
  const outilsDe = (appeler: ReturnType<typeof vi.fn>, i = 0) =>
    (appeler.mock.calls[i]![0] as { tools: Array<{ name: string; max_uses: number }> }).tools.map(
      (t) => [t.name, t.max_uses],
    );
  let journal: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    reg.config = large();
    journal = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  it("dossier de preuves accepté (réservation sous 1,50 $, rôle « dossier_preuves »)", async () => {
    const appeler = vi.fn(async () => reponse());
    await constituerDossierPreuves(
      { jobId: "job1", contentType: "blog_article", sujet: "s".repeat(500) },
      { appeler },
      MAINTENANT,
    );
    expect(reg.lignes.map((l) => l.role)).toEqual(["dossier_preuves"]);
    expect(outilsDe(appeler)).toEqual([["web_search", 4]]);
    const ligne = JSON.parse(String(journal.mock.calls[0]![1])) as { reserveUsd: number };
    expect(ligne.reserveUsd).toBeLessThan(1.5);
  });

  it("dossier vide et 25 phrases longues : accepté, entre 3 $ et 5 $, rien de réduit", async () => {
    const appeler = vi.fn(async () => reponse());
    const r = await verifier(appeler);
    expect(r.phrases).toHaveLength(25);
    expect(outilsDe(appeler)).toEqual([
      ["web_search", 6],
      ["web_fetch", 3],
    ]);
    const corps = (appeler.mock.calls[0] as unknown[])[0] as {
      messages: Array<{ content: string }>;
    };
    expect(corps.messages[0]!.content).toContain(`Phrase 25 : « ${PHRASES[24]} »`);
    expect(reg.lignes.map((l) => l.role)).toEqual(["verification_finale"]);
    const [titre, brut] = journal.mock.calls[0]!;
    expect(titre).toBe("[verification-faits] cout");
    const ligne = JSON.parse(String(brut)) as Record<string, number | string>;
    expect(ligne["reserveUsd"]).toBeGreaterThan(3);
    expect(ligne["reserveUsd"]).toBeLessThanOrEqual(5);
    // Coût réel soldé sur la même ligne ; aucun texte d'article dans le journal.
    expect(ligne["reelUsd"]).toBeCloseTo(reg.lignes[0]!.costUsd, 4);
    expect(ligne["jetonsSortie"]).toBe(300);
    expect(String(brut)).not.toContain("entreprises");
  });

  it("reprise à 16 000 jetons acceptée aussi", async () => {
    const appeler = vi
      .fn<AppelMessages>()
      .mockResolvedValueOnce(reponse("max_tokens"))
      .mockResolvedValueOnce(reponse());
    await verifier(appeler);
    expect(appeler.mock.calls.map((c) => c[0]["max_tokens"])).toEqual([15_500, 16_000]);
    expect(reg.lignes).toHaveLength(2);
    const reserves = journal.mock.calls.map(
      (c) => (JSON.parse(String(c[1])) as { reserveUsd: number }).reserveUsd,
    );
    expect(reserves[1]).toBeGreaterThan(reserves[0]!);
    expect(reserves[1]).toBeLessThanOrEqual(5);
  });

  it("au-delà de 5 $ sur ce chemin : refusé avant toute réservation et tout appel", async () => {
    const appeler = vi.fn(async () => reponse());
    const enorme: DossierPreuves = {
      ...VIDE,
      preuves: [
        {
          affirmation: "a",
          chiffre: null,
          url: URL_A,
          titreSource: "t",
          extrait: "e".repeat(200_000),
          consulteLe: MAINTENANT.toISOString(),
          expireLe: "2027-03-01T00:00:00Z",
        },
      ],
    };
    await expect(verifier(appeler, enorme)).rejects.toThrow(/plafond_appel.*limite 5 \$/);
    expect(appeler).not.toHaveBeenCalled();
    expect(reg.lignes).toHaveLength(0);
  });

  it("un appel ordinaire entre 3 $ et 5 $ reste refusé, et n'est pas repris par le plan", async () => {
    const err = (await assertPlafondsClaude(REQ, "ecriture", MAINTENANT, 4).catch(
      (e: unknown) => e,
    )) as BlogClaudeRefusError;
    expect(err).toBeInstanceOf(UnrecoverableError);
    expect(err.code).toBe("plafond_appel");
    expect(reg.lignes).toHaveLength(0);
    expect(classifyFailure(err.message)).toBe("permanent");
    const d = diagnostiquerJobPlan({
      id: "j",
      idSujet: "C001",
      status: "failed",
      errorMessage: err.message,
      retryCount: 0,
    });
    expect([d.reprenable, d.categorie]).toEqual([false, "echec_definitif"]);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, 0, -1])(
    "borne par appel %s : refus",
    async (borne) => {
      await expect(
        assertPlafondsClaude(REQ, "court", MAINTENANT, 0, undefined, borne),
      ).rejects.toMatchObject({ code: "config_invalide" });
      expect(reg.lignes).toHaveLength(0);
    },
  );

  it.each([
    ["plafond_jour", [31, 31], "Plafond du jour"],
    ["plafond_mois", [1, 301], "Plafond du mois"],
  ])(
    "%s : toujours appliqué à la vérification, et repris comme avant",
    async (_c, totaux, texte) => {
      reg.totaux = [...totaux];
      const appeler = vi.fn(async () => reponse());
      const err = (await verifier(appeler).catch((e: unknown) => e)) as Error;
      expect(err.message).toContain(texte);
      expect(appeler).not.toHaveBeenCalled();
      expect(reg.lignes).toHaveLength(0);
      const d = diagnostiquerJobPlan({
        id: "j",
        idSujet: "C001",
        status: "failed",
        errorMessage: err.message,
        retryCount: 0,
      });
      expect([d.reprenable, d.categorie]).toEqual([true, "plafond"]);
    },
  );
});

describe("interrupteur", () => {
  it.each([undefined, "TRUE", "1", "yes", "", "true "])(
    "%j = éteint, SDK jamais appelé",
    async (v) => {
      if (v === undefined) delete process.env["CONTENT_GEN_BLOG_CLAUDE"];
      else process.env["CONTENT_GEN_BLOG_CLAUDE"] = v;
      expect(interrupteurBlogClaude()).toBe(false);
      const err = await genererTexteBlogClaude(REQ, "ecriture").catch((e: unknown) => e);
      expect(err).toBeInstanceOf(UnrecoverableError);
      expect((err as BlogClaudeRefusError).code).toBe("eteint");
      expect(sdk).not.toHaveBeenCalled();
      expect(reg.lignes).toHaveLength(0);
    },
  );
  it('"true" exactement = allumé, relu à chaque appel', async () => {
    expect(interrupteurBlogClaude()).toBe(true);
    process.env["CONTENT_GEN_BLOG_CLAUDE"] = "false";
    expect(interrupteurBlogClaude()).toBe(false);
  });
});

describe("plafonds invalides = refus avant tout appel", () => {
  it.each([
    ['chaîne "5"', "5"],
    ['"abc"', "abc"],
    ["null", null],
    ["Infinity", Infinity],
    ["-1", -1],
    ["0", 0],
    ["absent", undefined],
    ["au-dessus de la borne dure (100,01)", 100.01],
  ])("plafond du jour %s", async (_n, v) => {
    reg.config = configOk({ blog_claude_daily_cap_usd: v });
    await expect(genererTexteBlogClaude(REQ, "ecriture")).rejects.toMatchObject({
      code: "config_invalide",
    });
    expect(sdk).not.toHaveBeenCalled();
    expect(reg.lignes).toHaveLength(0);
  });
  it.each(["5", "abc", null, Infinity, -1, 0, 1000.01])("plafond du mois blog %j", async (v) => {
    reg.config = configOk({ blog_claude_monthly_cap_usd: v });
    await expect(genererTexteBlogClaude(REQ, "ecriture")).rejects.toMatchObject({
      code: "config_invalide",
    });
    expect(sdk).not.toHaveBeenCalled();
  });
  it("ligne absente, fournisseur désactivé, plafond global ≤ 0", async () => {
    reg.config = null;
    await expect(genererTexteBlogClaude(REQ, "ecriture")).rejects.toMatchObject({
      code: "config_invalide",
    });
    reg.config = { ...configOk(), enabled: false };
    await expect(genererTexteBlogClaude(REQ, "ecriture")).rejects.toMatchObject({
      code: "config_invalide",
    });
    reg.config = { ...configOk(), monthlyCapUsd: 0 };
    await expect(genererTexteBlogClaude(REQ, "ecriture")).rejects.toMatchObject({
      code: "config_invalide",
    });
    expect(sdk).not.toHaveBeenCalled();
  });
  it("réserve Qualiopi invalide = refus", async () => {
    for (const v of [-1, "5", null, undefined, Infinity]) {
      reg.config = configOk({ blog_claude_reserve_qualiopi_usd: v });
      await expect(genererTexteBlogClaude(REQ, "ecriture")).rejects.toMatchObject({
        code: "config_invalide",
      });
    }
    expect(sdk).not.toHaveBeenCalled();
  });
  it.each([2.5, "3", 0, -1, null])("blog_claude_juge_max_jour %j non entier = refus", async (v) => {
    reg.config = configOk({ blog_claude_juge_max_jour: v });
    await expect(genererTexteBlogClaude(REQ, "relecture")).rejects.toMatchObject({
      code: "config_invalide",
    });
    expect(sdk).not.toHaveBeenCalled();
  });
  it.each([0, -5, 1.5, NaN, Infinity])("maxTokens %j = refus avant écriture", async (v) => {
    await expect(
      genererTexteBlogClaude({ ...REQ, maxTokens: v }, "ecriture"),
    ).rejects.toMatchObject({
      code: "config_invalide",
    });
    expect(reg.lignes).toHaveLength(0);
    expect(sdk).not.toHaveBeenCalled();
  });
  it("assertPlafondsClaude : interrupteur éteint = refus avant toute écriture", async () => {
    delete process.env["CONTENT_GEN_BLOG_CLAUDE"];
    await expect(assertPlafondsClaude(REQ, "ecriture")).rejects.toMatchObject({ code: "eteint" });
    expect(reg.lignes).toHaveLength(0);
  });
  it("assertPlafondsClaude : les frais fixes (recherches web) s'ajoutent au coût RÉSERVÉ", async () => {
    await assertPlafondsClaude(REQ, "court", new Date(), 0);
    await assertPlafondsClaude(REQ, "court", new Date(), 0.5);
    expect(reg.lignes).toHaveLength(2);
    expect(reg.lignes[1]!.costUsd - reg.lignes[0]!.costUsd).toBeGreaterThanOrEqual(0.49);
  });
  it("assertPlafondsClaude : frais fixes négatifs ou non finis = refus avant écriture", async () => {
    for (const f of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
      await expect(assertPlafondsClaude(REQ, "court", new Date(), f)).rejects.toMatchObject({
        code: "config_invalide",
      });
    }
    expect(reg.lignes).toHaveLength(0);
  });
  it("alerte non envoyée : la clé Redis est libérée pour un nouvel essai", async () => {
    notifyMock.mockResolvedValue({ ok: false });
    const { alerterBlogClaude } = await import("../anthropic-credit-alert");
    await alerterBlogClaude("credit_refuse");
    expect(reg.redisSet.has("blog-claude:alerte:credit_refuse")).toBe(false);
  });
  it("base en erreur = refus", async () => {
    reg.configErreur = true;
    await expect(genererTexteBlogClaude(REQ, "ecriture")).rejects.toMatchObject({
      code: "base_indisponible",
    });
    expect(sdk).not.toHaveBeenCalled();
  });
  it("limite de relectures absente = refus (relecture seulement)", async () => {
    reg.config = configOk({ blog_claude_juge_max_jour: undefined });
    await expect(genererTexteBlogClaude(REQ, "relecture")).rejects.toMatchObject({
      code: "config_invalide",
    });
    sdk.mockResolvedValue(REPONSE);
    await expect(genererTexteBlogClaude(REQ, "ecriture")).resolves.toBeDefined();
  });
});

describe("rôles de la chaîne (L1) : clés neuves, rôle au registre, jugeMaxJour intact", () => {
  it("chaine_opus : Opus 5.5, rôle écrit dans la ligne, aucune relecture comptée", async () => {
    const accord = await assertPlafondsClaude(
      { ...REQ, model: "claude-opus-5-5" },
      "chaine_opus",
      new Date(),
      0.05,
      "redacteur",
    );
    expect(accord.model).toBe("claude-opus-5-5");
    expect(reg.lignes).toHaveLength(1);
    expect(reg.lignes[0]!.role).toBe("redacteur");
    expect([...reg.redis.keys()].some((k) => k.includes("juge"))).toBe(false);
  });
  it("chaine_opus passe même sans limite de relectures configurée (seule `relecture` en a besoin)", async () => {
    reg.config = configOk({ blog_claude_juge_max_jour: undefined });
    await expect(
      assertPlafondsClaude(REQ, "chaine_opus", new Date(), 0, "strateg"),
    ).resolves.toBeDefined();
  });
  it("sans rôle de registre, la ligne n'en porte pas (comportement d'avant)", async () => {
    await assertPlafondsClaude(REQ, "ecriture");
    expect(reg.lignes[0]).not.toHaveProperty("role");
  });
  it("chaine_sonnet refuse un modèle Opus", async () => {
    await expect(
      assertPlafondsClaude({ ...REQ, model: "claude-opus-5-5" }, "chaine_sonnet"),
    ).rejects.toMatchObject({ code: "modele_interdit" });
  });
});

describe("modèles exacts, jamais de temperature", () => {
  it("écriture et court = sonnet 5.5, relecture = opus 5.5", () => {
    expect(MODELES).toEqual({
      ecriture: "claude-sonnet-5-5",
      relecture: "claude-opus-5-5",
      court: "claude-sonnet-5-5",
      chaine_sonnet: "claude-sonnet-5-5",
      chaine_opus: "claude-opus-5-5",
    });
  });
  it("transmet le modèle du rôle, sans temperature ni preferredProvider, avec réservation", async () => {
    sdk.mockResolvedValue(REPONSE);
    await genererTexteBlogClaude(REQ, "relecture");
    const arg = sdk.mock.calls[0]![0] as GenerationRequest;
    expect(arg.model).toBe("claude-opus-5-5");
    expect(arg).not.toHaveProperty("temperature");
    expect(arg).not.toHaveProperty("preferredProvider");
    expect(arg.blogClaudeRole).toBe("relecture");
    expect(arg.reservationId).toBe("L1");
  });
  it.each(["claude-haiku-5-5", "claude-sonnet-4-6", "gpt-4o", "claude-opus-5-5"])(
    "modèle imposé %s ≠ celui du rôle écriture = refus",
    async (m) => {
      await expect(assertPlafondsClaude({ ...REQ, model: m }, "ecriture")).rejects.toMatchObject({
        code: "modele_interdit",
      });
      expect(reg.lignes).toHaveLength(0);
    },
  );
});

describe("réservation et flux coupé", () => {
  it("erreur Anthropic autre que le crédit : relancée telle quelle, la réservation maximale reste (une ligne)", async () => {
    sdk.mockRejectedValue(new ProviderError("coupé", "down", "anthropic", true));
    await expect(genererTexteBlogClaude(REQ, "ecriture")).rejects.toBeInstanceOf(ProviderError);
    expect(sdk).toHaveBeenCalledTimes(1);
    expect(reg.lignes).toHaveLength(1);
    expect(reg.lignes[0]!.costUsd).toBeGreaterThan(0);
    expect(reg.compteur).toBeGreaterThan(1);
  });
  it("quota_exhausted : refus non relançable après comptage du refus de crédit", async () => {
    sdk.mockRejectedValue(toutesEpuisees("quota_exhausted"));
    const err = await genererTexteBlogClaude(REQ, "ecriture").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(BlogClaudeRefusError);
    expect((err as BlogClaudeRefusError).code).toBe("credit_refuse");
    expect(err).toBeInstanceOf(UnrecoverableError);
    expect(reg.redis.get("blog-claude:refus-credit")).toBe(1);
  });
  it("quota_exhausted d'UNE clé sur plusieurs (sans drapeau) : refus, mais ni comptage ni alerte", async () => {
    sdk.mockRejectedValue(new ProviderError("une clé", "quota_exhausted", "anthropic", false));
    for (let i = 0; i < 5; i++) {
      const err = await genererTexteBlogClaude(REQ, "ecriture").catch((e: unknown) => e);
      expect((err as BlogClaudeRefusError).code).toBe("credit_refuse");
    }
    expect(reg.redis.get("blog-claude:refus-credit")).toBeUndefined();
    expect(reg.upserts).toHaveLength(0);
  });
  it("401 de toutes les clés : compté (compteur d'authentification) ; une seule clé refusée : non", async () => {
    sdk.mockRejectedValue(toutesEpuisees("auth_failed", { status: 401 }));
    await genererTexteBlogClaude(REQ, "ecriture").catch(() => undefined);
    expect(reg.redis.get("blog-claude:refus-auth")).toBe(1);
    sdk.mockRejectedValue(
      Object.assign(new ProviderError("une", "auth_failed", "anthropic", false), { status: 403 }),
    );
    await genererTexteBlogClaude(REQ, "ecriture").catch(() => undefined);
    expect(reg.redis.get("blog-claude:refus-auth")).toBe(1);
  });
  it("la porte ne solde PAS elle-même : c'est le fournisseur qui solde (la ligne reste au maximum ici)", async () => {
    // Le fournisseur est simulé : il ne solde rien. Un second solde dans la porte
    // ramenait la ligne SOUS le maximum quand le flux finissait sans `message_delta`.
    sdk.mockResolvedValue({ ...REPONSE, output: "", costUsd: 0.0007 });
    await genererTexteBlogClaude(REQ, "ecriture");
    expect(reg.lignes).toHaveLength(1);
    expect(reg.lignes[0]!.costUsd).toBeGreaterThan(0.0007);
  });
  it("succès : une seule ligne, non retouchée par la porte", async () => {
    sdk.mockResolvedValue(REPONSE);
    await genererTexteBlogClaude(REQ, "ecriture");
    expect(reg.lignes).toHaveLength(1);
    expect(reg.lignes[0]!.costUsd).toBeGreaterThan(0.001);
  });
  it("refus d'écriture de la réservation (base) = aucun appel SDK", async () => {
    reg.totaux = [];
    const { prisma } = await import("@/lib/prisma");
    vi.mocked(prisma.$transaction).mockRejectedValueOnce(new Error("base KO"));
    await expect(genererTexteBlogClaude(REQ, "ecriture")).rejects.toMatchObject({
      code: "base_indisponible",
    });
    expect(sdk).not.toHaveBeenCalled();
  });
});

describe("seuils 80 % / 100 %", () => {
  it("100 % du jour : refus + alerte, rien dépensé", async () => {
    reg.totaux = [2.7, 3];
    await expect(genererTexteBlogClaude(REQ, "ecriture")).rejects.toMatchObject({
      code: "plafond_jour",
    });
    expect(sdk).not.toHaveBeenCalled();
    expect(reg.lignes).toHaveLength(0);
    expect(notifyMock).toHaveBeenCalledTimes(1);
    expect(notifyMock.mock.calls[0]![0]).toMatchObject({ category: "MONITORING_ALERT" });
  });
  it("80 % du jour : appel autorisé + alerte", async () => {
    reg.totaux = [1.7, 3];
    sdk.mockResolvedValue(REPONSE);
    await genererTexteBlogClaude(REQ, "ecriture");
    expect(sdk).toHaveBeenCalledTimes(1);
    expect(notifyMock).toHaveBeenCalledTimes(1);
  });
  it("anti-doublon : deux dépassements = une seule alerte", async () => {
    reg.totaux = [2.7, 3, 2.7, 3];
    await genererTexteBlogClaude(REQ, "ecriture").catch(() => undefined);
    await genererTexteBlogClaude(REQ, "ecriture").catch(() => undefined);
    expect(notifyMock).toHaveBeenCalledTimes(1);
  });
});

describe("suspension et limite de relectures", () => {
  it("drapeau posé = refus sans SDK ; illisible = refus", async () => {
    reg.suspendu = { active: true };
    await expect(genererTexteBlogClaude(REQ, "ecriture")).rejects.toMatchObject({
      code: "suspendu",
    });
    expect(sdk).not.toHaveBeenCalled();
  });
  it("drapeau de suspension illisible = refus, aucune écriture", async () => {
    reg.suspenduErreur = true;
    await expect(genererTexteBlogClaude(REQ, "ecriture")).rejects.toMatchObject({
      code: "base_indisponible",
    });
    expect(sdk).not.toHaveBeenCalled();
    expect(reg.lignes).toHaveLength(0);
  });
  it.each(["", "oui", 1, 0, "false", {}, { active: "false" }, []])(
    "valeur %j = suspendu",
    async (v) => {
      reg.suspendu = v;
      await expect(genererTexteBlogClaude(REQ, "ecriture")).rejects.toMatchObject({
        code: "suspendu",
      });
      expect(sdk).not.toHaveBeenCalled();
    },
  );
  it.each([false, { active: false }])("valeur %j = levé", async (v) => {
    reg.suspendu = v;
    sdk.mockResolvedValue(REPONSE);
    await expect(genererTexteBlogClaude(REQ, "ecriture")).resolves.toBeDefined();
  });
  it("3 refus de crédit : alerte puis drapeau de suspension posé", async () => {
    sdk.mockRejectedValue(toutesEpuisees("quota_exhausted"));
    for (let i = 0; i < 3; i++) {
      await genererTexteBlogClaude(REQ, "ecriture").catch(() => undefined);
    }
    expect(reg.upserts).toHaveLength(1);
    expect(JSON.stringify(reg.upserts[0])).toContain("blog_claude_suspendu");
  });
  it("429 / panne ne comptent pas comme refus de crédit", async () => {
    sdk.mockRejectedValue(new ProviderError("limite", "rate_limited", "anthropic", true));
    for (let i = 0; i < 4; i++) {
      await genererTexteBlogClaude(REQ, "ecriture").catch(() => undefined);
    }
    expect(reg.upserts).toHaveLength(0);
  });
  it("relecture : au-delà de la limite du jour = refus", async () => {
    sdk.mockResolvedValue(REPONSE);
    for (let i = 0; i < 3; i++) await genererTexteBlogClaude(REQ, "relecture");
    await expect(genererTexteBlogClaude(REQ, "relecture")).rejects.toMatchObject({
      code: "juge_limite",
    });
    expect(sdk).toHaveBeenCalledTimes(3);
  });
});

describe("vérification web élargie (AUD-L5b-2) : la porte", () => {
  const GUIDE: GenerationRequest = { ...REQ, contentType: "guide_pilier" };

  it("un guide est refusé sans l'option et admis avec (rôle « verification-web »)", async () => {
    await expect(assertPlafondsClaude(GUIDE, "court")).rejects.toMatchObject({
      code: "config_invalide",
    });
    expect(reg.lignes).toHaveLength(0);
    await assertPlafondsClaude(GUIDE, "court", new Date(), 0, undefined, undefined, {
      plafondJobUsd: 3,
      lot: 0,
    });
    expect(reg.lignes).toEqual([expect.objectContaining({ role: "verification-web" })]);
  });

  it("un type hors liste reste refusé avec l'option", async () => {
    await expect(
      assertPlafondsClaude(
        { ...REQ, contentType: "calculator_roi" },
        "court",
        new Date(),
        0,
        undefined,
        undefined,
        { plafondJobUsd: 3, lot: 0 },
      ),
    ).rejects.toMatchObject({ code: "config_invalide" });
  });

  it("la rédaction d'un guide ne passe PAS à Claude, réglage allumé ou non", async () => {
    process.env["CONTENU_VERIFICATION_WEB_ELARGIE"] = "true";
    try {
      await expect(genererTexteBlogClaude(GUIDE, "ecriture")).rejects.toMatchObject({
        code: "config_invalide",
      });
      expect(typeClaudeAutorise("guide_pilier")).toBe(false);
      expect(sdk).not.toHaveBeenCalled();
    } finally {
      delete process.env["CONTENU_VERIFICATION_WEB_ELARGIE"];
    }
  });
});
