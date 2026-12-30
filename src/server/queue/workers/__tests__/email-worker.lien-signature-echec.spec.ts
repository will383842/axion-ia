// W1-S5 — un lien de signature porté par un e-mail jamais parti ne reste pas utilisable.
// La base est simulée ; `lien-signature-echec.ts` et le worker sont réels.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const d = vi.hoisted(() => ({
  ctor: vi.fn(),
  on: new Map<string, (...a: unknown[]) => void>(),
  sendEmail: vi.fn(),
  cloturer: vi.fn(),
  noter: vi.fn(),
  capture: vi.fn(),
  rendre: vi.fn(),
  ligne: vi.fn(),
  updateMany: vi.fn(),
  rendu: vi.fn(),
  pj: vi.fn(),
}));

vi.mock("bullmq", async () => {
  class DelayedError extends Error {}
  class UnrecoverableError extends Error {
    override name = "UnrecoverableError";
  }
  return {
    DelayedError,
    UnrecoverableError,
    Worker: class {
      constructor(...args: unknown[]) {
        d.ctor(...args);
      }
      on(evenement: string, f: (...a: unknown[]) => void): this {
        d.on.set(evenement, f);
        return this;
      }
    },
  };
});
vi.mock("@sentry/nextjs", () => ({ captureMessage: vi.fn(), captureException: vi.fn() }));
// Fonction nue : `restoreAllMocks` effacerait la valeur rendue par un `vi.fn`.
vi.mock("@/lib/telegram", () => ({ sendTelegram: async () => {} }));
vi.mock("../../connection", () => ({ getBullConnectionOrThrow: () => ({ host: "doublure" }) }));
vi.mock("../../lib/sentry-worker", () => ({
  captureWorkerError: (...a: unknown[]) => d.capture(...a),
}));
// Redis factice : la trace d'envoi du worker (`trace-envoi.ts`) n'est pas le sujet ici.
vi.mock("@/lib/redis", () => ({
  redis: { get: async () => null, set: async () => "OK", del: async () => 0 },
}));
vi.mock("@/lib/email/client", () => ({
  sendEmail: (...a: unknown[]) => d.sendEmail(...a),
  verifyTransport: vi.fn().mockResolvedValue({ ok: true }),
}));
vi.mock("@/lib/email/templates", () => ({
  renderEmailTemplate: (...a: unknown[]) => d.rendu(...a),
  estGabaritConnu: () => true,
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: vi.fn(), isDecryptedEmailUsable: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailOpposition: { findFirst: async () => null, findUnique: async () => null },
    emailLog: { findFirst: async () => null },
    documentSignatureToken: { updateMany: (...a: unknown[]) => d.updateMany(...a) },
    $transaction: async (f: (t: unknown) => Promise<unknown>) =>
      f({ documentSignatureToken: { updateMany: (...a: unknown[]) => d.updateMany(...a) } }),
  },
}));
// Adresse non locale : la garde du lien au rendu est active.
vi.mock("@/lib/site-url", () => ({ SITE_URL: "https://axion-ia.com" }));
vi.mock("@/lib/r2-storage", () => ({
  isR2Configured: () => true,
  getObjectBufferR2: (...a: unknown[]) => d.pj(...a),
}));
vi.mock("@/server/email/email-log", () => ({
  cloturerJournal: (...a: unknown[]) => d.cloturer(...a),
  noterTentativeEchouee: (...a: unknown[]) => d.noter(...a),
  noterIssueInconnue: vi.fn(),
  marquerAnnule: vi.fn(),
}));
vi.mock("@/server/email/verdict-envoi", () => ({
  dateDeMiseAEcart: async () => null,
  estSollicitationSoumiseAOpposition: () => false,
  verdictAvantEnvoi: async () => ({ retenu: false }),
}));
vi.mock("@/server/email/rebond-dur", () => ({ rebondDurDepuis: async () => null }));
vi.mock("@/server/email/relecture-au-depart", () => ({ RELECTURES_AU_DEPART: new Map() }));
// Le module des jetons : seules ses lectures et son échange sont simulés.
vi.mock("@/server/qualiopi/documents/signature/lien-precedent", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  rendreLienPrecedent: (...a: unknown[]) => d.rendre(...a),
  ligneDuLien: (...a: unknown[]) => d.ligne(...a),
}));

import { startEmailWorker } from "../email-worker";
import { MOTIF_REMPLACE } from "@/server/qualiopi/documents/signature/lien-precedent";
import {
  MOTIF_LIEN_NON_PARTI,
  MOTIF_LIEN_RETIRE_AU_DEPART,
} from "@/server/email/lien-signature-echec";

const LIEN = "https://axion-ia.com/fr/portail/signer/SECRETJETON.ABC";

type Processeur = (job: Record<string, unknown>) => Promise<unknown>;
function processeur(): Processeur {
  startEmailWorker();
  return d.ctor.mock.calls[0]?.[1] as Processeur;
}

function job(template: string, payload: Record<string, unknown>, finishedOn?: number) {
  return {
    id: "job-1",
    name: template,
    timestamp: Date.now(),
    data: { template, to: "client@exemple.test", locale: "fr", payload },
    attemptsMade: 4,
    opts: { attempts: 5 },
    ...(finishedOn === undefined ? {} : { finishedOn }),
    updateData: vi.fn(),
    moveToDelayed: vi.fn(),
  };
}

const refusConnexion = () =>
  Object.assign(new Error("connect ECONNREFUSED"), { code: "ESOCKET", syscall: "connect" });

/** Déclenche `failed` et laisse finir le retrait lancé sans attente. */
async function echec(j: ReturnType<typeof job>, erreur: Error): Promise<void> {
  processeur();
  d.on.get("failed")!(j, erreur);
  await new Promise((r) => setTimeout(r, 0));
}

const jeton = (o: Record<string, unknown> = {}) => ({
  id: "jeton-1",
  revokedAt: null,
  usedAt: null,
  expiresAt: new Date(Date.now() + 3_600_000),
  ...o,
});

const consoles: unknown[][] = [];

beforeEach(() => {
  vi.clearAllMocks();
  d.on.clear();
  consoles.length = 0;
  for (const m of ["log", "warn", "error", "info"] as const) {
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void consoles.push(a));
  }
  d.sendEmail.mockResolvedValue({ ok: true, messageId: "m1" });
  d.rendre.mockResolvedValue(true);
  d.ligne.mockResolvedValue(jeton());
  d.updateMany.mockResolvedValue({ count: 1 });
  d.rendu.mockResolvedValue({ subject: "s", html: "<p>h</p>", text: "t" });
  d.pj.mockRejectedValue(new Error("NoSuchKey"));
});
afterEach(() => vi.restoreAllMocks());

describe("W1-S5 — échec final", () => {
  it("T1 — devis-envoi, connexion refusée : le lien est retiré, le précédent rendu", async () => {
    await echec(job("devis-envoi", { signatureUrl: LIEN }, 1), refusConnexion());
    expect(d.rendre).toHaveBeenCalledTimes(1);
    expect(d.rendre).toHaveBeenCalledWith(LIEN, "revoquer");
    // Déjà retiré par l'échange : pas de seconde révocation.
    expect(d.updateMany).not.toHaveBeenCalled();
  });

  it("T1b — premier envoi (aucun lien précédent) : le lien neuf est retiré quand même", async () => {
    d.rendre.mockResolvedValue(false);
    await echec(job("devis-envoi", { signatureUrl: LIEN }, 1), refusConnexion());
    expect(d.updateMany).toHaveBeenCalledTimes(1);
    expect(d.updateMany).toHaveBeenCalledWith({
      where: { id: "jeton-1", revokedAt: null, usedAt: null },
      data: { revokedAt: expect.any(Date), revokedMotif: MOTIF_LIEN_NON_PARTI },
    });
  });

  it("T2 — issue douteuse : le lien reste vivant", async () => {
    await echec(job("devis-envoi", { signatureUrl: LIEN }, 1), new Error("Timeout"));
    expect(d.rendre).not.toHaveBeenCalled();
    expect(d.updateMany).not.toHaveBeenCalled();
  });

  it("T2b — blocage BullMQ : issue inconnue, le lien reste vivant", async () => {
    await echec(
      job("devis-envoi", { signatureUrl: LIEN }, 1),
      new Error("job stalled more than allowable limit"),
    );
    expect(d.rendre).not.toHaveBeenCalled();
    expect(d.updateMany).not.toHaveBeenCalled();
  });

  it("T2c — après un blocage, refus du relais au dernier essai : le lien reste", async () => {
    await echec(
      { ...job("devis-envoi", { signatureUrl: LIEN }, 1), stalledCounter: 1 } as ReturnType<
        typeof job
      >,
      refusConnexion(),
    );
    expect(d.rendre).not.toHaveBeenCalled();
    expect(d.updateMany).not.toHaveBeenCalled();
  });

  it("T3 — essai non final : rien n'est retiré", async () => {
    await echec(job("devis-envoi", { signatureUrl: LIEN }), refusConnexion());
    expect(d.rendre).not.toHaveBeenCalled();
    expect(d.updateMany).not.toHaveBeenCalled();
  });

  it("T4 — `lien` d'une relance du contrat-cadre : retiré", async () => {
    await echec(job("formateur-contrat-relance", { lien: LIEN }, 1), refusConnexion());
    expect(d.rendre).toHaveBeenCalledTimes(1);
    expect(d.rendre).toHaveBeenCalledWith(LIEN, "revoquer");
  });

  it("T4b — lien déjà ouvert : rien n'est touché, même avec un lien précédent", async () => {
    d.ligne.mockResolvedValue(jeton({ usedAt: new Date() }));
    await echec(job("devis-envoi", { signatureUrl: LIEN }, 1), refusConnexion());
    expect(d.rendre).not.toHaveBeenCalled();
    expect(d.updateMany).not.toHaveBeenCalled();
  });

  it("T4c — la restitution lève : le lien neuf est retiré quand même", async () => {
    d.rendre.mockRejectedValue(new Error("le lien neuf a changé"));
    await echec(job("devis-envoi", { signatureUrl: LIEN }, 1), refusConnexion());
    expect(d.updateMany).toHaveBeenCalledWith({
      where: { id: "jeton-1", revokedAt: null, usedAt: null },
      data: { revokedAt: expect.any(Date), revokedMotif: MOTIF_LIEN_NON_PARTI },
    });
  });

  it.each(["submission-reply", "candidature-reponse", "email-manuel"])(
    "T5b — réponse manuelle (%s) : aucun lien n'est touché",
    async (gabarit) => {
      await echec(job(gabarit, { signatureUrl: LIEN }, 1), refusConnexion());
      expect(d.ligne).not.toHaveBeenCalled();
      expect(d.rendre).not.toHaveBeenCalled();
      expect(d.updateMany).not.toHaveBeenCalled();
    },
  );

  it("T5 — payload sans lien de signature (lien de connexion) : rien", async () => {
    await echec(
      job("formateur-invitation", { lien: "https://axion-ia.com/fr/connexion/abc" }, 1),
      refusConnexion(),
    );
    expect(d.rendre).not.toHaveBeenCalled();
    expect(d.ligne).not.toHaveBeenCalled();
    expect(d.updateMany).not.toHaveBeenCalled();
  });
});

describe("W1-S5 — départ", () => {
  it("T6 — lien déjà révoqué (« Renvoyer ») : rien ne part, journal clos en échec", async () => {
    d.ligne.mockResolvedValue(jeton({ revokedAt: new Date() }));
    await expect(processeur()(job("devis-envoi", { signatureUrl: LIEN }))).rejects.toMatchObject({
      name: "UnrecoverableError",
      message: MOTIF_LIEN_RETIRE_AU_DEPART,
    });
    expect(d.sendEmail).not.toHaveBeenCalled();
    expect(d.cloturer).toHaveBeenCalledTimes(1);
    expect(d.cloturer).toHaveBeenCalledWith(
      expect.objectContaining({ status: "failed", error: MOTIF_LIEN_RETIRE_AU_DEPART }),
    );
  });

  it("T6b — base muette au contrôle du lien : rien ne part, réessai", async () => {
    d.ligne.mockRejectedValue(new Error("base muette"));
    const j = { ...job("devis-envoi", { signatureUrl: LIEN }), attemptsMade: 0 };
    await expect(processeur()(j)).rejects.toThrow("base muette");
    expect(d.sendEmail).not.toHaveBeenCalled();
    expect(d.noter).toHaveBeenCalledTimes(1);
  });

  it("T6e — lien remplacé, refusé au départ : il ne pourra plus être rendu", async () => {
    d.ligne.mockResolvedValue(jeton({ revokedAt: new Date() }));
    await processeur()(job("devis-envoi", { signatureUrl: LIEN })).catch(() => {});
    expect(d.updateMany).toHaveBeenCalledWith({
      where: {
        id: "jeton-1",
        revokedMotif: MOTIF_REMPLACE,
        revokedById: null,
        usedAt: null,
      },
      data: { revokedMotif: MOTIF_LIEN_NON_PARTI },
    });
  });

  it("T6f — lien remplacé, refusé au départ après un blocage : il reste restituable", async () => {
    d.ligne.mockResolvedValue(jeton({ revokedAt: new Date() }));
    const j = { ...job("devis-envoi", { signatureUrl: LIEN }), stalledCounter: 1 };
    await expect(processeur()(j)).rejects.toThrow(MOTIF_LIEN_RETIRE_AU_DEPART);
    expect(d.sendEmail).not.toHaveBeenCalled();
    expect(d.updateMany).not.toHaveBeenCalled();
  });

  it.each([
    ["inconnu", null],
    ["périmé", { id: "jeton-1", revokedAt: null, usedAt: null, expiresAt: new Date(0) }],
  ])("T6d — lien %s : rien ne part", async (_nom, ligne) => {
    d.ligne.mockResolvedValue(ligne);
    await expect(processeur()(job("devis-envoi", { signatureUrl: LIEN }))).rejects.toThrow(
      MOTIF_LIEN_RETIRE_AU_DEPART,
    );
    expect(d.sendEmail).not.toHaveBeenCalled();
  });

  it("T6c — lien vivant : l'e-mail part", async () => {
    await processeur()(job("devis-envoi", { signatureUrl: LIEN }));
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
  });
});

describe("W1-S5 — échec certain avant toute transmission", () => {
  const PJ = [{ filename: "devis.pdf", r2Key: "devis/x.pdf" }];
  const avecPj = (j: ReturnType<typeof job>) => ({ ...j, data: { ...j.data, attachments: PJ } });

  /** Processeur puis `failed` sur la MÊME instance, comme BullMQ. */
  async function jouer(j: Record<string, unknown>, final = true): Promise<Error> {
    const erreur = await processeur()(j).then(
      () => {
        throw new Error("l'essai aurait dû échouer");
      },
      (e: Error) => e,
    );
    if (final) j["finishedOn"] = 1;
    d.on.get("failed")!(j, erreur);
    await new Promise((r) => setTimeout(r, 0));
    return erreur;
  }

  const retireEtRendu = () => {
    expect(d.sendEmail).not.toHaveBeenCalled();
    expect(d.rendre).toHaveBeenCalledTimes(1);
  };

  it("PDF introuvable, dernier essai : le lien est retiré, le précédent rendu", async () => {
    const e = await jouer(avecPj(job("devis-envoi", { signatureUrl: LIEN })));
    expect(e.message).toContain("PJ introuvable");
    retireEtRendu();
  });

  it("erreur de rendu, dernier essai : retiré", async () => {
    d.rendu.mockRejectedValue(new Error("rendu impossible"));
    await jouer(job("devis-envoi", { signatureUrl: LIEN }));
    retireEtRendu();
  });

  it("lien refusé au rendu : retiré", async () => {
    const autre = "https://autre.exemple.test/fr/portail/signer/SECRETJETON.ABC";
    const e = await jouer(job("devis-envoi", { signatureUrl: autre }));
    expect(e.name).toBe("UnrecoverableError");
    expect(d.ligne).toHaveBeenCalledWith(autre);
    retireEtRendu();
  });

  it("base illisible au dernier essai : retiré", async () => {
    d.ligne.mockRejectedValueOnce(new Error("base muette"));
    await jouer(job("devis-envoi", { signatureUrl: LIEN }));
    retireEtRendu();
  });

  it("essai non final : rien n'est retiré", async () => {
    await jouer({ ...avecPj(job("devis-envoi", { signatureUrl: LIEN })), attemptsMade: 0 }, false);
    expect(d.rendre).not.toHaveBeenCalled();
    expect(d.updateMany).not.toHaveBeenCalled();
  });

  it("après un blocage (un essai précédent a pu transmettre) : le lien reste", async () => {
    await jouer({ ...avecPj(job("devis-envoi", { signatureUrl: LIEN })), stalledCounter: 1 });
    expect(d.rendre).not.toHaveBeenCalled();
    expect(d.updateMany).not.toHaveBeenCalled();
  });

  it("transmission tentée, issue inconnue : le lien reste valable", async () => {
    d.sendEmail.mockRejectedValue(new Error("Timeout"));
    const e = await jouer(job("devis-envoi", { signatureUrl: LIEN }));
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(e.name).toBe("UnrecoverableError");
    expect(d.rendre).not.toHaveBeenCalled();
    expect(d.updateMany).not.toHaveBeenCalled();
  });
});

describe("W1-S5 — aucune sortie ne porte le lien", () => {
  it("T7 — échec, retrait qui lève, départ refusé : ni console ni Sentry ni journal", async () => {
    d.rendre.mockRejectedValue(new Error(`base muette ${LIEN}`));
    d.updateMany.mockRejectedValue(new Error(`base muette ${LIEN}`));
    const j = job("devis-envoi", { signatureUrl: LIEN }, 1);
    await echec(j, refusConnexion());
    d.ligne.mockResolvedValue(jeton({ revokedAt: new Date() }));
    await processeur()(job("devis-envoi", { signatureUrl: LIEN })).catch(() => {});
    // Le retrait en échec est signalé, par un message fixe.
    expect(d.capture).toHaveBeenCalledTimes(2);
    // Le `job` passé à Sentry est assaini par `captureWorkerError` : seules les erreurs comptent.
    const sorties = JSON.stringify([
      consoles,
      d.capture.mock.calls.map((c) => String((c[3] as Error).stack)),
      d.cloturer.mock.calls.map(([c]) => c.error),
    ]);
    expect(sorties).not.toContain("portail/signer");
    expect(sorties).not.toContain("SECRETJETON");
  });
});
