// Lot L4f : en-têtes de fil des réponses écrites à la main (interrupteur REPONSES_ENTETES_FIL).
//   F1  interrupteur éteint → envoi identique à avant (aucun en-tête de fil, aucune lecture)
//   F2  allumé, submission-reply → Message-ID calculé, nom d'expéditeur, fil = dernier reçu
//   F3  allumé, rien reçu de la personne → Message-ID et nom, pas d'In-Reply-To ni de References
//   F4  allumé, candidature-reponse → rien de plus (aucun autre gabarit touché)
//   F5  allumé, lecture du fil en erreur → l'envoi part quand même, sans en-têtes de fil
import { readFileSync } from "node:fs";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

type Ligne = {
  id: string;
  toEmail: string;
  subject: string;
  bodyHtml: string;
  bodyText: string;
  deliveryStatus: string;
  sentAt: Date | null;
  providerMessageId: string | null;
  failedAt: Date | null;
  errorMsg: string | null;
  retryCount: number;
};

const d = vi.hoisted(() => ({
  ctor: vi.fn(),
  sendEmail: vi.fn(),
  capture: vi.fn(),
  lignes: {} as Record<string, Record<string, unknown>>,
  echecsEcritureSent: { n: 0 },
  echecsEcritureFailed: { n: 0 },
  redisGetErreur: { filtre: null as null | ((k: string) => boolean) },
  redisEvalErreur: { v: null as Error | null },
  redisMap: new Map<string, { v: string; expireAt: number | null }>(),
  redisSetErreur: { v: null as Error | null },
  redisSetErreurMarqueur: { n: 0 },
  handlers: {} as Record<string, (...a: unknown[]) => unknown>,
  submissionUpdate: vi.fn(),
  recus: [] as Array<{
    internetMessageId: string | null;
    receivedAt: Date;
    auto?: boolean;
    fromEmailHash?: string;
  }>,
  lectureRecus: vi.fn(),
}));

vi.mock("bullmq", () => ({
  Worker: class {
    constructor(...args: unknown[]) {
      d.ctor(...args);
    }
    on(evt: string, fn: (...a: unknown[]) => unknown): this {
      d.handlers[evt] = fn;
      return this;
    }
  },
  DelayedError: class DelayedError extends Error {
    constructor() {
      super("DelayedError");
      this.name = "DelayedError";
    }
  },
}));
vi.mock("../../connection", () => ({ getBullConnectionOrThrow: () => ({ host: "doublure" }) }));
vi.mock("../../lib/sentry-worker", () => ({
  captureWorkerError: (...a: unknown[]) => d.capture(...a),
}));
vi.mock("../../lib/sanitize-job-data", async (orig) => ({
  ...(await orig<typeof import("../../lib/sanitize-job-data")>()),
  redactEmailValue: (v: string) => v,
}));
vi.mock("@/lib/email/client", () => ({
  sendEmail: (...a: unknown[]) => d.sendEmail(...a),
  verifyTransport: vi.fn().mockResolvedValue({ ok: true }),
}));
vi.mock("@/lib/email/templates", () => ({ renderEmailTemplate: vi.fn() }));
vi.mock("@/lib/security/email-hash", () => ({
  hashEmailForLookup: (e: string | null | undefined) => (e ? `h:${e}` : null),
}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => (v === null ? null : String(v).replace(/^chiffre\(|\)$/g, "")),
  isDecryptedEmailUsable: () => true,
}));
vi.mock("@/server/email/verdict-envoi", () => ({
  dateDeMiseAEcart: vi.fn().mockResolvedValue(null),
  estSollicitationSoumiseAOpposition: vi.fn().mockReturnValue(false),
  verdictAvantEnvoi: vi.fn(),
}));
/** Doublure Redis : expiration paresseuse selon `Date.now()` (les tests utilisent `vi.setSystemTime`). */
function vivante(k: string): { v: string; expireAt: number | null } | undefined {
  const e = d.redisMap.get(k);
  if (e && e.expireAt !== null && e.expireAt <= Date.now()) {
    d.redisMap.delete(k);
    return undefined;
  }
  return e;
}
vi.mock("@/lib/redis", () => ({
  redis: {
    set: async (k: string, v: string, _ex: string, ttl: number, nx?: string) => {
      if (d.redisSetErreur.v) throw d.redisSetErreur.v;
      if (k.startsWith("envoye:") && d.redisSetErreurMarqueur.n > 0) {
        d.redisSetErreurMarqueur.n--;
        throw new Error("redis marqueur indisponible");
      }
      if (nx === "NX" && vivante(k)) return null;
      d.redisMap.set(k, { v, expireAt: Date.now() + ttl * 1000 });
      return "OK";
    },
    get: async (k: string) => {
      if (d.redisGetErreur.filtre?.(k)) throw new Error("redis lecture");
      return vivante(k)?.v ?? null;
    },
    del: async (k: string) => (d.redisMap.delete(k) ? 1 : 0),
    pttl: async (k: string) => {
      if (d.redisGetErreur.filtre?.(k)) throw new Error("redis lecture");
      const e = vivante(k);
      if (!e) return -2;
      return e.expireAt === null ? -1 : e.expireAt - Date.now();
    },
    eval: async (_script: string, _n: number, k: string, arg: string) => {
      if (d.redisEvalErreur.v) throw d.redisEvalErreur.v;
      return vivante(k)?.v === arg ? (d.redisMap.delete(k), 1) : 0;
    },
  },
}));

/** updateMany à état partagé : applique `where` (id, sentAt null / not null, statut in) puis `data`. */
function table(nom: string) {
  return {
    findUnique: async ({ where }: { where: { id: string } }) => {
      const l = d.lignes[nom];
      if (!l || l["id"] !== where.id) return null;
      return { ...l, submission: { id: "s-1", firstRepliedAt: null } };
    },
    updateMany: async ({
      where,
      data,
    }: {
      where: Record<string, unknown>;
      data: Record<string, unknown>;
    }) => {
      const l = d.lignes[nom];
      if (!l || l["id"] !== where["id"]) return { count: 0 };
      if (data["deliveryStatus"] === "failed" && d.echecsEcritureFailed.n > 0) {
        d.echecsEcritureFailed.n--;
        throw new Error("base indisponible");
      }
      if (data["deliveryStatus"] === "sent" && data["sentAt"] && d.echecsEcritureSent.n > 0) {
        d.echecsEcritureSent.n--;
        throw new Error("base indisponible");
      }
      if ("sentAt" in where) {
        const c = where["sentAt"];
        if (c === null && l["sentAt"] !== null) return { count: 0 };
        if (c !== null && typeof c === "object" && l["sentAt"] === null) return { count: 0 };
      }
      if (Array.isArray(where["OR"])) {
        const em = l["errorMsg"] as string | null;
        const ok = (where["OR"] as Record<string, unknown>[]).some((c) => {
          if ("errorMsg" in c && c["errorMsg"] === null) return em === null;
          const n = c["NOT"] as { errorMsg: { startsWith: string } } | undefined;
          // Comme PostgreSQL : `NOT (NULL LIKE …)` vaut NULL, donc faux.
          if (n) return em !== null && !em.startsWith(n.errorMsg.startsWith);
          throw new Error("clause OR non évaluée par la doublure");
        });
        if (!ok) return { count: 0 };
      }
      const st = where["deliveryStatus"] as string | { in: string[] } | undefined;
      if (typeof st === "string" && l["deliveryStatus"] !== st) return { count: 0 };
      if (st && typeof st === "object" && !st.in.includes(l["deliveryStatus"] as string))
        return { count: 0 };
      for (const [k, v] of Object.entries(data)) {
        l[k] =
          v && typeof v === "object" && "increment" in (v as object)
            ? (l[k] as number) + (v as { increment: number }).increment
            : v;
      }
      return { count: 1 };
    },
  };
}
vi.mock("@/lib/prisma", () => ({
  prisma: {
    submissionReply: table("submissionReply"),
    jobApplicationReply: table("jobApplicationReply"),
    submission: { update: (...a: unknown[]) => d.submissionUpdate(...a) },
    submissionInboundReply: {
      findFirst: async (args: unknown) => {
        d.lectureRecus(args);
        const w = (args as { where?: { auto?: boolean; fromEmailHash?: string } }).where ?? {};
        const c = d.recus
          .filter((r) => r.internetMessageId !== null)
          .filter((r) => w.auto === undefined || (r.auto ?? false) === w.auto)
          .filter((r) => w.fromEmailHash === undefined || r.fromEmailHash === w.fromEmailHash)
          .sort((x, y) => y.receivedAt.getTime() - x.receivedAt.getTime());
        return c[0] ?? null;
      },
    },
    $transaction: (ops: Promise<unknown>[]) => Promise.all(ops),
  },
}));
vi.mock("@/lib/r2-storage", () => ({ isR2Configured: () => false, getObjectBufferR2: vi.fn() }));
vi.mock("@/server/email/email-log", () => ({
  cloturerJournal: vi.fn(),
  noterTentativeEchouee: vi.fn(),
  marquerAnnule: vi.fn(),
}));

import { startEmailWorker } from "../email-worker";
import { lireJetonOpposition } from "@/server/email/opposition-jeton";

type Processeur = (job: Record<string, unknown>, token?: string) => Promise<void>;
function processeur(): Processeur {
  startEmailWorker();
  return d.ctor.mock.calls.at(-1)?.[1] as Processeur;
}

const GABARITS = [
  { template: "submission-reply", nom: "submissionReply", payload: { replyId: "r-1" } },
  { template: "candidature-reponse", nom: "jobApplicationReply", payload: { replyId: "r-1" } },
] as const;

function job(g: (typeof GABARITS)[number], over: Record<string, unknown> = {}) {
  return {
    id: "job-1",
    name: g.template,
    data: { template: g.template, to: "", locale: "fr", payload: g.payload },
    attemptsMade: 0,
    attemptsStarted: 1,
    moveToDelayed: vi.fn().mockResolvedValue(undefined),
    opts: { attempts: 5 },
    ...over,
  };
}

function poser(g: (typeof GABARITS)[number], over: Partial<Ligne> = {}) {
  d.lignes[g.nom] = {
    id: "r-1",
    toEmail: "chiffre(nadia@exemple.fr)",
    subject: "Re",
    bodyHtml: "<p>x</p>",
    bodyText: "x",
    deliveryStatus: "pending",
    sentAt: null,
    providerMessageId: null,
    failedAt: null,
    errorMsg: null,
    retryCount: 0,
    ...over,
  };
  return d.lignes[g.nom] as Ligne;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-17T10:00:00Z"));
  d.lignes = {};
  d.echecsEcritureSent.n = 0;
  d.echecsEcritureFailed.n = 0;
  d.redisGetErreur.filtre = null;
  d.redisEvalErreur.v = null;
  d.redisMap.clear();
  d.redisSetErreur.v = null;
  d.redisSetErreurMarqueur.n = 0;
  d.handlers = {};
  d.recus = [];
  d.submissionUpdate.mockResolvedValue({});
  d.sendEmail.mockResolvedValue({ messageId: "<m1>" });
  delete process.env["REPONSES_ENTETES_FIL"];
  process.env["AUTH_SECRET"] = "secret-de-test-suffisamment-long-0123456789";
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  delete process.env["REPONSES_ENTETES_FIL"];
  vi.useRealTimers();
});

const [SOUMISSION, CANDIDATURE] = GABARITS;
const appel = () => d.sendEmail.mock.calls[0]?.[0] as Record<string, unknown>;

describe("L4f : en-têtes de fil", () => {
  it("F1 : interrupteur éteint → envoi identique, aucune lecture du fil", async () => {
    poser(SOUMISSION);
    d.recus = [{ internetMessageId: "<a@x>", receivedAt: new Date() }];
    await processeur()(job(SOUMISSION));
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(Object.keys(appel()).sort()).toEqual(["html", "replyTo", "subject", "text", "to"]);
    expect(d.lectureRecus).not.toHaveBeenCalled();
  });

  it("F1 bis : valeur autre que « true » → éteint", async () => {
    process.env["REPONSES_ENTETES_FIL"] = "1";
    poser(SOUMISSION);
    await processeur()(job(SOUMISSION));
    expect(Object.keys(appel()).sort()).toEqual(["html", "replyTo", "subject", "text", "to"]);
  });

  it("F2 : allumé → Message-ID calculé, nom d'expéditeur, fil = dernier message reçu", async () => {
    process.env["REPONSES_ENTETES_FIL"] = "true";
    poser(SOUMISSION);
    d.recus = [
      {
        internetMessageId: "<ancien@x>",
        receivedAt: new Date("2026-11-10T10:00:00Z"),
        fromEmailHash: "h:nadia@exemple.fr",
      },
      {
        internetMessageId: "<recent@x>",
        receivedAt: new Date("2026-11-16T10:00:00Z"),
        fromEmailHash: "h:nadia@exemple.fr",
      },
    ];
    await processeur()(job(SOUMISSION));
    expect(appel()).toMatchObject({
      messageId: "<reponse-r-1@axion-ia.com>",
      inReplyTo: "<recent@x>",
      references: "<reponse-r-1@axion-ia.com> <recent@x>",
      fromName: "Williams · Axion-IA.com",
    });
  });

  it("F2 bis : une réponse automatique plus récente ou un autre expéditeur ne sont jamais le parent du fil", async () => {
    process.env["REPONSES_ENTETES_FIL"] = "true";
    poser(SOUMISSION);
    d.recus = [
      {
        internetMessageId: "<humain@x>",
        receivedAt: new Date("2026-11-10T10:00:00Z"),
        fromEmailHash: "h:nadia@exemple.fr",
      },
      {
        internetMessageId: "<absence@x>",
        receivedAt: new Date("2026-11-16T10:00:00Z"),
        auto: true,
        fromEmailHash: "h:nadia@exemple.fr",
      },
      {
        internetMessageId: "<autre@x>",
        receivedAt: new Date("2026-11-17T09:00:00Z"),
        fromEmailHash: "h:apporteur@exemple.fr",
      },
    ];
    await processeur()(job(SOUMISSION));
    expect(appel()).toMatchObject({
      inReplyTo: "<humain@x>",
      references: "<reponse-r-1@axion-ia.com> <humain@x>",
    });
    const args = d.lectureRecus.mock.calls[0]?.[0] as {
      where: Record<string, unknown>;
      orderBy: unknown;
    };
    expect(args.where).toMatchObject({
      auto: false,
      fromEmailHash: "h:nadia@exemple.fr",
    });
    expect(args.orderBy).toEqual({ receivedAt: "desc" });
  });

  it("F3 : allumé, rien reçu → Message-ID et nom, pas d'In-Reply-To, References porte notre identifiant", async () => {
    process.env["REPONSES_ENTETES_FIL"] = "true";
    poser(SOUMISSION);
    await processeur()(job(SOUMISSION));
    const a = appel();
    expect(a["messageId"]).toBe("<reponse-r-1@axion-ia.com>");
    expect(a["fromName"]).toBe("Williams · Axion-IA.com");
    expect("inReplyTo" in a).toBe(false);
    expect(a["references"]).toBe("<reponse-r-1@axion-ia.com>");
  });

  it("F4 : allumé, candidature-reponse → rien de plus", async () => {
    process.env["REPONSES_ENTETES_FIL"] = "true";
    poser(CANDIDATURE);
    d.recus = [{ internetMessageId: "<a@x>", receivedAt: new Date() }];
    await processeur()(job(CANDIDATURE));
    expect(Object.keys(appel()).sort()).toEqual(["html", "replyTo", "subject", "text", "to"]);
    expect(d.lectureRecus).not.toHaveBeenCalled();
  });

  it("F5 : lecture du fil en erreur → l'envoi part quand même, sans en-têtes de fil", async () => {
    process.env["REPONSES_ENTETES_FIL"] = "true";
    poser(SOUMISSION);
    d.lectureRecus.mockImplementationOnce(() => {
      throw new Error("base indisponible");
    });
    await processeur()(job(SOUMISSION));
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(Object.keys(appel()).sort()).toEqual(["html", "replyTo", "subject", "text", "to"]);
  });

  it("F6 : le worker lit l'interrupteur et ne touche ni l'ordre verrou → relecture → envoi", () => {
    const code = readFileSync("src/server/queue/workers/email-worker.ts", "utf8");
    const iVerrou = code.indexOf("verrouActuel !== jeton");
    const iFil = code.indexOf("reponsesEntetesFilActives()");
    const iEnvoi = code.indexOf("envoiTente = true;");
    expect(iVerrou).toBeGreaterThan(0);
    expect(iFil).toBeGreaterThan(iVerrou);
    expect(iEnvoi).toBeGreaterThan(iFil);
  });
});

describe("S2-S1 : en-tête de désabonnement accordé au corps d'une réponse écrite à la main", () => {
  const LIEN = '<p><a href="https://axion-ia.com/api/unsubscribe?token=op1.a.b">Stop</a></p>';

  it.each(GABARITS)(
    "$template : lien dans le corps → en-tête au jeton du destinataire",
    async (g) => {
      poser(g, { bodyHtml: LIEN });
      await processeur()(job(g));
      expect(lireJetonOpposition(String(appel()["unsubscribeToken"]))).toBe("nadia@exemple.fr");
    },
  );

  it.each(GABARITS)("$template : aucun lien → aucun en-tête", async (g) => {
    poser(g);
    await processeur()(job(g));
    expect(appel()).not.toHaveProperty("unsubscribeToken");
  });
});
