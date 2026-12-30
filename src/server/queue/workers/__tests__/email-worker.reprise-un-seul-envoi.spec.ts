// Règle posée : une tâche interrompue après le début de sa transmission n'envoie jamais une seconde
// fois. Issue connue (marqueur) → journal « envoyé » ; issue inconnue → « [issue-inconnue] », visible
// en console et dans l'alerte ; rien de commencé → l'envoi part. Une nouvelle demande part toujours.
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  ctor: vi.fn(),
  gestes: {} as Record<string, (...a: unknown[]) => unknown>,
  sendEmail: vi.fn(),
  rendre: vi.fn(),
  cloturer: vi.fn(),
  noter: vi.fn(),
  inconnue: vi.fn(),
  equipe: vi.fn(),
  dejaAuJournal: null as null | { id: string },
  redis: new Map<string, string>(),
  panne: null as null | "get" | "set" | "marqueur",
}));

vi.mock("bullmq", async (importOriginal) => ({
  ...(await importOriginal<typeof import("bullmq")>()),
  Worker: class {
    constructor(...args: unknown[]) {
      d.ctor(...args);
    }
    on(nom: string, geste: (...a: unknown[]) => unknown): this {
      d.gestes[nom] = geste;
      return this;
    }
  },
}));
vi.mock("@/lib/email/client", () => ({
  sendEmail: (...a: unknown[]) => d.sendEmail(...a),
  verifyTransport: vi.fn(),
}));
vi.mock("../../connection", () => ({ getBullConnectionOrThrow: () => ({ host: "doublure" }) }));
vi.mock("../../lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/lib/email/templates", () => ({
  renderEmailTemplate: (...a: unknown[]) => d.rendre(...a),
}));
vi.mock("@/server/equipe/apres-envoi", () => ({
  apresEnvoiEquipe: (...a: unknown[]) => d.equipe(...a),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailLog: {
      findFirst: async (q: { where?: { jobId?: string } }) =>
        q.where?.jobId === undefined ? null : d.dejaAuJournal,
    },
    emailOpposition: { findFirst: async () => null, findUnique: async () => null },
    newsletterSubscriber: { findUnique: async () => null },
  },
}));
vi.mock("@/lib/redis", () => ({
  redis: {
    get: async (k: string) => {
      if (d.panne === "get") throw new Error("Redis muet");
      return d.redis.get(k) ?? null;
    },
    set: async (k: string, v: string) => {
      if (d.panne === "set") throw new Error("Redis muet");
      if (d.panne === "marqueur" && k.startsWith("envoye:")) throw new Error("Redis muet");
      d.redis.set(k, v);
      return "OK";
    },
    del: async (k: string) => (d.redis.delete(k) ? 1 : 0),
  },
}));
vi.mock("@/lib/r2-storage", () => ({ isR2Configured: () => false, getObjectBufferR2: vi.fn() }));
vi.mock("@/server/email/email-log", () => ({
  cloturerJournal: (...a: unknown[]) => d.cloturer(...a),
  noterTentativeEchouee: (...a: unknown[]) => d.noter(...a),
  noterIssueInconnue: (...a: unknown[]) => d.inconnue(...a),
  marquerAnnule: vi.fn(),
}));

import { startEmailWorker } from "../email-worker";
import { idTraceEnvoi } from "@/server/email/trace-envoi";
import { MOTIF_ISSUE_INCONNUE } from "@/lib/email/reponse-manuelle-etat";

type Options = {
  id?: string;
  stalledCounter?: number;
  attemptsMade?: number;
  timestamp?: number;
  template?: string;
};
const tache = (o: Options = {}) => ({
  id: o.id ?? "job-1",
  name: o.template ?? "qualiopi-portail-acces",
  data: {
    template: o.template ?? "qualiopi-portail-acces",
    to: "jean@domaine-inexistant.fr",
    locale: "fr",
    payload: {},
  },
  attemptsMade: o.attemptsMade ?? 0,
  attemptsStarted: 1,
  stalledCounter: o.stalledCounter ?? 0,
  timestamp: o.timestamp ?? 1_000,
  opts: { attempts: 5 },
});

function passer(o: Options = {}): Promise<unknown> {
  startEmailWorker();
  const processeur = d.ctor.mock.calls.at(-1)?.[1] as (job: unknown) => Promise<unknown>;
  return processeur(tache(o));
}

/** Le programme s'arrête : ce passage ne finit jamais, ses écritures suivantes n'ont pas lieu. */
const jamais = () => new Promise<never>(() => {});
async function arretApresAccord(o: Options = {}): Promise<void> {
  d.cloturer.mockImplementationOnce(jamais);
  void passer(o);
  await vi.waitFor(() => expect(d.cloturer).toHaveBeenCalledTimes(1));
  d.cloturer.mockClear();
}
async function arretPendantTransmission(o: Options = {}): Promise<void> {
  d.sendEmail.mockImplementationOnce(jamais);
  void passer(o);
  await vi.waitFor(() => expect(d.sendEmail).toHaveBeenCalledTimes(1));
}

beforeEach(() => {
  vi.clearAllMocks();
  d.redis.clear();
  d.panne = null;
  d.dejaAuJournal = null;
  d.sendEmail.mockResolvedValue({ messageId: "<m1>" });
  d.equipe.mockResolvedValue(undefined);
  d.rendre.mockResolvedValue({ subject: "Objet", html: "<p>x</p>", text: "x", famille: "A" });
});

describe("reprise d'une tâche interrompue", () => {
  it("le relais avait accepté : aucun second envoi, le journal dit « envoyé »", async () => {
    await arretApresAccord();
    await passer({ stalledCounter: 1 });
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(d.cloturer).toHaveBeenCalledWith(
      expect.objectContaining({ jobId: "job-1", status: "sent", providerMessageId: "<m1>" }),
    );
    expect(d.inconnue).not.toHaveBeenCalled();
    // L'écriture qui rend un lien valable après l'accord du relais est rattrapée.
    expect(d.equipe).toHaveBeenCalledTimes(1);
  });

  it("journal déjà « envoyé » : il n'est pas réécrit", async () => {
    await arretApresAccord();
    d.dejaAuJournal = { id: "ligne" };
    await passer({ stalledCounter: 1 });
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(d.cloturer).not.toHaveBeenCalled();
  });

  it("arrêt pendant la transmission : issue inconnue, visible, aucun nouvel essai", async () => {
    await arretPendantTransmission();
    await expect(passer({ stalledCounter: 1 })).rejects.toMatchObject({
      name: "UnrecoverableError",
    });
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(d.inconnue).toHaveBeenCalledWith(
      expect.objectContaining({ jobId: "job-1", error: MOTIF_ISSUE_INCONNUE }),
    );
    expect(d.cloturer).not.toHaveBeenCalled();
  });

  it("marqueur perdu mais journal « envoyé » : rien n'est signalé, rien ne repart", async () => {
    d.panne = "marqueur";
    await arretApresAccord();
    d.panne = null;
    d.dejaAuJournal = { id: "ligne" };
    await passer({ stalledCounter: 1 });
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(d.inconnue).not.toHaveBeenCalled();
  });

  it("arrêt AVANT toute transmission : l'e-mail part", async () => {
    await passer({ stalledCounter: 1 });
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(d.cloturer).toHaveBeenCalledWith(expect.objectContaining({ status: "sent" }));
  });

  it("refus certain du relais, puis reprise : l'e-mail part", async () => {
    d.sendEmail.mockRejectedValueOnce(Object.assign(new Error("451"), { responseCode: 451 }));
    await expect(passer()).rejects.toThrow("451");
    await passer({ stalledCounter: 1, attemptsMade: 1 });
    expect(d.sendEmail).toHaveBeenCalledTimes(2);
  });

  it("trace illisible : réessai ; au dernier essai, issue inconnue, jamais d'envoi", async () => {
    await arretPendantTransmission();
    d.panne = "get";
    await expect(passer({ stalledCounter: 1 })).rejects.toThrow("Redis muet");
    expect(d.noter).toHaveBeenCalledTimes(1);
    await expect(passer({ stalledCounter: 1, attemptsMade: 4 })).rejects.toMatchObject({
      name: "UnrecoverableError",
    });
    expect(d.inconnue).toHaveBeenCalledTimes(1);
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
  });

  it("trace impossible à poser : rien ne part, BullMQ réessaie", async () => {
    d.panne = "set";
    await expect(passer()).rejects.toThrow("Redis muet");
    expect(d.sendEmail).not.toHaveBeenCalled();
    expect(d.noter).toHaveBeenCalledTimes(1);
  });
});

describe("tâche tuée deux fois (le processeur n'est pas rappelé)", () => {
  it("un envoi avait commencé : la ligne dit « issue inconnue »", async () => {
    await arretPendantTransmission();
    d.gestes["failed"]?.(
      { ...tache({ stalledCounter: 2 }), finishedOn: 2_000 },
      new Error("job stalled more than allowable limit"),
    );
    await vi.waitFor(() => expect(d.inconnue).toHaveBeenCalledTimes(1));
  });
});

describe("une vraie nouvelle demande part toujours", () => {
  it("nouvelle tâche, même sous un identifiant déjà servi", async () => {
    await arretApresAccord();
    await passer({ id: "job-2" });
    await passer({ timestamp: 9_000, stalledCounter: 1 });
    expect(d.sendEmail).toHaveBeenCalledTimes(3);
  });

  it("« Renvoyer » après un échec certain, sur la même tâche", async () => {
    d.sendEmail.mockRejectedValueOnce(Object.assign(new Error("550"), { responseCode: 550 }));
    await expect(passer({ attemptsMade: 4 })).rejects.toThrow("550");
    await passer({ attemptsMade: 5 });
    expect(d.sendEmail).toHaveBeenCalledTimes(2);
  });
});

describe("hors périmètre : comportement inchangé", () => {
  it.each(["apporteur-contrat-signe", "lead-apporteur-recu", "qualiopi-relance-impayee"])(
    "« %s » ne pose et ne lit aucune trace",
    async (template) => {
      d.panne = "set";
      await passer({ template, stalledCounter: 1 });
      expect(d.sendEmail).toHaveBeenCalledTimes(1);
      expect(d.redis.size).toBe(0);
    },
  );

  it("règle « appel réel » et dossiers d'apporteur : aucune trace", () => {
    const job = (template: string, entityType?: string) => ({
      id: "j",
      timestamp: 1,
      data: { template, entityType },
    });
    expect(idTraceEnvoi(job("demande-appel-offre"))).toBeNull();
    expect(idTraceEnvoi(job("quelconque", "ApporteurReseau"))).toBeNull();
    expect(idTraceEnvoi(job("quelconque", "PresentationEntreprise"))).toBeNull();
    expect(idTraceEnvoi(job("qualiopi-convocation", "Session"))).toBe("j:1");
  });
});
