// #2464 point 5 : seul un passage SANS étape en erreur est horodaté ; le contrôle de fraîcheur
// tourne avec le passage de 5 minutes et ne fait jamais échouer les invitations.
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  ctor: vi.fn(),
  quotidien: vi.fn(),
  facturation: vi.fn(),
  noter: vi.fn(),
  verifier: vi.fn(),
  verifierDemandes: vi.fn(),
  reprise: vi.fn(),
  rappelsOffre: vi.fn(),
  decisions: vi.fn(),
  resume: vi.fn(async (..._a: unknown[]) => ({ statut: "hors_fenetre" })),
}));

vi.mock("bullmq", () => ({
  Worker: class {
    constructor(...a: unknown[]) {
      d.ctor(...a);
    }
    on(): this {
      return this;
    }
  },
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/features/commercial-application/invitation-auto", () => ({
  passerInvitationsAuto: vi.fn(async () => ({
    fichesCreees: 0,
    envoyees: 0,
    ecartees: {},
    aReessayer: 0,
  })),
}));
vi.mock("@/features/commercial-application/archivage-auto-apporteurs", () => ({
  archiverApporteursTermines: vi.fn(async () => ({ archivees: 0, desarchivees: 0 })),
}));
vi.mock("@/features/commercial-application/archivage-sans-nouvelles", () => ({
  archiverSansNouvelles: vi.fn(async () => ({
    archivees: 0,
    personnesArchivees: 0,
    abandonnees: 0,
  })),
  rouvrirSansNouvelles: vi.fn(async () => ({ rouvertes: 0, personnes: 0 })),
}));
vi.mock("@/features/apporteurs-reseau/passage-quotidien", () => ({
  passerReseauApporteurs: (...a: unknown[]) => d.quotidien(...a),
  passerFacturationApporteurs: (...a: unknown[]) => d.facturation(...a),
}));
vi.mock("@/features/apporteurs-reseau/surveillance-passages", () => ({
  noterPassageReussi: (...a: unknown[]) => d.noter(...a),
  verifierPassages: (...a: unknown[]) => d.verifier(...a),
  verifierPassageDemandes: (...a: unknown[]) => d.verifierDemandes(...a),
}));

vi.mock("@/server/equipe/demandes/garde", () => ({
  passerGardes: vi.fn(async () => ({ rappels: 0, reprises: 0 })),
}));
vi.mock("@/server/equipe/demandes/reprise", () => ({
  passerRepriseDemandes: (...a: unknown[]) => d.reprise(...a),
}));
vi.mock("@/server/equipe/demandes/decision-maintenue", () => ({
  rejouerDecisionsMaintenues: (...a: unknown[]) => d.decisions(...a),
}));
vi.mock("@/server/equipe/demandes/rappel-offre-appel", () => ({
  passerRappelsOffreAppel: (...a: unknown[]) => d.rappelsOffre(...a),
}));
vi.mock("@/server/equipe/demandes/resume-du-jour", () => ({
  passerResumeDuJour: (...a: unknown[]) => d.resume(...a),
}));
vi.mock("@/server/equipe/demandes/alertes-reprise", () => ({
  passerAlertesDemandes: vi.fn(async () => ({ reprise: 0, nonRecontacte: 0 })),
}));

import { startApporteurCronsWorker } from "../apporteur-crons-worker";

type Processeur = (job: Record<string, unknown>) => Promise<void>;
// Le worker est un singleton : le processeur se capture à la première construction.
let capture: Processeur | null = null;
const proc = (): Processeur => {
  startApporteurCronsWorker();
  if (d.ctor.mock.calls.length > 0) capture = d.ctor.mock.calls.at(-1)?.[1] as Processeur;
  return capture as Processeur;
};

beforeEach(() => {
  process.env["REDIS_URL"] = "redis://doublure:6379";
  for (const f of Object.values(d)) if (f !== d.ctor) f.mockReset();
  d.verifier.mockResolvedValue([]);
  d.verifierDemandes.mockResolvedValue(false);
  d.rappelsOffre.mockResolvedValue({ mis: 0, echecs: [] });
  d.decisions.mockResolvedValue({ rejouees: 0, abandons: 0, echecs: [] });
});

describe("horodatage du dernier passage réussi", () => {
  it("quotidien sans erreur : noté ; avec erreur : pas noté", async () => {
    d.quotidien.mockResolvedValueOnce({ erreurs: 0 });
    await proc()({ name: "reseau-quotidien", data: { type: "reseau-quotidien" } });
    expect(d.noter).toHaveBeenCalledWith("reseau-quotidien");
    d.noter.mockClear();
    d.quotidien.mockResolvedValueOnce({ erreurs: 1 });
    await proc()({ name: "reseau-quotidien", data: { type: "reseau-quotidien" } });
    expect(d.noter).not.toHaveBeenCalled();
  });
  it("facturation : même règle", async () => {
    d.facturation.mockResolvedValueOnce({ erreurs: 0 });
    await proc()({ name: "reseau-facturation", data: { type: "reseau-facturation" } });
    expect(d.noter).toHaveBeenCalledWith("reseau-facturation");
    d.noter.mockClear();
    d.facturation.mockResolvedValueOnce({ erreurs: 2 });
    await proc()({ name: "reseau-facturation", data: { type: "reseau-facturation" } });
    expect(d.noter).not.toHaveBeenCalled();
  });
});

describe("contrôle de fraîcheur", () => {
  it("tourne avec invitation-auto, et sa panne ne fait pas échouer le passage", async () => {
    await proc()({ name: "invitation-auto", data: { type: "invitation-auto" } });
    expect(d.verifier).toHaveBeenCalledTimes(1);
    d.verifier.mockRejectedValueOnce(new Error("redis"));
    await expect(
      proc()({ name: "invitation-auto", data: { type: "invitation-auto" } }),
    ).resolves.toBeUndefined();
  });

  it("contrôle aussi le passage des demandes ; sa panne ne fait pas échouer le passage", async () => {
    await proc()({ name: "invitation-auto", data: { type: "invitation-auto" } });
    expect(d.verifierDemandes).toHaveBeenCalledTimes(1);
    d.verifierDemandes.mockRejectedValueOnce(new Error("redis"));
    await expect(
      proc()({ name: "invitation-auto", data: { type: "invitation-auto" } }),
    ).resolves.toBeUndefined();
  });
});

describe("passage des demandes : horodatage « demandes-reprise »", () => {
  it("posé en fin de passage réussi", async () => {
    d.reprise.mockResolvedValueOnce({ reprises: 0 });
    await proc()({ name: "demandes-reprise", data: { type: "demandes-reprise" } });
    expect(d.reprise).toHaveBeenCalledTimes(1);
    expect(d.noter).toHaveBeenCalledTimes(1);
    expect(d.noter.mock.calls[0]![0]).toBe("demandes-reprise");
  });

  it("pas posé si passerRepriseDemandes lève", async () => {
    d.reprise.mockRejectedValueOnce(new Error("base"));
    await Promise.resolve(
      proc()({ name: "demandes-reprise", data: { type: "demandes-reprise" } }),
    ).catch(() => undefined);
    expect(d.reprise).toHaveBeenCalledTimes(1);
    expect(d.noter).not.toHaveBeenCalled();
  });
});

describe("passage des demandes : rappels avant la fin de l'offre", () => {
  const passage = () => proc()({ name: "demandes-reprise", data: { type: "demandes-reprise" } });
  beforeEach(() => {
    d.reprise.mockResolvedValue({ reprises: 0 });
  });

  it("appelé une fois par passage, avec l'heure du passage ; pas par les autres passages", async () => {
    await passage();
    expect(d.rappelsOffre).toHaveBeenCalledTimes(1);
    expect(d.rappelsOffre.mock.calls[0]![0]).toBeInstanceOf(Date);
    await proc()({ name: "invitation-auto", data: { type: "invitation-auto" } });
    expect(d.rappelsOffre).toHaveBeenCalledTimes(1);
  });

  it("une panne des rappels n'arrête pas le passage", async () => {
    d.rappelsOffre.mockRejectedValueOnce(new Error("base"));
    await expect(passage()).resolves.toBeUndefined();
    expect(d.rappelsOffre).toHaveBeenCalledTimes(1);
    expect(d.reprise).toHaveBeenCalledTimes(1);
    expect(d.noter).toHaveBeenCalledTimes(1);
  });
});

describe("passage des demandes : décisions d'examen non envoyées", () => {
  const passage = () => proc()({ name: "demandes-reprise", data: { type: "demandes-reprise" } });
  beforeEach(() => {
    d.reprise.mockResolvedValue({ reprises: 0 });
  });

  it("rejouées une fois par passage ; une panne n'arrête pas le passage", async () => {
    await passage();
    expect(d.decisions).toHaveBeenCalledTimes(1);
    expect(d.decisions.mock.calls[0]![0]).toBeInstanceOf(Date);
    d.decisions.mockRejectedValueOnce(new Error("base"));
    await expect(passage()).resolves.toBeUndefined();
    expect(d.noter).toHaveBeenCalledTimes(2);
  });
});

describe("passage des demandes : résumé du jour", () => {
  beforeEach(() => {
    d.resume.mockReset();
    d.resume.mockResolvedValue({ statut: "hors_fenetre" });
    d.reprise.mockResolvedValue({ reprises: 0 });
  });

  it("appelé une fois par passage, AVANT l'horodatage", async () => {
    const ordre: string[] = [];
    d.resume.mockImplementationOnce(async () => {
      ordre.push("resume");
      return { statut: "envoye" };
    });
    d.noter.mockImplementationOnce(() => {
      ordre.push("noter");
    });
    await proc()({ name: "demandes-reprise", data: { type: "demandes-reprise" } });
    expect(d.resume).toHaveBeenCalledTimes(1);
    expect(ordre).toEqual(["resume", "noter"]);
  });

  it("une panne du résumé n'arrête rien : le passage est quand même horodaté", async () => {
    d.noter.mockClear();
    d.resume.mockRejectedValueOnce(new Error("base"));
    await expect(
      proc()({ name: "demandes-reprise", data: { type: "demandes-reprise" } }),
    ).resolves.toBeUndefined();
    expect(d.reprise).toHaveBeenCalled();
    expect(d.noter).toHaveBeenCalledTimes(1);
  });
});
