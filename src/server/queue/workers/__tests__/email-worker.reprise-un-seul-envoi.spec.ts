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
  annuler: vi.fn(),
  miseALEcart: vi.fn(),
  rebond: vi.fn(),
  sommeil: vi.fn(),
  connu: vi.fn(),
  majJournal: vi.fn(),
  revoquer: vi.fn(),
}));

vi.mock("@/server/email/verdict-envoi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/email/verdict-envoi")>()),
  dateDeMiseAEcart: (...a: unknown[]) => d.miseALEcart(...a),
}));
vi.mock("@/server/email/rebond-dur", () => ({
  rebondDurDepuis: (...a: unknown[]) => d.rebond(...a),
}));
vi.mock("@/server/email/alerte-retenue-depart", () => ({
  signalerRetenueRebondAuDepart: vi.fn(),
}));
vi.mock("@/server/qualiopi/financements/sommeil", () => ({
  gabaritEnSommeil: (...a: unknown[]) => d.sommeil(...a),
}));
vi.mock("@/server/email/lien-signature-echec", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/email/lien-signature-echec")>()),
  porteUnLienMort: async () => false,
  revoquerLiensNonPartis: (...a: unknown[]) => d.revoquer(...a),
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
  estGabaritConnu: (...a: unknown[]) => d.connu(...a),
}));
vi.mock("@/server/equipe/apres-envoi", () => ({
  apresEnvoiEquipe: (...a: unknown[]) => d.equipe(...a),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailLog: {
      findFirst: async (q: { where?: { jobId?: string } }) =>
        q.where?.jobId === undefined ? null : d.dejaAuJournal,
      updateMany: (...a: unknown[]) => d.majJournal(...a),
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
    set: async (k: string, v: string, ...options: unknown[]) => {
      if (d.panne === "set") throw new Error("Redis muet");
      if (d.panne === "marqueur" && k.startsWith("envoye:")) throw new Error("Redis muet");
      if (options.includes("NX") && d.redis.has(k)) return null;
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
  marquerAnnule: (...a: unknown[]) => d.annuler(...a),
}));

import { startEmailWorker } from "../email-worker";
import { idTraceEnvoi } from "@/server/email/trace-envoi";
import { MOTIF_ECHEC_SANS_ENVOI, MOTIF_ISSUE_INCONNUE } from "@/lib/email/reponse-manuelle-etat";

type Options = {
  id?: string;
  stalledCounter?: number;
  attemptsMade?: number;
  attemptsStarted?: number;
  timestamp?: number;
  template?: string;
  entityType?: string;
};
const tache = (o: Options = {}) => ({
  id: o.id ?? "job-1",
  name: o.template ?? "qualiopi-portail-acces",
  data: {
    template: o.template ?? "qualiopi-portail-acces",
    to: "jean@domaine-inexistant.fr",
    locale: "fr",
    payload: {},
    ...(o.entityType ? { entityType: o.entityType } : {}),
  },
  attemptsMade: o.attemptsMade ?? 0,
  attemptsStarted: o.attemptsStarted ?? 1,
  updateData: async () => {},
  moveToDelayed: async () => {},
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
  d.miseALEcart.mockResolvedValue(null);
  d.rebond.mockResolvedValue(null);
  d.sommeil.mockReturnValue(false);
  d.connu.mockReturnValue(true);
  d.majJournal.mockResolvedValue({ count: 1 });
  d.revoquer.mockResolvedValue(undefined);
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

const notes = () => d.noter.mock.calls.map((c) => (c[0] as { error: string }).error).join(" ");

describe("REFONTE-455 : la trace est lue avant tout contrôle du départ", () => {
  it("parti puis mise à l'écart : « envoyé », jamais « annulé »", async () => {
    await arretApresAccord();
    d.miseALEcart.mockResolvedValue(new Date());
    await passer({ stalledCounter: 1 });
    expect(d.annuler).not.toHaveBeenCalled();
    expect(d.cloturer).toHaveBeenCalledWith(expect.objectContaining({ status: "sent" }));
  });

  it("transmission coupée puis contrôle illisible au dernier essai : issue inconnue", async () => {
    await arretPendantTransmission();
    d.rebond.mockRejectedValue(new Error("base muette"));
    await expect(passer({ stalledCounter: 1, attemptsMade: 4 })).rejects.toMatchObject({
      name: "UnrecoverableError",
    });
    expect(d.inconnue).toHaveBeenCalledTimes(1);
    expect(d.cloturer).not.toHaveBeenCalled();
  });

  it("trace illisible à un essai intermédiaire : la note n'affirme pas que rien n'est parti", async () => {
    await arretPendantTransmission();
    d.panne = "get";
    await expect(passer({ stalledCounter: 1 })).rejects.toThrow("Redis muet");
    expect(d.noter).toHaveBeenCalledTimes(1);
    expect(notes()).not.toContain("rien n'est parti");
  });

  it("e-mail mis en sommeil après son départ : « envoyé », jamais « annulé »", async () => {
    await arretApresAccord();
    d.sommeil.mockReturnValue(true);
    await passer({ stalledCounter: 1 });
    expect(d.annuler).not.toHaveBeenCalled();
    expect(d.cloturer).toHaveBeenCalledWith(expect.objectContaining({ status: "sent" }));
  });

  it("gabarit inconnu du worker qui reprend : un e-mail parti n'est jamais noté en échec", async () => {
    await arretApresAccord();
    d.connu.mockReturnValue(false);
    await passer({ stalledCounter: 1 });
    expect(d.cloturer).toHaveBeenCalledTimes(1);
    expect(d.cloturer).toHaveBeenCalledWith(expect.objectContaining({ status: "sent" }));
  });
});

describe("REFONTE-455 : premier worker lent (trace posée entre la lecture et l'envoi)", () => {
  const traceDeLAutre = (marqueur?: string) =>
    d.rendre.mockImplementationOnce(async () => {
      d.redis.set("verrou:envoi-reponse:tache:job-1:1000", "1");
      if (marqueur) d.redis.set("envoye:envoi-reponse:tache:job-1:1000", marqueur);
      return { subject: "Objet", html: "<p>x</p>", text: "x", famille: "A" };
    });

  it("issue pas encore connue : aucun envoi, issue inconnue", async () => {
    traceDeLAutre();
    await expect(passer({ stalledCounter: 1 })).rejects.toMatchObject({
      name: "UnrecoverableError",
    });
    expect(d.sendEmail).not.toHaveBeenCalled();
    expect(d.inconnue).toHaveBeenCalledTimes(1);
    expect(d.cloturer).not.toHaveBeenCalled();
  });

  it("déjà accepté : aucun envoi, « envoyé »", async () => {
    traceDeLAutre("<autre>");
    await passer({ stalledCounter: 1 });
    expect(d.sendEmail).not.toHaveBeenCalled();
    expect(d.cloturer).toHaveBeenCalledWith(
      expect.objectContaining({ status: "sent", providerMessageId: "<autre>" }),
    );
  });

  it("refus certain : la trace est effacée, l'essai suivant part", async () => {
    d.sendEmail.mockRejectedValueOnce(Object.assign(new Error("451"), { responseCode: 451 }));
    await expect(passer()).rejects.toThrow("451");
    await passer({ attemptsMade: 1, attemptsStarted: 2 });
    expect(d.sendEmail).toHaveBeenCalledTimes(2);
  });
});

describe("REFONTE-455 : tâche tuée deux fois sans transmission", () => {
  const tuer = (o: Options = {}) =>
    d.gestes["failed"]?.(
      { ...tache({ stalledCounter: 2, ...o }), finishedOn: 2_000 },
      new Error("job stalled more than allowable limit"),
    );

  it("seules les lignes « en attente » de la tâche passent en échec", async () => {
    startEmailWorker();
    tuer();
    await vi.waitFor(() => expect(d.majJournal).toHaveBeenCalledTimes(1));
    expect(d.majJournal).toHaveBeenCalledWith({
      where: { jobId: "job-1", status: "pending" },
      data: { status: "failed", error: MOTIF_ECHEC_SANS_ENVOI, failedAt: expect.any(Date) },
    });
  });

  it("un envoi avait commencé : la ligne n'est pas passée en échec", async () => {
    await arretPendantTransmission();
    tuer();
    await vi.waitFor(() => expect(d.inconnue).toHaveBeenCalledTimes(1));
    expect(d.majJournal).not.toHaveBeenCalled();
  });

  it("puis « Renvoyer » : l'e-mail part", async () => {
    await passer({ stalledCounter: 2, attemptsMade: 1, attemptsStarted: 3 });
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
  });
});

describe("REFONTE-455 : tâche replanifiée après un envoi réussi (clôture BullMQ en échec)", () => {
  it("aucun second envoi, même sans blocage compté", async () => {
    await passer();
    d.cloturer.mockClear();
    d.dejaAuJournal = { id: "ligne" };
    await passer({ attemptsMade: 1, attemptsStarted: 2 });
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(d.cloturer).not.toHaveBeenCalled();
  });

  it("réessai normal après une erreur avant transmission : l'e-mail part", async () => {
    d.rendre.mockRejectedValueOnce(new Error("rendu"));
    await expect(passer()).rejects.toThrow("rendu");
    await passer({ attemptsMade: 1, attemptsStarted: 2 });
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
  });

  it("« Renvoyer » après un refus certain : l'e-mail part", async () => {
    d.sendEmail.mockRejectedValueOnce(Object.assign(new Error("550"), { responseCode: 550 }));
    await expect(passer({ attemptsMade: 4, attemptsStarted: 5 })).rejects.toThrow("550");
    await passer({ attemptsMade: 5, attemptsStarted: 6 });
    expect(d.sendEmail).toHaveBeenCalledTimes(2);
  });

  it("issue inconnue : le lien de signature n'est pas retiré", async () => {
    await arretPendantTransmission();
    const reprise = tache({ attemptsMade: 4, attemptsStarted: 2 });
    startEmailWorker();
    const processeur = d.ctor.mock.calls.at(-1)?.[1] as (job: unknown) => Promise<unknown>;
    const erreur = await processeur(reprise).then(
      () => null,
      (e: Error) => e,
    );
    expect(erreur).not.toBeNull();
    d.gestes["failed"]?.(Object.assign(reprise, { finishedOn: 2_000 }), erreur);
    expect(d.revoquer).not.toHaveBeenCalled();
  });
});

// Une ligne par famille d'émetteurs : réseau, présentations, candidature, rendez-vous, relevé, avis.
const APPORTEURS: ReadonlyArray<[string, string | undefined]> = [
  ["apporteur-contrat-signe", "ApporteurReseau"],
  ["entreprise-prise-de-contact-apporteur", "PresentationEntreprise"],
  ["lead-apporteur-recu", "Submission"],
  ["candidature-commercial-recap", "Submission"],
  ["apporteur-echange-rappel-j1", undefined],
  ["apporteur-releve-mensuel", "ApporteurReseau"],
  ["apporteur-demande-avis", undefined],
];

describe.each(APPORTEURS)("apporteurs : « %s »", (template, entityType) => {
  const o: Options = { template, ...(entityType ? { entityType } : {}) };

  it("réessai normal après un refus certain : l'e-mail part", async () => {
    d.sendEmail.mockRejectedValueOnce(Object.assign(new Error("451"), { responseCode: 451 }));
    await expect(passer(o)).rejects.toThrow("451");
    await passer({ ...o, attemptsMade: 1, attemptsStarted: 2 });
    expect(d.sendEmail).toHaveBeenCalledTimes(2);
  });

  it("« Renvoyer » voulu : nouvelle demande, ou même tâche après un échec certain", async () => {
    await passer(o);
    await passer({ ...o, timestamp: 9_000 });
    expect(d.sendEmail).toHaveBeenCalledTimes(2);
    d.sendEmail.mockRejectedValueOnce(Object.assign(new Error("550"), { responseCode: 550 }));
    await expect(passer({ ...o, id: "job-2", attemptsMade: 4 })).rejects.toThrow("550");
    await passer({ ...o, id: "job-2", attemptsMade: 5, attemptsStarted: 6 });
    expect(d.sendEmail).toHaveBeenCalledTimes(4);
  });

  it("reprise après transmission : aucun second envoi", async () => {
    await arretApresAccord(o);
    await passer({ ...o, stalledCounter: 1 });
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(d.cloturer).toHaveBeenCalledWith(expect.objectContaining({ status: "sent" }));
  });

  it("transmission coupée : issue inconnue, aucun second envoi", async () => {
    await arretPendantTransmission(o);
    await expect(passer({ ...o, stalledCounter: 1 })).rejects.toMatchObject({
      name: "UnrecoverableError",
    });
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(d.inconnue).toHaveBeenCalledTimes(1);
  });
});

describe("hors périmètre : comportement inchangé", () => {
  it.each(["lead-apporteur-relance", "garde-collaborateur-rappel", "qualiopi-relance-impayee"])(
    "« %s » ne pose et ne lit aucune trace",
    async (template) => {
      d.panne = "set";
      await passer({ template, stalledCounter: 1 });
      expect(d.sendEmail).toHaveBeenCalledTimes(1);
      expect(d.redis.size).toBe(0);
    },
  );

  it("l'identifiant de trace suit le gabarit seul", () => {
    const job = (template: string) => ({ id: "j", timestamp: 1, data: { template } });
    // Ces deux-là ont leur propre relecture au départ : jugés ici sur l'identifiant seul.
    expect(idTraceEnvoi(job("demande-appel-offre"))).toBeNull();
    expect(idTraceEnvoi(job("apporteur-invitation-relance"))).toBeNull();
    expect(idTraceEnvoi(job("apporteur-contrat-signe"))).toBe("j:1");
    expect(idTraceEnvoi(job("qualiopi-convocation"))).toBe("j:1");
  });
});
