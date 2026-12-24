/**
 * Plafond par article de la vérification finale (`CONTENU_PLAFOND_VERIFICATION_V1`, éteint par
 * défaut). La base simulée garde son état : lignes additionnées pour de vrai, annulation si la
 * transaction lève, transactions l'une après l'autre. Les montants viennent du vrai code
 * (`verifierTexteFinal`), seul l'appel réseau est simulé. Chiffres de plafonds FICTIFS.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const reg = vi.hoisted(() => ({
  lignes: [] as Array<{ id: string; jobId: string; costUsd: number; role: string | null }>,
  compteur: 0,
  plafondJob: null as string | null,
  extra: {} as Record<string, number>,
  moisGlobal: 0,
  file: Promise.resolve() as Promise<unknown>,
}));

vi.mock("@/server/notifications", () => ({ notify: vi.fn() }));
vi.mock("@/lib/redis", () => ({
  redis: {
    incr: vi.fn(async () => 1),
    decr: vi.fn(async () => 0),
    expire: vi.fn(async () => 1),
    set: vi.fn(async () => "OK"),
  },
}));
vi.mock("@/lib/prisma", () => {
  const somme = (jobId?: string) =>
    reg.lignes
      .filter((l) => jobId === undefined || l.jobId === jobId)
      .reduce((t, l) => t + l.costUsd, 0);
  const tx = {
    $executeRaw: vi.fn(async () => 1),
    $queryRaw: vi.fn(async (q: { sql: string; values: unknown[] }) => {
      if (q.sql.includes("FROM content_gen_jobs WHERE id")) {
        return [{ plafondJobUsd: reg.plafondJob }];
      }
      // Arrondi à 4 décimales, comme la colonne.
      const jobId = q.sql.includes('"jobId" =') ? String(q.values[0]) : undefined;
      return [{ total: Math.round(somme(jobId) * 1e4) / 1e4 }];
    }),
    costLedger: {
      aggregate: vi.fn(async () => ({ _count: { _all: 0 }, _sum: { costUsd: null } })),
      create: vi.fn(
        async ({ data }: { data: { jobId: string; costUsd: number; role?: string } }) => {
          const id = `L${reg.lignes.length + 1}`;
          reg.lignes.push({
            id,
            jobId: data.jobId,
            costUsd: data.costUsd,
            role: data.role ?? null,
          });
          return { id };
        },
      ),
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
      // Transactions en série, comme sous le verrou consultatif.
      $transaction: vi.fn((fn: (t: typeof tx) => Promise<unknown>) => {
        const resultat = reg.file.then(async () => {
          const copie = JSON.stringify({ l: reg.lignes, c: reg.compteur });
          try {
            return await fn(tx);
          } catch (e) {
            const o = JSON.parse(copie) as { l: typeof reg.lignes; c: number };
            reg.lignes = o.l;
            reg.compteur = o.c;
            throw e;
          }
        });
        reg.file = resultat.catch(() => undefined);
        return resultat;
      }),
      providerConfig: {
        findUnique: vi.fn(async () => ({
          enabled: true,
          monthlyCapUsd: reg.moisGlobal,
          extraConfig: reg.extra,
        })),
      },
      contentGenConfig: { findUnique: vi.fn(async () => null) },
    },
  };
});

import {
  ROLES_PLAFOND_AVANT_RESERVATION,
  ROLE_VERIFICATION_WEB,
  plafondVerificationActif,
  reserverCout,
} from "../blog-claude-ledger";
import { assertPlafondsClaude } from "../blog-claude";
import {
  ROLE_LEDGER_DOSSIER,
  ROLE_LEDGER_VERIFICATION,
  verifierTexteFinal,
  type DossierPreuves,
} from "../../fact-check/verificateur-deux-phases";
import type { ReponseMessages } from "../../clients/claude-search";

const DRAPEAU = "CONTENU_PLAFOND_VERIFICATION_V1";
const PHRASES = Array.from({ length: 25 }, (_, i) =>
  `Phrase ${i + 1} : ${"mot ".repeat(80)}`.slice(0, 280),
);

const dossier = (recherches: number): DossierPreuves => ({
  preuves: [],
  refusees: 0,
  recherches,
  coutUsd: 0,
  sources: [],
});

const reponse = (stop: string = "end_turn"): ReponseMessages =>
  ({
    content: [{ type: "text", text: "[]" }],
    stop_reason: stop,
    usage: { input_tokens: 1000, output_tokens: 500 },
  }) as ReponseMessages;

const appelOk = () => vi.fn(async () => reponse());

function verifier(appeler = appelOk(), recherches = 0) {
  return verifierTexteFinal(
    { jobId: "job1", contentType: "blog_article", phrases: PHRASES, dossier: dossier(recherches) },
    { appeler },
  );
}

/** Ligne déjà inscrite au registre pour l'article. */
function engager(costUsd: number) {
  reg.lignes.push({ id: `E${reg.lignes.length + 1}`, jobId: "job1", costUsd, role: "redacteur" });
}

const total = () => reg.lignes.reduce((t, l) => t + l.costUsd, 0);

const base = {
  jobId: "job1",
  model: "claude-sonnet-5-5",
  tokensInputEstimes: 1000,
  coutMaxUsd: 0.5,
  plafondJourUsd: 90,
  plafondMoisBlogUsd: 900,
  plafondMoisGlobalUsd: 2000,
  reserveQualiopiUsd: 5,
};

beforeEach(() => {
  reg.lignes = [];
  reg.compteur = 10;
  reg.plafondJob = "3";
  reg.moisGlobal = 2000;
  reg.extra = {
    blog_claude_daily_cap_usd: 90,
    blog_claude_monthly_cap_usd: 900,
    blog_claude_reserve_qualiopi_usd: 5,
  };
  reg.file = Promise.resolve();
  vi.stubEnv("CONTENT_GEN_BLOG_CLAUDE", "true");
  vi.stubEnv(DRAPEAU, undefined);
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const refusPlafondJob = { code: "plafond_ou_config", message: expect.stringContaining("du job") };

describe("réglage éteint : comportement inchangé", () => {
  it("éteint : article à 3 $, vérification finale sans dossier refusée comme aujourd'hui", async () => {
    const appeler = appelOk();
    await expect(verifier(appeler)).rejects.toMatchObject(refusPlafondJob);
    expect(reg.lignes).toEqual([]);
    expect(reg.compteur).toBe(10);
    expect(appeler).not.toHaveBeenCalled();
  });

  it("éteint : valeurs « 1 », « TRUE », « true  », vide et absente", async () => {
    for (const valeur of ["1", "TRUE", "true ", "", undefined]) {
      vi.stubEnv(DRAPEAU, valeur);
      expect(plafondVerificationActif()).toBe(false);
      await expect(verifier()).rejects.toMatchObject(refusPlafondJob);
      expect(reg.lignes).toEqual([]);
    }
  });

  it("éteint : 2,05 $ réservés, 0,95 $ engagés passe, 0,96 $ refusé", async () => {
    engager(0.95);
    const accord = vi.fn(assertPlafondsClaude);
    await verifierTexteFinal(
      { jobId: "job1", contentType: "blog_article", phrases: PHRASES, dossier: dossier(4) },
      { appeler: appelOk(), reserver: accord },
    );
    expect((await accord.mock.results[0]!.value).coutReserveUsd).toBe(2.05);
    reg.lignes = [];
    engager(0.96);
    await expect(verifier(appelOk(), 4)).rejects.toMatchObject(refusPlafondJob);
    expect(reg.lignes).toHaveLength(1);
  });
});

describe("réglage allumé : la vérification finale est jugée sur l'engagé avant réservation", () => {
  beforeEach(() => vi.stubEnv(DRAPEAU, "true"));

  it("allumé : article à 3 $, 25 phrases sans dossier, la vérification finale passe", async () => {
    let reserve = 0;
    const appeler = vi.fn(async () => {
      reserve = total();
      return reponse();
    });
    await verifier(appeler);
    expect(reserve).toBe(4.87);
    expect(reg.lignes).toHaveLength(1);
    expect(reg.lignes[0]!.role).toBe(ROLE_LEDGER_VERIFICATION);
    expect(reg.lignes[0]!.costUsd).toBeLessThan(0.1);
  });

  it("allumé : 2,9999 $ engagés passe, 3,00 $ refusé", async () => {
    engager(2.9999);
    await verifier();
    expect(reg.lignes).toHaveLength(2);
    reg.lignes = [];
    engager(3);
    await expect(verifier()).rejects.toMatchObject(refusPlafondJob);
    expect(reg.lignes).toHaveLength(1);
  });

  it("allumé : pire cas par article, moins de 8 $ réservés puis plus rien", async () => {
    engager(2.9999);
    await reserverCout({ ...base, coutMaxUsd: 5, role: ROLE_LEDGER_VERIFICATION });
    expect(total()).toBeCloseTo(7.9999, 4);
    for (const role of [ROLE_LEDGER_VERIFICATION, "redacteur"]) {
      await expect(reserverCout({ ...base, coutMaxUsd: 0.01, role })).rejects.toMatchObject({
        code: "plafond_job",
      });
    }
    expect(total()).toBeLessThan(8);
  });

  it("allumé : les autres rôles gardent la règle d'avant", async () => {
    engager(2.6);
    for (const role of [ROLE_LEDGER_DOSSIER, "redacteur", undefined, ROLE_VERIFICATION_WEB]) {
      await expect(
        reserverCout({ ...base, ...(role !== undefined ? { role } : {}) }),
      ).rejects.toMatchObject({ code: "plafond_job" });
    }
    // La vérification web élargie garde son plafond, même si le rôle passé est celui de la liste.
    await expect(
      reserverCout({
        ...base,
        role: ROLE_LEDGER_VERIFICATION,
        verificationWeb: { plafondJobUsd: 3, lot: 0 },
      }),
    ).rejects.toMatchObject({ code: "plafond_job" });
    expect(reg.lignes).toHaveLength(1);
  });

  it("allumé : deuxième vérification après dépassement refusée", async () => {
    const premiere = await reserverCout({
      ...base,
      coutMaxUsd: 4.87,
      role: ROLE_LEDGER_VERIFICATION,
    });
    reg.lignes.find((l) => l.id === premiere.id)!.costUsd = 3;
    await expect(verifier()).rejects.toMatchObject(refusPlafondJob);
    expect(reg.lignes).toHaveLength(1);
  });

  it("allumé : reprise après une panne, pas de double réservation", async () => {
    const panne = vi.fn(async (): Promise<ReponseMessages> => {
      throw new Error("réseau coupé");
    });
    await expect(verifier(panne)).rejects.toThrow("réseau coupé");
    expect(total()).toBe(4.87);
    await expect(verifier()).rejects.toMatchObject(refusPlafondJob);
    expect(reg.lignes).toHaveLength(1);
  });

  it("allumé : réponse coupée, seconde tentative admise", async () => {
    const reserves: number[] = [];
    const appeler = vi.fn(async () => {
      reserves.push(reg.lignes.at(-1)!.costUsd);
      return reponse(reserves.length === 1 ? "max_tokens" : "end_turn");
    });
    await verifier(appeler);
    expect(reserves).toEqual([4.87, 4.92]);
    expect(reg.lignes).toHaveLength(2);
  });

  it("allumé : deux réservations en même temps, une seule passe", async () => {
    const appeler = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 20));
      return reponse();
    });
    const issues = await Promise.allSettled([verifier(appeler), verifier(appeler)]);
    expect(issues.map((i) => i.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(appeler).toHaveBeenCalledTimes(1);
    expect(reg.lignes).toHaveLength(1);
  });

  it("allumé : plafonds du jour et du mois toujours appliqués", async () => {
    const p = { ...base, coutMaxUsd: 4.87, role: ROLE_LEDGER_VERIFICATION };
    await expect(reserverCout({ ...p, plafondJourUsd: 4 })).rejects.toMatchObject({
      code: "plafond_jour",
    });
    await expect(reserverCout({ ...p, plafondMoisBlogUsd: 4 })).rejects.toMatchObject({
      code: "plafond_mois",
    });
    expect(reg.lignes).toEqual([]);
    expect(reg.compteur).toBe(10);
  });

  it("allumé : plafond par appel et réserve du fournisseur toujours appliqués", async () => {
    await expect(
      assertPlafondsClaude(
        {
          jobId: "job1",
          contentType: "blog_article",
          role: "text",
          systemPrompt: "s",
          userPrompt: "u",
          maxTokens: 1000,
        },
        "court",
        new Date(),
        5,
        ROLE_LEDGER_VERIFICATION,
        5,
      ),
    ).rejects.toMatchObject({ code: "plafond_appel" });
    reg.moisGlobal = 19;
    await expect(verifier()).rejects.toMatchObject({
      message: expect.stringContaining("Qualiopi"),
    });
    expect(reg.lignes).toEqual([]);
  });

  it("allumé : article sans plafond, rien ne change", async () => {
    reg.plafondJob = null;
    engager(50);
    for (const valeur of [undefined, "true"]) {
      vi.stubEnv(DRAPEAU, valeur);
      await verifier();
    }
    expect(reg.lignes).toHaveLength(3);
  });

  it("allumé : plafond de l'article illisible", async () => {
    reg.plafondJob = "abc";
    await expect(reserverCout({ ...base, role: ROLE_LEDGER_VERIFICATION })).rejects.toMatchObject({
      code: "config_invalide",
    });
    expect(reg.lignes).toEqual([]);
  });

  it("le rôle de la liste est bien ROLE_LEDGER_VERIFICATION", () => {
    expect([...ROLES_PLAFOND_AVANT_RESERVATION]).toEqual([ROLE_LEDGER_VERIFICATION]);
  });
});
