// PUB-3 : le contrôle des pages publiées se branche sur `invitation-auto`, derrière son interrupteur.
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  ctor: vi.fn(),
  actif: vi.fn(),
  controle: vi.fn(),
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
vi.mock("@/features/apporteurs-reseau/surveillance-passages", () => ({
  noterPassageReussi: vi.fn(),
  verifierPassages: vi.fn(async () => []),
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { controleApresPublication: "equipe.controle_apres_publication" },
  interrupteurEquipeActif: (...a: unknown[]) => d.actif(...a),
}));
vi.mock("@/lib/equipe/controle-publication", () => ({
  controlerPagesPubliees: (...a: unknown[]) => d.controle(...a),
}));

import { startApporteurCronsWorker } from "../apporteur-crons-worker";

type Processeur = (job: Record<string, unknown>) => Promise<void>;
let capture: Processeur | null = null;
const proc = (): Processeur => {
  startApporteurCronsWorker();
  if (d.ctor.mock.calls.length > 0) capture = d.ctor.mock.calls.at(-1)?.[1] as Processeur;
  return capture as Processeur;
};
const job = { name: "invitation-auto", data: { type: "invitation-auto" } };

beforeEach(() => {
  process.env["REDIS_URL"] = "redis://doublure:6379";
  d.actif.mockReset();
  d.controle.mockReset();
  d.controle.mockResolvedValue({ controlees: 0, echecs: 0 });
});

describe("contrôle des pages publiées", () => {
  it("interrupteur éteint : la fonction n'est pas appelée", async () => {
    d.actif.mockResolvedValue(false);
    await proc()(job);
    expect(d.actif).toHaveBeenCalledWith("equipe.controle_apres_publication");
    expect(d.controle).not.toHaveBeenCalled();
  });
  it("interrupteur allumé : appelée une fois ; sa panne ne fait pas échouer le passage", async () => {
    d.actif.mockResolvedValue(true);
    await proc()(job);
    expect(d.controle).toHaveBeenCalledTimes(1);
    d.controle.mockRejectedValueOnce(new Error("réseau"));
    await expect(proc()(job)).resolves.toBeUndefined();
  });
});
