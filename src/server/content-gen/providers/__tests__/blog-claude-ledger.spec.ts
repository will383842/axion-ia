/**
 * Registre de coût du blog : minuit de Paris (changements d'heure), réservation
 * sous verrou, plafonds, réserve Qualiopi, solde idempotent. Chiffres FICTIFS.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

interface Etat {
  lignes: Array<{
    id: string;
    costUsd: number;
    tokensInput: number;
    tokensOutput: number;
    role?: string;
  }>;
  compteur: number;
  verrous: number;
  totaux: number[];
  echecBase: boolean;
  jobExiste: boolean;
  jobCap: number | null;
  /** Type réel du job : la ligne n'est rendue que si la requête l'admet. Null = ignoré. */
  typeJob: string | null;
  /** Somme des coûts déjà inscrits pour le job (null = au-dessus de `jobCap`). */
  coutJob: number | null;
  /** Part du cumul gardée après une panne (rôle « doute: »). */
  douteJob: number;
  ordre: string[];
  sqls: string[];
  options: unknown[];
  /** Lignes lues hors transaction (cumul d'un job). */
  registre: Array<{ costUsd: number; role: string | null; jobId?: string }>;
  /** Lectures « déjà payé » faites dans la transaction. */
  lecturesRegistre: number;
}
const etat: Etat = {
  lignes: [],
  compteur: 0,
  verrous: 0,
  totaux: [],
  echecBase: false,
  jobExiste: true,
  jobCap: null,
  typeJob: null,
  coutJob: null,
  douteJob: 0,
  ordre: [],
  sqls: [],
  options: [],
  registre: [],
  lecturesRegistre: 0,
};

vi.mock("@/lib/prisma", () => {
  const tx = {
    $executeRaw: vi.fn(async () => {
      etat.verrous += 1;
      etat.ordre.push("verrou");
      return 1;
    }),
    $queryRaw: vi.fn(async (q: { sql: string; values: unknown[] }) => {
      etat.sqls.push(q.sql);
      if (q.sql.includes("FROM content_gen_jobs WHERE id")) {
        etat.ordre.push("job");
        if (etat.typeJob !== null && !q.values.includes(etat.typeJob)) return [];
        return etat.jobExiste
          ? [{ plafondJobUsd: etat.jobCap === null ? null : String(etat.jobCap) }]
          : [];
      }
      if (q.sql.includes('"jobId" ='))
        return [{ total: etat.coutJob ?? (etat.jobCap ?? 0) + 1, doute: etat.douteJob }];
      etat.ordre.push("cumul");
      return [{ total: etat.totaux.shift() ?? 0 }];
    }),
    costLedger: {
      groupBy: vi.fn(
        async ({
          where,
        }: {
          where: { jobId: string; role: { startsWith: string }; costUsd: { gt: number } };
        }) => {
          etat.lecturesRegistre += 1;
          etat.ordre.push("lecture");
          const lues = etat.registre.filter(
            (l) =>
              (where.jobId === undefined || (l.jobId ?? "job1") === where.jobId) &&
              l.role !== null &&
              l.role.startsWith(where.role.startsWith) &&
              l.costUsd > where.costUsd.gt,
          );
          return [...new Set(lues.map((l) => l.role))].map((role) => {
            const duRole = lues.filter((l) => l.role === role);
            return {
              role,
              _count: { _all: duRole.length },
              _sum: { costUsd: duRole.reduce((t, l) => t + l.costUsd, 0) },
            };
          });
        },
      ),
      create: vi.fn(async ({ data }: { data: { costUsd: number; role?: string } }) => {
        etat.ordre.push("insertion");
        const id = `L${etat.lignes.length + 1}`;
        etat.lignes.push({
          id,
          costUsd: data.costUsd,
          tokensInput: 0,
          tokensOutput: 0,
          ...(data.role !== undefined ? { role: data.role } : {}),
        });
        return { id };
      }),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        const l = etat.lignes.find((x) => x.id === where.id);
        return l ? { costUsd: l.costUsd } : null;
      }),
      update: vi.fn(
        async ({ where, data }: { where: { id: string }; data: Record<string, number> }) => {
          const l = etat.lignes.find((x) => x.id === where.id)!;
          if (data["costUsd"] !== undefined) l.costUsd = data["costUsd"];
        },
      ),
    },
    providerConfig: {
      findUnique: vi.fn(async () => ({ currentMonthSpentUsd: etat.compteur })),
      update: vi.fn(async ({ data }: { data: { currentMonthSpentUsd: { increment: number } } }) => {
        etat.compteur += data.currentMonthSpentUsd.increment;
      }),
    },
  };
  type FiltreRole = { role: null } | { NOT: { role: { startsWith: string } } };
  return {
    prisma: {
      costLedger: {
        // Même sémantique que SQL : `role <> 'x'` écarte aussi les NULL.
        aggregate: vi.fn(async ({ where }: { where: { OR?: FiltreRole[] } }) => ({
          _sum: {
            costUsd: etat.registre
              .filter(
                (l) =>
                  !where.OR ||
                  where.OR.some((f) =>
                    "NOT" in f
                      ? l.role !== null && !l.role.startsWith(f.NOT.role.startsWith)
                      : l.role === null,
                  ),
              )
              .reduce((t, l) => t + l.costUsd, 0),
          },
        })),
      },
      $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>, opts?: unknown) => {
        etat.options.push(opts);
        if (etat.echecBase) throw new Error("base KO");
        const copie = JSON.stringify({ l: etat.lignes, c: etat.compteur });
        try {
          return await fn(tx);
        } catch (e) {
          const o = JSON.parse(copie) as { l: Etat["lignes"]; c: number };
          etat.lignes = o.l;
          etat.compteur = o.c;
          throw e;
        }
      }),
    },
  };
});

import {
  BlogClaudeRefusError,
  debutMoisParis,
  jourParis,
  minuitParis,
  reserverCout,
  solderReservation,
  auCentimeSuperieur,
  TRANSACTION_MAX_WAIT_MS,
  TRANSACTION_TIMEOUT_MS,
  coutCumuleJobUsd,
  coutHorsVerificationWebJobUsd,
} from "../blog-claude-ledger";
import { verifierBudgetJob } from "../../queue/reprise-et-budget";

const base = {
  jobId: "job1",
  model: "claude-sonnet-5-5",
  tokensInputEstimes: 1000,
  coutMaxUsd: 0.05,
  plafondJourUsd: 2,
  plafondMoisBlogUsd: 10,
  plafondMoisGlobalUsd: 100,
  reserveQualiopiUsd: 5,
};

beforeEach(() => {
  etat.lignes = [];
  etat.compteur = 10;
  etat.verrous = 0;
  etat.totaux = [];
  etat.echecBase = false;
  etat.jobExiste = true;
  etat.jobCap = null;
  etat.douteJob = 0;
  etat.typeJob = null;
  etat.coutJob = null;
  etat.ordre = [];
  etat.sqls = [];
  etat.options = [];
  etat.registre = [];
  etat.lecturesRegistre = 0;
});

describe("minuit de Paris", () => {
  const iso = (d: Date) => d.toISOString();
  it("changement d'heure de printemps (2026-03-29) : 22:30 et 23:30 UTC", () => {
    // Le 29 mars à 22:30 UTC il est 00:30 le 30 (UTC+2) : minuit = 29 mars 22:00 UTC.
    expect(iso(minuitParis(new Date("2026-03-29T22:30:00Z")))).toBe("2026-03-29T22:00:00.000Z");
    expect(iso(minuitParis(new Date("2026-03-29T23:30:00Z")))).toBe("2026-03-29T22:00:00.000Z");
    // La veille (UTC+1) : 22:30 UTC = 23:30 Paris le 28 → minuit = 27 mars 23:00 UTC.
    expect(iso(minuitParis(new Date("2026-03-28T22:30:00Z")))).toBe("2026-03-27T23:00:00.000Z");
    expect(iso(minuitParis(new Date("2026-03-28T23:30:00Z")))).toBe("2026-03-28T23:00:00.000Z");
  });
  it("changement d'heure d'automne (2026-10-25) : 22:30 et 23:30 UTC", () => {
    expect(iso(minuitParis(new Date("2026-10-24T22:30:00Z")))).toBe("2026-10-24T22:00:00.000Z");
    // 25 oct 22:30 UTC = 23:30 Paris (UTC+1) → minuit du 25 = 24 oct 22:00 UTC.
    expect(iso(minuitParis(new Date("2026-10-25T22:30:00Z")))).toBe("2026-10-24T22:00:00.000Z");
    // 25 oct 23:30 UTC = 00:30 le 26 (UTC+1) → minuit = 25 oct 23:00 UTC.
    expect(iso(minuitParis(new Date("2026-10-25T23:30:00Z")))).toBe("2026-10-25T23:00:00.000Z");
  });
  it("début de mois et jour de Paris", () => {
    expect(iso(debutMoisParis(new Date("2026-03-31T23:30:00Z")))).toBe("2026-03-31T22:00:00.000Z");
    expect(jourParis(new Date("2026-10-25T23:30:00Z"))).toBe("2026-10-26");
  });
});

describe("reserverCout", () => {
  it("pose UNE ligne et avance le compteur, sous verrou", async () => {
    etat.totaux = [0.5, 3];
    const r = await reserverCout(base);
    expect(r.id).toBe("L1");
    expect(etat.lignes).toHaveLength(1);
    expect(etat.compteur).toBeCloseTo(10.05);
    expect(etat.verrous).toBe(1);
  });
  it("dépassement du jour = refus et transaction annulée (aucune ligne)", async () => {
    etat.totaux = [2.01, 3];
    await expect(reserverCout(base)).rejects.toMatchObject({ code: "plafond_jour" });
    expect(etat.lignes).toHaveLength(0);
    expect(etat.compteur).toBe(10);
  });
  it("dépassement du mois du blog = refus", async () => {
    etat.totaux = [0.5, 10.5];
    await expect(reserverCout(base)).rejects.toMatchObject({ code: "plafond_mois" });
    expect(etat.lignes).toHaveLength(0);
  });
  it("réserve Qualiopi entamée = refus", async () => {
    etat.totaux = [0.1, 0.1];
    etat.compteur = 95; // 95 + 0,05 + 0,15 > 100 − 5
    await expect(reserverCout(base)).rejects.toMatchObject({ code: "reserve_qualiopi" });
    expect(etat.lignes).toHaveLength(0);
  });
  it("réservations douteuses : hors du plafond de l'article, dans la limite de 3 $", async () => {
    etat.jobCap = 3;
    etat.coutJob = 4;
    etat.douteJob = 2;
    await expect(reserverCout(base)).resolves.toBeDefined();
    etat.coutJob = 7;
    etat.douteJob = 7;
    await expect(reserverCout(base)).rejects.toMatchObject({ code: "plafond_job" });
  });

  it("plafond par job : refus `plafond_job` quand le cumul du job le dépasse", async () => {
    etat.jobCap = 0.5;
    await expect(reserverCout(base)).rejects.toMatchObject({ code: "plafond_job" });
    expect(etat.compteur).toBe(10);
  });

  it("job inconnu ou d'un autre type = refus, aucune ligne écrite", async () => {
    etat.jobExiste = false;
    await expect(reserverCout(base)).rejects.toMatchObject({ code: "config_invalide" });
    expect(etat.lignes).toHaveLength(0);
    expect(etat.compteur).toBe(10);
    expect(etat.sqls[0]).toContain("content_gen_jobs");
    expect(etat.sqls[0]).toContain('"contentType"');
  });
  it("SQL des cumuls : fournisseur anthropic et filtre sur les types du blog ; ordre insertion → cumuls", async () => {
    etat.totaux = [0.5, 3];
    await reserverCout(base);
    const cumuls = etat.sqls.filter((q) => q.includes("SUM("));
    expect(cumuls).toHaveLength(2);
    for (const q of cumuls) {
      expect(q).toContain("provider::text = 'anthropic'");
      expect(q).toContain('"contentType"::text IN');
    }
    expect(etat.ordre).toEqual(["verrou", "job", "insertion", "cumul", "cumul"]);
  });
  it("la réservation est arrondie au centime supérieur", async () => {
    expect(auCentimeSuperieur(0.0412)).toBe(0.05);
    expect(auCentimeSuperieur(0.05)).toBe(0.05);
    etat.totaux = [0.1, 0.1];
    await reserverCout({ ...base, coutMaxUsd: 0.0412 });
    expect(etat.lignes[0]!.costUsd).toBe(0.05);
    expect(etat.compteur).toBeCloseTo(10.05);
  });
  it("transaction aux délais explicites", async () => {
    etat.totaux = [0.1, 0.1];
    await reserverCout(base);
    expect(etat.options[0]).toEqual({
      maxWait: TRANSACTION_MAX_WAIT_MS,
      timeout: TRANSACTION_TIMEOUT_MS,
    });
  });
  it("base en erreur = refus (UnrecoverableError)", async () => {
    etat.echecBase = true;
    const err = await reserverCout(base).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(BlogClaudeRefusError);
    expect((err as BlogClaudeRefusError).code).toBe("base_indisponible");
    expect((err as Error).name).toBe("BlogClaudeRefusError");
  });
});

describe("vérification web élargie (AUD-L5b-2)", () => {
  const option = { verificationWeb: { plafondJobUsd: 3, lot: 0 }, role: "verification-web" };

  it("un guide est refusé sans l'option et admis avec", async () => {
    etat.typeJob = "guide_pilier";
    await expect(reserverCout(base)).rejects.toMatchObject({ code: "config_invalide" });
    etat.totaux = [0.1, 0.1];
    etat.coutJob = 0.5;
    await expect(reserverCout({ ...base, ...option })).resolves.toMatchObject({ id: "L1" });
  });

  it("un type hors liste reste refusé, même avec l'option", async () => {
    etat.typeJob = "calculator_roi";
    await expect(reserverCout({ ...base, ...option })).rejects.toMatchObject({
      code: "config_invalide",
    });
    expect(etat.lignes).toHaveLength(0);
  });

  it("plafond de 3 $ par contenu : égal admis, au-dessus refusé `plafond_job`", async () => {
    etat.coutJob = 3;
    etat.totaux = [0.1, 0.1];
    await expect(reserverCout({ ...base, ...option })).resolves.toBeDefined();
    etat.coutJob = 3.01;
    await expect(reserverCout({ ...base, ...option })).rejects.toMatchObject({
      code: "plafond_job",
    });
  });

  it("jamais au-dessus de 3 $, et le plafond plus bas du job l'emporte", async () => {
    etat.coutJob = 3.5;
    await expect(
      reserverCout({ ...base, verificationWeb: { plafondJobUsd: 10, lot: 0 } }),
    ).rejects.toMatchObject({ code: "plafond_job" });
    etat.jobCap = 0.5;
    etat.coutJob = 1;
    await expect(reserverCout({ ...base, ...option })).rejects.toMatchObject({
      code: "plafond_job",
    });
  });
});

describe("vérification web payée une seule fois (AUD-L5b-6)", () => {
  const payee = { costUsd: 0.4, role: "verification-web" };
  const avecLot = (lot: number) => ({
    ...base,
    role: "verification-web",
    verificationWeb: { plafondJobUsd: 3, lot },
  });
  beforeEach(() => {
    etat.typeJob = "guide_pilier";
    etat.coutJob = 0.5;
    etat.totaux = [0.1, 0.1];
  });

  it("lot 0 : refusé `verification_deja_payee` si une ligne payée existe, rien d'ajouté", async () => {
    etat.registre = [payee];
    await expect(reserverCout(avecLot(0))).rejects.toMatchObject({
      code: "verification_deja_payee",
    });
    expect(etat.lignes).toHaveLength(0);
    expect(etat.compteur).toBe(10);
  });

  it("lot 1 : admis après un lot payé, refusé après deux", async () => {
    etat.registre = [payee];
    await expect(reserverCout(avecLot(1))).resolves.toMatchObject({ id: "L1" });
    etat.registre = [payee, payee];
    await expect(reserverCout(avecLot(1))).rejects.toMatchObject({
      code: "verification_deja_payee",
    });
  });

  it("lot 0 soldé à zéro, lot 1 payé : le lot 1 n'est jamais repayé, le lot 0 reste permis", async () => {
    etat.registre = [
      { costUsd: 0, role: "verification-web:0" },
      { costUsd: 0.4, role: "verification-web:1" },
    ];
    await expect(reserverCout(avecLot(1))).rejects.toMatchObject({
      code: "verification_deja_payee",
      chiffres: { cumulUsd: 0.4 },
    });
    await expect(reserverCout(avecLot(0))).resolves.toMatchObject({ id: "L1" });
  });

  it("le rang du lot est écrit dans le rôle du registre", async () => {
    await reserverCout(avecLot(1));
    expect(etat.lignes.map((l) => l.role)).toEqual(["verification-web:1"]);
  });

  it("une réservation soldée à zéro ou d'un autre rôle ne bloque pas", async () => {
    etat.registre = [
      { costUsd: 0, role: "verification-web" },
      { costUsd: 1, role: null },
      { costUsd: 1, role: "court" },
    ];
    await expect(reserverCout(avecLot(0))).resolves.toBeDefined();
  });

  it("un autre job a payé : admis", async () => {
    etat.registre = [{ ...payee, jobId: "job2" }];
    await expect(reserverCout(avecLot(0))).resolves.toMatchObject({ id: "L1" });
  });

  it("verrou, puis lecture « déjà payé », puis insertion", async () => {
    await reserverCout(avecLot(0));
    expect(etat.ordre.filter((e) => ["verrou", "lecture", "insertion"].includes(e))).toEqual([
      "verrou",
      "lecture",
      "insertion",
    ]);
  });

  it("le refus porte la dépense déjà faite", async () => {
    etat.registre = [payee, payee];
    await expect(reserverCout(avecLot(0))).rejects.toMatchObject({
      chiffres: { cumulUsd: 0.8, plafondUsd: 3 },
    });
  });

  it("rang illisible : refus `config_invalide`", async () => {
    await expect(reserverCout(avecLot(-1))).rejects.toMatchObject({ code: "config_invalide" });
    expect(etat.lignes).toHaveLength(0);
  });

  it("sans `verificationWeb` : aucune lecture supplémentaire", async () => {
    etat.typeJob = null;
    etat.registre = [payee];
    await reserverCout(base);
    expect(etat.lecturesRegistre).toBe(0);
  });
});

describe("budget du job hors vérification web (AUD-L5b-4)", () => {
  const verif = (costUsd: number) => ({ costUsd, role: "verification-web" });
  const plafond = 1.2;

  it("compte les rôles NULL et les autres rôles, exclut verification-web", async () => {
    etat.registre = [
      { costUsd: 0.3, role: null },
      { costUsd: 0.2, role: "court" },
      verif(1),
      { costUsd: 0.7, role: "verification-web:1" },
    ];
    expect(await coutHorsVerificationWebJobUsd("job1")).toBeCloseTo(0.5);
    expect(await coutCumuleJobUsd("job1")).toBeCloseTo(2.2);
  });

  it("1,16 de vérification + 0,10 de rédaction : passe", async () => {
    etat.registre = [verif(1.16), { costUsd: 0.1, role: null }];
    await expect(
      verifierBudgetJob("job1", coutHorsVerificationWebJobUsd, plafond),
    ).resolves.toBeUndefined();
    await expect(verifierBudgetJob("job1", coutCumuleJobUsd, plafond)).rejects.toThrow("Budget");
  });

  it("1,20 de rédaction : refusé", async () => {
    etat.registre = [{ costUsd: 1.2, role: null }];
    await expect(verifierBudgetJob("job1", coutHorsVerificationWebJobUsd, plafond)).rejects.toThrow(
      "Budget",
    );
  });
});

describe("solderReservation", () => {
  it("corrige la ligne et le compteur de l'écart, sans doublon", async () => {
    etat.totaux = [0.1, 0.1];
    const r = await reserverCout(base);
    await solderReservation(r.id, 0.02);
    expect(etat.lignes).toHaveLength(1);
    expect(etat.lignes[0]!.costUsd).toBe(0.02);
    expect(etat.compteur).toBeCloseTo(10.02);
    await solderReservation(r.id, 0.02); // idempotent
    expect(etat.compteur).toBeCloseTo(10.02);
  });
  it("l'écart du compteur se calcule sur des valeurs arrondies au centime", async () => {
    etat.totaux = [0.1, 0.1];
    const r = await reserverCout({ ...base, coutMaxUsd: 0.2 }); // 0,20
    await solderReservation(r.id, 0.0412); // → 0,05 : écart −0,15
    expect(etat.compteur).toBeCloseTo(10.05);
    await solderReservation(r.id, 0.0412);
    expect(etat.compteur).toBeCloseTo(10.05);
  });
  it("ligne absente : journalisé, rien ne bouge", async () => {
    const w = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await solderReservation("inconnue", 0.01);
    expect(w).toHaveBeenCalled();
    expect(etat.compteur).toBe(10);
  });
  it("base en erreur au solde : ne lève pas, la réservation maximale reste", async () => {
    etat.totaux = [0.1, 0.1];
    const r = await reserverCout(base);
    etat.echecBase = true;
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await expect(solderReservation(r.id, 0.01)).resolves.toBeUndefined();
    expect(etat.lignes[0]!.costUsd).toBe(0.05);
  });
});
