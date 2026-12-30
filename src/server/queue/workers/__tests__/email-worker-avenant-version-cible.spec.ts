// Le worker d'e-mails rend les trois gabarits d'avenant avec le VRAI moteur de gabarits : une charge qui porte
// `versionCible` (« 2.11 », avenant n° 2) donne un e-mail de la version 2.11 ; sans elle, l'e-mail d'avant (« 2.8 »).
// Mutation qui fait rougir : ne pas faire passer `payload` au rendu (ou ignorer `versionCible` dans le gabarit).
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({ ctor: vi.fn(), sendEmail: vi.fn() }));

vi.mock("bullmq", () => ({
  Worker: class {
    constructor(...args: unknown[]) {
      d.ctor(...args);
    }
    on(): this {
      return this;
    }
  },
}));
vi.mock("../../connection", () => ({ getBullConnectionOrThrow: () => ({ host: "doublure" }) }));
vi.mock("../../lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("../../lib/sanitize-job-data", () => ({ redactEmailValue: (v: string) => v }));
// Redis factice : la trace d'envoi du worker (`trace-envoi.ts`) n'est pas le sujet ici.
vi.mock("@/lib/redis", () => ({
  redis: { get: async () => null, set: async () => "OK", del: async () => 0 },
}));
vi.mock("@/lib/email/client", () => ({
  sendEmail: (...a: unknown[]) => d.sendEmail(...a),
  verifyTransport: vi.fn().mockResolvedValue({ ok: true }),
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: vi.fn(), isDecryptedEmailUsable: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { emailOpposition: { findFirst: async () => null } },
}));
vi.mock("@/lib/r2-storage", () => ({ isR2Configured: () => false, getObjectBufferR2: vi.fn() }));
vi.mock("@/server/email/email-log", () => ({
  cloturerJournal: vi.fn().mockResolvedValue(undefined),
  noterTentativeEchouee: vi.fn().mockResolvedValue(undefined),
}));

import { SITE_URL as SITE_URL_BRUT } from "@/lib/site-url";
import { startEmailWorker } from "../email-worker";

const SITE_URL = `https://${new URL(SITE_URL_BRUT).host}`;
type Processeur = (job: Record<string, unknown>) => Promise<void>;

const processeur = (): Processeur => {
  startEmailWorker();
  return d.ctor.mock.calls[0]?.[1] as Processeur;
};
const job = (template: string, payload: Record<string, unknown>) => ({
  id: "job-avenant",
  name: template,
  data: { template, to: "camille@exemple.test", locale: "fr", payload },
  attemptsMade: 0,
  opts: { attempts: 5 },
});
const CHARGE = {
  prenom: "Camille",
  versionSignee: "2.8",
  lienAvenant: `${SITE_URL}/apporteur/dossier/D1/JETON-FICTIF/avenant`,
  dateEffet: "1 mars 2027",
};
const envoye = () => {
  const arg = d.sendEmail.mock.calls.at(-1)?.[0] as { text: string; html: string; subject: string };
  return { ...arg, t: arg.text.replace(/\s+/g, " ") };
};

beforeEach(() => {
  vi.clearAllMocks();
  d.sendEmail.mockResolvedValue({ messageId: "<m1>" });
  process.env["AUTH_SECRET"] = "secret-de-test-suffisamment-long-0123456789";
});

describe("worker d'e-mails : charge d'avenant avec `versionCible`", () => {
  it.each(["apporteur-avenant-propose", "apporteur-avenant-relance"])(
    "%s : la version 2.11 part dans l'e-mail",
    async (nom) => {
      await processeur()(job(nom, { ...CHARGE, versionCible: "2.11" }));
      expect(d.sendEmail).toHaveBeenCalledTimes(1);
      expect(envoye().t).toContain(
        "vous avez signé la version 2.8, et nous vous proposons la version 2.11.",
      );
    },
  );

  it("« acceptation enregistrée » : version 2.11, date d'effet et pièces du n° 2 dans le texte", async () => {
    await processeur()(job("apporteur-avenant-enregistre", { ...CHARGE, versionCible: "2.11" }));
    const { t } = envoye();
    expect(t).toContain("La version 2.11 s'applique à partir du 1 mars 2027.");
    expect(t).toContain("l'avenant, le contrat 2.11 et la preuve");
    expect(t).not.toContain("2.8");
  });

  it("sans `versionCible` (charge d'avant) : l'e-mail d'avant, version 2.8", async () => {
    for (const nom of ["apporteur-avenant-propose", "apporteur-avenant-enregistre"]) {
      await processeur()(job(nom, CHARGE));
      const { t } = envoye();
      expect(t).toContain("2.8");
      expect(t).not.toContain("2.11");
    }
  });

  it("l'e-mail du n° 2 diffère de celui du n° 1 (HTML compris)", async () => {
    await processeur()(job("apporteur-avenant-propose", CHARGE));
    const un = envoye();
    await processeur()(job("apporteur-avenant-propose", { ...CHARGE, versionCible: "2.11" }));
    const deux = envoye();
    expect(deux.html).not.toBe(un.html);
    expect(deux.html).toContain("2.11");
  });
});
