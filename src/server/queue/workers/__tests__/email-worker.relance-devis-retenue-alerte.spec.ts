// Relance de devis retenue au départ alors qu'elle portait un lien de signature : une alerte console.
import { describe, it, expect, vi, beforeEach } from "vitest";

const d = vi.hoisted(() => ({
  ctor: vi.fn(),
  sendEmail: vi.fn(),
  render: vi.fn(),
  cloturer: vi.fn(),
  noter: vi.fn(),
  annule: vi.fn(),
  telegram: vi.fn(),
  sentryMsg: vi.fn(),
  sentryExc: vi.fn(),
  findFirst: vi.fn(),
  updateMany: vi.fn(),
  devis: vi.fn(),
  nonSigne: vi.fn(),
  alerteExistante: vi.fn(),
  alerteCreee: vi.fn(),
  retenue: false,
  siteUrl: { value: "https://axion-ia.com" },
}));

vi.mock("bullmq", async () => {
  class DelayedError extends Error {}
  class UnrecoverableError extends Error {}
  return {
    DelayedError,
    UnrecoverableError,
    Worker: class {
      constructor(...args: unknown[]) {
        d.ctor(...args);
      }
      on(): this {
        return this;
      }
    },
  };
});
vi.mock("@sentry/nextjs", () => ({
  captureMessage: (...a: unknown[]) => d.sentryMsg(...a),
  captureException: (...a: unknown[]) => d.sentryExc(...a),
}));
vi.mock("@/lib/telegram", () => ({ sendTelegram: (...a: unknown[]) => d.telegram(...a) }));
vi.mock("@/lib/site-url", () => ({
  get SITE_URL() {
    return d.siteUrl.value;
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
vi.mock("@/lib/email/templates", () => ({
  renderEmailTemplate: (...a: unknown[]) => d.render(...a),
  estGabaritConnu: () => true,
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: vi.fn(), isDecryptedEmailUsable: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    devis: {
      findUnique: (...a: unknown[]) => d.devis(...a),
      count: (...a: unknown[]) => d.nonSigne(...a),
    },
    alerteSysteme: {
      findFirst: (...a: unknown[]) => d.alerteExistante(...a),
      create: (...a: unknown[]) => d.alerteCreee(...a),
    },
    emailOpposition: { findFirst: async () => null, findUnique: async () => null },
    emailLog: { findFirst: async () => null },
    emailOutbox: {
      findFirst: (...a: unknown[]) => d.findFirst(...a),
      updateMany: (...a: unknown[]) => d.updateMany(...a),
    },
  },
}));
vi.mock("@/lib/r2-storage", () => ({ isR2Configured: () => false, getObjectBufferR2: vi.fn() }));
vi.mock("@/server/email/email-log", () => ({
  cloturerJournal: (...a: unknown[]) => d.cloturer(...a),
  noterTentativeEchouee: (...a: unknown[]) => d.noter(...a),
  marquerAnnule: (...a: unknown[]) => d.annule(...a),
}));
// Retenue au départ du gabarit de relance (lecteur simulé : la base n'est pas l'objet ici).
vi.mock("@/server/email/relecture-au-depart", () => ({
  RELECTURES_AU_DEPART: new Map([
    ["relance-devis-client", async () => (d.retenue ? "devis signé" : null)],
  ]),
}));

import { startEmailWorker } from "../email-worker";

type Processeur = (job: Record<string, unknown>) => Promise<unknown>;
function processeur(): Processeur {
  startEmailWorker();
  return d.ctor.mock.calls[0]?.[1] as Processeur;
}

const ADRESSE = "client-secret@exemple.test";
const LIEN = "https://axion-ia.com/fr/portail/signer/SECRETJETON.ABC";

function job(payload: Record<string, unknown>) {
  return {
    id: "outbox-1",
    name: "relance-devis-client",
    timestamp: Date.now(),
    data: {
      template: "relance-devis-client",
      to: ADRESSE,
      locale: "fr",
      payload,
      entityType: "Devis",
      entityId: "devis-1",
    },
    attemptsMade: 0,
    opts: { attempts: 5 },
    updateData: vi.fn(),
    moveToDelayed: vi.fn(),
  };
}
const avecLien = { numero: "DEV-1", contactNom: "Nom Secret", signatureUrl: LIEN };
const devis = (statut: string, jours = 5) => ({
  numero: "DEV-2026-001",
  statut,
  dateValidite: new Date(Date.now() + jours * 86_400_000),
});

beforeEach(() => {
  d.ctor.mockClear();
  vi.clearAllMocks();
  d.retenue = true;
  d.devis.mockResolvedValue(devis("envoye"));
  d.nonSigne.mockResolvedValue(1);
  d.alerteExistante.mockResolvedValue(null);
  d.alerteCreee.mockResolvedValue({ id: "a" });
});

describe("relance de devis retenue au départ", () => {
  it("lien porté et devis signable : une alerte, au numéro seulement", async () => {
    await processeur()(job(avecLien));
    expect(d.alerteCreee).toHaveBeenCalledTimes(1);
    const texte = JSON.stringify(d.alerteCreee.mock.calls[0]);
    expect(texte).toContain("DEV-2026-001");
    for (const interdit of ["SECRETJETON", "/portail/", ADRESSE, "Nom Secret", "http"]) {
      expect(texte).not.toContain(interdit);
    }
    expect(d.sendEmail).not.toHaveBeenCalled();
    expect(d.annule).toHaveBeenCalledTimes(1);
  });

  it("tâche rejouée : une seule alerte", async () => {
    const traiter = processeur();
    await traiter(job(avecLien));
    d.alerteExistante.mockResolvedValue({ id: "a" });
    await traiter(job(avecLien));
    expect(d.alerteCreee).toHaveBeenCalledTimes(1);
    const [premier, second] = d.alerteExistante.mock.calls;
    expect(second).toEqual(premier);
    expect(JSON.stringify(premier)).not.toContain("resolue");
  });

  it("échec de l'alerte : la tâche n'échoue pas et la relance ne part pas", async () => {
    d.alerteCreee.mockRejectedValue(new Error("base"));
    await expect(processeur()(job(avecLien))).resolves.toEqual({ retenu: "devis signé" });
    expect(d.alerteCreee).toHaveBeenCalledTimes(1);
    expect(d.sendEmail).not.toHaveBeenCalled();
    expect(d.annule).toHaveBeenCalledTimes(1);
  });

  it("relance sans lien : aucune alerte", async () => {
    await processeur()(job({ numero: "DEV-1" }));
    expect(d.alerteCreee).not.toHaveBeenCalled();
  });

  it.each([
    ["signé", () => d.nonSigne.mockResolvedValue(0)],
    ["refusé", () => d.devis.mockResolvedValue(devis("refuse"))],
    ["expiré", () => d.devis.mockResolvedValue(devis("expire"))],
    ["à la validité dépassée", () => d.devis.mockResolvedValue(devis("envoye", -1))],
    ["remplacé (version close « expiré »)", () => d.devis.mockResolvedValue(devis("expire", 5))],
  ])("devis %s : aucune alerte", async (_n, etat) => {
    etat();
    await processeur()(job(avecLien));
    expect(d.alerteCreee).not.toHaveBeenCalled();
    expect(d.sendEmail).not.toHaveBeenCalled();
  });
});
