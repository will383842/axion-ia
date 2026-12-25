// Garde sur le texte des envois : aucun texte chiffré ni texte de remplacement ne part.
//
// Gabarits : le contrôle se fait APRÈS le rendu. Réponses écrites à la main : avant l'envoi.
// Toutes les données sont fabriquées ici.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const d = vi.hoisted(() => ({
  ctor: vi.fn(),
  sendEmail: vi.fn(),
  render: vi.fn(),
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
vi.mock("@/lib/email/templates", () => ({
  renderEmailTemplate: (...a: unknown[]) => d.render(...a),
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

import { encryptPii, PII_DECRYPT_PLACEHOLDER } from "@/lib/pii-crypto";
import { scellerCodePourFile } from "@/server/email/code-en-file";
import { GABARITS_A_CODE_UNIQUE } from "@/lib/email/gabarits-a-code";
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

/** Rendu factice : reprend le prénom dans l'objet, le HTML et le texte. */
function rendu(_t: string, _l: string, p: Record<string, unknown>) {
  const prenom = typeof p["prenom"] === "string" ? p["prenom"] : "";
  const salut = prenom ? `Bonjour ${prenom},` : "Bonjour,";
  return { subject: `Objet ${prenom}`.trim(), html: `<p>${salut}</p>`, text: salut };
}

let chiffre = "";

beforeEach(() => {
  vi.clearAllMocks();
  d.redis.clear();
  d.render.mockReset();
  vi.stubEnv("PII_ENCRYPTION_KEY", "b".repeat(64));
  vi.stubEnv("AUTH_SECRET", "secret-de-test-suffisamment-long-0123456789");
  chiffre = encryptPii("Camille");
  d.render.mockImplementation(async (...a: Parameters<typeof rendu>) => rendu(...a));
  d.sendEmail.mockResolvedValue({ messageId: "<m1>" });
  d.cloturer.mockResolvedValue(undefined);
});
afterEach(() => vi.unstubAllEnvs());

async function echecFranc(p: Promise<unknown>): Promise<void> {
  await expect(p).rejects.toMatchObject({ name: "UnrecoverableError" });
  expect(d.sendEmail).not.toHaveBeenCalled();
  expect(d.cloturer).toHaveBeenCalledTimes(1);
  expect(d.cloturer).toHaveBeenCalledWith(
    expect.objectContaining({ status: "failed", jobId: "job-1" }),
  );
  // Jamais « en attente » : ni tentative notée, ni issue inconnue.
  expect(d.noter).not.toHaveBeenCalled();
  expect(d.issueInconnue).not.toHaveBeenCalled();
}

describe("e-mails à gabarit", () => {
  it.each([["chiffré"], ["remplacement"]])(
    "prénom %s : « Bonjour, » part, sans le motif",
    async (cas) => {
      const prenom = cas === "chiffré" ? chiffre : PII_DECRYPT_PLACEHOLDER;
      const donnees = { template: "contact-confirmed", payload: { prenom } };
      await processeur()(job(donnees));
      expect(d.render).toHaveBeenCalledTimes(2);
      expect(d.sendEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: "Objet",
          html: "<p>Bonjour,</p>",
          text: "Bonjour,",
        }),
      );
      // La charge du job n'est pas réécrite.
      expect(donnees.payload.prenom).toBe(prenom);
      // Signalement : gabarit, job, champ — jamais la valeur ni l'adresse.
      expect(d.sentry).toHaveBeenCalledTimes(1);
      const signal = JSON.stringify(d.sentry.mock.calls[0]);
      expect(signal).toContain("contact-confirmed");
      expect(signal).toContain("job-1");
      expect(signal).toContain("prenom");
      expect(signal).not.toContain(prenom);
      expect(signal).not.toContain("exemple.fr");
    },
  );

  it("destinataire chiffré : rien ne part, échec franc", async () => {
    await echecFranc(processeur()(job({ template: "contact-confirmed", to: chiffre })));
    expect(JSON.stringify(d.sentry.mock.calls)).not.toContain(chiffre);
  });

  it.each([["subject"], ["html"], ["text"]])(
    "motif en dur dans %s : rien ne part, échec franc sans la valeur",
    async (champ) => {
      d.render.mockResolvedValue({ subject: "o", html: "h", text: "t", [champ]: chiffre });
      await echecFranc(processeur()(job({ template: "contact-confirmed" })));
      expect(JSON.stringify(d.cloturer.mock.calls)).not.toContain(chiffre);
    },
  );

  it("objet forcé chiffré : rien ne part", async () => {
    await echecFranc(processeur()(job({ template: "contact-confirmed", sujet: chiffre })));
  });

  it("second rendu impossible sans la valeur : échec franc", async () => {
    d.render
      .mockImplementationOnce(async (...a: Parameters<typeof rendu>) => rendu(...a))
      .mockRejectedValueOnce(new Error("champ requis"));
    await echecFranc(
      processeur()(job({ template: "contact-confirmed", payload: { prenom: chiffre } })),
    );
  });

  it("code scellé v2 : envoi inchangé, un seul rendu, aucun signalement", async () => {
    const template = [...GABARITS_A_CODE_UNIQUE][0] as string;
    const scelle = scellerCodePourFile("123456");
    d.render.mockImplementation(async (_t: string, _l: string, p: Record<string, unknown>) => {
      const code = (p["valeurs"] as { code: string }).code;
      return { subject: "Votre code", html: `<b>${code}</b>`, text: code };
    });
    await processeur()(job({ template, payload: { valeurs: { code: scelle } } }));
    expect(d.render).toHaveBeenCalledTimes(1);
    expect(d.sendEmail).toHaveBeenCalledWith(expect.objectContaining({ text: "123456" }));
    expect(d.sentry).not.toHaveBeenCalled();
  });

  it("e-mail normal : rendu identique, un seul rendu", async () => {
    await processeur()(job({ template: "contact-confirmed", payload: { prenom: "Camille" } }));
    expect(d.render).toHaveBeenCalledTimes(1);
    expect(d.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({ subject: "Objet Camille", text: "Bonjour Camille," }),
    );
    expect(d.sentry).not.toHaveBeenCalled();
  });

  it("une phrase qui cite « enc:v1: » part", async () => {
    await processeur()(
      job({ template: "contact-confirmed", payload: { prenom: "le préfixe enc:v1: cité" } }),
    );
    expect(d.render).toHaveBeenCalledTimes(1);
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
  });
});

describe("réponse écrite à la main", () => {
  it.each([["subject"], ["bodyHtml"], ["bodyText"]])(
    "motif dans %s : rien ne part, ligne en échec, texte non réécrit",
    async (champ) => {
      d.ligne = {
        id: "r1",
        toEmail: "a@exemple.fr",
        subject: "s",
        bodyHtml: "<p>h</p>",
        bodyText: "t",
        deliveryStatus: "pending",
        sentAt: null,
        providerMessageId: null,
        errorMsg: null,
        [champ]: `Bonjour ${chiffre},`,
      };
      await processeur()(job({ template: "submission-reply", to: "", payload: { replyId: "r1" } }));
      expect(d.sendEmail).not.toHaveBeenCalled();
      expect(d.ecrit).toHaveBeenCalledTimes(1);
      const ecriture = d.ecrit.mock.calls[0]?.[0] as { data: Record<string, unknown> };
      expect(ecriture.data).toMatchObject({ deliveryStatus: "failed" });
      expect(Object.keys(ecriture.data).sort()).toEqual(["deliveryStatus", "errorMsg", "failedAt"]);
      expect(String(ecriture.data["errorMsg"])).not.toContain(chiffre);
      expect(d.redis.size).toBe(0);
      expect(JSON.stringify(d.sentry.mock.calls)).not.toContain(chiffre);
      expect(d.sentry).toHaveBeenCalledTimes(1);
    },
  );
});
