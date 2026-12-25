// Garde sur le texte des envois, avec le VRAI rendu des gabarits.
//
// Valeurs chiffrées fictives, fabriquées ici.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const d = vi.hoisted(() => ({
  ctor: vi.fn(),
  sendEmail: vi.fn(),
  cloturer: vi.fn(),
  noter: vi.fn(),
  issueInconnue: vi.fn(),
  sentry: vi.fn(),
  ligne: {} as Record<string, unknown>,
  ecrit: vi.fn(),
  redis: new Map<string, string>(),
}));

vi.mock("bullmq", () => ({
  Worker: class {
    constructor(...args: unknown[]) {
      d.ctor(...args);
    }
    on(): this {
      return this;
    }
  },
  UnrecoverableError: class UnrecoverableError extends Error {
    constructor(m?: string) {
      super(m);
      this.name = "UnrecoverableError";
    }
  },
  DelayedError: class DelayedError extends Error {},
}));
vi.mock("@sentry/nextjs", () => ({ captureMessage: (...a: unknown[]) => d.sentry(...a) }));
vi.mock("../../connection", () => ({ getBullConnectionOrThrow: () => ({ host: "doublure" }) }));
vi.mock("../../lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/lib/email/client", () => ({
  sendEmail: (...a: unknown[]) => d.sendEmail(...a),
  verifyTransport: vi.fn().mockResolvedValue({ ok: true }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailOpposition: { findFirst: async () => null },
    submissionReply: {
      findUnique: async () => ({ ...d.ligne, submission: null }),
      updateMany: async (a: unknown) => {
        d.ecrit(a);
        return { count: 1 };
      },
    },
  },
}));
vi.mock("@/lib/redis", () => ({
  redis: {
    set: async (k: string, v: string) => {
      d.redis.set(k, v);
      return "OK";
    },
    get: async (k: string) => d.redis.get(k) ?? null,
    pttl: async () => -2,
    eval: async (_s: string, _n: number, k: string) => (d.redis.delete(k) ? 1 : 0),
  },
}));
vi.mock("@/lib/r2-storage", () => ({ isR2Configured: () => false, getObjectBufferR2: vi.fn() }));
vi.mock("@/server/email/rebond-dur", () => ({ rebondDurDepuis: async () => null }));
// La relecture au départ (autre garde) n'est pas l'objet de ce fichier.
vi.mock("@/server/email/relecture-au-depart", () => ({ RELECTURES_AU_DEPART: new Map() }));
vi.mock("@/server/email/copie-envoi", () => ({ enregistrerCopieEnvoi: vi.fn() }));
vi.mock("@/server/email/email-log", () => ({
  cloturerJournal: (...a: unknown[]) => d.cloturer(...a),
  noterTentativeEchouee: (...a: unknown[]) => d.noter(...a),
  noterIssueInconnue: (...a: unknown[]) => d.issueInconnue(...a),
  marquerAnnule: vi.fn(),
}));

import { startEmailWorker } from "../email-worker";

type Processeur = (job: Record<string, unknown>, token?: string) => Promise<unknown>;

function processeur(): Processeur {
  startEmailWorker();
  return d.ctor.mock.calls[0]?.[1] as Processeur;
}

function job(data: Record<string, unknown>): Record<string, unknown> {
  return {
    id: "job-1",
    name: data["template"],
    data: { to: "a@exemple.fr", locale: "fr", payload: {}, ...data },
    attemptsMade: 0,
    attemptsStarted: 1,
    opts: { attempts: 5 },
  };
}

// Valeurs au format de pii-crypto, fabriquées : elles ne chiffrent rien.
const IV = "ab".repeat(12);
const CHIFFRE = `enc:v1:${IV}:${"cd".repeat(40)}:${"ef".repeat(16)}`;

beforeEach(() => {
  vi.clearAllMocks();
  d.redis.clear();
  vi.stubEnv("PII_ENCRYPTION_KEY", "b".repeat(64));
  vi.stubEnv("AUTH_SECRET", "secret-de-test-suffisamment-long-0123456789");
  d.sendEmail.mockResolvedValue({ messageId: "<m1>" });
  d.cloturer.mockResolvedValue(undefined);
});
afterEach(() => vi.unstubAllEnvs());

async function retenu(data: Record<string, unknown>): Promise<void> {
  await expect(processeur()(job(data))).rejects.toMatchObject({ name: "UnrecoverableError" });
  expect(d.sendEmail).not.toHaveBeenCalled();
  expect(d.cloturer).toHaveBeenCalledTimes(1);
  expect(d.cloturer).toHaveBeenCalledWith(
    expect.objectContaining({
      status: "failed",
      error: expect.stringContaining("texte illisible"),
    }),
  );
  expect(d.sentry).toHaveBeenCalledTimes(1);
  expect(JSON.stringify([d.sentry.mock.calls, d.cloturer.mock.calls])).not.toContain(IV);
}

const envoye = () =>
  d.sendEmail.mock.calls[0]?.[0] as { subject: string; html: string; text: string };
const note = () => (d.cloturer.mock.calls[0]?.[0] as { error?: string }).error;

const CONTACT = { submissionId: "s-1", type: "information" };

describe("valeur chiffrée coupée par le gabarit : retenu", () => {
  it("contact-confirmed, prénom du collaborateur coupé à 80", async () => {
    await retenu({
      template: "contact-confirmed",
      payload: {
        ...CONTACT,
        prenom: "Camille",
        appel: { v: 1, offreOuverte: true, prenom: CHIFFRE },
      },
    });
  });

  it("demande-appel, nom du collaborateur coupé à 80", async () => {
    await retenu({
      template: "demande-appel-client-essai",
      payload: { v: 1, collaborateur: CHIFFRE },
    });
  });

  it("alerte-demande-client, objet coupé à 45", async () => {
    await retenu({
      template: "alerte-demande-client",
      payload: { canal: "message", collaborateur: CHIFFRE, lignes: ["Bonjour"] },
    });
  });
});

describe("hors salutation : retenu, jamais amputé", () => {
  it("rappel-confirme, téléphone chiffré", async () => {
    await retenu({
      template: "rappel-confirme",
      payload: { prenom: "Camille", telephone: CHIFFRE },
    });
  });

  it("rappel-confirme, prénom chiffré : le gabarit ne sait pas s'en passer", async () => {
    await retenu({
      template: "rappel-confirme",
      payload: { prenom: CHIFFRE, telephone: "00 00 00 00 00" },
    });
  });

  it("prénom ET téléphone chiffrés", async () => {
    await retenu({
      template: "rappel-confirme",
      payload: { prenom: CHIFFRE, telephone: CHIFFRE },
    });
  });
});

describe("prénom de salutation chiffré dans un gabarit qui le permet", () => {
  it.each([
    ["entier", CHIFFRE],
    ["coupé", CHIFFRE.slice(0, 40)],
    ["remplacement", "[encrypted — key missing]"],
  ])("contact-confirmed (%s) : part sans prénom, noté au journal", async (_n, prenom) => {
    await processeur()(job({ template: "contact-confirmed", payload: { ...CONTACT, prenom } }));
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(envoye().text).toContain("Bonjour,");
    expect(JSON.stringify(envoye())).not.toMatch(/enc:v1|\[encrypted|Bonjour ,/);
    expect(note()).toContain("prenom");
    expect(note()).toContain("sans prénom");
    expect(note()).not.toContain(IV);
    expect(d.sentry).toHaveBeenCalledTimes(1);
  });

  it("demande-appel-decision-declaration (habillage apporteur) : part sans prénom", async () => {
    await processeur()(
      job({
        template: "demande-appel-decision-declaration",
        payload: {
          v: 1,
          prenom: CHIFFRE,
          decision: "Déclaration acceptée",
          motif: "Dossier complet",
          lienEspace: "https://exemple.fr/espace",
        },
      }),
    );
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(envoye().text).toContain("Bonjour,");
    expect(note()).toContain("sans prénom");
  });
});

describe("e-mail normal", () => {
  it.each([
    ["contact-confirmed", { ...CONTACT, prenom: "Camille" }],
    ["rappel-confirme", { prenom: "Camille", telephone: "00 00 00 00 00" }],
  ])("%s part sans changement", async (template, payload) => {
    await processeur()(job({ template, payload }));
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(envoye().text).toContain("Bonjour Camille,");
    expect(note()).toBeUndefined();
    expect(d.sentry).not.toHaveBeenCalled();
  });

  it("une phrase qui cite « enc:v1: » part", async () => {
    await processeur()(
      job({
        template: "rappel-confirme",
        payload: { prenom: "Camille", telephone: "le préfixe enc:v1: cité" },
      }),
    );
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(d.sentry).not.toHaveBeenCalled();
  });
});
